# Rouler à plusieurs via le serveur (remplace le relais MQTT public).
# Chaque appli envoie sa position 1 fois par seconde et reçoit dans la réponse celles des autres.
#   POST /api/groupe/<salon>   corps JSON {"id": "abcd1234", "m": {...}}   (m = null : je quitte le groupe)
#                              -> {"pairs": {"<id>": {"m": {...}, "age": 0.4}, ...}}
# <salon> = empreinte SHA-256 (64 caractères hexadécimaux) calculée par l'appli à partir du parcours,
# du nom du groupe et du code secret : le serveur ne connaît ni le nom ni le code, et sans le code
# on ne peut pas deviner l'adresse d'un salon.
# Stockage : un petit fichier par salon, verrouillé pendant chaque lecture-écriture (plusieurs
# processus Passenger peuvent répondre en même temps).
import fcntl, json, os, re, time
import commun as C

DOSSIER = os.path.join(C.DONNEES, 'groupes')
SALON_RE = re.compile(r'^[0-9a-f]{64}$')
ID_RE = re.compile(r'^[0-9a-z]{4,16}$')
OUBLI = 20            # un cycliste silencieux depuis 20 s disparaît
MAX_PAR_SALON = int(os.environ.get('SIMVELO_GROUPE_MAX', 30))
MAX_SALONS = 300
MAX_MESSAGE = 600     # octets
INTERVALLE_MS = int(os.environ.get('SIMVELO_GROUPE_MS', 2000))   # rythme demandé aux applis (ménage l'hébergement)


def _nettoyer_vieux_salons(maintenant):
    try:
        for f in os.listdir(DOSSIER):
            p = os.path.join(DOSSIER, f)
            if maintenant - os.path.getmtime(p) > 600:
                os.remove(p)
    except OSError:
        pass


def echanger(salon, corps):
    """Renvoie (code_http, objet_json)."""
    if not SALON_RE.match(salon or ''):
        return '400 Bad Request', {'erreur': 'groupe invalide'}
    ident = str(corps.get('id') or '')
    if not ID_RE.match(ident):
        return '400 Bad Request', {'erreur': 'identifiant invalide'}
    m = corps.get('m')
    if m is not None:
        if not isinstance(m, dict) or len(json.dumps(m)) > MAX_MESSAGE:
            return '400 Bad Request', {'erreur': 'message invalide'}
    os.makedirs(DOSSIER, exist_ok=True)
    p = os.path.join(DOSSIER, salon + '.json')
    maintenant = time.time()
    if not os.path.exists(p):
        if m is None:
            return '200 OK', {'pairs': {}, 'intervalle': INTERVALLE_MS}
        try:
            n = len(os.listdir(DOSSIER))
        except OSError:
            n = 0
        if n >= MAX_SALONS:
            _nettoyer_vieux_salons(maintenant)
            if len(os.listdir(DOSSIER)) >= MAX_SALONS:
                return '503 Service Unavailable', {'erreur': 'serveur plein, réessayez plus tard'}
    with open(p, 'a+', encoding='utf-8') as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        try:
            membres = json.loads(f.read() or '{}')
        except ValueError:
            membres = {}
        membres = {k: v for k, v in membres.items() if maintenant - v.get('t', 0) < OUBLI}
        if m is None:
            membres.pop(ident, None)
        else:
            if ident not in membres and len(membres) >= MAX_PAR_SALON:
                return '403 Forbidden', {'erreur': 'groupe complet'}
            membres[ident] = {'m': m, 't': maintenant}
        f.seek(0)
        f.truncate()
        f.write(json.dumps(membres, ensure_ascii=False, separators=(',', ':')))
    if not membres:
        try:
            os.remove(p)
        except OSError:
            pass
    pairs = {k: {'m': v['m'], 'age': round(maintenant - v['t'], 2)} for k, v in membres.items() if k != ident}
    return '200 OK', {'pairs': pairs, 'intervalle': INTERVALLE_MS}
