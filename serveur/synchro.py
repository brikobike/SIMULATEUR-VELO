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
PLACE_MO_DEFAUT = 1000         # place par compte (Mo) pour « Mes parcours »
PLACE_ADMIN_MO_DEFAUT = 5000   # comptes administrateurs (réglage « admins ») : un parcours de 2600 km ≈ 330 Mo
PACK_MAXI = 120_000_000
DONNEES_MAXI = 3_000_000


def _maxi(cid):
    """Place du compte, en octets. Réglages de reglages.json (en Mo, relus à chaque appel, pas de Restart) :
    « synchro_place_mo » pour tout le monde, « synchro_place_admin_mo » pour les comptes listés dans « admins »."""
    r = C.reglages()
    mo, defaut = r.get('synchro_place_mo'), PLACE_MO_DEFAUT
    try:
        import comptes
        cpt = comptes.lire(cid) or {}
        admins = [str(x).strip().lower() for x in (r.get('admins') or [])]
        if str(cpt.get('email') or '').lower() in admins:
            mo, defaut = r.get('synchro_place_admin_mo'), PLACE_ADMIN_MO_DEFAUT
    except Exception:
        pass
    try:
        return int(float(mo if mo else defaut) * 1_000_000)
    except (TypeError, ValueError):
        return defaut * 1_000_000


def _dossier(cid):
    d = os.path.join(DOSSIER, str(int(cid)))
    os.makedirs(os.path.join(d, 'parcours'), exist_ok=True)
    return d


def _index(cid):
    try:
        idx = json.load(open(os.path.join(_dossier(cid), 'index.json'), encoding='utf-8'))
    except (OSError, ValueError):
        idx = None
    if not isinstance(idx, dict):
        idx = {}
    for k in ('parcours', 'donnees'):   # 1.13.1 : index incomplet ou abîmé → la synchro ne plante plus
        if not isinstance(idx.get(k), dict):
            idx[k] = {}
    return idx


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
    return {'parcours': lst, 'donnees': idx['donnees'], 'place': {'utilise': _utilise(idx), 'maxi': _maxi(cid)}}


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
            if _utilise(idx) + taille > _maxi(cid):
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
    if _utilise(idx) + n > _maxi(cid):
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
    import droits
    refus = droits.pack_refuse(tmp)
    if refus:
        os.remove(tmp)
        return '403 Forbidden', {'erreur': refus}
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
