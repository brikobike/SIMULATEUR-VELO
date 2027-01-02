# Essai sans Internet de la voie rapide (1.20) : carreaux de l'IGN, secours par l'ancienne voie, téléchargements en parallèle.
import io, os, sys, tempfile, threading, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
import requests
from PIL import Image
from simvelo import net as N, sources as S
from simvelo.builder import Builder
from simvelo.net import Cancelled, Injoignable, Net

BLL = (44.0, 5.0, 44.00434, 5.006)      # environ 480 m x 480 m
appels, mode = [], {'wmts': 200, 'trou': False, 'lent': 0.0}


class Rep:
    def __init__(self, code, contenu=b'', ct='image/jpeg'):
        self.status_code, self.content, self.reason, self.headers, self.text = code, contenu, 'essai', {'content-type': ct}, ''


def jpg(c, n=256):
    b = io.BytesIO(); Image.new('RGB', (n, n), c).save(b, 'JPEG', quality=95); return b.getvalue()


def serveur(self, method, url, timeout, params=None, **k):
    """Faux IGN : carreaux gris 100, image à la demande gris 200 ; relief 500 m par carreaux, 700 m à la demande."""
    appels.append(url); fin = time.time() + mode['lent']
    while time.time() < fin:
        self.check(); time.sleep(0.02)
    if '/wmts' in url:
        if mode['wmts'] != 200: return Rep(mode['wmts'])
        if mode['trou'] and int(url.split('TILECOL=')[1].split('&')[0]) % 2: return Rep(404)
        return Rep(200, np.full(256 * 256, 500, '<f4').tobytes() if 'ELEVATION' in url else jpg((100,) * 3))
    if '/wms-r' in url:
        w, h = int(params['WIDTH']), int(params['HEIGHT'])
        return Rep(200, np.full(w * h, 700, '<f4').tobytes() if 'ELEVATION' in params['LAYERS'] else jpg((200,) * 3, w))
    raise requests.ConnectionError('pas de réseau')


vrai = Net._demande
Net._demande = serveur
ign = next(p for p in S.photo_sources() if p.key == 'ign')
neuf = lambda: Net(cache_dir=tempfile.mkdtemp(), log=lambda *a: None)
TRACE = [(44.0 + i * 0.0002, 5.0, 0) for i in range(60)]

# 1. interpolation cubique : exacte sur un dégradé
M = np.add.outer(np.arange(32.) * 2, np.arange(32.) * 3)[..., None].astype(np.float32)
U, V = np.meshgrid(np.arange(4, 20, 1.0), np.arange(5, 25, 1.0))
assert np.allclose(S.cubique(M, U + 1 / 3, V + .5)[..., 0], np.round(3 * (U + 1 / 3) + 2 * (V + .5)), atol=1)
print('interpolation : bonne')

# 2. carreaux d'abord ; en panne, l'ancienne voie prend le relais sans attendre la fin de la panne
n = neuf(); a, ok = ign.fetch(n, BLL, 480, 480, 1.0)
assert abs(a.mean() - 100) < 2 and ok.all() and not any('wms-r' in u for u in appels)
b = Builder('x', TRACE, net=neuf()); assert abs(b.elevation(BLL, 48, 48, 0).mean() - 500) < .01
mode['wmts'] = 502; Net.OUTAGE_FAILS = 1
n = neuf(); t = time.time(); a, ok = ign.fetch(n, BLL, 480, 480, 1.0)
assert abs(a.mean() - 200) < 2 and time.time() - t < 3, time.time() - t
b = Builder('x', TRACE, net=n); assert abs(b.elevation(BLL, 48, 48, 0).mean() - 700) < .01
mode['wmts'] = 200; Net.OUTAGE_FAILS = 10
print('carreaux en panne : ancienne voie utilisée')

# 3. dalle à moitié hors couverture : image à la demande ; relief : pas de mélange avec « pas de donnée »
mode['trou'] = True; n = neuf()
a, ok = ign.fetch(n, BLL, 480, 480, 1.0); assert abs(a.mean() - 200) < 2
r = S.ign_relief(n, (44.0, 5.0, 44.1, 5.14), 400, 400); assert np.isnan(r).any() and np.allclose(r[~np.isnan(r)], 500)
mode['trou'] = False
M = np.full((9, 9), 100, np.float32); M[:, :3] = -99999; M[4, 3] = 57; M[5, 3] = -950; M[6, 3] = 97; M[4, 6] = 40
P = S.bord_propre(M); assert P[4, 3] == P[5, 3] == 100 and P[6, 3] == 97 and P[4, 6] == 40 and (P[:, :3] < -1000).all()
print('bord de la couverture : bon')

# 4. le même carreau demandé par 8 fils n'est téléchargé qu'une fois
n = neuf(); appels.clear(); mode['lent'] = 0.3; rs = []
fils = [threading.Thread(target=lambda: rs.append(n.get(N.WMTS + '?x=1'))) for _ in range(8)]
[f.start() for f in fils]; [f.join() for f in fils]
assert len(appels) == 1 and len(rs) == 8 and len(set(rs)) == 1 and not n.encours
print('carreau commun : un seul téléchargement')

# 5. « Annuler » pendant la fabrication : tout s'arrête vite, sans fil oublié
n = neuf(); avant = threading.active_count(); mode['lent'] = 30
threading.Timer(1, n.cancel.set).start(); t = time.time()
try:
    Builder('x', TRACE, net=n, log=lambda *a: None).build(); raise SystemExit('pas annulée')
except Cancelled:
    pass
assert time.time() - t < 4 and threading.active_count() <= avant + 1, (time.time() - t, threading.active_count(), avant)
print(f'annulée en {time.time() - t - 1:.1f} s')
