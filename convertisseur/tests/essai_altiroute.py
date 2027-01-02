# Essai sans Internet de l'altitude de la route (simvelo/altiroute.py), sur une montée à 7 % inventée.
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from simvelo.altiroute import corriger

FT, FS, FN = 1000, 20, 51
x = np.arange(0, 3001, 12.0); vraie = 500 + 0.07 * x
bosse = lambda x: 12 * np.exp(-((x - 1500) / 60) ** 2)                                        # fausse bosse du relief
alt = vraie + bosse(x) - 15 * ((x > 2300) & (x < 2360))                                      # et un ravin, passé sur un pont
P = np.c_[x, 3 * np.sin(x / 40)]                                                             # GPS à 3 m près
L = lambda a, b, pos=0, dz=0: ([(u, 0.0, 500 + 0.07 * u + dz) for u in np.linspace(a, b, 9)], pos)
R = [L(0, 1480), L(1480, 2300), L(2300, 2360, 1), L(2360, 2700), L(2700, 3000, -1, -100),       # le dernier est un tunnel
     ([(800.0, -300.0, 700.0), (800.0, 300.0, 700.0)], 1)]                                     # une route passe au-dessus


def grille(): return {(i, j): np.array([[500 + 0.07 * (i * FT + u * FS) + bosse(i * FT + u * FS) for u in range(FN)] for _ in range(FN)]) for i in range(-1, 4) for j in (-1, 0)}


T = grille(); avant = grille()
def sol(x, z, T=avant):
    t = (int(x // FT), int(z // FT)); return float(T[t][int(round((z - t[1] * FT) / FS)), int(round((x - t[0] * FT) / FS))])


e, part, maxi, _ = corriger(P, alt, R, sol, T, FT, FS, FN)
ici = x < 2690
assert np.abs(e - vraie)[ici].max() < 0.6, np.abs(e - vraie)[ici].max()
print(f'bosse, pont et route du dessus : écart avec la vraie route {np.abs(e - vraie)[ici].max():.2f} m')
assert np.abs(e - alt)[x > 2900].max() < 0.5; print('tunnel : altitude du terrain gardée')
assert abs(sol(1500, 0, T) - (500 + 0.07 * 1500)) < 1.5 and T[(1, 0)][30, 25] == avant[(1, 0)][30, 25]; print('le terrain suit la route, et ne bouge plus à 600 m')
assert np.allclose(T[(1, 0)][:, 0], T[(0, 0)][:, 50]) and np.allclose(T[(1, 0)][0], T[(1, -1)][50]); print('pas de marche entre deux dalles')
e, part, _, _ = corriger(P, alt, [], sol, T, FT, FS, FN); assert part == 0 and (e == alt).all(); print('sans route connue : rien ne change')
