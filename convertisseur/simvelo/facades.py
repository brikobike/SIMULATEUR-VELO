# Vraies façades, sans aucune intervention : photos de rue 360 libres (Panoramax, licence ouverte) -> une image redressée par mur.
# 1. murs d'immeubles vus de la route ; 2. photos proches de ces murs ; 3. recalage de chaque photo : la ligne des toits qu'on y voit
# doit tomber sur celle des bâtiments du décor ; 4. par mur, meilleure photo (en face, près, sans arbre ni ciel devant), acceptée
# seulement si une 2e photo prise d'ailleurs montre la même façade (ou immeuble haut, très bien calé) ; 5. WebP d'environ 10 Ko.
# Facultatif : toute panne laisse la conversion continuer sans ces façades.
import collections, io, json, math, os, struct, threading, time
import numpy as np
from PIL import Image
from .net import Cancelled

API = 'https://api.panoramax.xyz/api/search'
# Seules les photos en licence ouverte Etalab entrent dans un parcours : les autres (CC-BY-SA) imposent leurs conditions au fichier entier.
LICENCES = ('etalab-2.0',)
PX = 30               # pixels par mètre
HMIN = 9              # maisons basses : jardins, murets et collines derrière, la photo ne se cale pas de façon sûre
VUE = 38              # distance maximale photo - mur
ACCORD, SEUIL = .1, .5
BUDGET = 600          # secondes au plus pour chercher et recaler, puis autant pour redresser
MAXMURS = 1200        # environ 14 Mo
A = np.radians(np.arange(0, 360, 1.5))


def charge(net, url, garder=True):
    """Téléchargement léger : trois essais, jamais d'attente d'une panne (contrairement à Net.get). None si échec."""
    net.check(); p = net._path('facades:' + url)
    if garder and os.path.exists(p):
        b = net._read_cache(p)
        if b: return b
    for e in range(3):
        try:
            r = net.session().get(url, timeout=(10, 45))
            if r.status_code == 200:
                if garder: net._store(p, r.content)
                return r.content
            if r.status_code in (403, 404): return None
        except Exception:
            pass
        for _ in range(4 + 8 * e): net.check(); time.sleep(.25)
    return None


# ---------------------------------------------------------------- recalage
def toits(x, z, y, yaw, S, qui=False, A=A):
    """Hauteur (degrés) de la ligne des toits dans chaque direction, vue de (x, z) à l'altitude y."""
    dx = np.sin(A + yaw)[:, None]; dz = -np.cos(A + yaw)[:, None]; ax, az, bx, bz, t = S.T
    ax = ax - x; az = az - z; ex = bx - x - ax; ez = bz - z - az
    D = dx * ez - dz * ex; D = np.where(abs(D) < 1e-9, 1e-9, D); r = (ax * ez - az * ex) / D; u = (ax * dz - az * dx) / D
    q = np.where((r > 1.0) & (u >= 0) & (u <= 1), (t - y) / np.maximum(r, .1), 0)
    return q.argmax(1) if qui else np.degrees(np.arctan(q.max(1))).clip(0)


def estciel(c):
    return ((c[..., 2] > c[..., 0] + 12) & (c[..., 2] >= c[..., 1] - 2) & (c[..., 2] > 70)) | ((c.min(-1) > 205) & (c[..., 2] >= c[..., 0] - 6))


def ligne(im, az):
    """Ligne du ciel de la photo, en degrés au-dessus de l'horizon."""
    h, w = im.shape[:2]; hh = h // 2; e = []
    for a in np.degrees(A):
        c = int(((a - az + 180) % 360) / 360 * w) % w; s = estciel(im[:hh, max(0, c - 2):c + 3].astype(float).mean(1))
        s = np.convolve(s, np.ones(9) / 9, 'same') > .5; k = np.argmax(~s[10:]) + 10 if (~s[10:]).any() else hh; e.append(90 - k / h * 180)
    return np.array(e)


def cale(f, octets):
    im = Image.open(io.BytesIO(octets)).convert('RGB').resize((1440, 720)); sk = ligne(np.asarray(im), f['az'])
    x, z, y, S = f['x'], f['z'], f['y'], f['S']; v = sk < 88
    if v.sum() < 60 or not len(S): return None
    v = np.where(v)[0]; best = (99, (0, 0, 0)); deg = np.degrees(A); fin = np.radians(np.arange(0, 360, .75)); T = S
    for pas, n, e in ((1.5, 3, 4.5), (.75, 2, 1.8), (.35, 2, 1), (.15, 2, .4)):
        c = best[1]; u = v[::2] if pas > .3 else v; K = set()   # seulement les murs qui dessinent la ligne des toits autour d'ici
        for i in (-e, 0, e):
            for j in (-e, 0, e): K |= set(toits(x + c[0] + i, z + c[1] + j, y, 0, S, True).tolist())
        T = S[sorted(K)].astype(np.float32); best = (99, c)
        for i in range(-n, n + 1):
            for j in range(-n, n + 1):
                q = (c[0] + i * pas, c[1] + j * pas); t = toits(x + q[0], z + q[1], y, 0, T, A=fin)
                for k in range(-2, 3):   # tourner la photo = décaler la ligne
                    w = c[2] + k * pas * 1.2; m = np.minimum(abs(np.interp(deg[u] + w, np.degrees(fin), t, period=360) - sk[u]), 9).mean() + .03 * math.hypot(*q)
                    if m < best[0]: best = (m, (*q, w))
    p = best[1]; t = toits(x + p[0], z + p[1], y, math.radians(p[2]), T); g = (t > 9) & (sk < 88)
    q = float((abs(t - sk) < 1.3)[g].mean()) if g.sum() > 12 else 0
    return None if q <= .12 else dict(id=f['id'], x=x + p[0], z=z + p[1], y=y, yaw=p[2], az=f['az'], q=q, bon=abs(t - sk) < 1.6, hd=f['hd'])


# ---------------------------------------------------------------- redressement et choix
def redresse(r, im, a, c, l, y0, y1, s=PX):
    h, w = im.shape[:2]; W, H = max(4, int(l * s)), int((y1 - y0) * s)
    U, V = np.meshgrid((np.arange(W) + .5) / W, y1 - (np.arange(H) + .5) / s)
    x = a[0] + (c[0] - a[0]) * U - r['x']; z = a[1] + (c[1] - a[1]) * U - r['z']; y = V - r['y']; b = np.degrees(np.arctan2(x, -z)) - r['yaw']
    px = ((b - r['az'] + 180) % 360) / 360 * w - .5; py = (90 - np.degrees(np.arctan2(y, np.hypot(x, z)))) / 180 * h - .5
    i = np.floor(px).astype(int); j = np.floor(py).astype(int).clip(0, h - 2); fx = (px - i)[..., None]; fy = (py - j)[..., None].clip(0, 1)
    g = lambda i, j: im[j, i % w].astype(np.float32)
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy


def sansciel(im, h, s=PX):
    """im dépasse le mur de 3 m : enlève le ciel au-dessus du toit. None si le ciel ne s'arrête pas là où la carte place le toit
    (photo mal calée, colline derrière) ou s'il en reste dans la façade."""
    n = 3 * s; c0 = im[:s].mean(0); ok = estciel(c0); d = np.abs(im - c0).max(-1) < 48
    run = np.cumprod(d | (np.arange(len(im)) < s)[:, None], 0).sum(0); run = np.where(ok, run, 0)
    if (ok & (abs(run - n) < 1.7 * s)).mean() < SEUIL: return None
    e = int(np.percentile(run, 60)); e = max(e + 2 if e > n * .5 else n, n); e = min(e, len(im) - 8)
    if e - n > .24 * h * s: return None
    m = (np.arange(len(im))[:, None] < run)[e:]
    return None if m.mean() > .05 else im[e:]


def bords(im):
    """Coupe la bande de ciel bleu laissée à gauche ou à droite par un petit décalage (15 % de la largeur au plus)."""
    ciel = ((im[..., 2] > im[..., 0] + 30) & (im[..., 2] > im[..., 1] + 8) & (im[..., 2] > 110)).mean(0) > .35; w = len(ciel); m = int(w * .15)
    g = next((i for i in range(m) if not ciel[i:i + 4].any()), m); d = next((i for i in range(m) if not ciel[::-1][i:i + 4].any()), m)
    return im[:, g + 3 * (g > 0):w - d - 3 * (d > 0)] if w > 40 else im


def note(im):
    x = im[::4, ::4].reshape(-1, 3); r, g, b = x.T
    brule = (x.min(1) > 243).mean(); noir = (x.max(1) < 38).mean(); vert = ((g > r + 4) & (g > b + 12) & (g < 170)).mean(); ciel = ((b > r + 35) & (b > g + 12) & (b > 120)).mean()
    return max(0, 1 - 1.6 * brule - 1.2 * noir - 2.8 * vert - 1.2 * ciel)


def lumiere(im):
    """Même exposition pour toutes ; couleurs un peu adoucies, le rendu les ravive."""
    lu = np.percentile(im @ [.3, .59, .11], 70); x = im * np.clip(172 / max(lu, 1), .7, 1.9); g = (x @ [.3, .59, .11])[..., None]
    return np.clip(g + (x - g) * .86, 0, 255)


def accord(p, q):
    """Deux photos prises d'endroits différents montrent-elles la même chose au même endroit du mur ? -1 à 1 (contours : la lumière change)."""
    f = lambda m: np.asarray(Image.fromarray(np.uint8((m @ [.3, .59, .11]).clip(0, 255))).resize((max(8, m.shape[1] * 8 // PX), m.shape[0] * 8 // PX), Image.BOX), float)
    g = lambda m: np.stack([np.diff(m, axis=1)[:-1], np.diff(m, axis=0)[:, :-1]])
    a, b = f(p), f(q); h = min(len(a), len(b)); a, b = g(a[-h:]), g(b[-h:]); H, W = a.shape[1:]; best = -1; k = 5
    if W < 6 or H < 24: return -1
    kx = min(k, W // 4)
    for dy in range(-k, k + 1):
        for dx in range(-kx, kx + 1):
            u = a[:, max(0, dy):H + min(0, dy), max(0, dx):W + min(0, dx)]; v = b[:, max(0, -dy):H + min(0, -dy), max(0, -dx):W + min(0, -dx)]
            best = max(best, float((u * v).sum() / (math.sqrt((u * u).sum() * (v * v).sum()) + 1e-6)))
    return best


def choisir(C, h):
    """C : [(note de vue, photo, image PNG)]. Rend (WebP, couleur de l'enduit) ou None."""
    C = [(s, r, np.asarray(Image.open(io.BytesIO(p))).astype(np.float32)) for s, r, p in C]
    N = [(s * note(im) ** 1.5, note(im), r, im) for s, r, im in C]; N = [n for n in N if n[1] > .62]
    if not N: return None
    _, n, r0, im = max(N, key=lambda t: t[0])
    ac = max([accord(im, o) for _, r, o in C if math.hypot(r['x'] - r0['x'], r['z'] - r0['z']) > 2.4] or [-1])
    if ac < ACCORD and not (h >= 13 and r0['q'] >= .4 and n >= .8): return None
    x = lumiere(bords(im)); lu = x @ [.3, .59, .11]; m = (lu > np.percentile(lu, 50)) & (lu < np.percentile(lu, 88))
    if not m.any(): return None
    teinte = '#%02x%02x%02x' % tuple(np.median(x[m], 0).astype(int)); f = io.BytesIO()
    Image.fromarray(np.uint8(x)).save(f, 'WEBP', quality=70, method=6)
    return f.getvalue(), teinte


# ---------------------------------------------------------------- géométrie
def masque(p, Q, s):
    """Part des points Q cachés, vus de p, par les murs s."""
    a, b, c, d = s; o = lambda ax, ay, bx, by, cx, cy: (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    return np.mean([bool(np.any((o(*p, *q, a, b) * o(*p, *q, c, d) < 0) & (o(a, b, c, d, *p) * o(a, b, c, d, *q) < 0))) for q in Q])


class Mur:
    def __init__(self, a, c, l, n, y0, h, m, near):
        self.a, self.c, self.l, self.n, self.y0, self.h, self.centre, self.near = a, c, l, n, y0, h, m, near
        self.m = np.array([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]); self.C = []

    def points(self, us):
        a, c, n = self.a, self.c, self.n
        return [(a[0] + (c[0] - a[0]) * u + n[0] * .25, a[1] + (c[1] - a[1]) * u + n[1] * .25) for u in us]


def murs(bats, R, sol):
    """Murs d'immeubles vus de la route, et tous les murs voisins (S) avec l'altitude de leur toit."""
    b = [(ring, h, float(min(sol(*p) for p in ring))) for _, _, h, _, ring in bats]; b = [o for o in b if o[2] > -11]
    S = np.array([[*r[i - 1], *r[i], y + h] for r, h, y in b for i in range(len(r))]).reshape(-1, 5); mx = (S[:, 0] + S[:, 2]) / 2; mz = (S[:, 1] + S[:, 3]) / 2; out = []
    for r, h, y in b:
        if h < HMIN: continue
        cen = np.mean(r, 0); vr = R[np.hypot(*(R - cen).T) < 140]
        if not len(vr): continue
        p = r if sum(r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1] for i in range(len(r))) > 0 else r[::-1]
        for i in range(len(p)):
            c, a = p[i - 1], p[i]; l = math.hypot(c[0] - a[0], c[1] - a[1])
            if l < 2.2 or l > 60: continue
            n = ((a[1] - c[1]) / l, -(a[0] - c[0]) / l); m = np.array([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]); v = vr - m; d = np.hypot(*v.T); ok = (d < 60) & ((v @ n) / np.maximum(d, .1) > .15)
            if not ok.any(): continue
            w = Mur(a, c, l, n, y, h, cen, S[np.hypot(mx - m[0], mz - m[1]) < 90][:, :4].T)
            if masque(tuple(vr[np.where(ok, d, 1e9).argmin()]), w.points((.2, .5, .8)), w.near) <= .7: out.append(w)
    return out, S


def section(net, F, dens, bats, sol, pool, log):
    """Rend la section « façades » du pack (octets) ou None. pool(fn, liste, p0, p1, libellé) ; p de 0 à 1."""
    t0 = time.time(); R = [dens[0]]
    for a, b in zip(dens, dens[1:]):   # la route tous les 8 m environ
        k = max(1, math.ceil(math.hypot(*(b - a)) / 8)); R += [a + (b - a) * t / k for t in range(1, k + 1)]
    R = np.array(R); pres = set((int(x // 60), int(z // 60)) for x, z in R)
    # au plus 60 + 60 m : garde aussi les voisins qui forment la ligne des toits
    bats = [b for b in bats if any((int(b[0] // 60) + i, int(b[1] // 60) + j) in pres for i in range(-3, 4) for j in range(-3, 4))]
    if not any(b[2] >= HMIN for b in bats): return None
    M, S = murs(bats, R, sol)
    if not M: return None
    XM = np.array([w.m for w in M]); NM = np.array([w.n for w in M]); D = 250
    cases = sorted({(int((x + i) // D), int((z + j) // D)) for x, z in XM for i in (-VUE, VUE) for j in (-VUE, VUE)})

    def chercher(q, prof=0):
        if time.time() - t0 > BUDGET: return []
        x0, z0, d = q; la1, lo0 = F.ll(x0, z0); la0, lo1 = F.ll(x0 + d, z0 + d)
        b = charge(net, f'{API}?limit=1000&bbox={lo0:.6f},{la0:.6f},{lo1:.6f},{la1:.6f}')
        L = json.loads(b).get('features', []) if b else []
        if len(L) >= 1000 and prof < 3: return [f for i in (0, 1) for j in (0, 1) for f in chercher((x0 + i * d / 2, z0 + j * d / 2, d / 2), prof + 1)]
        return L
    vus = {}
    for L in pool(chercher, [(i * D, j * D, D) for i, j in cases], 0, .1, 'Photos de rue libres :'):
        for f in L:
            q = f.get('properties', {})
            if q.get('license') not in LICENCES or (q.get('pers:interior_orientation') or {}).get('field_of_view') != 360 or q.get('view:azimuth') is None: continue
            x, z = F.xz(f['geometry']['coordinates'][1], f['geometry']['coordinates'][0]); w = np.array([x, z]) - XM; d = np.hypot(*w.T)
            if not ((d < VUE) & ((w * NM).sum(1) > .42 * d)).any() or np.hypot(*(R - [x, z]).T).min() > 45: continue
            vus[f['id']] = dict(id=f['id'], x=x, z=z, y=sol(x, z) + 2.5, az=q['view:azimuth'], sd=f['assets']['sd']['href'], hd=f['assets']['hd']['href'],
                                S=S[np.hypot((S[:, 0] + S[:, 2]) / 2 - x, (S[:, 1] + S[:, 3]) / 2 - z) < 160])
    if not vus: return None
    G = {}   # une voiture photographie tous les 3 m, souvent à plusieurs passages : une photo par carré de 4 m suffit
    for f in vus.values(): G.setdefault((int(f['x'] // 4), int(f['z'] // 4)), f)
    vus = {f['id']: f for f in G.values()}

    def caler(f):
        if time.time() - t0 > BUDGET: return None
        b = charge(net, f['sd'])
        try: return cale(f, b) if b else None
        except (OSError, ValueError): return None
    C = [r for r in pool(caler, list(vus.values()), .1, .6, 'Recalage des photos de rue :') if r]
    if not C: return None
    X = np.array([[r['x'], r['z']] for r in C]); par = collections.defaultdict(list)
    for w in M:
        v = X - w.m; d = np.hypot(*v.T); co = (v @ w.n) / np.maximum(d, .1); V = []
        for k in np.where((d < VUE) & (d > 2.5) & (co > .42))[0]:
            r = C[k]; ts = np.mean([r['bon'][int((math.degrees(math.atan2(p[0] - r['x'], r['z'] - p[1])) - r['yaw']) % 360 / 1.5) % 240] for p in w.points(np.linspace(.05, .95, 9))])
            q = .65 * ts + .35 * min(1, r['q'] / .6)
            if q >= .45 and ts >= .6: V.append((q ** 1.5 * co[k] ** 1.3 / max(d[k], 7, w.h * .7) * min(1, d[k] / (.33 * w.h)) ** .7, k))
        G = []
        for s, k in sorted(V, reverse=True)[:60]:   # cinq photos au plus, prises d'endroits différents
            r = C[k]
            if len(G) >= 5: break
            if any(math.hypot(r['x'] - g['x'], r['z'] - g['z']) < 1.2 for g in G): continue
            if masque((r['x'], r['z']), w.points((.08, .3, .5, .7, .92)), w.near) <= .2: G.append(r); par[r['id']].append((s, r, w))
    t1 = time.time(); deux = threading.Semaphore(2)   # une photo ouverte = 100 Mo : pas plus de deux à la fois

    def extraire(L):   # on ne garde que les morceaux utiles
        if time.time() - t1 > BUDGET: return
        b = charge(net, L[0][1]['hd'], False)
        if b:
            with deux: morceaux(L, b)

    def morceaux(L, b):
        try: im = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))
        except (OSError, ValueError): return
        for s, r, w in L:
            k = sansciel(redresse(r, im, w.a, w.c, w.l, w.y0, w.y0 + w.h + 3), w.h)
            if k is not None and k.shape[0] > 60:
                f = io.BytesIO(); Image.fromarray(np.uint8(k)).save(f, 'PNG', compress_level=1); w.C.append((s, r, f.getvalue()))
    t2 = time.time()
    pool(extraire, list(par.values()), .6, .95, 'Façades redressées :')

    def choix(w):
        try: return choisir(w.C, w.h)
        except (OSError, ValueError): return None   # un mur raté n'empêche pas les autres
    M = [w for w in M if w.C]; J = []; B = []; ll = lambda p: [round(v, 7) for v in F.ll(float(p[0]), float(p[1]))]
    for w, i in zip(M, pool(choix, M, .95, 1, 'Choix des façades :')):
        if i and len(J) < MAXMURS: J.append([*ll(w.a), *ll(w.c), *ll(w.centre), i[1], len(i[0])]); B.append(i[0])
    log(f'Vraies façades : {len(J)} murs habillés ({len(vus)} photos de rue, {len(C)} bien recalées, {sum(map(len, B)) // 1024} Ko, {t2 - t0:.0f} + {time.time() - t2:.0f} s)')
    if not J: return None
    h = json.dumps(J, separators=(',', ':')).encode()
    return struct.pack('<I', len(h)) + h + b''.join(B)
