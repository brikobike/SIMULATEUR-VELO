# Retrouver ses données sur tous ses appareils (PC, Android, iPhone) avec son compte (connexion par code e-mail).
# Toutes les adresses demandent « Authorization: Bearer <jeton> » (voir comptes.py).
#   GET  /api/synchro                         -> {"parcours": [{h, nom, octets, ajoute}], "donnees": {...}, "place": {utilise, maxi}, "corbeille": [...]}
#   POST /api/synchro/donnees     {"donnees": {cle: {"v": valeur, "t": horodatage}}}
#                                 -> fusion clé par clé (la valeur la plus récente gagne), rend le tout
#   POST /api/synchro/parcours/<h>            corps = pack .simvelo (h = SHA-256 du fichier), en-tête X-Nom-Fichier
#   GET  /api/synchro/parcours/<h>            télécharge le pack
#   POST /api/synchro/parcours/<h>/supprimer  -> met le parcours à la corbeille (1.17.0)
#   POST /api/synchro/corbeille   {"action": "supprimer" | "restaurer" | "effacer", "h": [...], "infos": {h: {...}}}
#                                 -> {"faits": [h, ...], "corbeille": [{h, nom, octets, supprime, fin, infos}]}
# Corbeille (Patrick, 2026-12-29, BikingMan 555 supprimé par erreur) : un parcours supprimé reste récupérable 30 jours sur
# tous les appareils du compte. Il ne compte pas dans la place du compte ; si la corbeille dépasse à elle seule la place du
# compte, les parcours supprimés depuis le plus longtemps sont effacés d'abord.
# Les parcours convertis par le serveur pour un compte connecté y sont ajoutés tout seuls (travailleur.py).
import hashlib, json, os, re, shutil, time
import commun as C

DOSSIER = os.path.join(C.DONNEES, 'synchro')
H_RE = re.compile(r'^[0-9a-f]{64}$')
PLACE_MO_DEFAUT = 1000         # place par compte (Mo) pour « Mes parcours »
PLACE_ADMIN_MO_DEFAUT = 5000   # comptes administrateurs (réglage « admins ») : un parcours de 2600 km ≈ 330 Mo
CORBEILLE_JOURS = 30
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
    for k in ('parcours', 'donnees', 'corbeille'):   # 1.13.1 : index incomplet ou abîmé → la synchro ne plante plus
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


def _perimes(cid, idx, maxi=None):
    """Parcours de la corbeille à effacer : plus de 30 jours, ou les plus anciens si elle dépasse la place du compte."""
    limite, bac = time.time() - CORBEILLE_JOURS * 86400, idx['corbeille']
    vieux = [h for h, p in bac.items() if p.get('supprime', 0) < limite]
    if maxi is not None:
        reste = sorted((h for h in bac if h not in vieux), key=lambda h: bac[h].get('supprime', 0))
        total = sum(bac[h].get('octets', 0) for h in reste)
        while reste and total > maxi:
            h = reste.pop(0)
            total -= bac[h].get('octets', 0)
            vieux.append(h)
    return vieux


def _effacer_de_corbeille(cid, idx, liste):
    """À appeler sous verrou ; l'index est enregistré AVANT d'effacer les fichiers. Rend le nombre d'effacés."""
    liste = [h for h in liste if idx['corbeille'].pop(h, None) is not None]
    if liste:
        _sauver(cid, idx)
    for h in liste:
        if h not in idx['parcours']:
            try:
                os.remove(os.path.join(_dossier(cid), 'parcours', h + '.simvelo'))
            except OSError:
                pass
    return len(liste)


def _vider_perimes(cid):
    if _perimes(cid, _index(cid)):
        with _verrou(cid):
            idx = _index(cid)
            _effacer_de_corbeille(cid, idx, _perimes(cid, idx))


def nettoyer_corbeilles():
    """Tous les comptes, une fois par jour (travailleur.py) : même un compte qui ne revient plus est nettoyé."""
    marque = os.path.join(DOSSIER, 'corbeilles.txt')
    try:
        if time.time() - os.path.getmtime(marque) < 86400:
            return
    except OSError:
        pass
    try:
        comptes = [d for d in os.listdir(DOSSIER) if d.isdigit()]
    except OSError:
        return
    with open(marque, 'w') as f:
        f.write(str(int(time.time())))
    for cid in comptes:
        try:
            _vider_perimes(cid)
        except Exception:
            pass


def _liste_corbeille(idx):
    lst = [dict(p, h=h, fin=p.get('supprime', 0) + CORBEILLE_JOURS * 86400) for h, p in idx['corbeille'].items()]
    lst.sort(key=lambda p: -p.get('supprime', 0))
    return lst


def _infos_propres(x):
    """Ce que l'appli affiche dans la corbeille (nom choisi, km, tronçons) ; rien d'autre n'est gardé."""
    if not isinstance(x, dict):
        return None
    o = {k: str(x[k])[:120] for k in ('name',) if x.get(k)}
    o.update({k: x[k] for k in ('km', 'dplus') if isinstance(x.get(k), (int, float)) and not isinstance(x.get(k), bool)})
    s = x.get('serie')
    if isinstance(s, dict) and s.get('id'):
        o['serie'] = {'id': str(s['id'])[:120], 'nom': str(s.get('nom') or '')[:120]}
        o['serie'].update({k: s[k] for k in ('n', 'total', 'km_total') if isinstance(s.get(k), (int, float))})
    return o or None


def action_corbeille(cid, corps):
    act, hs, infos = corps.get('action'), corps.get('h'), corps.get('infos')
    if act not in ('supprimer', 'restaurer', 'effacer') or not isinstance(hs, list) or len(hs) > 2000 \
            or not all(isinstance(h, str) and H_RE.match(h) for h in hs):
        return '400 Bad Request', {'erreur': 'demande invalide'}
    infos = infos if isinstance(infos, dict) else {}
    _vider_perimes(cid)
    maxi, faits = _maxi(cid), []
    with _verrou(cid):
        idx = _index(cid)
        if act == 'supprimer':
            for h in hs:
                p = idx['parcours'].pop(h, None)
                if p is not None:
                    i = _infos_propres(infos.get(h))
                    idx['corbeille'][h] = dict(p, supprime=time.time(), **({'infos': i} if i else {}))
            _sauver(cid, idx)
            _effacer_de_corbeille(cid, idx, _perimes(cid, idx, maxi))
            faits = [h for h in hs if h in idx['corbeille']]
        elif act == 'restaurer':
            voulus = [h for h in dict.fromkeys(hs) if h in idx['corbeille']
                      and os.path.exists(os.path.join(_dossier(cid), 'parcours', h + '.simvelo'))]
            # tout ou rien : pas de parcours récupéré avec la moitié de ses tronçons
            if _utilise(idx) + sum(idx['corbeille'][h].get('octets', 0) for h in voulus) > maxi:
                return '507 Insufficient Storage', {'erreur': 'plus de place sur votre compte : supprimez des parcours'}
            for h in voulus:
                _sortir(idx, h)
            _sauver(cid, idx)
            faits = [h for h in hs if h in idx['parcours']]
        else:
            _effacer_de_corbeille(cid, idx, hs)
            faits = [h for h in hs if h not in idx['corbeille']]
    return '200 OK', {'ok': True, 'faits': faits, 'corbeille': _liste_corbeille(idx)}


def _sortir(idx, h):
    p = idx['corbeille'].pop(h)
    p.pop('supprime', None)
    p.pop('infos', None)
    idx['parcours'][h] = p


def vue(cid):
    _vider_perimes(cid)
    idx = _index(cid)
    lst = [dict(h=h, **p) for h, p in idx['parcours'].items()]
    lst.sort(key=lambda p: -p.get('ajoute', 0))
    return {'parcours': lst, 'donnees': idx['donnees'], 'place': {'utilise': _utilise(idx), 'maxi': _maxi(cid)},
            'corbeille': _liste_corbeille(idx)}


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
            idx['corbeille'].pop(h, None)   # le même parcours était à la corbeille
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
    if h in idx['corbeille']:   # renvoyé alors qu'il est à la corbeille : on l'en sort
        with _verrou(cid):
            idx = _index(cid)
            if h in idx['corbeille'] and os.path.exists(os.path.join(_dossier(cid), 'parcours', h + '.simvelo')):
                _sortir(idx, h)
                _sauver(cid, idx)
                return '200 OK', {'ok': True, 'deja': True}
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
        idx['corbeille'].pop(h, None)
        idx['parcours'][h] = {'nom': _nom_propre(nom), 'octets': n, 'ajoute': time.time()}
        _sauver(cid, idx)
    return '200 OK', {'ok': True}


def chemin_parcours(cid, h):
    if not H_RE.match(h) or h not in _index(cid)['parcours']:
        return None
    p = os.path.join(_dossier(cid), 'parcours', h + '.simvelo')
    return p if os.path.exists(p) else None


def supprimer_parcours(cid, h):
    """Applis d'avant la 13.04 : un parcours à la fois, sans ses informations. Même corbeille."""
    code, obj = action_corbeille(cid, {'action': 'supprimer', 'h': [h]})
    return (code, {'ok': True, 'corbeille': h in obj['faits']}) if 'faits' in obj else (code, obj)


def effacer_compte(cid):
    shutil.rmtree(os.path.join(DOSSIER, str(int(cid))), ignore_errors=True)
