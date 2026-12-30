"""Petite faune des hauteurs enneigées (renard roux, écureuil, belette) : même méthode que les autres animaux.
python3 tools/animaux/montagne.py -> src/assets/montagne.bin
Sculptés à la taille d'un chien (même finesse de maillage), puis ramenés à leur taille par a.scale ; un peu plus grands que
nature (renard +10 %, écureuil et belette +40 %), sinon on ne les distingue pas depuis le vélo."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bake
from especes import Animal, front, hind, Blob, A3
R = np.random.default_rng
WHITE, BLACK = (.90, .87, .82), (.07, .055, .05)

def pattes(a, fl, hl, r):          # pattes rondes à la place des sabots
    a.ex.__init__()
    for L, b in ((fl, 8), (hl, 14)): z, y, rz, rx, x = L['st'][-1]; a.parts.append(Blob([x, r[1]*.95, z+r[2]*.5], r, b, .02, name='fl' if b == 8 else 'hl'))
    a.bodyI.parts = a.parts
def oeil(a, l, v, r, ring=None):   # posé pile sur la peau
    X = np.linspace(0, .12, 121); f = a.bodyI.f(np.array([a.H(l, v, x) for x in X])); x = X[np.argmax(f > 0)]
    a.eye(l, v, x-r*.10, r); a.parts.pop()      # sans la paupière prévue pour les grands animaux
    if ring: a.rules.append(('ball', a.H(l, v, x), r*1.7, ring, .55))
def queue(a, P, W, rng, n, L, wd, tip=None, tipcol=WHITE):
    """queue touffue : fuseau + mèches ; tip = part de la longueur d'une autre couleur"""
    P = A3([[0, y, z] for z, y in P]); m = len(P); k = m if tip is None else tip
    j5 = m//2
    a.ex.tube(P[:k], W[:k], (0, 0, 0), 4, 8, 3, a=1, mirror=False)
    if tip is not None: a.ex.tube(P[k-1:], W[k-1:], tipcol, 5, 8, 3, a=0, mirror=False)
    y5, z5 = P[j5][1], P[j5][2]; s0 = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.r_[0, np.cumsum(s0)]; tot = cum[-1]
    a.J[5] = [0, y5, z5]; v = a.ex.v[-1 if tip is None else -2]; d = np.linalg.norm(v[:, None, :]-P[None], axis=2).argmin(1); a.ex.b[-1 if tip is None else -2] = np.where(d >= j5, 5, 4)
    for bone in (4, 5):
        for white in (0, 1):
            Q, D = [], []
            for _ in range(n):
                u = rng.random()**.8*tot*.99; i = min(m-2, int(np.searchsorted(cum, u)-1)); i = max(i, 0); f = (u-cum[i])/s0[i]; p = P[i]+(P[i+1]-P[i])*f; w = W[i]+(W[i+1]-W[i])*f
                b = 5 if i+f >= j5 else 4; wt = tip is not None and i+f >= k-1
                if b != bone or wt != bool(white): continue
                t = (P[i+1]-P[i])/s0[i]; g = rng.uniform(0, 6.28); o = A3([np.cos(g), 0, 0])+np.cross(t, [1, 0, 0])*np.sin(g); Q.append(p+o*w*.75); D.append(t+o*.45)
            if Q: a.ex.blades(Q, D, L, wd, tipcol if white else (0, 0, 0), bone, rng, a=0 if white else 1, droop=.1, jit=.12, lod=False)

def fox():
    body = [(-.36, .455, .355, .04), (-.32, .495, .315, .075), (-.22, .51, .305, .09), (-.08, .505, .285, .094), (.07, .51, .255, .10), (.18, .52, .255, .098), (.26, .51, .295, .085), (.315, .47, .35, .055)]
    neck = [(.18, .515, .31, .325, .088), (.28, .575, .35, .43, .080), (.345, .635, .41, .53, .068)]; P, ang = (.365, .605), .22
    head = [(-.055, .035, -.05, .055), (.0, .052, -.058, .072), (.045, .048, -.058, .068), (.08, .026, -.052, .046), (.120, .012, -.045, .031), (.165, .006, -.040, .024), (.198, -.001, -.032, .017)]
    fl = front(.20, .058, .42, .30, .165, .05, .0125); hl = hind(-.27, .06, .43, .32, .155, .05, .013, back=.05, mus=.92)
    tail = [(-.35, .455), (-.45, .42), (-.56, .35), (-.67, .285), (-.77, .25), (-.85, .245)]
    blobs = [Blob([.066, .39, .19], [.032, .09, .062], 6, .05, rot=.25, name='sh'), Blob([.062, .40, -.24], [.036, .09, .08], 12, .05, name='ha')]
    a = Animal('fox', body, neck, P, ang, head, fl, hl, tail, blobs, kb=.05, kn=.06, kh=.022, kl=.032, hoof='', hoofcol=BLACK, tris=(1700, 460)); rng = R(21)
    pattes(a, fl, hl, [.022, .021, .036]); a.scale = 1.1
    oeil(a, .075, .012, .0100)
    a.ex.ball(a.H(.203, -.012), [.012, .010, .010], (.02, .016, .016), 3, 8, a.ang, mirror=False)
    a.ex.ear(a.H(-.012, .040, .040), A3([.34, 1, -.10]), A3([.35, .0, 1]), .115, .038, 18, (.62, .55, .48), cup=.5, outer=BLACK, a=0)
    queue(a, tail, [.026, .050, .070, .070, .050, .010], rng, 300, .075, .009, tip=5)
    a.rules += [('low', .10, .27, BLACK, .92), ('belly', WHITE, .55), ('ball', a.H(.145, -.052, 0), .075, WHITE, .95), ('ball', a.H(.03, -.075, .05), .055, WHITE, .9),
                ('ball', A3([0, .40, .36]), .115, WHITE, .9), ('ball', a.H(.202, -.0, 0), .016, BLACK, .9)]
    return a

def squirrel():
    # sculpté 2,5 fois plus grand que nature
    body = [(-.30, .26, .13, .045), (-.27, .335, .085, .095), (-.18, .385, .075, .125), (-.06, .375, .095, .122), (.06, .335, .115, .105), (.16, .315, .13, .090), (.225, .29, .16, .062)]
    neck = [(.12, .315, .20, .16, .082), (.20, .335, .255, .20, .075), (.25, .35, .29, .25, .065)]; P, ang = (.265, .325), .42
    head = [(-.06, .045, -.05, .055), (.0, .068, -.068, .078), (.05, .058, -.068, .074), (.09, .036, -.060, .056), (.120, .014, -.050, .042), (.142, -.006, -.040, .026)]
    fl = front(.15, .060, .24, .165, .085, .028, .0125); hl = hind(-.17, .085, .27, .185, .065, .024, .0165, back=.07, mus=1.0)
    tail = [(-.29, .20), (-.38, .24), (-.43, .36), (-.41, .50), (-.42, .62), (-.52, .70), (-.60, .68)]
    blobs = [Blob([.085, .20, -.13], [.045, .105, .11], 12, .05, name='ha'), Blob([.055, .21, .14], [.03, .06, .05], 6, .04, name='sh')]
    a = Animal('squirrel', body, neck, P, ang, head, fl, hl, tail, blobs, kb=.05, kn=.06, kh=.025, kl=.03, hoof='', hoofcol=BLACK, tris=(1300, 380)); rng = R(22)
    pattes(a, fl, hl, [.022, .018, .045]); a.scale = .56
    oeil(a, .062, .012, .0165, (.70, .52, .36))
    a.ex.ball(a.H(.147, -.020), [.010, .009, .008], (.10, .06, .05), 3, 6, a.ang, mirror=False)
    a.ex.ear(a.H(-.005, .052, .045), A3([.30, 1, -.05]), A3([.6, .0, 1]), .085, .032, 18, (.48, .32, .24), cup=.4)
    a.ex.blades([a.H(-.035, .108, .062)]*14, [[.30, 1, -.05]]*14, .060, .006, (.20, .09, .05), 18, rng, droop=0, jit=.16, mirror=True)      # pinceaux des oreilles
    queue(a, tail, [.030, .060, .085, .092, .085, .060, .012], rng, 420, .10, .009)
    a.rules += [('belly', WHITE, .95), ('ball', A3([0, .19, .20]), .085, WHITE, .95), ('ball', a.H(.08, -.07, 0), .05, WHITE, .85), ('low', .01, .06, (.32, .15, .08), .4)]
    return a

def weasel():
    # sculptée 3 fois plus grande que nature : corps en tube, pattes courtes, ventre blanc
    body = [(-.36, .20, .115, .035), (-.32, .24, .095, .065), (-.22, .262, .085, .076), (-.08, .265, .10, .072), (.07, .255, .098, .070), (.20, .25, .095, .070), (.28, .245, .115, .058), (.33, .23, .14, .042)]
    neck = [(.20, .25, .20, .11, .066), (.30, .275, .32, .155, .058), (.385, .32, .42, .215, .052)]; P, ang = (.415, .285), .20
    head = [(-.06, .042, -.050, .052), (.0, .054, -.056, .068), (.045, .049, -.055, .066), (.08, .032, -.050, .053), (.108, .014, -.042, .039), (.128, -.002, -.034, .025)]
    fl = front(.24, .050, .18, .125, .065, .022, .0125); hl = hind(-.24, .055, .19, .135, .06, .022, .013, back=.04, mus=.9)
    tail = [(-.35, .175), (-.45, .165), (-.55, .15), (-.65, .145)]
    a = Animal('weasel', body, neck, P, ang, head, fl, hl, tail, [], kb=.04, kn=.05, kh=.022, kl=.028, hoof='', hoofcol=BLACK, tris=(1200, 340)); rng = R(23)
    pattes(a, fl, hl, [.022, .018, .034]); a.scale = .46
    oeil(a, .068, .008, .0115)
    a.ex.ball(a.H(.132, -.016), [.010, .010, .010], (.14, .07, .06), 3, 6, a.ang, mirror=False)
    a.ex.ear(a.H(-.005, .032, .050), A3([.75, .8, -.1]), A3([.3, .0, 1]), .046, .032, 18, (.60, .45, .36), cup=.35)
    queue(a, tail, [.020, .022, .020, .008], rng, 260, .045, .0055)
    a.rules += [('belly', WHITE, 1.0), ('ball', A3([0, .15, .33]), .09, WHITE, .95), ('ball', a.H(.05, -.055, 0), .062, WHITE, .97), ('ball', a.H(.12, -.04, 0), .035, WHITE, .95)]
    return a

NEW = {'fox': fox, 'squirrel': squirrel, 'weasel': weasel}
if __name__ == '__main__':
    bake.ALL.update(NEW)
    for n in sys.argv[1:] or NEW: bake.bake(n)
    bake.write(list(NEW), 'montagne.bin')
