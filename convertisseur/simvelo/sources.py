# Sources de données par pays : le convertisseur prend, pixel par pixel, la meilleure source disponible.
# Photo : IGN (France) > photo nationale (CH, ES, NL, BE, DE-BY, DE-NW, AT, US) > clé MapTiler/Mapbox (facultative)
#         > Sentinel-2 cloudless (monde, 10 m) > image mondiale basse résolution de l'IGN (~40 m).
# Relief : IGN RGE ALTI (France) > swissALTI3D (Suisse) > USGS 3DEP (États-Unis) > Copernicus DEM 30 m (monde).
import io, json, math, re, threading
import numpy as np
from PIL import Image

from .copdem import CopDEM, CopTile
from .net import WMS as IGN_WMS, WMTS as IGN_WMTS, Cancelled
from .tiffio import Tiff

MERC = 156543.03392804097  # m/pixel au zoom 0 (tuiles de 256) à l'équateur

# emprises (lon_min, lat_min, lon_max, lat_max)
FRANCE = [(-5.6, 41.2, 9.9, 51.3), (-61.9, 15.8, -60.7, 16.6), (-61.3, 14.3, -60.7, 14.95), (55.1, -21.5, 55.9, -20.8),
          (-54.7, 2.0, -51.5, 5.9), (44.9, -13.1, 45.4, -12.5)]
SWITZERLAND = [(5.9, 45.8, 10.55, 47.85)]
USA = [(-125.0, 24.3, -66.8, 49.5), (-170.0, 51.0, -129.0, 71.5), (-160.5, 18.8, -154.7, 22.3), (-67.5, 17.8, -65.2, 18.6)]


def intersects(boxes, bll):
    la0, lo0, la1, lo1 = bll
    return any(lo0 < b[2] and lo1 > b[0] and la0 < b[3] and la1 > b[1] for b in boxes)


def pixel_grid(bll, w, h):
    la0, lo0, la1, lo1 = bll
    lat = la1 - (np.arange(h) + 0.5) / h * (la1 - la0)
    lon = lo0 + (np.arange(w) + 0.5) / w * (lo1 - lo0)
    LON, LAT = np.meshgrid(lon, lat)
    return LAT, LON


def valid_mask(a):
    white = (a[..., 0] >= 254) & (a[..., 1] >= 254) & (a[..., 2] >= 254)
    black = (a[..., 0] <= 1) & (a[..., 1] <= 1) & (a[..., 2] <= 1)
    bad = white | black
    if bad.any():  # seules les grandes plages uniformes sont des trous (pas un toit blanc isolé), + marge autour
        from PIL import ImageFilter
        img = Image.fromarray(bad.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(9))
        bad = np.asarray(img) > 0
    return ~bad


def mosaique(net, url, X, Y, decode, bandes, absent, secours=False, maxi=100):
    """Carreaux de 256 x 256 couvrant les positions X, Y (en carreaux). Rend (image, colonnes, lignes) : positions en pixels
    dans l'image, centre du premier pixel = 0 ; None s'il en faudrait plus de maxi."""
    U, V = X * 256 - 0.5, Y * 256 - 0.5
    x0, x1 = int(U.min() - 1) // 256, int(U.max() + 2) // 256
    y0, y1 = int(V.min() - 1) // 256, int(V.max() + 2) // 256
    if (x1 - x0 + 1) * (y1 - y0 + 1) > maxi:
        return None
    K = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    B = net.plusieurs(lambda k: net.get(url.format(x=k[0], y=k[1]), ok404=(404,), tries=3, attendre=not secours), K)
    M = np.full(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256) + bandes, absent, np.float32)
    for (x, y), b in zip(K, B):
        if b is not None:
            M[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = decode(b)
    return M, U - x0 * 256, V - y0 * 256


def cubique(M, U, V):
    """Interpolation cubique (Catmull-Rom) : garde la netteté de la photo, contrairement à la bilinéaire.
    La grille est droite (colonnes = longitudes, lignes = latitudes) : on interpole les colonnes puis les lignes."""
    u, v = U[0], V[:, 0]
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    poids = lambda t: (-.5 * t + t * t - .5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, .5 * t + 2 * t * t - 1.5 * t ** 3, -.5 * t * t + .5 * t ** 3)
    pu, pv = poids((u - i).astype(np.float32)[None, :, None]), poids((v - j).astype(np.float32)[:, None, None])
    M = sum(pu[a] * np.take(M, i + a - 1, 1) for a in range(4))
    return np.clip(np.round(sum(pv[b] * np.take(M, j + b - 1, 0) for b in range(4))), 0, 255)


IGN_CARREAU = IGN_WMTS + ('?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER={couche}&STYLE=normal&TILEMATRIXSET={grille}'
                          '&TILEMATRIX={z}&TILEROW={{y}}&TILECOL={{x}}&FORMAT={fmt}')


def ign_photo(net, bll, w, h, px_m):
    """Photo IGN à partir des carreaux déjà calculés (les mêmes images que le WMS, servies environ 20 fois plus vite)."""
    LAT, LON = pixel_grid(bll, w, h)
    z = min(19, int(math.ceil(math.log2(MERC * math.cos(math.radians((bll[0] + bll[2]) / 2)) / px_m))))
    n = 2 ** z; lr = np.radians(LAT)
    r = mosaique(net, IGN_CARREAU.format(couche='ORTHOIMAGERY.ORTHOPHOTOS', grille='PM', z=z, fmt='image/jpeg'),
                 (LON + 180) / 360 * n, (1 - np.log(np.tan(lr) + 1 / np.cos(lr)) / math.pi) / 2 * n, decode_rgb, (3,), 255, secours=True)
    if r is None:
        raise ValueError('zone trop grande')
    a = cubique(*r)
    return a, valid_mask(a)


def voisins(a, f, hors):
    """f (minimum ou maximum) des 8 voisins de chaque point et de lui-même."""
    p = np.pad(a, 1, constant_values=hors); h, w = a.shape
    return f.reduce([p[y:y + h, x:x + w] for y in range(3) for x in range(3)])


def bord_propre(M):
    """À la limite des données (côte, frontière), l'IGN mélange parfois l'altitude du dernier point avec « pas de donnée »
    (-99999) : un trou de 10 à 1000 m. Ce point reprend alors la plus basse altitude de ses voisins sûrs."""
    vide = M <= -1000
    if not vide.any() or vide.all():
        return M
    bord = ~vide & voisins(vide, np.logical_or, False)
    dedans = voisins(np.where(vide | bord, np.inf, M), np.minimum, np.inf)
    faux = bord & (M < np.where(np.isfinite(dedans), dedans, -20.0) - 8)
    return np.where(faux, np.where(np.isfinite(dedans), dedans, -99999), M).astype(np.float32)


def ign_relief(net, bll, w, h):
    """Relief IGN à partir des carreaux déjà calculés : NaN hors de France."""
    LAT, LON = pixel_grid(bll, w, h)
    z = max(6, min(14, int(math.ceil(math.log2(180 / 256 / ((bll[2] - bll[0]) / h)) - 1e-9))))
    d = 180 / 2 ** z
    r = mosaique(net, IGN_CARREAU.format(couche='ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', grille='WGS84G_6_14', z=z, fmt='image/x-bil;bits=32'),
                 (LON + 180) / d, (90 - LAT) / d, lambda b: np.frombuffer(b, '<f4').reshape(256, 256), (), -99999, secours=True)
    if r is None:
        raise ValueError('zone trop grande')
    M, U, V = r
    M = bord_propre(M)
    i, j = np.floor(U).astype(int), np.floor(V).astype(int); fu, fv = U - i, V - j
    c = np.stack([M[j, i], M[j, i + 1], M[j + 1, i], M[j + 1, i + 1]])
    out = ((c[0] * (1 - fu) + c[1] * fu) * (1 - fv) + (c[2] * (1 - fu) + c[3] * fu) * fv).astype(np.float32)
    bord = ~(c > -1000).all(0)                 # limite des données : valeur la plus proche, sans mélanger avec « pas de donnée »
    if bord.any():
        pp = M[np.round(V).astype(int), np.round(U).astype(int)]
        out[bord] = np.where(pp > -1000, pp, np.nan)[bord]
    return out


def decode_rgb(b):
    return np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float32)


class PhotoSource:
    """kind : wms13 (axes lat,lon), wms111 (lon,lat), arcgis (exportImage), xyz (tuiles Web Mercator)."""

    def __init__(self, key, credit, boxes, res, kind, url, layer=None, zmax=18, min_px=None, fmt='image/jpeg', max_px=None):
        self.key, self.credit, self.boxes, self.res = key, credit, boxes, res
        self.kind, self.url, self.layer, self.zmax, self.min_px, self.fmt = kind, url, layer, zmax, min_px, fmt
        self.max_px = max_px  # au-delà, la source renvoie autre chose (ex. IGN : image mondiale) : on demande plus fin
        self.failures = 0

    def covers(self, bll):
        return self.boxes is None or intersects(self.boxes, bll)

    def fetch(self, net, bll, w, h, px_m):
        la0, lo0, la1, lo1 = bll
        if self.key == 'ign':
            try:
                a, ok = ign_photo(net, bll, w, h, px_m)
                if px_m > 2 or ok.mean() >= 0.98 or not ok.any():
                    return a, ok               # dalle au bord de la couverture (côte, frontière) : l'image à la demande va plus loin
            except Cancelled:
                raise
            except Exception:
                pass                           # carreaux indisponibles : l'image calculée à la demande, comme avant la 1.20
        rw, rh = w, h
        if self.min_px and px_m < self.min_px:  # source peu détaillée : on demande moins de pixels
            f = px_m / self.min_px
            rw, rh = max(8, int(w * f)), max(8, int(h * f))
        if self.max_px and px_m > self.max_px:
            f = px_m / self.max_px
            rw, rh = int(w * f) + 1, int(h * f) + 1
        if self.kind == 'xyz':
            return self.fetch_xyz(net, bll, w, h, px_m)
        if self.kind == 'wms13':
            p = dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS=self.layer, STYLES='', CRS='EPSG:4326',
                     BBOX=f'{la0:.6f},{lo0:.6f},{la1:.6f},{lo1:.6f}', WIDTH=str(rw), HEIGHT=str(rh), FORMAT=self.fmt)
        elif self.kind == 'wms111':
            p = dict(SERVICE='WMS', VERSION='1.1.1', REQUEST='GetMap', LAYERS=self.layer, STYLES='', SRS='EPSG:4326',
                     BBOX=f'{lo0:.6f},{la0:.6f},{lo1:.6f},{la1:.6f}', WIDTH=str(rw), HEIGHT=str(rh), FORMAT=self.fmt)
        else:  # arcgis
            p = dict(bbox=f'{lo0:.6f},{la0:.6f},{lo1:.6f},{la1:.6f}', bboxSR='4326', imageSR='4326', size=f'{rw},{rh}',
                     format='jpg', adjustAspectRatio='false', f='image')     # sinon ArcGIS agrandit la zone demandée
        a = decode_rgb(net.get(self.url, p))
        ok = valid_mask(a)
        if a.shape[0] != h or a.shape[1] != w:
            big = a.shape[0] > h
            a = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((w, h), Image.BOX if big else Image.BILINEAR)).astype(np.float32)
            ok = np.asarray(Image.fromarray(ok.astype(np.uint8) * 255).resize((w, h), Image.NEAREST)) > 0
        return a, ok

    def fetch_xyz(self, net, bll, w, h, px_m):
        LAT, LON = pixel_grid(bll, w, h)
        latc = (bll[0] + bll[2]) / 2
        z = int(math.ceil(math.log2(MERC * math.cos(math.radians(latc)) / max(px_m, 0.05))))
        z = max(1, min(self.zmax, z))

        def tilexy(z):
            n = 2 ** z
            X = (LON + 180) / 360 * n
            lr = np.radians(LAT)
            Y = (1 - np.log(np.tan(lr) + 1 / np.cos(lr)) / math.pi) / 2 * n
            return X, Y
        X, Y = tilexy(z)
        while z > 1 and (int(X.max()) - int(X.min()) + 1) * (int(Y.max()) - int(Y.min()) + 1) > 100:
            z -= 1; X, Y = tilexy(z)
        out = np.zeros((h, w, 3), np.float32); ok = np.zeros((h, w), bool)
        K = []
        for tx in range(int(X.min()), int(X.max()) + 1):
            for ty in range(int(Y.min()), int(Y.max()) + 1):
                m = (X >= tx) & (X < tx + 1) & (Y >= ty) & (Y < ty + 1)
                if m.any(): K.append((tx, ty, m))
        for (tx, ty, m), b in zip(K, net.plusieurs(lambda k: net.get(self.url.format(z=z, x=k[0], y=k[1]), ok404=True), K)):
            if b is None: continue
            try:
                t = decode_rgb(b)
            except Exception:
                continue
            S = t.shape[0]
            u = np.clip((X[m] - tx) * S - 0.5, 0, S - 1.001); v = np.clip((Y[m] - ty) * S - 0.5, 0, S - 1.001)
            i0 = u.astype(int); j0 = v.astype(int); fu = (u - i0)[:, None]; fv = (v - j0)[:, None]
            out[m] = (t[j0, i0] * (1 - fu) + t[j0, i0 + 1] * fu) * (1 - fv) + (t[j0 + 1, i0] * (1 - fu) + t[j0 + 1, i0 + 1] * fu) * fv
            ok[m] = True
        return out, ok & valid_mask(out)


def photo_sources(user_key=None):
    S = [
        PhotoSource('ign', 'IGN BD ORTHO (Etalab 2.0)', FRANCE, 0.2, 'wms13', IGN_WMS, 'ORTHOIMAGERY.ORTHOPHOTOS', max_px=20),
        PhotoSource('ch', 'swisstopo SWISSIMAGE', SWITZERLAND, 0.1, 'xyz',
                    'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg', zmax=19),
        PhotoSource('es', 'IGN España PNOA (CC BY 4.0)', [(-18.3, 27.5, 4.5, 44.0)], 0.25, 'wms13',
                    'https://www.ign.es/wms-inspire/pnoa-ma', 'OI.OrthoimageCoverage'),
        PhotoSource('nl', 'Beeldmateriaal Nederland / PDOK (CC BY 4.0)', [(3.2, 50.7, 7.3, 53.7)], 0.08, 'wms13',
                    'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0', 'Actueel_orthoHR'),
        PhotoSource('be_vl', 'Digitaal Vlaanderen (licence ouverte)', [(2.5, 50.67, 5.95, 51.52)], 0.25, 'wms13',
                    'https://geo.api.vlaanderen.be/OMWRGBMRVL/wms', 'Ortho'),
        PhotoSource('be_wa', 'SPW Wallonie', [(2.8, 49.45, 6.45, 50.82)], 0.25, 'wms13',
                    'https://geoservices.wallonie.be/arcgis/services/IMAGERIE/ORTHO_LAST/MapServer/WMSServer', '0'),
        PhotoSource('de_by', 'Bayerische Vermessungsverwaltung (CC BY 4.0)', [(8.9, 47.2, 13.9, 50.6)], 0.4, 'wms13',
                    'https://geoservices.bayern.de/od/wms/dop/v1/dop40', 'by_dop40c'),
        PhotoSource('de_nw', 'Geobasis NRW (dl-de/zero-2-0)', [(5.8, 50.3, 9.5, 52.6)], 0.1, 'wms13',
                    'https://www.wms.nrw.de/geobasis/wms_nw_dop', 'nw_dop_rgb'),
        PhotoSource('at', 'basemap.at (CC BY 4.0)', [(9.5, 46.35, 17.2, 49.05)], 0.3, 'xyz',
                    'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg', zmax=18),
        # mêmes photos déjà découpées en tuiles (jusqu'à 2 m) : 0,3 s par demande au lieu de 5 à 30 s, et presque jamais en panne
        PhotoSource('us_tuiles', 'USGS The National Map : Orthoimagery (domaine public)', USA[:1], 2.0, 'xyz',
                    'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', zmax=16),
        PhotoSource('us', 'USGS NAIP (domaine public)', USA[:1], 0.6, 'arcgis',
                    'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'),
    ]
    k = (user_key or '').strip()
    if k.startswith('pk.'):
        S.append(PhotoSource('mapbox', '© Mapbox © Maxar', None, 0.5, 'xyz',
                             'https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}.jpg90?access_token=' + k, zmax=18))
    elif k:
        S.append(PhotoSource('maptiler', '© MapTiler © Maxar', None, 0.5, 'xyz',
                             'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=' + k, zmax=18))
    S += [
        PhotoSource('s2', 'Sentinel-2 cloudless 2024 by EOX (CC BY-NC-SA 4.0, données Copernicus modifiées)', None, 10, 'wms111',
                    'https://tiles.maps.eox.at/wms', 's2cloudless-2024', min_px=10),
        PhotoSource('ign_world', 'Image satellite mondiale via IGN Géoplateforme', None, 40, 'wms13', IGN_WMS,
                    'ORTHOIMAGERY.ORTHOPHOTOS', min_px=45),
    ]
    return S


# ------------------------------------------------------------------------------------------- relief
def wgs_to_lv95(lat, lon):
    """Formules approchées de swisstopo (précision ~1 m)."""
    p = (lat * 3600 - 169028.66) / 10000
    l = (lon * 3600 - 26782.5) / 10000
    E = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p ** 2 - 44.54 * l ** 3
    N = 1200147.07 + 308807.95 * p + 3745.25 * l ** 2 + 76.63 * p ** 2 - 194.56 * l ** 2 * p + 119.79 * p ** 3
    return E, N


class SwissAlti:
    """swissALTI3D (modèle numérique de terrain, données ouvertes swisstopo), niveau réduit 4 m des COG de 1 km."""
    STAC = 'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items'

    def __init__(self, net):
        self.net = net
        self.href = {}       # (E km, N km) -> url du COG 2 m le plus récent
        self.done_q = set()
        self.arr = {}
        self.lock = threading.Lock()
        self.tlocks = {}

    def index(self, bll):
        la0, lo0, la1, lo1 = bll
        key = (round(lo0, 3), round(la0, 3), round(lo1, 3), round(la1, 3))
        if key in self.done_q: return
        url = self.STAC + f'?bbox={lo0:.5f},{la0:.5f},{lo1:.5f},{la1:.5f}&limit=100'
        found = {}
        while url:
            d = json.loads(self.net.get(url, binary=False))
            for f in d.get('features', []):
                m = re.match(r'swissalti3d_(\d{4})_(\d+)-(\d+)', f['id'])
                if not m: continue
                yr, e, n = int(m.group(1)), int(m.group(2)), int(m.group(3))
                for a in f['assets'].values():
                    h = a.get('href', '')
                    if h.endswith('.tif') and '_2_2056_' in h and found.get((e, n), (0,))[0] < yr:
                        found[(e, n)] = (yr, h)
            url = next((l['href'] for l in d.get('links', []) if l.get('rel') == 'next'), None)
        with self.lock:
            for k, (yr, h) in found.items():
                if k not in self.href or self.href[k][0] < yr:
                    self.href[k] = (yr, h)
            self.done_q.add(key)

    def tile(self, k):
        with self.lock:
            if k in self.arr: return self.arr[k]
            lk = self.tlocks.setdefault(k, threading.Lock())
        with lk:
            if k in self.arr: return self.arr[k]
            h = self.href.get(k)
            a = None
            if h:
                url = h[1]
                fetch = lambda o, n: self.net.get(url, headers={'Range': f'bytes={o}-{o + n - 1}'})
                t = Tiff(fetch)
                li = 1 if len(t.levels) > 1 else 0
                a = t.read(li)
                a[(a < -1000) | (a > 9000)] = np.nan
            with self.lock:
                if len(self.arr) > 400: self.arr.pop(next(iter(self.arr)))
                self.arr[k] = a
            return a

    def sample(self, lat, lon):
        E, N = wgs_to_lv95(lat, lon)
        out = np.full(lat.shape, np.nan, np.float32)
        ke = np.floor(E / 1000).astype(int); kn = np.floor(N / 1000).astype(int)
        for k in set(zip(ke.ravel().tolist(), kn.ravel().tolist())):
            a = self.tile(k)
            if a is None: continue
            m = (ke == k[0]) & (kn == k[1])
            S = a.shape[0]; px = 1000.0 / S
            u = np.clip((E[m] - k[0] * 1000) / px - 0.5, 0, S - 1.001); v = np.clip(((k[1] + 1) * 1000 - N[m]) / px - 0.5, 0, S - 1.001)
            i0 = u.astype(int); j0 = v.astype(int); fu = u - i0; fv = v - j0
            out[m] = (a[j0, i0] * (1 - fu) + a[j0, i0 + 1] * fu) * (1 - fv) + (a[j0 + 1, i0] * (1 - fu) + a[j0 + 1, i0 + 1] * fu) * fv
        return out


class UsgsTile(CopTile):
    """USGS 3DEP 1/3 seconde (~10 m) : fichiers de 1° sur le stockage public de l'USGS, lus par morceaux."""
    VIDE = np.nan

    def adresse(self):
        n = f'n{self.lat + 1:02d}w{-self.lon:03d}'
        return f'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{n}/USGS_13_{n}.tif'

    def pixels(self, lat, lon, lv):     # les fichiers débordent un peu du degré : on suit leur calage
        l0 = self.levels[0]
        _, _, _, x0, y0, _ = l0.tie[:6]
        return ((lon - x0) / l0.scale[0] * lv.w / l0.w - 0.5, (y0 - lat) / l0.scale[1] * lv.h / l0.h - 0.5)

    def _block(self, li, tx, ty):
        a = super()._block(li, tx, ty)
        return np.where(a < -1000, np.nan, a) if (a < -1000).any() else a


class UsgsDEM(CopDEM):
    """NaN là où l'USGS n'a pas de fichier (Mexique, Canada, océan, une partie de l'Alaska)."""
    TUILE = UsgsTile


USGS_3DEP = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'


def usgs_dem(net, bll, w, h):
    la0, lo0, la1, lo1 = bll
    b = net.get(USGS_3DEP, dict(bbox=f'{lo0:.6f},{la0:.6f},{lo1:.6f},{la1:.6f}', bboxSR='4326', imageSR='4326', size=f'{w},{h}',
                                adjustAspectRatio='false', format='tiff', pixelType='F32', compression='None', noData='-99999',
                                interpolation='RSP_BilinearInterpolation', f='image'), timeout=180)
    a = Tiff.from_bytes(b).read(0)
    a[~np.isfinite(a) | (a < -1000)] = np.nan
    return a
