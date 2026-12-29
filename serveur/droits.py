# Verrou de la conversion GPX (1.13.0, demande de Patrick le 2026-12-22) : qui a le droit de fabriquer un parcours ?
#   - un compte administrateur (réglage « admins ») : sans limite ;
#   - un testeur : un compte sur lequel un code testeur a été saisi (codes créés sur la page /testeurs) ;
#   - un compte qui a des imports : 1 import par tranche de km_par_import km.
# Le convertisseur Windows fabrique le parcours sur le PC, mais le simulateur ne l'accepte que s'il porte une
# « licence » signée par ce serveur (signature.py). Sans droit, pas de licence.
#   GET  /api/conversion/droit                                  -> {verrou, droit, restant, expire, credits, km_par_import}
#   POST /api/conversion/ouvrir  {"cle", "nom", "km"}           -> {autorisation, droit, imports, credits}
#   POST /api/conversion/signer  {"autorisation","n","h","km"}  -> {licence: base64}   (une fois par tronçon)
#   POST /api/testeur            {"code"}                       -> comme /droit
#   GET/POST /testeurs?cle=…     page de Patrick : codes testeurs et interrupteur du verrou
# Un même GPX (même « cle ») n'est compté qu'une fois par compte : on peut relancer ou reprendre une conversion.
import html, json, os, re, secrets, sqlite3, time
import commun as C
import comptes as K

FICHIER = os.path.join(C.DONNEES, 'verrou.json')     # {"actif": bool, "depuis": "2026-12-23T10:00:00"}
ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
H_RE = re.compile(r'^[0-9a-f]{64}$')
ESSAIS_HEURE = 10          # codes faux par compte et par heure
SIGNATURES_PAR_TRONCON = 6
TRONCONS_MAX = 400


def db():
    c = K.db()
    c.executescript('''
    CREATE TABLE IF NOT EXISTS codes_testeur (code TEXT PRIMARY KEY, nom TEXT NOT NULL, email TEXT, cree REAL NOT NULL,
        expire REAL, imports INTEGER NOT NULL DEFAULT 0, personnes INTEGER NOT NULL DEFAULT 1, actif INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS testeurs (compte INTEGER NOT NULL, code TEXT NOT NULL, depuis REAL NOT NULL, PRIMARY KEY (compte, code));
    CREATE TABLE IF NOT EXISTS essais_code (compte INTEGER NOT NULL, quand REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS autorisations (id TEXT PRIMARY KEY, compte INTEGER NOT NULL, cle TEXT NOT NULL, nom TEXT, km REAL NOT NULL,
        imports INTEGER NOT NULL, droit TEXT NOT NULL, code TEXT, cree REAL NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS autor_cle ON autorisations(compte, cle);
    CREATE TABLE IF NOT EXISTS licences (autorisation TEXT NOT NULL, n INTEGER NOT NULL, h TEXT NOT NULL, km REAL NOT NULL,
        quand REAL NOT NULL, PRIMARY KEY (autorisation, n, h));
    ''')
    return c


# ---------------------------------------------------------------- interrupteur
def etat():
    try:
        with open(FICHIER, encoding='utf-8') as f:
            v = json.load(f)
        return {'actif': bool(v.get('actif')), 'depuis': v.get('depuis') or None}
    except (OSError, ValueError, AttributeError):
        return {'actif': False, 'depuis': None}


def exige():
    """Faut-il un droit pour convertir ? (verrou allumé, ou imports payants ouverts)"""
    return etat()['actif'] or bool(C.reglages().get('payant'))


def depuis():
    """Date (heure de Paris, texte ISO) à partir de laquelle un parcours sans licence est refusé. None : verrou éteint."""
    v = etat()
    return v['depuis'] if v['actif'] else None


def _paris(t=None):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    try:
        tz = ZoneInfo('Europe/Paris')
    except Exception:
        tz = None
    return datetime.fromtimestamp(t if t is not None else time.time(), tz)


def basculer(actif):
    v = etat()
    if actif == v['actif']:
        return v
    if actif and not os.path.exists(C.CLE_SIGNATURE):
        raise RuntimeError('clé de signature absente : le fichier simvelo-serveur/cle-signature.pem manque sur le serveur')
    v = {'actif': bool(actif), 'depuis': _paris().strftime('%Y-%m-%dT%H:%M:%S') if actif else None}
    os.makedirs(C.DONNEES, exist_ok=True)
    tmp = FICHIER + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(v, f)
    os.replace(tmp, FICHIER)
    return v


# ---------------------------------------------------------------- droits d'un compte
def _admin(compte):
    import courses
    return courses.est_admin(compte)


def _utilises(c, code):
    return c.execute('SELECT COALESCE(SUM(imports), 0) FROM autorisations WHERE code = ?', (code,)).fetchone()[0]


def _testeur(c, cid):
    """Meilleur code valable du compte : (code, imports restants ou None si illimité, expire ou None)."""
    t, mieux = time.time(), None
    for r in c.execute('''SELECT k.* FROM testeurs x JOIN codes_testeur k ON k.code = x.code
                          WHERE x.compte = ? AND k.actif = 1 AND (k.expire IS NULL OR k.expire > ?)''', (cid, t)).fetchall():
        reste = None if not r['imports'] else max(0, r['imports'] - _utilises(c, r['code']))
        x = (r['code'], reste, r['expire'])
        if mieux is None or (reste is None and mieux[1] is not None) or (None not in (reste, mieux[1]) and reste > mieux[1]):
            mieux = x
    return mieux


def droit(compte):
    """Vue pour le convertisseur et l'appli."""
    r = {'verrou': exige(), 'depuis': depuis(), 'km_par_import': C.km_par_import(), 'droit': 'aucun', 'restant': 0, 'expire': None}
    if not compte:
        r['compte_requis'] = True
        return r
    r.update(credits=compte['credits'], email=compte['email'])
    if _admin(compte):
        r.update(droit='admin', restant=None)
        return r
    tst = _testeur(db(), compte['id'])
    if tst and tst[1] != 0:
        r.update(droit='testeur', restant=tst[1], expire=tst[2])
    elif compte['credits'] > 0:
        r.update(droit='imports', restant=compte['credits'])
    elif tst:
        r.update(droit='epuise', expire=tst[2])
    return r


def activer_code(compte, code):
    code = re.sub(r'[^A-Z0-9]', '', str(code or '').upper())
    c, t = db(), time.time()
    c.execute('DELETE FROM essais_code WHERE quand < ?', (t - 3600,))
    if c.execute('SELECT COUNT(*) FROM essais_code WHERE compte = ?', (compte['id'],)).fetchone()[0] >= ESSAIS_HEURE:
        return '429 Too Many Requests', {'erreur': 'trop d\'essais, réessayez dans une heure'}
    c.execute('BEGIN IMMEDIATE')
    try:
        k = c.execute('SELECT * FROM codes_testeur WHERE code = ?', (code,)).fetchone()
        err = None
        if not k:
            c.execute('INSERT INTO essais_code VALUES (?,?)', (compte['id'], t))
            err = 'code testeur inconnu : vérifiez-le'
        elif not k['actif']:
            err = 'ce code testeur a été annulé'
        elif k['expire'] and k['expire'] < t:
            err = 'ce code testeur a expiré'
        elif not c.execute('SELECT 1 FROM testeurs WHERE compte = ? AND code = ?', (compte['id'], code)).fetchone():
            if c.execute('SELECT COUNT(*) FROM testeurs WHERE code = ?', (code,)).fetchone()[0] >= k['personnes']:
                err = 'ce code testeur est déjà utilisé par quelqu\'un d\'autre'
            else:
                c.execute('INSERT INTO testeurs VALUES (?,?,?)', (compte['id'], code, t))
        c.execute('COMMIT')
    except Exception:
        c.execute('ROLLBACK')
        raise
    return ('400 Bad Request', {'erreur': err}) if err else ('200 OK', droit(compte))


# ---------------------------------------------------------------- conversions autorisées
def ouvrir(compte, cle, nom, km):
    """Autorise la conversion d'un parcours et compte les imports. Rend (code HTTP, réponse)."""
    cle = str(cle or '')[:80]
    try:
        km = float(km)
    except (TypeError, ValueError):
        km = 0
    if not cle or not 0.1 <= km <= 20000:     # (NaN : comparaison fausse, donc refusé aussi)
        return '400 Bad Request', {'erreur': 'parcours invalide'}
    if not os.path.exists(C.CLE_SIGNATURE):
        return '503 Service Unavailable', {'erreur': 'clé de signature absente sur le serveur : prévenez BRIKO-RIDE'}
    c, t, total = db(), time.time(), C.imports_pour(km)
    c.execute('BEGIN IMMEDIATE')
    try:
        a = c.execute('SELECT * FROM autorisations WHERE compte = ? AND cle = ?', (compte['id'], cle)).fetchone()
        if a and km <= a['km'] * 1.02 + 0.5:
            c.execute('COMMIT')
            return '200 OK', dict(autorisation=a['id'], droit=a['droit'], imports=0, deja=True, credits=compte['credits'])
        du = max(0, total - (a['imports'] if a else 0))
        source, code = None, None
        tst = _testeur(c, compte['id'])
        credits = c.execute('SELECT credits FROM comptes WHERE id = ?', (compte['id'],)).fetchone()['credits']
        if not exige():
            source, du, total = 'libre', 0, a['imports'] if a else 0     # verrou éteint : rien n'est compté
        elif _admin(compte):
            source = 'admin'
        elif tst and (tst[1] is None or tst[1] >= du):
            source, code = 'testeur', tst[0]
        elif credits >= du:
            source = 'imports'
        if not source:
            c.execute('ROLLBACK')
            dispo = max(credits, tst[1] if tst and tst[1] else 0)
            if dispo or tst:
                m = (f'ce parcours de {km:.0f} km compte pour {du} import(s) (un par tranche de {C.km_par_import()} km) : '
                     f'il vous en reste {dispo}')
            else:
                m = 'conversion réservée aux testeurs et aux comptes qui ont des imports : saisissez votre code testeur'
            return '402 Payment Required', {'erreur': m, 'imports_requis': du, 'credits': credits, 'droit_requis': True}
        aid = a['id'] if a else secrets.token_hex(12)
        # Parcours agrandi avec un autre droit que la première fois : on garde une ligne par droit utilisé.
        if a and (a['droit'], a['code']) != (source, code):
            c.execute('UPDATE autorisations SET cle = ? WHERE id = ?', (a['cle'] + '#' + a['id'][:6], a['id']))
            aid, a = secrets.token_hex(12), None
            nb = du
        else:
            nb = total
        if a:
            c.execute('UPDATE autorisations SET km = ?, imports = ? WHERE id = ?', (km, nb, aid))
        else:
            c.execute('INSERT INTO autorisations VALUES (?,?,?,?,?,?,?,?,?)',
                      (aid, compte['id'], cle, str(nom or 'Parcours')[:120], km, nb, source, code, t))
        if source == 'imports':
            c.execute('UPDATE comptes SET credits = credits - ? WHERE id = ?', (du, compte['id']))
            c.execute('INSERT INTO mouvements (compte, quand, credits, motif, ref) VALUES (?,?,?,?,?)',
                      (compte['id'], t, -du, 'import', 'autorisation:%s:%d' % (aid, nb)))
            credits -= du
        c.execute('COMMIT')
    except Exception:
        if c.in_transaction:
            c.execute('ROLLBACK')
        raise
    return '200 OK', dict(autorisation=aid, droit=source, imports=du, credits=credits)


def signer(compte, aid, n, h, km):
    """Licence d'un tronçon : h = SHA-256 du pack fabriqué sur le PC (le fichier lui-même n'est pas envoyé)."""
    try:
        n, km = int(n), float(km)
    except (TypeError, ValueError):
        return '400 Bad Request', {'erreur': 'demande invalide'}
    if not H_RE.match(str(h or '')) or not 1 <= n <= TRONCONS_MAX or not 0 < km < 20000:
        return '400 Bad Request', {'erreur': 'demande invalide'}
    c = db()
    c.execute('BEGIN IMMEDIATE')
    try:
        a = c.execute('SELECT * FROM autorisations WHERE id = ? AND compte = ?', (str(aid), compte['id'])).fetchone()
        err = None
        if not a:
            err = ('404 Not Found', {'erreur': 'autorisation inconnue : relancez la conversion'})
        elif not c.execute('SELECT 1 FROM licences WHERE autorisation = ? AND n = ? AND h = ?', (aid, n, h)).fetchone():
            L = c.execute('SELECT n, MAX(km) AS km, COUNT(*) AS nb FROM licences WHERE autorisation = ? GROUP BY n', (aid,)).fetchall()
            autres = [x for x in L if x['n'] != n]
            meme = next((x for x in L if x['n'] == n), None)
            # chaque tronçon déborde d'environ 1 km sur le suivant
            if sum(x['km'] for x in autres) + km > a['km'] * 1.03 + 2.5 * (len(autres) + 1):
                err = ('403 Forbidden', {'erreur': 'ce parcours est plus long que celui autorisé'})
            elif meme and meme['nb'] >= SIGNATURES_PAR_TRONCON:
                err = ('429 Too Many Requests', {'erreur': 'ce tronçon a déjà été refait %d fois' % meme['nb']})
            else:
                c.execute('INSERT INTO licences VALUES (?,?,?,?,?)', (aid, n, h, km, time.time()))
        c.execute('ROLLBACK' if err else 'COMMIT')
    except Exception:
        if c.in_transaction:
            c.execute('ROLLBACK')
        raise
    if err:
        return err
    import base64, signature
    return '200 OK', {'licence': base64.b64encode(signature.licence(h, km, compte['id'])).decode()}


def rendre(aid):
    """Conversion ratée sans aucun tronçon livré : les imports sont rendus et l'autorisation effacée. Rend le nombre d'imports rendus."""
    c = db()
    c.execute('BEGIN IMMEDIATE')
    try:
        a = c.execute('SELECT * FROM autorisations WHERE id = ?', (str(aid),)).fetchone()
        if not a or c.execute('SELECT 1 FROM licences WHERE autorisation = ?', (aid,)).fetchone():
            c.execute('ROLLBACK')
            return 0
        c.execute('DELETE FROM autorisations WHERE id = ?', (aid,))
        if a['droit'] == 'imports':
            c.execute('UPDATE comptes SET credits = credits + ? WHERE id = ?', (a['imports'], a['compte']))
            c.execute('INSERT INTO mouvements (compte, quand, credits, motif, ref) VALUES (?,?,?,?,?)',
                      (a['compte'], time.time(), a['imports'], 'rendu', 'rendu:' + aid))
        c.execute('COMMIT')
        return a['imports']
    except Exception:
        if c.in_transaction:
            c.execute('ROLLBACK')
        raise


def pack_refuse(chemin):
    """Message si ce fichier est un parcours fabriqué sans licence depuis l'allumage du verrou (ancien convertisseur), sinon None."""
    limite = depuis()
    if not limite:
        return None
    try:
        with open(chemin, 'rb') as f:
            if f.read(8) != b'SIMVELO2':
                return None
            f.seek(0)
            data = f.read()
        import struct
        from simvelo.packcrypt import decrypt_pack
        b = decrypt_pack(data)
        L = struct.unpack('<I', b[8:12])[0]
        cree = str(json.loads(b[12:12 + L]).get('created') or '')
    except Exception:
        return None          # illisible ici : l'appli fera le contrôle à l'ouverture
    if cree and cree >= limite:
        return 'parcours fabriqué par un ancien convertisseur : installez la dernière version, puis refaites-le'
    return None


def effacer_compte(cid):
    c = db()
    c.execute('DELETE FROM licences WHERE autorisation IN (SELECT id FROM autorisations WHERE compte = ?)', (cid,))
    # les imports consommés avec un code testeur restent comptés sur ce code, sans lien avec la personne
    c.execute('UPDATE autorisations SET compte = 0, cle = id, nom = NULL WHERE compte = ? AND code IS NOT NULL', (cid,))
    c.execute('DELETE FROM autorisations WHERE compte = ?', (cid,))
    c.execute('DELETE FROM testeurs WHERE compte = ?', (cid,))


# ---------------------------------------------------------------- page de Patrick : /testeurs
def _joli(code):
    return '-'.join(code[i:i + 4] for i in range(0, len(code), 4))


def _jour(t):
    return _paris(t).strftime('%d/%m/%Y') if t else 'sans limite'


def _entier(x, mini, maxi, defaut):
    try:
        return max(mini, min(maxi, int(x)))
    except (TypeError, ValueError):
        return defaut


LIEN_CONVERTISSEUR = 'https://apps.microsoft.com/detail/9NG9CTCFND50'


def message(k):
    """Texte à envoyer au testeur (e-mail, SMS, WhatsApp)."""
    R = C.reglages()
    lim = []
    if k['imports']:
        lim.append(f'{k["imports"]} imports, soit {k["imports"] * C.km_par_import()} km de parcours')
    if k['expire']:
        lim.append(f'valable jusqu\'au {_jour(k["expire"])}')
    return (f'Bonjour {k["nom"]},\n\nVoici votre code testeur BRIKO-RIDE ULTRA : {_joli(k["code"])}\n'
            + (('(' + ', '.join(lim) + ')\n') if lim else '') +
            f'\nPour convertir vos parcours GPX :\n'
            f'1. Installez le convertisseur sur votre PC Windows : {R.get("lien_convertisseur") or LIEN_CONVERTISSEUR}\n'
            f'2. Cliquez sur « Se connecter » avec votre adresse e-mail (un code de connexion à 6 chiffres vous est envoyé).\n'
            f'3. Cliquez sur « Code testeur » et saisissez le code ci-dessus.\n\n'
            f'Sans PC Windows : dans l\'appli, onglet Réglages, « Mon compte », le même code ouvre la conversion en ligne.\n'
            f'{R["adresse_appli"]}\n\nCe code est personnel. Merci pour votre aide !\n')


def _creer_code(form):
    nom = ' '.join(str(form.get('nom') or '').split())[:60]
    if not nom:
        return 'Indiquez le nom du testeur.'
    email = K.email_valide(form.get('email')) if (form.get('email') or '').strip() else None
    if (form.get('email') or '').strip() and not email:
        return 'Adresse e-mail invalide : code non créé.'
    jours, imports = _entier(form.get('jours'), 0, 3650, 90), _entier(form.get('imports'), 0, 100000, 20)
    code, t = ''.join(secrets.choice(ALPHA) for _ in range(12)), time.time()
    db().execute('INSERT INTO codes_testeur (code, nom, email, cree, expire, imports, personnes) VALUES (?,?,?,?,?,?,?)',
                 (code, nom, email, t, t + jours * 86400 if jours else None, imports, _entier(form.get('personnes'), 1, 1000, 1)))
    if email:
        return _envoyer(code)
    return f'Code créé pour {nom} : {_joli(code)}. Copiez le message pour lui envoyer.'


def _envoyer(code):
    k = db().execute('SELECT * FROM codes_testeur WHERE code = ?', (code,)).fetchone()
    if not k or not k['email']:
        return 'Pas d\'adresse e-mail pour ce testeur.'
    try:
        import courriel
        courriel.envoyer(k['email'], 'Votre code testeur BRIKO-RIDE ULTRA', message(k))
    except Exception as ex:
        return f'Code {_joli(code)} créé, mais l\'e-mail n\'est pas parti ({str(ex)[:120]}). Copiez le message à la place.'
    return f'Code {_joli(code)} envoyé à {k["email"]}.'


def action(form):
    """Formulaires de la page. Rend le message à afficher."""
    a, code = form.get('action'), re.sub(r'[^A-Z0-9]', '', str(form.get('code') or ''))
    if a == 'creer':
        return _creer_code(form)
    if str(a or '').startswith('demo-'):
        import demo
        return demo.action(a)
    if a == 'envoyer':
        return _envoyer(code)
    if a in ('annuler', 'retablir'):
        db().execute('UPDATE codes_testeur SET actif = ? WHERE code = ?', (int(a == 'retablir'), code))
        return 'Code annulé : ce testeur ne peut plus convertir de nouveau parcours. Il garde ceux déjà faits.' if a == 'annuler' else 'Code rétabli.'
    if a in ('allumer', 'eteindre'):
        try:
            basculer(a == 'allumer')
        except RuntimeError as ex:
            return 'Impossible : ' + str(ex)
        return 'Verrou allumé.' if a == 'allumer' else 'Verrou éteint : tout le monde peut convertir.'
    return ''


def page(cle, info=''):
    e, c, t = html.escape, db(), time.time()
    v = etat()
    pr = lambda act, txt, code='', cl='', conf='': (
        f'<form method=post action="testeurs?cle={e(cle)}"' + (f' data-sur="{e(conf)}"' if conf else '') + '>'
        f'<input type=hidden name=action value={act}><input type=hidden name=code value="{e(code)}"><button class="{cl}">{txt}</button></form>')
    import demo
    cache = (demo.lire() or {}).get('code_testeur')     # code du compte de démonstration : géré dans son encadré
    lignes = []
    for k in c.execute('SELECT * FROM codes_testeur WHERE code IS NOT ? ORDER BY cree DESC', (cache,)).fetchall():
        gens = [r['email'] for r in c.execute('SELECT p.email FROM testeurs x JOIN comptes p ON p.id = x.compte WHERE x.code = ?', (k['code'],))]
        u = _utilises(c, k['code'])
        if not k['actif']:
            st = '<span class=non>annulé</span>'
        elif k['expire'] and k['expire'] < t:
            st = '<span class=non>expiré</span>'
        elif gens:
            st = '<span class=oui>activé</span>'
        else:
            st = '<span class=att>pas encore saisi</span>'
        txt = message(k)
        lignes.append(
            f'<div class=c><div class=h><b>{e(k["nom"])}</b> {st}</div><div class=code>{_joli(k["code"])}</div>'
            f'<p>{u} import(s) utilisé(s) sur {k["imports"] or "illimité"} · fin : {_jour(k["expire"])}'
            + (f' · {k["personnes"]} personnes au plus, imports partagés' if k['personnes'] > 1 else '')
            + (f'<br>Compte : {e(", ".join(gens))}' if gens else (f'<br>E-mail : {e(k["email"])}' if k['email'] else '')) + '</p><div class=b>'
            + (f'<button type=button class=copier data-m="{e(txt)}">Copier le message</button>'
               f'<a class=bt href="https://wa.me/?text={e(__import__("urllib.parse", fromlist=["quote"]).quote(txt))}" target=_blank rel=noopener>WhatsApp</a>'
               + (pr('envoyer', 'Renvoyer l\'e-mail', k['code']) if k['email'] else '')
               + pr('annuler', 'Annuler ce code', k['code'], 'rouge', 'Annuler ce code ? Le testeur ne pourra plus convertir.') if k['actif'] else pr('retablir', 'Rétablir', k['code']))
            + '</div></div>')
    if v['actif']:
        verrou = (f'<div class="c on"><b>🔒 Verrou allumé</b><p>Depuis le {e("/".join(reversed(v["depuis"][:10].split("-"))) + " à " + v["depuis"][11:16])}. Seuls votre compte, vos testeurs et les comptes '
                  'qui ont des imports peuvent convertir. Les parcours faits avant restent roulables.</p>'
                  + pr('eteindre', 'Éteindre le verrou', '', '', 'Éteindre le verrou ? Tout le monde pourra convertir gratuitement.') + '</div>')
    else:
        manque = '' if os.path.exists(C.CLE_SIGNATURE) else '<p class=non>Le fichier simvelo-serveur/cle-signature.pem manque sur le serveur : le verrou ne peut pas être allumé.</p>'
        verrou = ('<div class="c off"><b>🔓 Verrou éteint</b><p>Tout le monde peut convertir gratuitement. À allumer une fois l\'appli et le convertisseur mis à jour.</p>'
                  + manque + pr('allumer', 'Allumer le verrou', '', 'vert', 'Allumer le verrou ? Sans code testeur ni import, plus personne ne pourra convertir.') + '</div>')
    corps = f'''<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Codes testeurs – BRIKO-RIDE ULTRA</title>
<style>body{{font-family:system-ui,sans-serif;max-width:760px;margin:20px auto;padding:0 12px 40px;color:#222;line-height:1.45}}
.c{{border:1px solid #ddd;border-radius:10px;padding:12px 16px;margin:12px 0}}.on{{background:#eaf6ec}}.off{{background:#fff4e5}}.c p{{margin:6px 0 10px}}
.h{{display:flex;justify-content:space-between;gap:8px}}.code{{font:600 21px ui-monospace,Consolas,monospace;letter-spacing:.04em;margin-top:4px}}
.b{{display:flex;flex-wrap:wrap;gap:8px}}form{{margin:0}}button,.bt{{font:inherit;font-size:15px;padding:9px 14px;border-radius:8px;border:1px solid #bbb;background:#f6f6f6;color:#222;cursor:pointer;text-decoration:none;display:inline-block}}
.vert{{background:#1f7a3a;color:#fff;border-color:#1f7a3a}}.rouge{{color:#a61b1b}}.oui{{color:#1f7a3a}}.non{{color:#a61b1b}}.att{{color:#8a5a00}}
.f{{display:grid;gap:12px;align-items:end;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}}.f label{{display:block;font-size:14px}}.f input{{font:inherit;width:100%;box-sizing:border-box;padding:8px;border:1px solid #bbb;border-radius:8px;margin-top:3px}}
.info{{background:#e8f0fe;border-radius:10px;padding:12px 16px}}</style>
<p><a href="stats?cle={e(cle)}">← Statistiques</a> · <a href="circuits-admin?cle={e(cle)}">Circuits Premium</a></p><h1>Codes testeurs</h1>
{f'<p class=info role=status>{e(info)}</p>' if info else ''}{verrou}{demo.bloc(pr)}
<h2>Nouveau code</h2><form method=post action="testeurs?cle={e(cle)}" class=c><input type=hidden name=action value=creer><div class=f>
<label>Nom du testeur<input name=nom required maxlength=60></label>
<label>E-mail (facultatif : le code part tout seul)<input name=email type=email></label>
<label>Nombre d'imports de {C.km_par_import()} km (0 = illimité)<input name=imports type=number min=0 value=20></label>
<label>Durée en jours (0 = sans limite)<input name=jours type=number min=0 value=90></label>
<label>Nombre de personnes<input name=personnes type=number min=1 value=1></label></div><p><button class=vert>Créer le code</button></p></form>
<h2>Codes créés ({len(lignes)})</h2>{"".join(lignes) or "<p>Aucun code pour le moment.</p>"}
<script>document.querySelectorAll('.copier').forEach(b=>b.onclick=async()=>{{try{{await navigator.clipboard.writeText(b.dataset.m)}}catch(e){{
const z=document.createElement('textarea');z.value=b.dataset.m;document.body.append(z);z.select();document.execCommand('copy');z.remove()}}b.textContent='Copié ✓'}});
// confirmation en deux appuis (la page s'ouvre dans l'appli, où le navigateur bloque confirm())
document.querySelectorAll('form[data-sur]').forEach(f=>f.onsubmit=()=>{{if(f.dataset.ok)return true;f.dataset.ok=1;const b=f.querySelector('button'),x=b.textContent;
b.textContent='Confirmer : '+x.toLowerCase();const p=document.createElement('p');p.textContent=f.dataset.sur;p.setAttribute('role','alert');f.prepend(p);
setTimeout(()=>{{delete f.dataset.ok;b.textContent=x;p.remove()}},15000);return false}})</script></html>'''
    return corps
