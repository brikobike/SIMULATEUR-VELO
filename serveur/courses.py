# Courses en ligne : seul l'organisateur (adresse e-mail listée dans reglages.json, « admins ») crée et annonce
# les courses. Les cyclistes s'inscrivent avec leur compte, se placent sur la ligne de départ, partent tous à
# la même heure, et le serveur tient le classement. À l'arrivée, des points sont donnés ; ils se convertissent
# en imports GPX (crédits du compte, voir comptes.py).
#
#   GET  /api/courses                     courses à venir + dernières finies (+ mes inscriptions, mes points si connecté)
#   GET  /api/courses/<id>                détail, inscrits, résultats
#   GET  /api/courses/<id>/pack           le parcours (pack .simvelo) de la course, prêté aux seuls inscrits (1.6.0)
#   POST /api/courses                     (organisateur) créer : {titre, texte, depart, d0, d1, longueur_route, ...}
#   POST /api/courses/<id>/pack           (organisateur) envoyer le pack (corps = fichier brut)
#   POST /api/courses/<id>/modifier       (organisateur) changer titre, texte, heure…
#   POST /api/courses/<id>/annuler        (organisateur)
#   POST /api/courses/<id>/inscription    {pseudo, maillot, sexe, tenue, pays} -> {dossard, cle}
#   GET  /api/courses/<id>/tenues         tenues personnalisées des inscrits (voir tenues.py)
#   POST /api/courses/<id>/desinscription
#   POST /api/courses/<id>/direct         {k: clé de dossard, d, v, p, c, h, ht, f} -> classement en direct
#   GET  /api/points                      solde et historique des points
#   POST /api/points/convertir            {imports: n} -> points retirés, imports ajoutés au compte
#
# Pendant la course, chaque appli envoie une requête toutes les 2 à 3 s (pas de connexion permanente : un
# hébergement mutualisé ne l'accepte pas). Ces requêtes ne touchent qu'un petit fichier par course, verrouillé
# (flock), jamais la base SQLite : c'est ce qui permet de tenir une centaine de coureurs.
import fcntl, hashlib, json, os, re, secrets, sqlite3, time
import commun as C

DOSSIER = os.path.join(C.DONNEES, 'courses')
BASE = os.path.join(DOSSIER, 'courses.db')
ID_RE = re.compile(r'^[0-9a-f]{12}$')
PACK_MAXI = 120 * 1024 * 1024
VMAX = 25.0                      # m/s (90 km/h) : au-delà, la distance annoncée est ramenée à ce qui est possible
SILENCE_ABANDON = 600            # un coureur muet depuis 10 min, alors que tous les autres sont arrivés : abandon
MAX_INSCRITS = int(os.environ.get('SIMVELO_COURSE_MAX', 300))
BAREME = [100, 80, 65, 55, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12]
POINTS_ARRIVEE = 10              # au-delà de la 20e place, chaque arrivant gagne ces points


def _h(x):
    return hashlib.sha256(x.encode('utf-8')).hexdigest()


def db():
    os.makedirs(DOSSIER, exist_ok=True)
    c = sqlite3.connect(BASE, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.executescript('''
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, titre TEXT NOT NULL, texte TEXT, parcours TEXT, pack TEXT,
        pack_octets INTEGER, longueur_route REAL, d0 REAL NOT NULL, d1 REAL NOT NULL, denivele INTEGER, depart REAL NOT NULL,
        limite_min INTEGER NOT NULL, bareme TEXT, etat TEXT NOT NULL, cree REAL NOT NULL, finie REAL);
    CREATE TABLE IF NOT EXISTS inscrits (course TEXT NOT NULL, compte INTEGER NOT NULL, pseudo TEXT NOT NULL, maillot INTEGER,
        sexe TEXT, dossard INTEGER NOT NULL, inscrit REAL NOT NULL, PRIMARY KEY (course, compte));
    CREATE TABLE IF NOT EXISTS resultats (course TEXT NOT NULL, compte INTEGER, dossard INTEGER, pseudo TEXT, maillot INTEGER,
        place INTEGER, temps REAL, distance REAL, statut TEXT, points INTEGER, clavier INTEGER);
    CREATE TABLE IF NOT EXISTS points (id INTEGER PRIMARY KEY, compte INTEGER NOT NULL, quand REAL NOT NULL, points INTEGER NOT NULL,
        motif TEXT NOT NULL, ref TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS pays_inscrits (course TEXT NOT NULL, compte INTEGER NOT NULL, pays TEXT NOT NULL, PRIMARY KEY (course, compte));
    CREATE INDEX IF NOT EXISTS points_compte ON points(compte);
    ''')
    return c


# ---------------------------------------------------------------- organisateur
def est_admin(compte):
    if not compte:
        return False
    admins = [str(a).strip().lower() for a in (C.reglages().get('admins') or [])]
    return compte.get('email', '').lower() in admins


def _nombre(x, mini, maxi, defaut=None):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return defaut
    if v != v or v < mini or v > maxi:
        return defaut
    return v


def _texte(x, n):
    return ' '.join(str(x or '').split())[:n]


def creer(b):
    titre = _texte(b.get('titre'), 80)
    depart = _nombre(b.get('depart'), time.time() - 3600, time.time() + 400 * 86400)
    d0 = _nombre(b.get('d0'), 0, 2_000_000)
    d1 = _nombre(b.get('d1'), 0, 2_000_000)
    lr = _nombre(b.get('longueur_route'), 100, 2_000_000)
    if not titre:
        return '400 Bad Request', {'erreur': 'donnez un nom à la course'}
    if depart is None:
        return '400 Bad Request', {'erreur': 'date de départ invalide'}
    if d0 is None or d1 is None or lr is None or d1 - d0 < 500 or d1 > lr + 1:
        return '400 Bad Request', {'erreur': 'départ et arrivée invalides (500 m au moins)'}
    parcours = _texte(b.get('parcours'), 120) or 'Parcours'
    corse = b.get('pack') == 'corse'
    cid = secrets.token_hex(6)
    bareme = b.get('bareme') if isinstance(b.get('bareme'), list) else None
    if bareme:
        bareme = [int(_nombre(x, 0, 10000, 0)) for x in bareme[:100]]
    db().execute('INSERT INTO courses (id, titre, texte, parcours, pack, pack_octets, longueur_route, d0, d1, denivele, depart, limite_min, bareme, etat, cree)'
                 ' VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                 (cid, titre, _texte(b.get('texte'), 600), parcours, 'corse' if corse else None, 0, lr, d0, d1,
                  int(_nombre(b.get('denivele'), 0, 100000, 0)), depart, int(_nombre(b.get('limite_min'), 10, 24 * 60, 240)),
                  json.dumps(bareme) if bareme else None, 'prevue' if corse else 'sans_pack', time.time()))
    return '200 OK', {'id': cid}


def recevoir_pack(cid, environ):
    r = _course(cid)
    if not r:
        return '404 Not Found', {'erreur': 'course inconnue'}
    try:
        n = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        n = 0
    if n <= 8 or n > PACK_MAXI:
        return '413 Payload Too Large', {'erreur': 'fichier vide ou trop gros'}
    d = os.path.join(DOSSIER, cid)
    os.makedirs(d, exist_ok=True)
    tmp = os.path.join(d, 'parcours.part')
    sha, entree, reste, debut = hashlib.sha256(), environ['wsgi.input'], n, b''
    with open(tmp, 'wb') as f:
        while reste > 0:
            bloc = entree.read(min(reste, 1 << 20))
            if not bloc:
                break
            if len(debut) < 8:
                debut += bloc[:8]
            sha.update(bloc); f.write(bloc); reste -= len(bloc)
    if reste or not debut.startswith(b'SIMVELO'):
        os.remove(tmp)
        return '400 Bad Request', {'erreur': 'fichier incomplet ou qui n\'est pas un parcours'}
    os.replace(tmp, os.path.join(d, 'parcours.simvelo'))
    db().execute('UPDATE courses SET pack = ?, pack_octets = ?, etat = CASE etat WHEN \'sans_pack\' THEN \'prevue\' ELSE etat END WHERE id = ?',
                 (sha.hexdigest(), n, cid))
    return '200 OK', {'ok': True, 'h': sha.hexdigest()}


def est_inscrit(cid, compte_id):
    if not ID_RE.match(cid or ''):
        return False
    return db().execute('SELECT 1 FROM inscrits WHERE course = ? AND compte = ?', (cid, compte_id)).fetchone() is not None


def chemin_pack(cid):
    if not ID_RE.match(cid or ''):
        return None
    p = os.path.join(DOSSIER, cid, 'parcours.simvelo')
    return p if os.path.exists(p) else None


def modifier(cid, b):
    r = _course(cid)
    if not r:
        return '404 Not Found', {'erreur': 'course inconnue'}
    if r['etat'] in ('finie', 'annulee') or time.time() > r['depart']:
        return '409 Conflict', {'erreur': 'course déjà partie : plus modifiable'}
    ch = {}
    if 'titre' in b and _texte(b['titre'], 80):
        ch['titre'] = _texte(b['titre'], 80)
    if 'texte' in b:
        ch['texte'] = _texte(b['texte'], 600)
    if 'depart' in b:
        v = _nombre(b['depart'], time.time() - 60, time.time() + 400 * 86400)
        if v is None:
            return '400 Bad Request', {'erreur': 'date de départ invalide'}
        ch['depart'] = v
    if 'limite_min' in b:
        ch['limite_min'] = int(_nombre(b['limite_min'], 10, 24 * 60, r['limite_min']))
    if ch:
        db().execute('UPDATE courses SET ' + ', '.join(k + ' = ?' for k in ch) + ' WHERE id = ?', (*ch.values(), cid))
    _live_maj(cid, lambda L: L.update(t0=ch.get('depart', L.get('t0'))))
    return '200 OK', {'ok': True}


def annuler(cid):
    if not _course(cid):
        return '404 Not Found', {'erreur': 'course inconnue'}
    db().execute('UPDATE courses SET etat = \'annulee\' WHERE id = ? AND etat != \'finie\'', (cid,))
    _live_maj(cid, lambda L: L.update(etat='annulee'))
    return '200 OK', {'ok': True}


# ---------------------------------------------------------------- lecture
def _course(cid):
    if not ID_RE.match(cid or ''):
        return None
    r = db().execute('SELECT * FROM courses WHERE id = ?', (cid,)).fetchone()
    return dict(r) if r else None


def _vue(r, c=None):
    v = {k: r[k] for k in ('id', 'titre', 'texte', 'parcours', 'longueur_route', 'd0', 'd1', 'denivele', 'depart', 'limite_min', 'etat', 'pack_octets')}
    v['pack'] = 'corse' if r['pack'] == 'corse' else (r['pack'] or None)
    v['distance'] = round(r['d1'] - r['d0'])
    v['inscrits'] = (c or db()).execute('SELECT COUNT(*) FROM inscrits WHERE course = ?', (r['id'],)).fetchone()[0]
    return v


def liste(compte=None):
    c = db()
    maintenant = time.time()
    _clore_echues(c, maintenant)
    a_venir = c.execute('SELECT * FROM courses WHERE etat IN (\'prevue\', \'encours\') AND depart + limite_min * 60 > ? ORDER BY depart', (maintenant,)).fetchall()
    finies = c.execute('SELECT * FROM courses WHERE etat = \'finie\' ORDER BY depart DESC LIMIT 10').fetchall()
    rep = {'maintenant': maintenant, 'courses': [_vue(dict(r), c) for r in a_venir], 'finies': [_vue(dict(r), c) for r in finies],
           'points_par_import': points_par_import()}
    if compte:
        rep['admin'] = est_admin(compte)
        rep['mes_inscriptions'] = [r[0] for r in c.execute('SELECT course FROM inscrits WHERE compte = ?', (compte['id'],)).fetchall()]
        rep['points'] = solde(compte['id'], c)
        if rep['admin']:   # l'organisateur voit aussi ses courses sans parcours ou annulées récemment
            rep['brouillons'] = [_vue(dict(r), c) for r in c.execute(
                'SELECT * FROM courses WHERE etat IN (\'sans_pack\', \'annulee\') AND cree > ? ORDER BY cree DESC', (maintenant - 30 * 86400,)).fetchall()]
    return rep


def detail(cid, compte=None):
    r = _course(cid)
    if not r:
        return '404 Not Found', {'erreur': 'course inconnue'}
    c = db()
    v = _vue(r, c)
    v['maintenant'] = time.time()
    v['engages'] = [dict(x) for x in c.execute("SELECT i.dossard, i.pseudo, i.maillot, COALESCE(p.pays, '') AS pays FROM inscrits i "
                                                 'LEFT JOIN pays_inscrits p ON p.course = i.course AND p.compte = i.compte WHERE i.course = ? ORDER BY i.dossard', (cid,)).fetchall()]
    if r['etat'] == 'finie':
        v['resultats'] = [dict(x) for x in c.execute(
            "SELECT r.place, r.dossard, r.pseudo, r.maillot, r.temps, r.distance, r.statut, r.points, r.clavier, COALESCE(p.pays, '') AS pays "
            'FROM resultats r LEFT JOIN pays_inscrits p ON p.course = r.course AND p.compte = r.compte WHERE r.course = ? ORDER BY r.place', (cid,)).fetchall()]
    if compte:
        m = c.execute('SELECT dossard FROM inscrits WHERE course = ? AND compte = ?', (cid, compte['id'])).fetchone()
        v['mon_dossard'] = m[0] if m else None
    return '200 OK', v


# ---------------------------------------------------------------- inscriptions
def inscrire(cid, compte, b):
    r = _course(cid)
    if not r or r['etat'] not in ('prevue', 'encours'):
        return '404 Not Found', {'erreur': 'course introuvable ou annulée'}
    if time.time() > r['depart'] + r['limite_min'] * 60:
        return '409 Conflict', {'erreur': 'course terminée'}
    pseudo = _texte(b.get('pseudo'), 20) or 'Cycliste'
    maillot = int(_nombre(b.get('maillot'), 0, 50, 0))
    sexe = 'f' if b.get('sexe') == 'f' else 'm'
    import tenues
    tenue = tenues.code_valide(b.get('tenue'))
    import cafe
    pays = cafe.pays_valide(b.get('pays'))   # drapeau (1.15.0) ; table à part : la base reste lisible par un serveur plus ancien
    c = db()
    c.execute('BEGIN IMMEDIATE')
    try:
        dej = c.execute('SELECT dossard FROM inscrits WHERE course = ? AND compte = ?', (cid, compte['id'])).fetchone()
        if dej:
            dossard = dej[0]
            c.execute('UPDATE inscrits SET pseudo = ?, maillot = ?, sexe = ? WHERE course = ? AND compte = ?', (pseudo, maillot, sexe, cid, compte['id']))
        else:
            n = c.execute('SELECT COUNT(*), COALESCE(MAX(dossard), 0) FROM inscrits WHERE course = ?', (cid,)).fetchone()
            if n[0] >= MAX_INSCRITS:
                c.execute('ROLLBACK')
                return '403 Forbidden', {'erreur': 'course complète'}
            dossard = n[1] + 1
            c.execute('INSERT INTO inscrits VALUES (?,?,?,?,?,?,?)', (cid, compte['id'], pseudo, maillot, sexe, dossard, time.time()))
        c.execute('INSERT OR REPLACE INTO pays_inscrits VALUES (?,?,?)', (cid, compte['id'], pays))
        c.execute('COMMIT')
    except Exception:
        c.execute('ROLLBACK')
        raise
    cle = secrets.token_urlsafe(18)       # clé du dossard : seule elle permet d'envoyer des positions pour ce coureur

    def maj(L):
        L.setdefault('cles', {})
        for k, v in list(L['cles'].items()):
            if v == dossard:
                del L['cles'][k]
        L['cles'][_h(cle)] = dossard
        L.setdefault('info', {})[str(dossard)] = [pseudo, maillot, sexe, compte['id']]
        if tenue:
            L.setdefault('tenues', {})[str(dossard)] = tenue
        else:
            L.get('tenues', {}).pop(str(dossard), None)
        if pays:
            L.setdefault('pays', {})[str(dossard)] = pays
        else:
            L.get('pays', {}).pop(str(dossard), None)
    _live_maj(cid, maj, r)
    return '200 OK', {'dossard': dossard, 'cle': cle}


def desinscrire(cid, compte):
    r = _course(cid)
    if not r:
        return '404 Not Found', {'erreur': 'course inconnue'}
    if time.time() > r['depart']:
        return '409 Conflict', {'erreur': 'course déjà partie'}
    c = db()
    m = c.execute('SELECT dossard FROM inscrits WHERE course = ? AND compte = ?', (cid, compte['id'])).fetchone()
    c.execute('DELETE FROM inscrits WHERE course = ? AND compte = ?', (cid, compte['id']))
    c.execute('DELETE FROM pays_inscrits WHERE course = ? AND compte = ?', (cid, compte['id']))
    if m:
        def maj(L):
            for k, v in list(L.get('cles', {}).items()):
                if v == m[0]:
                    del L['cles'][k]
            L.get('info', {}).pop(str(m[0]), None)
            L.get('pos', {}).pop(str(m[0]), None)
        _live_maj(cid, maj)
    return '200 OK', {'ok': True}


# ---------------------------------------------------------------- course en direct (fichier verrouillé)
def _live_chemin(cid):
    return os.path.join(DOSSIER, cid, 'direct.json')


def _live_neuf(r):
    return {'t0': r['depart'], 'L': r['d1'] - r['d0'], 'limite': r['limite_min'] * 60, 'etat': 'prevue', 'cles': {}, 'info': {}, 'pos': {}}


def _live_maj(cid, fn, r=None):
    """Lit, modifie (fn) et réécrit le fichier de la course sous verrou. Rend l'état après modification."""
    p = _live_chemin(cid)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'a+', encoding='utf-8') as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        try:
            L = json.loads(f.read() or 'null')
        except ValueError:
            L = None
        if not L:
            r = r or _course(cid)
            if not r:
                return None
            L = _live_neuf(r)
        res = fn(L)
        f.seek(0)
        f.truncate()
        f.write(json.dumps(L, ensure_ascii=False, separators=(',', ':')))
        return res if res is not None else L


def intervalle_ms(n):
    base = int(os.environ.get('SIMVELO_COURSE_MS', 2000))
    return base if n <= 40 else int(base * 1.5)       # au-delà de 40 coureurs : 3 s, pour ménager l'hébergement


def _classement(L):
    rows = []
    for k, p in L.get('pos', {}).items():
        i = L.get('info', {}).get(k) or ['?', 0, 'm', None]
        rows.append([int(k), i[0], i[1], i[2], round(p['d'], 1), round(p.get('v', 0), 2), p.get('p', 0), p.get('f'), p.get('t', 0), 1 if p.get('kb') else 0])
    # arrivés d'abord (au temps), puis à la distance
    rows.sort(key=lambda x: (0, x[7]) if x[7] is not None else (1, -x[4]))
    return rows


def direct(cid, b):
    if not ID_RE.match(cid or ''):
        return '400 Bad Request', {'erreur': 'course invalide'}
    if not os.path.exists(_live_chemin(cid)):
        return '404 Not Found', {'erreur': 'course inconnue ou pas d\'inscrit'}
    cle = str(b.get('k') or '')
    maintenant = time.time()

    def maj(L):
        if L.get('etat') in ('finie', 'annulee'):
            return ('200 OK', None)
        dossard = L.get('cles', {}).get(_h(cle)) if cle else None
        if not dossard:
            return ('403 Forbidden', {'erreur': 'dossard inconnu : réinscrivez-vous'})
        k = str(dossard)
        t0, Lm = L['t0'], L['L']
        ecoule = maintenant - t0
        p = L.setdefault('pos', {}).get(k) or {'d': 0.0, 't': maintenant, 'f': None}
        if b.get('quitte'):
            p['q'] = 1
        if ecoule < 0 or p.get('f') is not None:
            d = p['d'] if p.get('f') is not None else 0.0              # avant le départ : sur la ligne
        else:
            if L.get('etat') == 'prevue':
                L['etat'] = 'encours'
            dt = maintenant - max(p.get('t', t0), t0)
            dmax = p['d'] + dt * VMAX + 30
            d = max(p['d'], min(_nombre(b.get('d'), -1e9, 1e9, p['d']), dmax, Lm))
            if not b.get('ht'):
                p['kb'] = 1                                           # sans home-trainer (clavier) : pas de points
            if d >= Lm - 2 and p.get('f') is None:
                f = _nombre(b.get('f'), 0, 1e7)
                lo, hi = ecoule - 3 * intervalle_ms(len(L['pos'])) / 1000 - 15, ecoule + 2
                p['f'] = round(f if f is not None and lo <= f <= hi and f >= Lm / VMAX else ecoule, 2)
                d = Lm
        p.update(d=d, t=maintenant, v=_nombre(b.get('v'), 0, 40, 0), p=int(_nombre(b.get('p'), 0, 3000, 0)))
        L['pos'][k] = p
        if L['etat'] == 'encours' and _toutes_arrivees(L, maintenant):
            L['clore'] = 1
        return ('200 OK', dossard)

    res = _live_maj(cid, maj)
    if res is None:
        return '404 Not Found', {'erreur': 'course inconnue'}
    code, dossard = res
    if code != '200 OK':
        return code, dossard
    L = _lire_live(cid)
    if L.get('clore') and L.get('etat') == 'encours':
        cloturer(cid)
        L = _lire_live(cid)
    rows = _classement(L)
    rep = {'etat': L.get('etat'), 't0': L['t0'], 'maintenant': maintenant, 'L': L['L'], 'moi': dossard,
           'intervalle': intervalle_ms(len(rows)), 'limite': L.get('limite'),
           'r': [[x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7], round(maintenant - x[8], 1), x[9]] for x in rows]}
    return '200 OK', rep


def tenues_course(cid):
    if not ID_RE.match(cid or ''):
        return '404 Not Found', {'erreur': 'course inconnue'}
    L = _lire_live(cid)
    return '200 OK', {'tenues': L.get('tenues', {}), 'pays': L.get('pays', {})}


def _lire_live(cid):
    try:
        with open(_live_chemin(cid), encoding='utf-8') as f:
            fcntl.flock(f, fcntl.LOCK_SH)
            return json.loads(f.read() or '{}')
    except (OSError, ValueError):
        return {}


def _toutes_arrivees(L, maintenant):
    pos = L.get('pos', {})
    if not pos or maintenant < L['t0'] + 30:
        return False
    for p in pos.values():
        if p.get('f') is None and not p.get('q') and maintenant - p.get('t', 0) < SILENCE_ABANDON:
            return False
    return any(p.get('f') is not None for p in pos.values())


# ---------------------------------------------------------------- fin de course, points
def _bareme(r):
    try:
        b = json.loads(r['bareme']) if r.get('bareme') else None
    except ValueError:
        b = None
    return b or C.reglages().get('courses_bareme') or BAREME


def points_place(bareme, place):
    return int(bareme[place - 1]) if place <= len(bareme) else int(C.reglages().get('courses_points_arrivee', POINTS_ARRIVEE))


def cloturer(cid):
    """Classement définitif et points (une seule fois)."""
    r = _course(cid)
    if not r or r['etat'] in ('finie', 'annulee'):
        return False

    def fermer(L):
        if L.get('etat') in ('finie', 'annulee'):
            return False
        L['etat'] = 'finie'
        return dict(L)
    L = _live_maj(cid, fermer, r)
    if not L:
        return False
    bar = _bareme(r)
    clavier_ok = bool(C.reglages().get('courses_points_clavier'))
    c = db()
    c.execute('BEGIN IMMEDIATE')
    try:
        c.execute('DELETE FROM resultats WHERE course = ?', (cid,))
        place, place_pts = 0, 0
        for x in _classement(L):
            dossard, pseudo, maillot, sexe, d, v, p, f, t, kb = x
            info = L.get('info', {}).get(str(dossard)) or [pseudo, maillot, sexe, None]
            if f is None and d <= 0:
                continue                                  # venu sur la ligne mais jamais parti
            place += 1
            pts = 0
            if f is not None and (not kb or clavier_ok):
                place_pts += 1
                pts = points_place(bar, place_pts)
            c.execute('INSERT INTO resultats VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                      (cid, info[3], dossard, pseudo, maillot, place, f, round(d), 'fini' if f is not None else 'abandon', pts, kb))
            if pts and info[3]:
                c.execute('INSERT OR IGNORE INTO points (compte, quand, points, motif, ref) VALUES (?,?,?,?,?)',
                          (info[3], time.time(), pts, 'course : ' + r['titre'][:60] + ' (%de)' % place, 'course:%s:%s' % (cid, info[3])))
        c.execute('UPDATE courses SET etat = \'finie\', finie = ? WHERE id = ?', (time.time(), cid))
        c.execute('COMMIT')
    except Exception:
        c.execute('ROLLBACK')
        raise
    return True


def _clore_echues(c, maintenant):
    for r in c.execute('SELECT id FROM courses WHERE etat IN (\'prevue\', \'encours\') AND depart + limite_min * 60 < ?', (maintenant,)).fetchall():
        try:
            if os.path.exists(_live_chemin(r[0])):
                cloturer(r[0])
            else:
                c.execute('UPDATE courses SET etat = \'finie\', finie = ? WHERE id = ?', (maintenant, r[0]))
        except Exception:
            pass


def entretien():
    """Appelé par le travailleur (cron, toutes les minutes) : clôt les courses échues ou dont tout le monde est arrivé."""
    if not os.path.exists(BASE):
        return
    c = db()
    t = time.time()
    _clore_echues(c, t)
    for r in c.execute('SELECT id FROM courses WHERE etat = \'encours\' OR (etat = \'prevue\' AND depart < ?)', (t,)).fetchall():
        L = _lire_live(r[0])
        if L and L.get('etat') == 'encours' and _toutes_arrivees(L, t):
            cloturer(r[0])


def points_par_import():
    return max(1, int(C.reglages().get('points_par_import') or 100))


def solde(compte_id, c=None):
    return int((c or db()).execute('SELECT COALESCE(SUM(points), 0) FROM points WHERE compte = ?', (compte_id,)).fetchone()[0])


def historique(compte_id):
    return [dict(r) for r in db().execute('SELECT quand, points, motif FROM points WHERE compte = ? ORDER BY quand DESC LIMIT 50', (compte_id,)).fetchall()]


def convertir(compte, b):
    """Points -> imports GPX (crédits du compte)."""
    import comptes as K
    n = int(_nombre(b.get('imports'), 1, 100, 0))
    if n < 1:
        return '400 Bad Request', {'erreur': 'nombre d\'imports invalide'}
    cout = n * points_par_import()
    c = db()
    c.execute('BEGIN IMMEDIATE')
    try:
        s = solde(compte['id'], c)
        if s < cout:
            c.execute('ROLLBACK')
            return '402 Payment Required', {'erreur': 'pas assez de points (%d, il en faut %d)' % (s, cout), 'points': s}
        ref = 'conv:%d:%s' % (compte['id'], secrets.token_hex(6))
        c.execute('INSERT INTO points (compte, quand, points, motif, ref) VALUES (?,?,?,?,?)',
                  (compte['id'], time.time(), -cout, '%d import(s) GPX' % n, ref))
        if not K.mouvement(compte['id'], n, 'points', ref):
            c.execute('ROLLBACK')
            return '500 Internal Server Error', {'erreur': 'conversion impossible, réessayez'}
        c.execute('COMMIT')
    except Exception:
        try:
            c.execute('ROLLBACK')
        except Exception:
            pass
        raise
    return '200 OK', {'ok': True, 'points': s - cout, 'credits': K.lire(compte['id'])['credits']}


def effacer_compte(compte_id):
    """RGPD : le compte supprimé disparaît des inscriptions et des points ; les résultats passés restent, sans lien."""
    c = db()
    c.execute('DELETE FROM inscrits WHERE compte = ?', (compte_id,))
    c.execute('DELETE FROM pays_inscrits WHERE compte = ?', (compte_id,))
    c.execute('DELETE FROM points WHERE compte = ?', (compte_id,))
    c.execute('UPDATE resultats SET compte = NULL WHERE compte = ?', (compte_id,))
