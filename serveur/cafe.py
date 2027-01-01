# Briko-ride café (serveur 1.10.0, demande de Patrick le 2026-12-19) : le compagnon téléphone.
#   - un pseudo public par compte (le seul nom que voient les autres, jamais l'e-mail) ;
#   - des copains (demande puis acceptation) ;
#   - « je roule » : pendant une sortie, l'appli qui roule (PC, TV, téléphone) envoie son état toutes les 15 s ;
#     le téléphone du même compte le voit et passe en interface café ; les copains voient qui roule et qui a roulé ;
#   - le fil de la sortie : messages des copains (et du cycliste depuis son téléphone), affichés sur l'écran qui roule ;
#   - signaler, bloquer, et modération par Patrick (/cafe-admin?cle=…, même clé que /stats) : Apple et Google l'exigent.
#
#   GET  /api/cafe/direct?appareil=…   (compte) -> {pseudo, banni, ma_seance, copains, demandes, envoyees, bloques}
#   POST /api/cafe/pseudo        {pseudo, pays?}
#   POST /api/cafe/pays          {pays}             drapeau à côté du pseudo (1.15.0) : code de 2 lettres, '' = aucun
#                                                 'auto' = pays de la connexion (1.24.0)
#   Toutes les réponses : « drapeaux » {pseudo: pays} pour les pseudos cités (avec_drapeaux)
#   POST /api/cafe/statut        {appareil, plateforme, parcours, km, km_total, watts, kmh, fc, lat, lon, dplus, pente, trace?, depuis} -> {messages, trace_ok}
#   POST /api/cafe/fin           {appareil, parcours, km, dplus, duree, watts}
#   GET  /api/cafe/fil/<pseudo|moi>?depuis=id   -> {seance, messages}
#   GET  /api/cafe/trace/<pseudo|moi>          -> {trace: [[lat, lon, km]…]}  tracé du parcours (1.10.1, suivre sur la carte)
#   POST /api/cafe/fil/<pseudo|moi>  {texte}
#   POST /api/cafe/copains       {pseudo}           demande, ou acceptation si l'autre a déjà demandé
#   POST /api/cafe/copains/retirer {pseudo}         retire le copain, ou refuse/annule une demande
#   POST /api/cafe/bloquer       {pseudo}           et /api/cafe/debloquer {pseudo}
#   POST /api/cafe/signaler      {pseudo, message, motif}
# Base SQLite à part (DONNEES/cafe.db) : rien à créer chez l'hébergeur.
import html, os, re, sqlite3, time
import commun as C

BASE = os.path.join(C.DONNEES, 'cafe.db')
PSEUDO_RE = re.compile(r"^[0-9A-Za-zÀ-ÖØ-öø-ÿ][0-9A-Za-zÀ-ÖØ-öø-ÿ _.\-']{1,18}[0-9A-Za-zÀ-ÖØ-öø-ÿ.]$")
EN_ROUTE = 90            # secondes sans nouvelles : la sortie n'est plus « en cours »
NOUVELLE_SEANCE = 1800   # 30 min de silence : la prochaine sortie ouvre un nouveau fil
FIL_GARDE = 2 * 3600     # on peut encore lire et écrire dans le fil 2 h après la fin de la sortie
TEXTE_MAX = 300
COPAINS_MAX = 300
MSG_HEURE = 60           # messages par heure et par auteur


def db():
    os.makedirs(C.DONNEES, exist_ok=True)
    c = sqlite3.connect(BASE, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.executescript('''
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS profils (compte INTEGER PRIMARY KEY, pseudo TEXT NOT NULL UNIQUE COLLATE NOCASE, cree REAL NOT NULL,
        banni INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS liens (a INTEGER NOT NULL, b INTEGER NOT NULL, etat TEXT NOT NULL, quand REAL NOT NULL, PRIMARY KEY (a, b));
    CREATE TABLE IF NOT EXISTS blocages (a INTEGER NOT NULL, b INTEGER NOT NULL, quand REAL NOT NULL, PRIMARY KEY (a, b));
    CREATE TABLE IF NOT EXISTS seances (compte INTEGER PRIMARY KEY, appareil TEXT, plateforme TEXT, debut REAL NOT NULL, vu REAL NOT NULL,
        fini REAL, parcours TEXT, km REAL, km_total REAL, watts INTEGER, kmh REAL, fc INTEGER);
    CREATE TABLE IF NOT EXISTS sorties (id INTEGER PRIMARY KEY, compte INTEGER NOT NULL, quand REAL NOT NULL, parcours TEXT, km REAL,
        dplus INTEGER, duree INTEGER, watts INTEGER);
    CREATE INDEX IF NOT EXISTS sorties_compte ON sorties (compte, quand);
    CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, cycliste INTEGER NOT NULL, debut REAL NOT NULL, auteur INTEGER NOT NULL,
        texte TEXT NOT NULL, quand REAL NOT NULL, efface INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS messages_fil ON messages (cycliste, debut, id);
    CREATE TABLE IF NOT EXISTS signalements (id INTEGER PRIMARY KEY, auteur INTEGER NOT NULL, cible INTEGER NOT NULL, message INTEGER,
        motif TEXT, quand REAL NOT NULL, traite INTEGER NOT NULL DEFAULT 0);
    ''')
    # 1.10.1 : position sur la carte et tracé du parcours (suivre un copain sur la carte, demande Patrick)
    cols = {r[1] for r in c.execute('PRAGMA table_info(seances)').fetchall()}
    # 1.13.2 : D+ fait et pente où roule le cycliste (suivi des copains, demande Patrick)
    for col, typ in (('lat', 'REAL'), ('lon', 'REAL'), ('trace', 'TEXT'), ('dplus', 'REAL'), ('pente', 'REAL')):
        if col not in cols:
            try:
                c.execute(f'ALTER TABLE seances ADD COLUMN {col} {typ}')
            except sqlite3.OperationalError:
                pass
    # 1.15.0 : drapeau de nationalité, choisi par le cycliste (NULL = jamais choisi, '' = aucun)
    if 'pays' not in {r[1] for r in c.execute('PRAGMA table_info(profils)').fetchall()}:
        try:
            c.execute('ALTER TABLE profils ADD COLUMN pays TEXT')
        except sqlite3.OperationalError:
            pass
    # 1.24.0 : pays de la connexion (demande de Patrick, 2027-01-01), montré seulement tant que « pays » est NULL ; l'adresse IP n'est pas gardée
    if 'pays_auto' not in {r[1] for r in c.execute('PRAGMA table_info(profils)').fetchall()}:
        try:
            c.execute('ALTER TABLE profils ADD COLUMN pays_auto TEXT')
        except sqlite3.OperationalError:
            pass
    import alertes   # 1.14.0 : alertes « un copain part rouler »
    alertes.tables(c)
    return c


def _texte(x, n):
    return re.sub(r'[\x00-\x1f\x7f]+', ' ', str(x or '')).strip()[:n]


def _nombre(x, mini, maxi):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return None if v != v else max(mini, min(maxi, v))


def _profil(c, cid):
    r = c.execute('SELECT * FROM profils WHERE compte = ?', (cid,)).fetchone()
    return dict(r) if r else None


def _par_pseudo(c, pseudo):
    r = c.execute('SELECT * FROM profils WHERE pseudo = ? COLLATE NOCASE', (_texte(pseudo, 40),)).fetchone()
    return dict(r) if r else None


def _amis(c, a, b):
    return c.execute("SELECT 1 FROM liens WHERE a = ? AND b = ? AND etat = 'ami'", (a, b)).fetchone() is not None


def _bloque(c, a, b):
    """Vrai si l'un des deux a bloqué l'autre."""
    return c.execute('SELECT 1 FROM blocages WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', (a, b, b, a)).fetchone() is not None


def _en_cours(s, t):
    return bool(s) and not s['fini'] and t - s['vu'] < EN_ROUTE


def _vue_seance(s, t):
    if not s:
        return None
    return {'plateforme': s['plateforme'], 'appareil': s['appareil'], 'parcours': s['parcours'], 'km': s['km'], 'km_total': s['km_total'],
            'watts': s['watts'], 'kmh': s['kmh'], 'fc': s['fc'], 'depuis_min': round((t - s['debut']) / 60),
            'en_cours': _en_cours(s, t), 'il_y_a_s': round(t - s['vu']), 'debut': s['debut'],
            'lat': s.get('lat'), 'lon': s.get('lon'), 'carte': bool(s.get('trace')), 'dplus': s.get('dplus'), 'pente': s.get('pente')}


def _seance(c, cid):
    r = c.execute('SELECT * FROM seances WHERE compte = ?', (cid,)).fetchone()
    return dict(r) if r else None


def _fil_ouvert(s, t):
    """La séance dont on peut lire/écrire le fil : en cours, ou finie depuis moins de 2 h."""
    if not s:
        return False
    fin = s['fini'] or s['vu']
    return _en_cours(s, t) or t - fin < FIL_GARDE


def _messages(c, s, depuis=0, limite=60):
    rows = c.execute('''SELECT m.id, m.texte, m.quand, m.auteur, p.pseudo FROM messages m LEFT JOIN profils p ON p.compte = m.auteur
                        WHERE m.cycliste = ? AND m.debut = ? AND m.id > ? AND m.efface = 0 ORDER BY m.id DESC LIMIT ?''',
                     (s['compte'], s['debut'], int(depuis or 0), limite)).fetchall()
    return [{'id': r['id'], 'texte': r['texte'], 'quand': r['quand'], 'de': r['pseudo'] or '?', 'moi': r['auteur'] == s['compte']}
            for r in reversed(rows)]


# ---------------- appels de l'appli ----------------

def direct(compte, q, admin=False):
    import cafe_social
    cid, t = compte['id'], time.time()
    c = db()
    p = _profil(c, cid)
    s = _seance(c, cid)
    mine = None
    if s and _fil_ouvert(s, t):
        mine = _vue_seance(s, t)
        mine['ici'] = bool(q.get('appareil')) and s['appareil'] == q.get('appareil')
    if q.get('leger'):   # l'appli regarde seulement si une sortie roule sur un autre écran du compte, et combien de copains roulent
        n = 0
        for r in c.execute("SELECT s.vu, s.fini FROM liens l JOIN seances s ON s.compte = l.b JOIN profils p ON p.compte = l.b "
                           "WHERE l.a = ? AND l.etat = 'ami' AND p.banni = 0", (cid,)).fetchall():
            n += 1 if not r['fini'] and t - r['vu'] < EN_ROUTE else 0
        return '200 OK', {'ma_seance': mine, 'copains_en_route': n, 'comptoir': cafe_social.nouveautes(cafe_social.db(), cid) if p else 0}
    copains = []
    for r in c.execute("""SELECT p.compte, p.pseudo FROM liens l JOIN profils p ON p.compte = l.b
                          WHERE l.a = ? AND l.etat = 'ami' AND p.banni = 0 ORDER BY p.pseudo COLLATE NOCASE""", (cid,)).fetchall():
        sc = _seance(c, r['compte'])
        der = c.execute('SELECT quand, parcours, km, dplus, duree, watts FROM sorties WHERE compte = ? ORDER BY quand DESC LIMIT 1',
                        (r['compte'],)).fetchone()
        copains.append({'pseudo': r['pseudo'], 'seance': _vue_seance(sc, t) if sc and _fil_ouvert(sc, t) else None,
                        'derniere': dict(der) if der else None})
    copains.sort(key=lambda x: (not (x['seance'] and x['seance']['en_cours']), -((x['derniere'] or {}).get('quand') or 0)))
    demandes = [r[0] for r in c.execute("""SELECT p.pseudo FROM liens l JOIN profils p ON p.compte = l.a
                                            WHERE l.b = ? AND l.etat = 'demande' AND p.banni = 0""", (cid,)).fetchall()]
    envoyees = [r[0] for r in c.execute("""SELECT p.pseudo FROM liens l JOIN profils p ON p.compte = l.b
                                            WHERE l.a = ? AND l.etat = 'demande'""", (cid,)).fetchall()]
    bloques = [r[0] for r in c.execute('SELECT p.pseudo FROM blocages b JOIN profils p ON p.compte = b.b WHERE b.a = ?', (cid,)).fetchall()]
    sorties = [dict(r) for r in c.execute('SELECT quand, parcours, km, dplus, duree, watts FROM sorties WHERE compte = ? ORDER BY quand DESC LIMIT 10',
                                          (cid,)).fetchall()]
    return '200 OK', {'pseudo': p['pseudo'] if p else None, 'pays': p['pays'] if p else None, 'pays_auto': p['pays_auto'] if p else None, 'banni': bool(p and p['banni']), 'ma_seance': mine, 'copains': copains,
                      'demandes': demandes, 'envoyees': envoyees, 'bloques': bloques, 'mes_sorties': sorties,
                      'admin': admin, 'comptoir': cafe_social.nouveautes(cafe_social.db(), cid) if p else 0}


def choisir_pseudo(compte, corps):
    ps = _texte(corps.get('pseudo'), 40)
    if not PSEUDO_RE.match(ps):
        return '400 Bad Request', {'erreur': 'pseudo de 3 à 20 caractères (lettres, chiffres, espace, - _ .)'}
    c = db()
    autre = _par_pseudo(c, ps)
    if autre and autre['compte'] != compte['id']:
        return '409 Conflict', {'erreur': 'ce pseudo est déjà pris'}
    if _profil(c, compte['id']):
        c.execute('UPDATE profils SET pseudo = ? WHERE compte = ?', (ps, compte['id']))
    else:
        c.execute('INSERT INTO profils (compte, pseudo, cree) VALUES (?, ?, ?)', (compte['id'], ps, time.time()))
    if 'pays' in corps:
        c.execute('UPDATE profils SET pays = ? WHERE compte = ?', (pays_choisi(corps.get('pays')), compte['id']))
    return '200 OK', {'pseudo': ps}


def pays_valide(x):
    """Code de pays (2 lettres minuscules), ou '' s'il est absent ou mal formé."""
    x = str(x or '').lower()
    return x if re.match(r'^[a-z]{2}\Z', x) else ''


def pays_choisi(x):
    """'auto' : retour au pays de la connexion (NULL) ; sinon le code choisi, '' = aucun drapeau."""
    return None if x == 'auto' else pays_valide(x)


def choisir_pays(compte, b):
    p = pays_choisi(b.get('pays'))
    c = db()
    c.execute('UPDATE profils SET pays = ? WHERE compte = ?', (p, compte['id']))
    if p is None:   # cherché de nouveau par deviner_pays
        c.execute('UPDATE profils SET pays_auto = NULL WHERE compte = ?', (compte['id'],))
    return '200 OK', {'pays': p}


def deviner_pays(compte, ip):
    """1.24.0 : premier pays de connexion connu, gardé ensuite (un voyage ne change pas le drapeau). Jamais si le cycliste a choisi, même « aucun »."""
    c = db()
    if not c.execute('SELECT 1 FROM profils WHERE compte = ? AND pays IS NULL AND pays_auto IS NULL', (compte['id'],)).fetchone():
        return
    import pays as P
    p = pays_valide(P.de_ip(ip))
    if p:
        c.execute('UPDATE profils SET pays_auto = ? WHERE compte = ? AND pays IS NULL', (p, compte['id']))


def avec_drapeaux(obj):
    """Ajoute à la réponse le pays de chaque pseudo cité ('' = aucun, pour retirer un ancien drapeau) ; les applis plus anciennes l'ignorent."""
    noms = set()

    def voir(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in ('pseudo', 'de') and isinstance(v, str):
                    noms.add(v)
                elif k in ('demandes', 'envoyees') and isinstance(v, list):
                    noms.update(n for n in v if isinstance(n, str))
                elif isinstance(v, (dict, list)) and k != 'trace':
                    voir(v)
        elif isinstance(x, list):
            for v in x:
                voir(v)
    voir(obj)
    L = sorted(noms)[:500]
    if L:
        r = db().execute(f"SELECT pseudo, COALESCE(pays, pays_auto, '') AS pays FROM profils WHERE pseudo IN ({','.join('?' * len(L))})", L).fetchall()
        obj['drapeaux'] = {x['pseudo']: x['pays'] for x in r}
    return obj


def statut(compte, b):
    cid, t = compte['id'], time.time()
    c = db()
    s = _seance(c, cid)
    v = {'appareil': _texte(b.get('appareil'), 24), 'plateforme': _texte(b.get('plateforme'), 12), 'parcours': _texte(b.get('parcours'), 80),
         'km': _nombre(b.get('km'), 0, 5000), 'km_total': _nombre(b.get('km_total'), 0, 5000), 'watts': _nombre(b.get('watts'), 0, 3000),
         'kmh': _nombre(b.get('kmh'), 0, 150), 'fc': _nombre(b.get('fc'), 0, 250)}
    v['watts'] = int(v['watts']) if v['watts'] is not None else None
    v['fc'] = int(v['fc']) if v['fc'] is not None else None
    lat, lon = _nombre(b.get('lat'), -90, 90), _nombre(b.get('lon'), -180, 180)
    if not s or s['fini'] or t - s['vu'] > NOUVELLE_SEANCE:
        c.execute('''INSERT OR REPLACE INTO seances (compte, appareil, plateforme, debut, vu, fini, parcours, km, km_total, watts, kmh, fc)
                     VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)''',
                  (cid, v['appareil'], v['plateforme'], t, t, v['parcours'], v['km'], v['km_total'], v['watts'], v['kmh'], v['fc']))
        moi = _profil(c, cid)
        if moi and not moi['banni']:   # 1.14.0 : nouvelle sortie → alerte aux copains abonnés
            import alertes
            alertes.depart(cid, moi['pseudo'], v['parcours'], v['plateforme'])
    else:
        c.execute('''UPDATE seances SET appareil = ?, plateforme = ?, vu = ?, parcours = ?, km = ?, km_total = ?, watts = ?, kmh = ?, fc = ?
                     WHERE compte = ?''', (v['appareil'], v['plateforme'], t, v['parcours'], v['km'], v['km_total'], v['watts'], v['kmh'], v['fc'], cid))
    import alertes
    alertes.reprendre(c, cid)   # 1.15.1
    c.execute('UPDATE seances SET lat = ?, lon = ?, dplus = ?, pente = ? WHERE compte = ?',
              (lat, lon, _nombre(b.get('dplus'), 0, 30000), _nombre(b.get('pente'), -40, 40), cid))
    if 'pays' in b:   # choisi dans l'appli avant le café (ou avant ce serveur) : repris une seule fois
        c.execute('UPDATE profils SET pays = ? WHERE compte = ? AND pays IS NULL', (pays_choisi(b.get('pays')), cid))
    tr = _trace(b.get('trace'))
    if tr:
        c.execute('UPDATE seances SET trace = ? WHERE compte = ?', (tr, cid))
    s = _seance(c, cid)
    return '200 OK', {'messages': _messages(c, s, b.get('depuis') or 0, 20), 'intervalle': 15, 'trace_ok': bool(s.get('trace'))}


def _trace(x):
    """Tracé simplifié du parcours : au plus 800 points [lat, lon, km]."""
    if not isinstance(x, list) or not 2 <= len(x) <= 800:
        return None
    out = []
    for p in x:
        if not isinstance(p, list) or len(p) != 3:
            return None
        a, o, k = _nombre(p[0], -90, 90), _nombre(p[1], -180, 180), _nombre(p[2], 0, 5000)
        if a is None or o is None or k is None:
            return None
        out.append([round(a, 5), round(o, 5), round(k, 3)])
    import json
    return json.dumps(out, separators=(',', ':'))


def lire_trace(compte, qui):
    import json
    c, t = db(), time.time()
    err, p = _cible(c, compte, qui)
    if err:
        return err
    s = _seance(c, p['compte'])
    if not s or not _fil_ouvert(s, t) or not s.get('trace'):
        return '200 OK', {'trace': None}
    return '200 OK', {'trace': json.loads(s['trace']), 'debut': s['debut']}


def fin(compte, b):
    cid, t = compte['id'], time.time()
    c = db()
    s = _seance(c, cid)
    if s and not s['fini']:
        c.execute('UPDATE seances SET fini = ?, vu = ? WHERE compte = ?', (t, t, cid))
    km = _nombre(b.get('km'), 0, 5000)
    par = _texte(b.get('parcours'), 80)
    der = c.execute('SELECT id, parcours, km, quand FROM sorties WHERE compte = ? ORDER BY quand DESC LIMIT 1', (cid,)).fetchone()
    if km and km >= 1 and der and der['parcours'] == par and t - der['quand'] < 6 * 3600 and km >= (der['km'] or 0):
        # retour au menu puis reprise de la même sortie : on complète la sortie déjà notée au lieu d'en ajouter une
        c.execute('UPDATE sorties SET quand = ?, km = ?, dplus = ?, duree = ?, watts = ? WHERE id = ?',
                  (t, round(km, 2), int(_nombre(b.get('dplus'), 0, 30000) or 0), int(_nombre(b.get('duree'), 0, 86400 * 3) or 0),
                   int(_nombre(b.get('watts'), 0, 3000) or 0), der['id']))
        import cafe_social
        cafe_social.sortie_terminee(c, cid, der['id'])
    elif km and km >= 1:
        cur = c.execute('INSERT INTO sorties (compte, quand, parcours, km, dplus, duree, watts) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        (cid, t, _texte(b.get('parcours'), 80), round(km, 2), int(_nombre(b.get('dplus'), 0, 30000) or 0),
                         int(_nombre(b.get('duree'), 0, 86400 * 3) or 0), int(_nombre(b.get('watts'), 0, 3000) or 0)))
        import cafe_social
        cafe_social.sortie_terminee(c, cid, cur.lastrowid)
    entretien(c, t)
    return '200 OK', {'ok': True}


def _cible(c, compte, qui):
    """(code, erreur, profil) du cycliste dont on veut le fil : soi-même ('moi') ou un copain."""
    if qui == 'moi':
        return None, _profil(c, compte['id']) or {'compte': compte['id'], 'pseudo': '?', 'banni': 0}
    p = _par_pseudo(c, qui)
    if not p or p['banni'] or not _amis(c, compte['id'], p['compte']) or _bloque(c, compte['id'], p['compte']):
        return ('404 Not Found', {'erreur': 'copain introuvable'}), None
    return None, p


def lire_fil(compte, qui, q):
    c, t = db(), time.time()
    err, p = _cible(c, compte, qui)
    if err:
        return err
    s = _seance(c, p['compte'])
    if not s or not _fil_ouvert(s, t):
        return '200 OK', {'seance': None, 'messages': []}
    return '200 OK', {'seance': _vue_seance(s, t), 'messages': _messages(c, s, q.get('depuis') or 0)}


def ecrire_fil(compte, qui, b):
    c, t = db(), time.time()
    moi = _profil(c, compte['id'])
    if not moi:
        return '400 Bad Request', {'erreur': 'choisissez d\'abord un pseudo'}
    if moi['banni']:
        return '403 Forbidden', {'erreur': 'compte suspendu du café'}
    texte = _texte(b.get('texte'), TEXTE_MAX)
    if not texte:
        return '400 Bad Request', {'erreur': 'message vide'}
    err, p = _cible(c, compte, qui)
    if err:
        return err
    s = _seance(c, p['compte'])
    if not s or not _fil_ouvert(s, t):
        return '409 Conflict', {'erreur': 'pas de sortie en cours'}
    der = c.execute('SELECT MAX(quand), COUNT(*) FROM messages WHERE auteur = ? AND quand > ?', (compte['id'], t - 3600)).fetchone()
    if der[0] and t - der[0] < 2:
        return '429 Too Many Requests', {'erreur': 'doucement : un message toutes les 2 secondes'}
    if der[1] >= MSG_HEURE:
        return '429 Too Many Requests', {'erreur': 'trop de messages cette heure-ci'}
    c.execute('INSERT INTO messages (cycliste, debut, auteur, texte, quand) VALUES (?, ?, ?, ?, ?)', (p['compte'], s['debut'], compte['id'], texte, t))
    return '200 OK', {'ok': True}


def copain(compte, b):
    c, t, cid = db(), time.time(), compte['id']
    moi = _profil(c, cid)
    if not moi:
        return '400 Bad Request', {'erreur': 'choisissez d\'abord un pseudo'}
    if moi['banni']:
        return '403 Forbidden', {'erreur': 'compte suspendu du café'}
    p = _par_pseudo(c, b.get('pseudo'))
    if not p or p['banni'] or p['compte'] == cid:
        return '404 Not Found', {'erreur': 'aucun cycliste avec ce pseudo'}
    if _bloque(c, cid, p['compte']):
        return '404 Not Found', {'erreur': 'aucun cycliste avec ce pseudo'}
    if _amis(c, cid, p['compte']):
        return '200 OK', {'etat': 'ami'}
    n = c.execute("SELECT COUNT(*) FROM liens WHERE a = ?", (cid,)).fetchone()[0]
    if n >= COPAINS_MAX:
        return '403 Forbidden', {'erreur': 'trop de copains et de demandes'}
    if c.execute("SELECT 1 FROM liens WHERE a = ? AND b = ? AND etat = 'demande'", (p['compte'], cid)).fetchone():
        c.execute("UPDATE liens SET etat = 'ami', quand = ? WHERE a = ? AND b = ?", (t, p['compte'], cid))
        c.execute("INSERT OR REPLACE INTO liens (a, b, etat, quand) VALUES (?, ?, 'ami', ?)", (cid, p['compte'], t))
        return '200 OK', {'etat': 'ami'}
    c.execute("INSERT OR REPLACE INTO liens (a, b, etat, quand) VALUES (?, ?, 'demande', ?)", (cid, p['compte'], t))
    return '200 OK', {'etat': 'demande'}


def retirer(compte, b):
    c = db()
    p = _par_pseudo(c, b.get('pseudo'))
    if p:
        c.execute('DELETE FROM liens WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', (compte['id'], p['compte'], p['compte'], compte['id']))
    return '200 OK', {'ok': True}


def bloquer(compte, b, oui=True):
    c = db()
    p = _par_pseudo(c, b.get('pseudo'))
    if not p or p['compte'] == compte['id']:
        return '404 Not Found', {'erreur': 'aucun cycliste avec ce pseudo'}
    if oui:
        c.execute('INSERT OR REPLACE INTO blocages (a, b, quand) VALUES (?, ?, ?)', (compte['id'], p['compte'], time.time()))
        c.execute('DELETE FROM liens WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', (compte['id'], p['compte'], p['compte'], compte['id']))
    else:
        c.execute('DELETE FROM blocages WHERE a = ? AND b = ?', (compte['id'], p['compte']))
    return '200 OK', {'ok': True}


def signaler(compte, b):
    c, t = db(), time.time()
    p = _par_pseudo(c, b.get('pseudo'))
    if not p:
        return '404 Not Found', {'erreur': 'aucun cycliste avec ce pseudo'}
    n = c.execute('SELECT COUNT(*) FROM signalements WHERE auteur = ? AND quand > ?', (compte['id'], t - 86400)).fetchone()[0]
    if n >= 20:
        return '429 Too Many Requests', {'erreur': 'trop de signalements aujourd\'hui'}
    mid = _nombre(b.get('message'), 0, 1e12)
    import cafe_social
    cafe_social.db()
    po, cm = _nombre(b.get('post'), 0, 1e12), _nombre(b.get('commentaire'), 0, 1e12)
    c.execute('INSERT INTO signalements (auteur, cible, message, motif, quand, post, commentaire) VALUES (?, ?, ?, ?, ?, ?, ?)',
              (compte['id'], p['compte'], int(mid) if mid else None, _texte(b.get('motif'), 300), t, int(po) if po else None, int(cm) if cm else None))
    _prevenir_patrick(p['pseudo'], _texte(b.get('motif'), 300))
    return '200 OK', {'ok': True}


def _prevenir_patrick(pseudo, motif):
    """E-mail à l'adresse d'alerte des statistiques (si réglée), pour modérer vite."""
    try:
        import stats, courriel
        R = stats.reglages_alerte()
        dest = (R.get('email') if isinstance(R, dict) else None) or next(iter(C.reglages().get('admins') or []), None)
        if dest and hasattr(courriel, 'envoyer'):
            adr = (C.reglages().get('adresse_serveur') or 'https://convertir.briko-bike.com').rstrip('/')
            courriel.envoyer(dest, 'Briko-ride café : signalement', f'Signalement visant « {pseudo} » : {motif or "(sans motif)"}\n\n'
                             f'Modération : {adr}/cafe-admin?cle={stats.cle()}')
    except Exception:
        pass


def entretien(c=None, t=None):
    c, t = c or db(), t or time.time()
    c.execute('DELETE FROM messages WHERE quand < ?', (t - 30 * 86400,))
    c.execute('DELETE FROM seances WHERE vu < ?', (t - 30 * 86400,))
    c.execute('DELETE FROM sorties WHERE quand < ?', (t - 400 * 86400,))
    c.execute("DELETE FROM liens WHERE etat = 'demande' AND quand < ?", (t - 90 * 86400,))
    import cafe_social
    cafe_social.entretien(c, t)


def effacer_compte(cid):
    c = db()
    for sql in ('DELETE FROM profils WHERE compte = ?', 'DELETE FROM liens WHERE a = ? OR b = ?', 'DELETE FROM blocages WHERE a = ? OR b = ?',
                'DELETE FROM seances WHERE compte = ?', 'DELETE FROM sorties WHERE compte = ?', 'DELETE FROM messages WHERE auteur = ? OR cycliste = ?',
                'DELETE FROM signalements WHERE auteur = ?'):
        c.execute(sql, (cid,) * sql.count('?'))
    import cafe_social
    cafe_social.effacer_compte(c, cid)
    import alertes
    alertes.effacer_compte(c, cid)


# ---------------- modération (page réservée à Patrick, même clé que /stats) ----------------

def moderer(form):
    c = db()
    a, x = form.get('action'), form.get('id')
    try:
        x = int(x)
    except (TypeError, ValueError):
        return
    if a == 'effacer':
        c.execute('UPDATE messages SET efface = 1 WHERE id = ?', (x,))
        c.execute('UPDATE signalements SET traite = 1 WHERE message = ?', (x,))
    elif a == 'bannir':
        c.execute('UPDATE profils SET banni = 1 WHERE compte = ?', (x,))
        c.execute('UPDATE signalements SET traite = 1 WHERE cible = ?', (x,))
    elif a == 'retablir':
        c.execute('UPDATE profils SET banni = 0 WHERE compte = ?', (x,))
    elif a == 'classer':
        c.execute('UPDATE signalements SET traite = 1 WHERE id = ?', (x,))
    else:
        import cafe_social
        cafe_social.moderer(c, a, x, form)


STYLE_ADMIN = '''.tab{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14.5px}td,th{border-bottom:1px solid var(--trait);padding:9px 10px 9px 0;text-align:left;vertical-align:top}th{color:var(--doux);font-weight:600;font-size:13px;white-space:nowrap}
.mod h2{margin:28px 0 8px}.mod button{font-size:14px;min-height:36px;padding:5px 11px;margin:2px 4px 2px 0}'''


def page_admin(cle):
    c, t = db(), time.time()
    e = html.escape
    jour = lambda q: time.strftime('%d/%m %H:%M', time.localtime(q))

    def bouton(action, ident, libelle):
        return (f'<form method=post style="display:inline"><input type=hidden name=action value={action}>'
                f'<input type=hidden name=id value={ident}><button>{libelle}</button></form>')
    sig = []
    import cafe_social
    cafe_social.db()
    for r in c.execute('''SELECT s.*, pa.pseudo AS de, pc.pseudo AS vise, pc.banni, m.texte, m.efface,
                          po.texte AS ptexte, po.titre AS ptitre, po.efface AS pefface, cm.texte AS ctexte, cm.efface AS cefface FROM signalements s
                          LEFT JOIN profils pa ON pa.compte = s.auteur LEFT JOIN profils pc ON pc.compte = s.cible
                          LEFT JOIN messages m ON m.id = s.message LEFT JOIN posts po ON po.id = s.post LEFT JOIN commentaires cm ON cm.id = s.commentaire
                          WHERE s.traite = 0 ORDER BY s.quand DESC LIMIT 200''').fetchall():
        msg = f'« {e(r["texte"])} »' + (' (effacé)' if r['efface'] else '') if r['texte'] else '–'
        if r['commentaire']:
            msg = f'Commentaire « {e(r["ctexte"] or "")} »' + (' (effacé)' if r['cefface'] else '')
        elif r['post']:
            msg = f'Publication « {e(r["ptitre"] or "")} {e(r["ptexte"] or "")} »' + (' (effacée)' if r['pefface'] else '')
        act = (bouton('effacer', r['message'], 'Effacer le message') if r['texte'] and not r['efface'] else '') + \
              (bouton('effacer_comm', r['commentaire'], 'Effacer le commentaire') if r['commentaire'] and not r['cefface'] else '') + \
              (bouton('effacer_post', r['post'], 'Effacer la publication') if r['post'] and not r['commentaire'] and not r['pefface'] else '') + \
              (bouton('bannir', r['cible'], 'Suspendre ' + e(r['vise'] or '?')) if not r['banni'] else ' suspendu ') + bouton('classer', r['id'], 'Classer')
        sig.append(f'<tr><td>{jour(r["quand"])}</td><td>{e(r["de"] or "?")}</td><td><b>{e(r["vise"] or "?")}</b></td><td>{msg}</td>'
                   f'<td>{e(r["motif"] or "")}</td><td>{act}</td></tr>')
    msgs = []
    for r in c.execute('''SELECT m.*, pa.pseudo AS de, pc.pseudo AS pour FROM messages m LEFT JOIN profils pa ON pa.compte = m.auteur
                          LEFT JOIN profils pc ON pc.compte = m.cycliste WHERE m.efface = 0 ORDER BY m.id DESC LIMIT 100''').fetchall():
        msgs.append(f'<tr><td>{jour(r["quand"])}</td><td>{e(r["de"] or "?")}</td><td>{e(r["pour"] or "?")}</td><td>{e(r["texte"])}</td>'
                    f'<td>{bouton("effacer", r["id"], "Effacer")}{bouton("bannir", r["auteur"], "Suspendre l’auteur")}</td></tr>')
    bannis = ''.join(f'<li>{e(r["pseudo"])} {bouton("retablir", r["compte"], "Rétablir")}</li>'
                     for r in c.execute('SELECT compte, pseudo FROM profils WHERE banni = 1 ORDER BY pseudo').fetchall()) or '<li>aucun</li>'
    n_p = c.execute('SELECT COUNT(*) FROM profils').fetchone()[0]
    n_r = c.execute('SELECT COUNT(*) FROM seances WHERE fini IS NULL AND vu > ?', (t - EN_ROUTE,)).fetchone()[0]
    import alertes, rappels
    recues = []   # 1.15.1 : voir d'un coup d'œil si la sortie d'un copain arrive bien jusqu'ici
    for r in c.execute('''SELECT s.*, p.pseudo FROM seances s LEFT JOIN profils p ON p.compte = s.compte ORDER BY s.vu DESC LIMIT 40''').fetchall():
        etat = ' (roule)' if _en_cours(dict(r), t) else ''
        recues.append(f'<tr><td>{jour(r["debut"])}</td><td>{e(r["pseudo"] or "sans pseudo")}{etat}</td><td>{jour(r["vu"])}</td>'
                      f'<td>{e(r["plateforme"] or "?")}</td><td>{round(r["km"] or 0, 1)}</td></tr>')
    import habillage, re
    corps = f'''<p class=n>{n_p} pseudos · {n_r} en train de rouler</p>
<h2>Signalements à traiter ({len(sig)})</h2>
<table><tr><th>Quand</th><th>Signalé par</th><th>Visé</th><th>Message</th><th>Motif</th><th></th></tr>{"".join(sig) or "<tr><td colspan=6>Aucun signalement.</td></tr>"}</table>
<h2>Derniers messages</h2>
<table><tr><th>Quand</th><th>De</th><th>Sortie de</th><th>Texte</th><th></th></tr>{"".join(msgs) or "<tr><td colspan=5>Aucun message.</td></tr>"}</table>
<h2>Sorties reçues par le café</h2>
<table><tr><th>Départ</th><th>Qui</th><th>Dernière nouvelle</th><th>Écran</th><th>Km</th></tr>{"".join(recues) or "<tr><td colspan=5>Aucune.</td></tr>"}</table>
{alertes.admin_html(c, e, jour)}
{rappels.admin_html(e, jour)}
{cafe_social.admin_html(c, bouton, e, jour)}
<h2>Comptes suspendus du café</h2><ul>{bannis}</ul>
<p class=n>Suspendre : la personne ne peut plus écrire ni ajouter de copains, et disparaît des listes. Les messages sont effacés au bout de 30 jours.</p>'''
    corps = re.sub(r'(<table.*?</table>)', r'<div class=tab>\1</div>', corps, flags=re.S)
    return '200 OK', habillage.page(cle, 'cafe-admin', 'Briko-ride café', '<section class="c mod">' + corps + '</section>', STYLE_ADMIN)
