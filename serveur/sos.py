# Urgence (serveur 1.12.0, demande de Patrick le 2026-12-21) : e-mail automatique au proche quand on appuie sur
# « Alerter maintenant » (surtout sur PC / Mac, qui ne peuvent pas envoyer de SMS). Gratuit, par le courrier de l'hébergeur.
#   POST /api/sos  {"email", "adresse"?, "lat"?, "lon"?, "nom"?, "langue"?}  (Authorization: Bearer <jeton> facultatif)
# Garde-fous contre un usage détourné (envoi de courriels à n'importe qui) : texte fixe, champs courts,
# 3 alertes par heure et 6 par jour pour une même adresse Internet, 4 par jour vers une même adresse e-mail.
# Rien n'est gardé, sauf l'heure et une empreinte (adresse Internet, destinataire) pour ces limites, effacées après 24 h.
import hashlib, json, os, re, time
import commun as C
import courriel

FICHIER = os.path.join(C.DONNEES, 'sos-limites.json')
PAR_IP_HEURE, PAR_IP_JOUR, PAR_DEST_JOUR = 3, 6, 4
MAIL_OK = re.compile(r'^[^\s@<>,;"]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$')

TEXTES = {
    'fr': ('ALERTE BRIKO-RIDE ULTRA : {qui} a besoin d\'aide',
           '{qui} vient d\'appuyer sur le bouton URGENCE pendant sa séance de vélo (home-trainer) et a besoin d\'aide.\n\n',
           'Adresse : {a}\n', 'Position : {u}\n', 'Compte : {c}\n',
           '\nAppelez cette personne tout de suite. Sans réponse, appelez le 112 (ou le 15 en France) et donnez l\'adresse.\n\n'
           'Message automatique envoyé par l\'appli BRIKO-RIDE ULTRA. Vous recevez cet e-mail parce que votre adresse a été '
           'indiquée comme proche à prévenir.\n', 'Un cycliste'),
    'en': ('BRIKO-RIDE ULTRA ALERT: {qui} needs help',
           '{qui} has just pressed the EMERGENCY button during an indoor bike session and needs help.\n\n',
           'Address: {a}\n', 'Position: {u}\n', 'Account: {c}\n',
           '\nCall them right away. If there is no answer, call 112 (999 in the UK) and give the address.\n\n'
           'Automatic message sent by the BRIKO-RIDE ULTRA app. You receive this e-mail because your address was given '
           'as the relative to notify.\n', 'A rider'),
    'de': ('BRIKO-RIDE ULTRA ALARM: {qui} braucht Hilfe',
           '{qui} hat gerade während einer Indoor-Radeinheit den NOTFALL-Knopf gedrückt und braucht Hilfe.\n\n',
           'Adresse: {a}\n', 'Position: {u}\n', 'Konto: {c}\n',
           '\nRufen Sie sofort an. Ohne Antwort die 112 wählen und die Adresse nennen.\n\n'
           'Automatische Nachricht der App BRIKO-RIDE ULTRA. Sie erhalten diese E-Mail, weil Ihre Adresse als zu '
           'benachrichtigender Angehöriger angegeben wurde.\n', 'Ein Radfahrer'),
    'it': ('AVVISO BRIKO-RIDE ULTRA: {qui} ha bisogno di aiuto',
           '{qui} ha appena premuto il pulsante EMERGENZA durante una sessione sui rulli e ha bisogno di aiuto.\n\n',
           'Indirizzo: {a}\n', 'Posizione: {u}\n', 'Account: {c}\n',
           '\nChiama subito questa persona. Se non risponde, chiama il 112 e indica l\'indirizzo.\n\n'
           'Messaggio automatico inviato dall\'app BRIKO-RIDE ULTRA. Ricevi questa e-mail perché il tuo indirizzo è stato '
           'indicato come familiare da avvisare.\n', 'Un ciclista'),
    'es': ('ALERTA BRIKO-RIDE ULTRA: {qui} necesita ayuda',
           '{qui} acaba de pulsar el botón URGENCIA durante una sesión de rodillo y necesita ayuda.\n\n',
           'Dirección: {a}\n', 'Posición: {u}\n', 'Cuenta: {c}\n',
           '\nLlame a esta persona ahora mismo. Si no contesta, llame al 112 y dé la dirección.\n\n'
           'Mensaje automático enviado por la app BRIKO-RIDE ULTRA. Recibe este e-mail porque su dirección se indicó '
           'como familiar a avisar.\n', 'Un ciclista'),
}


def _h(x):
    return hashlib.sha256(('sos:' + x).encode('utf-8')).hexdigest()[:20]


def _propre(v, n):
    return re.sub(r'[\x00-\x1f\x7f]+', ' ', str(v or '')).strip()[:n]


def _limites(ip_h, dest_h):
    """True si l'alerte peut partir (et la compte), False si une limite est atteinte."""
    os.makedirs(C.DONNEES, exist_ok=True)
    t = time.time()
    try:
        with open(FICHIER, encoding='utf-8') as f:
            L = [e for e in json.load(f) if t - e[0] < 86400]
    except (OSError, ValueError):
        L = []
    ip = [e for e in L if e[1] == ip_h]
    if len(ip) >= PAR_IP_JOUR or sum(1 for e in ip if t - e[0] < 3600) >= PAR_IP_HEURE:
        return False
    if sum(1 for e in L if e[2] == dest_h) >= PAR_DEST_JOUR:
        return False
    L.append([t, ip_h, dest_h])
    tmp = FICHIER + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(L, f)
    os.replace(tmp, FICHIER)
    return True


def alerter(o, ip, compte=None):
    """Renvoie (code HTTP, objet JSON)."""
    email = _propre(o.get('email'), 254)
    if not MAIL_OK.match(email):
        return '400 Bad Request', {'erreur': 'adresse e-mail invalide'}
    if not _limites(_h(ip), _h(email.lower())):
        return '429 Too Many Requests', {'erreur': 'trop d\'alertes, réessayez plus tard'}
    sujet, debut, l_adr, l_pos, l_cpt, fin, anonyme = TEXTES.get(o.get('langue'), TEXTES['fr'])
    qui = _propre(o.get('nom'), 40) or anonyme
    corps = debut.format(qui=qui)
    adr = _propre(o.get('adresse'), 200)
    if adr:
        corps += l_adr.format(a=adr)
    try:
        lat, lon = float(o.get('lat')), float(o.get('lon'))
        if -90 <= lat <= 90 and -180 <= lon <= 180:
            corps += l_pos.format(u='https://maps.google.com/?q=%.5f,%.5f' % (lat, lon))
    except (TypeError, ValueError):
        pass
    if compte and compte.get('email'):
        corps += l_cpt.format(c=compte['email'])
    corps += fin
    try:
        courriel.envoyer(email, sujet.format(qui=qui), corps)
    except Exception as e:   # sendmail ou SMTP indisponible : l'appli le dit (WhatsApp / SMS restent)
        return '502 Bad Gateway', {'erreur': 'e-mail non envoyé (%s)' % type(e).__name__}
    return '200 OK', {'ok': True}
