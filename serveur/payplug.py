# Paiement par PayPlug (page de paiement hébergée par PayPlug : aucune carte ne passe par ce serveur).
# API : https://api.payplug.com/v1/payments (version 2019-08-06), bibliothèque standard seulement.
#
# Déroulé :
#   1. /api/achat -> creer_paiement() : crée le paiement chez PayPlug, garde (ref, id PayPlug, compte, imports)
#      dans comptes.db, rend l'adresse de la page PayPlug. Le retour se fait sur ...?achat=pp_<ref>.
#   2. Au retour, /api/achat/pp_<ref> -> verifier() : relit le paiement chez PayPlug et crédite s'il est payé.
#   3. PayPlug prévient aussi le serveur (POST /api/payplug/notification) -> notification() : on ne croit pas
#      le contenu reçu, on relit le paiement chez PayPlug avec la clé secrète avant de créditer.
# Le crédit passe par comptes.mouvement() avec la référence « payplug:<id> » : jamais deux fois le même paiement.
import base64, json, re, secrets, time, urllib.error, urllib.parse, urllib.request
import commun as C
import comptes as K

API = 'https://api.payplug.com/v1/'
OAUTH = 'https://api.payplug.com/oauth2/token'
UA = 'BRIKO-RIDE-ULTRA/1.0 (simvelo-serveur; Python)'   # sans User-Agent explicite, « Python-urllib » peut être refusé (403)


def _detail(e):
    """Texte d'erreur renvoyé par PayPlug (raccourci), pour comprendre un refus."""
    try:
        b = e.read().decode('utf-8', 'replace')
        try:
            d = json.loads(b)
            b = d.get('error_description') or d.get('message') or d.get('error') or b
        except Exception:
            pass
        b = re.sub(r'<[^>]+>', ' ', str(b))
        return re.sub(r'\s+', ' ', b).strip()[:160]
    except Exception:
        return ''
VERSION_API = '2019-08-06'
CHAMPS = ('prenom', 'nom', 'adresse', 'code_postal', 'ville', 'pays')


_jeton = {'cle': None, 'valeur': None, 'fin': 0}


def _bearer(R):
    """Clés OAuth2 (client ID + secret, conseillées par PayPlug) ou ancienne clé secrète sk_..."""
    cid, sec = R.get('payplug_client_id') or '', R.get('payplug_client_secret') or ''
    if cid and sec:
        if _jeton['cle'] == (cid, sec) and _jeton['fin'] > time.time() + 60:
            return _jeton['valeur']
        auth = base64.b64encode(('%s:%s' % (cid, sec)).encode()).decode()
        req = urllib.request.Request(OAUTH, method='POST',
                                     data=urllib.parse.urlencode({'grant_type': 'client_credentials', 'audience': 'https://www.payplug.com'}).encode(),
                                     headers={'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded',
                                              'Accept': 'application/json', 'User-Agent': UA})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                d = json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            d = _detail(e)
            raise RuntimeError('PayPlug : identifiants refusés (erreur %s%s)' % (e.code, ' : ' + d if d else ''))
        except urllib.error.URLError as e:
            raise RuntimeError('PayPlug injoignable (%s)' % e.reason)
        _jeton.update(cle=(cid, sec), valeur=d['access_token'], fin=time.time() + int(d.get('expires_in') or 300))
        return _jeton['valeur']
    return R.get('payplug_cle_secrete') or ''


def configure(R=None):
    R = R or C.reglages()
    return bool((R.get('payplug_client_id') and R.get('payplug_client_secret')) or R.get('payplug_cle_secrete'))


def _appel(methode, chemin, corps=None):
    R = C.reglages()
    if not configure(R):
        raise RuntimeError('paiement pas encore configuré')
    cle = _bearer(R)
    data = json.dumps(corps).encode('utf-8') if corps is not None else None
    req = urllib.request.Request(API + chemin, data=data, method=methode,
                                 headers={'Authorization': 'Bearer ' + cle, 'PayPlug-Version': VERSION_API,
                                          'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        raise RuntimeError('PayPlug : erreur %s%s' % (e.code, (lambda d: ' : ' + d if d else '')(_detail(e))))
    except urllib.error.URLError as e:
        raise RuntimeError('PayPlug injoignable (%s)' % e.reason)


def _table():
    c = K.db()
    c.execute('''CREATE TABLE IF NOT EXISTS payplug (ref TEXT PRIMARY KEY, paiement TEXT UNIQUE, compte INTEGER NOT NULL,
                 imports INTEGER NOT NULL, montant_cts INTEGER NOT NULL, quand REAL NOT NULL)''')
    return c


def _facturation(f, email, langue):
    """Coordonnées demandées par PayPlug (obligatoires pour la sécurité 3-D Secure)."""
    f = f if isinstance(f, dict) else {}
    v = {k: re.sub(r'\s+', ' ', str(f.get(k) or '')).strip()[:100] for k in CHAMPS}
    manque = [k for k in CHAMPS if not v[k]]
    if manque:
        raise ValueError('coordonnées de facturation incomplètes (prénom, nom, adresse, code postal, ville, pays)')
    pays = v['pays'].upper()[:2]
    if not re.fullmatch(r'[A-Z]{2}', pays):
        raise ValueError('pays invalide (code à 2 lettres, ex. FR)')
    b = {'first_name': v['prenom'], 'last_name': v['nom'], 'email': email, 'address1': v['adresse'],
         'postcode': v['code_postal'][:16], 'city': v['ville'], 'country': pays,
         'language': langue if langue in ('fr', 'en', 'it') else 'fr'}
    return b


def creer_paiement(compte, imports, langue='fr', site=False, facturation=None):
    import paiement as P
    o = next((x for x in P.offres() if x['imports'] == int(imports)), None)
    if not o:
        raise ValueError('offre inconnue')
    R = C.reglages()
    if not (site or facturation):
        raise ValueError('achat à faire depuis la page « Acheter » du site (%s)'
                         % ((R.get('adresse_site') or 'https://briko-ride-ultra.com/').rstrip('/') + '/acheter.html'))
    bill = _facturation(facturation, compte['email'], langue)
    ship = dict(bill, delivery_type='DIGITAL_GOODS')
    app = R['adresse_appli']
    if site:
        app = (R.get('adresse_site') or 'https://briko-ride-ultra.com/').rstrip('/') + '/acheter.html'
    sep = '&' if '?' in app else '?'
    ref = 'pp_' + secrets.token_urlsafe(18)
    corps = {
        'amount': int(o['prix_cts']),
        'currency': 'EUR',
        'billing': bill,
        'shipping': ship,
        'hosted_payment': {'return_url': app + sep + 'achat=' + ref, 'cancel_url': app + sep + 'achat=annule'},
        'notification_url': R['adresse_serveur'].rstrip('/') + '/api/payplug/notification',
        'metadata': {'compte': str(compte['id']), 'imports': str(o['imports']), 'ref': ref},
        'save_card': False,
    }
    p = _appel('POST', 'payments', corps)
    url = ((p.get('hosted_payment') or {}).get('payment_url')) or ''
    if not url or not p.get('id'):
        raise RuntimeError('PayPlug : réponse inattendue')
    c = _table()
    c.execute('INSERT INTO payplug(ref, paiement, compte, imports, montant_cts, quand) VALUES (?,?,?,?,?,?)',
              (ref, p['id'], int(compte['id']), int(o['imports']), int(o['prix_cts']), time.time()))
    return url


def _crediter(ligne):
    """Relit le paiement chez PayPlug et ajoute les crédits s'il est payé. Rend True si payé."""
    p = _appel('GET', 'payments/' + urllib.parse.quote(ligne['paiement']))
    if not p.get('is_paid') or p.get('id') != ligne['paiement']:
        return False
    if int(p.get('amount') or 0) < int(ligne['montant_cts']) or str(p.get('currency') or '').upper() != 'EUR':
        return False
    K.mouvement(int(ligne['compte']), int(ligne['imports']), 'achat', 'payplug:' + p['id'], int(p['amount']))
    return True


def verifier(ref, compte):
    if not re.fullmatch(r'pp_[A-Za-z0-9_-]{10,40}', ref or ''):
        raise ValueError('paiement invalide')
    ligne = _table().execute('SELECT * FROM payplug WHERE ref=?', (ref,)).fetchone()
    if not ligne:
        raise ValueError('paiement inconnu')
    if int(ligne['compte']) != int(compte['id']):
        raise ValueError('ce paiement ne correspond pas à ce compte')
    return _crediter(ligne)


def notification(corps: bytes):
    """Appel de PayPlug quand un paiement change. Rend True si un paiement connu a été relu."""
    try:
        pid = str(json.loads(corps.decode('utf-8')).get('id') or '')
    except Exception:
        return False
    if not re.fullmatch(r'pay_[A-Za-z0-9]{3,60}', pid):
        return False
    ligne = _table().execute('SELECT * FROM payplug WHERE paiement=?', (pid,)).fetchone()
    if not ligne:
        return False
    try:
        _crediter(ligne)
    except RuntimeError:
        return False
    return True

