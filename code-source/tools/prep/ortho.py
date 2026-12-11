# Tuiles de photo aérienne IGN (BD ORTHO) fines le long du parcours, pour texturer le sol près de la route.
# usage : python3 ortho.py route.json sortie.bin [m_par_pixel] [couloir_m]
import sys, io, json, math, struct, collections
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from common import *

route = load_route(sys.argv[1]); pts = route['pts']
RES = float(sys.argv[3]) if len(sys.argv) > 3 else 2.0
COR = float(sys.argv[4]) if len(sys.argv) > 4 else 420
OT = 480
PX = int(OT / RES)
F = Frame(pts[0][0], pts[0][1])
P = np.array([F.xz(a, b) for a, b, _ in pts])
dens = [P[0]]
for k in range(1, len(P)):
    a, b = P[k - 1], P[k]; n = max(1, int(np.hypot(*(b - a)) / 25))
    for t in range(1, n + 1): dens.append(a + (b - a) * t / n)
tiles = set()
for x, z in dens:
    for i in range(int((x - COR) // OT), int((x + COR) // OT) + 1):
        for j in range(int((z - COR) // OT), int((z + COR) // OT) + 1):
            dx = max(i * OT - x, 0, x - (i + 1) * OT); dz = max(j * OT - z, 0, z - (j + 1) * OT)
            if dx * dx + dz * dz < COR * COR: tiles.add((i, j))
tiles = sorted(tiles)
print('tuiles ortho', len(tiles), 'px', PX)


def fetch(t):
    i, j = t
    # demi-pixel de marge pour que les centres de pixels tombent juste
    lat_max, lon_min = F.ll(i * OT, j * OT); lat_min, lon_max = F.ll((i + 1) * OT, (j + 1) * OT)
    raw = wms('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg', lat_min, lon_min, lat_max, lon_max, PX * 2, PX * 2)
    im = Image.open(io.BytesIO(raw)).convert('RGB').resize((PX, PX), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=72, method=5)
    return t, b.getvalue()

out = {}
with ThreadPoolExecutor(8) as ex:
    for n, (t, data) in enumerate(ex.map(fetch, tiles)):
        out[t] = data
        if n % 200 == 0: print(n, flush=True)
hdr = dict(lat0=F.lat0, lon0=F.lon0, OT=OT, PX=PX, n=len(tiles))
hb = json.dumps(hdr).encode(); hb += b' ' * ((4 - len(hb) % 4) % 4)
idx = np.array([(i, j) for i, j in tiles], '<i2').ravel().tobytes()
lens = np.array([len(out[t]) for t in tiles], '<u4').tobytes()
blob = b''.join(out[t] for t in tiles)
open(sys.argv[2], 'wb').write(struct.pack('<I', len(hb)) + hb + idx + lens + blob)
print('taille %.1f Mo, moyenne %.1f Ko/tuile' % (len(blob) / 1e6, len(blob) / len(tiles) / 1e3))
