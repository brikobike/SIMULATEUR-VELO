# Essai sans Internet : panne d'un serveur pendant un long parcours, tronçons incomplets refaits, arrêt et reprise.
import http.server, json, os, sys, tempfile, threading, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
os.environ['NO_PROXY'] = os.environ['no_proxy'] = '127.0.0.1'
import ConvertisseurGPX as C
from simvelo.builder import make_pack
from simvelo.net import Cancelled, Injoignable, Net

# 1. un serveur en panne : erreur claire après OUTAGE_ESSAIS essais, puis il est réutilisé quand il revient
marche = [False]


class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200 if marche[0] else 502); self.send_header('Content-Length', '2'); self.end_headers(); self.wfile.write(b'ok')

    def log_message(self, *a):
        pass


sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); sv.daemon_threads = True
threading.Thread(target=sv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{sv.server_port}/'
Net.OUTAGE_FAILS, Net.OUTAGE_PROBE, Net.OUTAGE_ESSAIS = 1, 0.3, 4
n = Net(cache_dir=tempfile.mkdtemp(), log=lambda *a: None)
for k in range(2):
    try:
        n.get(url + str(k)); raise SystemExit('réponse inattendue')
    except Injoignable as e:
        assert 'ne répond plus' in str(e), e
marche[0] = True; time.sleep(0.4)
assert n.get(url + 'a') == b'ok' and n.get(url + 'b') == b'ok', 'serveur revenu mais abandonné'
print('panne : signalée, puis serveur réutilisé dès son retour')

# 2. parcours de 4 tronçons avec un faux fabricant
d = tempfile.mkdtemp(); gpx = os.path.join(d, 'x.gpx'); out = os.path.join(d, 'x.simvelo')
open(gpx, 'w').write('<gpx><trk><trkseg>' + ''.join(f'<trkpt lat="{37 + i * 0.01:.4f}" lon="-98"/>' for i in range(181)) + '</trkseg></trk></gpx>')
faits, envoyes, journal = [], [], []
C.REPRISE_PAUSE = 0.05
C.encrypt_pack = lambda b: b
scenario = {}


class Faux:
    def __init__(self, nom, pts, net=None, **k):
        self.pts, self.net, self.km, self.dplus, self.ortho_warn, self.manque = pts, net, 50, 0, False, set()

    def ortho_tiles(self):
        return range(100)

    def build(self):
        k = self.extra_header['serie']['n']; faits.append(k)
        quoi = scenario.get(k, []).pop(0) if scenario.get(k) else None
        assert not self.net.stop.is_set() and not self.net.cancel.is_set()
        if quoi == 'panne':
            self.net.stop.set(); raise Injoignable('serveur en panne')
        if quoi == 'fatal':
            raise RuntimeError('404')
        if quoi == 'manque':
            self.manque.add('photo')
        h = dict(self.extra_header, km=50, dplus=0, generator='x ' + scenario.get('v', C.VERSION))
        if self.manque: h['incomplet'] = sorted(self.manque)
        return make_pack({'name': 'x', 'pts': []}, b'\x1f\x8b00', None, 'x', '', h)


C.Builder = Faux


def lancer(**s):
    faits.clear(); envoyes.clear(); scenario.clear(); scenario.update({(int(k[1:]) if k != 'v' else k): v for k, v in s.items()})
    return C.convert(gpx, out, lambda *a: None, journal.append, threading.Event(), on_file=lambda o: envoyes.append(int(o.split('troncon ')[1][:2])))


r = lancer(t2=['panne', 'panne'], t3=['manque'])
assert faits == [1, 2, 2, 2, 3, 4, 3] and envoyes == [1, 2, 4, 3] and len(r['files']) == 4 and not r['warn'], (faits, envoyes, r)
r = lancer(); assert faits == [] and envoyes == [1, 2, 3, 4], (faits, envoyes)
os.remove(C.stage_out(out, 2, 4))
r = lancer(t2=['manque', 'manque']); assert faits == [2, 2] and r['warn']
r = lancer(); assert faits == [2] and not r['warn'], faits           # relancer complète ce qui manquait encore
os.remove(C.stage_out(out, 3, 4))
try:
    lancer(t3=['fatal']); raise SystemExit('erreur avalée')
except RuntimeError as e:
    assert 'reprendra au tronçon 3' in str(e), e
lancer(v='1.18.0'); assert faits == [3]
r = lancer(); assert faits == [3], faits                              # fait par la 1.18 sans aucune photo : refait une fois
r = lancer(); assert faits == []
print('tronçons : nouvel essai tout seul, incomplets refaits, reprise au bon endroit')
