# Briko-ride café, le comptoir (serveur 1.11.0, demande de Patrick le 2026-12-21) : le réseau social du café.
#   - chaque sortie terminée devient une publication (parcours, chiffres, tracé), visible des copains et des abonnés ;
#   - le cycliste peut y ajouter un mot et des photos ;
#   - bravos 👏 et commentaires ; abonnements (suivre quelqu'un sans être copains) ;
#   - les « sujets » : seul l'administrateur (Patrick) en crée, tout le monde peut y répondre ;
#   - signaler / bloquer / effacer, et modération par Patrick sur /cafe-admin (même page que le café).
#
#   GET  /api/cafe/comptoir?avant=id        -> {posts, facebook, admin}
#   GET  /api/cafe/post/<id>                -> {post, commentaires}
#   POST /api/cafe/publier                  {titre, texte, photos[]}           (sujet, administrateur seulement)
#   POST /api/cafe/post/<id>/modifier       {texte, photos[]}                  (sa propre sortie, ou l'administrateur)
#   POST /api/cafe/post/<id>/bravo          -> {bravo, n}                      (bascule)
#   POST /api/cafe/post/<id>/commenter      {texte}
#   POST /api/cafe/post/<id>/effacer        (auteur ou administrateur)
#   POST /api/cafe/commentaire/<id>/effacer (auteur du commentaire, auteur de la publication, ou administrateur)
#   POST /api/cafe/suivre                   {pseudo, oui}
#   GET  /api/cafe/profil/<pseudo>          -> {pseudo, abonnes, abonnements, suivi, sorties, km, posts}
#   POST /api/cafe/photo                    corps = image JPEG (≤ 700 Ko) -> {nom}
#   GET  /api/cafe/photo/<nom>              l'image (nom aléatoire, impossible à deviner)
import json, os, re, secrets, time
import commun as C
import cafe as F

PHOTOS = os.path.join(C.DONNEES, 'cafe-photos')
PHOTO_MAX = 700_000
PHOTOS_JOUR = 40
PHOTOS_POST = 6
COMM_MAX = 500
TEXTE_POST = 1500
NOM_RE = re.compile(r'^[A-Za-z0-9_-]{20,40}\.jpg$')


def db():
    c = F.db()
    c.executescript('''
    CREATE TABLE IF NOT EXISTS abonnements (a INTEGER NOT NULL, b INTEGER NOT NULL, quand REAL NOT NULL, PRIMARY KEY (a, b));
    CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, auteur INTEGER NOT NULL, genre TEXT NOT NULL, quand REAL NOT NULL,
        titre TEXT, texte TEXT, photos TEXT, sortie INTEGER, parcours TEXT, km REAL, dplus INTEGER, duree INTEGER, watts INTEGER,
        trace TEXT, epingle INTEGER NOT NULL DEFAULT 0, efface INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS posts_quand ON posts (quand);
    CREATE INDEX IF NOT EXISTS posts_auteur ON posts (auteur, quand);
    CREATE TABLE IF NOT EXISTS bravos (post INTEGER NOT NULL, compte INTEGER NOT NULL, quand REAL NOT NULL, PRIMARY KEY (post, compte));
    CREATE TABLE IF NOT EXISTS commentaires (id INTEGER PRIMARY KEY, post INTEGER NOT NULL, auteur INTEGER NOT NULL, texte TEXT NOT NULL,
        quand REAL NOT NULL, efface INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS comm_post ON commentaires (post, id);
    CREATE TABLE IF NOT EXISTS photos (nom TEXT PRIMARY KEY, compte INTEGER NOT NULL, quand REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS reglages_cafe (cle TEXT PRIMARY KEY, valeur TEXT);
    ''')
    cols = {r[1] for r in c.execute('PRAGMA table_info(signalements)').fetchall()}
    for col in ('post', 'commentaire'):
        if col not in cols:
            try:
                c.execute(f'ALTER TABLE signalements ADD COLUMN {col} INTEGER')
            except Exception:
                pass
    cols = {r[1] for r in c.execute('PRAGMA table_info(profils)').fetchall()}
    if 'vu_comptoir' not in cols:
        try:
            c.execute('ALTER TABLE profils ADD COLUMN vu_comptoir REAL')
        except Exception:
            pass
    return c


def reglage(c, cle):
    r = c.execute('SELECT valeur FROM reglages_cafe WHERE cle = ?', (cle,)).fetchone()
    return r[0] if r else ''


def _photos(x, cid, c, admin):
    if not isinstance(x, list):
        return []
    out = []
    for n in x[:PHOTOS_POST]:
        n = str(n)
        if NOM_RE.match(n):
            r = c.execute('SELECT compte FROM photos WHERE nom = ?', (n,)).fetchone()
            if r and (r[0] == cid or admin):
                out.append(n)
    return out


def _visibles_sql():
    """Publications que le compte ? peut voir : sujets, les siennes, celles de ses copains et de ceux qu'il suit."""
    return """(p.genre = 'sujet' OR p.auteur = :moi
               OR p.auteur IN (SELECT b FROM liens WHERE a = :moi AND etat = 'ami')
               OR p.auteur IN (SELECT b FROM abonnements WHERE a = :moi))
              AND p.efface = 0
              AND p.auteur NOT IN (SELECT b FROM blocages WHERE a = :moi) AND p.auteur NOT IN (SELECT a FROM blocages WHERE b = :moi)
              AND (pr.banni = 0 OR pr.banni IS NULL)"""


def _vue(c, r, moi, admin, tous_comm=False):
    pid = r['id']
    n_b = c.execute('SELECT COUNT(*) FROM bravos WHERE post = ?', (pid,)).fetchone()[0]
    mb = c.execute('SELECT 1 FROM bravos WHERE post = ? AND compte = ?', (pid, moi)).fetchone() is not None
    qui_b = [x[0] for x in c.execute('SELECT pr.pseudo FROM bravos b JOIN profils pr ON pr.compte = b.compte WHERE b.post = ? '
                                     'ORDER BY b.quand DESC LIMIT 3', (pid,)).fetchall()]
    n_c = c.execute('SELECT COUNT(*) FROM commentaires WHERE post = ? AND efface = 0', (pid,)).fetchone()[0]
    lim = '' if tous_comm else ' LIMIT 2'
    comms = c.execute(f'''SELECT * FROM (SELECT cm.id, cm.texte, cm.quand, cm.auteur, pr.pseudo FROM commentaires cm
                          LEFT JOIN profils pr ON pr.compte = cm.auteur
                          WHERE cm.post = ? AND cm.efface = 0 AND (pr.banni = 0 OR pr.banni IS NULL)
                          AND cm.auteur NOT IN (SELECT b FROM blocages WHERE a = ?) ORDER BY cm.id DESC{lim}) ORDER BY id''',
                      (pid, moi)).fetchall()
    v = {'id': pid, 'genre': r['genre'], 'de': r['pseudo'] or '?', 'moi': r['auteur'] == moi, 'quand': r['quand'],
         'titre': r['titre'], 'texte': r['texte'], 'photos': json.loads(r['photos'] or '[]'), 'epingle': bool(r['epingle']),
         'bravos': n_b, 'mon_bravo': mb, 'qui_bravo': qui_b, 'n_comm': n_c,
         'comm': [{'id': x['id'], 'de': x['pseudo'] or '?', 'texte': x['texte'], 'quand': x['quand'],
                   'peut_effacer': admin or x['auteur'] == moi or r['auteur'] == moi} for x in comms],
         'peut_modifier': admin or r['auteur'] == moi}
    if r['genre'] == 'sortie':
        v['sortie'] = {'parcours': r['parcours'], 'km': r['km'], 'dplus': r['dplus'], 'duree': r['duree'], 'watts': r['watts']}
        v['trace'] = json.loads(r['trace']) if r['trace'] else None
    return v


def comptoir(compte, q, admin):
    c, moi = db(), compte['id']
    try:
        avant = int(q.get('avant') or 0)
    except ValueError:
        avant = 0
    cond = _visibles_sql() + (' AND p.id < :avant' if avant else '')
    rows = c.execute(f'''SELECT p.*, pr.pseudo FROM posts p LEFT JOIN profils pr ON pr.compte = p.auteur WHERE {cond}
                         ORDER BY {"p.epingle DESC, " if not avant else ""}p.id DESC LIMIT 15''', {'moi': moi, 'avant': avant}).fetchall()
    posts = [_vue(c, r, moi, admin) for r in rows]
    if not avant:
        c.execute('UPDATE profils SET vu_comptoir = ? WHERE compte = ?', (time.time(), moi))
    return '200 OK', {'posts': posts, 'admin': admin, 'facebook': reglage(c, 'facebook'), 'fin': len(rows) < 15}


def nouveautes(c, moi):
    """Nombre de nouveautés au comptoir depuis la dernière visite (pour la pastille de l'onglet)."""
    r = c.execute('SELECT vu_comptoir FROM profils WHERE compte = ?', (moi,)).fetchone()
    vu = (r[0] if r else None) or 0
    n = c.execute(f'''SELECT COUNT(*) FROM posts p LEFT JOIN profils pr ON pr.compte = p.auteur
                      WHERE {_visibles_sql()} AND p.auteur != :moi AND p.quand > :vu''', {'moi': moi, 'vu': vu}).fetchone()[0]
    n += c.execute('''SELECT COUNT(*) FROM commentaires cm JOIN posts p ON p.id = cm.post
                      WHERE p.auteur = ? AND cm.auteur != ? AND cm.quand > ? AND cm.efface = 0''', (moi, moi, vu)).fetchone()[0]
    n += c.execute('''SELECT COUNT(*) FROM bravos b JOIN posts p ON p.id = b.post
                      WHERE p.auteur = ? AND b.compte != ? AND b.quand > ?''', (moi, moi, vu)).fetchone()[0]
    return n


def _post_visible(c, pid, moi):
    return c.execute(f'''SELECT p.*, pr.pseudo FROM posts p LEFT JOIN profils pr ON pr.compte = p.auteur
                         WHERE p.id = :id AND {_visibles_sql()}''', {'moi': moi, 'id': pid}).fetchone()


def lire_post(compte, pid, admin):
    c = db()
    r = _post_visible(c, pid, compte['id'])
    if not r:
        return '404 Not Found', {'erreur': 'publication introuvable'}
    return '200 OK', {'post': _vue(c, r, compte['id'], admin, True)}


def _ecrivain(c, cid):
    p = F._profil(c, cid)
    if not p:
        return ('400 Bad Request', {'erreur': 'choisissez d\'abord un pseudo'}), None
    if p['banni']:
        return ('403 Forbidden', {'erreur': 'compte suspendu du café'}), None
    return None, p


def publier(compte, b, admin):
    if not admin:
        return '403 Forbidden', {'erreur': 'seul l\'administrateur crée les sujets'}
    c = db()
    err, _ = _ecrivain(c, compte['id'])
    if err:
        return err
    titre = F._texte(b.get('titre'), 120)
    texte = _texte_long(b.get('texte'), TEXTE_POST)
    if not titre:
        return '400 Bad Request', {'erreur': 'il faut un titre'}
    c.execute("INSERT INTO posts (auteur, genre, quand, titre, texte, photos, epingle) VALUES (?, 'sujet', ?, ?, ?, ?, ?)",
              (compte['id'], time.time(), titre, texte, json.dumps(_photos(b.get('photos'), compte['id'], c, True)), 1 if b.get('epingle') else 0))
    return '200 OK', {'ok': True}


def _texte_long(x, n):
    """Comme F._texte, mais garde les retours à la ligne (au plus 2 d'affilée)."""
    s = re.sub(r'[\x00-\x09\x0b-\x1f\x7f]+', ' ', str(x or '')).strip()[:n]
    return re.sub(r'\n{3,}', '\n\n', s)


def modifier(compte, pid, b, admin):
    c = db()
    r = c.execute('SELECT * FROM posts WHERE id = ? AND efface = 0', (pid,)).fetchone()
    if not r or not (admin or r['auteur'] == compte['id']):
        return '404 Not Found', {'erreur': 'publication introuvable'}
    err, _ = _ecrivain(c, compte['id'])
    if err:
        return err
    texte = _texte_long(b.get('texte'), TEXTE_POST)
    photos = _photos(b.get('photos'), compte['id'], c, admin) if 'photos' in b else json.loads(r['photos'] or '[]')
    titre = F._texte(b.get('titre'), 120) if r['genre'] == 'sujet' and b.get('titre') else r['titre']
    ep = (1 if b.get('epingle') else 0) if admin and 'epingle' in b else r['epingle']
    c.execute('UPDATE posts SET texte = ?, photos = ?, titre = ?, epingle = ? WHERE id = ?', (texte, json.dumps(photos), titre, ep, pid))
    return '200 OK', {'ok': True}


def bravo(compte, pid):
    c, moi = db(), compte['id']
    if not _post_visible(c, pid, moi):
        return '404 Not Found', {'erreur': 'publication introuvable'}
    err, _ = _ecrivain(c, moi)
    if err:
        return err
    if c.execute('SELECT 1 FROM bravos WHERE post = ? AND compte = ?', (pid, moi)).fetchone():
        c.execute('DELETE FROM bravos WHERE post = ? AND compte = ?', (pid, moi))
        oui = False
    else:
        c.execute('INSERT INTO bravos (post, compte, quand) VALUES (?, ?, ?)', (pid, moi, time.time()))
        oui = True
    return '200 OK', {'bravo': oui, 'n': c.execute('SELECT COUNT(*) FROM bravos WHERE post = ?', (pid,)).fetchone()[0]}


def commenter(compte, pid, b):
    c, moi, t = db(), compte['id'], time.time()
    if not _post_visible(c, pid, moi):
        return '404 Not Found', {'erreur': 'publication introuvable'}
    err, _ = _ecrivain(c, moi)
    if err:
        return err
    texte = _texte_long(b.get('texte'), COMM_MAX)
    if not texte:
        return '400 Bad Request', {'erreur': 'commentaire vide'}
    der = c.execute('SELECT MAX(quand), COUNT(*) FROM commentaires WHERE auteur = ? AND quand > ?', (moi, t - 3600)).fetchone()
    if der[0] and t - der[0] < 3:
        return '429 Too Many Requests', {'erreur': 'doucement : un commentaire toutes les 3 secondes'}
    if der[1] >= 60:
        return '429 Too Many Requests', {'erreur': 'trop de commentaires cette heure-ci'}
    c.execute('INSERT INTO commentaires (post, auteur, texte, quand) VALUES (?, ?, ?, ?)', (pid, moi, texte, t))
    return '200 OK', {'ok': True}


def effacer_post(compte, pid, admin):
    c = db()
    r = c.execute('SELECT auteur FROM posts WHERE id = ?', (pid,)).fetchone()
    if not r or not (admin or r[0] == compte['id']):
        return '404 Not Found', {'erreur': 'publication introuvable'}
    c.execute('UPDATE posts SET efface = 1 WHERE id = ?', (pid,))
    return '200 OK', {'ok': True}


def effacer_commentaire(compte, cmid, admin):
    c = db()
    r = c.execute('SELECT cm.auteur, p.auteur AS pa FROM commentaires cm JOIN posts p ON p.id = cm.post WHERE cm.id = ?', (cmid,)).fetchone()
    if not r or not (admin or compte['id'] in (r[0], r[1])):
        return '404 Not Found', {'erreur': 'commentaire introuvable'}
    c.execute('UPDATE commentaires SET efface = 1 WHERE id = ?', (cmid,))
    return '200 OK', {'ok': True}


def suivre(compte, b):
    c, moi = db(), compte['id']
    p = F._par_pseudo(c, b.get('pseudo'))
    if not p or p['banni'] or p['compte'] == moi or F._bloque(c, moi, p['compte']):
        return '404 Not Found', {'erreur': 'aucun cycliste avec ce pseudo'}
    if b.get('oui', True):
        err, _ = _ecrivain(c, moi)
        if err:
            return err
        n = c.execute('SELECT COUNT(*) FROM abonnements WHERE a = ?', (moi,)).fetchone()[0]
        if n >= 1000:
            return '403 Forbidden', {'erreur': 'trop d\'abonnements'}
        c.execute('INSERT OR REPLACE INTO abonnements (a, b, quand) VALUES (?, ?, ?)', (moi, p['compte'], time.time()))
    else:
        c.execute('DELETE FROM abonnements WHERE a = ? AND b = ?', (moi, p['compte']))
    return '200 OK', {'suivi': bool(b.get('oui', True))}


def profil(compte, pseudo, admin):
    c, moi = db(), compte['id']
    p = F._par_pseudo(c, pseudo)
    if not p or p['banni'] or F._bloque(c, moi, p['compte']):
        return '404 Not Found', {'erreur': 'aucun cycliste avec ce pseudo'}
    a = p['compte']
    tot = c.execute('SELECT COUNT(*), COALESCE(SUM(km), 0), COALESCE(SUM(dplus), 0) FROM sorties WHERE compte = ?', (a,)).fetchone()
    rows = c.execute(f'''SELECT p.*, pr.pseudo FROM posts p LEFT JOIN profils pr ON pr.compte = p.auteur
                         WHERE p.auteur = :a AND {_visibles_sql()} ORDER BY p.id DESC LIMIT 10''', {'moi': moi, 'a': a}).fetchall()
    return '200 OK', {
        'pseudo': p['pseudo'], 'moi': a == moi, 'copain': F._amis(c, moi, a),
        'suivi': c.execute('SELECT 1 FROM abonnements WHERE a = ? AND b = ?', (moi, a)).fetchone() is not None,
        'abonnes': c.execute('SELECT COUNT(*) FROM abonnements WHERE b = ?', (a,)).fetchone()[0],
        'abonnements': c.execute('SELECT COUNT(*) FROM abonnements WHERE a = ?', (a,)).fetchone()[0],
        'sorties': tot[0], 'km': round(tot[1], 1), 'dplus': int(tot[2]), 'posts': [_vue(c, r, moi, admin) for r in rows]}


def recevoir_photo(compte, corps):
    c, t = db(), time.time()
    err, _ = _ecrivain(c, compte['id'])
    if err:
        return err
    if not corps or len(corps) > PHOTO_MAX or not corps.startswith(b'\xff\xd8'):
        return '400 Bad Request', {'erreur': 'photo JPEG de 700 Ko au plus'}
    n = c.execute('SELECT COUNT(*) FROM photos WHERE compte = ? AND quand > ?', (compte['id'], t - 86400)).fetchone()[0]
    if n >= PHOTOS_JOUR:
        return '429 Too Many Requests', {'erreur': 'trop de photos aujourd\'hui'}
    os.makedirs(PHOTOS, exist_ok=True)
    nom = secrets.token_urlsafe(18) + '.jpg'
    with open(os.path.join(PHOTOS, nom), 'wb') as f:
        f.write(corps)
    c.execute('INSERT INTO photos (nom, compte, quand) VALUES (?, ?, ?)', (nom, compte['id'], t))
    return '200 OK', {'nom': nom}


def chemin_photo(nom):
    if not NOM_RE.match(nom or ''):
        return None
    f = os.path.join(PHOTOS, nom)
    return f if os.path.isfile(f) else None


# ---------------- appelé par cafe.py ----------------

def sortie_terminee(c, cid, sortie_id):
    """Crée (ou met à jour, si la sortie a été reprise) la publication d'une sortie terminée."""
    try:
        db()   # tables à jour
        s = c.execute('SELECT * FROM sorties WHERE id = ?', (sortie_id,)).fetchone()
        if not s:
            return
        se = F._seance(c, cid)
        tr = None
        if se and se.get('trace'):
            pts = json.loads(se['trace'])
            pas = max(1, len(pts) // 300)
            tr = json.dumps(pts[::pas] + ([pts[-1]] if (len(pts) - 1) % pas else []), separators=(',', ':'))
        r = c.execute("SELECT id FROM posts WHERE genre = 'sortie' AND sortie = ?", (sortie_id,)).fetchone()
        if r:
            c.execute('UPDATE posts SET km = ?, dplus = ?, duree = ?, watts = ?, trace = COALESCE(?, trace) WHERE id = ?',
                      (s['km'], s['dplus'], s['duree'], s['watts'], tr, r[0]))
        else:
            c.execute('''INSERT INTO posts (auteur, genre, quand, sortie, parcours, km, dplus, duree, watts, trace, photos)
                         VALUES (?, 'sortie', ?, ?, ?, ?, ?, ?, ?, ?, '[]')''',
                      (cid, s['quand'], sortie_id, s['parcours'], s['km'], s['dplus'], s['duree'], s['watts'], tr))
    except Exception:
        pass


def entretien(c, t):
    try:
        db()
        vieux = [r[0] for r in c.execute("SELECT id FROM posts WHERE genre = 'sortie' AND quand < ?", (t - 400 * 86400,)).fetchall()]
        for pid in vieux:
            c.execute('DELETE FROM bravos WHERE post = ?', (pid,))
            c.execute('DELETE FROM commentaires WHERE post = ?', (pid,))
            c.execute('DELETE FROM posts WHERE id = ?', (pid,))
        # photos jamais utilisées depuis 2 jours, ou dont la publication est effacée depuis longtemps : fichiers supprimés
        utilisees = set()
        for (ph,) in c.execute('SELECT photos FROM posts WHERE efface = 0').fetchall():
            utilisees.update(json.loads(ph or '[]'))
        for nom, q in c.execute('SELECT nom, quand FROM photos WHERE quand < ?', (t - 2 * 86400,)).fetchall():
            if nom not in utilisees:
                try:
                    os.remove(os.path.join(PHOTOS, nom))
                except OSError:
                    pass
                c.execute('DELETE FROM photos WHERE nom = ?', (nom,))
    except Exception:
        pass


def effacer_compte(c, cid):
    try:
        db()
        for (ph,) in c.execute('SELECT nom FROM photos WHERE compte = ?', (cid,)).fetchall():
            try:
                os.remove(os.path.join(PHOTOS, ph))
            except OSError:
                pass
        for sql in ('DELETE FROM photos WHERE compte = ?', 'DELETE FROM abonnements WHERE a = ? OR b = ?', 'DELETE FROM bravos WHERE compte = ?',
                    'DELETE FROM commentaires WHERE auteur = ?', 'DELETE FROM posts WHERE auteur = ?'):
            c.execute(sql, (cid,) * sql.count('?'))
    except Exception:
        pass


# ---------------- modération ----------------

def moderer(c, a, x, form):
    if a == 'effacer_post':
        c.execute('UPDATE posts SET efface = 1 WHERE id = ?', (x,))
        c.execute('UPDATE signalements SET traite = 1 WHERE post = ?', (x,))
    elif a == 'effacer_comm':
        c.execute('UPDATE commentaires SET efface = 1 WHERE id = ?', (x,))
        c.execute('UPDATE signalements SET traite = 1 WHERE commentaire = ?', (x,))
    elif a == 'facebook':
        v = F._texte(form.get('valeur'), 200)
        if v and not v.startswith('https://'):
            v = ''
        c.execute('INSERT OR REPLACE INTO reglages_cafe (cle, valeur) VALUES (?, ?)', ('facebook', v))


def admin_html(c, bouton, e, jour):
    db()
    posts = []
    for r in c.execute('''SELECT p.*, pr.pseudo FROM posts p LEFT JOIN profils pr ON pr.compte = p.auteur
                          WHERE p.efface = 0 AND (p.genre = 'sujet' OR p.texte != '' OR p.photos != '[]') ORDER BY p.id DESC LIMIT 60''').fetchall():
        ph = ' '.join(f'<a href="api/cafe/photo/{e(n)}" target=_blank>📷</a>' for n in json.loads(r['photos'] or '[]'))
        quoi = f'<b>{e(r["titre"])}</b><br>' if r['titre'] else (f'Sortie {e(r["parcours"] or "")}<br>' if r['genre'] == 'sortie' else '')
        posts.append(f'<tr><td>{jour(r["quand"])}</td><td>{e(r["pseudo"] or "?")}</td><td>{quoi}{e(r["texte"] or "")} {ph}</td>'
                     f'<td>{bouton("effacer_post", r["id"], "Effacer")}{bouton("bannir", r["auteur"], "Suspendre l’auteur")}</td></tr>')
    comms = []
    for r in c.execute('''SELECT cm.*, pr.pseudo FROM commentaires cm LEFT JOIN profils pr ON pr.compte = cm.auteur
                          WHERE cm.efface = 0 ORDER BY cm.id DESC LIMIT 100''').fetchall():
        comms.append(f'<tr><td>{jour(r["quand"])}</td><td>{e(r["pseudo"] or "?")}</td><td>{e(r["texte"])}</td>'
                     f'<td>{bouton("effacer_comm", r["id"], "Effacer")}{bouton("bannir", r["auteur"], "Suspendre l’auteur")}</td></tr>')
    fb = e(reglage(c, 'facebook'))
    return f'''<h2>Le comptoir : publications avec texte ou photos</h2>
<table><tr><th>Quand</th><th>De</th><th>Contenu</th><th></th></tr>{"".join(posts) or "<tr><td colspan=4>Aucune.</td></tr>"}</table>
<h2>Commentaires</h2>
<table><tr><th>Quand</th><th>De</th><th>Texte</th><th></th></tr>{"".join(comms) or "<tr><td colspan=4>Aucun.</td></tr>"}</table>
<h2>Page Facebook BRIKO-RIDE ULTRA</h2>
<form method=post><input type=hidden name=action value=facebook><input type=hidden name=id value=0>
<input name=valeur value="{fb}" placeholder="https://www.facebook.com/…" style="width:60%"> <button>Enregistrer</button></form>
<p style="color:#888">Ce lien apparaît dans le café (« Suivez-nous sur Facebook »). Laisser vide pour le cacher.</p>'''
