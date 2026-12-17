# Partager ses parcours avec des amis (serveur 1.8.0, choix de Patrick le 2026-12-17 : « les deux au choix »).
#   - prêt : l'ami garde le parcours 30 jours (réglable), puis l'appli l'efface ;
#   - don  : l'ami le reçoit pour de bon, sur son compte (il le retrouve sur tous ses appareils).
# Un parcours en tronçons part en entier (un fichier par tronçon).
#
#   POST /api/amis?mode=pret|don&nom=…&km=…&dplus=…&n=…&pseudo=…   (compte)  -> {code, expire, manque: [i…]}
#   POST /api/amis/<code>/pack/<i>      (compte qui partage) corps = pack .simvelo brut (tronçon i, de 0 à n-1)
#   GET  /api/amis                      (compte) -> {partages: [{code, mode, nom, km, n, expire, recus}], reglages}
#   GET  /api/amis/<code>               -> {code, mode, nom, km, dplus, n, expire, cree_par, pret_jours, fin_pret}
#   GET  /api/amis/<code>/pack/<i>      -> le pack (prêt seulement ; un don passe par le compte de l'ami)
#   POST /api/amis/<code>/recevoir      (compte) don : copie les packs sur le compte de l'ami -> {parcours: [{h, nom}]}
#   POST /api/amis/<code>/retirer       (compte qui partage)
# Réglages (reglages.json, clé "amis") : voir REGLAGES ci-dessous ; Patrick peut limiter les dons sans nouvelle version.
import json, os, re, secrets, shutil, time
import commun as C
from partage import _Index, _lire, _recevoir, _texte, _nombre, ALPHA

DOSSIER = os.path.join(C.DONNEES, 'amis')
CODE_RE = re.compile(r'^[A-HJ-NP-Z2-9]{8}$')
OCTETS_MAX = int(os.environ.get('SIMVELO_AMIS_MO', 5000)) * 1024 * 1024    # place totale des partages
TRONCONS_MAX = 60
REGLAGES = {
    'code_jours': 30,          # durée de validité d'un code de partage
    'pret_jours': 30,          # durée d'un prêt, à partir du jour où l'ami le reçoit
    'receveurs_max': 10,       # nombre d'amis par code (dons)
    'codes_par_compte': 10,    # partages actifs par compte (le plus vieux est retiré au-delà)
    'dons_par_mois': 0,        # 0 = sans limite ; sinon dons créés par compte sur 30 jours (hors organisateurs)
    'dons': True,              # false : seulement le prêt
}


def reglages():
    r = dict(REGLAGES)
    perso = C.reglages().get('amis')
    if isinstance(perso, dict):
        r.update({k: v for k, v in perso.items() if k in REGLAGES})
    return r


def _admin(compte):
    try:
        import courses
        return courses.est_admin(compte)
    except Exception:
        return False


def _fichier(code, i):
    return os.path.join(DOSSIER, code, '%d.simvelo' % i)


def _complet(v):
    return len(v.get('octets', {})) >= v['n']


def _purger(d, maintenant):
    for code in [k for k, v in d.items() if v.get('expire', 0) < maintenant]:
        shutil.rmtree(os.path.join(DOSSIER, code), ignore_errors=True)
        d.pop(code, None)


def creer(compte, q):
    R, maintenant = reglages(), time.time()
    mode = 'don' if q.get('mode') == 'don' else 'pret'
    if mode == 'don' and not R['dons']:
        return '403 Forbidden', {'erreur': 'le don de parcours est désactivé pour le moment : prêtez-le'}
    n = int(_nombre(q.get('n'), 1, TRONCONS_MAX, 1))
    sha0 = (q.get('sha') or '')[:64]
    nom = _texte(q.get('nom'), 80) or 'Parcours'
    with _Index(DOSSIER) as d:
        _purger(d, maintenant)
        mien = [k for k, v in d.items() if v['compte'] == compte['id']]
        for k in mien:              # même parcours, même mode : même code, prolongé
            v = d[k]
            if v['mode'] == mode and v['n'] == n and sha0 and v.get('sha0') == sha0:
                v['expire'] = maintenant + R['code_jours'] * 86400
                return '200 OK', {'code': k, 'expire': v['expire'], 'manque': [i for i in range(n) if str(i) not in v['octets']]}
        if mode == 'don' and R['dons_par_mois'] and not _admin(compte):
            faits = [t for t in compte_dons(compte['id']) if t > maintenant - 30 * 86400]
            if len(faits) >= R['dons_par_mois']:
                return '429 Too Many Requests', {'erreur': 'vous avez déjà donné %d parcours ce mois-ci : prêtez-le plutôt' % len(faits)}
        while len(mien) >= R['codes_par_compte']:
            vieux = min(mien, key=lambda k: d[k]['cree'])
            d[vieux]['expire'] = 0
            mien.remove(vieux)
        _purger(d, maintenant)
        code = ''.join(secrets.choice(ALPHA) for _ in range(8))
        while code in d:
            code = ''.join(secrets.choice(ALPHA) for _ in range(8))
        d[code] = {'compte': compte['id'], 'pseudo': _texte(q.get('pseudo'), 20), 'mode': mode, 'nom': nom, 'n': n, 'sha0': sha0,
                   'km': round(_nombre(q.get('km'), 0, 50000), 2), 'dplus': int(_nombre(q.get('dplus'), 0, 1000000)),
                   'octets': {}, 'recus': [], 'cree': maintenant, 'expire': maintenant + R['code_jours'] * 86400}
    if mode == 'don':
        _noter_don(compte['id'], maintenant)
    return '200 OK', {'code': code, 'expire': maintenant + R['code_jours'] * 86400, 'manque': list(range(n))}


# dons créés par compte (pour « dons_par_mois ») : petit fichier à part, gardé 40 jours
def compte_dons(cid):
    return _lire(os.path.join(DOSSIER, 'dons')).get(str(cid), [])


def _noter_don(cid, t):
    with _Index(os.path.join(DOSSIER, 'dons')) as d:
        d[str(cid)] = [x for x in d.get(str(cid), []) if x > t - 40 * 86400] + [t]


def recevoir_pack(compte, code, i, environ):
    code = (code or '').upper()
    v = _lire(DOSSIER).get(code) if CODE_RE.match(code) else None
    if not v or v['compte'] != compte['id'] or v.get('expire', 0) < time.time():
        return '404 Not Found', {'erreur': 'partage inconnu'}
    try:
        i = int(i)
    except ValueError:
        return '400 Bad Request', {'erreur': 'tronçon invalide'}
    if not 0 <= i < v['n']:
        return '400 Bad Request', {'erreur': 'tronçon invalide'}
    if sum(sum(x.get('octets', {}).values()) for x in _lire(DOSSIER).values() if isinstance(x, dict) and 'octets' in x) > OCTETS_MAX:
        return '503 Service Unavailable', {'erreur': 'serveur plein, réessayez plus tard'}
    r = _recevoir(environ, _fichier(code, i))
    if isinstance(r, str):
        return '400 Bad Request', {'erreur': r}
    with _Index(DOSSIER) as d:
        x = d.get(code)
        if not x:
            shutil.rmtree(os.path.join(DOSSIER, code), ignore_errors=True)
            return '404 Not Found', {'erreur': 'partage retiré'}
        x['octets'][str(i)] = r[1]
        return '200 OK', {'ok': True, 'complet': _complet(x)}


def _partage(code):
    code = (code or '').upper()
    if not CODE_RE.match(code):
        return None, code
    v = _lire(DOSSIER).get(code)
    if not v or v.get('expire', 0) < time.time() or not _complet(v):
        return None, code
    return v, code


def info(code):
    v, code = _partage(code)
    if not v:
        return '404 Not Found', {'erreur': 'code de partage inconnu ou expiré'}
    R = reglages()
    pleins = v['mode'] == 'don' and len(v['recus']) >= R['receveurs_max']
    return '200 OK', {'code': code, 'mode': v['mode'], 'nom': v['nom'], 'km': v['km'], 'dplus': v.get('dplus', 0), 'n': v['n'],
                      'octets': sum(v['octets'].values()), 'expire': v['expire'], 'cree_par': v.get('pseudo') or '',
                      'pret_jours': R['pret_jours'], 'fin_pret': time.time() + R['pret_jours'] * 86400, 'complet_amis': pleins}


def chemin_pack(code, i):
    v, code = _partage(code)
    if not v or v['mode'] != 'pret':
        return None
    try:
        p = _fichier(code, int(i))
    except ValueError:
        return None
    return p if os.path.exists(p) else None


def recevoir_don(compte, code):
    import synchro
    v, code = _partage(code)
    if not v or v['mode'] != 'don':
        return '404 Not Found', {'erreur': 'code de partage inconnu ou expiré'}
    R = reglages()
    deja = compte['id'] in v['recus']
    if not deja and len(v['recus']) >= R['receveurs_max']:
        return '403 Forbidden', {'erreur': 'ce parcours a déjà été donné à %d amis : demandez un nouveau code' % R['receveurs_max']}
    sortie = []
    for i in range(v['n']):
        nom = v['nom'] + ('' if v['n'] == 1 else ' - tronçon %d' % (i + 1)) + '.simvelo'
        h = synchro.ajouter_fichier(compte['id'], _fichier(code, i), nom)
        if not h:
            return '507 Insufficient Storage', {'erreur': 'plus de place sur votre compte : supprimez des parcours'}
        sortie.append({'h': h, 'nom': nom, 'i': i})
    if not deja:
        with _Index(DOSSIER) as d:
            if code in d:
                d[code]['recus'].append(compte['id'])
    return '200 OK', {'parcours': sortie, 'cree_par': v.get('pseudo') or ''}


def mes_partages(compte):
    d, now = _lire(DOSSIER), time.time()
    L = [{'code': k, 'mode': v['mode'], 'nom': v['nom'], 'km': v['km'], 'n': v['n'], 'expire': v['expire'],
          'recus': len(v.get('recus', [])), 'complet': _complet(v)}
         for k, v in d.items() if isinstance(v, dict) and v.get('compte') == compte['id'] and v.get('expire', 0) > now]
    L.sort(key=lambda e: -e['expire'])
    R = reglages()
    return '200 OK', {'partages': L, 'reglages': {k: R[k] for k in ('pret_jours', 'code_jours', 'receveurs_max', 'dons')}}


def retirer(compte, code):
    code = (code or '').upper()
    with _Index(DOSSIER) as d:
        v = d.get(code)
        if not v or v['compte'] != compte['id']:
            return '404 Not Found', {'erreur': 'partage inconnu'}
        v['expire'] = 0
        _purger(d, time.time())
    return '200 OK', {'ok': True}


def entretien():
    if not os.path.exists(os.path.join(DOSSIER, 'index.json')):
        return
    with _Index(DOSSIER) as d:
        _purger(d, time.time())
        # partages jamais finis d'envoyer (coupure) : retirés au bout d'un jour
        for k, v in list(d.items()):
            if not _complet(v) and time.time() - v['cree'] > 86400:
                v['expire'] = 0
        _purger(d, time.time())
        try:
            for f in os.listdir(DOSSIER):
                p = os.path.join(DOSSIER, f)
                if os.path.isdir(p) and f not in d and f != 'dons' and time.time() - os.path.getmtime(p) > 3600:
                    shutil.rmtree(p, ignore_errors=True)
        except OSError:
            pass


def effacer_compte(compte_id):
    with _Index(DOSSIER) as d:
        for v in d.values():
            if v['compte'] == compte_id:
                v['expire'] = 0
        _purger(d, time.time())
