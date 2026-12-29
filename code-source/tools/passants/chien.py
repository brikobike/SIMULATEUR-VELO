"""Chien des passants (gabarit labrador) : même méthode que les animaux. python3 tools/passants/chien.py -> src/assets/chien.bin"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))+'/../animaux')
import numpy as np, bake
from especes import Animal, front, hind, Blob, A3
def dog():
    body = [(-.36, .50, .38, .045), (-.32, .545, .33, .085), (-.22, .565, .325, .105), (-.08, .56, .29, .112), (.07, .565, .245, .122), (.18, .58, .245, .118), (.26, .57, .29, .098), (.315, .52, .35, .06)]
    neck = [(.17, .575, .30, .34, .095), (.27, .66, .35, .47, .075), (.335, .74, .41, .60, .066)]; P, ang = (.36, .70), .30
    head = [(-.055, .035, -.05, .050), (.0, .055, -.062, .068), (.05, .052, -.066, .064), (.085, .025, -.06, .046), (.13, .014, -.052, .036), (.175, .012, -.046, .031), (.20, .006, -.036, .024)]
    fl = front(.20, .072, .46, .31, .17, .055, .0155); hl = hind(-.27, .072, .47, .34, .155, .05, .0155, back=.05, mus=.95)
    tail = [(-.35, .50), (-.41, .535), (-.48, .575), (-.54, .63)]
    blobs = [Blob([.078, .43, .19], [.036, .10, .07], 6, .05, rot=.25, name='sh'), Blob([.072, .44, -.24], [.040, .10, .085], 12, .05, name='ha')]
    a = Animal('dog', body, neck, P, ang, head, fl, hl, tail, blobs, kb=.05, kn=.06, kh=.025, kl=.035, hoof='', hoofcol=(.16, .13, .11), tris=(1500, 420))
    a.ex.__init__()   # pas de sabots : pattes rondes
    for L, b in ((fl, 8), (hl, 14)): z, y, rz, rx, x = L['st'][-1]; a.parts.append(Blob([x, .024, z+.022], [.027, .025, .042], b, .02, name='fl' if b == 8 else 'hl'))
    a.bodyI.parts = a.parts
    a.eye(.075, .024, .040, .0095)
    a.ex.ball(a.H(.203, .002), [.016, .012, .012], (.025, .02, .02), 3, 8, a.ang, mirror=False)
    a.ex.ear(a.H(-.005, .042, .052), A3([.55, -1, .12]), A3([-1, -.35, -.5]), .105, .036, 18, (.55, .42, .36), cup=.25, droop=.1)
    a.ex.tube([a.H(.10, -.052, .030), a.H(.15, -.048, .022), a.H(.198, -.036, .0)], [.0025, .0025, .002], (.05, .035, .03), 3, 5, 3)
    a.ex.tube([[0, y, z] for z, y in tail], [.024, .022, .017, .006], (0, 0, 0), 4, 7, 3, a=1, mirror=False)
    # collier rouge
    C = A3([0, .612, .336]); u = A3([0, .92, -.39]); P2 = [C+A3([np.cos(g)*.077, 0, 0])+u*np.sin(g)*.104 for g in np.linspace(0, 2*np.pi, 13)]
    a.ex.tube(P2, [.009]*13, (.50, .05, .04), 1, 5, 2, mirror=False)
    a.rules += [('belly', (.80, .72, .60), .18), ('low', .02, .10, (.25, .19, .14), .25)]
    return a
if __name__ == '__main__':
    bake.ALL['dog'] = dog; bake.bake('dog'); bake.write(['dog'], 'chien.bin')
