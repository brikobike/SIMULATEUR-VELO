# Envoi du code de connexion par e-mail (sendmail de l'hébergeur, ou SMTP si réglé dans reglages.json).
import smtplib, subprocess
from email.message import EmailMessage
from email.utils import make_msgid, formatdate
import commun as C

NOM = 'BRIKO-RIDE ULTRA'
TEXTES = {
    'fr': ('Votre code de connexion : {c}', 'Bonjour,\n\nVotre code de connexion à BRIKO-RIDE ULTRA : {c}\n\nIl est valable 15 minutes. '
           'Si vous n\'avez rien demandé, ignorez ce message.\n'),
    'en': ('Your sign-in code: {c}', 'Hello,\n\nYour BRIKO-RIDE ULTRA sign-in code: {c}\n\nIt is valid for 15 minutes. '
           'If you did not ask for it, just ignore this message.\n'),
    'de': ('Ihr Anmeldecode: {c}', 'Hallo,\n\nIhr Anmeldecode für BRIKO-RIDE ULTRA: {c}\n\nEr ist 15 Minuten gültig. '
           'Wenn Sie ihn nicht angefordert haben, ignorieren Sie diese Nachricht.\n'),
    'it': ('Il tuo codice di accesso: {c}', 'Ciao,\n\nIl tuo codice di accesso a BRIKO-RIDE ULTRA: {c}\n\nÈ valido 15 minuti. '
           'Se non l\'hai richiesto, ignora questo messaggio.\n'),
    'es': ('Tu código de acceso: {c}', 'Hola,\n\nTu código de acceso a BRIKO-RIDE ULTRA: {c}\n\nEs válido durante 15 minutos. '
           'Si no lo has pedido, ignora este mensaje.\n'),
}


def envoyer_code(email, code, langue='fr'):
    sujet, corps = TEXTES.get(langue, TEXTES['fr'])
    envoyer(email, sujet.format(c=code), corps.format(c=code))


def envoyer(email, sujet, texte, entetes=()):
    R = C.reglages()
    m = EmailMessage()
    # 1.22.1 (Patrick) : nom d'expéditeur BRIKO-RIDE ULTRA, même si l'ancien nom est resté dans reglages.json ; adresse inchangée
    exp = (R.get('mail_expediteur') or '').replace('Simulateur vélo', NOM) or (NOM + ' <no-reply@%s>' % R['adresse_serveur'].split('//')[-1].split('/')[0].split('.', 1)[-1])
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
