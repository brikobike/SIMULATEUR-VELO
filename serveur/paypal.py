# Paiement par PayPal (API Orders v2), proposé à côté de PayPlug ou de Stripe.
# Réglages : "paypal_actif" (true/false), "paypal_client_id", "paypal_secret", "paypal_mode" ("sandbox" pour essayer, "live").
#
# Déroulé :
#   1. /api/achat {"moyen": "paypal"} -> creer_commande() : crée la commande chez PayPal, garde (ref, id PayPal, compte, imports)
#      dans comptes.db, rend l'adresse de la page PayPal. Le retour se fait sur ...?achat=pl_<ref>.
#   2. Au retour, /api/achat/pl_<ref> -> verifier() : encaisse la commande (capture) chez PayPal et crédite si c'est payé.
#      Si le client ne revient jamais, la commande n'est pas encaissée : il n'est pas débité.
# Le crédit passe par comptes.mouvement() avec la référence « paypal:<id> » : jamais deux fois la même commande.
import base64, json, re, secrets, time, urllib.error, urllib.parse, urllib.request
import commun as C
import comptes as K

API = {'live': 'https://api-m.paypal.com/', 'sandbox': 'https://api-m.sandbox.paypal.com/'}
_jeton = {'cle': None, 'valeur': None, 'fin': 0}


def actif(R=None):
    R = R or C.reglages()
    return bool(R.get('paypal_actif') and R.get('paypal_client_id') and R.get('paypal_secret'))


def _base(R):
    return API.get(str(R.get('paypal_mode') or 'live'), API['live'])


def _http(req):
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode('utf-8') or '{}')
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read().decode('utf-8'))
            msg = ((d.get('details') or [{}])[0].get('issue')) or d.get('message') or d.get('error_description') or ('erreur %s' % e.code)
        except Exception:
            msg = 'erreur %s' % e.code
        raise RuntimeError('PayPal : ' + str(msg))
    except urllib.error.URLError as e:
        raise RuntimeError('PayPal injoignable (%s)' % e.reason)


def _token(R):
    cle = (R.get('paypal_client_id'), R.get('paypal_secret'), _base(R))
    if _jeton['cle'] == cle and _jeton['fin'] > time.time() + 60:
        return _jeton['valeur']
    auth = base64.b64encode(('%s:%s' % (cle[0], cle[1])).encode()).decode()
    req = urllib.request.Request(_base(R) + 'v1/oauth2/token', data=b'grant_type=client_credentials', method='POST',
                                 headers={'Authorization': 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded',
                                          'Accept': 'application/json', 'User-Agent': 'BRIKO-RIDE-ULTRA/1.0 (simvelo-serveur; Python)'})
    d = _http(req)
    _jeton.update(cle=cle, valeur=d['access_token'], fin=time.time() + int(d.get('expires_in') or 300))
    return _jeton['valeur']


def _appel(methode, chemin, corps=None):
    R = C.reglages()
    if not actif(R):
        raise RuntimeError('PayPal pas encore configuré')
    data = json.dumps(corps).encode('utf-8') if corps is not None else (b'' if methode == 'POST' else None)
    h = {'Authorization': 'Bearer ' + _token(R), 'Content-Type': 'application/json', 'Accept': 'application/json',
         'User-Agent': 'BRIKO-RIDE-ULTRA/1.0 (simvelo-serveur; Python)'}
    if methode == 'POST':
        h['PayPal-Request-Id'] = secrets.token_hex(16)
    return _http(urllib.request.Request(_base(R) + chemin, data=data, method=methode, headers=h))


def _table():
    c = K.db()
    c.execute('''CREATE TABLE IF NOT EXISTS paypal (ref TEXT PRIMARY KEY, commande TEXT UNIQUE, compte INTEGER NOT NULL,
                 imports INTEGER NOT NULL, montant_cts INTEGER NOT NULL, quand REAL NOT NULL)''')
    return c


def creer_commande(compte, imports, langue='fr', site=False):
    import paiement as P
    o = next((x for x in P.offres() if x['imports'] == int(imports)), None)
    if not o:
        raise ValueError('offre inconnue')
    R = C.reglages()
    app = R['adresse_appli']
    if site:
        app = (R.get('adresse_site') or 'https://briko-ride-ultra.com/').rstrip('/') + '/acheter.html'
    sep = '&' if '?' in app else '?'
    ref = 'pl_' + secrets.token_urlsafe(18)
    nom = ('%d import GPX' % o['imports']) if o['imports'] == 1 else ('Pack de %d imports GPX' % o['imports'])
    corps = {
        'intent': 'CAPTURE',
        'purchase_units': [{
            'reference_id': ref, 'custom_id': '%s:%s' % (compte['id'], o['imports']),
            'description': nom + ' - BRIKO-RIDE ULTRA',
            'amount': {'currency_code': 'EUR', 'value': '%d.%02d' % divmod(int(o['prix_cts']), 100)},
        }],
        'payment_source': {'paypal': {'experience_context': {
            'brand_name': 'BRIKO-RIDE ULTRA', 'shipping_preference': 'NO_SHIPPING', 'user_action': 'PAY_NOW',
            'locale': {'fr': 'fr-FR', 'en': 'en-GB', 'de': 'de-DE', 'it': 'it-IT', 'es': 'es-ES'}.get(langue, 'fr-FR'),
            'return_url': app + sep + 'achat=' + ref, 'cancel_url': app + sep + 'achat=annule'}}},
    }
    d = _appel('POST', 'v2/checkout/orders', corps)
    url = next((l['href'] for l in d.get('links') or [] if l.get('rel') in ('payer-action', 'approve')), '')
    if not url or not d.get('id'):
        raise RuntimeError('PayPal : réponse inattendue')
    _table().execute('INSERT INTO paypal(ref, commande, compte, imports, montant_cts, quand) VALUES (?,?,?,?,?,?)',
                     (ref, d['id'], int(compte['id']), int(o['imports']), int(o['prix_cts']), time.time()))
    return url


def _payee(d, ligne):
    """Vrai si la commande est encaissée pour le bon montant."""
    if d.get('id') != ligne['commande'] or d.get('status') != 'COMPLETED':
        return False
    total = 0
    for pu in d.get('purchase_units') or []:
        for cap in ((pu.get('payments') or {}).get('captures') or []):
            if cap.get('status') == 'COMPLETED' and (cap.get('amount') or {}).get('currency_code') == 'EUR':
                total += int(round(float(cap['amount']['value']) * 100))
    return total >= int(ligne['montant_cts'])


def verifier(ref, compte):
    if not re.fullmatch(r'pl_[A-Za-z0-9_-]{10,40}', ref or ''):
        raise ValueError('paiement invalide')
    ligne = _table().execute('SELECT * FROM paypal WHERE ref=?', (ref,)).fetchone()
    if not ligne:
        raise ValueError('paiement inconnu')
    if int(ligne['compte']) != int(compte['id']):
        raise ValueError('ce paiement ne correspond pas à ce compte')
    cid = urllib.parse.quote(ligne['commande'])
    d = _appel('GET', 'v2/checkout/orders/' + cid)
    if d.get('status') == 'APPROVED':          # le client a validé chez PayPal : on encaisse
        try:
            d = _appel('POST', 'v2/checkout/orders/' + cid + '/capture')
        except RuntimeError:
            d = _appel('GET', 'v2/checkout/orders/' + cid)
    if not _payee(d, ligne):
        return False
    K.mouvement(int(ligne['compte']), int(ligne['imports']), 'achat', 'paypal:' + ligne['commande'], int(ligne['montant_cts']))
    return True
