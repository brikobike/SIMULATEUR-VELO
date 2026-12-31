# Comptes et crédits d'import (version payante).
# Un compte = une adresse e-mail. Connexion sans mot de passe : un code à 6 chiffres envoyé par e-mail
# donne un « jeton » gardé par l'appli. Un crédit = l'import (la conversion) d'un fichier GPX.
# Base SQLite (module standard de Python) dans DONNEES/comptes.db : rien à créer chez l'hébergeur.
import hashlib, hmac, os, re, secrets, sqlite3, time
import commun as C

BASE = os.path.join(C.DONNEES, 'comptes.db')
CODE_MINUTES = 15
CODE_ESSAIS = 5
EMAIL_RE = re.compile(r'^[^@\s<>"\']{1,64}@[^@\s<>"\']{1,190}\.[a-zA-Z]{2,24}$')


def _h(x):
    return hashlib.sha256(x.encode('utf-8')).hexdigest()


def db():
    os.makedirs(C.DONNEES, exist_ok=True)
    c = sqlite3.connect(BASE, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.executescript('''
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS comptes (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, credits INTEGER NOT NULL DEFAULT 0,
        cree REAL NOT NULL, vu REAL, cgv REAL);
    CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, code_h TEXT NOT NULL, expire REAL NOT NULL, essais INTEGER NOT NULL DEFAULT 0,
        envoye REAL NOT NULL, ip TEXT);
    CREATE TABLE IF NOT EXISTS jetons (jeton_h TEXT PRIMARY KEY, compte INTEGER NOT NULL, cree REAL NOT NULL, vu REAL);
    CREATE TABLE IF NOT EXISTS mouvements (id INTEGER PRIMARY KEY, compte INTEGER NOT NULL, quand REAL NOT NULL, credits INTEGER NOT NULL,
        motif TEXT NOT NULL, ref TEXT, montant_cts INTEGER);
    CREATE UNIQUE INDEX IF NOT EXISTS mouv_ref ON mouvements(ref) WHERE ref IS NOT NULL;
    CREATE TABLE IF NOT EXISTS envois (ip TEXT, quand REAL);
    ''')
    return c


def email_valide(e):
    e = (e or '').strip().lower()
    return e if EMAIL_RE.match(e) else None


def demander_code(email, ip):
    """Prépare un code de connexion. Rend (code, None) ou (None, message d'erreur)."""
    c = db()
    t = time.time()
    c.execute('DELETE FROM envois WHERE quand < ?', (t - 3600,))
    if c.execute('SELECT COUNT(*) FROM envois WHERE ip = ?', (ip,)).fetchone()[0] >= 10:
        return None, 'trop de demandes, réessayez dans une heure'
    r = c.execute('SELECT envoye FROM codes WHERE email = ?', (email,)).fetchone()
    if r and t - r['envoye'] < 45:
        return None, 'un code vient d\'être envoyé, patientez une minute'
    code = f'{secrets.randbelow(1_000_000):06d}'
    c.execute('INSERT OR REPLACE INTO codes (email, code_h, expire, essais, envoye, ip) VALUES (?,?,?,?,?,?)',
              (email, _h(email + ':' + code), t + CODE_MINUTES * 60, 0, t, ip))
    c.execute('INSERT INTO envois VALUES (?,?)', (ip, t))
    return code, None


def verifier_code(email, code):
    """Rend (jeton, compte) ou (None, message d'erreur). Crée le compte à la première connexion."""
    c = db()
    t = time.time()
    r = c.execute('SELECT * FROM codes WHERE email = ?', (email,)).fetchone()
    if not r or r['expire'] < t:
        return None, 'code expiré : demandez-en un nouveau'
    if r['essais'] >= CODE_ESSAIS:
        return None, 'trop d\'essais : demandez un nouveau code'
    if not hmac.compare_digest(r['code_h'], _h(email + ':' + (code or '').strip())):
        c.execute('UPDATE codes SET essais = essais + 1 WHERE email = ?', (email,))
        return None, 'code incorrect'
    c.execute('DELETE FROM codes WHERE email = ?', (email,))
    cpt = c.execute('SELECT * FROM comptes WHERE email = ?', (email,)).fetchone()
    if not cpt:
        cur = c.execute('INSERT INTO comptes (email, credits, cree) VALUES (?,?,?)', (email, 0, t))
        cid = cur.lastrowid
        offerts = int(C.reglages().get('credits_offerts') or 0)
        if offerts > 0:
            mouvement(cid, offerts, 'offert', 'bienvenue-%d' % cid)
    else:
        cid = cpt['id']
    jeton = secrets.token_urlsafe(32)
    c.execute('INSERT INTO jetons VALUES (?,?,?,?)', (_h(jeton), cid, t, t))
    return jeton, lire(cid)


def compte_du_jeton(jeton):
    if not jeton or len(jeton) > 100:
        return None
    c = db()
    r = c.execute('SELECT compte FROM jetons WHERE jeton_h = ?', (_h(jeton),)).fetchone()
    if not r:
        return None
    t = time.time()
    c.execute('UPDATE jetons SET vu = ? WHERE jeton_h = ?', (t, _h(jeton)))
    c.execute('UPDATE comptes SET vu = ? WHERE id = ?', (t, r['compte']))
    return lire(r['compte'])


def lire(cid):
    r = db().execute('SELECT id, email, credits, cree, cgv FROM comptes WHERE id = ?', (cid,)).fetchone()
    return dict(r) if r else None


def historique(cid):
    rows = db().execute('SELECT quand, credits, motif, montant_cts FROM mouvements WHERE compte = ? ORDER BY quand DESC LIMIT 50',
                        (cid,)).fetchall()
    return [dict(r) for r in rows]


def mouvement(cid, credits, motif, ref=None, montant_cts=None):
    """Ajoute (ou retire) des crédits. ref unique : un même paiement n'est jamais compté deux fois.
    Rend False si le mouvement existait déjà ou si le solde deviendrait négatif."""
    c = db()
    c.execute('BEGIN IMMEDIATE')
    try:
        if ref and c.execute('SELECT 1 FROM mouvements WHERE ref = ?', (ref,)).fetchone():
            c.execute('ROLLBACK')
            return False
        r = c.execute('SELECT credits FROM comptes WHERE id = ?', (cid,)).fetchone()
        if not r or r['credits'] + credits < 0:
            c.execute('ROLLBACK')
            return False
        c.execute('UPDATE comptes SET credits = credits + ? WHERE id = ?', (credits, cid))
        c.execute('INSERT INTO mouvements (compte, quand, credits, motif, ref, montant_cts) VALUES (?,?,?,?,?,?)',
                  (cid, time.time(), credits, motif, ref, montant_cts))
        c.execute('COMMIT')
        return True
    except Exception:
        c.execute('ROLLBACK')
        raise


def accepter_cgv(cid):
    db().execute('UPDATE comptes SET cgv = ? WHERE id = ?', (time.time(), cid))


def deconnecter(jeton):
    db().execute('DELETE FROM jetons WHERE jeton_h = ?', (_h(jeton),))


def supprimer(cid):
    """Droit à l'effacement (RGPD). Les achats restent dans Stripe (obligation comptable), sans lien avec l'appli."""
    try:
        import droits
        droits.effacer_compte(cid)
    except Exception:
        pass
    try:
        import circuits
        circuits.effacer_compte((lire(cid) or {}).get('email', ''))
    except Exception:
        pass
    c = db()
    c.execute('DELETE FROM jetons WHERE compte = ?', (cid,))
    c.execute('DELETE FROM mouvements WHERE compte = ?', (cid,))
    c.execute('DELETE FROM comptes WHERE id = ?', (cid,))
    try:
        import synchro
        synchro.effacer_compte(cid)
    except Exception:
        pass
    try:
        import courses
        courses.effacer_compte(cid)
    except Exception:
        pass
    try:
        import raid
        raid.effacer_compte(cid)
    except Exception:
        pass
    try:
        import rappels
        rappels.effacer_compte(cid)
    except Exception:
        pass
    try:
        import partage
        partage.effacer_compte(cid)
    except Exception:
        pass
    try:
        import amis
        amis.effacer_compte(cid)
    except Exception:
        pass
    try:
        import cafe
        cafe.effacer_compte(cid)
    except Exception:
        pass


def nettoyer():
    """Appelé par le travailleur : comptes inactifs depuis 3 ans effacés, jetons inutilisés depuis 1 an aussi."""
    c = db()
    t = time.time()
    c.execute('DELETE FROM codes WHERE expire < ?', (t - 86400,))
    c.execute('DELETE FROM jetons WHERE COALESCE(vu, cree) < ?', (t - 365 * 86400,))
    for r in c.execute('SELECT id FROM comptes WHERE COALESCE(vu, cree) < ?', (t - 3 * 365 * 86400,)).fetchall():
        supprimer(r['id'])
