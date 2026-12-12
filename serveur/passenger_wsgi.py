# Petite application web (lancée par Passenger via « Setup Python App » de cPanel).
#   POST /api/travaux            corps = fichier GPX/TCX brut     -> {"id": ...}
#   GET  /api/travaux/<id>       état : attente / encours / fini / erreur, avancement, place dans la file
#   GET  /api/travaux/<id>/<n>   pack .simvelo numéro n (étapes)
#   GET  /api/sante              vérification rapide
# Aucune dépendance en dehors de la bibliothèque standard de Python.
import json, os, time
import commun as C

VERSION = '1.0.1'


def _ip(environ):
    fw = environ.get('HTTP_X_FORWARDED_FOR', '')
    return (fw.split(',')[0].strip() if fw else '') or environ.get('REMOTE_ADDR', '?')


def _cors(environ):
    o = environ.get('HTTP_ORIGIN', '')
    if o and (o in C.ORIGINES or '*' in C.ORIGINES):
        return [('Access-Control-Allow-Origin', o), ('Vary', 'Origin'),
                ('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'),
                ('Access-Control-Allow-Headers', 'Content-Type, X-Nom-Fichier'),
                ('Access-Control-Max-Age', '86400')]
    return []


def _json(start, environ, code, obj):
    body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
    start(code, [('Content-Type', 'application/json; charset=utf-8'), ('Cache-Control', 'no-store'),
                 ('Content-Length', str(len(body)))] + _cors(environ))
    return [body]


def _creer(environ, start):
    try:
        n = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        n = 0
    if n <= 0:
        return _json(start, environ, '400 Bad Request', {'erreur': 'fichier vide'})
    if n > C.GPX_MAX_OCTETS:
        return _json(start, environ, '413 Payload Too Large', {'erreur': 'fichier trop gros'})
    data = environ['wsgi.input'].read(n)
    head = data[:2000].lstrip().lower()
    if not (head.startswith(b'<?xml') or head.startswith(b'<gpx') or head.startswith(b'<trainingcenterdatabase')):
        return _json(start, environ, '415 Unsupported Media Type', {'erreur': 'ce n\'est pas un GPX ou un TCX'})
    if b'<!entity' in data[:20000].lower():
        return _json(start, environ, '400 Bad Request', {'erreur': 'fichier refusé'})

    ip = _ip(environ)
    maintenant = time.time()
    travaux = C.tous_les_travaux()
    en_file = sum(1 for _, e in travaux if e['etat'] in ('attente', 'encours'))
    if en_file >= C.FILE_MAX:
        return _json(start, environ, '503 Service Unavailable', {'erreur': 'serveur occupé, réessayez plus tard'})
    du_jour = sum(1 for _, e in travaux if e.get('ip') == ip and maintenant - e.get('cree', 0) < 86400)
    if du_jour >= C.PAR_IP_JOUR:
        return _json(start, environ, '429 Too Many Requests', {'erreur': 'limite de conversions du jour atteinte'})

    # Vérifie que le tracé se lit et n'est pas trop long, avant de le mettre en file
    job = C.nouvel_id()
    d = C.dossier(job)
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, 'parcours.gpx')
    with open(p, 'wb') as f:
        f.write(data)
    try:
        from simvelo.gpxread import read_track
        from ConvertisseurGPX import route_km
        nom, pts = read_track(p)
        km = route_km(pts)
    except Exception:
        _effacer(d)
        return _json(start, environ, '400 Bad Request', {'erreur': 'tracé illisible'})
    if len(pts) < 2 or km < 0.2:
        _effacer(d)
        return _json(start, environ, '400 Bad Request', {'erreur': 'tracé trop court'})
    if km > C.KM_MAX:
        _effacer(d)
        return _json(start, environ, '400 Bad Request', {'erreur': f'parcours trop long ({km:.0f} km, maximum {C.KM_MAX:.0f})'})
    # Estimation sur le terrain réellement couvert (une boucle parcourue 10 fois ne compte qu'une fois)
    import math
    cases = {(round(la * 111.32), round(lo * 111.32 * math.cos(math.radians(la)))) for la, lo, *_ in pts}
    km_uniques = min(km, len(cases) * 0.9)
    estimation = round(4 + 0.22 * km_uniques)
    nom_fichier = (environ.get('HTTP_X_NOM_FICHIER') or '')[:120]
    C.ecrire_etat(job, dict(etat='attente', cree=maintenant, ip=ip, nom=nom or nom_fichier or 'Parcours',
                            km=round(km, 1), estimation_min=estimation, avancement=0.0, texte='', essais=0, fichiers=[]))
    return _json(start, environ, '202 Accepted', {'id': job, 'nom': nom, 'km': round(km, 1), 'estimation_min': estimation})


def _effacer(d):
    import shutil
    shutil.rmtree(d, ignore_errors=True)


def _etat(environ, start, job):
    e = C.lire_etat(job)
    if not e:
        return _json(start, environ, '404 Not Found', {'erreur': 'inconnu ou effacé'})
    r = {k: e.get(k) for k in ('etat', 'nom', 'km', 'estimation_min', 'avancement', 'texte', 'erreur', 'alerte')}
    r['fichiers'] = [dict(n=i, nom=f['nom'], octets=f['octets']) for i, f in enumerate(e.get('fichiers', []))]
    if e['etat'] == 'attente':
        r['place'] = 1 + sum(1 for _, x in C.tous_les_travaux()
                             if x['etat'] in ('attente', 'encours') and x.get('cree', 0) < e.get('cree', 0))
    return _json(start, environ, '200 OK', r)


def _fichier(environ, start, job, n):
    e = C.lire_etat(job)
    try:
        f = e['fichiers'][int(n)]
    except Exception:
        return _json(start, environ, '404 Not Found', {'erreur': 'fichier absent'})
    p = os.path.join(C.dossier(job), f['disque'])
    try:
        size = os.path.getsize(p)
    except OSError:
        return _json(start, environ, '404 Not Found', {'erreur': 'fichier absent'})
    from urllib.parse import quote
    start('200 OK', [('Content-Type', 'application/octet-stream'), ('Content-Length', str(size)),
                     ('Content-Disposition', "attachment; filename*=UTF-8''" + quote(f['nom'])),
                     ('Cache-Control', 'private, max-age=86400')] + _cors(environ))
    fh = open(p, 'rb')
    w = environ.get('wsgi.file_wrapper')
    return w(fh, 65536) if w else iter(lambda: fh.read(65536), b'')


def application(environ, start):
    meth = environ.get('REQUEST_METHOD', 'GET')
    path = environ.get('PATH_INFO', '/').rstrip('/') or '/'
    if meth == 'OPTIONS':
        start('204 No Content', _cors(environ))
        return [b'']
    parts = [p for p in path.split('/') if p]
    try:
        if parts == ['api', 'sante']:
            n = sum(1 for _, e in C.tous_les_travaux() if e['etat'] in ('attente', 'encours'))
            return _json(start, environ, '200 OK', {'ok': True, 'version': VERSION, 'en_file': n})
        if parts == ['api', 'travaux'] and meth == 'POST':
            return _creer(environ, start)
        if len(parts) == 3 and parts[:2] == ['api', 'travaux'] and meth == 'GET':
            C.dossier(parts[2])
            return _etat(environ, start, parts[2])
        if len(parts) == 4 and parts[:2] == ['api', 'travaux'] and meth == 'GET':
            C.dossier(parts[2])
            return _fichier(environ, start, parts[2], parts[3])
        if parts == [] or parts == ['index.html']:
            body = ('<!doctype html><meta charset="utf-8"><title>Simulateur vélo</title>'
                    '<p>Service de conversion GPX du Simulateur vélo. '
                    '<a href="https://brikobike.github.io/SIMULATEUR-VELO/">Ouvrir le simulateur</a></p>').encode('utf-8')
            start('200 OK', [('Content-Type', 'text/html; charset=utf-8'), ('Content-Length', str(len(body)))])
            return [body]
    except ValueError:
        return _json(start, environ, '400 Bad Request', {'erreur': 'demande invalide'})
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})
