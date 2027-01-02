# Altitude réelle de la route en France (1.18). Le modèle de terrain de l'IGN se trompe parfois de plusieurs mètres au bord des
# pentes raides (30 m au pire au col d'Ornon) : la route montait et descendait d'un coup. La BD TOPO donne l'altitude relevée de
# chaque route : on suit la route empruntée et on prend la sienne. Le terrain autour est décalé d'autant, sinon la chaussée
# serait en l'air ou enterrée. Hors de France, sans route proche ou dans un tunnel : altitude du terrain, comme avant.
import collections, math
import numpy as np

PAS = 10.0        # un point tous les 10 m le long du tracé
LOIN = 18.0       # distance maximale entre le tracé et la route (imprécision du GPS)
ECART = 50.0      # au-delà, l'altitude relevée ou le terrain est faux : on n'en tient pas compte


def suivre(P, routes):
    """P : (n,2) points tous les PAS mètres ; routes : [([(x, z, alt)…], position)], position > 0 pont, < 0 tunnel.
    Rend (altitude, position) par point, nan sans route. Le chemin choisi est continu : aux croisements et entre deux lacets,
    on ne saute pas d'une route à l'autre (programmation dynamique sur les 6 tronçons les plus proches)."""
    C = 40.0; grille = collections.defaultdict(list); S = []
    for pts, pos in routes:
        for a, b in zip(pts, pts[1:]):
            if len(a) < 3 or len(b) < 3 or a[2] < -50 or b[2] < -50: continue
            k = len(S); S.append((*a[:3], *b[:3], pos))
            for i in range(int(math.floor((min(a[0], b[0]) - LOIN) / C)), int(math.floor((max(a[0], b[0]) + LOIN) / C)) + 1):
                for j in range(int(math.floor((min(a[1], b[1]) - LOIN) / C)), int(math.floor((max(a[1], b[1]) + LOIN) / C)) + 1):
                    grille[(i, j)].append(k)
    n = len(P); Z = np.full(n, np.nan); Q = np.zeros(n, int)
    if not S: return Z, Q
    S = np.array(S, float)
    avant = None; pas = []         # pas[i] = (candidats, provenance) ou None
    for i in range(n):
        ks = grille.get((int(math.floor(P[i, 0] / C)), int(math.floor(P[i, 1] / C))))
        cand = None
        if ks:
            s = S[ks]; dx, dz = s[:, 3] - s[:, 0], s[:, 4] - s[:, 1]; L = dx * dx + dz * dz; L[L == 0] = 1e-9
            t = np.clip(((P[i, 0] - s[:, 0]) * dx + (P[i, 1] - s[:, 1]) * dz) / L, 0, 1)
            x, z = s[:, 0] + t * dx, s[:, 1] + t * dz; d = np.hypot(x - P[i, 0], z - P[i, 1])
            o = np.argsort(d)[:6]; o = o[d[o] < LOIN]
            if len(o):
                a, b = P[max(0, i - 1)], P[min(n - 1, i + 1)]; v = b - a; lv = math.hypot(*v) or 1
                cap = np.abs(v[0] * dx[o] + v[1] * dz[o]) / (lv * np.sqrt(L[o]))
                cout = (d[o] / 6) ** 2 + np.where(cap < 0.7, 4.0, 0)
                cand = (x[o], z[o], (s[:, 2] + t * (s[:, 5] - s[:, 2]))[o], s[o, 6], cout)
        if cand is None:
            pas.append(None); avant = None; continue
        x, z, h, pos, cout = cand
        if avant is None:
            tot, prov = cout, None
        else:
            ax, az, ah, atot, ds = *avant, math.hypot(*(P[i] - P[i - 1]))
            saut = np.abs(np.hypot(x[:, None] - ax, z[:, None] - az) - ds) / 5
            raide = np.maximum(0, np.abs(h[:, None] - ah) - 0.2 * ds - 0.5) * 2
            T = atot + saut + raide; prov = T.argmin(1); tot = cout + T.min(1)
        pas.append((h, pos, tot, prov)); avant = (x, z, h, tot)
    k = None
    for i in range(n - 1, -1, -1):
        if pas[i] is None: k = None; continue
        h, pos, tot, prov = pas[i]
        if k is None: k = int(tot.argmin())
        Z[i], Q[i] = h[k], int(pos[k])
        k = None if prov is None else int(prov[k])
    return Z, Q


def combler(D, s, trou=300.0, fondu=150.0):
    """Écarts connus par endroits (nan ailleurs) : relie les trous courts, s'efface en 150 m de chaque côté des longs."""
    ok = np.isfinite(D)
    if not ok.any(): return np.zeros(len(D))
    out = np.interp(s, s[ok], D[ok]); k = np.flatnonzero(ok)
    g = np.searchsorted(s[k], s, side='right') - 1
    for i in np.flatnonzero(~ok):
        a = k[g[i]] if g[i] >= 0 else None; b = k[g[i] + 1] if g[i] + 1 < len(k) else None
        if a is not None and b is not None and s[b] - s[a] <= trou: continue
        out[i] = sum(D[q] * max(0.0, 1 - abs(s[i] - s[q]) / fondu) for q in (a, b) if q is not None)
    return out


def aberrants(Z, D):
    """Quelques points faux dans la BD TOPO elle-même (Ornon km 16 : 15 m de trop sur 50 m) : la pente y dépasse 25 % et
    l'écart avec le terrain n'est pas celui des 300 m alentour."""
    n = len(Z); raide = np.zeros(n, bool); mauvais = np.zeros(n, bool)
    if n > 4: raide[2:-2] = np.abs(Z[4:] - Z[:-4]) > 0.25 * 4 * PAS
    for i in np.flatnonzero(raide):
        a, b = max(0, i - 15), min(n, i + 16); v = D[a:b]; v = v[np.isfinite(v)]
        p, q = max(0, i - 5), min(n, i + 6)
        if len(v): mauvais[p:q] |= np.abs(D[p:q] - np.median(v)) > 4
    return mauvais


def lisser(A, sigma):
    r = int(math.ceil(sigma * 3)); k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma * sigma)); k /= k.sum()
    return np.convolve(np.pad(A, r, mode='edge'), k, mode='valid')


def rugosite(A):
    """À-coups de la pente (points de %) : pente sur 80 m comparée à la pente sur 500 m environ."""
    g = lambda B: (B[8:] - B[:-8]) / (8 * PAS) * 100
    return float(np.sqrt(np.mean((g(lisser(A, 2.0)) - g(lisser(A, 20.0))) ** 2)))


def guider(s, base, cum, gpx, loin):
    """À l'étranger, pas d'altitude relevée de la route, et le relief mondial (30 m, arbres et talus compris) fait des bosses de
    plusieurs mètres. Si le GPX a sa propre altitude et qu'elle est crédible, on prend SA pente ; le niveau moyen (1 km alentour)
    reste celui du relief, ce qui efface la dérive d'un compteur. Crédible : présente partout, elle suit le relief, sans
    plus d'à-coups que lui. Rend l'altitude par point, nan là où on ne s'en sert pas."""
    Z = np.full(len(s), np.nan); gpx = np.asarray(gpx, float); loin = np.asarray(loin, bool); ok = np.isfinite(gpx)
    if ok.sum() < 20 or not loin.any(): return Z
    G = np.interp(s, cum[ok], gpx[ok]); E = np.interp(s, cum, loin.astype(float)) > 0.5
    b = np.flatnonzero(np.diff(np.r_[0, E.astype(int), 0]))
    for i, j in zip(b[::2], b[1::2]):
        d = (cum >= s[i]) & (cum <= s[j - 1])
        if j - i < 50 or d.sum() < 20 or ok[d].mean() < 0.98: continue
        for u in range(i, j, 500):                                # par morceaux de 5 km : un défaut local ne condamne pas tout
            v = min(j, u + 500); a, c = max(i, u - 300), min(j, v + 300)
            if c - a < 50 or np.ptp(G[a:c]) < 1: continue
            g, t = G[a:c], base[a:c]; ecart = lisser(t - g, min(100.0, (c - a) / 6)); z = g + ecart
            if np.ptp(t) > 15 and np.corrcoef(lisser(g, 15.0), lisser(t, 15.0))[0, 1] < 0.9: continue
            if np.std(t - z) > 12 or np.abs(ecart - np.median(ecart)).max() > 60 or np.ptp(g) < 0.5 * np.ptp(lisser(t, 15.0)): continue
            if rugosite(z) >= rugosite(t): continue
            Z[u:v] = z[u - a:v - a]
    return Z


def corriger(pts_xz, alt, routes, terrain, tuiles, FT, FS, FN, gpx=None, loin=None):
    """pts_xz, alt : tracé et son altitude lue dans le terrain ; terrain(x, z) : relief du décor ; tuiles : {(i, j): grille}, décalées sur place.
    gpx : altitudes du fichier, nan si absentes ; loin : points à l'étranger, où elles peuvent servir de guide.
    Rend (altitudes corrigées, part du tracé prise sur la route, écart le plus grand, part prise dans le GPX)."""
    xz = np.asarray(pts_xz, float); alt = np.asarray(alt, float)
    cum = np.r_[0, np.cumsum(np.hypot(*np.diff(xz, axis=0).T))]
    if cum[-1] < 2 * PAS: return alt, 0.0, 0.0, 0.0
    s = np.linspace(0, cum[-1], int(cum[-1] / PAS) + 1)
    P = np.c_[np.interp(s, cum, xz[:, 0]), np.interp(s, cum, xz[:, 1])]
    Z, Q = suivre(P, routes)
    base = np.interp(s, cum, alt)
    Z[(Q < 0) | (np.abs(Z - base) > ECART) & (Q == 0)] = np.nan
    Z[aberrants(Z, Z - base)] = np.nan
    route = np.isfinite(Z)
    if gpx is not None:
        g = guider(s, base, cum, gpx, loin); g[route | (Q < 0)] = np.nan; Z = np.where(route, Z, g); Q[~route & np.isfinite(g)] = 0
    ok = np.isfinite(Z)
    if not ok.any(): return alt, 0.0, 0.0, 0.0
    # la route : altitude relevée, raccordée au terrain dans les trous
    neuf = base + combler(Z - base, s)
    out = np.interp(cum, s, neuf)
    # le terrain : même écart que la route au sol (les ponts restent au-dessus), effacé entre 40 et 200 m
    sol = np.array([terrain(x, z) for x, z in P])
    D = np.where(ok & (Q == 0), Z - sol, np.nan)
    D = lisser(combler(D, s), 2.0)
    decaler(P, D, tuiles, FT, FS, FN)
    return out, float(route.mean()), float(np.abs((neuf - base)[route]).max()) if route.any() else 0.0, float((ok & ~route).mean())


def decaler(P, D, tuiles, FT, FS, FN):
    R = 200.0; r = int(R // FS) + 1; m = FN - 1
    gi = np.floor(P / FS).astype(int); lo = gi.min(0) - r - 1; nx, nz = gi.max(0) + r + 2 - lo
    W = np.zeros((nz, nx)); V = np.zeros((nz, nx)); M = np.full((nz, nx), R * R)
    o = np.arange(-r, r + 1)
    for (x, z), d, (a, b) in zip(P, D, gi):
        u, v = a + o, b + o; d2 = (u * FS - x) ** 2 + ((v * FS - z) ** 2)[:, None]
        f = np.clip(1 - np.sqrt(d2) / R, 0, None); w = f * f / (d2 + 60)
        q = np.s_[v[0] - lo[1]:v[-1] - lo[1] + 1, u[0] - lo[0]:u[-1] - lo[0] + 1]
        W[q] += w; V[q] += w * d; M[q] = np.minimum(M[q], d2)
    t = np.clip((np.sqrt(M) - 40) / 160, 0, 1)
    H = np.where(W > 0, V / np.maximum(W, 1e-30), 0) * (1 - t * t * (3 - 2 * t))
    for (i, j), h in tuiles.items():
        a, b = i * m - lo[0], j * m - lo[1]
        ua, ub, va, vb = max(0, a), min(nx, a + FN), max(0, b), min(nz, b + FN)
        if ua >= ub or va >= vb: continue
        g = h[va - b:vb - b, ua - a:ub - a]
        g += (H[va:vb, ua:ub] * np.clip((g - 1) / 6, 0, 1)).astype(g.dtype)     # jamais la mer
