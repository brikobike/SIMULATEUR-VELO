# Courses longue distance (serveur 1.20.0), demande de Patrick : le parcours s'ouvre à tous au même moment, chacun roule quand il
# veut pendant des semaines ou des mois, et une seule carte montre la balise de chaque participant. N'importe quel parcours
# convient : un seul fichier, une série de tronçons, ou le Cap Corse intégré.
#
#   GET  /api/raids                         courses ouvertes ou à venir, terminées ; + admin et mes inscriptions si connecté
#   GET  /api/raids/<id>/carte              tout pour la carte : tracé allégé, tronçons (?leger=1 : sans tracé), participants
#   GET  /api/raids/<id>/trace/<n>          tracé fin d'un tronçon (carte zoomée)
#   GET  /api/raids/<id>/journal            sorties de tous (revoir la course) : [dossard, début, fin, m0, m1]
#   POST /api/raids/<id>/inscription        {pseudo, maillot, sexe, pays}       POST …/desinscription (avant le départ)
#   GET  /api/raids/<id>/moi                où je me suis arrêté : {n, s, m, sorties: [...]}
#   GET  /api/raids/<id>/pack/<n>           le tronçon n, prêté aux inscrits après le départ, jusqu'à celui d'après leur place
#   POST /api/raids/<id>/direct             {n, s, v} toutes les 30 s environ en roulant
#   PUT  /api/raids/<id>/sortie?rid=…       trace du jour (binaire BRT1, gzip accepté) ; renvoyée = remplacée
#   GET  /api/raids/<id>/sortie/<rid>       relire une de MES traces (pour la trace totale)
#   organisateur : POST /api/raids {titre, texte, parcours, depart, fin, troncons: [{n, km0, m, dplus}]} ; PUT /api/raids/<id>/pack/<n> ;
#   POST …/trace/<n> {grosse, fine} ; POST …/ouvrir (tout est arrivé) ; …/modifier ; …/annuler ; …/supprimer
#
# La place (n, s) = tronçon et mètres dans ce tronçon : c'est elle qui permet de repartir EXACTEMENT au même endroit, sur
# n'importe quel appareil. m = mètres depuis le départ de la course (classement et carte). Les deux ne font qu'avancer.
import gzip, io, json, os, re, secrets, shutil, sqlite3, struct, time, zlib
import commun as C
from courses import _nombre, _texte, est_admin

DOSSIER = os.path.join(C.DONNEES, 'raids')
BASE = os.path.join(DOSSIER, 'raids.db')
ID_RE = re.compile(r'^[0-9a-f]{12}$')
VMAX = 25.0                     # m/s
SILENCE = 180                   # sans nouvelle depuis 3 min : plus « en selle »
TRACE_MAXI = 12 * 1024 * 1024   # envoyée (compressée) ; dépliée : POINTS_MAXI
POINTS_MAXI = 200000            # 55 h à 1 point par seconde
PT = struct.Struct('<IiiHIHHBB')  # dt ms, lat e7, lon e7, (alt+500)*10, dist dm, v cm/s, watts | home-trainer<<15, cadence, cœur
TETE = struct.Struct('<4sId')     # 'BRT1', nombre de points, heure du premier (ms)
TRONCONS_MAXI = 400
MAX_INSCRITS = int(os.environ.get('SIMVELO_RAID_MAX', 500))
PACKS_APRES = 7 * 86400         # les tronçons prêtés sont effacés du serveur une semaine après la fin

_pret = False


def db():
    global _pret
    os.makedirs(DOSSIER, exist_ok=True)
    c = sqlite3.connect(BASE, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    if not _pret or not c.execute("SELECT 1 FROM sqlite_master WHERE name = 'sorties'").fetchone():
        c.executescript('''
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS raids (id TEXT PRIMARY KEY, titre TEXT NOT NULL, texte TEXT, parcours TEXT, total INTEGER NOT NULL,
            m REAL NOT NULL, dplus INTEGER, depart REAL NOT NULL, fin REAL NOT NULL, etat TEXT NOT NULL, cree REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS troncons (raid TEXT NOT NULL, n INTEGER NOT NULL, octets INTEGER, m0 REAL NOT NULL, m REAL NOT NULL,
            dplus INTEGER, corse INTEGER NOT NULL DEFAULT 0, trace INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (raid, n));
        CREATE TABLE IF NOT EXISTS inscrits (raid TEXT NOT NULL, compte INTEGER NOT NULL, dossard INTEGER NOT NULL, pseudo TEXT NOT NULL,
            maillot INTEGER, sexe TEXT, pays TEXT, inscrit REAL NOT NULL, n INTEGER NOT NULL DEFAULT 1, s REAL NOT NULL DEFAULT 0,
            m REAL NOT NULL DEFAULT 0, t REAL, v REAL NOT NULL DEFAULT 0, arrivee REAL, PRIMARY KEY (raid, compte));
        CREATE TABLE IF NOT EXISTS sorties (raid TEXT NOT NULL, compte INTEGER NOT NULL, rid INTEGER NOT NULL, debut REAL NOT NULL,
            fin REAL NOT NULL, m0 REAL NOT NULL, m1 REAL NOT NULL, d REAL NOT NULL, sec INTEGER NOT NULL, dplus INTEGER,
            points INTEGER NOT NULL, octets INTEGER NOT NULL, PRIMARY KEY (raid, compte, rid));
        ''')
        _pret = True
    return c


def _raid(rid, c):
    if not ID_RE.match(rid or ''):
        return None
    r = c.execute('SELECT * FROM raids WHERE id = ?', (rid,)).fetchone()
    return dict(r) if r else None


def _chemin(rid, *nom):
    return os.path.join(DOSSIER, rid, *nom)


def _phase(r, t):
    if r['etat'] != 'ouverte':
        return r['etat']                       # 'preparation' ou 'annulee'
    return 'prevue' if t < r['depart'] else 'encours' if t < r['fin'] else 'finie'


INCONNUE = ('404 Not Found', {'erreur': 'course inconnue'})


def _vue(r, c, t):
    return {'id': r['id'], 'titre': r['titre'], 'texte': r['texte'], 'parcours': r['parcours'], 'troncons': r['total'], 'm': r['m'],
            'dplus': r['dplus'], 'depart': r['depart'], 'fin': r['fin'], 'phase': _phase(r, t),
            'inscrits': c.execute('SELECT COUNT(*) FROM inscrits WHERE raid = ?', (r['id'],)).fetchone()[0]}


def liste(compte):
    c, t = db(), time.time()
    adm = est_admin(compte)
    L = [_vue(dict(r), c, t) for r in c.execute('SELECT * FROM raids ORDER BY depart DESC LIMIT 60')]
    L = [v for v in L if adm or v['phase'] in ('prevue', 'encours', 'finie')]
    rep = {'maintenant': t, 'raids': L, 'admin': adm}
    if compte:
        rep['miens'] = {r['raid']: {'m': r['m'], 'arrivee': r['arrivee'], 'dossard': r['dossard']} for r in
                        c.execute('SELECT raid, m, arrivee, dossard FROM inscrits WHERE compte = ?', (compte['id'],))}
    return '200 OK', rep


# ---------------------------------------------------------------- carte
def _totaux(c, rid):
    return {r[0]: r[1:] for r in c.execute('SELECT compte, COUNT(*), SUM(sec), SUM(dplus), SUM(d) FROM sorties WHERE raid = ? GROUP BY compte', (rid,))}


def carte(rid, leger, compte):
    c, t = db(), time.time()
    r = _raid(rid, c)
    if not r:
        return INCONNUE
    v = _vue(r, c, t)
    T = _totaux(c, rid)
    L = []
    for i in c.execute('SELECT * FROM inscrits WHERE raid = ? ORDER BY arrivee IS NULL, arrivee, m DESC, dossard', (rid,)):
        k = T.get(i['compte'], (0, 0, 0, 0))
        L.append({'d': i['dossard'], 'nom': i['pseudo'], 'pays': i['pays'] or '', 'm': round(i['m']), 't': i['t'], 'arrivee': i['arrivee'],
                  'v': max(0, round(i['v'], 2)) if i['t'] and t - i['t'] < SILENCE and not i['arrivee'] else 0,
                  'selle': 1 if i['t'] and i['v'] >= 0 and t - i['t'] < SILENCE and not i['arrivee'] else 0,
                  'sorties': k[0], 'sec': k[1] or 0, 'dplus': k[2] or 0})
        if compte and i['compte'] == compte['id']:
            v['moi'] = i['dossard']
    v.update(maintenant=t, coureurs=L)
    if not leger:
        v['tr'] = []
        for x in c.execute('SELECT n, m0, m, trace FROM troncons WHERE raid = ? ORDER BY n', (rid,)):
            pts = []
            if x['trace']:
                try:
                    with open(_chemin(rid, 'traces', '%d.json' % x['n']), encoding='utf-8') as f:
                        pts = json.load(f)['grosse']
                except (OSError, ValueError, KeyError):
                    pass
            v['tr'].append({'n': x['n'], 'm0': x['m0'], 'm': x['m'], 'p': pts})
    return '200 OK', v


def trace_fine(rid, n):
    if not ID_RE.match(rid or '') or not n.isdigit():
        return INCONNUE
    try:
        with open(_chemin(rid, 'traces', '%d.json' % int(n)), encoding='utf-8') as f:
            return '200 OK', {'n': int(n), 'p': json.load(f)['fine']}
    except (OSError, ValueError, KeyError):
        return '404 Not Found', {'erreur': 'tracé absent'}


def journal(rid):
    c = db()
    if not _raid(rid, c):
        return INCONNUE
    return '200 OK', {'j': [[r[0], round(r[1]), round(r[2]), round(r[3]), round(r[4]), r[5]] for r in c.execute(
        'SELECT i.dossard, s.debut, s.fin, s.m0, s.m1, s.sec FROM sorties s JOIN inscrits i ON i.raid = s.raid AND i.compte = s.compte '
        'WHERE s.raid = ? ORDER BY s.debut', (rid,))]}


# ---------------------------------------------------------------- participant
def _inscrit(c, rid, cid):
    r = c.execute('SELECT * FROM inscrits WHERE raid = ? AND compte = ?', (rid, cid)).fetchone()
    return dict(r) if r else None


def inscrire(rid, compte, b):
    import cafe
    c, t = db(), time.time()
    r = _raid(rid, c)
    if not r or _phase(r, t) not in ('prevue', 'encours'):
        return '409 Conflict', {'erreur': 'inscriptions fermées'}
    v = (_texte(b.get('pseudo'), 20) or 'Cycliste', int(_nombre(b.get('maillot'), 0, 50, 0)), 'f' if b.get('sexe') == 'f' else 'm', cafe.pays_valide(b.get('pays')))
    c.execute('BEGIN IMMEDIATE')
    try:
        if _inscrit(c, rid, compte['id']):
            c.execute('UPDATE inscrits SET pseudo = ?, maillot = ?, sexe = ?, pays = ? WHERE raid = ? AND compte = ?', (*v, rid, compte['id']))
        else:
            n, d = c.execute('SELECT COUNT(*), COALESCE(MAX(dossard), 0) FROM inscrits WHERE raid = ?', (rid,)).fetchone()
            if n >= MAX_INSCRITS:
                c.execute('ROLLBACK')
                return '403 Forbidden', {'erreur': 'course complète'}
            c.execute('INSERT INTO inscrits (raid, compte, dossard, pseudo, maillot, sexe, pays, inscrit) VALUES (?,?,?,?,?,?,?,?)',
                      (rid, compte['id'], d + 1, *v, t))
        c.execute('COMMIT')
    except BaseException:
        if c.in_transaction:
            c.execute('ROLLBACK')
        raise
    return moi(rid, compte)


def desinscrire(rid, compte):
    c = db()
    r = _raid(rid, c)
    if not r:
        return INCONNUE
    if time.time() >= r['depart']:
        return '409 Conflict', {'erreur': 'la course est partie : votre balise reste où vous êtes'}
    c.execute('DELETE FROM inscrits WHERE raid = ? AND compte = ?', (rid, compte['id']))
    return '200 OK', {'ok': True}


def moi(rid, compte):
    c, t = db(), time.time()
    r = _raid(rid, c)
    if not r:
        return INCONNUE
    i = _inscrit(c, rid, compte['id'])
    if not i:
        return '403 Forbidden', {'erreur': 'inscrivez-vous d\'abord à la course'}
    tr = [dict(x) for x in c.execute('SELECT n, m0, m, octets, corse FROM troncons WHERE raid = ? AND n BETWEEN ? AND ? ORDER BY n', (rid, i['n'], i['n'] + 1))]
    return '200 OK', {**_vue(r, c, t), 'maintenant': t, 'dossard': i['dossard'], 'n': i['n'], 's': i['s'], 'fait': i['m'], 'arrivee': i['arrivee'], 'tr': tr,
                      'sorties': [dict(x) for x in c.execute('SELECT rid, debut, fin, m0, m1, d, sec, dplus, points FROM sorties WHERE raid = ? AND compte = ? ORDER BY debut',
                                                             (rid, compte['id']))]}


def chemin_pack(rid, n, compte):
    """Chemin du tronçon n, ou un message d'erreur : prêté seulement aux inscrits, après le départ, et au plus un tronçon d'avance."""
    c, t = db(), time.time()
    r = _raid(rid, c)
    if not r or not n.isdigit():
        return None, 'course inconnue'
    n = int(n)
    if not est_admin(compte):
        i = _inscrit(c, rid, compte['id'])
        if not i:
            return None, 'inscrivez-vous d\'abord à la course'
        if _phase(r, t) != 'encours':
            return None, 'le parcours s\'ouvre au départ de la course' if t < r['depart'] else 'course terminée'
        if n > i['n'] + 1:
            return None, 'tronçon pas encore ouvert : il arrive quand vous vous en approchez'
    p = _chemin(rid, 'packs', '%d.simvelo' % n)
    return (p, '') if os.path.exists(p) else (None, 'tronçon absent du serveur')


def _avancer(c, r, i, n, s, m_max, t, v):
    """Fait avancer la place de l'inscrit i jusqu'à (tronçon n, s mètres), sans jamais reculer ni dépasser m_max."""
    x = c.execute('SELECT * FROM troncons WHERE raid = ? AND n = ?', (r['id'], n)).fetchone() if n else None
    if not x or i['arrivee']:
        return
    s = max(0.0, min(s, x['m']))
    if n > i['n'] + 1 or (n, s) < (i['n'], i['s']):       # retour en arrière, ou tronçon sauté : on garde la place connue
        c.execute('UPDATE inscrits SET t = ?, v = ? WHERE raid = ? AND compte = ?', (t, v, r['id'], i['compte']))
        return
    m = min(x['m0'] + s, r['m'])
    if m > m_max:                                          # plus vite que possible : ramené à ce qui l'est
        m = max(i['m'], m_max)
        if m < x['m0']:
            n, s = i['n'], i['s'] + m - i['m']
            y = c.execute('SELECT m FROM troncons WHERE raid = ? AND n = ?', (r['id'], n)).fetchone()
            s = min(s, y['m'])
        else:
            s = m - x['m0']
    m = max(m, i['m'])
    arr = t if n == r['total'] and s >= x['m'] - 30 else None
    c.execute('UPDATE inscrits SET n = ?, s = ?, m = ?, t = ?, v = ?, arrivee = ? WHERE raid = ? AND compte = ?',
              (n, round(s, 1), r['m'] if arr else round(m, 1), t, v, arr, r['id'], i['compte']))


def direct(rid, compte, b):
    c, t = db(), time.time()
    r = _raid(rid, c)
    if not r:
        return INCONNUE
    if _phase(r, t) != 'encours':
        return '409 Conflict', {'erreur': 'course pas ouverte'}
    n, s = int(_nombre(b.get('n'), 1, r['total'], 0)), _nombre(b.get('s'), 0, 1e7)
    if not n or s is None:
        return '400 Bad Request', {'erreur': 'position invalide'}
    c.execute('BEGIN IMMEDIATE')
    i = _inscrit(c, rid, compte['id'])
    if not i:
        c.execute('ROLLBACK')
        return '403 Forbidden', {'erreur': 'pas inscrit'}
    dt = min(t - i['t'], 600) if i['t'] else 60
    _avancer(c, r, i, n, s, i['m'] + max(0, dt) * VMAX + 100, t, _nombre(b.get('v'), 0, 40, 0) if not b.get('stop') else -1)
    c.execute('COMMIT')
    j = _inscrit(c, rid, compte['id'])
    place = c.execute('SELECT COUNT(*) + 1 FROM inscrits WHERE raid = ? AND ((arrivee IS NOT NULL AND (? IS NULL OR arrivee < ?)) OR (arrivee IS NULL AND ? IS NULL AND m > ?))',
                      (rid, j['arrivee'], j['arrivee'], j['arrivee'], j['m'])).fetchone()[0]
    return '200 OK', {'m': j['m'], 'place': place, 'sur': c.execute('SELECT COUNT(*) FROM inscrits WHERE raid = ?', (rid,)).fetchone()[0], 'arrivee': j['arrivee']}


def recevoir_sortie(rid, compte, environ, q):
    """Trace du jour. Elle fait foi : si le réseau manquait en roulant, c'est elle qui fait avancer la place."""
    c, t = db(), time.time()
    r = _raid(rid, c)
    if not r:
        return INCONNUE
    if not _inscrit(c, rid, compte['id']):
        return '403 Forbidden', {'erreur': 'pas inscrit'}
    try:
        long_ = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        long_ = 0
    if not 0 < long_ <= TRACE_MAXI:
        return '413 Payload Too Large', {'erreur': 'trace vide ou trop grosse'}
    data = environ['wsgi.input'].read(long_)
    maxi = TETE.size + POINTS_MAXI * PT.size
    try:
        brut = gzip.GzipFile(fileobj=io.BytesIO(data)).read(maxi + 1) if data[:2] == b'\x1f\x8b' else data
        magie, nb, t0 = TETE.unpack_from(brut)
        if len(data) != long_ or magie != b'BRT1' or nb < 2 or len(brut) != TETE.size + nb * PT.size or len(brut) > maxi:
            raise ValueError
    except (ValueError, OSError, EOFError, struct.error, zlib.error):
        return '400 Bad Request', {'erreur': 'trace illisible'}
    pts = list(PT.iter_unpack(brut[TETE.size:]))
    debut, fin = t0 / 1000, t0 / 1000 + pts[-1][0] / 1000
    # une horloge en avance de quelques minutes reste acceptée ; une sortie d'avant le départ ou d'après la fin, non
    if not (r['depart'] - 300 <= debut <= fin <= min(t, r['fin']) + 300):
        return '409 Conflict', {'erreur': 'sortie hors des dates de la course'}
    sec, dp, ht, pa = 0.0, 0.0, 0, 0
    for a, b in zip(pts, pts[1:]):
        dt = (b[0] - a[0]) / 1000
        if dt < 0 or b[4] < a[4]:
            return '400 Bad Request', {'erreur': 'trace illisible'}
        if b[4] > a[4] and dt <= 30:
            sec += dt
        dp += max(0, b[3] - a[3]) / 10
        w = b[6] & 0x7fff
        pa += w > 0
        ht += w > 0 and b[6] >> 15
    d = (pts[-1][4] - pts[0][4]) / 10
    if d > (fin - debut) * VMAX + 100 or ht < pa * 0.5:
        return '400 Bad Request', {'erreur': 'sortie sans home-trainer ou vitesse impossible'}
    idr = int(_nombre(q.get('rid'), 1, 1e15, 0))
    n, s = int(_nombre(q.get('n'), 1, r['total'], 0)), _nombre(q.get('s'), 0, 1e7)
    if not idr or not n or s is None:
        return '400 Bad Request', {'erreur': 'demande invalide'}
    p = _chemin(rid, 'sorties', '%d-%d.gz' % (compte['id'], idr))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    corps = data if data[:2] == b'\x1f\x8b' else gzip.compress(brut)
    with open(p + '.part', 'wb') as f:
        f.write(corps)
    c.execute('BEGIN IMMEDIATE')
    try:
        i = _inscrit(c, rid, compte['id'])
        avant = c.execute('SELECT m0, points FROM sorties WHERE raid = ? AND compte = ? AND rid = ?', (rid, compte['id'], idr)).fetchone()
        if avant and avant['points'] > nb:                 # copie plus courte (autre page restée ouverte) : la plus complète reste
            c.execute('ROLLBACK')
            os.remove(p + '.part')
            return '200 OK', {'ok': True, 'garde': True}
        x = c.execute('SELECT m0, m FROM troncons WHERE raid = ? AND n = ?', (rid, n)).fetchone()
        m1 = min(r['m'], x['m0'] + min(s, x['m']))
        if m1 > i['m'] + 1:
            _avancer(c, r, i, n, s, i['m'] + d + 300, max(i['t'] or 0, fin), -1)
        else:
            c.execute('UPDATE inscrits SET v = -1, t = MAX(COALESCE(t, 0), ?) WHERE raid = ? AND compte = ?', (fin, rid, compte['id']))
        i = _inscrit(c, rid, compte['id'])
        m1 = min(m1, i['m'])
        c.execute('INSERT OR REPLACE INTO sorties VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                  (rid, compte['id'], idr, debut, fin, avant['m0'] if avant else max(0, m1 - d), m1, d, round(sec), round(dp), nb, len(corps)))
        os.replace(p + '.part', p)
        c.execute('COMMIT')
    except BaseException:
        if c.in_transaction:
            c.execute('ROLLBACK')
        raise
    return '200 OK', {'ok': True, 'm': i['m'], 'arrivee': i['arrivee']}


def chemin_sortie(rid, compte, idr):
    if not ID_RE.match(rid or '') or not idr.isdigit():
        return None
    p = _chemin(rid, 'sorties', '%d-%d.gz' % (compte['id'], int(idr)))
    return p if os.path.exists(p) else None


# ---------------------------------------------------------------- organisateur
def creer(b):
    t = time.time()
    titre, T = _texte(b.get('titre'), 80), b.get('troncons')
    depart = _nombre(b.get('depart'), t - 3600, t + 400 * 86400)
    fin = _nombre(b.get('fin'), t, t + 1200 * 86400)
    if not titre:
        return '400 Bad Request', {'erreur': 'donnez un nom à la course'}
    if depart is None or fin is None or fin < depart + 3600:
        return '400 Bad Request', {'erreur': 'dates de départ et de fin invalides'}
    if not isinstance(T, list) or not 1 <= len(T) <= TRONCONS_MAXI:
        return '400 Bad Request', {'erreur': 'parcours invalide'}
    L = []
    for k, x in enumerate(T, 1):
        m0, m = _nombre(x.get('m0'), 0, 5e7), _nombre(x.get('m'), 100, 2e6)
        if x.get('n') != k or m0 is None or m is None or (k == 1 and m0) or (L and not L[-1][1] < m0 <= L[-1][1] + L[-1][2] + 2000):
            return '400 Bad Request', {'erreur': 'il manque un tronçon, ou les tronçons ne se suivent pas (tronçon %d)' % k}
        L.append((k, m0, m, int(_nombre(x.get('dplus'), 0, 1e5, 0)), 1 if x.get('corse') else 0))
    rid = secrets.token_hex(6)
    c = db()
    c.execute('BEGIN IMMEDIATE')
    c.execute('INSERT INTO raids VALUES (?,?,?,?,?,?,?,?,?,?,?)', (rid, titre, _texte(b.get('texte'), 600), _texte(b.get('parcours'), 120) or 'Parcours', len(L),
                                                                   L[-1][1] + L[-1][2], int(_nombre(b.get('dplus'), 0, 1e6, sum(x[3] for x in L))), depart, fin, 'preparation', t))
    c.executemany('INSERT INTO troncons (raid, n, m0, m, dplus, corse) VALUES (?,?,?,?,?,?)', [(rid, *x) for x in L])
    c.execute('COMMIT')
    return '200 OK', {'id': rid}


def recevoir_pack(rid, n, environ):
    import partage
    c = db()
    if not _raid(rid, c) or not n.isdigit() or not c.execute('SELECT 1 FROM troncons WHERE raid = ? AND n = ?', (rid, int(n))).fetchone():
        return INCONNUE
    r = partage._recevoir(environ, _chemin(rid, 'packs', '%d.simvelo' % int(n)))
    if isinstance(r, str):
        return '400 Bad Request', {'erreur': r}
    c.execute('UPDATE troncons SET octets = ? WHERE raid = ? AND n = ?', (r[1], rid, int(n)))
    return '200 OK', {'ok': True}


def recevoir_trace(rid, n, b):
    c = db()
    if not _raid(rid, c) or not n.isdigit():
        return INCONNUE
    def ok(L, maxi):       # [lat, lon, m dans le tronçon]
        return isinstance(L, list) and 2 <= len(L) <= maxi and all(isinstance(p, list) and len(p) == 3 and all(isinstance(v, (int, float)) for v in p)
                                                                  and abs(p[0]) <= 90 and abs(p[1]) <= 180 for p in L)
    if not ok(b.get('grosse'), 600) or not ok(b.get('fine'), 20000):
        return '400 Bad Request', {'erreur': 'tracé invalide'}
    p = _chemin(rid, 'traces', '%d.json' % int(n))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + '.part', 'w', encoding='utf-8') as f:
        json.dump({'grosse': b['grosse'], 'fine': b['fine']}, f, separators=(',', ':'))
    os.replace(p + '.part', p)
    c.execute('UPDATE troncons SET trace = 1 WHERE raid = ? AND n = ?', (rid, int(n)))
    return '200 OK', {'ok': True}


def ouvrir(rid):
    c = db()
    if not _raid(rid, c):
        return INCONNUE
    m = [x[0] for x in c.execute('SELECT n FROM troncons WHERE raid = ? AND (trace = 0 OR (octets IS NULL AND corse = 0)) ORDER BY n', (rid,))]
    if m:
        return '409 Conflict', {'erreur': 'tronçons pas encore envoyés', 'manque': m}
    c.execute("UPDATE raids SET etat = 'ouverte' WHERE id = ? AND etat = 'preparation'", (rid,))
    return '200 OK', {'ok': True}


def manquants(rid):
    c = db()
    if not _raid(rid, c):
        return INCONNUE
    return '200 OK', {'manque': [x[0] for x in c.execute('SELECT n FROM troncons WHERE raid = ? AND (trace = 0 OR (octets IS NULL AND corse = 0)) ORDER BY n', (rid,))]}


def modifier(rid, b):
    c, t = db(), time.time()
    r = _raid(rid, c)
    if not r:
        return INCONNUE
    titre = _texte(b.get('titre'), 80) or r['titre']
    texte = _texte(b['texte'], 600) if 'texte' in b else r['texte']
    depart = _nombre(b.get('depart'), t - 60, t + 400 * 86400, r['depart']) if t < r['depart'] else r['depart']   # déjà partie : l'heure ne bouge plus
    fin = _nombre(b.get('fin'), t, t + 1200 * 86400, r['fin'])
    if fin < depart + 3600:
        return '400 Bad Request', {'erreur': 'dates de départ et de fin invalides'}
    c.execute('UPDATE raids SET titre = ?, texte = ?, depart = ?, fin = ? WHERE id = ?', (titre, texte, depart, fin, rid))
    return '200 OK', {'ok': True}


def annuler(rid):
    c = db()
    if not _raid(rid, c):
        return INCONNUE
    c.execute("UPDATE raids SET etat = 'annulee' WHERE id = ?", (rid,))
    shutil.rmtree(_chemin(rid, 'packs'), ignore_errors=True)
    return '200 OK', {'ok': True}


def supprimer(rid):
    """Seulement une course jamais ouverte, ou annulée : les traces des participants d'une vraie course ne partent pas d'un appui."""
    c = db()
    r = _raid(rid, c)
    if not r:
        return INCONNUE
    if r['etat'] == 'ouverte':
        return '409 Conflict', {'erreur': 'annulez d\'abord la course'}
    for tab in ('sorties', 'inscrits', 'troncons'):
        c.execute('DELETE FROM %s WHERE raid = ?' % tab, (rid,))
    c.execute('DELETE FROM raids WHERE id = ?', (rid,))
    shutil.rmtree(_chemin(rid), ignore_errors=True)
    return '200 OK', {'ok': True}


def entretien():
    if not os.path.exists(BASE):
        return
    for r in db().execute("SELECT id FROM raids WHERE fin < ?", (time.time() - PACKS_APRES,)).fetchall():
        shutil.rmtree(_chemin(r[0], 'packs'), ignore_errors=True)


def effacer_compte(cid):
    if not os.path.exists(BASE):
        return
    c = db()
    for r in c.execute('SELECT raid, rid FROM sorties WHERE compte = ?', (cid,)).fetchall():
        try:
            os.remove(_chemin(r['raid'], 'sorties', '%d-%d.gz' % (cid, r['rid'])))
        except OSError:
            pass
    c.execute('DELETE FROM sorties WHERE compte = ?', (cid,))
    c.execute('DELETE FROM inscrits WHERE compte = ?', (cid,))


# ---------------------------------------------------------------- adresses
def traiter(environ, parts, meth, compte, corps_json):
    """Rend (code, objet) ou ('fichier', chemin)."""
    from urllib.parse import parse_qs
    q = {a: b[0] for a, b in parse_qs(environ.get('QUERY_STRING', '')).items()}
    P = parts[2:]
    rid, quoi, x = (P + [None] * 3)[:3]
    if len(P) > 3:
        return INCONNUE
    if meth == 'GET':
        if not P:
            return liste(compte)
        if quoi == 'carte' and x is None:
            return carte(rid, q.get('leger') == '1', compte)
        if quoi == 'trace' and x:
            return trace_fine(rid, x)
        if quoi == 'journal' and x is None:
            return journal(rid)
    if not compte:
        return '401 Unauthorized', {'erreur': 'connectez-vous', 'compte_requis': True}
    if meth == 'GET':
        if quoi == 'moi':
            return moi(rid, compte)
        if quoi == 'pack' and x:
            p, err = chemin_pack(rid, x, compte)
            return ('fichier', p) if p else ('403 Forbidden', {'erreur': err})
        if quoi == 'sortie' and x:
            p = chemin_sortie(rid, compte, x)
            return ('fichier', p) if p else ('404 Not Found', {'erreur': 'sortie introuvable'})
        if quoi == 'manquants' and est_admin(compte):
            return manquants(rid)
        return INCONNUE
    if meth != 'POST':
        return INCONNUE
    if quoi == 'direct':
        return direct(rid, compte, corps_json(1000))
    if quoi == 'sortie':
        return recevoir_sortie(rid, compte, environ, q)
    if quoi == 'inscription':
        return inscrire(rid, compte, corps_json(2000))
    if quoi == 'desinscription':
        return desinscrire(rid, compte)
    if not est_admin(compte):
        return '403 Forbidden', {'erreur': 'réservé à l\'organisateur'}
    if not P:
        return creer(corps_json(200000))
    if quoi == 'pack' and x:
        return recevoir_pack(rid, x, environ)
    if quoi == 'trace' and x:
        return recevoir_trace(rid, x, corps_json(2000000))
    f = {'ouvrir': ouvrir, 'annuler': annuler, 'supprimer': supprimer}.get(quoi)
    if f:
        return f(rid)
    if quoi == 'modifier':
        return modifier(rid, corps_json(4000))
    return INCONNUE
