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

# ---- version payante (imports GPX payants) ----
# Réglages dans ~/simvelo-serveur/reglages.json (modifiable dans le Gestionnaire de fichiers de cPanel),
# lus aussi par le travailleur lancé par cron (qui ne voit pas les variables de « Setup Python App »).
REGLAGES_FICHIER = os.path.join(DONNEES, 'reglages.json')
REGLAGES_DEFAUT = {
    'payant': False,                      # true : il faut un compte et un crédit pour convertir un GPX
    'credits_offerts': 0,                 # crédits donnés à la création d'un compte (premier import offert)
    'offres': [                           # nombre d'imports, prix en centimes d'euro (TTC)
        {'imports': 1, 'prix_cts': 500}, {'imports': 5, 'prix_cts': 2250}, {'imports': 10, 'prix_cts': 4000},
        {'imports': 15, 'prix_cts': 5500}, {'imports': 20, 'prix_cts': 7000}],
    # ---- courses en ligne (courses.py) ----
    'synchro_place_mo': 1000,             # place par compte pour « Mes parcours » (Mo) ; 1 Go choisi par Patrick le 2026-12-22
    'synchro_place_admin_mo': 5000,       # place des comptes listés dans « admins » (Mo) ; 2600 km ≈ 330 Mo
    'admins': [],                         # adresses e-mail des comptes qui peuvent créer et annoncer des courses
    'points_par_import': 100,             # points de course échangés contre 1 import GPX
    'courses_bareme': None,               # points par place (None : 100, 80, 65, 55, 50… puis 10 par arrivant)
    'courses_points_clavier': False,      # true : points aussi pour ceux qui roulent sans home-trainer
    'prestataire': 'payplug',             # "payplug" ou "stripe" : qui affiche la page de paiement
    'payplug_client_id': '',              # clé OAuth2 (portail PayPlug → Paramètres → Clés API → Générer une nouvelle clé → OAuth2)
    'payplug_client_secret': '',
    'payplug_cle_secrete': '',            # ancienne clé sk_... (PayPlug va la supprimer), seulement si pas d'OAuth2
    'paypal_actif': False,                # true : PayPal proposé en plus (developer.paypal.com → Apps & Credentials)
    'paypal_client_id': '',
    'paypal_secret': '',
    'paypal_mode': 'live',                # "sandbox" pour essayer sans vrai paiement
    'stripe_cle_secrete': '',             # sk_test_... puis sk_live_... (tableau de bord Stripe → Développeurs → Clés API)
    'stripe_secret_webhook': '',          # whsec_... (Développeurs → Webhooks → point de terminaison)
    'adresse_appli': 'https://brikobike.github.io/SIMULATEUR-VELO/',
    # ---- boutique du site de présentation (réglée depuis le back-office du site, admin/) ----
    'adresse_site': 'https://briko-ride-ultra.com/',   # retour après paiement acheté sur le site : <adresse_site>acheter.html
    'km_par_import': 50,                  # un import = une tranche de N km de parcours (choix de Patrick : 50)
    'boutique_site': False,               # true : le site affiche les tarifs et la page d'achat
    'moyens_paiement': [],                # Stripe seulement (vide : ceux du tableau de bord) ; PayPlug : ceux activés dans l'espace PayPlug
    'origines_en_plus': ['https://briko-ride-ultra.com', 'https://www.briko-ride-ultra.com'],
    'adresse_serveur': 'https://convertir.briko-bike.com',
    'strava_client_id': '',               # envoi sur Strava (strava.py) : strava.com/settings/api → « Mon application API »
    'strava_client_secret': '',           # ne jamais le mettre dans le dépôt ni dans l'appli
    'strava_adresse_rappel': 'https://briko-ride-ultra.com/strava/',   # vide : <adresse_serveur>/api/strava/callback
    'strava_retours': ['https://briko-ride-ultra.com', 'https://www.briko-ride-ultra.com'],
    'mail_expediteur': '',                # ex. "BRIKO-RIDE ULTRA <no-reply@briko-bike.com>"
    'smtp': {},                           # vide : /usr/sbin/sendmail ; sinon {"hote","port","utilisateur","mot_de_passe"}
    'editeur': {                          # pour les mentions légales, la confidentialité et les conditions de vente
        'nom': '', 'statut': 'Entrepreneur individuel', 'siret': '', 'adresse': '', 'email': '', 'tva': 'TVA non applicable, art. 293 B du CGI',
        'mediateur': '',                  # médiateur de la consommation (obligatoire pour vendre aux particuliers)
        'hebergeur': 'o2switch, 222-224 boulevard Gustave Flaubert, 63000 Clermont-Ferrand, France'},
}


def reglages():
    r = json.loads(json.dumps(REGLAGES_DEFAUT))
    try:
        with open(REGLAGES_FICHIER, encoding='utf-8') as f:
            perso = json.load(f)
        for k, v in perso.items():
            if isinstance(v, dict) and isinstance(r.get(k), dict):
                r[k].update(v)
            else:
                r[k] = v
    except (OSError, ValueError):
        pass
    return r


CLE_SIGNATURE = os.path.join(DONNEES, 'cle-signature.pem')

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


def km_par_import():
    """Longueur couverte par un import (km), d'après reglages.json (50 par défaut)."""
    try:
        return max(10, int(reglages().get('km_par_import') or 50))
    except (TypeError, ValueError):
        return 50


def imports_pour(km):
    """Nombre d'imports facturés pour un parcours de km kilomètres : 50 km MAXIMUM par import (choix de Patrick),
    une tranche commencée compte entière (50,6 km = 2 imports)."""
    import math
    return max(1, math.ceil(float(km) / km_par_import() - 1e-9))
