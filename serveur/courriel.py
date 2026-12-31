# Envoi du code de connexion par e-mail (sendmail de l'hébergeur, ou SMTP si réglé dans reglages.json).
import smtplib, subprocess
from email.message import EmailMessage
from email.utils import make_msgid, formatdate
import commun as C

TEXTES = {
    'fr': ('Votre code de connexion : {c}', 'Bonjour,\n\nVotre code de connexion au Simulateur vélo : {c}\n\nIl est valable 15 minutes. '
           'Si vous n\'avez rien demandé, ignorez ce message.\n'),
    'en': ('Your sign-in code: {c}', 'Hello,\n\nYour Simulateur vélo sign-in code: {c}\n\nIt is valid for 15 minutes. '
           'If you did not ask for it, just ignore this message.\n'),
    'de': ('Ihr Anmeldecode: {c}', 'Hallo,\n\nIhr Anmeldecode für Simulateur vélo: {c}\n\nEr ist 15 Minuten gültig. '
           'Wenn Sie ihn nicht angefordert haben, ignorieren Sie diese Nachricht.\n'),
    'it': ('Il tuo codice di accesso: {c}', 'Ciao,\n\nIl tuo codice di accesso a Simulateur vélo: {c}\n\nÈ valido 15 minuti. '
           'Se non l\'hai richiesto, ignora questo messaggio.\n'),
    'es': ('Tu código de acceso: {c}', 'Hola,\n\nTu código de acceso a Simulateur vélo: {c}\n\nEs válido durante 15 minutos. '
           'Si no lo has pedido, ignora este mensaje.\n'),
}


def envoyer_code(email, code, langue='fr'):
    sujet, corps = TEXTES.get(langue, TEXTES['fr'])
    envoyer(email, sujet.format(c=code), corps.format(c=code))


def envoyer(email, sujet, texte, entetes=()):
    R = C.reglages()
    m = EmailMessage()
    exp = R.get('mail_expediteur') or ('Simulateur vélo <no-reply@%s>' % R['adresse_serveur'].split('//')[-1].split('/')[0].split('.', 1)[-1])
    m['From'] = exp
    m['To'] = email
    m['Subject'] = sujet
    m['Date'] = formatdate(localtime=True)
    m['Message-ID'] = make_msgid()
    for k, v in entetes:
        m[k] = v
    m.set_content(texte)
    smtp = R.get('smtp') or {}
    if smtp.get('hote'):
        with smtplib.SMTP_SSL(smtp['hote'], int(smtp.get('port', 465)), timeout=30) as s:
            if smtp.get('utilisateur'):
                s.login(smtp['utilisateur'], smtp.get('mot_de_passe', ''))
            s.send_message(m)
    else:
        subprocess.run(['/usr/sbin/sendmail', '-t', '-i'], input=m.as_bytes(), check=True, timeout=30)
