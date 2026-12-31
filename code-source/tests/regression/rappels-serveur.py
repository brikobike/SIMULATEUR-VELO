# Prévenir les inscrits d'une course (rappels.py) : qui reçoit quoi, quand, une seule fois, dans sa langue et à son heure. Aucun vrai envoi.
import io, json, os, sys, tempfile, time
D = tempfile.mkdtemp(); os.environ['SIMVELO_DONNEES'] = D
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../serveur'))
json.dump({'admins': ['patrick@essai.fr']}, open(D + '/reglages.json', 'w'))
import alertes, cafe, comptes, courriel, courses, passenger_wsgi as W, raid, rappels
ko, M, N, panne = 0, [], [], [0]
def ok(n, v, d=''):
    global ko; ko += not v; print(('OK     ' if v else 'ÉCHEC  ') + n, '' if v else d)
def mail(a, s, x, h=()):
    if panne[0]: panne[0] -= 1; raise OSError('sendmail en panne')
    M.append((a.split('@')[0], s, x, dict(h)))
import subprocess; from email import message_from_bytes; from email.header import decode_header, make_header
def expediteur(regl):
    vus, vrai, lire = [], subprocess.run, courriel.C.reglages; courriel.subprocess.run = lambda c, input, **k: vus.append(message_from_bytes(input)); courriel.C.reglages = lambda: {**lire(), 'mail_expediteur': regl}
    try: [courriel.envoyer_code('x@essai.fr', '123456', l) for l in courriel.TEXTES]
    finally: courriel.subprocess.run, courriel.C.reglages = vrai, lire
    return {str(make_header(decode_header(m['From']))) for m in vus}, ' '.join(m.get_payload(decode=True).decode() for m in vus)
for regl in ('', 'Simulateur vélo <no-reply@briko-bike.com>'):
    a, x = expediteur(regl); ok('expéditeur BRIKO-RIDE ULTRA, même adresse (%s)' % (regl or 'réglage vide'), a == {'BRIKO-RIDE ULTRA <no-reply@briko-bike.com>'} and x.count('BRIKO-RIDE ULTRA') == 5 and 'Simulateur' not in x, (a, x))
courriel.envoyer = mail
alertes._envoyer_web = lambda ab, ch: N.append((ab['compte'], ch)) or True
def req(meth, chemin, qui=None, corps=None):
    p, _, q = chemin.partition('?'); b = json.dumps(corps).encode() if corps is not None else b''; R = {}
    env = {'REQUEST_METHOD': meth, 'PATH_INFO': p, 'QUERY_STRING': q, 'CONTENT_LENGTH': str(len(b)), 'wsgi.input': io.BytesIO(b), 'REMOTE_ADDR': '1.1.1.1'}
    if qui: env['HTTP_AUTHORIZATION'] = 'Bearer J' + qui
    r = b''.join(W.application(env, lambda c, h, *a: R.update(c=int(c[:3]))))
    try: return R['c'], json.loads(r)
    except ValueError: return R['c'], r.decode()
t = time.time()
for i, m in enumerate(['patrick', 'anne', 'bob', 'carl', 'dora'], 1):
    comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (?,?,0,?)', (i, m + '@essai.fr', t)); comptes.db().execute('INSERT INTO jetons VALUES (?,?,?,?)', (comptes._h('J' + m), i, t, t))
def passe(x):       # une minute du travailleur à l'heure x ; rend les e-mails et notifications partis
    M.clear(); N.clear(); rappels.entretien(x); return sorted((a, s) for a, s, *_ in M), sorted((c, ch['titre']) for c, ch in N)
def cours(titre, depart): return req('POST', '/api/courses', 'patrick', {'titre': titre, 'depart': depart, 'd0': 0, 'd1': 40000, 'longueur_route': 50000, 'denivele': 520, 'parcours': 'Cap Corse', 'pack': 'corse'})[1]['id']

ok('sans course : rien, pas même une base', passe(t) == ([], []) and not os.path.exists(rappels.BASE))
dep = t + 5 * 86400; A = cours('Grand Prix', dep)
ok('réglages réservés aux connectés', req('GET', '/api/rappels')[0] == 401)
v = req('POST', '/api/rappels', 'bob', {'langue': 'en', 'fuseau': 'America/New_York', 'courriel': True})[1]; ok('langue et fuseau gardés', (v['langue'], v['fuseau'], v['courriel'], v['ici']) == ('en', 'America/New_York', True, False), v)
ok('fuseau ou langue inconnus ignorés', req('POST', '/api/rappels', 'bob', {'langue': 'xx', 'fuseau': '../../etc/passwd'})[1]['fuseau'] == 'America/New_York')
for q in ('anne', 'bob'): req('POST', f'/api/courses/{A}/inscription', q, {'pseudo': q.title()})
AB = lambda q, cle, **k: req('POST', '/api/cafe/alertes/abonner', q, {'genre': 'web', 'abonnement': {'endpoint': cle, 'keys': {'p256dh': 'x', 'auth': 'y'}}, **k})
AB('anne', 'https://push/anne', usage='courses')
r = passe(t); ok('confirmation : un e-mail chacun, dans sa langue, pas de notification', r == ([('anne', 'Inscription enregistrée : Grand Prix'), ('bob', "You're registered: Grand Prix")], []), r)
x = M[0][2]; print('-----\n' + x + '-----'); ok('texte : dossard, heure de Paris, distance, lien de la page Courses, lien d\'arrêt', all(s in x for s in ('dossard 1', '(heure de Paris)', '40 km, 520 m D+', '?tab=courses', '/rappels?c=2&s=')), x)
ok('heure de New York pour Bob', '(New York time)' in M[1][2] and 'Start: ' in M[1][2] and 'List-Unsubscribe' in M[1][3])
ok('jamais deux fois', passe(t + 60) == ([], []))
req('POST', f'/api/courses/{A}/inscription', 'anne', {'pseudo': 'Anne2'}); ok('nouveau passage par l\'inscription (départ, tenue) : pas de second e-mail', passe(t + 120) == ([], []))
ok('deux jours avant : rien', passe(dep - 2 * 86400) == ([], []))
r = passe(dep - 86400 + 30); ok('la veille : e-mail + notification à Anne', r == ([('anne', "C'est bientôt : Grand Prix"), ('bob', 'Coming up: Grand Prix')], [(2, "🏁 C'est bientôt : Grand Prix")]) and 'dans 24 h' in M[0][2], r)
ok('la veille : une seule fois', passe(dep - 86000) == ([], []))
r = passe(dep - 3600 + 20); ok('une heure avant', r[0][0] == ('anne', 'Départ dans 60 min : Grand Prix') and len(r[0]) == 2 and len(r[1]) == 1, r)
ok('le rappel périmé n\'est pas gardé pour un téléphone éteint', N[0][1]['ttl'] <= 3600 and N[0][1]['canal'] == 'courses')
ok('après le départ : rien', passe(dep + 60) == ([], []))
# horaire changé, annulation, désinscription
B = cours('Cotentin', dep); [req('POST', f'/api/courses/{B}/inscription', q, {'pseudo': q}) for q in ('anne', 'bob', 'carl')]; passe(t)
req('POST', f'/api/courses/{B}/modifier', 'patrick', {'depart': dep + 7200}); req('POST', f'/api/courses/{B}/desinscription', 'carl')
r = passe(t + 60); ok('horaire changé : inscrits prévenus, plus le désinscrit', [a for a, _ in r[0]] == ['anne', 'bob'] and r[0][0][1] == 'Nouvel horaire : Cotentin' and len(r[1]) == 1 and passe(t + 120) == ([], []), r)
req('POST', f'/api/courses/{B}/annuler', 'patrick'); r = passe(t + 180); ok('annulation : une fois, puis plus aucun rappel', [s for _, s in r[0]] == ['Course annulée : Cotentin', 'Race cancelled: Cotentin'] and passe(t + 240) == ([], []) and not [s for _, s in passe(dep + 7200 - 3500)[0] if 'Cotentin' in s], r)
# horaire avancé à moins d'une heure : un seul message
C2 = cours('Express', dep); req('POST', f'/api/courses/{C2}/inscription', 'anne', {'pseudo': 'A'}); passe(t); req('POST', f'/api/courses/{C2}/modifier', 'patrick', {'depart': t + 3000})
r = passe(t + 60); ok('avancée à 50 min : nouvel horaire seul, sans rappel en double', [s for _, s in r[0]] == ['Nouvel horaire : Express'] and passe(t + 120) == ([], []), r)
# inscription tardive
E = cours('Demain', t + 5 * 3600); req('POST', f'/api/courses/{E}/inscription', 'carl', {'pseudo': 'C'}); r = passe(t); ok('inscrit 5 h avant : confirmation, pas de « la veille »', r[0] == [('carl', 'Inscription enregistrée : Demain')], r)
r = passe(t + 4 * 3600 + 30); ok('… mais bien « une heure avant »', ('carl', 'Départ dans 60 min : Demain') in r[0], r)
# choix : plus d'e-mail par le lien, plus de notification par l'appli
u = rappels.lien_stop(4).split('briko-bike.com')[1]; c, h = req('GET', u); ok('lien d\'arrêt : ouvrir ne coupe rien', c == 200 and '<button>' in h and req('GET', '/api/rappels', 'carl')[1]['courriel'])
ok('lien falsifié refusé', req('POST', u.replace('c=4', 'c=2'))[0] == 403 and req('GET', '/api/rappels', 'anne')[1]['courriel'])
req('POST', u); req('POST', '/api/rappels', 'anne', {'telephone': False}); F = cours('Choix', dep); [req('POST', f'/api/courses/{F}/inscription', q, {'pseudo': q}) for q in ('anne', 'carl')]; passe(t)
r = passe(dep - 3000); ok('choix respectés (Carl sans e-mail, Anne sans notification)', [a for a, s in r[0] if 'Choix' in s] == ['anne'] and not r[1], r)
# panne, coupure
G = cours('Panne', dep); req('POST', f'/api/courses/{G}/inscription', 'dora', {'pseudo': 'D'}); panne[0] = 1; a = passe(t); b = passe(t + 60); ok('e-mail en panne : réessayé à la minute suivante', a[0] == [] and b[0] == [('dora', 'Inscription enregistrée : Panne')] and passe(t + 120) == ([], []), (a, b))
H = cours('Coupure', dep); req('POST', f'/api/courses/{H}/inscription', 'dora', {'pseudo': 'D'}); panne[0] = 1; passe(t); rappels.db().execute("UPDATE envois SET etat = 'envoi' WHERE titre = 'Coupure'")
ok('passage coupé par l\'hébergeur : repris après 5 min', passe(t + 100)[0] == [] and passe(t + 400)[0] == [('dora', 'Inscription enregistrée : Coupure')])
# course d'avant la mise à jour
I = cours('Ancienne', dep); req('POST', f'/api/courses/{I}/inscription', 'dora', {'pseudo': 'D'}); courses.db().execute('UPDATE inscrits SET inscrit = ? WHERE course = ?', (t - 9 * 86400, I))
ok('inscrit avant la mise à jour : pas de confirmation en retard, mais les rappels', passe(t)[0] == [] and ('dora', "C'est bientôt : Ancienne") in passe(dep - 80000)[0])
# longue distance
c, j = req('POST', '/api/raids', 'patrick', {'titre': 'Tour', 'parcours': 'France', 'depart': dep, 'fin': dep + 90 * 86400, 'troncons': [{'n': 1, 'm0': 0, 'm': 60000, 'dplus': 100}]}); R = j['id']; raid.db().execute("UPDATE raids SET etat = 'ouverte'")
req('POST', f'/api/raids/{R}/inscription', 'dora', {'pseudo': 'D'}); r = passe(t); ok('longue distance : confirmation avec la date de fin', r[0] == [('dora', 'Inscription enregistrée : Tour')] and "jusqu'au" in M[0][2], (r, M and M[0][2]))
ok('longue distance : veille et une heure avant', ('dora', "C'est bientôt : Tour") in passe(dep - 80000)[0] and ('dora', 'Départ dans 55 min : Tour') in passe(dep - 3300)[0])
req('POST', f'/api/raids/{R}/annuler', 'patrick'); ok('longue distance annulée après le départ : prévenus', ('dora', 'Course annulée : Tour') in passe(dep + 86400)[0])
# appareil activé pour les courses seulement
cx = cafe.db(); us = lambda: cx.execute("SELECT cle, usage FROM alerte_appareils WHERE compte = 2").fetchall()
N.clear(); alertes.envoyer(cx, [2], {'titre': 'copain', 'texte': ''}); ok('activé depuis les courses : pas d\'alerte « un copain part rouler »', not N and not alertes.lire(cx, 2, 'https://push/anne')['ici'] and req('GET', '/api/rappels?cle=https://push/anne', 'anne')[1]['ici'])
AB('anne', 'https://push/anne2', ancien='https://push/anne'); ok('adresse d\'envoi changée : usage gardé', [tuple(x) for x in us()] == [('https://push/anne', 'courses'), ('https://push/anne2', 'courses')], [tuple(x) for x in us()])
AB('anne', 'https://push/anne', usage='tout'); AB('anne', 'https://push/anne', usage='courses'); ok('activé au café : tout, et le reste après les courses', dict(map(tuple, us()))['https://push/anne'] == 'tout')
ok('langues : tous les messages se fabriquent', all(rappels.message(q, dict(genre=g, titre='X', parcours='P', m=1000, dplus=0, depart=t + 9000, fin=t + 1e6), dict(dossard=1, pseudo='a', compte=1), dict(langue=l, fuseau=f), t) for q in ('annonce', 'inscription', 'veille', 'heure', 'horaire', 'annulee') for g in ('course', 'raid') for l in rappels.LANGUES for f in ('Europe/Paris', 'Inconnu/X')))
# annonce d'une nouvelle course : seulement les comptes qui ont coché, avant sa création
ann = lambda x: [(a, s) for a, s in passe(x)[0] if s.startswith(('Nouvelle course', 'New race'))]
ok('annonces : décoché au départ', req('GET', '/api/rappels', 'anne')[1]['annonces'] is False)
K1 = cours('Avant accord', dep); [req('POST', '/api/rappels', q, {'annonces': True}) for q in ('anne', 'bob', 'dora')]; time.sleep(.05); ok('courses d\'avant l\'accord : pas annoncées', ann(time.time() + 700) == [])
K2 = cours('Nouveauté', dep); req('POST', f'/api/courses/{K2}/inscription', 'dora', {'pseudo': 'D'}); n = time.time()
ok('annonce retenue 10 min (erreur de saisie)', ann(n + 300) == [])
r = ann(n + 700); ok('annonce : comptes qui ont coché, pas ceux qui sont déjà inscrits, sans notification', r == [('anne', 'Nouvelle course : Nouveauté'), ('bob', 'New race: Nouveauté')] and not N, r)
x = [m for m in M if m[0] == 'anne'][0]; ok('annonce : lien d\'arrêt propre, salutation sans pseudo', '&a=1' in x[2] and '&a=1' in x[3]['List-Unsubscribe'] and x[2].startswith('Bonjour,\n') and ann(n + 800) == [], x[2])
req('POST', f'/api/courses/{K2}/modifier', 'patrick', {'depart': dep + 60}); ok('horaire changé : pas annoncée une seconde fois', ann(n + 900) == [])
u = rappels.lien_stop(2, True).split('briko-bike.com')[1]; h = req('GET', u)[1]; req('POST', u); v = req('GET', '/api/rappels', 'anne')[1]; ok('lien d\'arrêt des annonces : rappels gardés', 'nouvelle course' in h and v['annonces'] is False and v['courriel'] is True, v)
K3 = cours('Erreur', dep); req('POST', f'/api/courses/{K3}/annuler', 'patrick'); ok('course annulée aussitôt : jamais annoncée', ann(time.time() + 700) == [])
from zoneinfo import ZoneInfo; from datetime import datetime
ok('heure de Paris juste même sans liste des fuseaux', all(rappels._paris(x).strftime('%d %H:%M') == datetime.fromtimestamp(x, ZoneInfo('Europe/Paris')).strftime('%d %H:%M') for x in range(1767222000, 1767222000 + 4 * 366 * 86400, 1800)))
ok('page de l\'administrateur', 'Grand Prix' in cafe.page_admin('k')[1])
# 1.22 : textes de l'organisateur
import base64, re, stats; from urllib.parse import urlencode
def form(q, **f):
    b = urlencode(f).encode(); R = {}; env = {'REQUEST_METHOD': 'POST', 'PATH_INFO': '/courses-mails', 'QUERY_STRING': urlencode({'cle': stats.cle(), **q}), 'CONTENT_LENGTH': str(len(b)), 'wsgi.input': io.BytesIO(b), 'REMOTE_ADDR': '1.1.1.1'}
    return b''.join(W.application(env, lambda c, h, *a: R.update(c=c))).decode()
ap = lambda h: h.split('<h2>Aperçu')[1].split('<h2>')[0]
P1 = cours('Perso <1>', dep); P2 = cours('Simple', dep); [req('POST', f'/api/courses/{p}/inscription', 'anne', {'pseudo': '{course}'}) for p in (P1, P2)]; K = {'c': 'course:%s' % P1}; nb = lambda: rappels.db().execute('SELECT COUNT(*) FROM perso').fetchone()[0]
ok('page de l\'organisateur : refusée sans la clé', req('GET', '/courses-mails')[0] == 403 and req('POST', '/courses-mails?cle=x', None, {})[0] == 403)
ok('page : courses à venir proposées, textes échappés', 'Perso &lt;1&gt;' in form(K) and 'Perso <1>' not in form(K) and 'courses-mails?cle=' in stats.page(stats.cle())[1])
h = form(K, a='apercu', objet='Salut {pseudo}', message='Rendez-vous sur {course}\n<b>https://briko-bike.com</b>'); ok('aperçu : mots remplacés, rien d\'enregistré', 'Salut Camille' in ap(h) and 'Rendez-vous sur Perso &lt;1&gt;\n&lt;b&gt;' in ap(h) and '?tab=courses' in ap(h) and nb() == 0, ap(h))
M.clear(); h = form(K, a='essai', objet='Salut', message='m'); ok('essai : à l\'organisateur seulement, rien d\'enregistré', [(m[0], m[1]) for m in M] == [('patrick', '[Essai] Salut')] and nb() == 0 and 'envoyé à patrick@essai.fr' in h, M)
B = lambda x: base64.b64encode(x.encode()).decode()
form(K, a='garder', objet64=B('Bienvenue\nBcc: x@y.fr {pseudo} 🚴'), message64=B('Merci {pseudo}, dossard {dossard} !')); form({'q': 'veille'}, a='garder', objet='', message='À demain, dans {reste}.')
r = passe(t); x = {s: m for _, s, m, _ in M}; ok('objet et message de cette course seulement, sur une ligne, pseudo jamais réinterprété', set(x) == {'Bienvenue Bcc: x@y.fr {course} 🚴', 'Inscription enregistrée : Simple'} and 'Merci {course}, dossard 1 !' in x['Bienvenue Bcc: x@y.fr {course} 🚴'] and all('/rappels?c=2' in m and 'Départ' in m for m in x.values()), x)
passe(dep - 86400 + 30); x = {s: m for _, s, m, _ in M if s.startswith('Bienvenue') or 'Simple' in s}; ok('la course d\'abord, sinon toutes les courses ; notification au texte d\'origine', 'Merci' in x['Bienvenue Bcc: x@y.fr {course} 🚴'] and 'À demain, dans 24 h.' in x["C'est bientôt : Simple"], x)
req('POST', f'/api/courses/{P1}/annuler', 'patrick'); passe(t + 60); ok('annulation : jamais le texte « tous les e-mails »', [(s, 'Merci' in m) for _, s, m, _ in M] == [('Course annulée : Perso <1>', False)], M)
M.clear(); h = form({**K, 'c': 'course:%s' % P2, 'q': 'veille'}, a='essai'); ok('essai d\'une vraie course : jour d\'envoi écrit ; exemple inventé : date de demain', M[0][2].startswith('[Essai] Tel qu\'il partira le ') and 'Tel qu' in h and 'Tel qu' not in form({'q': 'veille'}) and rappels._date(rappels.TEXTES['fr'], time.time() + 86400, 'Europe/Paris')[:-20] in form({'q': 'veille'}), M)
h = form({'q': 'veille'}, a='origine'); ok('texte d\'origine remis', nb() == 1 and 'À demain' not in h, h)
ok('un envoi vide n\'enregistre rien', form({}, a='garder', objet=' ', message='') and nb() == 1 and form({}, a='garder', objet64='@@', message64='é') and nb() == 1)
comptes.supprimer(5); ok('compte supprimé : plus aucune trace', not rappels.db().execute('SELECT 1 FROM envois WHERE compte = 5 UNION SELECT 1 FROM suivi WHERE compte = 5').fetchone())
import travailleur; travailleur.prevenir(); ok('travailleur : rien dans le journal d\'erreurs', not os.path.exists(travailleur.JOURNAL) or 'Traceback' not in open(travailleur.JOURNAL).read())
sys.exit(ko > 0)
