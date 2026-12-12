# Outils partagés entre la page web (passenger_wsgi.py) et le travailleur (travailleur.py).
# Tout est stocké dans des fichiers : pas de base de données à créer chez l'hébergeur.
import json, os, re, sys, time, uuid

ICI = os.path.dirname(os.path.abspath(__file__))
# Le code du convertisseur (dossier simvelo/) est rangé à côté, dans ../convertisseur
CONV = os.environ.get('SIMVELO_CONVERTISSEUR') or os.path.join(os.path.dirname(ICI), 'convertisseur')
if CONV not in sys.path:
    sys.path.insert(0, CONV)
# Modules déjà prêts (numpy, pillow…) livrés dans ../libs : aucune installation « pip » nécessaire.
LIBS = os.path.join(os.path.dirname(ICI), 'libs')
if os.path.isdir(LIBS) and LIBS not in sys.path:
    sys.path.insert(0, LIBS)

DONNEES = os.environ.get('SIMVELO_DONNEES') or os.path.join(os.path.expanduser('~'), 'simvelo-serveur')
TRAVAUX = os.path.join(DONNEES, 'travaux')
CACHE = os.path.join(DONNEES, 'cache')

# Réglages (modifiables par variables d'environnement dans « Setup Python App »)
GPX_MAX_OCTETS = int(os.environ.get('SIMVELO_GPX_MAX', 5_000_000))      # 5 Mo
KM_MAX = float(os.environ.get('SIMVELO_KM_MAX', 600))                    # au-delà : refusé
FILE_MAX = int(os.environ.get('SIMVELO_FILE_MAX', 40))                   # travaux en attente au plus
PAR_IP_JOUR = int(os.environ.get('SIMVELO_PAR_IP_JOUR', 6))              # conversions par adresse et par jour
GARDER_JOURS = float(os.environ.get('SIMVELO_GARDER_JOURS', 7))          # parcours effacés ensuite
CACHE_JOURS = float(os.environ.get('SIMVELO_CACHE_JOURS', 30))
ESSAIS_MAX = 3                                                           # reprises après coupure
ORIGINES = [o.strip() for o in os.environ.get(
    'SIMVELO_ORIGINES', 'https://brikobike.github.io,http://localhost:8000').split(',') if o.strip()]

ID_RE = re.compile(r'^[0-9a-f]{32}$')


def dossier(job_id):
    if not ID_RE.match(job_id or ''):
        raise ValueError('identifiant invalide')
    return os.path.join(TRAVAUX, job_id)


def nouvel_id():
    return uuid.uuid4().hex


def lire_etat(job_id):
    try:
        with open(os.path.join(dossier(job_id), 'etat.json'), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def ecrire_etat(job_id, etat):
    p = os.path.join(dossier(job_id), 'etat.json')
    etat['maj'] = time.time()
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(etat, f, ensure_ascii=False)
    os.replace(tmp, p)


def tous_les_travaux():
    try:
        ids = [d for d in os.listdir(TRAVAUX) if ID_RE.match(d)]
    except OSError:
        return []
    out = []
    for i in ids:
        e = lire_etat(i)
        if e:
            out.append((i, e))
    out.sort(key=lambda x: x[1].get('cree', 0))
    return out
