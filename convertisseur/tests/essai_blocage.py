# Essai sans Internet : une demande sans fin est abandonnée puis réessayée, et « Annuler » agit tout de suite.
import http.server, os, sys, tempfile, threading, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
os.environ['NO_PROXY'] = os.environ['no_proxy'] = '127.0.0.1'
from simvelo.net import Cancelled, Net

vus = []


class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers.get('Content-Length') or 0))
        vus.append(self.path); bloque = self.path == '/toujours' or len(vus) == 1
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers()
        try:
            while bloque:
                self.wfile.write(b' '); self.wfile.flush(); time.sleep(0.5)      # réponse au compte-gouttes, sans fin
            self.wfile.write(b'{"ok": 1}')
        except OSError:
            pass

    def log_message(self, *a):
        pass


sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); sv.daemon_threads = True
threading.Thread(target=sv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{sv.server_port}'
Net.DUREE_MAX = 3
n = Net(cache_dir=tempfile.mkdtemp())
t = time.time()
assert n.get(url + '/une-fois', method='POST', data={'a': 1}, binary=False, timeout=1) == b'{"ok": 1}' and len(vus) == 2
print(f'demande sans fin abandonnée puis réussie au 2e essai, en {time.time() - t:.1f} s')
assert time.time() - t < 12
Net.DUREE_MAX = 300
threading.Timer(1, n.cancel.set).start(); t = time.time()
try:
    n.get(url + '/toujours', method='POST', data={'a': 1}, binary=False); raise SystemExit('pas annulée')
except Cancelled:
    print(f'annulée {time.time() - t - 1:.1f} s après le clic')
assert time.time() - t < 2.5
