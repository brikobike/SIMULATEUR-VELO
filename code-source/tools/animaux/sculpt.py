"""Outils de sculpture des animaux : un corps = des « tranches » (haut, bas, demi-largeur) vues de profil,
fondues ensemble (surface implicite), puis maillage, simplification, ombrage de contact et poids du squelette.
Repère : z vers l'avant, y vers le haut, x vers le côté ; mètres. On ne calcule que la moitié x >= 0 (miroir au chargement)."""
import numpy as np
from skimage.measure import marching_cubes
import pyfqmr

def cr(P, n):
    """Catmull-Rom : n points par intervalle"""
    P = np.asarray(P, float); Q = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); out = []
    for i in range(1, len(Q)-2):
        a, b, c, d = Q[i-1:i+3]
        for t in np.arange(n)/n:
            out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    out.append(P[-1]); return np.array(out)

class Part:
    """tranches : [zt, yt, zb, yb, w, x, egg] + os (indice) par tranche ; k = rayon de fondu avec le reste"""
    def __init__(s, secs, bones, k=.05, name='', sub=3, cap=.8, axis=0):
        s.axis = axis
        secs = np.array(secs, float); s.S = cr(secs, sub); s.S[:, 4] = np.maximum(s.S[:, 4], .004)
        s.b = np.asarray(bones); s.sub = sub; s.k = k; s.name = name; s.cap = cap
        c = (s.S[:, :2]+s.S[:, 2:4])/2; s.c = c
        s.arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))])
    def d(s, p, want=False):
        if not want:      # loin de la pièce : distance à sa boîte (bien plus rapide)
            S = s.S; m = S[:, 4].max(); r = np.hypot(S[:, 0]-S[:, 2], S[:, 1]-S[:, 3]).max()*.5*s.cap; r = min(r, m)
            lo = np.array([S[:, 5].min()-m*1.4, S[:, [1, 3]].min()-r, S[:, [0, 2]].min()-r]); hi = np.array([S[:, 5].max()+m*1.4, S[:, [1, 3]].max()+r, S[:, [0, 2]].max()+r])
            far = np.linalg.norm(np.maximum(0, np.maximum(lo-p, p-hi)), axis=1); I = far < .3
            if not I.all():
                if I.any(): far[I] = s.d0(p[I])
                return far
        return s.d0(p, want)
    def axial(s, p, want):
        """tronc (axis 2 = z) et pattes (axis 1 = y) : tranche lue directement à la bonne position, sans joint visible"""
        ax = s.axis; S, c = s.S, s.c; q = c[:, 0] if ax == 2 else c[:, 1]; o = np.argsort(q); u = p[:, ax]; uu = np.clip(u, q[o[0]], q[o[-1]])
        I = lambda a: np.interp(uu, q[o], a[o]); W = I(S[:, 4]); X = I(S[:, 5]); bt = I(np.arange(len(S))*1.0)
        if ax == 2: a = p[:, 1]-I(c[:, 1]); rv = I((S[:, 1]-S[:, 3])/2)
        else: a = p[:, 2]-I(c[:, 0]); rv = I((S[:, 0]-S[:, 2])/2)
        e = u-uu; w = W*(1-I(S[:, 6])*np.clip(a/rv, -1, 1)); b = p[:, 0]-X; re = np.minimum(rv, w)*s.cap
        k0 = np.sqrt((a/rv)**2+(b/w)**2+(e/re)**2); k1 = np.sqrt((a/rv**2)**2+(b/w**2)**2+(e/re**2)**2)+1e-9
        d = np.where(k0 < 1e-3, -np.minimum(rv, w), k0*(k0-1)/k1); return (d, bt) if want else d
    def d0(s, p, want=False):
        if s.axis: return s.axial(p, want)
        S, c = s.S, s.c; best = np.full(len(p), 1e9); bt = np.zeros(len(p))
        for i in range(len(S)-1):
            A, B = c[i], c[i+1]; v = B-A; L2 = v@v+1e-12
            t = ((p[:, 2]-A[0])*v[0]+(p[:, 1]-A[1])*v[1])/L2; t = np.clip(t, 0, 1)
            q = S[i]+(S[i+1]-S[i])*t[:, None]
            cz, cy = (q[:, 0]+q[:, 2])/2, (q[:, 1]+q[:, 3])/2
            uz, uy = (q[:, 0]-q[:, 2])/2, (q[:, 1]-q[:, 3])/2; rv = np.hypot(uz, uy)+1e-6; uz /= rv; uy /= rv
            dz, dy = p[:, 2]-cz, p[:, 1]-cy
            a = dz*uz+dy*uy; e = dz*uy-dy*uz; w = q[:, 4]*(1-q[:, 6]*np.clip(a/rv, -1, 1)); b = p[:, 0]-q[:, 5]
            re = np.minimum(rv, w)*s.cap
            k0 = np.sqrt((a/rv)**2+(b/w)**2+(e/re)**2); k1 = np.sqrt((a/rv**2)**2+(b/w**2)**2+(e/re**2)**2)+1e-9
            d = np.where(k0 < 1e-3, -np.minimum(rv, w), k0*(k0-1)/k1)
            m = d < best; best[m] = d[m]; bt[m] = i+t[m]
        return (best, bt) if want else best
    def weights(s, bt, nb):
        W = np.zeros((len(bt), nb)); u = np.clip(bt/s.sub, 0, len(s.b)-1-1e-6); i = u.astype(int); f = u-i
        r = np.arange(len(bt)); np.add.at(W, (r, s.b[i]), 1-f); np.add.at(W, (r, s.b[i+1]), f); return W

class Blob:
    """ellipsoïde (muscle) ; neg = creux"""
    def __init__(s, c, r, bone, k=.05, neg=False, rot=0, name=''):
        s.cc, s.r, s.bone, s.k, s.neg, s.rot, s.name = np.array(c, float), np.array(r, float), bone, k, neg, rot, name
    def d(s, p, want=False):
        q = p-s.cc
        if s.rot:
            cs, sn = np.cos(s.rot), np.sin(s.rot); q = np.stack([q[:, 0], q[:, 1]*cs-q[:, 2]*sn, q[:, 1]*sn+q[:, 2]*cs], 1)
        k0 = np.linalg.norm(q/s.r, axis=1); k1 = np.linalg.norm(q/s.r**2, axis=1)+1e-9
        d = np.where(k0 < 1e-3, -s.r.min(), k0*(k0-1)/k1); return (d, np.zeros(len(p))) if want else d
    def weights(s, bt, nb): W = np.zeros((len(bt), nb)); W[:, s.bone] = 1; return W

def smin(a, b, k): h = np.maximum(k-np.abs(a-b), 0)/k; return np.minimum(a, b)-h*h*k*.25
def smax(a, b, k): return -smin(-a, -b, k)

class Body:
    def __init__(s, parts, disp=None): s.parts, s.disp = parts, disp
    def f(s, p):
        out = np.empty(len(p))
        for i in range(0, len(p), 60000):
            q = p[i:i+60000]; d = None
            for a in s.parts:
                if getattr(a, 'neg', False): d = smax(d, -a.d(q), a.k)
                else: e = a.d(q); d = e if d is None else smin(d, e, a.k)
            if s.disp: d = d-s.disp(q)
            out[i:i+60000] = d
        return out
    def grad(s, p, h=.004):
        g = np.zeros_like(p)
        for k in range(3): e = np.zeros(3); e[k] = h; g[:, k] = s.f(p+e)-s.f(p-e)
        g[p[:, 0] < 1e-5, 0] = 0
        return g/(np.linalg.norm(g, axis=1, keepdims=True)+1e-9)
    def mesh(s, lo, hi, h, targets):
        # grossier d'abord, puis fin seulement près de la surface
        xs = np.arange(0, hi[0]+h, h); ys = np.arange(lo[1], hi[1]+h, h); zs = np.arange(lo[2], hi[2]+h, h)
        H = 4; cg = np.meshgrid(xs[::H], ys[::H], zs[::H], indexing='ij'); cp = np.stack([a.ravel() for a in cg], 1)
        cv = s.f(cp).reshape(cg[0].shape)
        V = np.repeat(np.repeat(np.repeat(cv, H, 0), H, 1), H, 2)[:len(xs), :len(ys), :len(zs)]
        near = np.abs(V) < H*h*2.2; I = np.argwhere(near)
        V[near] = s.f(np.stack([xs[I[:, 0]], ys[I[:, 1]], zs[I[:, 2]]], 1))
        v, t, _, _ = marching_cubes(V, 0); v = v*h+[0, lo[1], lo[2]]
        out = []
        for n in targets:
            m = pyfqmr.Simplify(); m.setMesh(v, t); m.simplify_mesh(target_count=n, aggressiveness=4, preserve_border=n > 2000, verbose=False)
            vv, tt, _ = m.getMesh(); vv = np.array(vv); tt = np.array(tt)
            bd = vv[:, 0] < h*.6
            if n <= 2000:   # bord : sommets des arêtes ouvertes
                e = np.sort(np.vstack([tt[:, [0, 1]], tt[:, [1, 2]], tt[:, [2, 0]]]), axis=1); u, c = np.unique(e, axis=0, return_counts=True); bd = np.zeros(len(vv), bool); bd[u[c == 1].ravel()] = True
            for _ in range(2):
                g = s.grad(vv); vv = vv-g*np.clip(s.f(vv), -.02, .02)[:, None]; vv[bd, 0] = 0
            nn = s.grad(vv); fn = np.cross(vv[tt[:, 1]]-vv[tt[:, 0]], vv[tt[:, 2]]-vv[tt[:, 0]])
            if np.sum(fn*nn[tt[:, 0]]) < 0: tt = tt[:, ::-1]
            out.append((vv, nn, tt))
        return out
    def ao(s, v, n, R):
        a = np.zeros(len(v))
        for k, w in ((.12, .3), (.3, .3), (.6, .25), (1, .15)): a += w*np.clip(1-s.f(v+n*R*k)/(R*k), 0, 1)
        g = np.clip(1-v[:, 1]/.25, 0, 1)*.12
        return np.clip(1-a*.95-g, .22, 1)
    def skin(s, v, nb, soft=.035):
        D, Ws = [], []
        for a in s.parts:
            if getattr(a, 'neg', False): continue
            d, bt = a.d(v, True); D.append(d); Ws.append(a.weights(bt, nb))
        D = np.array(D); w = np.exp(-(D-D.min(0))/soft); w /= w.sum(0); s.partw = w
        return np.einsum('pv,pvb->vb', w, np.array(Ws))

class Extra:
    """pièces rapportées (yeux, sabots, cornes, oreilles, crins) : couleur propre"""
    def __init__(s): s.v, s.n, s.t, s.c, s.b, s.mid, s.lod = [], [], [], [], [], [], []; s.N = 0
    def add(s, v, n, t, col, bone, a=0, mirror=True, lod=True):
        v = np.array(v, float); n = np.array(n, float); n /= np.linalg.norm(n, axis=1, keepdims=True)+1e-9
        col = np.array(col, float); col = np.tile(col, (len(v), 1)) if col.ndim == 1 else col
        c = np.hstack([col, np.full((len(v), 1), a) if np.isscalar(a) else np.array(a)[:, None]])
        s.v.append(v); s.n.append(n); s.t.append(np.array(t)); s.c.append(c); s.b.append(np.full(len(v), bone)); s.mid.append(mirror); s.lod.append(lod)
    def ball(s, c, r, col, bone, seg=8, rot=0, lod=True, mirror=True):
        r = np.array(r if np.ndim(r) else [r]*3, float); V, N, T = [], [], []
        for i in range(seg//2+1):
            for j in range(seg):
                th, ph = np.pi*i/(seg//2), 2*np.pi*j/seg; d = np.array([np.sin(th)*np.cos(ph), np.cos(th), np.sin(th)*np.sin(ph)])
                p, q = d*r, d/r
                cs, sn = np.cos(rot), np.sin(rot); R = lambda a: np.array([a[0], a[1]*cs-a[2]*sn, a[1]*sn+a[2]*cs])
                V.append(R(p)+c); N.append(R(q))
        for i in range(seg//2):
            for j in range(seg):
                a, b, d, e = i*seg+j, i*seg+(j+1) % seg, (i+1)*seg+j, (i+1)*seg+(j+1) % seg
                if i: T.append([a, b, d])
                if i < seg//2-1: T.append([b, e, d])
        s.add(V, N, T, col, bone, lod=lod, mirror=mirror)
    def tube(s, P, R, col, bone, seg=7, sub=4, col2=None, flat=1, ridge=0, a=0, mirror=True, lod=True):
        Q = cr(np.column_stack([P, R]), sub); c, r = Q[:, :3], np.maximum(Q[:, 3], .0015); n = len(Q)
        T0 = np.gradient(c, axis=0); T0 /= np.linalg.norm(T0, axis=1, keepdims=True)+1e-9
        u = np.cross(T0[0], [0.3, .2, .93]); u /= np.linalg.norm(u); V, N, C, F = [], [], [], []
        for i in range(n):
            u = u-T0[i]*(u@T0[i]); u /= np.linalg.norm(u); w = np.cross(T0[i], u); rr = r[i]*(1+ridge*(i % 2))
            for j in range(seg):
                g = 2*np.pi*j/seg; o = u*np.cos(g)+w*np.sin(g)*flat; V.append(c[i]+o*rr); N.append(u*np.cos(g)*flat+w*np.sin(g))
                C.append(np.array(col) if col2 is None else np.array(col)+(np.array(col2)-np.array(col))*(i/(n-1))**1.5)
        for i in range(n-1):
            for j in range(seg): A, B, D, E = i*seg+j, i*seg+(j+1) % seg, (i+1)*seg+j, (i+1)*seg+(j+1) % seg; F += [[A, B, D], [B, E, D]]
        s.add(V, N, F, C, bone, a=a, mirror=mirror, lod=lod)
    def ear(s, base, d, face, L, W, bone, inner=(.55, .4, .34), cup=.35, tip=1.0, outer=(0, 0, 0), a=1, nu=7, droop=0):
        """feuille creusée : base, direction, face ouverte"""
        d = np.array(d, float); d /= np.linalg.norm(d); f = np.array(face, float); f -= d*(f@d); f /= np.linalg.norm(f); sd = np.cross(d, f)
        for side in (0, 1):
            V, C, A = [], [], []
            for i in range(nu):
                u = i/(nu-1); w = W*np.sin(np.pi*min(1, .16+.84*u))**.7*(1-u**3*.15*tip) if i < nu-1 else .001
                for j in range(5):
                    q = (j-2)/2; h = cup*w*(q*q)*(1-.5*u)
                    V.append(np.array(base)+d*L*u+np.array([0, -droop*L*u*u, 0])+sd*w*q*(1-.25*cup)+f*(h-(.0 if side else .006+.02*W*(1-u)*(1-q*q))))
                    if side: C.append(inner); A.append(0 if abs(q) < .9 else .6*a)
                    else: C.append(outer); A.append(a)
            V = np.array(V); T = []
            for i in range(nu-1):
                for j in range(4): p = i*5+j; T += [[p, p+1, p+5], [p+1, p+6, p+5]]
            T = np.array(T); N = np.zeros_like(V); fn = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]])
            for k in range(3): np.add.at(N, T[:, k], fn)
            sg = np.sign(np.sum(N@f)) or 1
            want = 1 if side else -1
            if sg != want: N = -N; T = T[:, ::-1]
            s.add(V, N, T, np.array(C), bone, a=np.array(A), lod=True)
    def blades(s, P, D, L, W, col, bone, rng, nrm=None, droop=.5, jit=.25, a=0, mirror=False, lod=True, colj=.15):
        """touffe de mèches : P racines, D directions, L longueurs"""
        P, D = np.array(P, float), np.array(D, float); V, N, T, C = [], [], [], []
        for i, (p, d) in enumerate(zip(P, D)):
            d = d/np.linalg.norm(d)+rng.normal(0, jit, 3); d /= np.linalg.norm(d); l = (L[i] if np.ndim(L) else L)*rng.uniform(.75, 1.2); w = W*rng.uniform(.7, 1.3)
            sd = np.cross(d, rng.normal(0, 1, 3)); sd /= np.linalg.norm(sd)
            g = np.array([0, -1, 0]); m = p+d*l*.5+g*droop*l*.12; e = p+d*l*(1-.35*droop)+g*droop*l*.5
            k = len(V); V += [p-sd*w, p+sd*w, m-sd*w*.8, m+sd*w*.8, e]; nn = nrm if nrm is not None else d+np.array([0, .6, 0]); N += [nn]*5
            T += [[k, k+1, k+2], [k+1, k+3, k+2], [k+2, k+3, k+4]]; q = np.clip(np.array(col)*(1+rng.uniform(-colj, colj)), 0, 1); C += [q*.75, q*.75, q, q, np.minimum(1, q*1.15)]
        s.add(V, N, T, np.array(C), bone, a=a, mirror=mirror, lod=lod)
