"""Anatomie de chaque espèce : silhouettes de profil relevées sur les proportions réelles (mètres)."""
import numpy as np
from sculpt import Part, Blob, Body, Extra, cr
R = np.random.default_rng
A3 = np.array

class Animal:
    def __init__(s, name, body, neck, P, ang, head, fl, hl, tail, blobs=(), kb=.09, kn=.10, kh=.05, kl=.07, headblobs=(), disp=None, hoof='cloven', hoofcol=(.13, .11, .1), hoofr=1, tris=(2700, 620)):
        s.name, s.P, s.ang, s.fl, s.hl, s.tail = name, P, ang, fl, hl, tail; s.tris = tris; s.ex = Extra(); s.rules = []
        s.fz, s.uz = A3([np.cos(ang), -np.sin(ang)]), A3([np.sin(ang), np.cos(ang)])
        bz = [list(b)+[0]*(7-len(b)) if len(b) > 5 else [b[0], b[1], b[0], b[2], b[3], 0, b[4] if len(b) > 4 else 0] for b in body]
        nk = [[a, b, c, d, w, 0, (e[0] if e else 0)] for a, b, c, d, w, *e in neck]
        hd = []
        for l, vt, vb, w, *e in head: t, b = s.h2(l, vt), s.h2(l, vb); hd.append([t[0], t[1], b[0], b[1], w, 0, e[0] if e else 0])
        nb = {3: [1, 2, 3], 4: [0, 1, 2, 3], 5: [0, 1, 1, 2, 3]}[len(nk)]
        s.parts = [Part(bz, [0]*len(bz), kb, 'body', 6, .45, 2), Part(nk, nb, kn, 'neck', 9), Part(hd, [3]*len(hd), kh, 'head', 4)]
        for L, b, nm in ((fl, 6, 'fl'), (hl, 12, 'hl')):
            st = [[z+rz, y, z-rz, y, rx, x, 0] for z, y, rz, rx, x in L['st']]
            s.parts.append(Part(st, [b+i for i in L['b']], kl, nm, 5, .8, 1))
        s.parts += list(blobs)+[Blob(s.H(*c), r, 3, k, neg, ang, 'head') for c, r, k, neg in headblobs]
        s.bodyI = Body(s.parts, disp)
        for L, b in ((fl, 8), (hl, 14)): s.hoof(L, b, hoof, hoofcol, hoofr)
        # squelette : pivots
        nk0 = nk[0]; mid = nk[len(nk)//2]
        s.J = np.zeros((24, 3))
        s.J[1] = [0, (nk0[1]*.5+nk0[3]*.5), (nk0[0]+nk0[2])/2]; s.J[2] = [0, (mid[1]+mid[3])/2, (mid[0]+mid[2])/2]; s.J[3] = [0, P[1]-.03, P[0]]
        s.J[4] = [0, tail[0][1], tail[0][0]]; s.J[5] = [0, tail[len(tail)//2][1], tail[len(tail)//2][0]]
        for L, b in ((fl, 6), (hl, 12)):
            for i, (z, y) in enumerate(L['piv']): x = L['st'][3][4]; s.J[b+i] = [x, y, z]; s.J[b+3+i] = [-x, y, z]
        s.J[18] = s.J[19] = s.J[3]
    def h2(s, l, v): p = A3(s.P)+s.fz*l+s.uz*v; return p
    def H(s, l, v, x=0): p = s.h2(l, v); return A3([x, p[1], p[0]])
    def D(s, l, v, x=0): p = s.fz*l+s.uz*v; return A3([x, p[1], p[0]])
    def hoof(s, L, b, kind, col, hr):
        z, y, rz, rx, x = L['st'][-1]
        def loft(cx, w, l, zc, h):
            V, N = [], []; n = 9
            for yy, k, dz in ((h, .82, -.012*hr), (h*.45, .96, 0), (0, 1.08, .008*hr)):
                for j in range(n): g = 2*np.pi*j/n; V.append([cx+np.cos(g)*w*k, yy, zc+dz+np.sin(g)*l*k]); N.append([np.cos(g)/w, .3/w, np.sin(g)/l])
            T = []
            for i in range(2):
                for j in range(n): a, c, d, e = i*n+j, i*n+(j+1) % n, (i+1)*n+j, (i+1)*n+(j+1) % n; T += [[a, c, d], [c, e, d]]
            s.ex.add(V, N, T, col, b, lod=True)
        h = y+.02*hr
        if kind == 'cloven':
            for sd in (-1, 1): loft(x+sd*rx*.55, rx*.56, rz*1.35, z+rz*.35, h)
        elif kind == 'single': loft(x, rx*1.2, rz*1.3, z+rz*.3, h)
        else:
            loft(x, rx*1.02, rz*1.02, z, .05)
            for g in (-.9, -.3, .3, .9): s.ex.ball([x+np.sin(g)*rx*1.0, .06, z+np.cos(g)*rz*1.0], [.045, .05, .03], (.62, .58, .52), b, 6, lod=False)
    def eye(s, l, v, x, r, ring=None):
        s.ex.ball(s.H(l, v, x), [r*.75, r, r], (.02, .013, .01), 3, 8, s.ang)
        s.parts.append(Blob(s.H(l+r*.1, v+r*.75, x-r*.25), [r*1.0, r*.75, r*1.6], 3, .015, rot=s.ang, name='head'))
        if ring: s.rules.append(('ball', s.H(l, v, x), r*2.4, ring, .6))
    def nostril(s, l, v, x, r): s.ex.ball(s.H(l, v, x), [r*.55, r*.75, r*1.1], (.05, .035, .035), 3, 6, s.ang, lod=False)
    def tailtube(s, r0, r1, col=(0, 0, 0), a=1, tuft=None, rng=None, L=.2, W=.012, n=34):
        P = [[0, y, z] for z, y in s.tail]; m = len(P); Q = [r0+(r1-r0)*i/(m-1) for i in range(m)]
        k = len(s.ex.v); s.ex.tube(P, Q, col, 4, 6, 3, a=a, mirror=False); v = s.ex.v[-1]; y5 = s.J[5][1]; s.ex.b[-1] = np.where(v[:, 1] < y5, 5, 4)
        if tuft is not None: e = A3(P[-1]); s.ex.blades([e+[0, (rng.random())*L*.5, 0] for _ in range(n)], [[0, -1, -.1]]*n, L, W, tuft, 5, rng, droop=.2, jit=.16)

def front(z, x, sh, el, kn, fe, t, tx=None, bones=(0, 0, 0, 1, 1, 1, 2, 2), sl=.0):
    """patte avant : z du genou, x, hauteurs épaule, coude, genou, boulet ; t = demi-épaisseur du canon"""
    tx = tx or t
    st = [(z+.04*sh, sh, t*4.6, tx*2.3, x*.95), (z-.02*sh, (sh+el)/2, t*4.2, tx*2.5, x), (z-.02*sh, el, t*3.7, tx*2.4, x), (z, kn*.72+el*.28, t*2.25, tx*1.85, x),
          (z+.004, kn, t*1.5, tx*1.5, x*.97), (z, (kn+fe)*.5, t, tx, x*.95), (z+.004, fe, t*1.35, tx*1.35, x*.95), (z+t*1.0, fe*.5, t*1.05, tx*1.15, x*.95)]
    return dict(st=st, b=list(bones), piv=[(z-.02*sh, (sh+el)/2), (z, kn), (z, fe)])
def hind(z, x, hip, st_, ho, fe, t, tx=None, back=.10, mus=1.0):
    """patte arrière : z du sabot ; hanche, grasset (genou), jarret, boulet"""
    tx = tx or t
    s = [(z+back*.7, hip, t*6.2*mus, tx*3.2*mus, x*.92), (z+back*.9, (hip+st_)/2, t*5.6*mus, tx*3.2*mus, x), (z+back*.9, st_, t*4.8*mus, tx*2.9*mus, x), (z+back*.2, st_*.45+ho*.55, t*2.75, tx*2.0, x*.95),
         (z-back*.35, ho, t*1.75, tx*1.35, x*.9), (z-back*.12, (ho+fe)*.5, t*1.08, tx*1.02, x*.9), (z, fe, t*1.35, tx*1.35, x*.9), (z+t*1.1, fe*.5, t*1.05, tx*1.15, x*.9)]
    return dict(st=s, b=[0, 0, 0, 1, 1, 1, 2, 2], piv=[(z+back*.9, (hip+st_)/2+.05), (z-back*.3, ho), (z, fe)])

DARK, CREAM = (.09, .07, .06), (.86, .8, .7)
def curve_horn(a, pts, r, col, col2, bone=3, ridge=.0, seg=8, sub=4):
    a.antler = len(a.ex.v); a.antlerEnd = a.antler+1      # cornes : adultes seulement
    a.ex.tube([a.H(*p) for p in pts], r, col, bone, seg, sub, col2, ridge=ridge)

def bovid(name, hump=0, big=1, horns='cow'):
    if name == 'bison':
        body = [(-.98, 1.12, .92, .10), (-.90, 1.26, .74, .20), (-.66, 1.34, .82, .27), (-.35, 1.40, .70, .31), (0, 1.52, .56, .36), (.32, 1.72, .50, .37), (.56, 1.74, .48, .34), (.76, 1.58, .52, .27), (.90, 1.36, .70, .17)]
        neck = [(.66, 1.62, .82, .56, .25), (.92, 1.46, .98, .56, .23), (1.06, 1.28, 1.02, .66, .18)]
        P, ang = (1.06, 1.16), 1.0; head = [(-.06, .09, -.16, .12), (.06, .13, -.24, .17), (.2, .11, -.24, .155), (.34, .075, -.17, .115), (.46, .06, -.10, .09), (.53, .045, -.08, .085), (.57, .01, -.05, .05)]
        fl = front(.50, .17, .95, .72, .36, .13, .036); hl = hind(-.72, .16, 1.0, .68, .44, .13, .035, mus=1.0)
        tail = [(-.96, 1.2), (-1.02, 1.08), (-1.04, .92), (-1.04, .74)]
    else:
        s = 1.0
        body = [(-.86, 1.24, .98, .10), (-.80, 1.34, .80, .20), (-.62, 1.385, .82, .275), (-.36, 1.36, .675, .305), (-.05, 1.335, .585, .345, .08), (.25, 1.33, .575, .335, .05), (.50, 1.36+hump*.4, .60, .285), (.68, 1.345+hump*.3, .66, .225), (.80, 1.24, .76, .14)]
        neck = [(.52, 1.35, .74, .76, .185), (.80, 1.385, .90, .885, .135), (1.04, 1.46, 1.08, 1.10, .105)]
        if name == 'buffalo':
            body = [(z, yt-.02, yb-.03, w*1.08, *e) for z, yt, yb, w, *e in body]; neck = [(.52, 1.33, .74, .74, .19), (.82, 1.31, .92, .84, .145), (1.10, 1.31, 1.10, .97, .115)]
        P, ang = {'buffalo': ((1.10, 1.21), .62)}.get(name, ((1.05, 1.375), .92))
        head = [(-.05, .06, -.11, .085), (.05, .085, -.165, .118), (.16, .075, -.175, .115), (.28, .055, -.135, .082), (.39, .048, -.09, .070), (.455, .046, -.082, .080), (.50, .02, -.06, .060)]
        if name == 'zebu': head = [(l*1.12, vt*.95, vb*.92, w*.9) for l, vt, vb, w in head]
        fl = front(.50, .155, .98, .74, .40, .135, .033*big); hl = hind(-.66, .15, 1.06, .76, .47, .135, .034*big)
        tail = [(-.86, 1.30), (-.915, 1.18), (-.93, .92), (-.92, .62)]
    blobs = [Blob([.19, 1.0, .45], [.09, .24, .17], 6, .10, rot=.3, name='sh'), Blob([.17, 1.12, -.58], [.10, .2, .2], 12, .10, name='ha'), Blob([.20, 1.27, -.50], [.06, .05, .08], 0, .09, name='body'),
             Blob([.36, 1.12, -.34], [.09, .14, .10], 0, .12, neg=True), Blob([.0, .69, .72], [.09, .13, .12], 0, .12, name='body')]
    if name in ('cow', 'zebu'):
        blobs.append(Part([[.60, .86, .60, .60, .035, 0, 0], [.80, 1.0, .82, .70, .028, 0, 0], [.99, 1.16, 1.02, .97, .022, 0, 0]], [0, 1, 2], .07, 'neck'))   # fanon
    if hump and name == 'zebu': blobs.append(Blob([0, 1.39, .47], [.08, .15, .19], 0, .14, rot=-.25, name='body'))
    hb = [((.11, -.10, .085), (.045, .075, .085), .05, False), ((.27, .0, .10), (.03, .035, .07), .04, True)]
    disp = None
    if name == 'bison':
        rg = R(5); K = rg.normal(0, 26, (10, 3)); F = rg.uniform(0, 6.28, 10)
        disp = lambda p: np.sin(p@K.T+F).sum(1)*.0042*np.clip((p[:, 2]-.05)/.35, 0, 1)*np.clip((p[:, 1]-.55)/.2, 0, 1)
    a = Animal(name, body, neck, P, ang, head, fl, hl, tail, blobs, headblobs=hb, disp=disp)
    rng = R(3)
    big_ = 1.12 if name == 'bison' else .97 if name == 'zebu' else 1
    ex = .155 if name == 'bison' else .106
    a.eye(.155, .022, ex*.98, .021)
    for l, v, x, r in [(.475*big_, .012, .052*big_, .021)]: a.nostril(l, v, x, r)
    muz = {'cow': (.62, .47, .42), 'zebu': (.14, .12, .12)}.get(name, (.07, .06, .06))
    a.rules += [('ball', a.H(.49*big_, -.02, 0), .13, muz, .92)]
    if name in ('cow', 'zebu'):
        a.rules += [('ball', a.H(.36, -.02, 0), .13, CREAM, .30), ('belly', CREAM, .35), ('ball', A3([.05, .60, -.48]), .15, (.78, .56, .48), .8)]
        if name == 'cow': a.parts.append(Blob([.06, .63, -.46], [.10, .10, .15], 0, .06, name='body')); [a.ex.ball([.06, .525, z], [.013, .032, .013], (.74, .5, .44), 0, 6, lod=False) for z in (-.41, -.52)]
    # oreilles, cornes, queue
    eL, eW, dr = {'zebu': (.25, .062, .5), 'bison': (.13, .045, .2)}.get(name, (.21, .068, .12))
    a.ex.ear(a.H(.02, .0 if name != 'bison' else .02, .09 if name != 'bison' else .14), A3([1, .05, -.18]), A3([.1, -.25, 1]), eL, eW, 18, (.62, .46, .4) if name == 'cow' else (.3, .22, .2), droop=dr)
    HC, HT = (.78, .72, .6), (.12, .1, .09)
    if name == 'cow': curve_horn(a, [(-.02, .05, .06), (-.03, .075, .15), (.0, .12, .225), (.03, .20, .245)], [.030, .027, .018, .003], HC, HT)
    if name == 'zebu': curve_horn(a, [(-.02, .05, .05), (-.06, .13, .12), (-.09, .24, .19), (-.06, .37, .20)], [.032, .029, .02, .003], (.42, .38, .34), HT)
    if name == 'buffalo': curve_horn(a, [(-.0, .05, .05), (-.05, .06, .20), (-.16, .06, .34), (-.31, .07, .37), (-.43, .10, .29)], [.050, .046, .036, .022, .003], (.2, .19, .185), (.09, .09, .09), ridge=.08, seg=6, sub=5)
    if name == 'bison': curve_horn(a, [(.02, .08, .12), (.0, .10, .21), (.0, .17, .265), (.01, .27, .25)], [.040, .035, .022, .003], (.17, .15, .14), (.06, .05, .05))
    tc = {'cow': (.35, .24, .16), 'bison': (.08, .05, .035)}.get(name, (.07, .06, .05))
    a.tailtube(.026, .013, tuft=tc, rng=rng, L=.26, W=.014)
    if name == 'bison':
        n = 620; c0 = (.19, .125, .08); P = []; D = []; Lh = []
        g = a.bodyI
        while len(P) < n:
            p = A3([rng.uniform(0, .4), rng.uniform(.5, 1.8), rng.uniform(.15, 1.25)])
            for _ in range(5): p = p-g.grad(p[None])[0]*g.f(p[None])[0]
            nn = g.grad(p[None])[0]
            if abs(g.f(p[None])[0]) > .01 or p[0] < 0: continue
            dl = np.linalg.norm(p-a.H(.33, 0, 0));
            if dl < .19: continue
            P.append(p-nn*.01); D.append(A3([0, -1, -.35])+nn*.45); Lh.append(.09 if p[1] > 1.1 else .15)
        P, D = A3(P), A3(D); W = np.argmin([np.abs(P[:, 2]-.55), np.abs(P[:, 2]-.9), np.abs(P[:, 2]-1.0), np.abs(P[:, 2]-1.15)], axis=0)
        a.furcards = (P, D, Lh, .016, c0)
        for i in range(60): pass
        q = [a.H(rng.uniform(.16, .36), -.19+rng.uniform(-.02, .04), rng.normal(0, .035)) for _ in range(70)]; a.ex.blades(q, [[0, -1, -.1]]*70, .24, .016, (.06, .038, .025), 3, rng, droop=.1, jit=.12)
        q = [a.H(rng.uniform(-.05, .12), .11, rng.normal(0, .09)) for _ in range(90)]; a.ex.blades(q, [a.D(.8, .45, (p[0])*3) for p in q], .13, .016, (.07, .045, .03), 3, rng, droop=.3, jit=.25)
        a.rules += [('front', .15, .6, (.19, .125, .08), .7), ('head', (.13, .088, .06), .8)]
    return a

def equid(name):
    k = {'horse': 1, 'donkey': .80, 'zebra': .86}[name]
    # cheval : garrot 1,58 m
    body = [(-.84, 1.36, 1.10, .10), (-.76, 1.48, .92, .20), (-.56, 1.555, .97, .262), (-.32, 1.525, .86, .265), (-.04, 1.475, .755, .285), (.24, 1.50, .73, .27, .10), (.46, 1.575, .75, .235, .15), (.64, 1.50, .82, .195), (.78, 1.33, .95, .12)]
    neck = [(.44, 1.55, .74, .98, .165), (.66, 1.70, .88, 1.22, .115), (.84, 1.90, 1.00, 1.50, .085), (.98, 2.02, 1.10, 1.74, .075)]
    P, ang = (1.01, 1.925), .95
    if name != 'horse': neck = [(.44, 1.52, .74, .98, .16), (.70, 1.63, .90, 1.18, .115), (.90, 1.76, 1.04, 1.41, .09), (1.06, 1.85, 1.16, 1.60, .078)]; P, ang = (1.08, 1.76), .92
    q = 1.0 if name == 'horse' else 1.12
    head = [(l*q, a*q, b*q, w*q) for l, a, b, w in [(-.04, .06, -.09, .070), (.06, .072, -.17, .095), (.17, .068, -.195, .098), (.29, .052, -.145, .076), (.41, .042, -.095, .058), (.51, .042, -.082, .060), (.575, .03, -.065, .052), (.605, .0, -.04, .03)]]
    fl = front(.47, .135, 1.15, .92, .50, .165, .030); hl = hind(-.68, .13, 1.27, .97, .59, .165, .031, back=.12, mus=1.06)
    tail = [(-.83, 1.42), (-.90, 1.33), (-.925, 1.12), (-.93, .9)]
    blobs = [Blob([.165, 1.22, .47], [.07, .22, .15], 6, .10, rot=.35, name='sh'), Blob([.155, 1.30, -.58], [.09, .19, .2], 12, .11, name='ha'), Blob([.09, 1.10, .74], [.075, .13, .09], 0, .09, name='body'), Blob([.31, 1.22, -.36], [.07, .15, .08], 0, .12, neg=True)]
    hb = [((.13*q, -.10*q, .075*q), (.035*q, .085*q, .085*q), .05, False), ((.30*q, -.01, .085*q), (.022, .03, .10), .05, True)]
    a = Animal(name, body, neck, P, ang, head, fl, hl, tail, blobs, headblobs=hb, hoof='single', hoofcol=(.16, .14, .125))
    rng = R(4); a.eye(.165*q, .018*q, .085*q, .022); a.nostril(.555*q, .008*q, .037*q, .019*q)
    if name == 'horse':
        a.ex.ear(a.H(-.01, .055, .045), A3([.22, 1, .12]), A3([.45, 0, 1]), .155, .036, 18, (.25, .2, .18), cup=.6)
        mc, tc = (.055, .043, .036), (.05, .04, .034); a.rules += [('ball', a.H(.58, -.02, 0), .13, (.09, .075, .07), .8), ('low', .28, .75, (.05, .04, .035), .85)]
        a.tailtube(.03, .016, tuft=tc, rng=rng, L=.62, W=.02, n=70)
        e = [[0, 1.36-.4*rng.random(), -.89-.03*rng.random()] for _ in range(50)]; a.ex.blades(e, [[0, -1, -.12]]*50, .6, .02, tc, 4, rng, droop=.1, jit=.1)
    elif name == 'donkey':
        a.ex.ear(a.H(-.01, .055, .055), A3([.32, 1, .0]), A3([.5, 0, 1]), .33, .055, 18, (.5, .42, .36), cup=.6)
        mc, tc = (.12, .1, .09), (.12, .1, .09); W = (.82, .79, .74)
        a.rules += [('ball', a.H(.60, -.03, 0), .17, W, .92), ('ball', a.H(.165*q, .018*q, .1), .085, W, .85), ('belly', W, .75), ('ball', a.H(.69, -.02, 0), .06, (.2, .17, .16), .8)]
        a.tailtube(.026, .013, tuft=tc, rng=rng, L=.34, W=.012, n=36)
    else:
        a.ex.ear(a.H(-.01, .055, .052), A3([.28, 1, .05]), A3([.5, 0, 1]), .2, .05, 18, (.3, .27, .25), cup=.6)
        mc, tc = (.05, .045, .045), (.05, .045, .045); a.rules += [('ball', a.H(.64, -.02, 0), .15, (.07, .055, .05), .95), ('belly', (.93, .92, .89), .5)]
        a.tailtube(.026, .013, tuft=tc, rng=rng, L=.34, W=.012, n=40)
    # crinière : le long de la ligne du dessus de l'encolure
    top = cr([[n[1], n[0]] for n in neck], 12); n = 230 if name == 'horse' else 260; Pz, Dz, bn, cc = [], [], [], []
    for i in range(n):
        u = rng.random()**.9; j = u*(len(top)-1.01); i0 = int(j); y, z = top[i0]+(top[i0+1]-top[i0])*(j-i0); y -= .002 if name == 'horse' else .012
        t = top[min(i0+1, len(top)-1)]-top[max(i0-1, 0)]; nr = A3([-t[1], t[0]])/(np.hypot(*t)+1e-9); nr = A3([abs(t[1]), -t[0]])/(np.hypot(*t)+1e-9)
        Pz.append([rng.normal(.016, .01) if name == 'horse' else rng.normal(0, .012), y, z]); sd = 1 if i % 5 < 3 else -1; Pz[-1][0] *= sd; Dz.append([sd*(.85+rng.normal(0, .15)), -1, -.12] if name == 'horse' else [rng.normal(0, .08), nr[0], nr[1]]); bn.append(1 if u < .5 else 2)
        cc.append(mc if name != 'zebra' or np.sin(u*np.hypot(neck[0][0]-neck[-1][0], neck[0][1]-neck[-1][1])/k*52) > 0 else (.9, .89, .86))
    Pz, Dz, bn = A3(Pz), A3(Dz), A3(bn)
    for b in (1, 2):
        for c in sorted(set(cc)):
            m = (bn == b)&A3([x == c for x in cc])
            if m.any(): a.ex.blades(Pz[m], Dz[m], .24 if name == 'horse' else .085, .016 if name == 'horse' else .011, c, b, rng, droop=.4 if name == 'horse' else 0, jit=.14 if name == 'horse' else .08)
    if name == 'horse': q_ = [a.H(rng.uniform(-.03, .05), .06, rng.normal(0, .02)) for _ in range(26)]; a.ex.blades(q_, [a.D(1, .25)]*26, .2, .014, mc, 3, rng, droop=.3, jit=.14)
    a.scale = k; return a

def cervid(name):
    if name == 'elk':
        body = [(-.90, 1.46, 1.16, .10), (-.82, 1.60, 1.02, .19), (-.60, 1.70, 1.16, .25), (-.32, 1.70, .99, .28), (.0, 1.76, .87, .31), (.28, 1.88, .82, .30, .08), (.50, 1.95, .83, .25, .1), (.68, 1.82, .90, .20), (.82, 1.60, 1.05, .13)]
        neck = [(.50, 1.90, .76, 1.10, .18), (.76, 1.82, .90, 1.28, .135), (1.0, 1.84, 1.05, 1.44, .11)]
        P, ang = (1.03, 1.735), .72; head = [(-.05, .06, -.12, .085), (.06, .08, -.17, .105), (.20, .07, -.16, .10), (.36, .055, -.12, .078), (.50, .07, -.105, .078), (.62, .075, -.125, .088), (.70, .05, -.125, .078), (.745, .0, -.09, .05)]
        fl = front(.50, .14, 1.30, 1.06, .62, .20, .034); hl = hind(-.66, .135, 1.42, 1.12, .74, .20, .035, back=.14, mus=.92); tail = [(-.90, 1.52), (-.94, 1.48), (-.96, 1.42), (-.965, 1.37)]
    else:
        body = [(-.66, 1.06, .84, .08), (-.60, 1.155, .72, .15), (-.44, 1.20, .78, .185), (-.24, 1.175, .675, .19), (.0, 1.15, .585, .21), (.22, 1.165, .565, .20, .08), (.38, 1.20, .575, .172, .12), (.51, 1.14, .64, .14), (.62, 1.01, .73, .09)]
        neck = [(.38, 1.18, .58, .74, .125), (.56, 1.27, .72, .95, .083), (.70, 1.43, .81, 1.17, .062), (.80, 1.55, .89, 1.35, .056)]
        P, ang = (.82, 1.485), .75; head = [(-.035, .045, -.065, .052), (.04, .056, -.105, .070), (.12, .05, -.108, .068), (.21, .034, -.078, .047), (.29, .028, -.056, .036), (.345, .028, -.05, .036), (.38, .005, -.03, .022)]
        if name == 'reindeer':
            body = [(z, yt-.06, yb-.09, w*1.18, *e) for z, yt, yb, w, *e in body]; neck = [(.36, 1.12, .58, .60, .14), (.58, 1.10, .74, .70, .105), (.80, 1.19, .88, .90, .078)]
            P, ang = (.82, 1.11), .70; head = [(l*1.04, a*1.1, b*1.1, w*1.12) for l, a, b, w in head]
            fl = front(.36, .10, .84, .64, .36, .12, .025); hl = hind(-.48, .10, .95, .70, .45, .12, .026)
        else: fl = front(.37, .09, .92, .72, .42, .135, .0195); hl = hind(-.50, .09, 1.0, .76, .50, .135, .0205, back=.11, mus=1.08)
        tail = [(-.65, 1.10-(.06 if name == 'reindeer' else 0)), (-.70, 1.05), (-.72, 1.0), (-.725, .95)]
    f = 1.5 if name == 'elk' else 1; y0 = body[4][1]
    blobs = [Blob([.115*f, y0-.26*f, .38*f], [.05*f, .16*f, .10*f], 6, .07, rot=.35, name='sh'), Blob([.11*f, y0-.15*f, -.46*f], [.06*f, .15*f, .15*f], 12, .08, name='ha')]
    if name == 'elk': blobs.append(Blob([0, 1.87, .44], [.09, .10, .30], 0, .16, name='body'))
    hb = [((.10*f, -.055*f, .05*f), (.022*f, .045*f, .055*f), .035*f, False), ((.20*f, -.005, .055*f), (.014*f, .022*f, .05*f), .03, True)]
    a = Animal(name, body, neck, P, ang, head, fl, hl, tail, blobs, kb=.07*f, kn=.08*f, kh=.035*f, kl=.055*f, headblobs=hb, hoofcol=(.09, .075, .07)); rng = R(6)
    e = (.19, .02, .096, .020) if name == 'elk' else (.115, .016, .066, .0165) if name == 'deer' else (.12, .017, .074, .016); a.eye(*e)
    a.nostril(*((.70, .015, .062, .024) if name == 'elk' else (.362, .004, .017, .010)))
    a.ex.ear(a.H(-.02, .03*f, .045*f), A3([.85, .7, -.25]), A3([.35, -.1, 1]), .26 if name == 'elk' else .175 if name == 'deer' else .13, .06 if name == 'elk' else .043 if name == 'deer' else .034, 18, (.62, .52, .42), cup=.55)
    if name == 'deer': a.rules += [('ball', a.H(.375, .0, 0), .035, (.05, .04, .04), .95), ('ball', a.H(.31, -.05, 0), .05, (.8, .72, .6), .7), ('belly', (.75, .62, .48), .6), ('ball', A3([.03, 1.0, -.68]), .15, (.90, .80, .62), .92), ('low', .3, .8, (.36, .26, .19), .5), ('ball', A3([0, 1.23, 0]), .16, (.24, .15, .09), .35)]
    if name == 'reindeer': W = (.86, .82, .75); a.rules += [('neck', W, .85), ('ball', A3([.03, .92, -.68]), .17, W, .95), ('belly', W, .75), ('low', .1, .7, (.2, .16, .13), .65), ('ball', a.H(.37, -.01, 0), .06, W, .7), ('ball', a.H(.10, .02, .07), .06, (.2, .16, .13), .4)]
    if name == 'elk': a.rules += [('low', .75, 1.15, (.55, .47, .38), .8), ('ball', a.H(.66, -.04, 0), .19, (.28, .21, .16), .7), ('belly', (.35, .27, .2), .5)]
    a.ex.tube([[0, y, z] for z, y in tail], [.035*f, .04*f, .032*f, .006], (.9, .8, .62) if name == 'deer' else (.85, .8, .72) if name == 'reindeer' else (0, 0, 0), 4, 6, 3, a=1 if name == 'elk' else 0, mirror=False)
    a.antler = len(a.ex.v)       # à partir d'ici : bois (mâles seulement)
    B, T = (.34, .25, .17), (.78, .7, .56)
    if name in ('deer', 'reindeer'):
        r = name == 'reindeer'
        beam = [(-.0, .045, .03), (-.09, .16, .10), (-.20, .33, .21), (-.24, .52, .26), (-.17, .68, .24)] if not r else [(-.0, .045, .03), (-.13, .13, .09), (-.33, .27, .20), (-.40, .49, .27), (-.27, .72, .24), (-.14, .82, .19)]
        a.ex.tube([a.H(*p) for p in beam], [.021, .017, .0155, .012, .004] if not r else [.017, .014, .013, .012, .009, .003], B, 3, 6, 4, T)
        tines = [((-.02, .075, .05), (.10, .10, .08), (.17, .20, .09)), ((-.06, .13, .085), (.05, .19, .13), (.11, .30, .14)), ((-.18, .30, .19), (-.05, .37, .26), (.0, .47, .28)), ((-.235, .50, .255), (-.31, .60, .31), (-.33, .72, .32)), ((-.235, .52, .26), (-.14, .58, .32), (-.07, .68, .34))]
        if r: tines = [((-.02, .07, .04), (.12, .08, .04), (.24, .13, .02)), ((-.09, .11, .07), (.02, .22, .12), (.10, .33, .13)), ((-.38, .42, .25), (-.47, .47, .27), (-.53, .54, .27)), ((-.37, .56, .265), (-.42, .69, .28), (-.41, .80, .27)), ((-.28, .71, .245), (-.30, .82, .25), (-.27, .92, .24)), ((-.21, .77, .215), (-.20, .88, .21), (-.15, .96, .2))]
        for t in tines: a.ex.tube([a.H(*p) for p in t], [.0125, .010, .003], B, 3, 5, 3, T)
    else:   # élan : larges palettes
        a.ex.tube([a.H(*p) for p in [(.0, .06, .05), (-.02, .09, .17), (-.05, .15, .30)]], [.032, .028, .036], B, 3, 7, 4)
        O = [(.10, .16, .30), (.20, .27, .46), (.10, .24, .52), (.13, .40, .66), (.0, .34, .68), (-.02, .53, .80), (-.12, .42, .76), (-.20, .56, .84), (-.24, .40, .74), (-.38, .47, .80), (-.33, .30, .62), (-.24, .19, .42), (-.12, .13, .29)]
        c = A3([-.06, .22, .48]); V, N, Tt, C = [], [], [], []
        for sd in (0, 1):
            nn = a.D(*(A3([-.05, .85, -.55])*(1 if sd == 0 else -1))); k0 = len(V); V.append(a.H(*c)+nn*.004); N.append(nn); C.append(B)
            for i, o in enumerate(O): V.append(a.H(*o)+nn*(.012 if i % 2 == 0 else .004)); N.append(nn+a.D(*(A3(o)-c))*.8); C.append(B if i % 2 == 0 else (.5, .4, .28))
            for i in range(len(O)): t = [k0, k0+1+i, k0+1+(i+1) % len(O)]; Tt.append(t if sd else t[::-1])
        a.ex.add(V, N, Tt, A3(C), 3)
        q = [a.H(rng.uniform(.12, .26), -.155, rng.normal(0, .02)) for _ in range(40)]
    a.antlerEnd = len(a.ex.v)
    if name == 'elk': a.ex.blades(q, [[0, -1, 0]]*40, .2, .012, (.1, .07, .05), 3, rng, droop=.1, jit=.12)
    if name == 'reindeer':   # crinière claire sous le cou
        q = []; 
        for _ in range(120): u = rng.random(); q.append([rng.normal(0, .035), .62+u*.24, .62+u*.22])
        a.ex.blades(q, [[0, -1, -.15]]*120, .13, .012, (.88, .84, .77), 1, rng, droop=.2, jit=.18)
    return a

def caprid(name):
    sheep = name == 'sheep'
    body = [(-.50, .70, .55, .06), (-.45, .755, .44, .12), (-.32, .78, .47, .155), (-.14, .755, .375, .18), (.05, .745, .325, .19, .05), (.20, .755, .335, .17), (.31, .76, .36, .14), (.40, .71, .42, .10), (.46, .62, .47, .06)]
    neck = [(.30, .75, .43, .46, .10), (.44, .83, .54, .60, .07), (.55, .94, .62, .78, .055)]; P, ang = (.57, .895), .72
    head = [(-.03, .035, -.05, .042), (.035, .046, -.08, .055), (.10, .04, -.082, .052), (.17, .026, -.06, .037), (.225, .02, -.045, .030), (.255, .015, -.036, .026), (.275, .0, -.022, .014)]
    fl = front(.28, .075, .60, .47, .27, .085, .0165); hl = hind(-.37, .078, .64, .49, .31, .085, .0165, back=.075)
    tail = [(-.50, .70), (-.53, .745), (-.56, .775), (-.60, .78)]
    blobs = [Blob([.10, .57, .27], [.04, .12, .075], 6, .05, rot=.35, name='sh'), Blob([.095, .63, -.34], [.045, .10, .10], 12, .06, name='ha')]; disp = None
    if sheep:
        fl = front(.26, .085, .55, .43, .235, .075, .0165); hl = hind(-.36, .085, .58, .44, .28, .075, .0165, back=.065, mus=.9)
        body = [(-.56, .66, .46, .09), (-.49, .765, .36, .18), (-.32, .80, .31, .235), (-.10, .795, .285, .255), (.10, .79, .29, .25), (.27, .795, .32, .215), (.40, .76, .38, .165), (.50, .66, .46, .09)]
        neck = [(.28, .77, .46, .42, .16), (.44, .86, .56, .56, .115), (.54, .91, .62, .72, .080)]; P, ang = (.58, .865), .78; head = [(l*1.0, a*1.08, b*1.02, w*1.12) for l, a, b, w in head]
        tail = [(-.55, .66), (-.59, .60), (-.60, .52), (-.595, .44)]
        rg = R(8); K = rg.normal(0, 1, (26, 3)); K = K/np.linalg.norm(K, axis=1, keepdims=True)*rg.uniform(45, 95, 26)[:, None]; F = rg.uniform(0, 6.28, 26); Hc = P
        def disp(p):
            m = np.clip((p[:, 1]-.32)/.10, 0, 1)*np.clip((.60-p[:, 2]+(p[:, 1]-.75)*-.3)/.07, 0, 1); s = np.sin(p@K.T+F).sum(1)/5.1; return (.010*np.tanh(s*1.3)+.006)*m
    hb = [((.075, -.045, .04), (.017, .035, .045), .025, False)]
    a = Animal(name, body, neck, P, ang, head, fl, hl, tail, blobs, kb=.05, kn=.06, kh=.028, kl=.04, headblobs=hb, disp=disp, hoofcol=(.12, .1, .09)); rng = R(9)
    a.eye(.085, .014, .051 if not sheep else .056, .0125); a.nostril(.256, .0, .011, .008)
    if sheep:
        SK = (.80, .75, .67); a.wool = True
        a.rules += [('head', SK, .0)]
        a.facecol = True
        a.ex.ear(a.H(-.005, .01, .05), A3([1, -.12, -.15]), A3([.1, .2, 1]), .125, .032, 18, (.72, .56, .5), cup=.45, droop=.25, outer=SK, a=0)
        a.ex.tube([[0, y, z] for z, y in tail], [.045, .05, .042, .015], (0, 0, 0), 4, 7, 3, a=1, mirror=False)
        # toison : petites mèches qui cassent la silhouette
    else:
        a.ex.ear(a.H(-.005, .015, .042), A3([1, -.1, -.1]), A3([.15, .05, 1]), .16, .034, 18, (.62, .47, .42), cup=.5, droop=.3)
        curve_horn(a, [(-.0, .04, .022), (-.05, .13, .035), (-.14, .20, .065), (-.24, .20, .10), (-.31, .14, .13)], [.021, .0195, .016, .011, .002], (.36, .31, .26), (.16, .13, .11), ridge=.12, seg=6, sub=6)
        a.ex.tube([[0, y, z] for z, y in tail], [.02, .022, .018, .004], (0, 0, 0), 4, 6, 3, a=1, mirror=False)
        q = [a.H(rng.uniform(.17, .23), -.045, rng.normal(0, .008)) for _ in range(34)]; a.ex.blades(q, [[0, -1, .05]]*34, .15, .007, (0, 0, 0), 3, rng, a=1, droop=.1, jit=.1)
        a.rules += [('ball', a.H(.27, -.005, 0), .03, (.24, .19, .18), .6), ('low', .2, .42, (.1, .08, .07), .35)]
        q = []
        for _ in range(150): z = rng.uniform(-.42, .34); q.append([rng.uniform(.05, .13), .43+.02*rng.random(), z])
        a.ex.blades(q, [[.15, -1, -.25]]*150, .075, .009, (0, 0, 0), 0, rng, a=1, mirror=True, droop=.1, jit=.15, lod=False)
        a.rules += [('ball', a.ex and A3([.05, .40, -.33]), .07, (.72, .52, .46), .5)]; a.parts.append(Blob([.035, .405, -.31], [.05, .06, .07], 0, .035, name='body'))
    return a

def boar():
    body = [(-.62, .66, .50, .07), (-.56, .74, .41, .13), (-.42, .80, .43, .165), (-.20, .83, .345, .18), (.05, .875, .30, .188), (.26, .915, .30, .182), (.42, .90, .34, .16), (.54, .84, .42, .13)]
    neck = [(.36, .91, .46, .36, .165), (.52, .86, .60, .42, .145), (.64, .80, .68, .47, .118)]; P, ang = (.64, .70), .42
    head = [(-.06, .10, -.17, .10), (.05, .095, -.175, .110), (.15, .065, -.15, .092), (.25, .05, -.105, .070), (.34, .046, -.076, .057), (.42, .046, -.062, .050), (.455, .040, -.052, .046)]
    fl = front(.32, .085, .58, .44, .22, .08, .021, .0195); hl = hind(-.44, .085, .64, .47, .27, .08, .021, .0195, back=.075, mus=.92)
    tail = [(-.62, .66), (-.655, .60), (-.665, .50), (-.66, .40)]
    blobs = [Blob([.12, .60, .30], [.055, .17, .12], 6, .07, rot=.2, name='sh'), Blob([.11, .60, -.43], [.055, .13, .12], 12, .07, name='ha')]
    hb = [((.10, -.06, .07), (.045, .075, .08), .045, False)]
    a = Animal('boar', body, neck, P, ang, head, fl, hl, tail, blobs, kb=.06, kn=.09, kh=.04, kl=.05, headblobs=hb, hoofcol=(.07, .06, .055)); rng = R(11)
    a.eye(.165, .035, .074, .0125)
    # groin
    c = a.H(.467, -.004); V = [c+a.D(.004, 0)]; N = [a.D(1, 0)]; T = []
    for i in range(12): g = 2*np.pi*i/12; V.append(c+a.D(0, np.cos(g)*.047, np.sin(g)*.045)); N.append(a.D(1, np.cos(g)*.3, np.sin(g)*.3)); T.append([0, 1+(i+1) % 12, 1+i])
    a.ex.add(V, N, T, (.24, .17, .155), 3, mirror=False); a.ex.tube([a.H(.440, -.004), a.H(.469, -.004)], [.047, .047], (.2, .145, .13), 3, 12, 2, mirror=False)
    a.ex.ball(a.H(.469, -.005, .018), [.0085, .013, .004], (.03, .02, .02), 3, 6, a.ang, lod=False)
    a.ex.ear(a.H(-.0, .075, .07), A3([.42, 1, -.12]), A3([.75, .05, .8]), .135, .046, 18, (.13, .1, .085), cup=.5)
    a.rules += [('ball', a.H(.44, -.01, 0), .14, (.10, .078, .066), .75), ('low', .16, .40, (.065, .05, .042), .9), ('belly', (.17, .13, .1), .4), ('ball', a.H(.02, -.09, .1), .12, (.36, .29, .22), .35)]
    a.tailtube(.014, .008, tuft=(.06, .05, .04), rng=rng, L=.13, W=.007, n=20)
    # soies : crête dorsale + pelage rêche
    top = cr([[b[1], b[0]] for b in body[2:]]+[[.86, .52+.04], [.80, .66]], 10); q, D, B = [], [], []
    for _ in range(300): i = int(rng.random()**.75*(len(top)-1)); y, z = top[i]; q.append([rng.normal(0, .018), y-.012, z]); D.append([rng.normal(0, .15), .75, -.9]); B.append(0 if z < .42 else 1 if z < .56 else 2)
    q, D, B = A3(q), A3(D), A3(B)
    for b in (0, 1, 2): a.ex.blades(q[B == b], D[B == b], .105, .0065, (.085, .066, .052), b, rng, droop=0, jit=.13, lod=b == 0)
    a.antler = len(a.ex.v)
    a.ex.tube([a.H(.325, -.05, .046), a.H(.335, -.025, .070), a.H(.325, .02, .077), a.H(.30, .05, .070)], [.0095, .009, .007, .0015], (.86, .81, .68), 3, 6, 4)
    a.antlerEnd = len(a.ex.v)
    a.furcards = 'boar'
    return a

def elephant():
    body = [(-1.42, 2.02, 1.55, .20), (-1.32, 2.32, 1.22, .42), (-1.0, 2.60, 1.05, .60), (-.55, 2.66, .96, .69), (0, 2.58, .92, .73), (.5, 2.62, .97, .68), (.85, 2.74, 1.08, .56), (1.12, 2.60, 1.30, .42), (1.28, 2.38, 1.55, .28)]
    neck = [(.95, 2.70, 1.15, 1.42, .44), (1.25, 2.76, 1.40, 1.68, .36), (1.52, 2.90, 1.62, 1.95, .31)]; P, ang = (1.52, 2.60), .95
    head = [(-.20, .22, -.20, .20), (-.05, .36, -.42, .31), (.18, .36, -.50, .345), (.42, .28, -.44, .30), (.66, .21, -.24, .215), (.86, .175, -.17, .165)]
    def leg(z, x, h, el, kn, r, back=0): 
        st = [(z+back*.4, h, r*1.7, r*1.35, x*.92), (z+back*.8, (h+el)/2, r*1.6, r*1.35, x), (z+back, el, r*1.32, r*1.22, x), (z+back*.5, (el+kn)/2, r*1.08, r*1.04, x), (z, kn, r*1.0, r*1.0, x), (z-back*.2, kn*.6, r*.9, r*.92, x), (z, .22, r*.98, r*1.0, x), (z+.02, .06, r*1.14, r*1.12, x)]
        return dict(st=st, b=[0, 0, 0, 1, 1, 1, 2, 2], piv=[(z+back*.6, (h+el)/2), (z, kn), (z, .22)])
    fl = leg(.82, .36, 1.75, 1.35, .72, .205); hl = leg(-.95, .34, 1.75, 1.30, .66, .215, .10)
    tail = [(-1.42, 2.12), (-1.55, 1.85), (-1.57, 1.45), (-1.55, 1.05)]
    blobs = [Blob([.38, 1.85, .82], [.20, .50, .30], 6, .2, name='sh'), Blob([.36, 1.8, -.95], [.22, .5, .36], 12, .22, name='ha')]
    hb = [((.0, .33, .13), (.17, .14, .24), .16, False), ((.40, .16, .30), (.10, .10, .16), .12, True), ((.10, -.10, .31), (.06, .2, .2), .1, False)]
    a = Animal('elephant', body, neck, P, ang, head, fl, hl, tail, blobs, kb=.22, kn=.25, kh=.14, kl=.16, headblobs=hb, hoof='pad', hoofcol=(.33, .31, .29), tris=(3300, 760)); rng = R(13)
    e = a.H(.88, 0); T = [[e[2]-.12, e[1]+.18, .20, 3], [e[2]+.02, e[1]-.12, .165, 20], [e[2]+.08, e[1]-.45, .135, 21], [e[2]+.09, e[1]-.80, .108, 22], [e[2]+.10, e[1]-1.12, .085, 23], [e[2]+.16, e[1]-1.36, .068, 23], [e[2]+.25, e[1]-1.46, .058, 23]]
    st = []
    for i, (z, y, r, b) in enumerate(T):
        n = T[min(i+1, 6)]; p = T[max(i-1, 0)]; d = A3([n[0]-p[0], n[1]-p[1]]); d /= np.hypot(*d); u = A3([-d[1], d[0]]); st.append([z+u[0]*r, y+u[1]*r, z-u[0]*r, y-u[1]*r, r*.98, 0, 0])
    a.parts.append(Part(st, [t[3] for t in T], .10, 'trunk'))
    for i, b in enumerate((20, 21, 22, 23)): a.J[b] = [0, T[i+1][1]+.12, T[i+1][0]-.01]
    a.eye(.34, .10, .315, .032)
    # défenses, grandes oreilles
    a.ex.tube([a.H(.60, -.10, .17), a.H(.86, -.16, .22), a.H(1.10, -.10, .27), a.H(1.28, .08, .27)], [.06, .056, .045, .008], (.85, .8, .68), 3, 9, 4, (.93, .9, .82))
    O = [(.0, .42), (-.20, .52), (-.48, .50), (-.74, .34), (-.86, .06), (-.80, -.26), (-.62, -.56), (-.40, -.78), (-.20, -.72), (-.08, -.42), (.0, -.10)]
    O = cr(O+[O[0]], 2)[:-1]; b0 = A3([.33, 2.42, 1.62]); V, C, A = [], [], []; nr = 4; m = len(O)
    for sd in (0, 1):
        for i in range(nr+1):
            for (z, y) in O:
                k = i/nr; zz, yy = -.02+(z+.02)*k, .0+y*k; out = .09+.62*(1-np.exp(zz*1.5))+.05*np.sin(yy*7+zz*5)*k; V.append(b0+[out*.9+(.018 if sd else 0)*(1-k), yy, zz*.86]); C.append((0, 0, 0)); A.append(1)
    V = A3(V); Tt = []
    for sd in (0, 1):
        o = sd*(nr+1)*m
        for i in range(nr):
            for j in range(m): p, q, r_, s_ = o+i*m+j, o+i*m+(j+1) % m, o+(i+1)*m+j, o+(i+1)*m+(j+1) % m; f = [[p, q, r_], [q, s_, r_]]; Tt += f if sd else [x[::-1] for x in f]
    Tt = A3(Tt); fn = np.cross(V[Tt[:, 1]]-V[Tt[:, 0]], V[Tt[:, 2]]-V[Tt[:, 0]]); N = np.zeros_like(V); [np.add.at(N, Tt[:, k], fn) for k in range(3)]
    h = len(V)//2
    if N[h:, 0].sum() < 0: N = -N; Tt = Tt[:, ::-1]
    a.ex.add(V, N, Tt, A3(C), 18, a=A3(A)); a.J[18] = b0; a.J[19] = b0*[-1, 1, 1]
    a.tailtube(.045, .022, tuft=(.07, .06, .06), rng=rng, L=.35, W=.012, n=26)
    a.rules += [('low', .1, .5, (.40, .36, .32), .3)]
    return a

ALL = {'cow': lambda: bovid('cow'), 'zebu': lambda: bovid('zebu', hump=.05, big=.92), 'buffalo': lambda: bovid('buffalo', big=1.12), 'bison': lambda: bovid('bison'),
       'goat': lambda: caprid('goat'), 'sheep': lambda: caprid('sheep'), 'donkey': lambda: equid('donkey'), 'horse': lambda: equid('horse'), 'zebra': lambda: equid('zebra'),
       'deer': lambda: cervid('deer'), 'elk': lambda: cervid('elk'), 'reindeer': lambda: cervid('reindeer'), 'elephant': elephant, 'boar': boar}
