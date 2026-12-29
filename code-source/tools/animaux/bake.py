"""Fabrique src/assets/animaux.bin (gzip) : python3 tools/animaux/bake.py [espèce…]   (cache dans /tmp/animaux)"""
import sys, json, gzip, os, pickle, numpy as np
from multiprocessing import Pool
from especes import ALL
from sculpt import Extra
NB = 24; FLIP = np.arange(NB); FLIP[6:9], FLIP[9:12] = np.arange(9, 12), np.arange(6, 9); FLIP[12:15], FLIP[15:18] = np.arange(15, 18), np.arange(12, 15); FLIP[18], FLIP[19] = 19, 18

def top4(W):
    i = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, i, 1); w /= w.sum(1, keepdims=True); q = np.round(w*255).astype(int); q[:, 0] += 255-q.sum(1); return i.astype(np.uint8), q.astype(np.uint8)
def ss(x): x = np.clip(x, 0, 1); return x*x*(3-2*x)
def bake(name):
    a = ALL[name](); S = getattr(a, 'scale', 1); g = a.bodyI
    top = max(b[:, [1, 3]].max() for b in [p.S for p in a.parts if hasattr(p, 'S')])+.12; zz = np.concatenate([p.S[:, [0, 2]].ravel() for p in a.parts if hasattr(p, 'S')])
    big = top/1.6; h = .0095*max(.55, min(1.9, big)); w = max(p.S[:, 4].max() for p in a.parts if hasattr(p, 'S'))+.12
    ylo = a.fl['st'][-1][1]-.03
    L = g.mesh([0, ylo, zz.min()-.1], [w, top, zz.max()+.12], h, a.tris)
    out = {'lods': [], 'J': (a.J*S).round(4).tolist(), 'h': float(top*S)}
    fc = getattr(a, 'furcards', None)
    if fc:      # mèches posées sur le corps
        rng = np.random.default_rng(2)
        if fc == 'boar':
            P, D, l = [], [], []; v, n, t = L[0]; ar = np.linalg.norm(np.cross(v[t[:, 1]]-v[t[:, 0]], v[t[:, 2]]-v[t[:, 0]]), axis=1); ce = v[t].mean(1); ar = ar*((ce[:, 1] > .42)&(ce[:, 2] < .72)); T = rng.choice(len(t), 420, p=ar/ar.sum())
            P = ce[T]-n[t[T, 0]]*.006; D = np.tile([0, -.28, -1.], (420, 1))+n[t[T, 0]]*.32; fc = (P, D, .06, .0055, (0, 0, 0)); al = 1
        else: al = 0
        P, D, l, wd, c = fc; e = Extra(); e.blades(P, D, l, wd, c, 0, rng, a=al, droop=.25, jit=.16); n5 = np.repeat(g.grad(P), 5, 0); e.n[0] = n5; a.fur = (e, P)
    for k, (v, n, t) in enumerate(L):
        W = g.skin(v, NB); ao = g.ao(v, n, .16*big+.05); col = np.zeros((len(v), 3)); al = np.ones(len(v))
        pw = {}
        for p, wg in zip([p for p in a.parts if not getattr(p, 'neg', False)], g.partw): pw[p.name] = pw.get(p.name, 0)+wg
        def mix(c, s): 
            nonlocal col, al; s = np.clip(s, 0, 1); keep = al*(1-s); na = 1-keep; col = np.where(na[:, None] > 1e-4, (col*((1-al)*(1-s))[:, None]+np.array(c)*s[:, None])/np.maximum(na, 1e-4)[:, None], col); al = keep
        for r in a.rules:
            if r[0] == 'ball': d = np.linalg.norm(v-r[1], axis=1); mix(r[3], r[4]*ss((r[2]*1.25-d)/(r[2]*.5)))
            elif r[0] == 'low': lg = pw['fl']+pw['hl']+pw.get('sh', 0)+pw.get('ha', 0); mix(r[3], r[4]*lg*ss((r[2]-v[:, 1])/(r[2]-r[1])))
            elif r[0] == 'belly': mix(r[1], r[2]*ss((-n[:, 1]-.05)/.7)*np.clip(pw['body']+.6*(pw['fl']+pw['hl'])*(v[:, 1] > top*.35), 0, 1))
            elif r[0] in ('head', 'neck'): mix(r[1], r[2]*pw[r[0]])
            elif r[0] == 'front': mix(r[3], r[4]*ss((v[:, 2]-r[1])/(r[2]-r[1])))
        if name == 'sheep': m = np.clip(ss((v[:, 2]-.585+(.80-v[:, 1])*.25)/.05)+ss((.30-v[:, 1])/.05), 0, 1); mix((.80, .75, .67), m)
        # phase des rayures (zèbre) : le long du corps, de l'encolure et des membres
        ph = np.zeros(len(v))
        if name == 'zebra':
            sw = np.zeros(len(v)); pz = 0
            y, z = v[:, 1], v[:, 2]; hipz, hipy = -.50, 1.25
            th = np.arctan2(y-1.0, -(z+.10)); bodyp = np.where(z > -.25, (z+.25)*11.5, 0); r_ = np.maximum(0, -.25-z)     # croupe : rayures qui basculent vers l'arrière
            bodyp = np.where(z > -.25, (z+.25)*11.5+ (y-1.1)*1.2, -(r_)*9+(y-1.1)*(1.2+r_*24))
            leg = y*17.; nk = [p for p in a.parts if p.name == 'neck'][0]; dn, bt = nk.d(v, True); npv = (.44+.25)*11.5+bt/3*3.1
            H = v-a.H(0, 0); l = H[:, 2]*a.fz[0]+H[:, 1]*a.fz[1]; hv = H[:, 2]*a.uz[0]+H[:, 1]*a.uz[1]; hp = npv.max()+l*13+np.abs(hv)*9
            lw = ss((1.02-y)/.16)*(pw['fl']+pw['hl']+pw.get('sh', 0)*.8+pw.get('ha', 0)*.8); lw = np.clip(lw, 0, 1)
            near = lambda A, B, m: 2*np.round(np.median((A-B)[m])/2) if m.any() else 0      # raccords : phases accordées à un tour près
            fr = z > 0; leg = leg+np.where(fr, near(bodyp, leg, fr&(np.abs(lw-.5) < .3)), near(bodyp, leg, ~fr&(np.abs(lw-.5) < .3)))
            npv = npv+near(bodyp, npv, np.abs(pw['neck']-.5) < .2); hp = hp+near(npv, hp, np.abs(pw['head']-.5) < .3)
            wn, wh = np.clip(pw['neck']+pw['head'], 0, 1), np.clip(pw['head'], 0, 1); npv = npv*(1-wh)+hp*wh; bodyp = bodyp*(1-wn)+npv*wn
            ph = np.where(lw > .5, leg, bodyp)
        E = [(a.ex.v[i], a.ex.n[i], a.ex.t[i], a.ex.c[i], a.ex.b[i], a.ex.mid[i], 2 if getattr(a, 'antler', 1e9) <= i < getattr(a, 'antlerEnd', 0) else 0) for i in range(len(a.ex.v)) if k == 0 or a.ex.lod[i]]
        W4 = [top4(W)]
        half = [(v, n, t, np.column_stack([col, al]), W4[0][0], W4[0][1], ao, ph, 0)]; sing = []
        for ev, en, et, ec, eb, mir, gp in E:
            bi = np.zeros((len(ev), 4), np.uint8); bi[:, 0] = eb; bw = np.zeros((len(ev), 4), np.uint8); bw[:, 0] = 255
            if len(ev) >= 5 and eb.min() == eb.max() and eb[0] in (0, 1, 2) and not mir or (eb[0] == 0 and mir):   # crins : suivent la peau
                bi, bw = top4(g.skin(ev, NB))
            (half if mir else sing).append((ev, en, et, ec, bi, bw, np.where(eb == 18, np.clip(.35+(-ev[:, 2]+1.62)*.9, .3, .95), .92) if name == 'elephant' else np.full(len(ev), .92), np.zeros(len(ev)), gp))
        if getattr(a, 'fur', None) and k == 0:
            e, P = a.fur; bi, bw = top4(g.skin(np.repeat(P, 5, 0), NB)); A = np.repeat(g.ao(P, g.grad(P), .2), 5); half.append((e.v[0], e.n[0], e.t[0], e.c[0], bi, bw, np.clip(A*.9, 0, 1), np.zeros(len(A)), 0))
        def pack(L):
            L = sorted(L, key=lambda x: x[8]); o = 0; T = []; cnt = 0
            for q in L: T.append(q[2]+o); o += len(q[0]); cnt += len(q[2])*(q[8] == 0)
            if not L: return None
            f = lambda i: np.concatenate([q[i] for q in L])
            return dict(p=(f(0)*S), n=f(1), t=np.concatenate(T), c=f(3), bi=f(4), bw=f(5), ao=f(6), ph=f(7), nt=int(cnt))
        out['lods'].append([pack(half), pack(sing)])
        print(name, k, 'demi', len(out['lods'][-1][0]['t']), 'centre', len(out['lods'][-1][1]['t']) if sing else 0, flush=True)
    os.makedirs('/tmp/animaux', exist_ok=True); pickle.dump(out, open(f'/tmp/animaux/{name}.pkl', 'wb')); return name

def write(noms=None, sortie='animaux.bin'):
    here = os.path.dirname(os.path.abspath(__file__)); meta = {}; buf = bytearray()
    def put(x):
        while len(buf) % 4: buf.append(0)
        o = len(buf); buf.extend(x.tobytes()); return o
    for name in noms or ALL:
        o = pickle.load(open(f'/tmp/animaux/{name}.pkl', 'rb')); m = {'J': o['J'], 'h': o['h'], 'q': 0, 'l': []}
        q = max(np.abs(p['p']).max() for l in o['lods'] for p in l if p)/32000; m['q'] = q
        for l in o['lods']:
            r = []
            for p in l:
                if p is None: r.append(None); continue
                # sommets dans l'ordre d'emploi : se compresse mieux
                t = p['t']; _, first = np.unique(t.ravel(), return_index=True); order = t.ravel()[np.sort(first)]; inv = np.zeros(len(p['p']), int); inv[order] = np.arange(len(order)); t = inv[t]
                g = lambda x: x[order]
                P = np.round(g(p['p'])/q).astype(np.int16); Ph = np.clip(np.round(g(p['ph'])*400), -32000, 32000).astype(np.int16); D = np.diff(P, axis=0, prepend=P[:1]*0).astype(np.int16)
                r.append([len(P), len(t), p['nt'], put(np.column_stack([D, np.diff(Ph, prepend=0).astype(np.int16)]).T), put(np.round(g(p['n'])*127).astype(np.int8).T), put(np.round(np.clip(g(p['c']), 0, 1)*255).astype(np.uint8).T), put(g(p['bi']).T), put(g(p['bw']).T), put(np.round(g(p['ao'])*255).astype(np.uint8)), put(np.diff(t.ravel(), prepend=0).astype(np.int16))])
            m['l'].append(r)
        meta[name] = m
    j = json.dumps(meta, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
    raw = np.uint32(len(j)).tobytes()+j+bytes(buf); z = gzip.compress(raw, 9, mtime=0); p = here+'/../../src/assets/'+sortie; open(p, 'wb').write(z); print(len(raw), '->', len(z))
if __name__ == '__main__':
    L = sys.argv[1:] or list(ALL)
    if L != ['-']:
        with Pool(4) as P: P.map(bake, L, chunksize=1)
    if all(os.path.exists(f'/tmp/animaux/{n}.pkl') for n in ALL): write()
