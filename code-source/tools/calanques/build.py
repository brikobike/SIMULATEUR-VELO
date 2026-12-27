# Calanques de Piana (D81, entre Porto et Piana) : roches d'après le relevé laser de l'IGN (LiDAR HD, pas de 1 m).
# usage : python3 build.py ../../src/assets/calanques.bin [dossier de cache]        (pip install numpy scipy pillow pyproj)
# Le modèle de surface (MNS) garde les aiguilles que le modèle de terrain (MNT) efface ; la photo infrarouge dit où il y a
# des arbres (là, on prend le terrain). Sortie, compressée gzip :
#   uint32 longueur, JSON {la0, lo0, g:[grilles]}, puis pour chaque grille : hauteurs (int16, dm, différence avec la case de
#   gauche, octets bas puis octets hauts) et roche (uint8 : 0 ou 1 = sol, 255 = roche nue).
# Grille « sol » : le terrain sans les roches (elle remplace le relief du parcours, à 20 m près, dans la zone).
import sys, os, io, json, struct, gzip, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy import ndimage as N
from PIL import Image, ImageDraw
import pyproj

OUT, CACHE = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else '/tmp/calanques'); os.makedirs(CACHE, exist_ok=True)
X0, Y0, X1, Y1 = 1165500, 6142500, 1168500, 6145500          # Lambert 93
LA0, LO0 = 42.2480, 8.6560; KX, KZ = np.cos(np.radians(LA0)) * 111320, 110540
# axe de la D81 dans les calanques, de Porto vers Piana [lat, lon] (BD TOPO)
ROAD = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'd81.json')))
WMS = 'https://data.geopf.fr/wms-r?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:2154'


def tile(layer, x, y, fmt, style):
    p = os.path.join(CACHE, f'{layer}_{x}_{y}')
    if not os.path.exists(p):
        b = subprocess.run(['curl', '-sS', '--fail', '--retry', '4', '-m', '90', f'{WMS}&LAYERS={layer}&STYLES={style}&BBOX={x},{y},{x + 500},{y + 500}&WIDTH=500&HEIGHT=500&FORMAT={fmt}'], capture_output=True, check=True).stdout
        open(p, 'wb').write(b)
    return open(p, 'rb').read()


def load(layer, img=False):
    A = np.zeros((Y1 - Y0, X1 - X0) + ((3,) if img else ()), np.uint8 if img else np.float32)
    def f(q):
        x, y = q; b = tile(layer, x, y, 'image/jpeg' if img else 'image/x-bil;bits=32', '' if img else 'normal')
        A[Y1 - y - 500:Y1 - y, x - X0:x - X0 + 500] = np.array(Image.open(io.BytesIO(b)).convert('RGB')) if img else np.frombuffer(b, np.float32).reshape(500, 500)
    with ThreadPoolExecutor(6) as e: list(e.map(f, [(x, y) for x in range(X0, X1, 500) for y in range(Y0, Y1, 500)]))
    return A


L = 'IGNF_LIDAR-HD_%s_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'
S, T, IRC = load(L % 'MNS'), load(L % 'MNT'), load('ORTHOIMAGERY.ORTHOPHOTOS.IRC', True).astype(np.float32)
sea = (T < 0.5); T = np.where(T < -50, 0, T); S = np.where(S < -50, 0, S)
tr = pyproj.Transformer.from_crs(4326, 2154, always_xy=True)
road = [tr.transform(lo, la) for la, lo in ROAD]
im = Image.new('L', (X1 - X0, Y1 - Y0), 255); ImageDraw.Draw(im).line([(x - X0, Y1 - y) for x, y in road], fill=0, width=1)
D = N.distance_transform_edt(np.array(im))

# bâtiments (BD TOPO) : jamais pris pour de la roche
u = "https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment&outputFormat=application/json&SRSNAME=EPSG:2154&COUNT=5000&CQL_FILTER=BBOX(geometrie,%d,%d,%d,%d,'EPSG:2154')" % (X0, Y0, X1, Y1)
bim = Image.new('L', (X1 - X0, Y1 - Y0), 0); bd = ImageDraw.Draw(bim); nb = 0
for f in json.loads(subprocess.run(['curl', '-sS', '--fail', '--retry', '4', u.replace("'", '%27')], capture_output=True, check=True).stdout)['features']:
    g = f['geometry']['coordinates']
    for poly in (g if f['geometry']['type'] == 'MultiPolygon' else [g]): bd.polygon([(p[0] - X0, Y1 - p[1]) for p in poly[0]], fill=1); nb += 1
bat = N.binary_dilation(np.array(bim) > 0, iterations=4); print('bâtiments', nb)

# toutes les autres routes et pistes (BD TOPO), claires sur la photo elles aussi
rim = Image.new('L', (X1 - X0, Y1 - Y0), 255); rd = ImageDraw.Draw(rim); nr = 0
for f in json.loads(subprocess.run(['curl', '-sS', '--fail', '--retry', '4', u.replace('batiment', 'troncon_de_route').replace("'", '%27')], capture_output=True, check=True).stdout)['features']:
    if f['properties'].get('nature') in ('Sentier', 'Escalier'): continue
    g = f['geometry']['coordinates']
    for l in (g if f['geometry']['type'] == 'MultiLineString' else [g]): rd.line([(p[0] - X0, Y1 - p[1]) for p in l], fill=0, width=1); nr += 1
DR = np.minimum(D, N.distance_transform_edt(np.array(rim))); print('routes', nr)

# végétation : proche infrouge fort devant le rouge
ndvi = (IRC[..., 0] - IRC[..., 1]) / (IRC[..., 0] + IRC[..., 1] + 12)
veg = N.gaussian_filter((ndvi > 0.14).astype(np.float32), 1.2) > 0.5
# 12.70 (Patrick : « beaucoup trop anguleux et pointues ») : le terrain (MNT) garde déjà presque toute la roche ; ce que le MNS a en
# plus, c'est surtout des ARBRES, qui devenaient des aiguilles. On ne prend le MNS que là où la photo montre de la roche nue et
# claire sur plusieurs mètres, au milieu d'autres roches ; et rien de plus étroit que 5 m ne dépasse.
lum = N.gaussian_filter(IRC.sum(2), 1.0); disk = lambda r: np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r + 0.3
bare = (N.gaussian_filter(ndvi, 1.0) < 0.10) & (lum > 150) & ~bat & ~sea
away = DR > 8                                                                                # la chaussée est claire aussi
dens = N.gaussian_filter((bare & away).astype(np.float32), 14) / np.maximum(N.gaussian_filter(away.astype(np.float32), 14), 0.2)
solid = N.binary_opening(bare & (dens > 0.22), disk(2))
w = N.gaussian_filter(solid.astype(np.float32), 1.2)
H = T + np.clip(N.median_filter(S - T, 5), 0, 14) * np.clip(w * 1.6 - 0.4, 0, 1)
H = N.gaussian_filter(N.grey_opening(H, footprint=disk(2)), 0.8)
# sol sans les roches : ouverture morphologique (ôte ce qui dépasse sur moins de 30 m), lissée
low = N.grey_opening(T[::2, ::2], size=(15, 15)); low = N.zoom(N.gaussian_filter(low, 3), 2, order=1)
gy, gx = np.gradient(N.gaussian_filter(T, 1.5)); slope = np.hypot(gx, gy)
up = H - low
rock = bare & (dens > 0.16) & ((up > 1.3) | (slope > 0.75)) & (DR > 3)
rock &= ~((DR < 9) & (slope < 0.6))                                                      # chaussée, parkings, accotements
rock = N.binary_closing(rock, disk(2)) & (DR > 3) & ~bat & ~sea
lab, n = N.label(rock); size = N.sum(rock, lab, range(n + 1)); rock &= size[lab] > 90       # pas de miettes
R = np.clip(N.gaussian_filter(rock.astype(np.float32), 1.3) * 1.35, 0, 1)
print('roche', '%.0f %%' % (rock[D < 500].mean() * 100), 'hauteur au-dessus du sol 90/99/max', np.percentile(up[rock & (D < 500)], [90, 99, 100]).round(1))
# sous la roche, le sol passe nettement dessous ; ailleurs c'est le vrai terrain
deep = N.gaussian_filter(N.minimum_filter(T, 9), 3) - 2.5
G = np.where(R > 0.05, np.minimum(T, deep), T); G = N.gaussian_filter(G, 2.0)
H = np.where(R > 0.02, H, np.minimum(H, T)) - 2.2 * (1 - R)                              # le bord de la roche plonge sous le sol

inv = pyproj.Transformer.from_crs(4326, 2154, always_xy=True)
near = D < 640
yy, xx = np.nonzero(near); back = pyproj.Transformer.from_crs(2154, 4326, always_xy=True)
lo, la = back.transform(xx[::50] + X0, Y1 - yy[::50]); BX, BZ = (lo - LO0) * KX, -(la - LA0) * KZ
bx0, bx1, bz0, bz1 = np.floor(BX.min() / 96) * 96, np.ceil(BX.max() / 96) * 96, np.floor(BZ.min() / 96) * 96, np.ceil(BZ.max() / 96) * 96


def grid(st, A, sig, far):
    nx, nz = int(round((bx1 - bx0) / st)) + 1, int(round((bz1 - bz0) / st)) + 1
    x, z = np.meshgrid(bx0 + np.arange(nx) * st, bz0 + np.arange(nz) * st)
    e, n_ = inv.transform(LO0 + x / KX, LA0 - z / KZ); c = [Y1 - n_ - 0.5, e - X0 - 0.5]
    f = lambda a, s: N.map_coordinates(N.gaussian_filter(a, s) if s else a, c, order=1, mode='nearest')
    d = N.map_coordinates(D, c, order=1, mode='constant', cval=9999)
    return f(A, sig), f(R, sig), d, dict(x0=float(bx0), z0=float(bz0), nx=nx, nz=nz, st=st)


blob, meta = b'', []
for name, st, A, sig, far in (('sol', 8, G, 2.5, 640), ('loin', 4, H, 1.0, 600), ('pres', 1.5, H, 0, 62)):
    h, r, d, m = grid(st, A, sig, far); m['n'] = name
    if name == 'sol': r = np.clip((far - d) / 120, 0, 1); keep = d < far                  # poids : raccord avec le relief du parcours
    else: r = np.where(d < far, r, 0); keep = N.binary_dilation(r > 0.033, np.ones((3, 3)), iterations=2)   # avec les coins : un sommet sans hauteur donnait une aiguille
    q = np.round(h * 10).astype(np.int32)
    ix = np.where(keep, np.arange(q.shape[1]), 0); np.maximum.accumulate(ix, 1, out=ix); q = np.take_along_axis(q, ix, 1)      # hors zone : valeur répétée
    if name != 'sol': q = (q // 2) * 2
    dq = np.diff(q, axis=1, prepend=0).astype(np.int16).view(np.uint16).ravel()
    rb = np.where(keep, np.round(r * (255 if name == 'sol' else 15)) * (1 if name == 'sol' else 17), 0).astype(np.uint8)
    if name == 'pres': rb[(rb == 0) & (d < 62)] = 1                                       # 1 = sol, mais zone couverte par la grille fine
    b = (dq & 255).astype(np.uint8).tobytes() + (dq >> 8).astype(np.uint8).tobytes() + rb.tobytes()
    print(name, q.shape, 'cases de roche', int((rb > 0).sum()), len(gzip.compress(b, 9)) // 1024, 'Ko'); meta.append(m); blob += b
    if name == 'pres': np.savez(os.path.join(CACHE, 'dbg.npz'), q=q, rb=rb)
j = json.dumps(dict(la0=LA0, lo0=LO0, g=meta)).encode()
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True); open(OUT, 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9, mtime=0)); print(OUT, os.path.getsize(OUT) // 1024, 'Ko')
