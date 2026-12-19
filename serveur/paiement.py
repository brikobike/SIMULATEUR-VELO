# Paiement par page hébergée chez le prestataire (aucune carte ne passe par ce serveur) :
#   - PayPlug (réglage "prestataire": "payplug", clé "payplug_cle_secrete")
#   - Stripe Checkout (réglage "prestataire": "stripe", par défaut si rien n'est choisi)
# Appels HTTPS avec la bibliothèque standard (pas de module à installer).
import hashlib, hmac, json, secrets, time, urllib.error, urllib.parse, urllib.request
import commun as C
import comptes as K

API = 'https://api.stripe.com/v1/'


def _appel(methode, chemin, champs=None):
    cle = C.reglages().get('stripe_cle_secrete') or ''
    if not cle:
        raise RuntimeError('paiement pas encore configuré')
    data = urllib.parse.urlencode(champs or {}).encode() if methode == 'POST' else None
    req = urllib.request.Request(API + chemin, data=data, method=methode,
                                 headers={'Authorization': 'Bearer ' + cle, 'Stripe-Version': '2024-06-20'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode('utf-8'))['error']['message']
        except Exception:
            msg = 'erreur %s' % e.code
        raise RuntimeError('Stripe : ' + msg)


def offres():
    return [dict(imports=int(o['imports']), prix_cts=int(o['prix_cts'])) for o in C.reglages().get('offres', [])]


def prestataire(R=None):
    R = R or C.reglages()
    return 'payplug' if str(R.get('prestataire') or '').lower() == 'payplug' else 'stripe'


def paiement_pret(R=None):
    """Vrai si la clé du prestataire choisi est renseignée."""
    R = R or C.reglages()
    if prestataire(R) == 'payplug':
        import payplug
        return payplug.configure(R)
    return bool(R.get('stripe_cle_secrete'))


def creer_session(compte, imports, langue='fr', site=False, facturation=None, moyen=None):
    """Rend l'adresse de la page de paiement (PayPal si demandé, sinon PayPlug ou Stripe) pour l'offre choisie."""
    if moyen == 'paypal':
        import paypal
        return paypal.creer_commande(compte, imports, langue, site)
    if prestataire() == 'payplug':
        import payplug
        return payplug.creer_paiement(compte, imports, langue, site, facturation)
    o = next((x for x in offres() if x['imports'] == int(imports)), None)
    if not o:
        raise ValueError('offre inconnue')
    R = C.reglages()
    app = R['adresse_appli']
    if site:   # achat fait sur le site de présentation : retour sur sa page d'achat
        app = (R.get('adresse_site') or 'https://briko-ride-ultra.com/').rstrip('/') + '/acheter.html'
    sep = '&' if '?' in app else '?'
    nom = ('%d import GPX' % o['imports']) if o['imports'] == 1 else ('Pack de %d imports GPX' % o['imports'])
    champs = {
        'mode': 'payment',
        'line_items[0][quantity]': 1,
        'line_items[0][price_data][currency]': 'eur',
        'line_items[0][price_data][unit_amount]': o['prix_cts'],
        'line_items[0][price_data][product_data][name]': nom + ' - Simulateur vélo',
        'line_items[0][price_data][product_data][description]': 'Préparation du décor réel d\'un parcours GPX par import (contenu numérique fourni immédiatement).',
        'customer_email': compte['email'],
        'client_reference_id': str(compte['id']),
        'metadata[compte]': str(compte['id']),
        'metadata[imports]': str(o['imports']),
        'success_url': app + sep + 'achat={CHECKOUT_SESSION_ID}',
        'cancel_url': app + sep + 'achat=annule',
        'locale': langue if langue in ('fr', 'en', 'de', 'it', 'es') else 'auto',
        'custom_text[submit][message]': ('En payant, vous demandez l\'accès immédiat aux imports et renoncez à votre droit de '
                                          'rétractation pour ce contenu numérique (conditions de vente : %s/cgv).' % R['adresse_serveur']),
    }
    for i, m in enumerate(R.get('moyens_paiement') or []):   # vide : choix du tableau de bord Stripe
        champs['payment_method_types[%d]' % i] = str(m)
    s = _appel('POST', 'checkout/sessions', champs)
    return s['url']


def _crediter(session):
    """Ajoute les crédits d'une session payée (une seule fois, même si appelé plusieurs fois)."""
    if session.get('payment_status') != 'paid':
        return False
    md = session.get('metadata') or {}
    try:
        cid, n = int(md['compte']), int(md['imports'])
    except (KeyError, ValueError):
        return False
    return K.mouvement(cid, n, 'achat', 'stripe:' + session['id'], session.get('amount_total'))


def verifier_session(session_id, compte):
    """Au retour de la page de paiement : l'appli demande si c'est payé (marche même sans webhook)."""
    if session_id.startswith('pl_'):
        import paypal
        return paypal.verifier(session_id, compte)
    if session_id.startswith('pp_'):
        import payplug
        return payplug.verifier(session_id, compte)
    if not session_id.startswith('cs_') or len(session_id) > 200:
        raise ValueError('session invalide')
    s = _appel('GET', 'checkout/sessions/' + urllib.parse.quote(session_id))
    if str((s.get('metadata') or {}).get('compte')) != str(compte['id']):
        raise ValueError('ce paiement ne correspond pas à ce compte')
    _crediter(s)
    return s.get('payment_status') == 'paid'


def webhook(corps: bytes, entete_signature: str):
    """Notification envoyée par Stripe (checkout.session.completed…). Rend True si acceptée."""
    secret = C.reglages().get('stripe_secret_webhook') or ''
    if not secret:
        return False
    parts = dict(p.split('=', 1) for p in (entete_signature or '').split(',') if '=' in p)
    sigs = [p.split('=', 1)[1] for p in (entete_signature or '').split(',') if p.startswith('v1=')]
    try:
        t = int(parts.get('t', '0'))
    except ValueError:
        return False
    if abs(time.time() - t) > 600:
        return False
    attendu = hmac.new(secret.encode(), str(t).encode() + b'.' + corps, hashlib.sha256).hexdigest()
    if not any(hmac.compare_digest(attendu, s) for s in sigs):
        return False
    ev = json.loads(corps.decode('utf-8'))
    if ev.get('type') in ('checkout.session.completed', 'checkout.session.async_payment_succeeded'):
        _crediter(ev['data']['object'])
    return True
