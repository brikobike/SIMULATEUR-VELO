# Parcours partagés (serveur 1.6.0) : de quoi rouler ensemble sur la même carte.
#
# 1. Prêt d'un parcours à un groupe (« invitation »)
#   POST /api/pret?nom=…&km=…              (compte) corps = pack .simvelo brut, ou rien avec ?corse=1 (parcours intégré)
#                                          -> {code, expire}   code de 8 caractères à donner aux copains
#   GET  /api/pret/<code>                  -> {code, nom, km, corse, octets, expire, cree_par}
#   GET  /api/pret/<code>/pack             -> le pack (seulement tant que l'invitation n'a pas expiré)
#   POST /api/pret/<code>/retirer          (le compte qui l'a créé)
#   Le pack reste chiffré et n'est gardé que 24 h ; l'appli ne le range pas dans « Mes parcours ».
#
# 2. Parcours officiels (publiés par l'organisateur, gratuits pour tous : lieux de rendez-vous)
#   GET  /api/officiels                    -> {officiels: [{id, nom, texte, km, dplus, octets, ajoute}]}
#   GET  /api/officiels/<id>/pack
#   POST /api/officiels?nom=…&texte=…&km=…&dplus=…   (organisateur) corps = pack brut
#   POST /api/officiels/<id>/retirer       (organisateur)
import fcntl, hashlib, json, os, re, secrets, time
import commun as C

PRETS = os.path.join(C.DONNEES, 'prets')
OFFICIELS = os.path.join(C.DONNEES, 'officiels')
PACK_MAXI = 120 * 1024 * 1024
PRET_HEURES = float(os.environ.get('SIMVELO_PRET_HEURES', 24))
PRETS_PAR_COMPTE = 3
PRETS_OCTETS_MAX = int(os.environ.get('SIMVELO_PRETS_MO', 3000)) * 1024 * 1024   # place totale des prêts
ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
CODE_RE = re.compile(r'^[A-HJ-NP-Z2-9]{8}$')
OFF_RE = re.compile(r'^[0-9a-f]{10}$')


def _nombre(x, mini, maxi, defaut=0):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return defaut
    return v if mini <= v <= maxi else defaut


def _texte(x, n):
    return ' '.join(str(x or '').split())[:n]


def _recevoir(environ, dest):
    """Copie le corps de la requête (un pack) dans dest. Renvoie (sha256, octets) ou un message d'erreur."""
    try:
        n = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        n = 0
    if n <= 8 or n > PACK_MAXI:
        return 'fichier vide ou trop gros'
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + '.part'
    sha, entree, reste, debut = hashlib.sha256(), environ['wsgi.input'], n, b''
    with open(tmp, 'wb') as f:
        while reste > 0:
            bloc = entree.read(min(reste, 1 << 20))
            if not bloc:
                break
            if len(debut) < 8:
                debut += bloc[:8]
            sha.update(bloc); f.write(bloc); reste -= len(bloc)
    if reste or not debut.startswith(b'SIMVELO'):
        os.remove(tmp)
        return 'fichier incomplet ou qui n\'est pas un parcours'
    os.replace(tmp, dest)
    return sha.hexdigest(), n


class _Index:
    """Petit fichier JSON verrouillé (plusieurs processus Passenger peuvent répondre en même temps).
    1.19.1 : écrit à côté puis échangé d'un coup. Avant, le fichier était vidé puis réécrit : disque plein ou arrêt au mauvais moment = tout perdu."""
    def __init__(self, dossier):
        os.makedirs(dossier, exist_ok=True)
        self.p = os.path.join(dossier, 'index.json')

    def __enter__(self):
        self.f = open(self.p + '.verrou', 'a')
        fcntl.flock(self.f, fcntl.LOCK_EX)
        try:
            with open(self.p, encoding='utf-8') as f:
                self.d = json.loads(f.read() or '{}')
        except FileNotFoundError:
            self.d = {}
        except ValueError:          # abîmé : gardé de côté au lieu d'être écrasé
            os.replace(self.p, self.p + '.abime')
            self.d = {}
        except BaseException:
            self.f.close()
            raise
        return self.d

    def __exit__(self, *a):
        try:
            with open(self.p + '.tmp', 'w', encoding='utf-8') as f:
                f.write(json.dumps(self.d, ensure_ascii=False, separators=(',', ':')))
                f.flush(); os.fsync(f.fileno())
            os.replace(self.p + '.tmp', self.p)
        finally:
            self.f.close()


def _lire(dossier):
    try:
        with open(os.path.join(dossier, 'index.json'), encoding='utf-8') as f:
            return json.loads(f.read() or '{}')
    except (OSError, ValueError):
        return {}


# ---------------------------------------------------------------- prêts (invitations de groupe)
def _purger_prets(d, maintenant):
    for code in [k for k, v in d.items() if v.get('expire', 0) < maintenant]:
        try:
            os.remove(os.path.join(PRETS, code + '.simvelo'))
        except OSError:
            pass
        d.pop(code, None)


def creer_pret(compte, environ, q):
    maintenant = time.time()
    corse = q.get('corse') == '1'
    nom = _texte(q.get('nom'), 80) or ('Cap Corse' if corse else 'Parcours')
    km = round(_nombre(q.get('km'), 0, 5000), 2)
    tmp_code = ''.join(secrets.choice(ALPHA) for _ in range(8))
    sha, n = None, 0
    if not corse:
        r = _recevoir(environ, os.path.join(PRETS, tmp_code + '.simvelo'))
        if isinstance(r, str):
            return '400 Bad Request', {'erreur': r}
        sha, n = r
    with _Index(PRETS) as d:
        _purger_prets(d, maintenant)
        mien = [k for k, v in d.items() if v['compte'] == compte['id']]
        # même parcours déjà prêté par ce compte : on garde le même code et on prolonge
        for k in mien:
            v = d[k]
            if (corse and v.get('corse')) or (sha and v.get('sha') == sha):
                if not corse:
                    os.remove(os.path.join(PRETS, tmp_code + '.simvelo'))
                v['expire'] = maintenant + PRET_HEURES * 3600
                return '200 OK', {'code': k, 'expire': v['expire']}
        if len(mien) >= PRETS_PAR_COMPTE:
            plus_vieux = min(mien, key=lambda k: d[k]['cree'])
            d[plus_vieux]['expire'] = 0
            _purger_prets(d, maintenant)
        if sum(v.get('octets', 0) for v in d.values()) + n > PRETS_OCTETS_MAX:
            if not corse:
                os.remove(os.path.join(PRETS, tmp_code + '.simvelo'))
            return '503 Service Unavailable', {'erreur': 'serveur plein, réessayez plus tard'}
        d[tmp_code] = {'compte': compte['id'], 'pseudo': _texte(q.get('pseudo'), 20), 'nom': nom, 'km': km, 'corse': corse,
                       'sha': sha, 'octets': n, 'cree': maintenant, 'expire': maintenant + PRET_HEURES * 3600}
    return '200 OK', {'code': tmp_code, 'expire': maintenant + PRET_HEURES * 3600}


def _pret(code):
    code = (code or '').upper()
    if not CODE_RE.match(code):
        return None, code
    v = _lire(PRETS).get(code)
    if not v or v.get('expire', 0) < time.time():
        return None, code
    return v, code


def info_pret(code):
    v, code = _pret(code)
    if not v:
        return '404 Not Found', {'erreur': 'invitation inconnue ou expirée'}
    return '200 OK', {'code': code, 'nom': v['nom'], 'km': v['km'], 'corse': bool(v.get('corse')), 'octets': v.get('octets', 0),
                      'expire': v['expire'], 'cree_par': v.get('pseudo') or ''}


def chemin_pret(code):
    v, code = _pret(code)
    if not v or v.get('corse'):
        return None
    p = os.path.join(PRETS, code + '.simvelo')
    return p if os.path.exists(p) else None


def retirer_pret(compte, code):
    code = (code or '').upper()
    with _Index(PRETS) as d:
        v = d.get(code)
        if not v or v['compte'] != compte['id']:
            return '404 Not Found', {'erreur': 'invitation inconnue'}
        v['expire'] = 0
        _purger_prets(d, time.time())
    return '200 OK', {'ok': True}


# ---------------------------------------------------------------- parcours officiels
def liste_officiels():
    d = _lire(OFFICIELS)
    L = sorted(({'id': k, **{x: v.get(x) for x in ('nom', 'texte', 'km', 'dplus', 'octets', 'ajoute')}} for k, v in d.items()),
               key=lambda e: e['nom'].lower())
    return '200 OK', {'officiels': L}


def ajouter_officiel(environ, q):
    oid = secrets.token_hex(5)
    r = _recevoir(environ, os.path.join(OFFICIELS, oid + '.simvelo'))
    if isinstance(r, str):
        return '400 Bad Request', {'erreur': r}
    sha, n = r
    nom = _texte(q.get('nom'), 80) or 'Parcours'
    with _Index(OFFICIELS) as d:
        for k, v in list(d.items()):          # même nom : la nouvelle version remplace l'ancienne
            if v['nom'].lower() == nom.lower() or v.get('sha') == sha:
                try:
                    os.remove(os.path.join(OFFICIELS, k + '.simvelo'))
                except OSError:
                    pass
                d.pop(k)
        d[oid] = {'nom': nom, 'texte': _texte(q.get('texte'), 300), 'km': round(_nombre(q.get('km'), 0, 5000), 2),
                  'dplus': int(_nombre(q.get('dplus'), 0, 100000)), 'octets': n, 'sha': sha, 'ajoute': time.time()}
    return '200 OK', {'id': oid}


def chemin_officiel(oid):
    if not OFF_RE.match(oid or '') or oid not in _lire(OFFICIELS):
        return None
    p = os.path.join(OFFICIELS, oid + '.simvelo')
    return p if os.path.exists(p) else None


def retirer_officiel(oid):
    with _Index(OFFICIELS) as d:
        if oid not in d:
            return '404 Not Found', {'erreur': 'parcours inconnu'}
        d.pop(oid)
    try:
        os.remove(os.path.join(OFFICIELS, oid + '.simvelo'))
    except OSError:
        pass
    return '200 OK', {'ok': True}


def entretien():
    """Appelé par le travailleur (cron) : efface les invitations expirées."""
    if not os.path.exists(os.path.join(PRETS, 'index.json')):
        return
    with _Index(PRETS) as d:
        _purger_prets(d, time.time())
    # fichiers orphelins (envoi coupé)
    try:
        for f in os.listdir(PRETS):
            p = os.path.join(PRETS, f)
            if f.endswith(('.part', '.simvelo')) and f.split('.')[0] not in d and time.time() - os.path.getmtime(p) > 3600:
                os.remove(p)
    except OSError:
        pass


def effacer_compte(compte_id):
    with _Index(PRETS) as d:
        for v in d.values():
            if v['compte'] == compte_id:
                v['expire'] = 0
        _purger_prets(d, time.time())
