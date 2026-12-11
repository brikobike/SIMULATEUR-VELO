# Prétraitement du décor réel autour d'un parcours GPX (IGN Géoplateforme)
# usage : python3 build.py defaultRoute.js sortie.bin
import sys, io, json, math, struct, gzip, collections
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from common import *

route = load_route(sys.argv[1])
pts = route['pts']
F = Frame(pts[0][0], pts[0][1])
P = np.array([F.xz(a, b) for a, b, _ in pts])

# --- tracé densifié tous les 25 m
dens = [P[0]]
for k in range(1, len(P)):
    a, b = P[k - 1], P[k]
    n = max(1, int(np.hypot(*(b - a)) / 25))
    for t in range(1, n + 1):
        dens.append(a + (b - a) * t / n)
dens = np.array(dens)
print('points densifiés', len(dens))

# --- grille de hachage pour distance à la route
HC = 250
hmap = collections.defaultdict(list)
for k, (x, z) in enumerate(dens):
    hmap[(int(x // HC), int(z // HC))].append(k)


def dist_route(x, z, maxd):
    r = int(maxd // HC) + 1
    ci, cj = int(x // HC), int(z // HC)
    best = 1e18
    for i in range(ci - r, ci + r + 1):
        for j in range(cj - r, cj + r + 1):
            for k in hmap.get((i, j), ()):
                d = (dens[k, 0] - x) ** 2 + (dens[k, 1] - z) ** 2
                if d < best: best = d
    return math.sqrt(best)


# --- tuiles fines
tiles = set()
for x, z in dens[::4]:
    for i in range(int((x - CORRIDOR) // FT), int((x + CORRIDOR) // FT) + 1):
        for j in range(int((z - CORRIDOR) // FT), int((z + CORRIDOR) // FT) + 1):
            dx = max(i * FT - x, 0, x - (i + 1) * FT)
            dz = max(j * FT - z, 0, z - (j + 1) * FT)
            if dx * dx + dz * dz < CORRIDOR ** 2:
                tiles.add((i, j))
tiles = sorted(tiles)
print('tuiles fines', len(tiles))
BT = 4  # tuiles par bloc
blocks = collections.defaultdict(list)
for i, j in tiles:
    blocks[(i // BT, j // BT)].append((i, j))
print('blocs', len(blocks))


def block_bounds(bi, bj, size, margin):
    x0, z0 = bi * size - margin, bj * size - margin
    x1, z1 = (bi + 1) * size + margin, (bj + 1) * size + margin
    lat_max, lon_min = F.ll(x0, z0)
    lat_min, lon_max = F.ll(x1, z1)
    return (x0, z0, x1, z1), (lat_min, lon_min, lat_max, lon_max)


def bilinear(img, u, v):
    # img (h,w[,c]) ; u,v en pixels (centres à +0.5)
    h, w = img.shape[:2]
    u = np.clip(u - 0.5, 0, w - 1.001); v = np.clip(v - 0.5, 0, h - 1.001)
    i0 = np.floor(u).astype(int); j0 = np.floor(v).astype(int)
    fu = u - i0; fv = v - j0
    if img.ndim == 3: fu = fu[..., None]; fv = fv[..., None]
    a = img[j0, i0]; b = img[j0, i0 + 1]; c = img[j0 + 1, i0]; d = img[j0 + 1, i0 + 1]
    return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv


def fetch_raster(bounds_xz, bounds_ll, px):
    (x0, z0, x1, z1), (la0, lo0, la1, lo1) = bounds_xz, bounds_ll
    w = int(round((x1 - x0) / px)); h = int(round((z1 - z0) / px))
    dem = np.frombuffer(wms('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', 'image/x-bil;bits=32', la0, lo0, la1, lo1, w, h), '<f4').reshape(h, w).copy()
    sea = dem < -50
    dem[sea] = -12
    jpg = wms('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg', la0, lo0, la1, lo1, w, h)
    im = Image.open(io.BytesIO(jpg)).convert('RGB')
    return dem, im, sea


VEG = {'Forêt fermée de feuillus': 1, 'Forêt fermée de conifères': 2, 'Forêt fermée mixte': 3,
       'Forêt ouverte': 4, 'Bois': 1, 'Zone arborée': 4, 'Peupleraie': 1, 'Haie': 4,
       'Lande ligneuse': 5, 'Lande': 5, 'Verger': 6, 'Vigne': 6}
veg_seen = collections.Counter()


def poly_rings(geom):
    t = geom['type']; c = geom['coordinates']
    if t == 'Polygon': return [c]
    if t == 'MultiPolygon': return c
    return []


def do_block(key):
    bi, bj = key
    bxz, bll = block_bounds(bi, bj, BT * FT, 60)
    dem, im, sea = fetch_raster(bxz, bll, 10)
    col = np.asarray(im.filter(ImageFilter.BoxBlur(1))).astype(np.float32)
    x0, z0, x1, z1 = bxz
    W, H = dem.shape[1], dem.shape[0]
    # végétation BD TOPO rasterisée à 10 m
    vimg = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(vimg)
    feats = wfs_all('BDTOPO_V3:zone_de_vegetation', bll[1], bll[0], bll[3], bll[2], 'nature,geometrie')
    toxy = lambda ring: [((F.xz(p[1], p[0])[0] - x0) / 10, (F.xz(p[1], p[0])[1] - z0) / 10) for p in ring]
    for f in feats:
        nat = f['properties'].get('nature'); veg_seen[nat] += 1
        cls = VEG.get(nat, 0)
        if not cls or not f.get('geometry'): continue
        for poly in poly_rings(f['geometry']):
            dr.polygon(toxy(poly[0]), fill=cls)
            for hole in poly[1:]: dr.polygon(toxy(hole), fill=0)
    veg = np.asarray(vimg)
    out = {}
    g = np.arange(FN) * FS
    for (i, j) in blocks[key]:
        X, Z = np.meshgrid(i * FT + g, j * FT + g)
        u = (X - x0) / 10; v = (Z - z0) / 10
        h = bilinear(dem, u, v)
        c = bilinear(col, u, v)
        vg = veg[np.clip(v.astype(int), 0, H - 1), np.clip(u.astype(int), 0, W - 1)]
        out[(i, j)] = (h, c, vg)
    # bâtiments
    bfe = wfs_all('BDTOPO_V3:batiment', bll[1], bll[0], bll[3], bll[2], 'hauteur,nombre_d_etages,usage_1,construction_legere,geometrie')
    blds = []
    for f in bfe:
        if not f.get('geometry'): continue
        pr = f['properties']
        for poly in poly_rings(f['geometry'])[:1]:
            ring = [F.xz(p[1], p[0]) for p in poly[0]]
            cx = sum(p[0] for p in ring) / len(ring); cz = sum(p[1] for p in ring) / len(ring)
            if not (x0 + 60 <= cx < x1 - 60 and z0 + 60 <= cz < z1 - 60): continue  # évite les doublons entre blocs
            hgt = pr.get('hauteur') or ((pr.get('nombre_d_etages') or 0) * 3) or 6
            blds.append((cx, cz, float(hgt), pr.get('usage_1') or '', ring[:-1] if ring[0] == ring[-1] else ring))
    return key, out, blds


fine, buildings = {}, []
with ThreadPoolExecutor(6) as ex:
    for n, (key, out, blds) in enumerate(ex.map(do_block, list(blocks))):
        fine.update(out); buildings += blds
        if n % 10 == 0: print('bloc', n, '/', len(blocks), flush=True)
print('végétation BD TOPO :', veg_seen.most_common())
# garder les bâtiments proches du tracé
buildings = [b for b in buildings if dist_route(b[0], b[1], 700) < 700 and len(b[4]) >= 3]
print('bâtiments gardés', len(buildings))

# --- grille grossière
mnx, mnz = dens.min(0) - CMARGIN; mxx, mxz = dens.max(0) + CMARGIN
cx0, cz0 = math.floor(mnx / 1000) * 1000, math.floor(mnz / 1000) * 1000
cnx = int((mxx - cx0) // CS) + 2; cnz = int((mxz - cz0) // CS) + 2
CH = np.zeros((cnz, cnx), np.float32); CC = np.zeros((cnz, cnx, 3), np.float32)
CB = 16000
cblocks = [(bi, bj) for bi in range(int(cx0 // CB), int((cx0 + cnx * CS) // CB) + 1) for bj in range(int(cz0 // CB), int((cz0 + cnz * CS) // CB) + 1)]


def do_cblock(key):
    bi, bj = key
    bxz, bll = block_bounds(bi, bj, CB, 300)
    dem, im, sea = fetch_raster(bxz, bll, 25)
    col = np.asarray(im.filter(ImageFilter.BoxBlur(2))).astype(np.float32)
    return key, bxz, dem, col


with ThreadPoolExecutor(6) as ex:
    for key, bxz, dem, col in ex.map(do_cblock, cblocks):
        x0, z0, x1, z1 = bxz
        xs = cx0 + np.arange(cnx) * CS; zs = cz0 + np.arange(cnz) * CS
        ii = np.where((xs >= key[0] * CB) & (xs < (key[0] + 1) * CB))[0]
        jj = np.where((zs >= key[1] * CB) & (zs < (key[1] + 1) * CB))[0]
        if not len(ii) or not len(jj): continue
        X, Z = np.meshgrid(xs[ii], zs[jj])
        u = (X - x0) / 25; v = (Z - z0) / 25
        CH[np.ix_(jj, ii)] = bilinear(dem, u, v)
        CC[np.ix_(jj, ii)] = bilinear(col, u, v)
print('grille grossière', cnx, cnz)

# --- altitude IGN le long du tracé (RGE ALTI, API altimétrie)
def alti(chunk):
    lats = '|'.join(f'{p[0]:.6f}' for p in chunk); lons = '|'.join(f'{p[1]:.6f}' for p in chunk)
    d = json.loads(get('https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json',
                       dict(lon=lons, lat=lats, resource='ign_rge_alti_wld', zonly='true'), binary=False))
    return d['elevations']
chunks = [pts[k:k + 150] for k in range(0, len(pts), 150)]
with ThreadPoolExecutor(4) as ex:
    eles = [e for r in ex.map(alti, chunks) for e in r]
eles = [e if e > -50 else 0.0 for e in eles]
newpts = [[p[0], p[1], round(e, 1)] for p, e in zip(pts, eles)]
diff = np.array(eles) - np.array([p[2] for p in pts])
print('écart GPX/IGN : moyenne %.1f m, médiane abs %.1f m, max %.1f m' % (diff.mean(), np.median(abs(diff)), abs(diff).max()))

# --- écriture binaire
enc_h = lambda h: np.clip(np.round((h + 20) * 10), 0, 65535).astype('<u2')
enc_c = lambda c: np.clip(np.round(c), 0, 255).astype(np.uint8)
buf = io.BytesIO()
def sec(b):
    buf.write(b)
    while buf.tell() % 4: buf.write(b'\0')
tl = sorted(fine)
sec(np.array(tl, '<i2').tobytes())
sec(np.concatenate([enc_h(fine[t][0]).ravel() for t in tl]).tobytes())
sec(np.concatenate([enc_c(fine[t][1]).ravel() for t in tl]).tobytes())
sec(np.concatenate([fine[t][2].astype(np.uint8).ravel() for t in tl]).tobytes())
sec(enc_h(CH).tobytes()); sec(enc_c(CC).tobytes())
USE = {'Résidentiel': 1, 'Agricole': 2, 'Religieux': 3, 'Industriel': 4, 'Commercial et services': 5, 'Annexe': 6}
cnt = np.array([len(b[4]) for b in buildings], '<u2')
sec(cnt.tobytes())
sec(np.array([min(255, round(b[2] * 4)) for b in buildings], np.uint8).tobytes())
sec(np.array([USE.get(b[3], 0) for b in buildings], np.uint8).tobytes())
sec(np.array([c for b in buildings for p in b[4] for c in p], '<f4').tobytes())
header = dict(lat0=F.lat0, lon0=F.lon0, FT=FT, FS=FS, FN=FN, ntiles=len(tl),
              coarse=dict(x0=cx0, z0=cz0, nx=cnx, nz=cnz, step=CS), nb=len(buildings), source='IGN Géoplateforme : RGE ALTI, BD ORTHO, BD TOPO')
hb = json.dumps(header).encode()
hb += b' ' * ((4 - len(hb) % 4) % 4)
raw = struct.pack('<I', len(hb)) + hb + buf.getvalue()
gz = gzip.compress(raw, 9)
open(sys.argv[2], 'wb').write(gz)
json.dump({'name': route['name'], 'pts': newpts}, open(sys.argv[2] + '.route.json', 'w'), separators=(',', ':'))
print('brut %.1f Mo, gzip %.1f Mo' % (len(raw) / 1e6, len(gz) / 1e6))
