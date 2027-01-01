# Petite application web (lancée par Passenger via « Setup Python App » de cPanel).
#   POST /api/travaux            corps = fichier GPX/TCX brut     -> {"id": ...}
#   GET  /api/travaux/<id>       état : attente / encours / fini / erreur, avancement, place dans la file
#   GET  /api/travaux/<id>/<n>   pack .simvelo numéro n (étapes)
#   POST /api/groupe/<salon>    rouler à plusieurs (voir groupe.py)
#   POST /api/presence        signal anonyme « je roule » (voir stats.py) ; GET /stats?cle=… page de fréquentation
#   POST /api/ouverture       signal anonyme « appli ouverte », une fois par jour et par appareil au plus (stats.py)
#   /api/synchro…               parcours et réglages du compte sur tous les appareils (voir synchro.py)
#   /api/courses…, /api/points…  courses en ligne et points (voir courses.py)
#   /api/rappels…, /rappels     prévenir les inscrits d'une course (voir rappels.py) ; /courses-mails : textes de l'organisateur
#   /api/logo…                  logos des clubs pour les tenues personnalisées (voir tenues.py)
#   /api/strava/…               envoi des sorties sur Strava (voir strava.py)
#   /api/cafe/…, /cafe-admin    Briko-ride café, le compagnon téléphone (voir cafe.py)
#   POST /api/sos               e-mail d'alerte au proche (bouton URGENCE, voir sos.py)
#   /api/conversion/…, /api/testeur, /testeurs   verrou de la conversion et codes testeurs (voir droits.py)
#   /api/circuits…, /circuits-admin   circuits Premium réservés aux abonnés (voir circuits.py)
#   GET  /api/sante              vérification rapide
# Version payante (voir comptes.py, paiement.py) :
#   GET  /api/offres             payant ?, offres et prix
#   POST /api/compte/code        {"email"}            -> envoie un code par e-mail
#   POST /api/compte/connexion   {"email","code"}     -> {"jeton", "compte"}
#   GET  /api/compte             (Authorization: Bearer <jeton>) -> crédits, historique
#   POST /api/compte/deconnexion, POST /api/compte/supprimer
#   POST /api/achat              {"imports", "cgv": true, "depuis": "site"?, "facturation"?} -> {"url"} page PayPlug, Stripe ou PayPal ("moyen": "paypal")
#   GET  /api/achat/<session>    au retour du paiement : crédits ajoutés ?
#   POST /api/stripe/webhook     notification de Stripe
#   POST /api/payplug/notification  notification de PayPlug (relue chez PayPlug avant tout crédit)
#   GET  /mentions-legales, /confidentialite, /cgv
# Aucune dépendance en dehors de la bibliothèque standard de Python.
import json, math, os, sys, time, traceback
import commun as C
import comptes as K

VERSION = '1.24.0'
# 1.24.0 : drapeau rempli tout seul d'après le pays de connexion, tant que le cycliste n'a rien choisi (/api/pays, cafe.deviner_pays) ; adresse IP jamais gardée
# 1.23.1 : page Circuits Premium au même style que Statistiques et Codes testeurs (visuel seulement) ; onglets aussi sur Circuits Premium, E-mails des courses et Briko-ride café
# 1.23.0 : pages Statistiques et Codes testeurs refaites (habillage.py), pays de connexion dans les statistiques (pays.py, sans garder l'adresse IP)
# 1.22.1 : tous les e-mails viennent de « BRIKO-RIDE ULTRA » (même adresse) ; l'essai et l'aperçu disent quel jour l'e-mail partira (« dans 24 h » semblait faux)
# 1.22.0 : l'organisateur personnalise les e-mails des courses, avec aperçu (/courses-mails, rappels.page_perso) ; contient la 1.21.0
# 1.21.0 : inscrits d'une course prévenus par e-mail et par notification (rappels.py)
# 1.20.1 : 1.20.0 + page de confidentialité complétée pour Strava (la 1.20.0 avait repris l'ancienne)
# 1.20.0 : courses longue distance (raid.py) : parcours ouvert plusieurs mois, balises, traces du jour
# 1.19.1 : listes des circuits, prêts et amis écrites sans jamais passer par un fichier vide (partage._Index)
# 1.19.0 : fichiers .simvelo déposés dans l'appli (administrateur) sur la page Circuits Premium (circuits.ajouter)
# 1.18.0 : dossiers pour classer les circuits Premium (circuits.py) ; contient la 1.17.0
# 1.17.0 : corbeille des parcours supprimés, récupérables 30 jours sur tous les appareils (synchro.py) ; contient la 1.16.0
# 1.16.0 : circuits Premium réservés aux abonnés, dans un dossier à part, fermés tant que Patrick ne les ouvre pas (circuits.py)
# 1.15.1 : alertes de départ notées puis reprises si l'envoi est coupé, sorties reçues et alertes visibles dans /cafe-admin
# 1.15.0 : drapeaux de nationalité à côté des pseudos (courses et café, voir cafe.avec_drapeaux)
# 1.14.1 : page des applis installées sur PC et Mac (Electron, schéma briko:). Toujours acceptée ici, même si SIMVELO_ORIGINES
# ou origines_en_plus sont réglés : ces applis ajoutaient elles-mêmes l'autorisation, mais sans PUT, donc plus aucun envoi
# (code de connexion, synchro, café…) ne passait depuis l'appli 12.18 (« Failed to fetch »).
ORIGINES_APPLIS = ('briko://app',)


def _ip(environ):
    fw = environ.get('HTTP_X_FORWARDED_FOR', '')
    return (fw.split(',')[0].strip() if fw else '') or environ.get('REMOTE_ADDR', '?')


def _cors(environ):
    o = environ.get('HTTP_ORIGIN', '')
    if o and (o in ORIGINES_APPLIS or o in C.ORIGINES or '*' in C.ORIGINES or o in (C.reglages().get('origines_en_plus') or [])):
        return [('Access-Control-Allow-Origin', o), ('Vary', 'Origin'),
                ('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS'),
                ('Access-Control-Allow-Headers', 'Content-Type, X-Nom-Fichier, Authorization'),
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
    compte = None
    import droits
    if droits.exige():     # verrou : compte administrateur, testeur ou avec des imports
        compte = _compte(environ)
        if not compte:
            return _json(start, environ, '401 Unauthorized', {'erreur': 'connectez-vous à votre compte (onglet Réglages) pour convertir un parcours', 'compte_requis': True})
        if droits.droit(compte)['droit'] in ('aucun', 'epuise'):
            return _json(start, environ, '402 Payment Required', {'erreur': 'conversion réservée aux testeurs et aux comptes qui ont des imports : saisissez votre code testeur (onglet Réglages, Mon compte)', 'credits': compte['credits'], 'droit_requis': True})
    travaux = C.tous_les_travaux()
    en_file = sum(1 for _, e in travaux if e['etat'] in ('attente', 'encours'))
    if en_file >= C.FILE_MAX:
        return _json(start, environ, '503 Service Unavailable', {'erreur': 'serveur occupé, réessayez plus tard'})
    if compte:   # client payant : limite par compte (garde-fou), pas par adresse
        du_jour = sum(1 for _, e in travaux if e.get('compte') == compte['id'] and maintenant - e.get('cree', 0) < 86400)
        limite = 4 * C.PAR_IP_JOUR
    else:
        du_jour = sum(1 for _, e in travaux if e.get('ip') == ip and maintenant - e.get('cree', 0) < 86400)
        limite = C.PAR_IP_JOUR
    if du_jour >= limite:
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
    cases = {(round(la * 111.32), round(lo * 111.32 * math.cos(math.radians(la)))) for la, lo, *_ in pts}
    km_uniques = min(km, len(cases) * 0.9)
    estimation = round(4 + 0.22 * km_uniques)
    nom_fichier = (environ.get('HTTP_X_NOM_FICHIER') or '')[:120]
    # Un import par tranche de km_par_import km (50 par défaut), tranche commencée = due. Un même GPX n'est compté
    # qu'une fois par compte (même empreinte que dans le convertisseur Windows).
    autor = None
    if compte:
        import hashlib
        code, autor = droits.ouvrir(compte, hashlib.sha1(data).hexdigest()[:12], nom or nom_fichier, km)
        if 'autorisation' not in autor:
            _effacer(d)
            return _json(start, environ, code, autor)
    C.ecrire_etat(job, dict(etat='attente', cree=maintenant, ip=ip, nom=nom or nom_fichier or 'Parcours',
                            km=round(km, 1), estimation_min=estimation, avancement=0.0, texte='', essais=0, fichiers=[],
                            compte=compte['id'] if compte else None, imports=autor['imports'] if autor else 0,
                            autorisation=autor['autorisation'] if autor else None,
                            synchro=compte['id'] if compte else ((_compte(environ) or {}).get('id') if _jeton(environ) else None)))
    r = {'id': job, 'nom': nom, 'km': round(km, 1), 'estimation_min': estimation}
    if autor:
        r['credits'] = autor['credits']
        r['imports'] = autor['imports']
    return _json(start, environ, '202 Accepted', r)


def _effacer(d):
    import shutil
    shutil.rmtree(d, ignore_errors=True)


def _etat(environ, start, job):
    e = C.lire_etat(job)
    if not e:
        return _json(start, environ, '404 Not Found', {'erreur': 'inconnu ou effacé'})
    r = {k: e.get(k) for k in ('etat', 'nom', 'km', 'estimation_min', 'avancement', 'texte', 'erreur', 'alerte', 'rendu')}
    r['fichiers'] = [dict(n=i, nom=f['nom'], octets=f['octets'], h=f.get('h')) for i, f in enumerate(e.get('fichiers', []))]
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


def _jeton(environ):
    a = environ.get('HTTP_AUTHORIZATION', '')
    return a[7:].strip() if a.lower().startswith('bearer ') else ''


def _compte(environ):
    return K.compte_du_jeton(_jeton(environ))


def _corps_json(environ, maxi=20000):
    try:
        n = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        n = 0
    if n <= 0 or n > maxi:
        return {}
    try:
        o = json.loads(environ['wsgi.input'].read(n).decode('utf-8'))
        return o if isinstance(o, dict) else {}
    except ValueError:
        return {}


def _vue_compte(c):
    return {'email': c['email'], 'credits': c['credits'], 'cgv': bool(c.get('cgv'))}


def _api_compte(environ, start, parts, meth):
    import paiement as P
    if parts == ['api', 'offres']:
        R = C.reglages()
        return _json(start, environ, '200 OK', {'payant': bool(R.get('payant')), 'offres': P.offres(),
                                                'paiement': P.paiement_pret(R), 'prestataire': P.prestataire(R),
                                                'paypal': __import__('paypal').actif(R),
                                                'credits_offerts': int(R.get('credits_offerts') or 0),
                                                'boutique_site': bool(R.get('boutique_site')),
                                                'km_par_import': C.km_par_import(),
                                                'cgv': R['adresse_serveur'] + '/cgv', 'confidentialite': R['adresse_serveur'] + '/confidentialite',
                                                'mentions': R['adresse_serveur'] + '/mentions-legales'})
    if parts == ['api', 'compte', 'code'] and meth == 'POST':
        b = _corps_json(environ)
        email = K.email_valide(b.get('email'))
        if not email:
            return _json(start, environ, '400 Bad Request', {'erreur': 'adresse e-mail invalide'})
        import demo
        if demo.concerne(email):       # compte de démonstration de Google Play : code fixe, aucun e-mail
            err = demo.demander()
            return _json(start, environ, '400 Bad Request', {'erreur': err}) if err else _json(start, environ, '200 OK', {'ok': True})
        code, err = K.demander_code(email, _ip(environ))
        if err:
            return _json(start, environ, '429 Too Many Requests', {'erreur': err})
        try:
            import courriel
            courriel.envoyer_code(email, code, str(b.get('langue') or 'fr')[:2])
        except Exception as ex:
            import sys
            print('envoi du code impossible :', ex, file=sys.stderr)
            return _json(start, environ, '502 Bad Gateway', {'erreur': 'envoi de l\'e-mail impossible pour le moment'})
        try:
            import stats
            stats.alerte_connexion(email, _ip(environ))   # Patrick prévenu (e-mail / téléphone), réglé sur la page Statistiques
        except Exception:
            pass
        return _json(start, environ, '200 OK', {'ok': True})
    if parts == ['api', 'compte', 'connexion'] and meth == 'POST':
        b = _corps_json(environ)
        email = K.email_valide(b.get('email'))
        if not email:
            return _json(start, environ, '400 Bad Request', {'erreur': 'adresse e-mail invalide'})
        import demo
        jeton, r = demo.connecter(b.get('code'), _ip(environ)) if demo.concerne(email) else K.verifier_code(email, str(b.get('code') or ''))
        if not jeton:
            return _json(start, environ, '400 Bad Request', {'erreur': r})
        return _json(start, environ, '200 OK', {'jeton': jeton, 'compte': _vue_compte(r)})

    c = _compte(environ)
    if not c:
        return _json(start, environ, '401 Unauthorized', {'erreur': 'non connecté', 'compte_requis': True})
    if parts == ['api', 'compte'] and meth == 'GET':
        v = _vue_compte(c)
        v['historique'] = K.historique(c['id'])
        return _json(start, environ, '200 OK', v)
    if parts == ['api', 'compte', 'deconnexion'] and meth == 'POST':
        K.deconnecter(_jeton(environ))
        return _json(start, environ, '200 OK', {'ok': True})
    if parts == ['api', 'compte', 'supprimer'] and meth == 'POST':
        K.supprimer(c['id'])
        return _json(start, environ, '200 OK', {'ok': True})
    if parts == ['api', 'compte', 'stats'] and meth == 'GET':   # lien de la page de statistiques, pour l'administrateur seulement
        import courses as Q, stats as T
        if not Q.est_admin(c):
            return _json(start, environ, '403 Forbidden', {'erreur': 'réservé à l\'administrateur'})
        adr = (C.reglages().get('adresse_serveur') or 'https://convertir.briko-bike.com').rstrip('/')
        return _json(start, environ, '200 OK', {'url': f'{adr}/stats?cle={T.cle()}', 'testeurs': f'{adr}/testeurs?cle={T.cle()}', 'mails': f'{adr}/courses-mails?cle={T.cle()}'})
    if parts[:2] == ['api', 'synchro']:
        return _api_synchro(environ, start, parts, meth, c)
    if parts == ['api', 'achat'] and meth == 'POST':
        b = _corps_json(environ)
        if b.get('cgv') is not True:
            return _json(start, environ, '400 Bad Request', {'erreur': 'acceptez les conditions de vente'})
        K.accepter_cgv(c['id'])
        try:
            url = P.creer_session(c, int(b.get('imports') or 0), str(b.get('langue') or 'fr')[:2], b.get('depuis') == 'site',
                                  b.get('facturation'), 'paypal' if b.get('moyen') == 'paypal' else None)
        except (ValueError, RuntimeError) as ex:
            return _json(start, environ, '400 Bad Request', {'erreur': str(ex)})
        return _json(start, environ, '200 OK', {'url': url})
    if len(parts) == 3 and parts[:2] == ['api', 'achat'] and meth == 'GET':
        try:
            paye = P.verifier_session(parts[2], c)
        except (ValueError, RuntimeError) as ex:
            return _json(start, environ, '400 Bad Request', {'erreur': str(ex)})
        return _json(start, environ, '200 OK', {'paye': paye, 'credits': K.lire(c['id'])['credits']})
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})


def _api_conversion(environ, start, parts, meth):
    import droits as D
    c = _compte(environ) if _jeton(environ) else None
    if parts == ['api', 'conversion', 'droit'] and meth == 'GET':
        if _jeton(environ) and not c:
            return _json(start, environ, '401 Unauthorized', {'erreur': 'connexion expirée : reconnectez-vous', 'compte_requis': True})
        return _json(start, environ, '200 OK', D.droit(c))
    if not c:
        return _json(start, environ, '401 Unauthorized', {'erreur': 'connectez-vous à votre compte BRIKO-RIDE', 'compte_requis': True})
    b = _corps_json(environ) if meth == 'POST' else {}
    if parts == ['api', 'testeur'] and meth == 'POST':
        code, obj = D.activer_code(c, b.get('code'))
    elif parts == ['api', 'conversion', 'ouvrir'] and meth == 'POST':
        code, obj = D.ouvrir(c, b.get('cle'), b.get('nom'), b.get('km'))
    elif parts == ['api', 'conversion', 'signer'] and meth == 'POST':
        code, obj = D.signer(c, b.get('autorisation'), b.get('n'), b.get('h'), b.get('km'))
    else:
        code, obj = '404 Not Found', {'erreur': 'introuvable'}
    return _json(start, environ, code, obj)


def _page_testeurs(environ, start, meth):
    import droits as D, stats, secrets
    from urllib.parse import parse_qs, quote
    q = {a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}
    k = q.get('cle') or ''
    if not k or not secrets.compare_digest(k.encode(), stats.cle().encode()):
        return _html(start, '403 Forbidden', '<!doctype html><meta charset="utf-8"><p>Accès refusé.</p>')
    if meth == 'POST':
        try:
            n = int(environ.get('CONTENT_LENGTH') or 0)
        except ValueError:
            n = 0
        info = D.action({a: b[0] for a, b in parse_qs(environ['wsgi.input'].read(min(n, 4000)).decode('utf-8')).items()})
        # redirection : actualiser la page ne recrée pas un code
        start('303 See Other', [('Location', 'testeurs?cle=' + quote(k) + '&info=' + quote(info)), ('Content-Length', '0')])
        return [b'']
    return _html(start, '200 OK', D.page(k, q.get('info', '')[:300]))


def _api_synchro(environ, start, parts, meth, c):
    import synchro as S
    cid = c['id']
    if parts == ['api', 'synchro'] and meth == 'GET':
        return _json(start, environ, '200 OK', S.vue(cid))
    if parts == ['api', 'synchro', 'donnees'] and meth == 'POST':
        corps = _corps_json(environ, S.DONNEES_MAXI * 2 + 1000)
        donnees = corps.get('donnees')
        if donnees is None and isinstance(corps.get('b64'), str):
            # 1.13.1 : réglages envoyés en base64 par l'appli quand le pare-feu de l'hébergeur (ModSecurity)
            # coupe la demande à cause d'un mot de leur contenu (adresse, nom de fichier…)
            import base64
            try:
                donnees = json.loads(base64.b64decode(corps['b64']).decode('utf-8'))
            except ValueError:
                donnees = None
        code, obj = S.fusionner_donnees(cid, donnees)
        return _json(start, environ, code, obj)
    if parts == ['api', 'synchro', 'corbeille'] and meth == 'POST':
        corps = _corps_json(environ, 3_000_000)
        if isinstance(corps.get('b64'), str):   # en base64 : un nom de parcours peut faire réagir le pare-feu de l'hébergeur
            import base64
            try:
                corps = json.loads(base64.b64decode(corps['b64']).decode('utf-8'))
            except ValueError:
                corps = {}
        code, obj = S.action_corbeille(cid, corps if isinstance(corps, dict) else {})
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[2] == 'parcours' and meth == 'POST':
        code, obj = S.recevoir_parcours(cid, parts[3], environ)
        return _json(start, environ, code, obj)
    if len(parts) == 5 and parts[2] == 'parcours' and parts[4] == 'supprimer' and meth == 'POST':
        code, obj = S.supprimer_parcours(cid, parts[3])
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[2] == 'parcours' and meth == 'GET':
        p = S.chemin_parcours(cid, parts[3])
        if not p:
            return _json(start, environ, '404 Not Found', {'erreur': 'parcours absent'})
        start('200 OK', [('Content-Type', 'application/octet-stream'), ('Content-Length', str(os.path.getsize(p))),
                         ('Cache-Control', 'private, max-age=31536000, immutable')] + _cors(environ))
        fh = open(p, 'rb')
        w = environ.get('wsgi.file_wrapper')
        return w(fh, 65536) if w else iter(lambda: fh.read(65536), b'')
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})


def _api_courses(environ, start, parts, meth):
    import courses as Q
    cid = parts[2] if len(parts) >= 3 else None
    # lecture publique
    if parts == ['api', 'courses'] and meth == 'GET':
        return _json(start, environ, '200 OK', Q.liste(_compte(environ) if _jeton(environ) else None))
    if len(parts) == 4 and parts[3] == 'direct' and meth == 'POST':     # le plus fréquent : sans base SQLite
        code, obj = Q.direct(cid, _corps_json(environ, 2000))
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[1] == 'courses' and parts[3] == 'tenues' and meth == 'GET':
        code, obj = Q.tenues_course(cid)
        return _json(start, environ, code, obj)
    if len(parts) == 3 and parts[1] == 'courses' and meth == 'GET':
        code, obj = Q.detail(cid, _compte(environ) if _jeton(environ) else None)
        return _json(start, environ, code, obj)
    c = _compte(environ)
    if not c:
        return _json(start, environ, '401 Unauthorized', {'erreur': 'connectez-vous', 'compte_requis': True})
    if len(parts) == 4 and parts[1] == 'courses' and parts[3] == 'pack' and meth == 'GET':
        # 1.6.0 : le parcours d'une course n'est prêté qu'aux inscrits (et à l'organisateur)
        if not (Q.est_admin(c) or Q.est_inscrit(cid, c['id'])):
            return _json(start, environ, '403 Forbidden', {'erreur': 'inscrivez-vous d\'abord à la course'})
        p = Q.chemin_pack(cid)
        if not p:
            return _json(start, environ, '404 Not Found', {'erreur': 'parcours absent'})
        return _envoyer_fichier(environ, start, p)
    if parts == ['api', 'points'] and meth == 'GET':
        return _json(start, environ, '200 OK', {'points': Q.solde(c['id']), 'historique': Q.historique(c['id']),
                                                'points_par_import': Q.points_par_import(), 'credits': c['credits']})
    if parts == ['api', 'points', 'convertir'] and meth == 'POST':
        code, obj = Q.convertir(c, _corps_json(environ))
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[3] == 'inscription' and meth == 'POST':
        code, obj = Q.inscrire(cid, c, _corps_json(environ))
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[3] == 'desinscription' and meth == 'POST':
        code, obj = Q.desinscrire(cid, c)
        return _json(start, environ, code, obj)
    # organisateur seulement
    if not Q.est_admin(c):
        return _json(start, environ, '403 Forbidden', {'erreur': 'réservé à l\'organisateur'})
    if parts == ['api', 'courses'] and meth == 'POST':
        code, obj = Q.creer(_corps_json(environ))
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[3] == 'pack' and meth == 'POST':
        code, obj = Q.recevoir_pack(cid, environ)
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[3] == 'modifier' and meth == 'POST':
        code, obj = Q.modifier(cid, _corps_json(environ))
        return _json(start, environ, code, obj)
    if len(parts) == 4 and parts[3] == 'annuler' and meth == 'POST':
        code, obj = Q.annuler(cid)
        return _json(start, environ, code, obj)
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})


def _api_rappels(environ, start, parts, meth):
    import rappels as R
    from urllib.parse import parse_qs
    c = _compte(environ)
    if not c:
        return _json(start, environ, '401 Unauthorized', {'erreur': 'connectez-vous', 'compte_requis': True})
    cle = (parse_qs(environ.get('QUERY_STRING', '')).get('cle') or [''])[0]
    if len(parts) == 2 and meth == 'POST':
        R.regler(c['id'], _corps_json(environ, 2000))
    if len(parts) == 2:
        return _json(start, environ, '200 OK', R.lire(c, cle))
    if parts[2:] == ['essai'] and meth == 'POST':
        return _json(start, environ, '200 OK', R.essai(c['id']))
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})


def _envoyer_fichier(environ, start, p):
    start('200 OK', [('Content-Type', 'application/octet-stream'), ('Content-Length', str(os.path.getsize(p))),
                     ('Cache-Control', 'private, no-store')] + _cors(environ))
    fh = open(p, 'rb')
    w = environ.get('wsgi.file_wrapper')
    return w(fh, 65536) if w else iter(lambda: fh.read(65536), b'')


def _api_partage(environ, start, parts, meth):
    import partage as P, courses as Q
    from urllib.parse import parse_qs
    q = {a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}
    if parts[1] == 'pret':
        if len(parts) == 3 and meth == 'GET':
            code, obj = P.info_pret(parts[2])
            return _json(start, environ, code, obj)
        if len(parts) == 4 and parts[3] == 'pack' and meth == 'GET':
            p = P.chemin_pret(parts[2])
            return _envoyer_fichier(environ, start, p) if p else _json(start, environ, '404 Not Found', {'erreur': 'invitation inconnue ou expirée'})
        c = _compte(environ)
        if not c:
            return _json(start, environ, '401 Unauthorized', {'erreur': 'connectez-vous', 'compte_requis': True})
        if len(parts) == 2 and meth == 'POST':
            code, obj = P.creer_pret(c, environ, q)
            return _json(start, environ, code, obj)
        if len(parts) == 4 and parts[3] == 'retirer' and meth == 'POST':
            code, obj = P.retirer_pret(c, parts[2])
            return _json(start, environ, code, obj)
    else:
        if len(parts) == 2 and meth == 'GET':
            code, obj = P.liste_officiels()
            return _json(start, environ, code, obj)
        if len(parts) == 4 and parts[3] == 'pack' and meth == 'GET':
            p = P.chemin_officiel(parts[2])
            return _envoyer_fichier(environ, start, p) if p else _json(start, environ, '404 Not Found', {'erreur': 'parcours inconnu'})
        c = _compte(environ)
        if not Q.est_admin(c):
            return _json(start, environ, '403 Forbidden', {'erreur': 'réservé à l\'organisateur'})
        if len(parts) == 2 and meth == 'POST':
            code, obj = P.ajouter_officiel(environ, q)
            return _json(start, environ, code, obj)
        if len(parts) == 4 and parts[3] == 'retirer' and meth == 'POST':
            code, obj = P.retirer_officiel(parts[2])
            return _json(start, environ, code, obj)
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})


def _api_amis(environ, start, parts, meth):
    import amis as A
    from urllib.parse import parse_qs
    q = {a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}
    if len(parts) == 3 and meth == 'GET':
        code, obj = A.info(parts[2])
        return _json(start, environ, code, obj)
    if len(parts) == 5 and parts[3] == 'pack' and meth == 'GET':
        p = A.chemin_pack(parts[2], parts[4])
        return _envoyer_fichier(environ, start, p) if p else _json(start, environ, '404 Not Found', {'erreur': 'code de partage inconnu ou expiré'})
    c = _compte(environ)
    if not c:
        return _json(start, environ, '401 Unauthorized', {'erreur': 'connectez-vous', 'compte_requis': True})
    if len(parts) == 2 and meth == 'GET':
        code, obj = A.mes_partages(c)
    elif len(parts) == 2 and meth == 'POST':
        code, obj = A.creer(c, q)
    elif len(parts) == 5 and parts[3] == 'pack' and meth == 'POST':
        code, obj = A.recevoir_pack(c, parts[2], parts[4], environ)
    elif len(parts) == 4 and parts[3] == 'recevoir' and meth == 'POST':
        code, obj = A.recevoir_don(c, parts[2])
    elif len(parts) == 4 and parts[3] == 'retirer' and meth == 'POST':
        code, obj = A.retirer(c, parts[2])
    else:
        code, obj = '404 Not Found', {'erreur': 'introuvable'}
    return _json(start, environ, code, obj)


def _api_cafe(environ, start, parts, meth):
    import cafe as F
    from urllib.parse import parse_qs, unquote
    q = {a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}
    c = _compte(environ)
    if not c:
        return _json(start, environ, '401 Unauthorized', {'erreur': 'connectez-vous', 'compte_requis': True})
    r = parts[2:]
    import cafe_social as S
    import courses as Q
    admin = Q.est_admin(c)
    pid = None
    if len(r) >= 2 and r[0] in ('post', 'commentaire'):
        try:
            pid = int(r[1])
        except ValueError:
            pid = None
    if r == ['direct'] and meth == 'GET':
        if not q.get('leger'):
            F.deviner_pays(c, _ip(environ))
        code, obj = F.direct(c, q, admin)
    elif r == ['comptoir'] and meth == 'GET':
        code, obj = S.comptoir(c, q, admin)
    elif pid and r == ['post', r[1]] and meth == 'GET':
        code, obj = S.lire_post(c, pid, admin)
    elif r == ['publier'] and meth == 'POST':
        code, obj = S.publier(c, _corps_json(environ, 20000), admin)
    elif pid and len(r) == 3 and r[0] == 'post' and meth == 'POST' and r[2] in ('modifier', 'bravo', 'commenter', 'effacer'):
        if r[2] == 'modifier':
            code, obj = S.modifier(c, pid, _corps_json(environ, 20000), admin)
        elif r[2] == 'bravo':
            code, obj = S.bravo(c, pid)
        elif r[2] == 'commenter':
            code, obj = S.commenter(c, pid, _corps_json(environ, 6000))
        else:
            code, obj = S.effacer_post(c, pid, admin)
    elif pid and r == ['commentaire', r[1], 'effacer'] and meth == 'POST':
        code, obj = S.effacer_commentaire(c, pid, admin)
    elif r == ['suivre'] and meth == 'POST':
        code, obj = S.suivre(c, _corps_json(environ, 2000))
    elif len(r) == 2 and r[0] == 'profil' and meth == 'GET':
        code, obj = S.profil(c, unquote(r[1]), admin)
    elif r == ['photo'] and meth == 'POST':
        try:
            n = int(environ.get('CONTENT_LENGTH') or 0)
        except ValueError:
            n = 0
        corps = environ['wsgi.input'].read(n) if 0 < n <= S.PHOTO_MAX else b''
        code, obj = S.recevoir_photo(c, corps)
    elif r == ['pseudo'] and meth == 'POST':
        code, obj = F.choisir_pseudo(c, _corps_json(environ, 2000))
        F.deviner_pays(c, _ip(environ))
    elif r == ['pays'] and meth == 'POST':
        code, obj = F.choisir_pays(c, _corps_json(environ, 2000))
        F.deviner_pays(c, _ip(environ))
    elif r[:1] == ['alertes']:   # 1.14.0 : alertes « un copain part rouler »
        import alertes as A
        cx = F.db()
        if r == ['alertes'] and meth == 'GET':
            code, obj = '200 OK', A.lire(cx, c['id'], q.get('cle'))
        elif r == ['alertes', 'abonner'] and meth == 'POST':
            code, obj = A.abonner(cx, c['id'], _corps_json(environ, 4000))
        elif r == ['alertes', 'desabonner'] and meth == 'POST':
            code, obj = A.desabonner(cx, c['id'], _corps_json(environ, 4000))
        elif r == ['alertes', 'copain'] and meth == 'POST':
            code, obj = A.regler_copain(cx, c['id'], _corps_json(environ, 2000))
        elif r == ['alertes', 'essai'] and meth == 'POST':
            code, obj = A.essai(cx, c['id'])
        else:
            code, obj = '404 Not Found', {'erreur': 'inconnu'}
    elif r == ['statut'] and meth == 'POST':
        code, obj = F.statut(c, _corps_json(environ, 40000))
        F.deviner_pays(c, _ip(environ))
    elif len(r) == 2 and r[0] == 'trace' and meth == 'GET':
        code, obj = F.lire_trace(c, unquote(r[1]))
    elif r == ['fin'] and meth == 'POST':
        code, obj = F.fin(c, _corps_json(environ, 2000))
    elif len(r) == 2 and r[0] == 'fil' and meth == 'GET':
        code, obj = F.lire_fil(c, unquote(r[1]), q)
    elif len(r) == 2 and r[0] == 'fil' and meth == 'POST':
        code, obj = F.ecrire_fil(c, unquote(r[1]), _corps_json(environ, 4000))
    elif r == ['copains'] and meth == 'POST':
        code, obj = F.copain(c, _corps_json(environ, 2000))
    elif r == ['copains', 'retirer'] and meth == 'POST':
        code, obj = F.retirer(c, _corps_json(environ, 2000))
    elif r in (['bloquer'], ['debloquer']) and meth == 'POST':
        code, obj = F.bloquer(c, _corps_json(environ, 2000), r[0] == 'bloquer')
    elif r == ['signaler'] and meth == 'POST':
        code, obj = F.signaler(c, _corps_json(environ, 4000))
    else:
        code, obj = '404 Not Found', {'erreur': 'introuvable'}
    if code.startswith('200'):
        obj = F.avec_drapeaux(obj)
    return _json(start, environ, code, obj)


def _api_circuits(environ, start, parts, meth):
    import circuits as X
    if meth in ('GET', 'HEAD') and len(parts) == 5 and parts[3] == 'image':
        p, mime = X.image(parts[2], parts[4])
        if not p:
            return _json(start, environ, '404 Not Found', {'erreur': 'photo absente'})
        with open(p, 'rb') as fh:
            body = fh.read()
        start('200 OK', [('Content-Type', mime), ('Content-Length', str(len(body))), ('Cache-Control', 'public, max-age=31536000, immutable'),
                         ('X-Content-Type-Options', 'nosniff'), ('Access-Control-Allow-Origin', '*')])
        return [body]
    c = _compte(environ) if _jeton(environ) else None
    if meth == 'GET' and len(parts) == 2:
        return _json(start, environ, '200 OK', X.liste(c))
    if meth == 'POST' and len(parts) == 3 and parts[2] in ('ajouter', 'publier'):
        if not X._admin(c):
            return _json(start, environ, '403 Forbidden', {'erreur': 'réservé à l\'administrateur'})
        if parts[2] == 'publier':
            return _json(start, environ, '200 OK', {'publies': X.publier(_corps_json(environ, 20000).get('ids'))})
        from urllib.parse import parse_qs
        return _json(start, environ, *X.ajouter((parse_qs(environ.get('QUERY_STRING', '')).get('dossier') or [''])[0], environ))
    if meth == 'GET' and len(parts) == 5 and parts[3] == 'pack':
        p, refus = X.pack(parts[2], parts[4], c)
        return _envoyer_fichier(environ, start, p) if p else _json(start, environ, *refus)
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})


def _page_circuits(environ, start, meth):
    import circuits as X, stats, secrets
    from urllib.parse import parse_qs, quote
    q = {a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}
    k = q.get('cle') or ''
    if not k or not secrets.compare_digest(k.encode(), stats.cle().encode()):
        return _html(start, '403 Forbidden', '<!doctype html><meta charset="utf-8"><p>Accès refusé.</p>')
    if meth == 'POST' and q.get('a') in ('pack', 'image'):
        code, obj = (X.recevoir_troncon if q['a'] == 'pack' else X.recevoir_image)(q.get('id') or '', environ)
        return _json(start, environ, code, obj)
    if meth == 'POST':
        try:
            n = int(environ.get('CONTENT_LENGTH') or 0)
        except ValueError:
            n = 0
        info, cid = X.action({a: b[0] for a, b in parse_qs(environ['wsgi.input'].read(min(n, 8000)).decode('utf-8')).items()})
        if q.get('a') == 'creer':
            return _json(start, environ, '200 OK', {'id': cid})
        start('303 See Other', [('Location', 'circuits-admin?cle=' + quote(k) + '&info=' + quote(info)), ('Content-Length', '0')])
        return [b'']
    return _html(start, '200 OK', X.page(k, q.get('info', '')[:300]))


def _html(start, code, texte):
    body = texte.encode('utf-8')
    start(code, [('Content-Type', 'text/html; charset=utf-8'), ('Content-Length', str(len(body)))])
    return [body]


def application(environ, start):
    meth = environ.get('REQUEST_METHOD', 'GET')
    path = environ.get('PATH_INFO', '/').rstrip('/') or '/'
    if meth == 'OPTIONS':
        start('204 No Content', _cors(environ))
        return [b'']
    if meth == 'PUT':          # 1.13.6 : la protection de l'hébergeur renvoie un 307 sans CORS aux POST venant d'un navigateur ;
        meth = environ['REQUEST_METHOD'] = 'POST'      # l'appli envoie donc en PUT (annoncé par « put » dans /api/sante), traité comme un POST
    parts = [p for p in path.split('/') if p]
    try:
        if parts == ['api', 'sante']:
            n = sum(1 for _, e in C.tous_les_travaux() if e['etat'] in ('attente', 'encours'))
            import droits
            return _json(start, environ, '200 OK', {'ok': True, 'version': VERSION, 'en_file': n,
                                                    'verrou': droits.exige(), 'verrou_depuis': droits.depuis(),
                                                    'payant': bool(C.reglages().get('payant')),
                                                    'signature': os.path.exists(C.CLE_SIGNATURE),
                                                    'strava': __import__('strava').actif(), 'cafe': True, 'sos': True, 'put': True, 'alertes': True, 'rappels': True})
        if parts == ['api', 'sos'] and meth == 'POST':
            import sos
            code, obj = sos.alerter(_corps_json(environ, 4000), _ip(environ), _compte(environ))
            return _json(start, environ, code, obj)
        if parts[:2] == ['api', 'strava']:
            import strava
            return strava.traiter(environ, start, parts, meth, lambda c, o: _json(start, environ, c, o), _cors(environ))
        if parts == ['api', 'payplug', 'notification'] and meth == 'POST':
            import payplug
            try:
                n = int(environ.get('CONTENT_LENGTH') or 0)
            except ValueError:
                n = 0
            corps = environ['wsgi.input'].read(n) if 0 < n < 1_000_000 else b''
            ok = payplug.notification(corps)
            return _json(start, environ, '200 OK', {'ok': ok})   # toujours 200 : PayPlug n'a rien à refaire
        if parts == ['api', 'stripe', 'webhook'] and meth == 'POST':
            import paiement as P
            try:
                n = int(environ.get('CONTENT_LENGTH') or 0)
            except ValueError:
                n = 0
            corps = environ['wsgi.input'].read(n) if 0 < n < 1_000_000 else b''
            ok = P.webhook(corps, environ.get('HTTP_STRIPE_SIGNATURE', ''))
            return _json(start, environ, '200 OK' if ok else '400 Bad Request', {'ok': ok})
        if parts[:2] in (['api', 'compte'], ['api', 'achat'], ['api', 'synchro']) or parts == ['api', 'offres']:
            return _api_compte(environ, start, parts, meth)
        if parts in (['mentions-legales'], ['confidentialite'], ['cgv']):
            import pages
            return _html(start, '200 OK', {'mentions-legales': pages.mentions, 'confidentialite': pages.confidentialite, 'cgv': pages.cgv}[parts[0]]())
        if parts == ['api', 'pays'] and meth == 'GET':   # 1.24.0 : pays de la connexion, pour le drapeau ; rien n'est enregistré
            import pays
            cc = pays.de_ip(_ip(environ))
            return _json(start, environ, '200 OK', {'pays': '' if cc == pays.INCONNU else cc.lower()})
        if parts == ['api', 'presence'] and meth == 'POST':
            import stats
            code, obj = stats.presence(_corps_json(environ, 1000), _ip(environ))
            return _json(start, environ, code, obj)
        if parts == ['api', 'ouverture'] and meth == 'POST':
            import stats
            code, obj = stats.ouverture(_corps_json(environ, 1000), _ip(environ))
            return _json(start, environ, code, obj)
        if parts[:2] == ['api', 'conversion'] or parts == ['api', 'testeur']:
            return _api_conversion(environ, start, parts, meth)
        if parts == ['testeurs']:
            return _page_testeurs(environ, start, meth)
        if parts == ['circuits-admin']:
            return _page_circuits(environ, start, meth)
        if parts[:2] == ['api', 'circuits']:
            return _api_circuits(environ, start, parts, meth)
        if parts == ['stats']:
            import stats, secrets
            from urllib.parse import parse_qs, quote
            q = parse_qs(environ.get('QUERY_STRING', ''))
            k = (q.get('cle') or [''])[0]
            if meth == 'POST' and k and secrets.compare_digest(k.encode(), stats.cle().encode()):
                try:
                    n = int(environ.get('CONTENT_LENGTH') or 0)
                except ValueError:
                    n = 0
                form = {a: b[0] for a, b in parse_qs(environ['wsgi.input'].read(min(n, 4000)).decode('utf-8')).items()}
                stats.enregistrer_alerte(form)
                start('303 See Other', [('Location', 'stats?cle=' + quote(k) + '&ok=1'), ('Content-Length', '0')])
                return [b'']
            code, texte = stats.page(k, 'Réglages des alertes enregistrés.' if q.get('ok') else '')
            return _html(start, code, texte)
        if parts[:2] == ['api', 'amis']:
            return _api_amis(environ, start, parts, meth)
        if parts[:3] == ['api', 'cafe', 'photo'] and len(parts) == 4 and meth in ('GET', 'HEAD'):
            import cafe_social
            f = cafe_social.chemin_photo(parts[3])
            if not f:
                return _json(start, environ, '404 Not Found', {'erreur': 'photo introuvable'})
            with open(f, 'rb') as fh:
                body = fh.read()
            start('200 OK', [('Content-Type', 'image/jpeg'), ('Cache-Control', 'public, max-age=31536000, immutable'),
                             ('Content-Length', str(len(body))), ('Access-Control-Allow-Origin', '*')])   # image publique (nom secret) : lisible par le partage
            return [body]
        if parts[:2] == ['api', 'cafe']:
            return _api_cafe(environ, start, parts, meth)
        if parts == ['cafe-admin']:
            import stats, secrets, cafe
            from urllib.parse import parse_qs
            k = (parse_qs(environ.get('QUERY_STRING', '')).get('cle') or [''])[0]
            if not k or not secrets.compare_digest(k, stats.cle()):
                return _html(start, '403 Forbidden', '<!doctype html><meta charset="utf-8"><p>Accès refusé.</p>')
            if meth == 'POST':
                try:
                    n = int(environ.get('CONTENT_LENGTH') or 0)
                except ValueError:
                    n = 0
                cafe.moderer({a: b[0] for a, b in parse_qs(environ['wsgi.input'].read(min(n, 4000)).decode('utf-8')).items()})
            code, texte = cafe.page_admin(k)
            return _html(start, code, texte)
        if parts[:2] in (['api', 'pret'], ['api', 'officiels']):
            return _api_partage(environ, start, parts, meth)
        if parts[:2] == ['api', 'raids']:
            import raid
            code, obj = raid.traiter(environ, parts, meth, _compte(environ) if _jeton(environ) else None, lambda n: _corps_json(environ, n))
            return _envoyer_fichier(environ, start, obj) if code == 'fichier' else _json(start, environ, code, obj)
        if parts[:2] == ['api', 'rappels']:
            return _api_rappels(environ, start, parts, meth)
        if parts == ['courses-mails']:
            import rappels, secrets, stats
            from urllib.parse import parse_qs
            q = {a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}
            if not secrets.compare_digest((q.get('cle') or '').encode(), stats.cle().encode()):
                return _html(start, '403 Forbidden', '<!doctype html><meta charset="utf-8"><p>Accès refusé.</p>')
            form = None
            if meth == 'POST':
                try:
                    n = int(environ.get('CONTENT_LENGTH') or 0)
                except ValueError:
                    n = 0
                form = {a: b[0] for a, b in parse_qs(environ['wsgi.input'].read(max(0, min(n, 60000))).decode('utf-8', 'replace')).items()}
            return _html(start, '200 OK', rappels.page_perso(q['cle'], q, form))
        if parts == ['rappels']:
            import rappels
            from urllib.parse import parse_qs
            return _html(start, *rappels.page_stop({a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}, meth == 'POST'))
        if parts[:2] in (['api', 'courses'], ['api', 'points']):
            return _api_courses(environ, start, parts, meth)
        if len(parts) == 3 and parts[:2] == ['api', 'groupe'] and meth == 'POST':
            import groupe
            code, obj = groupe.echanger(parts[2], _corps_json(environ, 2000))
            return _json(start, environ, code, obj)
        if parts == ['api', 'logo'] and meth == 'POST':
            import tenues
            code, obj = tenues.recevoir(environ)
            return _json(start, environ, code, obj)
        if len(parts) == 3 and parts[:2] == ['api', 'logo'] and meth == 'GET':
            import tenues
            p, mime = tenues.chemin(parts[2])
            if not p:
                return _json(start, environ, '404 Not Found', {'erreur': 'logo inconnu'})
            with open(p, 'rb') as fh:
                body = fh.read()
            # image publique : ouverte à toutes les origines (sinon une copie mise en cache par une balise <img>,
            # sans en-tête CORS, bloquerait ensuite le téléchargement par l'appli)
            start('200 OK', [('Content-Type', mime), ('Content-Length', str(len(body))),
                             ('Cache-Control', 'public, max-age=31536000, immutable'), ('Access-Control-Allow-Origin', '*')])
            return [body]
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
    except Exception:
        # 1.13.1 : une erreur imprévue répond quand même avec les en-têtes CORS (sinon le navigateur
        # n'affiche que « Failed to fetch ») et laisse sa trace dans le journal d'erreurs de l'appli Python
        traceback.print_exc(file=sys.stderr)
        return _json(start, environ, '500 Internal Server Error', {'erreur': 'erreur du serveur', 'chemin': path[:80]})
    return _json(start, environ, '404 Not Found', {'erreur': 'introuvable'})
