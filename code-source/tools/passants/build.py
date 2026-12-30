"""Fabrique src/assets/passants.bin : MH=<paquet makehuman> python3 tools/passants/build.py [modèle…]   (cache /tmp/passants)
Chaque passant = corps MakeHuman (CC0) + vêtements, chaussures et cheveux obtenus en épaississant et en lissant le corps (voxels),
simplifié en deux niveaux de détail, 19 os, une couleur par zone (peau, haut, bas, cheveux, chaussures…)."""
import sys, os, json, gzip, pickle, numpy as np
from multiprocessing import Pool
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import pyfqmr
from corps import base, target, BN, BI, PAR, A
F = A['idx'].astype(int); SI = A['si'].astype(int); SW = A['sw']/255.
# os gardés (19)
NB = 19
def grp(n):
    b = n.split('.')[0]; L = n.endswith('.L')
    if b in ('root', 'pelvis'): return 0
    if b in ('spine05', 'spine04', 'spine03'): return 1
    if b in ('spine02', 'spine01', 'clavicle', 'shoulder01'): return 2
    if b.startswith('neck'): return 3
    if b == 'head': return 4
    if b.startswith('upperarm'): return 5 if L else 8
    if b.startswith('lowerarm'): return 6 if L else 9
    if b.startswith('upperleg'): return 11 if L else 15
    if b.startswith('lowerleg'): return 12 if L else 16
    if b == 'foot': return 13 if L else 17
    if b.startswith('toe'): return 14 if L else 18
    return 7 if L else 10
G = np.array([grp(n) for n in BN]); JN = ['root', 'spine04', 'spine02', 'neck01', 'head'] + [f'{b}.{s}' for s in 'LR' for b in ('upperarm01', 'lowerarm01', 'wrist')] + [f'{b}.{s}' for s in 'LR' for b in ('upperleg01', 'lowerleg01', 'foot', 'toe1-1')]
W19 = np.zeros((len(SI), NB))
for k in range(4): np.add.at(W19, (np.arange(len(SI)), G[SI[:, k]]), SW[:, k])
dom = np.array([BN[i].split('.')[0] for i in SI[:, 0]])

MODELS = {   # eth, sexe, {âge: part}, corpulence, tenue
    'homme':   dict(s='male', age={'young': .6, 'old': .4}, w=.25, kit='jean', hair='court', h=1.77),
    'femme':   dict(s='female', age={'young': .75, 'old': .25}, w=.1, kit='jean', hair='long', h=1.66),
    'robe':    dict(s='female', age={'young': .9, 'old': .1}, w=0, kit='robe', hair='chignon', h=1.68),
    'papi':    dict(s='male', age={'old': 1}, w=.55, kit='papi', hair='casquette', h=1.71),
    'mamie':   dict(s='female', age={'old': 1}, w=.6, kit='mamie', hair='boucles', h=1.59),
    'garcon':  dict(s='male', age={'child': 1}, w=.1, kit='enfant', hair='court', h=1.27),
    'fille':   dict(s='female', age={'child': 1}, w=0, kit='robe', hair='queue', h=1.22),
}
NOMADES = {   # nomades du Maroc (Patrick, 2026-12-30) : djellaba et chèche, longue robe et voile -> src/assets/nomades.bin (python3 build.py nomades)
    'berger':  dict(s='male', age={'young': .3, 'old': .7}, w=.15, kit='djellaba', hair='cheche', h=1.74),
    'nomade':  dict(s='female', age={'young': .6, 'old': .4}, w=.2, kit='djellaba', hair='voile', h=1.63),
    # habitants des villes et villages (Patrick, 2026-12-30 : « Oui vêtements locaux »), avec le berger et la nomade
    'mhomme':  dict(s='male', age={'young': .7, 'old': .3}, w=.2, kit='djellaba', hair='court', h=1.75),
    'mpapi':   dict(s='male', age={'old': 1}, w=.45, kit='djellaba', hair='taguia', h=1.69),
    'mfille':  dict(s='female', age={'child': 1}, w=0, kit='djellaba', hair='queue', h=1.24),
}
def shape(m):
    V0, _ = base(); V = V0.copy(); s = m['s']; w = m['w']
    for a, k in m['age'].items():
        V += k*target(f'macrodetails/caucasian-{s}-{a}')+k*(1-w)*target(f'macrodetails/universal-{s}-{a}-averagemuscle-averageweight')+k*w*target(f'macrodetails/universal-{s}-{a}-averagemuscle-maxweight')
    # articulations : recalées d'après les sommets voisins (corps homme connu → ce corps)
    M = A['pm']/1000.; T = cKDTree(M); H, TL = A['bhm']*10, A['btm']*10
    def move(P):
        out = np.zeros_like(P)
        for i, p in enumerate(P):
            d, j = T.query(p, 160); g = np.exp(-(d/(d[0]+.25))**2); g /= g.sum(); a, b = g@M[j], g@V[j]
            ra, rb = np.sqrt(g@((M[j]-a)**2).sum(1)), np.sqrt(g@((V[j]-b)**2).sum(1)); out[i] = b+(p-a)*rb/ra
        return out
    H, TL = move(H), move(TL); y0 = V[:, 1].min(); k = m['h']/(V[:, 1].max()-y0)
    f = lambda P: (P-[0, y0, 0])*k
    return f(V), f(H), f(TL)
def rot(ax, a):
    ax = ax/np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def relax(V, H, TL):
    """bras descendus (moins de tissu étiré à l'épaule), doigts repliés"""
    n = len(BN); R = [np.eye(3)]*n; P = [None]*n
    for i in range(n):
        b, _, s = BN[i].partition('.'); r = np.eye(3); sg = 1 if s == 'L' else -1
        def vers(d, t): d, t = d/np.linalg.norm(d), np.array(t)/np.linalg.norm(t); x = np.cross(d, t); return rot(x, np.arcsin(np.clip(np.linalg.norm(x), 0, 1))) if np.linalg.norm(x) > 1e-6 else np.eye(3)
        if b == 'upperarm01': r = vers(H[BI['lowerarm01.'+s]]-H[i], [sg*.27, -1, -.02])
        if b == 'lowerarm01': r = R[PAR[i]].T@vers(R[PAR[i]]@(H[BI['wrist.'+s]]-H[i]), [sg*.13, -1, .20])@R[PAR[i]]
        if b == 'upperleg01': r = vers(H[BI['foot.'+s]]-H[i], [-sg*.012, -1, (H[BI['foot.'+s]]-H[i])[2]/abs((H[BI['foot.'+s]]-H[i])[1])])
        if b == 'foot': r = rot(np.array([0, 0, 1.]), sg*0.0)
        if b.startswith('finger') and not b.startswith('finger1'): d = TL[i]-H[i]; r = rot(np.array([-d[2]*0, 0, 1.]), -sg*(.30 if b.endswith('-1') else .42))
        p = PAR[i]; R[i] = r if p < 0 else R[p]@r; P[i] = H[i] if p < 0 else P[p]+R[p]@(H[i]-H[p])
    Vn = np.zeros_like(V)
    for k in range(4):
        r = np.array(R)[SI[:, k]]; h = H[SI[:, k]]; Vn += SW[:, k:k+1]*(np.einsum('nij,nj->ni', r, V-h)+np.array(P)[SI[:, k]])
    return Vn, np.array(P)
def fill(V):
    """points denses à la surface"""
    P = [V]; a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    for u, v in ((1/3, 1/3), (.5, 0), (0, .5), (.5, .5), (.2, .2), (.6, .2), (.2, .6)): P.append(a*(1-u-v)+b*u+c*v)
    return np.concatenate(P)
H3 = .005
class Vox:
    def __init__(s, V, lab):
        s.o = V.min(0)-[.08, .06, .22]; s.n = np.ceil((V.max(0)+.08-s.o)/H3).astype(int); S = fill(V); I = np.round((S-s.o)/H3).astype(int); g = np.zeros(s.n, bool); g[tuple(I.T)] = True
        g = nd.binary_dilation(g, iterations=1); s.solid = nd.binary_erosion(nd.binary_fill_holes(nd.binary_closing(g, iterations=2)), iterations=1); s.T = cKDTree(V)
        X = np.argwhere(s.solid); _, j = s.T.query(X*H3+s.o, workers=1); s.X = X; s.lab = lab[j]; s.Xp = X*H3+s.o
    def region(s, mask): g = np.zeros(s.n, bool); X = s.X[mask]; g[tuple(X.T)] = True; return g
    def coat(s, g, r, close=0, sig=1.2):
        """épaissit de r, comble les creux (close), lisse : champ > 0 à l'intérieur"""
        d = nd.distance_transform_edt(~g)*H3; 
        if close: D = nd.distance_transform_edt(d < r+close)*H3; f = D-close
        else: f = np.where(g, r+nd.distance_transform_edt(g)*H3, r-d)
        return nd.gaussian_filter(np.clip(f, -.03, .03).astype(np.float32), sig)
    def mesh(s, f, tris):
        v, t, _, _ = marching_cubes(f, 0); v = v*H3+s.o; return [dec(v, t, n) for n in tris]
def dec(v, t, n):
    if len(t) <= n: vv, tt = v, t
    else:
        m = pyfqmr.Simplify(); m.setMesh(v, t); m.simplify_mesh(target_count=int(n), aggressiveness=4, preserve_border=False, verbose=False); vv, tt, _ = m.getMesh()
    return np.array(vv), np.array(tt)
def normals(v, t):
    n = np.zeros_like(v); f = np.cross(v[t[:, 1]]-v[t[:, 0]], v[t[:, 2]]-v[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return n/(np.linalg.norm(n, axis=1, keepdims=True)+1e-9)
def outward(v, t):
    vol = np.einsum('ij,ij->i', v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum(); return t if vol > 0 else t[:, ::-1]
# zones de couleur
SKIN, TOP, BOT, HAIR, SHOE, HAT, DARK, WHITE, LIP, ACC, SKIRT = range(11)
def ell(shape_o, n, c, r):
    ax = [np.arange(n[i])*H3+shape_o[i] for i in range(3)]; X, Y, Zz = np.meshgrid(*ax, indexing='ij', sparse=True); q = np.sqrt(((X-c[0])/r[0])**2+((Y-c[1])/r[1])**2+((Zz-c[2])/r[2])**2); return (1-q)*min(r)
def build(name):
    m = {**MODELS, **NOMADES}[name]; V, H, TL = shape(m); V, P = relax(V, H, TL); J = np.array([P[BI[j]] for j in JN]); kit, hair, ht = m['kit'], m['hair'], m['h']; k = ht/1.7; kid = ht < 1.4
    lab = np.arange(len(V)); vx = Vox(V, lab); L = vx.lab; X = vx.Xp; g19 = W19.argmax(1); g = g19[L]; parts = []
    def add(f, zone, tris, bones=None, lock=None): 
        for l, (v, t) in enumerate(vx.mesh(f, tris)): parts.append(dict(l=l, v=v, t=outward(v, t), z=np.full(len(v), zone), bones=bones, lock=lock))
    hipY, kneeY, ankY = J[11][1], J[12][1], J[13][1]; wai = J[1][1]
    # --- jambes et bas
    leg = lambda s: np.isin(g, (11, 12) if s else (15, 16))
    dj = kit == 'djellaba'; skirt = kit in ('robe', 'mamie') or dj; short = kit == 'enfant'
    if not skirt:
        end = kneeY+.03*k if short else ankY+.005; fs = []
        for s in (1, 0):
            sel = (leg(s) | ((g == 0) & (X[:, 0]*(1 if s else -1) > -.004))) & (X[:, 1] > end) & (X[:, 1] < hipY+.07*k); r = vx.region(sel)
            f = vx.coat(r, .012*k, .05, 1.6); yy = (np.arange(vx.n[1])*H3+vx.o[1])[None, :, None]; fs.append(f+(.013*k*np.clip((hipY-.10*k-yy)/(hipY-.10*k-end), 0, 1)**.8 if not short else .018*k*np.clip((hipY-yy)/(hipY-end), 0, 1)))
        add(np.maximum(*fs), BOT, (820, 190))
    # --- haut
    tr = np.isin(g, (0, 1, 2, 11, 15)); low = (wai-.01*k) if skirt else hipY-.03*k; body = tr & (X[:, 1] > low)
    ny = J[3][1]; col = (g == 3) & (X[:, 1] < ny-.012*k); arm = lambda s, a, e: np.isin(g, (5, 6) if s else (8, 9)) & (np.abs(X[:, 0]) >= 0)
    longs = kit in ('jean', 'papi', 'mamie') or dj; f = vx.coat(vx.region(body | col), .016*k, .06*k, 1.8)
    if not skirt: yy = (np.arange(vx.n[1])*H3+vx.o[1])[None, :, None]; f = f+.013*k*np.clip((wai+.10*k-yy)/(wai+.10*k-low), 0, 1)
    for s in (1, 0):
        a, e, w = (5, 6, 7) if s else (8, 9, 10); A0, E0, W0 = J[a], J[e], J[w]; d = (E0-A0); u = ((X-A0)@d)/(d@d); sel = (g == a) & (u < .55)
        if longs: sel = np.isin(g, (a, e)) & (((X-E0)@(W0-E0))/((W0-E0)@(W0-E0)) < .93)
        shoulder = (g == 2) & (np.linalg.norm(X-A0, axis=1) < .10*k); f = np.maximum(f, vx.coat(vx.region(sel | shoulder), (.030 if dj else .015)*k, .03*k, 1.6))
    add(f, TOP, (1250, 280))
    # --- jupe : tronc de cône souple, plis légers
    if skirt:
        end = ankY+.045*k if dj else kneeY+(.02 if kit == 'robe' else -.10)*k; n = 26; rows = 11 if dj else 7; vv, tt = [], []; ys = np.linspace(wai+.02*k, end, rows); S = V[np.isin(g19, (0, 1, 11, 12, 15, 16))]
        for i, y in enumerate(ys):
            q = S[np.abs(S[:, 1]-y) < .03*k]; c = (q.max(0)+q.min(0))/2; u = i/(rows-1); a0, b0 = (q.max(0)-q.min(0))[[0, 2]]/2
            if i == 0: ref = (a0, b0)
            a0, b0 = max(a0, ref[0]), max(b0, ref[1]); ref = (a0, b0); fl = 1+(.22 if kit == 'robe' else .14 if dj else .06)*u**1.5
            for j in range(n):
                th = 2*np.pi*j/n; pl = 1+(.045*u*np.cos(th*6+.4) if dj else .055*u*np.cos(th*7+.6) if kit == 'robe' else .015*u*np.cos(th*4)); r = (a0+.026*k)*fl*pl, (b0+.026*k)*fl*pl
                ex = 2.4; cs, sn = np.cos(th), np.sin(th); vv.append([c[0]*0+r[0]*np.sign(cs)*abs(cs)**(2/ex), y, c[2]+r[1]*np.sign(sn)*abs(sn)**(2/ex)])
        for i in range(rows-1):
            for j in range(n): a, b, c_, d = i*n+j, i*n+(j+1) % n, (i+1)*n+j, (i+1)*n+(j+1) % n; tt += [[a, b, c_], [b, d, c_]]
        vv = np.array(vv); tt = np.array(tt)
        c0 = (tt[:, [0]]*0+1); nn = normals(vv, tt); 
        if (nn[:, 0]*vv[:, 0]).sum() < 0: tt = tt[:, ::-1]
        for l in (0, 1):
            if l: a, b = dec(vv, tt, 110)
            else: a, b = vv, tt
            parts.append(dict(l=l, v=a, t=b, z=np.full(len(a), BOT if kit == 'mamie' else TOP), bones='jupe', lock=None))
    # --- chaussures : pied épaissi et comblé (plus d'orteils), semelle plate
    fs = None
    for s in (1, 0):
        a, b = (13, 14) if s else (17, 18); sel = np.isin(g, (a, b)) | ((g == (12 if s else 16)) & (X[:, 1] < ankY+.01)); 
        f = vx.coat(vx.region(sel & (X[:, 1] < ankY+(.0 if skirt else .02))), .009*k, .03*k, 1.4); fs = f if fs is None else np.maximum(fs, f)
    add(fs, SHOE, (320, 90))
    # --- peau : tête, cou, mains, avant-bras et mollets visibles (vrai maillage du corps)
    keep = np.isin(g19, (3, 4, 7, 10)); 
    for a, e in ((5, 6), (8, 9)): keep |= (g19 == e) if longs else np.isin(g19, (a, e))
    if (skirt and not dj) or short: keep |= np.isin(g19, (12, 16, 11, 15)) & (V[:, 1] < kneeY+.2)
    if skirt: keep |= np.isin(g19, (13, 17))
    ft = F[keep[F].all(1)]; hd = np.isin(g19, (3, 4))
    # poches intérieures (bouche, orbites) retirées : faces dont le centre est loin sous l'enveloppe
    for nm, sel, tr_ in (('tete', hd, (1300, 200)), ('reste', ~hd, (1050 if not longs else 620, 130 if longs else 240))):
        t = ft[hd[ft].all(1)] if nm == 'tete' else ft[(~hd[ft]).any(1)]; u = np.unique(t); inv = np.zeros(len(V), int); inv[u] = np.arange(len(u)); v0 = V[u]
        for l, n in enumerate(tr_): v, tt = dec(v0, inv[t], n); parts.append(dict(l=l, v=v, t=tt, z=np.full(len(v), SKIN), bones=None, lock=None))
    # --- cheveux
    HB = J[4]; hv = V[g19 == 4]; top = hv[:, 1].max(); tissu = hair in ('cheche', 'voile'); face = hv[:, 2].max(); back = hv[:, 2].min(); hw = hv[:, 0].max(); hh = top-hv[:, 1].min(); cz = (face+back)/2
    chin = V[(g19 == 4) & (V[:, 2] > face-.05*k)][:, 1].min(); fh = top-chin   # hauteur de la tête
    yy = (X[:, 1]-chin)/fh; zz = (X[:, 2]-back)/(face-back); head = g == 4
    line = np.interp(zz, [0, .28, .37, .58, .68, .84, 1], [.20, .30, .54, .60, .71, .80, .84] if hair in ('court', 'casquette', 'chignon', 'queue', 'cheche', 'voile', 'taguia') else [.06, .10, .22, .36, .70, .80, .85]); scalp = head & (yy > line)
    th = dict(court=.010, casquette=.008, long=.020, chignon=.012, boucles=.026, queue=.012, cheche=.008, voile=.008, taguia=.008)[hair]*(1 if not kid else .9); f = vx.coat(vx.region(scalp), th, .02, 1.2)
    c = lambda x, y, z: np.array([x*hw, chin+y*fh, back+z*(face-back)])
    if hair == 'long':
        for x, y, z, rx, ry, rz in ((0, .25, .10, .95, .52, .30), (.72, .22, .30, .30, .50, .26), (-.72, .22, .30, .30, .50, .26)): f = np.maximum(f, nd.gaussian_filter(ell(vx.o, vx.n, c(x, y, z), np.array([rx*hw, ry*fh, rz*(face-back)])).astype(np.float32), 1.5))
    if hair == 'chignon': f = np.maximum(f, ell(vx.o, vx.n, c(0, .92, -.02), np.array([.44*hw, .17*fh, .20*(face-back)])))
    if hair == 'queue': f = np.maximum(f, np.maximum(ell(vx.o, vx.n, c(0, .72, -.12), np.array([.26*hw, .12*fh, .16*(face-back)])), ell(vx.o, vx.n, c(0, .38, -.20), np.array([.24*hw, .36*fh, .11*(face-back)]))))
    if hair == 'boucles':
        rng = np.random.default_rng(3); n3 = nd.gaussian_filter(rng.normal(size=vx.n).astype(np.float32), 3); n3 /= np.abs(n3).max(); f = f+n3*.016
    if tissu: pass
    elif hair in ('casquette', 'taguia'): add(vx.coat(vx.region(scalp & (yy < .74)), .006, .02, 1.2), HAIR, (160, 50))
    else: add(f, HAIR, (560, 150))
    if hair == 'cheche':      # long tissu enroulé : trois tours en biais, un pan sur la nuque et autour du cou
        E = lambda x, y, z, rx, ry, rz: ell(vx.o, vx.n, c(x, y, z), np.array([rx*hw, ry*fh, rz*(face-back)])); f = vx.coat(vx.region(head & (yy > np.interp(zz, [0, .35, .6, 1], [.45, .62, .74, .80]))), .016, .03, 1.4)
        gx = [np.arange(vx.n[i])*H3+vx.o[i] for i in range(3)]; Gx, Gy, Gz = np.meshgrid(*gx, indexing='ij', sparse=True); q = c(0, .80, .47)
        for dy, tz, tx, R0, rr in ((.0, .20, .10, 1.0, .030), (.085, -.10, -.16, .96, .030), (.16, .12, .08, .80, .032)):
            y = (Gy-q[1]-dy*fh)-tz*(Gz-q[2])-tx*Gx; ra = np.sqrt((Gx/(hw*1.12*R0))**2+((Gz-q[2])/((face-back)*.60*R0))**2); f = np.maximum(f, rr-np.sqrt((y*.80)**2+((ra-1)*hw*1.1*R0)**2))
        f = np.maximum(f, E(0, 1.0, .45, .92, .20, .46)); f = np.maximum(f, E(0, .30, -.06, .52, .52, .14)); add(nd.gaussian_filter(np.clip(f, -.03, .03).astype(np.float32), 1.3), BOT, (900, 220))
        co = vx.coat(vx.region(((g == 3) | ((g == 2) & (X[:, 1] > J[3][1]-.05*k) & (np.abs(X[:, 0]) < .10*k))) & (X[:, 1] < chin+.02*fh)), .034, .05, 1.8); add(co, BOT, (420, 110), bones=2)
    elif hair == 'voile':     # voile qui couvre les cheveux et tombe sur les épaules
        sel = (head & (yy > np.interp(zz, [0, .40, .60, .80, 1], [-.3, -.2, .10, .74, .82]))) | (g == 3) | ((g == 2) & (X[:, 1] > J[3][1]-.10*k)); add(vx.coat(vx.region(sel), .044, .025, 1.8), BOT, (1000, 240))
    elif hair == 'taguia':   # calotte brodée, ronde et basse
        add(vx.coat(vx.region(head & (yy > np.interp(zz, [0, .5, 1], [.68, .76, .86]))), .013, .03, 1.4), BOT, (300, 80))
    elif hair == 'casquette':   # casquette plate : calotte basse et visière
        cap = vx.coat(vx.region(head & (yy > np.interp(zz, [0, .5, 1], [.62, .70, .80]))), .014, .03, 1.4); vis = ell(vx.o, vx.n, c(0, .80, 1.0), np.array([.80*hw, .035*fh, .36*(face-back)])); fr = ell(vx.o, vx.n, c(0, .92, .72), np.array([.98*hw, .13*fh, .48*(face-back)])); add(np.maximum(np.maximum(cap, vis), fr), HAT, (300, 80))
    # --- yeux : petites billes dans les orbites (orbites = creux du maillage : sommets liés aux paupières)
    vv = V[g19 == 4]; ey = chin+.485*fh; ex = .37*hw
    ez = vv[(np.abs(vv[:, 0]-ex) < .012*k) & (np.abs(vv[:, 1]-ey) < .012*k)][:, 2].max(); eyes = (ex, ey, ez)
    for sx in (1, -1):
        for r, dz, zo in ((.0125, -.0122, WHITE), (.0068, -.0050, DARK)):
            V2, T2 = [], []; n1, n2 = 6, 8; r = r*(k if not kid else .9)
            for i in range(n1+1):
                for j in range(n2): a, b = np.pi*i/n1, 2*np.pi*j/n2; V2.append([r*np.sin(a)*np.cos(b)+sx*ex, r*(.62 if zo == WHITE else .85)*np.cos(a)+ey, r*np.sin(a)*np.sin(b)+ez+dz*k])
            for i in range(n1):
                for j in range(n2): a, b, c1, d = i*n2+j, i*n2+(j+1) % n2, (i+1)*n2+j, (i+1)*n2+(j+1) % n2; T2 += [[a, b, c1], [b, d, c1]]
            V2 = np.array(V2); parts.append(dict(l=0, v=V2, t=outward(V2-V2.mean(0), np.array(T2)), z=np.full(len(V2), zo), bones=4, lock=None))
    # --- sac à dos du garçon
    if name == 'garcon':
        c3 = J[2]; bz = V[(g19 == 2) & (np.abs(V[:, 0]) < .06)][:, 2].min(); add(nd.gaussian_filter(np.maximum(ell(vx.o, vx.n, np.array([0, c3[1]-.02, bz-.055]), np.array([.135, .185, .085])), ell(vx.o, vx.n, np.array([0, c3[1]-.09, bz-.10]), np.array([.10, .085, .06]))).astype(np.float32), 1.5), ACC, (220, 70), bones=2)
    # ---------- assemblage
    T = cKDTree(V); jaw = V
    lods = []
    for l in (0, 1):
        vs, ns, ts, zs, ws = [], [], [], [], []; o = 0
        for p in parts:
            if p['l'] != l: continue
            v, t = p['v'], p['t']; n = normals(v, t); d, j = T.query(v, 6); w = (1/(d+.004))[:, :, None]; w = (W19[j]*w).sum(1); 
            if p['bones'] == 'jupe':   # la jupe suit les deux cuisses, moins vers le milieu
                w[:] = 0; u = np.clip((hipY+.04-v[:, 1])/(hipY-kneeY), 0, 1); sL = np.clip(.5+v[:, 0]/(.16*k), 0, 1); b = np.clip((kneeY+.06-v[:, 1])/(.30*k), 0, 1)*.8 if dj else 0; w[:, 0] = 1-.85*u; w[:, 11] = .85*u*sL*(1-b); w[:, 15] = .85*u*(1-sL)*(1-b)
                if dj: w[:, 12] = .85*u*sL*b; w[:, 16] = .85*u*(1-sL)*b
            elif p['bones'] is not None: w[:] = 0; w[:, p['bones']] = 1
            elif p['z'][0] in (HAIR, HAT): w[:] = 0; lo = np.clip((v[:, 1]-(chin-.25*fh))/(.3*fh), 0, 1) if hair in ('long',) else 1; w[:, 4] = lo; w[:, 2] = 1-lo
            i4 = np.argsort(-w, 1)[:, :4]; w4 = np.take_along_axis(w, i4, 1); w4 /= w4.sum(1, keepdims=True); q = np.round(w4*255).astype(int); q[:, 0] += 255-q.sum(1)
            z = p['z'].copy()
            vs.append(v); ns.append(n); ts.append(t+o); zs.append(z); ws.append((i4, q)); o += len(v)
        v, n, t, z = np.concatenate(vs), np.concatenate(ns), np.concatenate(ts), np.concatenate(zs); i4 = np.concatenate([a for a, _ in ws]); q = np.concatenate([b for _, b in ws])
        # ombrage de contact : distance au solide habillé le long de la normale
        sol = nd.distance_transform_edt(~vx.solid)*H3; ao = np.zeros(len(v))
        for r in (.03, .06, .12): I = np.clip(np.round((v+n*(r+.02)-vx.o)/H3).astype(int), 0, vx.n-1); ao += np.clip(1-sol[tuple(I.T)]/r, 0, 1)/3
        lods.append(dict(v=v, n=n, t=t, z=z, bi=i4, bw=q, ao=np.clip(1-ao*.9, .3, 1))); print(name, l, len(v), len(t), flush=True)
    out = dict(lods=lods, J=J, h=ht, face=[float(x) for x in (chin, fh, back, face, hw)], eye=[float(x) for x in eyes]); os.makedirs('/tmp/passants', exist_ok=True); pickle.dump(out, open(f'/tmp/passants/{name}.pkl', 'wb'))
def write(noms=None, sortie='passants.bin'):
    meta = {}; buf = bytearray()
    def put(x):
        while len(buf) % 4: buf.append(0)
        o = len(buf); buf.extend(x.tobytes()); return o
    for name in noms or MODELS:
        o = pickle.load(open(f'/tmp/passants/{name}.pkl', 'rb')); m = dict(J=o['J'].round(4).tolist(), h=o['h'], f=[round(x, 4) for x in o['face']], e=[round(x, 4) for x in o['eye']], l=[])
        for l in o['lods']:
            t = l['t']; _, first = np.unique(t.ravel(), return_index=True); order = t.ravel()[np.sort(first)]; inv = np.zeros(len(l['v']), int); inv[order] = np.arange(len(order)); t = inv[t]; g = lambda x: x[order]
            p = np.round(g(l['v'])*10000).astype(np.int16)
            m['l'].append([len(p), len(t), put(p), put(np.round(g(l['n'])*127).astype(np.int8)), put(g(l['z']).astype(np.uint8)), put(np.round(g(l['ao'])*255).astype(np.uint8)), put(g(l['bi']).astype(np.uint8)), put(g(l['bw']).astype(np.uint8)), put(t.astype(np.uint16))])
        meta[name] = m
    j = json.dumps(meta, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4); raw = np.uint32(len(j)).tobytes()+j+bytes(buf); z = gzip.compress(raw, 9, mtime=0)
    p = os.path.dirname(os.path.abspath(__file__))+'/../../src/assets/'+sortie; open(p, 'wb').write(z); print(len(raw), '->', len(z))
if __name__ == '__main__':
    if sys.argv[1:] == ['nomades']:
        with Pool(2) as P: P.map(build, [n for n in NOMADES if not os.path.exists(f'/tmp/passants/{n}.pkl')], chunksize=1)
        write(list(NOMADES), 'nomades.bin'); sys.exit()
    L = sys.argv[1:] or list(MODELS)
    with Pool(4) as P: P.map(build, L, chunksize=1)
    if all(os.path.exists(f'/tmp/passants/{n}.pkl') for n in MODELS): write()
