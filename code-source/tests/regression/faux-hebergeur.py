# Le vrai serveur (serveur/), derrière une imitation de la protection d'o2switch : tout POST d'un navigateur reçoit un 307 sans CORS.
#   python3 faux-hebergeur.py <port> <dossier de données> [ancien]     ancien : serveur d'avant la 1.13.6, sans protection
import os, sys, json
port, dossier, ancien = int(sys.argv[1]), sys.argv[2], 'ancien' in sys.argv
os.environ.update(SIMVELO_DONNEES=dossier, SIMVELO_ORIGINES='http://localhost:8765')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../serveur'))
os.makedirs(dossier, exist_ok=True)
import courriel, passenger_wsgi as W
from wsgiref.simple_server import make_server, WSGIServer, WSGIRequestHandler
from socketserver import ThreadingMixIn
def envoyer(email, sujet, texte):       # aucun e-mail ne part : gardé dans un fichier
    open(os.path.join(dossier, 'mails.jsonl'), 'a').write(json.dumps([email, sujet]) + '\n')
courriel.envoyer = envoyer
def appli(env, start):
    m = env['REQUEST_METHOD']
    open(os.path.join(dossier, 'requetes.txt'), 'a').write(f"{m} {env['PATH_INFO']}\n")
    if not ancien and m == 'POST' and 'Mozilla' in env.get('HTTP_USER_AGENT', '') and 'o2s-chl' not in env.get('HTTP_COOKIE', ''):
        start('307 Temporary Redirect', [('Location', f"http://localhost:{port}{env['PATH_INFO']}"), ('Set-Cookie', 'o2s-chl=x; SameSite=Lax; HttpOnly')]); return [b'']
    if ancien and m == 'PUT':
        start('404 Not Found', []); return [b'']
    corps = W.application(env, start)
    if ancien and env['PATH_INFO'] == '/api/sante':
        d = json.loads(b''.join(corps)); d.pop('put'); b = json.dumps(d).encode(); return [b + b' ' * (len(b''.join(corps)) - len(b))]
    return corps
class S(ThreadingMixIn, WSGIServer): daemon_threads = True
class H(WSGIRequestHandler):
    def log_message(self, *a): pass
make_server('127.0.0.1', port, appli, S, H).serve_forever()
