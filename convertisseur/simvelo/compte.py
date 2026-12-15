# Compte BRIKO-RIDE (connexion par code reçu par e-mail) et envoi des packs dans « Mes parcours » de l'appli.
# Même serveur et mêmes adresses que l'appli (serveur/synchro.py et comptes.py) :
#   POST /api/compte/code {email, langue}   POST /api/compte/connexion {email, code} -> {jeton, compte}
#   POST /api/synchro/parcours/<sha256>  (corps = pack, en-tête X-Nom-Fichier)   GET /api/synchro
import hashlib, json, os, time
from urllib.parse import quote
import requests

SERVEUR = os.environ.get('SIMVELO_SERVEUR') or 'https://convertir.briko-bike.com'
UA = 'BRIKO-RIDE-Convertisseur'


class CompteErreur(Exception):
    def __init__(self, msg, status=None):
        super().__init__(msg); self.status = status


def _base(serveur):
    return (serveur or SERVEUR).rstrip('/')


def _json(r):
    try:
        j = r.json()
    except ValueError:
        j = {}
    if not r.ok:
        raise CompteErreur(j.get('erreur') or f'erreur {r.status_code}', r.status_code)
    return j


def demander_code(email, langue='fr', serveur=None):
    r = requests.post(_base(serveur) + '/api/compte/code', data=json.dumps({'email': email, 'langue': langue}),
                      headers={'Content-Type': 'text/plain', 'User-Agent': UA}, timeout=(15, 60))
    return _json(r)


def connexion(email, code, serveur=None):
    r = requests.post(_base(serveur) + '/api/compte/connexion', data=json.dumps({'email': email, 'code': code}),
                      headers={'Content-Type': 'text/plain', 'User-Agent': UA}, timeout=(15, 60))
    j = _json(r)
    if not j.get('jeton'):
        raise CompteErreur('réponse du serveur sans jeton')
    return j['jeton'], j.get('compte') or {}


def etat(jeton, serveur=None):
    r = requests.get(_base(serveur) + '/api/synchro', headers={'Authorization': 'Bearer ' + jeton, 'User-Agent': UA}, timeout=(15, 60))
    return _json(r)


def envoyer_pack(path, nom, jeton, serveur=None, essais=3, log=print):
    """Envoie un pack dans « Mes parcours » du compte. Rend True si c'est fait (ou s'il y était déjà)."""
    data = open(path, 'rb').read()
    h = hashlib.sha256(data).hexdigest()
    hd = {'Authorization': 'Bearer ' + jeton, 'X-Nom-Fichier': quote(nom), 'Content-Type': 'application/octet-stream', 'User-Agent': UA}
    err = None
    for t in range(essais):
        try:
            r = requests.post(_base(serveur) + '/api/synchro/parcours/' + h, data=data, headers=hd,
                              timeout=(15, 60 + len(data) / 1e6 * 15))
            _json(r)
            return True
        except CompteErreur as e:
            if e.status in (401, 403, 507, 413, 400):
                raise
            err = e
        except requests.RequestException as e:
            err = e
        time.sleep(5 * (t + 1))
    if isinstance(err, requests.RequestException):
        raise CompteErreur('serveur BRIKO-RIDE injoignable (connexion Internet ?)')
    raise CompteErreur(f'envoi impossible ({err})')


class Envoyeur:
    """Envoie les packs en tâche de fond, un par un, dès qu'ils sont finis (la conversion continue pendant ce temps)."""

    def __init__(self, jeton, log=print, serveur=None):
        import queue, threading
        self.jeton, self.log, self.serveur = jeton, log, serveur
        self.q = queue.Queue(); self.ok = []; self.echecs = []
        self.t = threading.Thread(target=self._run, daemon=True); self.t.start()

    def ajouter(self, path):
        self.q.put(path)

    def _run(self):
        import os
        while True:
            p = self.q.get()
            if p is None:
                return
            nom = os.path.basename(p)
            try:
                envoyer_pack(p, nom, self.jeton, self.serveur, log=self.log)
                self.ok.append(p)
                self.log(f'Envoyé dans l\'appli (Mes parcours) : {nom}')
            except Exception as e:
                self.echecs.append(p)
                msg = str(e)
                if getattr(e, 'status', None) == 401:
                    msg = 'connexion expirée : reconnectez-vous au compte dans le convertisseur'
                self.log(f'Envoi dans l\'appli impossible pour {nom} : {msg}. Le fichier reste sur ce PC.')

    def finir(self):
        self.q.put(None); self.t.join()
        return self.ok, self.echecs
