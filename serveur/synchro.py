# Retrouver ses données sur tous ses appareils (PC, Android, iPhone) avec son compte (connexion par code e-mail).
# Toutes les adresses demandent « Authorization: Bearer <jeton> » (voir comptes.py).
#   GET  /api/synchro                         -> {"parcours": [{h, nom, octets, ajoute}], "donnees": {...}, "place": {utilise, maxi}}
#   POST /api/synchro/donnees     {"donnees": {cle: {"v": valeur, "t": horodatage}}}
#                                 -> fusion clé par clé (la valeur la plus récente gagne), rend le tout
#   POST /api/synchro/parcours/<h>            corps = pack .simvelo (h = SHA-256 du fichier), en-tête X-Nom-Fichier
#   GET  /api/synchro/parcours/<h>            télécharge le pack
#   POST /api/synchro/parcours/<h>/supprimer
# Les parcours convertis par le serveur pour un compte connecté y sont ajoutés tout seuls (travailleur.py).
import hashlib, json, os, re, shutil, time
import commun as C

DOSSIER = os.path.join(C.DONNEES, 'synchro')
H_RE = re.compile(r'^[0-9a-f]{64}$')
MAXI_OCTETS_DEFAUT = 5_000_000_000   # place par compte (un parcours de 2600 km ≈ 330 Mo)


def _maxi():
    """Place par compte : réglage « synchro_place_mo » de reglages.json (en Mo), sinon variable
    SIMVELO_SYNCHRO_MAXI (octets), sinon 5 Go. Lu à chaque appel : pas besoin de redémarrer."""
    try:
        mo = C.reglages().get('synchro_place_mo')
        if mo:
            return int(float(mo) * 1_000_000)
    except (TypeError, ValueError):
        pass
    try:
        return int(os.environ.get('SIMVELO_SYNCHRO_MAXI') or MAXI_OCTETS_DEFAUT)
    except ValueError:
        return MAXI_OCTETS_DEFAUT
PACK_MAXI = 120_000_000
DONNEES_MAXI = 3_000_000


def _dossier(cid):
    d = os.path.join(DOSSIER, str(int(cid)))
    os.makedirs(os.path.join(d, 'parcours'), exist_ok=True)
    return d


def _index(cid):
    try:
        return json.load(open(os.path.join(_dossier(cid), 'index.json'), encoding='utf-8'))
    except (OSError, ValueError):
        return {'parcours': {}, 'donnees': {}}


def _sauver(cid, idx):
    p = os.path.join(_dossier(cid), 'index.json')
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, p)


def _verrou(cid):
    import fcntl
    f = open(os.path.join(_dossier(cid), 'verrou'), 'a')
    fcntl.flock(f, fcntl.LOCK_EX)
    return f


def _utilise(idx):
    return sum(p.get('octets', 0) for p in idx['parcours'].values())


def vue(cid):
    idx = _index(cid)
    lst = [dict(h=h, **p) for h, p in idx['parcours'].items()]
    lst.sort(key=lambda p: -p.get('ajoute', 0))
    return {'parcours': lst, 'donnees': idx['donnees'], 'place': {'utilise': _utilise(idx), 'maxi': _maxi()}}


def fusionner_donnees(cid, recu):
    if not isinstance(recu, dict) or len(json.dumps(recu)) > DONNEES_MAXI:
        return '400 Bad Request', {'erreur': 'données invalides ou trop grosses'}
    with _verrou(cid):
        idx = _index(cid)
        d = idx['donnees']
        for k, x in recu.items():
            if not isinstance(k, str) or len(k) > 100 or not isinstance(x, dict) or 't' not in x:
                continue
            if k not in d or float(x['t']) > float(d[k].get('t', 0)):
                d[k] = {'v': x.get('v'), 't': float(x['t'])}
        if len(json.dumps(d)) > DONNEES_MAXI:
            return '413 Payload Too Large', {'erreur': 'données trop grosses'}
        _sauver(cid, idx)
    return '200 OK', {'donnees': d}


def _nom_propre(nom):
    nom = ''.join(c for c in (nom or '') if c not in '\\/:*?"<>|\r\n').strip()[:120]
    return nom or 'Parcours.simvelo'


def ajouter_fichier(cid, chemin, nom):
    """Ajoute un pack déjà présent sur le serveur (conversion). Rend le hash, ou None si plus de place."""
    h = hashlib.sha256()
    with open(chemin, 'rb') as f:
        for bloc in iter(lambda: f.read(1 << 20), b''):
            h.update(bloc)
    h = h.hexdigest()
    taille = os.path.getsize(chemin)
    with _verrou(cid):
        idx = _index(cid)
        if h not in idx['parcours']:
            if _utilise(idx) + taille > _maxi():
                return None
            shutil.copyfile(chemin, os.path.join(_dossier(cid), 'parcours', h + '.simvelo'))
            idx['parcours'][h] = {'nom': _nom_propre(nom), 'octets': taille, 'ajoute': time.time()}
            _sauver(cid, idx)
    return h


def recevoir_parcours(cid, h, environ):
    if not H_RE.match(h):
        return '400 Bad Request', {'erreur': 'empreinte invalide'}
    try:
        n = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        n = 0
    if n <= 8 or n > PACK_MAXI:
        return '413 Payload Too Large', {'erreur': 'fichier vide ou trop gros'}
    idx = _index(cid)
    if h in idx['parcours']:
        return '200 OK', {'ok': True, 'deja': True}
    if _utilise(idx) + n > _maxi():
        return '507 Insufficient Storage', {'erreur': 'plus de place sur votre compte : supprimez des parcours'}
    d = _dossier(cid)
    tmp = os.path.join(d, 'parcours', h + '.part')
    sha = hashlib.sha256()
    entree, reste, debut = environ['wsgi.input'], n, b''
    with open(tmp, 'wb') as f:
        while reste > 0:
            bloc = entree.read(min(reste, 1 << 20))
            if not bloc:
                break
            if len(debut) < 8:
                debut += bloc[:8]
            sha.update(bloc); f.write(bloc); reste -= len(bloc)
    if reste or sha.hexdigest() != h or not debut.startswith(b'SIMVELO'):
        os.remove(tmp)
        return '400 Bad Request', {'erreur': 'fichier incomplet ou qui n\'est pas un parcours'}
    nom = environ.get('HTTP_X_NOM_FICHIER') or ''
    try:
        from urllib.parse import unquote
        nom = unquote(nom)
    except Exception:
        pass
    with _verrou(cid):
        idx = _index(cid)
        os.replace(tmp, os.path.join(d, 'parcours', h + '.simvelo'))
        idx['parcours'][h] = {'nom': _nom_propre(nom), 'octets': n, 'ajoute': time.time()}
        _sauver(cid, idx)
    return '200 OK', {'ok': True}


def chemin_parcours(cid, h):
    if not H_RE.match(h) or h not in _index(cid)['parcours']:
        return None
    p = os.path.join(_dossier(cid), 'parcours', h + '.simvelo')
    return p if os.path.exists(p) else None


def supprimer_parcours(cid, h):
    if not H_RE.match(h):
        return '400 Bad Request', {'erreur': 'empreinte invalide'}
    with _verrou(cid):
        idx = _index(cid)
        idx['parcours'].pop(h, None)
        _sauver(cid, idx)
        try:
            os.remove(os.path.join(_dossier(cid), 'parcours', h + '.simvelo'))
        except OSError:
            pass
    return '200 OK', {'ok': True}


def effacer_compte(cid):
    shutil.rmtree(os.path.join(DOSSIER, str(int(cid))), ignore_errors=True)
