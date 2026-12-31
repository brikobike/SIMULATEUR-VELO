# Compte de démonstration pour les vérificateurs de Google Play (1.13.5, 2026-12-22).
# Google ne peut ni créer de compte ni recevoir un code par e-mail : il lui faut des identifiants fixes.
# Patrick crée ce compte sur la page /testeurs. Identifiants tirés au hasard ICI, gardés dans DONNEES/demo.json :
# jamais dans le dépôt (public). L'adresse contient 10 caractères au hasard ; le code a 6 chiffres (écran de l'appli inchangé).
#   - jamais administrateur ; conversion ouverte par un code testeur dédié (IMPORTS imports) ;
#   - essais faux limités par adresse Internet et par jour ; désactiver coupe aussi les connexions déjà ouvertes.
import html, json, os, secrets, time
import commun as C
import comptes as K

FICHIER = os.path.join(C.DONNEES, 'demo.json')
IMPORTS = 20
FAUX_IP_HEURE, FAUX_JOUR = 10, 50
PETITES = 'abcdefghjkmnpqrstuvwxyz23456789'
NOM = 'Vérificateurs Google Play'
AUTRES = ('The code is permanent and reusable: no email access is needed. On first launch (or Settings > "Sign in or create an account"), '
          'enter the email, tap "Get a code", ignore the "check your e-mails" message, type the 6-digit code, tap "Confirm". '
          'No bike trainer is needed: tap "Ride" to start the built-in route. '
          '"Convert a GPX online" (Route tab) is unlocked for this account.')


def lire():
    try:
        with open(FICHIER, encoding='utf-8') as f:
            d = json.load(f)
        return d if isinstance(d, dict) and d.get('email') and d.get('code') else None
    except (OSError, ValueError):
        return None


def _ecrire(d):
    os.makedirs(C.DONNEES, exist_ok=True)
    tmp = FICHIER + '.%d.tmp' % os.getpid()
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(d, f)
    os.replace(tmp, FICHIER)


def concerne(email):
    d = lire()
    return bool(d) and email == d['email']


def _table(c):
    c.execute('CREATE TABLE IF NOT EXISTS demo_essais (ip TEXT, quand REAL NOT NULL)')


def demander():
    """« Recevoir un code » avec l'adresse de démonstration : aucun e-mail ne part. Rend un message d'erreur ou None."""
    return None if lire()['actif'] else 'compte de démonstration désactivé'


def connecter(code, ip):
    """Comme comptes.verifier_code : (jeton, compte) ou (None, message d'erreur)."""
    d = lire()
    if not d or not d.get('actif'):
        return None, 'compte de démonstration désactivé'
    import droits
    c, t = droits.db(), time.time()
    _table(c)
    c.execute('DELETE FROM demo_essais WHERE quand < ?', (t - 86400,))
    if (c.execute('SELECT COUNT(*) FROM demo_essais').fetchone()[0] >= FAUX_JOUR
            or c.execute('SELECT COUNT(*) FROM demo_essais WHERE ip = ? AND quand > ?', (ip, t - 3600)).fetchone()[0] >= FAUX_IP_HEURE):
        return None, 'trop d\'essais, réessayez plus tard'
    if not secrets.compare_digest(str(code or '').strip().encode(), d['code'].encode()):
        c.execute('INSERT INTO demo_essais VALUES (?,?)', (ip, t))
        return None, 'code incorrect'
    # le vérificateur peut essayer « Supprimer mon compte » : le compte est alors recréé vide à la connexion suivante
    c.execute('INSERT OR IGNORE INTO comptes (email, credits, cree) VALUES (?,0,?)', (d['email'], t))
    cid = c.execute('SELECT id FROM comptes WHERE email = ?', (d['email'],)).fetchone()['id']
    c.execute('INSERT OR IGNORE INTO testeurs VALUES (?,?,?)', (cid, d['code_testeur'], t))
    jeton = secrets.token_urlsafe(32)
    c.execute('INSERT INTO jetons VALUES (?,?,?,?)', (K._h(jeton), cid, t, t))
    return jeton, K.lire(cid)


def action(a):
    """Boutons de la page /testeurs. Rend le message à afficher."""
    import droits
    d, c = lire(), droits.db()
    if a == 'demo-creer':
        if d:
            return 'Le compte de démonstration existe déjà.'
        code_t = ''.join(secrets.choice(droits.ALPHA) for _ in range(12))
        c.execute('INSERT INTO codes_testeur (code, nom, email, cree, expire, imports, personnes) VALUES (?,?,NULL,?,NULL,?,1)',
                  (code_t, NOM, time.time(), IMPORTS))
        _ecrire({'email': 'google-review-' + ''.join(secrets.choice(PETITES) for _ in range(10)) + '@briko-ride-ultra.com',
                 'code': f'{secrets.randbelow(900_000) + 100_000}', 'actif': True, 'code_testeur': code_t})
        return 'Compte de démonstration créé : copiez les 3 textes dans Google Play.'
    if not d:
        return 'Pas de compte de démonstration.'
    if a in ('demo-couper', 'demo-rouvrir'):
        d['actif'] = a == 'demo-rouvrir'
        _ecrire(d)
        c.execute('UPDATE codes_testeur SET actif = ? WHERE code = ?', (int(d['actif']), d['code_testeur']))
        if not d['actif']:
            c.execute('DELETE FROM jetons WHERE compte IN (SELECT id FROM comptes WHERE email = ?)', (d['email'],))
        return 'Compte de démonstration réactivé, avec les mêmes identifiants.' if d['actif'] else 'Compte de démonstration désactivé : Google ne peut plus se connecter.'
    if a == 'demo-imports':
        c.execute('UPDATE codes_testeur SET imports = ? WHERE code = ?', (droits._utilises(c, d['code_testeur']) + IMPORTS, d['code_testeur']))
        return f'Le compte de démonstration a de nouveau {IMPORTS} imports.'
    return ''


def bloc(pr):
    """Encadré de la page /testeurs. pr : fabrique de boutons de droits.page."""
    import droits
    e, d = html.escape, lire()
    if not d:
        return ('<section class=c><h2>Compte de démonstration pour Google Play</h2><p>Les vérificateurs de Google ne peuvent pas recevoir de code par e-mail. '
                'Ce bouton leur crée un compte avec une adresse et un code fixes, sans droit administrateur.</p>'
                + pr('demo-creer', 'Créer le compte de démonstration', '', 'vert') + '</section>')
    c = droits.db()
    k = c.execute('SELECT imports FROM codes_testeur WHERE code = ?', (d['code_testeur'],)).fetchone()
    reste = max(0, (k['imports'] if k else 0) - droits._utilises(c, d['code_testeur']))
    ligne = lambda titre, v: (f'<p>{titre}<br><b style="overflow-wrap:anywhere">{e(v)}</b><br>'
                              f'<button type=button class=copier data-m="{e(v)}">Copier</button></p>')
    return ('<section class=c><div class=h><h2>Compte de démonstration pour Google Play</h2> '
            + ('<span class=oui>actif</span>' if d['actif'] else '<span class=non>désactivé</span>') + '</div>'
            + ligne('Nom d\'utilisateur, e-mail ou téléphone', d['email']) + ligne('Mot de passe', d['code'])
            + ligne('Autres informations', AUTRES)
            + f'<p>{reste} import(s) de {C.km_par_import()} km restant(s).</p><div class=b>'
            + pr('demo-imports', f'Remettre {IMPORTS} imports')
            + (pr('demo-couper', 'Désactiver', '', 'rouge', 'Désactiver ? Google ne pourra plus vérifier l\'appli.') if d['actif'] else pr('demo-rouvrir', 'Réactiver'))
            + '</div></section>')
