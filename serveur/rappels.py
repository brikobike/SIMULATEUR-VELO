# Prévenir les inscrits d'une course (serveur 1.21.0, demande de Patrick 2026-12-31 : « par mail, ou popup téléphone »).
# Pour les courses à départ groupé (courses.py) comme pour les longues distances (raid.py) :
#   inscription (e-mail seulement), la veille, une heure avant, et si l'horaire change ou si la course est annulée.
# Et, pour les comptes qui ont coché la case (décochée au départ) : un e-mail quand une nouvelle course est annoncée.
#   GET  /api/rappels?cle=…   mes choix, et cet appareil reçoit-il les notifications ?
#   POST /api/rappels         {courriel, telephone, annonces, langue, fuseau} (seulement ce qui change)
#   POST /api/rappels/essai   notification d'essai sur mes appareils
#   GET/POST /rappels?c=…&s=… page « ne plus recevoir ces e-mails » (lien signé en bas de chaque message)
# Rien n'est envoyé pendant une demande de l'appli : le travailleur (cron, chaque minute) compare les inscrits à ce qu'il leur a déjà
# dit, note ce qui est dû, puis l'envoie. Une coupure ne perd donc rien, et un même rappel n'est jamais noté deux fois.
# 1.22.0 : l'organisateur écrit l'objet et un message pour chaque course (/courses-mails, même clé que /stats), demande de Patrick.
import hashlib, hmac, html, os, secrets, sqlite3, time
import commun as C

BASE = os.path.join(C.DONNEES, 'rappels.db')
JOUR, HEURE = 86400, 3600
DELAI_ANNONCE = 600       # une course annulée dans les 10 min (erreur de saisie) n'est jamais annoncée
PAR_PASSAGE = 40          # messages par minute au plus, pour ménager l'hébergement
ESSAIS = 3
LANGUES = ('fr', 'en', 'de', 'it', 'es')


def db():
    os.makedirs(C.DONNEES, exist_ok=True)
    c = sqlite3.connect(BASE, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.executescript('''
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS choix (compte INTEGER PRIMARY KEY, courriel INTEGER NOT NULL DEFAULT 1, telephone INTEGER NOT NULL DEFAULT 1,
        langue TEXT NOT NULL DEFAULT 'fr', fuseau TEXT NOT NULL DEFAULT 'Europe/Paris',
        annonces REAL);
    CREATE TABLE IF NOT EXISTS suivi (genre TEXT NOT NULL, course TEXT NOT NULL, compte INTEGER NOT NULL, depart REAL NOT NULL,
        PRIMARY KEY (genre, course, compte));
    CREATE TABLE IF NOT EXISTS envois (id INTEGER PRIMARY KEY, genre TEXT NOT NULL, course TEXT NOT NULL, compte INTEGER NOT NULL, quoi TEXT NOT NULL,
        depart REAL NOT NULL, titre TEXT, etat TEXT NOT NULL, essais INTEGER NOT NULL DEFAULT 0, maj REAL NOT NULL, courriel INTEGER, appareils INTEGER,
        erreur TEXT, UNIQUE (genre, course, compte, quoi, depart));
    CREATE TABLE IF NOT EXISTS perso (genre TEXT NOT NULL, course TEXT NOT NULL, quoi TEXT NOT NULL, objet TEXT NOT NULL, message TEXT NOT NULL, maj REAL NOT NULL,
        PRIMARY KEY (genre, course, quoi));
    CREATE TABLE IF NOT EXISTS secret (id INTEGER PRIMARY KEY CHECK (id = 1), cle TEXT NOT NULL);
    ''')
    return c


# ---------------------------------------------------------------- choix de chacun
def _choix(c, cid):
    r = c.execute('SELECT * FROM choix WHERE compte = ?', (cid,)).fetchone()
    return dict(r) if r else {'compte': cid, 'courriel': 1, 'telephone': 1, 'langue': 'fr', 'fuseau': 'Europe/Paris', 'annonces': None}


def _paris(ep):
    """Heure de Paris sans la liste des fuseaux (heure d'été du dernier dimanche de mars au dernier dimanche d'octobre, à 1 h UTC)."""
    from datetime import datetime, timedelta, timezone
    u = datetime.fromtimestamp(ep, timezone.utc)
    bord = lambda m: (lambda d: d - timedelta(days=(d.weekday() + 1) % 7))(datetime(u.year, m, 31, 1, tzinfo=timezone.utc))
    return u + timedelta(hours=2 if bord(3) <= u < bord(10) else 1)


def _zone(nom):
    from zoneinfo import ZoneInfo
    try:
        return ZoneInfo(str(nom))
    except Exception:         # inconnu, ou serveur sans la liste des fuseaux
        return None


def regler(cid, b):
    c = db()
    v = _choix(c, cid)
    for k in ('courriel', 'telephone'):
        if k in b:
            v[k] = 1 if b[k] else 0
    if 'annonces' in b:               # date de l'accord (preuve du consentement) ; None : pas d'accord
        v['annonces'] = (v['annonces'] or time.time()) if b['annonces'] is True else None
    if b.get('langue') in LANGUES:
        v['langue'] = b['langue']
    if isinstance(b.get('fuseau'), str) and len(b['fuseau']) < 60 and _zone(b['fuseau']):
        v['fuseau'] = b['fuseau']
    c.execute('INSERT OR REPLACE INTO choix (compte, courriel, telephone, langue, fuseau, annonces) VALUES (?,?,?,?,?,?)',
              (cid, v['courriel'], v['telephone'], v['langue'], v['fuseau'], v['annonces']))
    return v


def lire(compte, cle=''):
    import alertes, cafe
    v, x = _choix(db(), compte['id']), cafe.db()
    return {'courriel': bool(v['courriel']), 'telephone': bool(v['telephone']), 'annonces': bool(v['annonces']), 'langue': v['langue'], 'fuseau': v['fuseau'], 'email': compte['email'],
            'vapid': alertes.cle_publique(), 'fcm': alertes.fcm_pret(),
            'ici': bool(cle) and x.execute('SELECT 1 FROM alerte_appareils WHERE compte = ? AND cle = ?', (compte['id'], cle)).fetchone() is not None}


def essai(cid):
    import alertes, cafe
    T = TEXTES[_choix(db(), cid)['langue']]
    return {'envoyes': alertes.envoyer(cafe.db(), [cid], {'titre': '🏁 BRIKO-RIDE ULTRA', 'texte': T['essai'], 'url': './?tab=courses',
                                                         'tag': 'course-essai', 'canal': 'courses', 'usage': 'courses'})}


# ---------------------------------------------------------------- textes
TEXTES = {
    'fr': {'annonce': ('Nouvelle course : {t}', 'Une nouvelle course est ouverte aux inscriptions : « {t} ».'), 'stop_annonces': 'Ne plus recevoir les annonces de courses', 'page_annonces': ("Ne plus recevoir d'e-mail quand une nouvelle course est annoncée ?", "C'est fait : vous ne recevrez plus d'annonces de courses. Les rappels des courses où vous êtes inscrit continuent."),
           'jours': 'lundi mardi mercredi jeudi vendredi samedi dimanche', 'mois': 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre',
           'date': '{j} {d} {m} {a} à {h}', 'zone': '{h} (heure de {v})', 'bonjour': 'Bonjour {p},',
           'inscription': ('Inscription enregistrée : {t}', 'Vous êtes inscrit à « {t} », dossard {n}.'),
           'veille': ('C\'est bientôt : {t}', 'Votre course « {t} » part dans {r}.'),
           'heure': ('Départ dans {r} : {t}', 'Votre course « {t} » part dans {r}.'),
           'horaire': ('Nouvel horaire : {t}', 'L\'heure de départ de « {t} » a changé.'),
           'annulee': ('Course annulée : {t}', 'La course « {t} » est annulée.'),
           'depart': 'Départ', 'parcours': 'Parcours', 'min': '{n} min', 'h': '{n} h',
           'course': 'La ligne de départ ouvre 30 minutes avant, dans l\'appli : Ensemble, puis Courses en ligne.',
           'raid': 'Le parcours s\'ouvre à cette heure-là, puis vous roulez quand vous voulez jusqu\'au {f}.',
           'ouvrir': 'Ouvrir BRIKO-RIDE ULTRA', 'stop': 'Ne plus recevoir ces e-mails', 'essai': 'Les rappels de course arrivent bien sur cet appareil.',
           'page': ('Rappels de course', 'Ne plus recevoir d\'e-mails sur les courses auxquelles vous êtes inscrit ?', 'Arrêter ces e-mails',
                    'C\'est fait : vous ne recevrez plus d\'e-mails de rappel. Vous pouvez les réactiver dans l\'appli : Ensemble, Courses en ligne.', 'Lien invalide.')},
    'en': {'annonce': ('New race: {t}', 'A new race is open for registration: “{t}”.'), 'stop_annonces': 'Stop receiving race announcements', 'page_annonces': ('Stop receiving an e-mail when a new race is announced?', 'Done: you will no longer receive race announcements. Reminders for races you registered for continue.'),
           'jours': 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday', 'mois': 'January February March April May June July August September October November December',
           'date': '{j} {d} {m} {a} at {h}', 'zone': '{h} ({v} time)', 'bonjour': 'Hello {p},',
           'inscription': ('You\'re registered: {t}', 'You are registered for “{t}”, bib number {n}.'),
           'veille': ('Coming up: {t}', 'Your race “{t}” starts in {r}.'),
           'heure': ('Starting in {r}: {t}', 'Your race “{t}” starts in {r}.'),
           'horaire': ('New start time: {t}', 'The start time of “{t}” has changed.'),
           'annulee': ('Race cancelled: {t}', 'The race “{t}” has been cancelled.'),
           'depart': 'Start', 'parcours': 'Route', 'min': '{n} min', 'h': '{n} h',
           'course': 'The start line opens 30 minutes earlier, in the app: Together, then Online races.',
           'raid': 'The route opens at that time, then you ride whenever you like until {f}.',
           'ouvrir': 'Open BRIKO-RIDE ULTRA', 'stop': 'Stop receiving these e-mails', 'essai': 'Race reminders reach this device.',
           'page': ('Race reminders', 'Stop receiving e-mails about the races you registered for?', 'Stop these e-mails',
                    'Done: you will no longer receive reminder e-mails. You can turn them back on in the app: Together, Online races.', 'Invalid link.')},
    'de': {'annonce': ('Neues Rennen: {t}', 'Ein neues Rennen ist zur Anmeldung geöffnet: „{t}“.'), 'stop_annonces': 'Keine Rennankündigungen mehr erhalten', 'page_annonces': ('Keine E-Mail mehr erhalten, wenn ein neues Rennen angekündigt wird?', 'Erledigt: Sie erhalten keine Rennankündigungen mehr. Erinnerungen an Ihre angemeldeten Rennen bleiben.'),
           'jours': 'Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag', 'mois': 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember',
           'date': '{j}, {d}. {m} {a} um {h}', 'zone': '{h} (Zeitzone {v})', 'bonjour': 'Hallo {p},',
           'inscription': ('Anmeldung bestätigt: {t}', 'Sie sind für „{t}“ angemeldet, Startnummer {n}.'),
           'veille': ('Bald geht es los: {t}', 'Ihr Rennen „{t}“ startet in {r}.'),
           'heure': ('Start in {r}: {t}', 'Ihr Rennen „{t}“ startet in {r}.'),
           'horaire': ('Neue Startzeit: {t}', 'Die Startzeit von „{t}“ hat sich geändert.'),
           'annulee': ('Rennen abgesagt: {t}', 'Das Rennen „{t}“ wurde abgesagt.'),
           'depart': 'Start', 'parcours': 'Strecke', 'min': '{n} Min.', 'h': '{n} Std.',
           'course': 'Die Startlinie öffnet 30 Minuten vorher in der App: Gemeinsam, dann Online-Rennen.',
           'raid': 'Die Strecke öffnet zu dieser Zeit, danach fahren Sie, wann Sie wollen, bis zum {f}.',
           'ouvrir': 'BRIKO-RIDE ULTRA öffnen', 'stop': 'Diese E-Mails nicht mehr erhalten', 'essai': 'Rennerinnerungen kommen auf diesem Gerät an.',
           'page': ('Rennerinnerungen', 'Keine E-Mails mehr zu Rennen erhalten, für die Sie angemeldet sind?', 'E-Mails beenden',
                    'Erledigt: Sie erhalten keine Erinnerungen mehr per E-Mail. In der App können Sie sie wieder einschalten: Gemeinsam, Online-Rennen.', 'Ungültiger Link.')},
    'it': {'annonce': ('Nuova gara: {t}', 'Una nuova gara è aperta alle iscrizioni: «{t}».'), 'stop_annonces': 'Non ricevere più gli annunci delle gare', 'page_annonces': ("Non ricevere più un'e-mail quando viene annunciata una nuova gara?", 'Fatto: non riceverai più annunci di gare. I promemoria delle gare a cui sei iscritto continuano.'),
           'jours': 'lunedì martedì mercoledì giovedì venerdì sabato domenica', 'mois': 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre',
           'date': '{j} {d} {m} {a} alle {h}', 'zone': '{h} (ora di {v})', 'bonjour': 'Ciao {p},',
           'inscription': ('Iscrizione registrata: {t}', 'Sei iscritto a «{t}», pettorale {n}.'),
           'veille': ('Ci siamo quasi: {t}', 'La tua gara «{t}» parte tra {r}.'),
           'heure': ('Partenza tra {r}: {t}', 'La tua gara «{t}» parte tra {r}.'),
           'horaire': ('Nuovo orario: {t}', 'L\'orario di partenza di «{t}» è cambiato.'),
           'annulee': ('Gara annullata: {t}', 'La gara «{t}» è annullata.'),
           'depart': 'Partenza', 'parcours': 'Percorso', 'min': '{n} min', 'h': '{n} h',
           'course': 'La linea di partenza apre 30 minuti prima, nell\'app: Insieme, poi Gare online.',
           'raid': 'Il percorso si apre a quell\'ora, poi pedali quando vuoi fino al {f}.',
           'ouvrir': 'Apri BRIKO-RIDE ULTRA', 'stop': 'Non ricevere più queste e-mail', 'essai': 'I promemoria delle gare arrivano su questo dispositivo.',
           'page': ('Promemoria delle gare', 'Non ricevere più e-mail sulle gare a cui sei iscritto?', 'Interrompi queste e-mail',
                    'Fatto: non riceverai più e-mail di promemoria. Puoi riattivarle nell\'app: Insieme, Gare online.', 'Link non valido.')},
    'es': {'annonce': ('Nueva carrera: {t}', 'Una nueva carrera está abierta a inscripciones: «{t}».'), 'stop_annonces': 'No recibir más anuncios de carreras', 'page_annonces': ('¿No recibir más un correo cuando se anuncie una nueva carrera?', 'Hecho: ya no recibirás anuncios de carreras. Los avisos de las carreras en las que estás inscrito continúan.'),
           'jours': 'lunes martes miércoles jueves viernes sábado domingo', 'mois': 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre',
           'date': '{j} {d} de {m} de {a} a las {h}', 'zone': '{h} (hora de {v})', 'bonjour': 'Hola {p}:',
           'inscription': ('Inscripción hecha: {t}', 'Estás inscrito en «{t}», dorsal {n}.'),
           'veille': ('Ya falta poco: {t}', 'Tu carrera «{t}» sale dentro de {r}.'),
           'heure': ('Salida dentro de {r}: {t}', 'Tu carrera «{t}» sale dentro de {r}.'),
           'horaire': ('Nuevo horario: {t}', 'La hora de salida de «{t}» ha cambiado.'),
           'annulee': ('Carrera anulada: {t}', 'La carrera «{t}» se ha anulado.'),
           'depart': 'Salida', 'parcours': 'Recorrido', 'min': '{n} min', 'h': '{n} h',
           'course': 'La línea de salida abre 30 minutos antes, en la app: Juntos, luego Carreras en línea.',
           'raid': 'El recorrido se abre a esa hora y luego pedaleas cuando quieras hasta el {f}.',
           'ouvrir': 'Abrir BRIKO-RIDE ULTRA', 'stop': 'No recibir más estos correos', 'essai': 'Los avisos de carrera llegan a este dispositivo.',
           'page': ('Avisos de carrera', '¿No recibir más correos sobre las carreras en las que estás inscrito?', 'Dejar de recibirlos',
                    'Hecho: ya no recibirás correos de aviso. Puedes volver a activarlos en la app: Juntos, Carreras en línea.', 'Enlace no válido.')},
}


def _date(T, ep, fuseau, heure=True):
    from datetime import datetime
    z = _zone(fuseau)
    d = datetime.fromtimestamp(ep, z) if z else _paris(ep)
    x = dict(j=T['jours'].split()[d.weekday()], d=d.day, m=T['mois'].split()[d.month - 1], a=d.year)
    if not heure:
        return '%s %s %s' % (x['d'], x['m'], x['a'])
    ville = fuseau.split('/')[-1].replace('_', ' ') if z else 'Paris'
    return T['zone'].format(h=T['date'].format(h=d.strftime('%H:%M'), **x), v=ville)


def _reste(T, s):
    return T['h'].format(n=round(s / HEURE)) if s > 5400 else T['min'].format(n=max(1, round(s / 60)))


def message(quoi, e, i, v, t, perso=('', '')):
    """(titre court, phrase, texte de l'e-mail, objet de l'e-mail) dans la langue de l'inscrit, à son heure.
    perso : objet et message de l'organisateur ; vides, le texte d'origine. Les informations pratiques et le lien d'arrêt restent toujours."""
    T = TEXTES.get(v['langue']) or TEXTES['fr']
    x = dict(t=e['titre'], n=i['dossard'], r=_reste(T, e['depart'] - t))
    sujet, phrase = (s.format(**x) for s in T[quoi])
    quand, deux = _date(T, e['depart'], v['fuseau']), ' : ' if v['langue'] == 'fr' else ': '
    L = [(T['bonjour'] if i['pseudo'] else T['bonjour'].replace(' {p}', '')).format(p=i['pseudo']), '', phrase, '']
    mots = {'{pseudo}': i['pseudo'] or '', '{course}': e['titre'], '{depart}': quand, '{dossard}': str(i['dossard'] or ''), '{reste}': x['r']}
    objet, ajout = (_mots(s, mots) for s in perso)
    if ajout:
        L += [ajout, '']
    if quoi != 'annulee':
        km = ('%.1f' % (e['m'] / 1000)).removesuffix('.0')
        L += [T['depart'] + deux + quand, '%s%s%s, %s km%s' % (T['parcours'], deux, e['parcours'], km if v['langue'] == 'en' else km.replace('.', ','),
                                                         ', %d m D+' % e['dplus'] if e['dplus'] else ''), '',
              T['raid'].format(f=_date(T, e['fin'], v['fuseau'], False)) if e['genre'] == 'raid' else T['course'], '',
              T['ouvrir'] + deux + _lien_appli(), '']
    L += ['BRIKO-RIDE ULTRA', T['stop_annonces' if quoi == 'annonce' else 'stop'] + deux + lien_stop(i['compte'], quoi == 'annonce'), '']
    return sujet, phrase if quoi == 'annulee' else phrase + ' ' + T['depart'] + deux + quand, '\n'.join(L), ' '.join(objet.split()) or sujet


def _mots(s, mots):
    import re
    return re.sub('|'.join(map(re.escape, mots)), lambda m: mots[m.group()], s)      # en une fois : un pseudo « {course} » reste tel quel


def _perso(c, e, quoi):
    """Objet et message de l'organisateur : ceux de cette course d'abord, puis ceux de toutes les courses ; l'e-mail précis avant « tous ».
    « Tous » ne touche ni au changement d'horaire ni à l'annulation : « rendez-vous demain ! » y serait faux."""
    L = {(r['course'], r['quoi']): (r['objet'], r['message']) for r in
         c.execute("SELECT * FROM perso WHERE (genre = ? AND course = ?) OR (genre = '' AND course = '')", (e['genre'], e['id']))}
    ordre = [L.get((co, q), ('', '')) for co in (e['id'], '') for q in ((quoi,) if quoi in ('horaire', 'annulee') else (quoi, ''))]
    return tuple(next((o[k] for o in ordre if o[k]), '') for k in (0, 1))


def _lien_appli():
    return C.reglages()['adresse_appli'].rstrip('/') + '/?tab=courses'


# ---------------------------------------------------------------- ne plus recevoir les e-mails (sans se connecter)
def _signe(cid):
    c = db()
    c.execute('INSERT OR IGNORE INTO secret VALUES (1, ?)', (secrets.token_hex(32),))
    k = c.execute('SELECT cle FROM secret').fetchone()[0]
    return hmac.new(k.encode(), b'stop:%d' % int(cid), hashlib.sha256).hexdigest()[:32]


def lien_stop(cid, annonces=False):
    return '%s/rappels?c=%d&s=%s%s' % (C.reglages()['adresse_serveur'].rstrip('/'), cid, _signe(cid), '&a=1' if annonces else '')


def page_stop(q, poste):
    """L'ouverture du lien ne change rien (les messageries ouvrent les liens toutes seules) : il faut appuyer sur le bouton."""
    cid, s = q.get('c') or '', q.get('s') or ''
    bon = cid.isdigit() and len(cid) < 12 and hmac.compare_digest(s.encode(), _signe(int(cid)).encode())
    v = _choix(db(), int(cid)) if bon else {'langue': 'fr'}
    P, ann = list(TEXTES[v['langue']]['page']), q.get('a') == '1'
    if ann:
        P[1], P[3] = TEXTES[v['langue']]['page_annonces']
    if bon and poste:
        regler(int(cid), {'annonces' if ann else 'courriel': False})
    corps = P[4] if not bon else P[3] if poste else P[1]
    bouton = '' if poste or not bon else '<form method="post"><button>%s</button></form>' % html.escape(P[2])
    return '200 OK' if bon else '403 Forbidden', (
        '<!doctype html><html lang="%s"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        '<title>%s · BRIKO-RIDE ULTRA</title><style>body{font:17px/1.5 system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 18px;color:#1d2530}'
        'button{font:inherit;font-weight:700;padding:12px 20px;border:0;border-radius:10px;background:#17242b;color:#fff}</style><h1>%s</h1><p>%s</p>%s</html>'
        % (v['langue'], html.escape(P[0]), html.escape(P[0]), html.escape(corps), bouton))


# ---------------------------------------------------------------- ce qui est dû
def _courses(t):
    """Courses à venir (ou annulées avant leur départ) et longues distances pas finies, avec leurs inscrits."""
    import courses, raid
    L = []
    if os.path.exists(courses.BASE):
        c = courses.db()
        for r in c.execute("SELECT * FROM courses WHERE depart > ? AND etat IN ('prevue', 'encours', 'annulee')", (t,)).fetchall():
            L.append(dict(genre='course', id=r['id'], cree=r['cree'], titre=r['titre'], parcours=r['parcours'], m=r['d1'] - r['d0'], dplus=r['denivele'], depart=r['depart'],
                          fin=r['depart'] + r['limite_min'] * 60, annulee=r['etat'] == 'annulee',
                          inscrits={i['compte']: dict(i) for i in c.execute('SELECT compte, pseudo, dossard, inscrit FROM inscrits WHERE course = ?', (r['id'],))}))
    if os.path.exists(raid.BASE):
        c = raid.db()
        for r in c.execute("SELECT * FROM raids WHERE fin > ? AND etat IN ('ouverte', 'annulee')", (t,)).fetchall():
            L.append(dict(genre='raid', id=r['id'], cree=r['cree'], titre=r['titre'], parcours=r['parcours'], m=r['m'], dplus=r['dplus'], depart=r['depart'], fin=r['fin'],
                          annulee=r['etat'] == 'annulee',
                          inscrits={i['compte']: dict(i) for i in c.execute('SELECT compte, pseudo, dossard, inscrit FROM inscrits WHERE raid = ?', (r['id'],))}))
    return L


def _noter(c, e, cid, quoi, t, etat='attente'):
    c.execute('INSERT OR IGNORE INTO envois (genre, course, compte, quoi, depart, titre, etat, maj) VALUES (?,?,?,?,?,?,?,?)',
              (e['genre'], e['id'], cid, quoi, e['depart'], e['titre'], etat, t))


def _prevoir(c, e, t):
    reste = e['depart'] - t
    suivi = {r['compte']: r['depart'] for r in c.execute('SELECT compte, depart FROM suivi WHERE genre = ? AND course = ?', (e['genre'], e['id']))}
    for cid, i in e['inscrits'].items():
        dit = suivi.get(cid)                      # heure de départ que cet inscrit connaît ; 0 : il sait que la course est annulée
        if e['annulee']:
            if dit:
                _noter(c, e, cid, 'annulee', t)
                c.execute('UPDATE suivi SET depart = 0 WHERE genre = ? AND course = ? AND compte = ?', (e['genre'], e['id'], cid))
            continue
        if dit != e['depart']:
            c.execute('INSERT OR REPLACE INTO suivi VALUES (?,?,?,?)', (e['genre'], e['id'], cid, e['depart']))
            # inscrit d'avant la 1.21 (dit absent, inscription ancienne) : suivi à partir de maintenant, sans message en retard
            if dit is None and t - i['inscrit'] < HEURE and (reste > 600 or e['genre'] == 'raid'):
                _noter(c, e, cid, 'inscription', t)
            elif dit is not None and reste > 0:
                _noter(c, e, cid, 'horaire', t)
                if reste <= JOUR:                 # ce message donne déjà l'heure : pas de rappel « la veille » juste derrière
                    _noter(c, e, cid, 'veille', t, 'inutile')
                if reste <= HEURE:
                    _noter(c, e, cid, 'heure', t, 'inutile')
        if 3 * HEURE < reste <= JOUR and i['inscrit'] < e['depart'] - JOUR - 2 * HEURE:
            _noter(c, e, cid, 'veille', t)
        if 300 < reste <= HEURE and i['inscrit'] < e['depart'] - 2 * HEURE:
            _noter(c, e, cid, 'heure', t)


def _annoncer(c, e, t):
    """Nouvelle course : comptes qui ont coché la case avant sa création (les autres la voient dans l'appli) et pas encore inscrits."""
    if e['annulee'] or t < e['cree'] + DELAI_ANNONCE or e['depart'] - t < HEURE:
        return
    for (cid,) in c.execute("SELECT compte FROM choix WHERE annonces < ? AND compte NOT IN (SELECT compte FROM envois WHERE genre = ? AND course = ? AND quoi = 'annonce')",
                            (e['cree'], e['genre'], e['id'])).fetchall():
        _noter(c, e, cid, 'annonce', t, 'inutile' if cid in e['inscrits'] else 'attente')


def _envoyer(c, r, e, i, t):
    import alertes, cafe, comptes, courriel, demo
    v, compte, quoi = _choix(c, r['compte']), comptes.lire(r['compte']), r['quoi']
    if not compte:
        return
    sujet, phrase, texte, objet = message(quoi, e, i, v, t, _perso(c, e, quoi))      # la notification garde le texte d'origine, court
    erreur = None
    if (v['annonces'] if quoi == 'annonce' else v['courriel']) and not r['courriel'] and not demo.concerne(compte['email']):
        try:
            courriel.envoyer(compte['email'], objet, texte, [('List-Unsubscribe', '<%s>' % lien_stop(r['compte'], quoi == 'annonce'))])
            c.execute('UPDATE envois SET courriel = 1 WHERE id = ?', (r['id'],))      # noté tout de suite : un nouvel essai ne l'enverra pas deux fois
        except Exception as x:
            erreur = 'e-mail : %s' % x
    if v['telephone'] and quoi not in ('inscription', 'annonce') and r['appareils'] is None:
        reste = max(60, int(e['depart'] - t))
        n = alertes.envoyer(cafe.db(), [r['compte']], {'titre': '🏁 ' + sujet, 'texte': phrase, 'url': './?tab=courses', 'tag': 'course-' + r['course'], 'canal': 'courses',
                                                       'usage': 'courses', 'ttl': reste if quoi == 'heure' else min(reste, JOUR // 2) if quoi == 'veille' else JOUR})
        c.execute('UPDATE envois SET appareils = ? WHERE id = ?', (n, r['id']))
    if erreur:
        raise RuntimeError(erreur)


def entretien(t=None):
    """Chaque minute (travailleur.py). Rend le nombre de messages traités."""
    t = t or time.time()
    E = {(e['genre'], e['id']): e for e in _courses(t)}
    if not E and not os.path.exists(BASE):
        return 0
    c, n = db(), 0
    for e in E.values():
        c.execute('BEGIN IMMEDIATE')
        try:
            _prevoir(c, e, t)
            _annoncer(c, e, t)
            c.execute('COMMIT')
        except BaseException:
            c.execute('ROLLBACK')
            raise
    dus = c.execute("SELECT * FROM envois WHERE etat = 'attente' OR (etat = 'envoi' AND maj < ?) ORDER BY quoi != 'heure', quoi = 'annonce', depart, id LIMIT ?",
                    (t - 300, PAR_PASSAGE)).fetchall()
    for r in dus:
        # un seul travailleur par message ; « envoi » depuis 5 min = passage coupé par l'hébergeur, repris
        if c.execute("UPDATE envois SET etat = 'envoi', essais = essais + 1, maj = ? WHERE id = ? AND etat = ? AND maj = ?", (t, r['id'], r['etat'], r['maj'])).rowcount != 1:
            continue
        e = E.get((r['genre'], r['course']))
        i = e and e['inscrits'].get(r['compte'])
        if r['quoi'] == 'annonce':
            trop_tard = not e or bool(i) or e['annulee'] or e['depart'] <= t
            i = {'compte': r['compte'], 'pseudo': '', 'dossard': 0}
        else:
            trop_tard = (not i or e['depart'] != r['depart'] or e['annulee'] != (r['quoi'] == 'annulee')
                         or (r['quoi'] in ('veille', 'heure', 'horaire') and e['depart'] <= t))
        etat, erreur = 'perime' if trop_tard else 'fait', None
        if not trop_tard:
            n += 1
            try:
                _envoyer(c, r, e, i, t)
            except Exception as x:
                etat, erreur = 'attente' if r['essais'] + 1 < ESSAIS else 'echec', str(x)[:200]
        c.execute('UPDATE envois SET etat = ?, erreur = ?, maj = ? WHERE id = ?', (etat, erreur, t, r['id']))
    if n == 0 and int(t) % HEURE < 60:       # ménage, une fois par heure au plus
        c.execute('DELETE FROM envois WHERE maj < ? AND depart < ?', (t - 60 * JOUR, t))
        c.execute('DELETE FROM suivi WHERE depart < ? AND genre = ?', (t - 60 * JOUR, 'course'))
    return n


def effacer_compte(cid):
    if os.path.exists(BASE):
        c = db()
        for tab in ('choix', 'suivi', 'envois'):
            c.execute('DELETE FROM %s WHERE compte = ?' % tab, (cid,))


# ---------------------------------------------------------------- page de l'organisateur : personnaliser les e-mails
NOMS = {'inscription': 'Inscription', 'veille': 'La veille', 'heure': 'Une heure avant', 'horaire': 'Horaire changé', 'annulee': 'Annulation', 'annonce': 'Annonce'}
MAX_OBJET, MAX_MESSAGE = 150, 3000


def page_perso(cle, q, form=None):
    """/courses-mails?cle=…&c=genre:course&q=genre d'e-mail. form : ce que l'organisateur envoie ({a: apercu | garder | essai | origine, objet, message})."""
    import base64
    t, c, form, h = time.time(), db(), form or {}, html.escape
    E = {'%s:%s' % (e['genre'], e['id']): e for e in _courses(t) if not e['annulee']}
    vise = q.get('c') if q.get('c') in E else ''
    quoi = q.get('q') if q.get('q') in NOMS else ''
    genre, course = vise.split(':', 1) if vise else ('', '')
    garde = c.execute('SELECT * FROM perso WHERE genre = ? AND course = ? AND quoi = ?', (genre, course, quoi)).fetchone()
    objet, texte, info, a = garde['objet'] if garde else '', garde['message'] if garde else '', '', form.get('a')
    if a in ('apercu', 'garder', 'essai'):
        def lu(k):        # la page envoie le texte en base64 : le pare-feu de l'hébergeur bloque certains textes (liens…)
            try:
                return base64.b64decode(form[k + '64']).decode('utf-8') if form.get(k + '64') else form.get(k, '')
            except ValueError:
                return ''
        objet, texte = ' '.join(lu('objet').split())[:MAX_OBJET], lu('message').replace('\r\n', '\n').strip()[:MAX_MESSAGE]
    if a == 'garder' and (objet or texte):
        c.execute('INSERT OR REPLACE INTO perso VALUES (?,?,?,?,?,?)', (genre, course, quoi, objet, texte, t))
        info = 'Enregistré. Les prochains e-mails partiront avec ce texte.'
    elif a in ('garder', 'origine'):
        c.execute('DELETE FROM perso WHERE genre = ? AND course = ? AND quoi = ?', (genre, course, quoi))
        objet, texte, info = '', '', "Texte d'origine remis."
    # aperçu : comme il partirait, avec un coureur inventé ; un champ vide reprend le réglage plus général, sinon le texte d'origine
    e = E.get(vise) or {'genre': 'course', 'id': '', 'titre': 'Grand Prix du Cap Corse', 'parcours': 'Cap Corse', 'm': 40000, 'dplus': 520, 'depart': t + {'veille': JOUR, 'heure': HEURE}.get(quoi or 'veille', 3 * JOUR), 'fin': t + 4 * JOUR}
    montre = quoi or 'veille'
    c.execute('BEGIN')        # le texte à l'écran, sans l'enregistrer
    try:
        c.execute('DELETE FROM perso WHERE genre = ? AND course = ? AND quoi = ?', (genre, course, quoi))
        c.execute('INSERT INTO perso VALUES (?,?,?,?,?,?)', (genre, course, quoi, objet, texte, t))
        p = _perso(c, e, montre)
    finally:
        c.execute('ROLLBACK')
    quand = e['depart'] - {'veille': JOUR, 'heure': HEURE}.get(montre, 2 * JOUR)
    # vraie course : « dans 24 h » est juste le jour de l'envoi, pas aujourd'hui ; la date d'envoi est donc écrite
    envoi = 'Tel qu\'il partira le %s.' % _date(TEXTES['fr'], quand, 'Europe/Paris') if vise and montre in ('veille', 'heure') and quand > t + 60 else ''
    i = {'compte': 0, 'pseudo': '' if montre == 'annonce' else 'Camille', 'dossard': 12}
    _, _, corps, sujet = message(montre, e, i, {'langue': 'fr', 'fuseau': 'Europe/Paris'}, quand, p)
    moi = next(iter(C.reglages().get('admins') or []), None)
    if a == 'essai':
        try:
            import courriel
            if not moi:
                raise RuntimeError("pas d'adresse d'organisateur dans les réglages du serveur")
            courriel.envoyer(moi, '[Essai] ' + sujet, ('[Essai] %s\n\n' % envoi if envoi else '') + corps)
            info = "E-mail d'essai envoyé à %s seulement. Rien n'est enregistré : touchez « Enregistrer » pour l'utiliser." % moi
        except Exception as x:
            info = "L'e-mail d'essai n'est pas parti : %s" % x
    faits = c.execute("SELECT * FROM perso ORDER BY genre, course, quoi").fetchall()
    nom = lambda r: 'Toutes les courses' if not r['course'] else E['%s:%s' % (r['genre'], r['course'])]['titre'] if '%s:%s' % (r['genre'], r['course']) in E else None
    from urllib.parse import urlencode
    lien = lambda r: 'courses-mails?' + urlencode({'cle': cle, 'c': '%s:%s' % (r['genre'], r['course']) if r['course'] else '', 'q': r['quoi']})
    liste = ''.join('<li><a href="%s">%s · %s</a></li>' % (h(lien(r)), h(nom(r)), NOMS.get(r['quoi'], 'Tous les e-mails')) for r in faits if nom(r))
    opt = lambda v, n, s: '<option value="%s"%s>%s</option>' % (h(v), ' selected' if v == s else '', h(n))
    jour = lambda ep: _date(TEXTES['fr'], ep, 'Europe/Paris', False)
    return f'''<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>E-mails des courses</title>
<style>*{{box-sizing:border-box}}body{{font:16px/1.5 system-ui,sans-serif;max-width:760px;margin:16px auto;padding:0 14px;color:#1d2530}}h1{{font-size:24px;margin:0 0 6px}}h2{{font-size:18px;margin:26px 0 8px}}
label{{display:block;font-weight:600;margin:12px 0}}select,input,textarea{{display:block;width:100%;font:inherit;padding:10px;margin-top:4px;border:1px solid #9aa5af;border-radius:8px;background:#fff;color:inherit}}
textarea{{min-height:150px;resize:vertical}}button{{font:inherit;font-weight:600;padding:10px 16px;margin:4px 6px 4px 0;border:1px solid #17242b;border-radius:8px;background:#fff;color:#17242b}}
button.p{{background:#17242b;color:#fff}}.n{{color:#56616b;font-size:14px}}.i{{background:#e3f4e8;border-radius:8px;padding:10px 12px}}.m{{border:1px solid #c9d1d8;border-radius:10px;overflow:hidden}}
.m b{{display:block;padding:10px 14px;background:#f1f4f6;overflow-wrap:anywhere}}.m div{{padding:14px;white-space:pre-wrap;overflow-wrap:anywhere}}code{{background:#eef1f4;padding:1px 5px;border-radius:4px}}</style>
<h1>✉️ E-mails des courses</h1><p class="n">Écrivez l'objet et votre message. La date, le parcours, le lien de l'appli et le lien pour arrêter les e-mails sont toujours ajoutés.</p>
{'<p class="i" role="status">' + h(info) + '</p>' if info else ''}
<form method="get"><input type="hidden" name="cle" value="{h(cle)}">
<label>Course<select name="c" onchange="this.form.submit()">{opt('', 'Toutes les courses', vise)}{''.join(opt(k, x['titre'] + ' (' + jour(x['depart']) + ')', vise) for k, x in sorted(E.items(), key=lambda y: y[1]['depart']))}</select></label>
<label>E-mail<select name="q" onchange="this.form.submit()">{opt('', "Tous, sauf changement d'horaire et annulation", quoi)}{''.join(opt(k, {'annonce': "Annonce d'une nouvelle course"}.get(k, n), quoi) for k, n in NOMS.items())}</select></label>
<noscript><button>Afficher</button></noscript></form>
<form method="post" id="f"><label>Objet<input name="objet" maxlength="{MAX_OBJET}" value="{h(objet)}" placeholder="Vide : objet d'origine"></label>
<label>Votre message<textarea name="message" maxlength="{MAX_MESSAGE}" placeholder="Vide : pas de message en plus">{h(texte)}</textarea></label>
<p class="n">Mots remplacés pour chaque coureur : <code>{{pseudo}}</code> <code>{{course}}</code> <code>{{depart}}</code> <code>{{dossard}}</code> <code>{{reste}}</code> (temps avant le départ). Votre texte part tel quel, sans traduction, à tous les coureurs.</p>
<button name="a" value="apercu">Voir l'aperçu</button><button name="a" value="essai">M'envoyer un essai</button><button class="p" name="a" value="garder">Enregistrer</button>{'<button name="a" value="origine">Remettre le texte d’origine</button>' if garde and a != 'origine' else ''}</form>
<h2>Aperçu{'' if quoi else ' (exemple : e-mail de la veille)'}</h2>{'<p class="n">' + h(envoi) + '</p>' if envoi else ''}<div class="m"><b>{h(sujet)}</b><div>{h(corps)}</div></div>
{'<h2>Textes personnalisés</h2><ul>' + liste + '</ul>' if liste else ''}
<script>document.getElementById('f').addEventListener('submit',function(){{for(const n of ['objet','message']){{const x=this.elements[n],b=new TextEncoder().encode(x.value);let s='';for(const o of b)s+=String.fromCharCode(o);
const y=document.createElement('input');y.type='hidden';y.name=n+'64';y.value=btoa(s);this.append(y);x.removeAttribute('name')}}}})</script></html>'''


def admin_html(e, jour):
    """Tableau de /cafe-admin : les derniers messages de course."""
    L = []
    if os.path.exists(BASE):
        for r in db().execute("""SELECT titre, quoi, MAX(maj) AS maj, COUNT(*) AS n, SUM(COALESCE(courriel, 0)) AS mails, SUM(COALESCE(appareils, 0)) AS app,
                SUM(etat = 'attente' OR etat = 'envoi') AS reste, MAX(erreur) AS erreur FROM envois WHERE etat NOT IN ('inutile', 'perime')
                GROUP BY genre, course, quoi, depart ORDER BY maj DESC LIMIT 30""").fetchall():
            L.append(f'<tr><td>{jour(r["maj"])}</td><td>{e(r["titre"] or "")}</td><td>{NOMS.get(r["quoi"], "")}</td><td>{r["n"]}</td><td>{r["mails"]}</td><td>{r["app"]}</td>'
                     f'<td>{r["reste"] or ""}</td><td>{e(r["erreur"] or "")}</td></tr>')
    return ('<h2>Messages aux inscrits des courses</h2><table><tr><th>Quand</th><th>Course</th><th>Message</th><th>Inscrits</th><th>E-mails partis</th><th>Appareils prévenus</th>'
            f'<th>En attente</th><th>Problème</th></tr>{"".join(L) or "<tr><td colspan=8>Aucun message.</td></tr>"}</table>')
