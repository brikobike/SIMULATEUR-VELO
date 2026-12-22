# Faux serveur BRIKO-RIDE pour les essais automatiques : verrou allumé, le jeton « essai » a le droit de convertir.
# Les licences rendues ne sont pas de vraies signatures : le simulateur refuse ces parcours.
import base64, json, struct
from http.server import BaseHTTPRequestHandler, HTTPServer


class H(BaseHTTPRequestHandler):
    def rep(self, code, o):
        b = json.dumps(o).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

    def ok(self):
        return self.headers.get('Authorization') == 'Bearer essai'

    def do_GET(self):
        self.rep(200, {'verrou': True, 'droit': 'admin' if self.ok() else 'aucun', 'restant': None})

    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        if not self.ok():
            return self.rep(401, {'erreur': 'connectez-vous'})
        if self.path.endswith('/ouvrir'):
            return self.rep(200, {'autorisation': 'a', 'droit': 'admin', 'imports': 1})
        lic = json.dumps({'v': 1, 'h': b.get('h'), 'km': b.get('km')}).encode()
        self.rep(200, {'licence': base64.b64encode(b'SIMVELO3' + bytes(64) + struct.pack('<I', len(lic)) + lic).decode()})

    def log_message(self, *a):
        pass


HTTPServer(('127.0.0.1', 8799), H).serve_forever()
