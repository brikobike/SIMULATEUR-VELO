"""Vraies façades, sans intervention : photos 360 libres (Panoramax) -> image redressée de chaque mur côté route.
1. photos à moins de 45 m du parcours ; 2. recalage : la ligne des toits de la photo doit tomber sur celle des immeubles (IGN) ;
3. pour chaque mur, meilleure photo (en face, près, bien calée, sans arbre ni ciel devant), redressée ; 4. WebP d'environ 10 Ko.
Usage : vraies_facades.py batiments.json photos.json origine.json sortie.json   (batiments : {o:[{id,h,pts,g:{ymin,top}}],R:[[s,x,z,e]]}, mètres)"""
import base64, io, json, math, os, sys, time, urllib.request, multiprocessing as mp
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

A = np.radians(np.arange(0, 360, 1.5)); CACHE = os.environ.get('CACHE', '/tmp/vf/cache'); PX = 30

def charge(url, p):
    if not os.path.exists(p):
        for e in range(3):
            try:
                with urllib.request.urlopen(url, timeout=60) as r: d = r.read()
                open(p + '.t%d' % os.getpid(), 'wb').write(d); os.replace(p + '.t%d' % os.getpid(), p); break
            except Exception:
                if e == 2: return None
                time.sleep(1 + e)
    return p

def toits(x, z, y, yaw, S, qui=False):
    dx = np.sin(A + yaw)[:, None]; dz = -np.cos(A + yaw)[:, None]; ax, az, bx, bz, t = S.T; ax = ax - x; az = az - z; ex = bx - x - ax; ez = bz - z - az
    D = dx * ez - dz * ex; D = np.where(abs(D) < 1e-9, 1e-9, D); r = (ax * ez - az * ex) / D; u = (ax * dz - az * dx) / D
    q = np.where((r > 1.0) & (u >= 0) & (u <= 1), (t - y) / np.maximum(r, .1), 0)
    return q.argmax(1) if qui else np.degrees(np.arctan(q.max(1))).clip(0)

estciel = lambda c: ((c[..., 2] > c[..., 0] + 12) & (c[..., 2] >= c[..., 1] - 2) & (c[..., 2] > 70)) | ((c.min(-1) > 205) & (c[..., 2] >= c[..., 0] - 6))

def ligne(im, az):
    h, w = im.shape[:2]; hh = h // 2; e = []
    for a in np.degrees(A):
        c = int(((a - az + 180) % 360) / 360 * w) % w; s = estciel(im[:hh, max(0, c - 2):c + 3].astype(float).mean(1))
        s = np.convolve(s, np.ones(9) / 9, 'same') > .5; k = np.argmax(~s[10:]) + 10 if (~s[10:]).any() else hh; e.append(90 - k / h * 180)
    return np.array(e)

def cale(f):
    im = Image.open(f['sd']).convert('RGB').resize((1440, 720)); sk = ligne(np.asarray(im), f['az']); x, z = f['x'], f['z']; v = sk < 88
    S = f['S']; y = f['y']
    if v.sum() < 60 or not len(S): return None
    K = set()
    for i in (-4.5, 0, 4.5):
        for j in (-4.5, 0, 4.5): K |= set(toits(x + i, z + j, y, 0, S, True).tolist())
    S = S[sorted(K)]; cout = lambda p: np.minimum(abs(toits(x + p[0], z + p[1], y, math.radians(p[2]), S) - sk)[v], 9).mean()
    best = (cout((0, 0, 0)), (0, 0, 0))
    for pas, n in ((1.5, 3), (.75, 2), (.35, 2), (.15, 2)):
        c = best[1]
        for i in range(-n, n + 1):
            for j in range(-n, n + 1):
                for k in range(-2, 3):
                    p = (c[0] + i * pas, c[1] + j * pas, c[2] + k * pas * 1.2); q = cout(p) + .03 * math.hypot(p[0], p[1])
                    if q < best[0]: best = (q, p)
    p = best[1]; t = toits(x + p[0], z + p[1], y, math.radians(p[2]), S); g = (t > 9) & v
    return dict(id=f['id'], x=x + p[0], z=z + p[1], y=y, yaw=p[2], az=f['az'], q=float((abs(t - sk) < 1.3)[g].mean()) if g.sum() > 12 else 0, bon=(abs(t - sk) < 1.6).astype(int).tolist(), hd=f['hd'])

_im = {}
def photo(p):
    if p not in _im:
        if len(_im) > 5: _im.pop(next(iter(_im)))
        _im[p] = np.asarray(Image.open(p).convert('RGB'))
    return _im[p]

def redresse(r, p, a, c, l, y0, y1, s=PX):
    im = photo(p); h, w = im.shape[:2]; W, H = max(4, int(l * s)), int((y1 - y0) * s); U, V = np.meshgrid((np.arange(W) + .5) / W, y1 - (np.arange(H) + .5) / s)
    x = a[0] + (c[0] - a[0]) * U - r['x']; z = a[1] + (c[1] - a[1]) * U - r['z']; y = V - r['y']; b = np.degrees(np.arctan2(x, -z)) - r['yaw']
    px = ((b - r['az'] + 180) % 360) / 360 * w - .5; py = (90 - np.degrees(np.arctan2(y, np.hypot(x, z)))) / 180 * h - .5
    i = np.floor(px).astype(int); j = np.floor(py).astype(int).clip(0, h - 2); fx = (px - i)[..., None]; fy = (py - j)[..., None].clip(0, 1); g = lambda i, j: im[j, i % w].astype(np.float32)
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy

def sansciel(im, s, h):   # im va 3 m plus haut que le mur : enlève le ciel au-dessus du toit ; None si trop de ciel dans la façade
    n = 3 * s; top = im[:s]; c0 = top.mean(0); ok = estciel(c0); d = np.abs(im - c0).max(-1) < 48; run = np.cumprod(d | (np.arange(len(im)) < s)[:, None], 0).sum(0); run = np.where(ok, run, 0)
    e = int(np.percentile(run, 60)); e = max(e + 2 if e > n * .5 else n, n); e = min(e, len(im) - 8)
    if e - n > .24 * h * s: return None
    k = im[e:]; m = (np.arange(len(im))[:, None] < run)[e:]
    return None if m.mean() > .05 else k

def note(im):
    x = im[::4, ::4].reshape(-1, 3); r, g, b = x.T; brule = (x.min(1) > 243).mean(); noir = (x.max(1) < 38).mean(); vert = ((g > r + 4) & (g > b + 12) & (g < 170)).mean(); ciel = ((b > r + 35) & (b > g + 12) & (b > 120)).mean()
    return max(0, 1 - 1.6 * brule - 1.2 * noir - 2.8 * vert - 1.2 * ciel)

def lumiere(im):   # même exposition pour toutes ; couleurs un peu adoucies, le rendu les ravive
    lu = np.percentile(im @ [.3, .59, .11], 70); x = im * np.clip(172 / max(lu, 1), .7, 1.9); g = (x @ [.3, .59, .11])[..., None]; return np.clip(g + (x - g) * .86, 0, 255)

def mur(t):
    V, (a, c, l, y0, h) = t; best = None
    for sc, r, d, co in V:
        p = CACHE + '/hd_' + r['id'] + '.jpg'
        if not os.path.exists(p): continue
        im = sansciel(redresse(r, p, a, c, l, y0, y0 + h + 3), PX, h)
        if im is None: continue
        n = note(im)
        if n > .62 and (best is None or sc * n ** 1.5 > best[0]): best = (sc * n ** 1.5, im, d, r['id'])
    if not best: return None
    x = lumiere(best[1]); lu = x @ [.3, .59, .11]; teinte = '#%02x%02x%02x' % tuple(np.median(x[(lu > np.percentile(lu, 50)) & (lu < np.percentile(lu, 88))], 0).astype(int)); k = Image.fromarray(np.uint8(x)); f = io.BytesIO(); k.save(f, 'WEBP', quality=70, method=6); return f.getvalue(), teinte, best[2]

def main(B, F, O, sortie):
    T0 = time.time(); os.makedirs(CACHE, exist_ok=True); J = json.load(open(B)); lat0, lon0 = json.load(open(O)); kx = math.cos(math.radians(lat0)) * 111320; b = [o for o in J['o'] if o['g']]; E = np.array(J['R'])[:, 3]; R = np.array(J['R'])[:, 1:3]
    S = np.array([[*o['pts'][i - 1], *o['pts'][i], o['g']['ymin'] + o['h']] for o in b for i in range(len(o['pts']))]); cen = np.array([np.mean(o['pts'], 0) for o in b]); bas = np.array([o['g']['ymin'] for o in b])
    P = []
    for f in json.load(open(F)):
        q = f['properties']
        if (q.get('pers:interior_orientation') or {}).get('field_of_view') != 360 or 'openstreetmap.fr' in f['assets']['sd']['href']: continue
        lo, la = f['geometry']['coordinates'][:2]; x = (lo - lon0) * kx; z = (lat0 - la) * 110540
        if np.hypot(*(R - [x, z]).T).min() > 45: continue
        dr = np.hypot(*(R - [x, z]).T); k = dr.argmin(); near = np.hypot(*(cen - [x, z]).T).argsort()[:4]; d = np.hypot((S[:, 0] + S[:, 2]) / 2 - x, (S[:, 1] + S[:, 3]) / 2 - z)
        P.append(dict(id=f['id'], x=x, z=z, y=(E[k] if dr[k] < 12 else float(bas[near].mean())) + 2.5, az=q['view:azimuth'], S=S[d < 160], url=f['assets']['sd']['href'], hd=f['assets']['hd']['href']))
    with ThreadPoolExecutor(8) as e:
        for f, p in zip(P, e.map(lambda f: charge(f['url'], CACHE + '/sd_' + f['id'] + '.jpg'), P)): f['sd'] = p
    P = [f for f in P if f['sd']]; T1 = time.time()
    with mp.get_context('fork').Pool() as pool: C = [r for r in pool.map(cale, P, chunksize=4) if r and r['q'] > .12]
    T2 = time.time(); X = np.array([[r['x'], r['z']] for r in C]); W = []; tot = 0
    def cache_vue(p, Q, s):
        a, bb, c, d = s; o = lambda ax, ay, bx, by, cx, cy: (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        return np.mean([bool(np.any((o(*p, *q, a, bb) * o(*p, *q, c, d) < 0) & (o(a, bb, c, d, *p) * o(a, bb, c, d, *q) < 0))) for q in Q])
    for o in b:
        p = o['pts']; ar = sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))); p = p if ar > 0 else p[::-1]
        for i in range(len(p)):
            c, a = p[i - 1], p[i]; l = math.hypot(c[0] - a[0], c[1] - a[1])
            if l < 2.2 or o['h'] < 9: continue   # maisons basses : jardins, murets et collines derrière, la photo ne se cale pas de façon sûre
            n = ((a[1] - c[1]) / l, -(a[0] - c[0]) / l); m = np.array([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]); v = R - m; dr = np.hypot(*v.T); face = (v @ n) / np.maximum(dr, .1)
            if not ((dr < 60) & (face > .15)).any(): continue
            near = S[np.hypot((S[:, 0] + S[:, 2]) / 2 - m[0], (S[:, 1] + S[:, 3]) / 2 - m[1]) < 90][:, :4].T; j = np.where((dr < 60) & (face > .15), dr, 1e9).argmin(); g = lambda us: [(a[0] + (c[0] - a[0]) * u + n[0] * .25, a[1] + (c[1] - a[1]) * u + n[1] * .25) for u in us]
            if cache_vue(tuple(R[j]), g((.2, .5, .8)), near) > .7: continue   # jamais vu de la route
            tot += 1; V = []
            if len(X):
                w = X - m; d = np.hypot(*w.T); co = (w @ n) / np.maximum(d, .1)
                for k in np.where((d < 38) & (d > 2.5) & (co > .42))[0]:
                    r = C[k]; ts = []
                    for u in np.linspace(.05, .95, 9): ts.append(r['bon'][int((math.degrees(math.atan2(a[0] + (c[0] - a[0]) * u - r['x'], -(a[1] + (c[1] - a[1]) * u - r['z']))) - r['yaw']) % 360 / 1.5) % 240])
                    q = .65 * float(np.mean(ts)) + .35 * min(1, r['q'] / .6)
                    if q >= .45 and np.mean(ts) >= .6: V.append((q ** 1.5 * co[k] ** 1.3 / max(d[k], 7, o['h'] * .7) * min(1, d[k] / (.33 * o['h'])) ** .7, k, float(d[k]), float(co[k])))
                V.sort(reverse=True); V = [(s, C[k], d_, c_) for s, k, d_, c_ in V[:30] if cache_vue((C[k]['x'], C[k]['z']), g((.08, .3, .5, .7, .92)), near) <= .2][:4]
            if V: W.append((V, (a, c, l, o['g']['ymin'], o['h']), np.mean(o['pts'], 0).tolist()))
    H = {r['id']: r['hd'] for V, _, _ in W for _, r, _, _ in V}
    with ThreadPoolExecutor(6) as e: list(e.map(lambda k: charge(H[k], CACHE + '/hd_' + k + '.jpg'), H))
    T3 = time.time(); W.sort(key=lambda t: t[0][0][1]['id'])
    with mp.get_context('fork').Pool() as pool: I = pool.map(mur, [w[:2] for w in W], chunksize=6)
    ll = lambda p: [round(lat0 - p[1] / 110540, 7), round(lon0 + p[0] / kx, 7)]; out = []
    for (V, (a, c, l, y0, h), m), i in zip(W, I):
        if i: out.append(dict(a=ll(a), b=ll(c), m=ll(m), c=i[1], i='data:image/webp;base64,' + base64.b64encode(i[0]).decode()))
    json.dump(out, open(sortie, 'w')); ko = sum(len(i[0]) for i in I if i) // 1024
    print(f'photos {len(P)}, bien calées {len(C)} ; murs vus de la route {tot}, avec une photo utilisable {len(out)} ; {ko} Ko ; photos en grand {len(H)} ; temps : petites photos {T1-T0:.0f} s, calage {T2-T1:.0f} s, choix et grandes photos {T3-T2:.0f} s, redressement {time.time()-T3:.0f} s')
if __name__ == '__main__': main(*sys.argv[1:5])
