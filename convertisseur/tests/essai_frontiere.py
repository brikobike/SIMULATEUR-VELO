# Essai sans Internet : relief de l'IGN ignoré à l'étranger, altitude du GPX comme guide (Navarre, col de Belate, 2027-01-02).
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from simvelo import frontiere as F, altiroute as A

LIEUX = [('Saint-Jean-de-Luz', 43.386, -1.66, 1), ('Dantxarinea', 43.29, -1.55, 0), ('col de Belate', 43.046, -1.62, 0), ('Llivia', 42.464, 1.98, 0),
         ('Cerbère', 42.44, 3.165, 1), ('Menton', 43.776, 7.50, 1), ('Vintimille', 43.79, 7.6, 0), ('Chamonix', 45.92, 6.87, 1), ('Courmayeur', 45.79, 6.97, 0),
         ('Genève', 46.2, 6.14, 0), ('Strasbourg', 48.58, 7.75, 1), ('Kehl', 48.57, 7.84, 0), ('Mons', 50.45, 3.95, 0), ('Calais', 50.95, 1.85, 1),
         ('Ouessant', 48.45, -5.09, 1), ('Bonifacio', 41.37, 9.2, 1), ('Bastia', 42.7, 9.45, 1), ('La Réunion', -21.0, 55.5, 1)]
for n, la, lo, v in LIEUX: assert round(float(F.poids([la], [lo])[0])) == v, n
print('dedans / dehors : bon pour', len(LIEUX), 'lieux')
g = F.poids_grille((43.27, -1.60, 43.33, -1.53), 400, 400); assert g.min() == 0 and g.max() == 1 and np.abs(np.diff(g, axis=1)).max() < 0.1; print('passage progressif à la frontière')
assert F.relief_faux([43.046] * 5, [-1.62] * 5) and not F.relief_faux([45.1] * 5, [6.0] * 5) and not F.relief_faux([40.4] * 5, [-3.7] * 5); print('anciens tronçons à refaire : seulement près de la frontière')

s = np.arange(0, 12000, 10.0); vraie = 200 + 0.06 * s; r = np.random.default_rng(1)
bosses = vraie + 7 * np.sin(s / 55) + 5 * np.sin(s / 31); loin = np.ones(len(s), bool)
pente = lambda Z: (Z[8:] - Z[:-8]) / 80 * 100
Z = A.guider(s, bosses, s, vraie + 12, loin); assert np.isfinite(Z).all() and np.abs(pente(Z) - 6).max() < 1.5 and abs(np.mean(Z - bosses)) < 1; print('pente du GPX reprise, niveau du relief gardé')
assert np.isnan(A.guider(s, bosses, s, vraie * 0, loin)).all() and np.isnan(A.guider(s, bosses, s, vraie * np.nan, loin)).all(); print('GPX sans altitude ou à zéro : ignoré')
assert np.isnan(A.guider(s, bosses, s, vraie + 25 * np.sin(s / 40), loin)).all(); print('GPX plus bosselé que le relief : ignoré')
assert np.isnan(A.guider(s, bosses, s, vraie, ~loin)).all(); print('en France : jamais utilisé')
