"""Vraies façades : le pack garde ses sections à leur place, et une panne des photos n'arrête jamais la conversion."""
import gzip, json, os, struct, sys, tempfile, threading
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from simvelo import facades
from simvelo.builder import Builder, make_pack
from simvelo.net import Net, Cancelled

T = gzip.compress(b'terrain')
for o, f in ((b'ortho!', b'facades'), (None, b'facades'), (b'ortho', None), (None, None)):
    p = make_pack({'name': 'x', 'pts': []}, T, o, 'x', 's', None, f); H = json.loads(p[12:12 + struct.unpack('<I', p[8:12])[0]])
    g = {k: p[v['offset']:v['offset'] + v['length']] for k, v in H['sections'].items()}
    assert g == {k: v for k, v in (('terrain', T), ('ortho', o), ('facades', f)) if v} and all(v['offset'] % 4 == 0 for v in H['sections'].values())


class Panne:
    headers = {}
    def get(self, *a, **k): raise OSError('coupé')


n = Net(tempfile.mkdtemp()); n.session = lambda: Panne()
b = Builder('x', [(43.12, 5.93, 0), (43.121, 5.93, 0)], net=n); ring = [(8, -60), (20, -60), (20, -40), (8, -40)]
b.fine = {(i, j): (np.zeros((51, 51)),) for i in (-1, 0) for j in (-1, 0)}; b.buildings = [(14, -50, 15.0, 1, ring)]
M, S = facades.murs(b.buildings, b.dens, b.sol); assert len(M) >= 1 and len(S) == 4, len(M)
assert b.build_facades() is None and not n.cancel.is_set() and not n.stop.is_set()
ancien = facades.section
def casse(*a): raise ValueError('imprévu')
facades.section = casse; assert b.build_facades() is None and not n.cancel.is_set() and not n.stop.is_set(); facades.section = ancien
n.cancel.set()
try: b.build_facades(); raise SystemExit('annulation ignorée')
except Cancelled: pass

# tronçons d'une conversion précédente : refaits seulement en France et avant la 1.20
import ConvertisseurGPX as C
def deja(v, lat, lon):
    f = os.path.join(tempfile.mkdtemp(), 'x.simvelo'); x = dict(serie=dict(id='s', n=1, total=2), generator='Convertisseur GPX Simulateur vélo ' + v)
    open(f, 'wb').write(make_pack({'name': 'x', 'pts': [[lat, lon, 0], [lat + .1, lon, 0]]}, T, None, 'x', 's', x)); return C.leg_done(f, 's', 1, 2)[0]
assert [deja('1.19.0', 43.1, 5.9), deja('1.20.0', 43.1, 5.9), deja('1.18.0', 33.2, -116.3), deja('1.19.0', 31.6, -8.0)] == [False, True, True, True]
print('façades : tout est bon')
