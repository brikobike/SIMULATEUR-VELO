# Verrou de la conversion (1.16) : le serveur BRIKO-RIDE autorise la conversion (compte administrateur, code testeur
# ou imports) puis signe l'empreinte de chaque tronçon. Le simulateur refuse un nouveau parcours sans cette licence.
# Le parcours lui-même n'est pas envoyé pour être signé (voir serveur/droits.py et serveur/signature.py).
import base64, hashlib, json, os, struct, time
import requests
from .compte import CompteErreur, UA, _base, _json

ENTETE = b'SIMVELO3'


class DroitErreur(CompteErreur):
    """Pas de compte connecté ('compte') ou pas le droit de convertir ('droit')."""
    def __init__(self, msg, quoi):
        super().__init__(msg); self.quoi = quoi


def sans_licence(b):
    """Pack chiffré contenu dans un pack signé (ou le pack tel quel)."""
    if b[:8] == ENTETE:
        return b[76 + struct.unpack('<I', b[72:76])[0]:]
    return b


def _appel(chemin, jeton, corps=None, essais=1, serveur=None):
    hd = {'User-Agent': UA}
    if jeton:
        hd['Authorization'] = 'Bearer ' + jeton
    for t in range(essais):
        try:
            if corps is None:
                r = requests.get(_base(serveur) + chemin, headers=hd, timeout=(15, 60))
            else:
                r = requests.post(_base(serveur) + chemin, data=json.dumps(corps), headers={**hd, 'Content-Type': 'application/json'}, timeout=(15, 60))
            if r.status_code < 500 or t == essais - 1:
                if r.status_code == 401:
                    raise DroitErreur('connexion expirée ou absente : connectez-vous au compte BRIKO-RIDE', 'compte')
                if r.status_code == 402:
                    try: m = r.json().get('erreur')
                    except ValueError: m = None
                    raise DroitErreur(m or 'conversion réservée aux testeurs', 'droit')
                return _json(r)
        except requests.RequestException:
            if t == essais - 1:
                raise CompteErreur('serveur BRIKO-RIDE injoignable (connexion Internet ?)')
        time.sleep(4 * (t + 1))


def droit(jeton, serveur=None):
    """{verrou, droit: admin|testeur|imports|epuise|aucun, restant, expire, …}"""
    return _appel('/api/conversion/droit', jeton, serveur=serveur)


def activer_code(jeton, code, serveur=None):
    return _appel('/api/testeur', jeton, {'code': code}, serveur=serveur)


class Licence:
    """Donnée à convert() : ouvre l'autorisation du parcours puis signe les tronçons."""

    def __init__(self, jeton, log=print, serveur=None):
        self.jeton, self.log, self.serveur, self.id = jeton, log, serveur, None

    def ouvrir(self, cle, nom, km):
        d = droit(self.jeton, self.serveur)
        if not d.get('verrou') and not self.jeton:
            return                     # verrou éteint et pas de compte : conversion libre, sans licence
        if not self.jeton:
            raise DroitErreur('connectez-vous au compte BRIKO-RIDE pour convertir', 'compte')
        try:
            r = _appel('/api/conversion/ouvrir', self.jeton, {'cle': cle, 'nom': nom, 'km': round(km, 2)}, essais=3, serveur=self.serveur)
        except CompteErreur:
            if d.get('verrou'):
                raise
            return
        self.id = r['autorisation']
        if r.get('deja'):
            self.log('Parcours déjà autorisé sur votre compte : aucun import décompté.')
        elif r.get('droit') != 'admin':
            self.log(f'{r.get("imports")} import(s) décompté(s) pour ce parcours de {km:.0f} km.')

    def signer(self, pack, n, km):
        """Rend le pack précédé de sa licence (ou tel quel si la conversion est libre)."""
        pack = sans_licence(pack)
        if not self.id:
            return pack
        r = _appel('/api/conversion/signer', self.jeton,
                   {'autorisation': self.id, 'n': n, 'h': hashlib.sha256(pack).hexdigest(), 'km': round(km, 2)}, essais=5, serveur=self.serveur)
        return base64.b64decode(r['licence']) + pack
