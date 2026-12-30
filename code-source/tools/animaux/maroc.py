"""Animaux du Maroc (Patrick, 2026-12-30) : dromadaire (une seule bosse : il n'y a pas de chameau à deux bosses au Maroc) et fennec.
Même méthode que les autres animaux. python3 tools/animaux/maroc.py -> src/assets/maroc.bin
Fennec un peu plus grand que nature (+25 %), sinon on ne le distingue pas depuis le vélo."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bake
from especes import Animal, front, hind, Blob, A3
from montagne import pattes, oeil, queue
R = np.random.default_rng

def dromedary():
    # 1,85 m au garrot, 2,1 m à la bosse ; ventre très remonté vers l'arrière, encolure en U, longues pattes à coussinets
    body = [(-.80, 1.50, 1.30, .07), (-.73, 1.605, 1.17, .145), (-.55, 1.70, 1.20, .205), (-.30, 1.77, 1.115, .265, .12), (-.02, 1.80, 1.005, .30, .16), (.24, 1.76, .955, .285, .14), (.46, 1.72, .97, .235, .08), (.62, 1.63, 1.04, .175), (.74, 1.50, 1.16, .10)]
    neck = [(.46, 1.70, .66, 1.12, .165), (.86, 1.485, .90, 1.10, .108), (1.13, 1.60, 1.27, 1.315, .080), (1.245, 1.86, 1.435, 1.74, .064), (1.30, 2.07, 1.475, 1.96, .062)]
    P, ang = (1.395, 2.065), .16
    head = [(-.06, .050, -.075, .062), (.02, .078, -.105, .082), (.10, .080, -.108, .082), (.19, .052, -.100, .066), (.28, .034, -.088, .052), (.36, .036, -.086, .053), (.42, .024, -.080, .050), (.455, -.008, -.060, .032)]
    fl = front(.44, .135, 1.46, 1.13, .68, .15, .034); hl = hind(-.57, .125, 1.52, 1.12, .72, .15, .034, back=.10, mus=.92)
    tail = [(-.78, 1.47), (-.835, 1.36), (-.85, 1.18), (-.845, .98)]
    blobs = [Blob([.155, 1.38, .42], [.075, .24, .15], 6, .09, rot=.25, name='sh'), Blob([.14, 1.44, -.53], [.085, .21, .17], 12, .10, name='ha'),
             Blob([0, 1.80, -.08], [.135, .285, .36], 0, .22, name='body'), Blob([0, .985, .36], [.075, .05, .10], 0, .05, name='body')]      # bosse ; coussin du poitrail
    hb = [((.27, -.005, .062), (.025, .03, .07), .03, True), ((.05, .055, .060), (.045, .028, .030), .03, False)]
    a = Animal('dromedary', body, neck, P, ang, head, fl, hl, tail, blobs, kb=.09, kn=.10, kh=.035, kl=.06, headblobs=hb, hoof='', tris=(3000, 720)); rng = R(31)
    pattes(a, fl, hl, [.078, .048, .105]); a.eye(.085, .022, .073, .021)

    a.nostril(.415, .006, .030, .015)
    a.ex.ear(a.H(-.035, .045, .058), A3([.50, 1, -.35]), A3([.6, .1, 1]), .105, .036, 18, (.50, .40, .32), cup=.6)
    a.ex.tube([a.H(.448, -.045, 0), a.H(.44, -.047, .030), a.H(.37, -.052, .053), a.H(.30, -.055, .054)], [.0035, .0045, .004, .001], (.16, .11, .09), 3, 5, 3)      # bouche
    a.tailtube(.026, .014, tuft=(.10, .07, .05), rng=rng, L=.26, W=.013, n=34)
    # laine : toupet de la bosse, gorge et épaules
    def peau(p, d):      # racine posée sur la peau, vers d
        p, d = A3(p, float), A3(d, float)
        for _ in range(60):
            if a.bodyI.f(p[None])[0] > -.006: break
            p = p+d*.008
        return p
    q = [peau([abs(rng.normal(0, .035)), 1.90, -.08+rng.uniform(-.17, .17)], [0, 1, 0]) for _ in range(130)]; a.ex.blades(q, [[rng.normal(0, .3), .30, -1] for p in q], .075, .010, (.27, .18, .11), 0, rng, droop=.7, jit=.18)
    for b, u0, u1 in ((1, .0, .5), (2, .5, 1.)):
        q = []
        for _ in range(80): u = rng.uniform(u0, u1); y, z = np.interp(u, [0, .35, .7, 1], [1.30, 1.28, 1.48, 1.72]), np.interp(u, [0, .35, .7, 1], [.72, .95, 1.17, 1.31]); n = A3([0, -1, .1]) if u < .5 else A3([0, -.6, .8]); q.append(peau([abs(rng.normal(0, .022)), y, z], n/np.linalg.norm(n)))
        a.ex.blades(q, [[rng.normal(0, .1), -1, .05] for _ in q], .10, .011, (.40, .29, .19), b, rng, droop=.2, jit=.14)
    a.rules += [('ball', A3([0, 2.06, -.07]), .20, (.27, .18, .11), .55), ('ball', a.H(.42, -.04, 0), .10, (.62, .52, .42), .6), ('belly', (.66, .56, .44), .4), ('low', .05, .5, (.60, .49, .37), .35), ('ball', A3([0, .95, .36]), .10, (.20, .15, .12), .8)]
    return a

def fennec():
    # sculpté à la taille d'un renard : museau court et fin, oreilles immenses, robe crème, bout de queue noir
    W, K = (.93, .89, .81), (.08, .06, .05)
    body = [(-.33, .44, .345, .042), (-.29, .485, .305, .078), (-.19, .495, .30, .094), (-.06, .49, .29, .098), (.07, .49, .27, .099), (.17, .495, .27, .094), (.24, .485, .30, .082), (.29, .45, .345, .056)]
    neck = [(.16, .49, .29, .32, .084), (.255, .55, .33, .42, .077), (.30, .615, .385, .50, .072)]; P, ang = (.335, .585), .24
    head = [(-.045, .030, -.05, .050), (.0, .060, -.062, .082), (.045, .056, -.062, .076), (.078, .030, -.054, .050), (.110, .012, -.046, .030), (.145, .004, -.038, .021), (.168, -.004, -.032, .014)]
    fl = front(.19, .056, .40, .285, .155, .048, .0115); hl = hind(-.25, .058, .41, .305, .15, .048, .012, back=.05, mus=.9)
    tail = [(-.32, .44), (-.42, .40), (-.52, .33), (-.62, .27), (-.71, .24), (-.78, .235)]
    a = Animal('fennec', body, neck, P, ang, head, fl, hl, tail, [Blob([.066, .39, -.22], [.036, .09, .08], 12, .05, name='ha')], kb=.05, kn=.06, kh=.022, kl=.03, hoof='', hoofcol=K, tris=(1500, 420)); rng = R(32)
    pattes(a, fl, hl, [.024, .021, .038]); a.scale = .70
    oeil(a, .068, .010, .0135, (.45, .30, .20))
    a.ex.ball(a.H(.173, -.016), [.0105, .009, .009], (.02, .016, .016), 3, 8, a.ang, mirror=False)
    a.ex.ear(a.H(-.015, .040, .050), A3([.52, 1, -.12]), A3([.40, .0, 1]), .235, .070, 18, (.80, .62, .54), cup=.42, outer=(0, 0, 0), a=1, nu=9)
    a.ex.blades([a.H(-.005, .055, .060)]*26, [[.45, 1, .05]]*26, .09, .006, (.92, .87, .78), 18, rng, droop=0, jit=.22, mirror=True, lod=False)      # poils clairs dans l'oreille
    queue(a, tail, [.024, .044, .060, .060, .042, .010], rng, 280, .065, .008, tip=5, tipcol=K)
    a.rules += [('belly', W, .9), ('ball', a.H(.125, -.045, 0), .07, W, .95), ('ball', a.H(.03, -.065, .05), .06, W, .95), ('ball', A3([0, .38, .33]), .12, W, .95), ('low', .05, .30, W, .75), ('ball', a.H(.168, -.012, 0), .013, K, .9), ('ball', a.H(.11, .012, .03), .022, (.52, .34, .22), .5)]
    return a

NEW = {'dromedary': dromedary, 'fennec': fennec}
if __name__ == '__main__':
    bake.ALL.update(NEW); L = sys.argv[1:] or list(NEW)
    from multiprocessing import Pool
    with Pool(2) as p: p.map(bake.bake, L)
    bake.write(list(NEW), 'maroc.bin')
