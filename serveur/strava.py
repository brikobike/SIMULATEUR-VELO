# Envoi des sorties sur Strava (remplace le relais Cloudflare tools/strava-relay/worker.js).
# Le serveur garde le « Client Secret » de l'appli Strava, que l'appli web publique ne doit jamais contenir.
#   GET  /api/strava/auth?return=<adresse de l'appli>   -> page d'autorisation de Strava
#   GET  /api/strava/callback                           <- retour de Strava : jetons renvoyés à l'appli (#strava=…)
#   POST /api/strava/refresh   {"refresh_token"}        -> nouveaux jetons (ils expirent au bout de 6 h)
#   POST /api/strava/upload    (multipart, Authorization: Bearer <jeton Strava>) -> envoi de la sortie
#   GET  /api/strava/upload/<id>                         -> suivi du traitement par Strava
#   POST /api/strava/activity/<id>  {"sport_type": …}    -> passer l'activité en « Vélo virtuel »
# Réglages dans ~/simvelo-serveur/reglages.json :
#   "strava_client_id": "123456", "strava_client_secret": "…"
#   "strava_adresse_rappel": page où Strava renvoie le cycliste (son domaine = « Domaine du rappel » chez Strava)
#   "strava_retours": [] adresses d'appli acceptées en plus des origines CORS (ex. "https://briko-ride-ultra.com")
# Le jeton de chaque cycliste reste dans SON navigateur : le serveur ne garde rien (aucun fichier écrit).
import base64, json, re, urllib.error, urllib.parse, urllib.request
import commun as C

API = 'https://www.strava.com'
UPLOAD_MAX = 15_000_000


def reglage():
    r = C.reglages()
    return str(r.get('strava_client_id') or '').strip(), str(r.get('strava_client_secret') or '').strip()


def actif():
    cid, sec = reglage()
    return bool(cid and sec)


def _retour_ok(url):
    try:
        u = urllib.parse.urlsplit(url)
    except ValueError:
        return False
    if u.scheme not in ('http', 'https') or not u.netloc:
        return False
    origine = u.scheme + '://' + u.netloc
    autres = C.reglages().get('strava_retours') or []
    return origine in C.ORIGINES or origine in autres


def _appel(meth, url, corps=None, entetes=None, timeout=60):
    req = urllib.request.Request(url, data=corps, method=meth, headers=entetes or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def _jetons(params):
    cid, sec = reglage()
    corps = json.dumps({'client_id': cid, 'client_secret': sec, **params}).encode()
    code, rep = _appel('POST', API + '/oauth/token', corps, {'Content-Type': 'application/json'})
    try:
        d = json.loads(rep)
    except ValueError:
        d = {}
    if code != 200:
        raise RuntimeError(d.get('message') or 'Strava a refusé')
    ath = d.get('athlete') or {}
    return {'access_token': d.get('access_token'), 'refresh_token': d.get('refresh_token'),
            'expires_at': d.get('expires_at'), 'athlete': ath.get('firstname')}


def _rediriger(start, url):
    start('302 Found', [('Location', url), ('Cache-Control', 'no-store'), ('Content-Length', '0')])
    return [b'']


def _texte(start, code, texte):
    b = texte.encode('utf-8')
    start(code, [('Content-Type', 'text/plain; charset=utf-8'), ('Content-Length', str(len(b)))])
    return [b]


def _adresse_rappel(environ):
    # par défaut la page de retour du site (briko-ride-ultra.com/strava/), qui renvoie ici avec le code
    fixe = str(C.reglages().get('strava_adresse_rappel') or '').strip()
    if fixe:
        return fixe
    base = (C.reglages().get('adresse_serveur') or '').rstrip('/')
    if not base:
        base = 'https://' + environ.get('HTTP_HOST', 'convertir.briko-bike.com')
    return base + '/api/strava/callback'


def traiter(environ, start, parts, meth, json_rep, cors):
    """parts commence par ['api', 'strava'] ; json_rep(code, obj) renvoie une réponse JSON avec CORS."""
    q = urllib.parse.parse_qs(environ.get('QUERY_STRING', ''))
    arg = lambda k: (q.get(k) or [''])[0]
    if not actif():
        if parts[2:3] in (['auth'], ['callback']):
            return _texte(start, '503 Service Unavailable', "L'envoi sur Strava n'est pas encore réglé sur le serveur.")
        return json_rep('503 Service Unavailable', {'error': "envoi Strava pas encore réglé sur le serveur"})
    cid, _ = reglage()
    auth = environ.get('HTTP_AUTHORIZATION', '')

    # 1. l'appli envoie le cycliste ici pour autoriser l'accès à SON compte Strava
    if parts[2:] == ['auth']:
        retour = arg('return')
        if not _retour_ok(retour):
            return _texte(start, '400 Bad Request', 'Adresse de retour refusée')
        a = API + '/oauth/authorize?' + urllib.parse.urlencode({
            'client_id': cid, 'response_type': 'code', 'approval_prompt': 'auto', 'scope': 'activity:write',
            'redirect_uri': _adresse_rappel(environ), 'state': retour})
        return _rediriger(start, a)

    # 2. Strava revient ici avec un code : échangé contre les jetons, puis retour à l'appli
    if parts[2:] == ['callback']:
        retour = arg('state')
        if not _retour_ok(retour):
            return _texte(start, '400 Bad Request', 'Adresse de retour refusée')
        retour = retour.split('#')[0]
        if arg('error'):
            return _rediriger(start, retour + '#strava_error=' + urllib.parse.quote(arg('error')))
        if 'activity:write' not in arg('scope'):
            return _rediriger(start, retour + '#strava_error=' + urllib.parse.quote("autorisation d'envoi non cochée"))
        try:
            tok = _jetons({'code': arg('code'), 'grant_type': 'authorization_code'})
        except Exception as e:   # ex. limite d'athlètes de l'appli Strava atteinte
            return _rediriger(start, retour + '#strava_error=' + urllib.parse.quote(str(e)[:200]))
        b64 = base64.b64encode(json.dumps(tok).encode()).decode()
        return _rediriger(start, retour + '#strava=' + urllib.parse.quote(b64))

    # 3. renouvellement du jeton
    if parts[2:] == ['refresh'] and meth == 'POST':
        try:
            n = int(environ.get('CONTENT_LENGTH') or 0)
        except ValueError:
            n = 0
        try:
            d = json.loads(environ['wsgi.input'].read(min(n, 4000)) or b'{}')
            rt = str(d.get('refresh_token') or '')
        except ValueError:
            rt = ''
        if not re.fullmatch(r'[0-9a-fA-F]{20,100}', rt):
            return json_rep('400 Bad Request', {'error': 'jeton manquant'})
        try:
            return json_rep('200 OK', _jetons({'refresh_token': rt, 'grant_type': 'refresh_token'}))
        except Exception as e:
            return json_rep('401 Unauthorized', {'error': str(e)[:200]})

    if not auth.startswith('Bearer '):
        return json_rep('401 Unauthorized', {'error': 'non connecté à Strava'})

    def relayer(code, rep):
        body = rep or b'{}'
        start('%d %s' % (code, __import__('http.client').client.responses.get(code, 'Erreur')),
              [('Content-Type', 'application/json; charset=utf-8'), ('Cache-Control', 'no-store'),
               ('Content-Length', str(len(body)))] + cors)
        return [body]

    # 4. envoi d'une sortie : le formulaire est transmis tel quel à Strava
    if parts[2:] == ['upload'] and meth == 'POST':
        try:
            n = int(environ.get('CONTENT_LENGTH') or 0)
        except ValueError:
            n = 0
        if n <= 0 or n > UPLOAD_MAX:
            return json_rep('413 Payload Too Large', {'error': 'fichier vide ou trop gros'})
        corps = environ['wsgi.input'].read(n)
        return relayer(*_appel('POST', API + '/api/v3/uploads', corps,
                               {'Authorization': auth, 'Content-Type': environ.get('CONTENT_TYPE', '')}, timeout=120))
    if len(parts) == 4 and parts[2] == 'upload' and parts[3].isdigit() and meth == 'GET':
        return relayer(*_appel('GET', API + '/api/v3/uploads/' + parts[3], None, {'Authorization': auth}))
    if len(parts) == 4 and parts[2] == 'activity' and parts[3].isdigit() and meth == 'POST':
        try:
            n = int(environ.get('CONTENT_LENGTH') or 0)
        except ValueError:
            n = 0
        try:
            d = json.loads(environ['wsgi.input'].read(min(n, 2000)) or b'{}')
        except ValueError:
            d = {}
        # trainer faux : une activité « home-trainer » n'a pas de carte sur strava.com (seulement dans l'appli mobile)
        corps = json.dumps({'sport_type': 'VirtualRide', 'trainer': d.get('trainer') is True, **({'name': d['name']} if isinstance(d.get('name'), str) else {})}).encode()
        return relayer(*_appel('PUT', API + '/api/v3/activities/' + parts[3], corps,
                               {'Authorization': auth, 'Content-Type': 'application/json'}))
    return json_rep('404 Not Found', {'error': 'introuvable'})
