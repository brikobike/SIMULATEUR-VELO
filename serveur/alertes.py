# Alertes « un copain commence sa sortie » (serveur 1.14.0, demande Patrick 2026-12-28 : « des alertes sur le téléphone
# lorsqu'un ami commence une session »). Reçues même appli fermée :
#   - navigateurs (Chrome/Edge/Firefox, Android et PC ; Safari Mac ; iPhone si le site est sur l'écran d'accueil) :
#     Web Push standard (RFC 8030/8291/8292), clé VAPID créée ici au premier usage (~/simvelo-serveur/vapid.pem) ;
#   - appli Android (APK, Google Play) : Firebase Cloud Messaging, avec le compte de service que Patrick dépose dans
#     ~/simvelo-serveur/firebase-compte.json (secret, jamais dans le dépôt). Sans ce fichier, rien ne part vers l'APK.
# Chacun choisit dans le café (onglet Copains) de quels copains il veut l'alerte (tous par défaut).
# Une alerte au plus par copain toutes les 2 h (reprise d'une sortie, changement d'appareil).
import base64, json, os, struct, threading, time
import commun as C

VAPID_FICHIER = os.path.join(C.DONNEES, 'vapid.pem')
FIREBASE_FICHIER = os.path.join(C.DONNEES, 'firebase-compte.json')
ESPACEMENT = 2 * 3600
CONTACT = 'mailto:contact@briko-ride-ultra.com'


def _b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def _deb64(s):
    s = str(s or '')
    return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def tables(c):
    c.executescript('''
    CREATE TABLE IF NOT EXISTS alerte_appareils (id INTEGER PRIMARY KEY, compte INTEGER NOT NULL, genre TEXT NOT NULL, cle TEXT NOT NULL UNIQUE,
        p256dh TEXT, auth TEXT, appareil TEXT, quand REAL NOT NULL);
    CREATE INDEX IF NOT EXISTS alerte_appareils_compte ON alerte_appareils (compte);
    CREATE TABLE IF NOT EXISTS alertes_off (compte INTEGER NOT NULL, copain INTEGER NOT NULL, PRIMARY KEY (compte, copain));
    CREATE TABLE IF NOT EXISTS alertes_envoyees (compte INTEGER PRIMARY KEY, quand REAL NOT NULL);
    ''')
    # 1.21.0 : appareil activé seulement pour les rappels de course (rappels.py) : pas d'alerte « un copain part rouler »
    if 'usage' not in {r[1] for r in c.execute('PRAGMA table_info(alerte_appareils)').fetchall()}:
        try:
            c.execute("ALTER TABLE alerte_appareils ADD COLUMN usage TEXT NOT NULL DEFAULT 'tout'")
        except Exception:
            pass
    # 1.15.1 : suivi de chaque alerte de départ (reprise si l'envoi a été coupé, tableau dans /cafe-admin)
    cols = {r[1] for r in c.execute('PRAGMA table_info(alertes_envoyees)').fetchall()}
    for col, typ in (('etat', 'TEXT'), ('maj', 'REAL'), ('charge', 'TEXT'), ('copains', 'INTEGER'), ('appareils', 'INTEGER'), ('recus', 'INTEGER'), ('erreur', 'TEXT')):
        if col not in cols:
            try:
                c.execute(f'ALTER TABLE alertes_envoyees ADD COLUMN {col} {typ}')
            except Exception:
                pass


# ---------------- clé VAPID (navigateurs) ----------------
def _vapid():
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    if not os.path.exists(VAPID_FICHIER):
        os.makedirs(C.DONNEES, exist_ok=True)
        k = ec.generate_private_key(ec.SECP256R1())
        pem = k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
        tmp = VAPID_FICHIER + '.tmp'
        with open(tmp, 'wb') as f:
            f.write(pem)
        os.replace(tmp, VAPID_FICHIER)
        try:
            os.chmod(VAPID_FICHIER, 0o600)
        except OSError:
            pass
    with open(VAPID_FICHIER, 'rb') as f:
        return serialization.load_pem_private_key(f.read(), password=None)


def cle_publique():
    from cryptography.hazmat.primitives import serialization as s
    return _b64(_vapid().public_key().public_bytes(s.Encoding.X962, s.PublicFormat.UncompressedPoint))


def _jwt_es256(k, aud):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
    tete = _b64(json.dumps({'typ': 'JWT', 'alg': 'ES256'}).encode())
    corps = _b64(json.dumps({'aud': aud, 'exp': int(time.time()) + 12 * 3600, 'sub': CONTACT}).encode())
    r, s = decode_dss_signature(k.sign(f'{tete}.{corps}'.encode(), ec.ECDSA(hashes.SHA256())))
    return f'{tete}.{corps}.' + _b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))


def chiffrer(p256dh, auth, texte, sel=None, ephemere=None):
    """Contenu chiffré « aes128gcm » (RFC 8291) pour l'abonnement d'un navigateur."""
    from cryptography.hazmat.primitives import hashes, serialization as s
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    ua_pub = _deb64(p256dh)
    secret_auth = _deb64(auth)
    ua = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_pub)
    as_k = ephemere or ec.generate_private_key(ec.SECP256R1())
    as_pub = as_k.public_key().public_bytes(s.Encoding.X962, s.PublicFormat.UncompressedPoint)
    partage = as_k.exchange(ec.ECDH(), ua)
    ikm = HKDF(hashes.SHA256(), 32, secret_auth, b'WebPush: info\x00' + ua_pub + as_pub).derive(partage)
    sel = sel or os.urandom(16)
    cek = HKDF(hashes.SHA256(), 16, sel, b'Content-Encoding: aes128gcm\x00').derive(ikm)
    nonce = HKDF(hashes.SHA256(), 12, sel, b'Content-Encoding: nonce\x00').derive(ikm)
    chiffre = AESGCM(cek).encrypt(nonce, texte + b'\x02', None)
    return sel + struct.pack('!IB', 4096, len(as_pub)) + as_pub + chiffre


def _envoyer_web(ab, charge):
    """Rend False si l'abonnement n'existe plus (à effacer)."""
    import requests
    from urllib.parse import urlsplit
    u = urlsplit(ab['cle'])
    k = _vapid()
    corps = chiffrer(ab['p256dh'], ab['auth'], json.dumps(charge).encode('utf-8'))
    r = requests.post(ab['cle'], data=corps, timeout=10, headers={
        'TTL': str(int(charge.get('ttl') or 3600)), 'Urgency': 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
        'Authorization': f'vapid t={_jwt_es256(k, u.scheme + "://" + u.netloc)}, k={cle_publique()}'})
    if r.status_code in (404, 410):
        return False
    r.raise_for_status()   # refus (clé, quota…) : visible dans /cafe-admin au lieu de compter comme reçu
    return True


# ---------------- Firebase (appli Android) ----------------
_jeton_fcm = {'v': None, 'fin': 0}


def fcm_pret():
    return os.path.exists(FIREBASE_FICHIER)


def _fcm_acces():
    import requests
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    if _jeton_fcm['v'] and time.time() < _jeton_fcm['fin'] - 60:
        return _jeton_fcm['v'], _jeton_fcm['projet']
    with open(FIREBASE_FICHIER, encoding='utf-8') as f:
        sa = json.load(f)
    t = int(time.time())
    tete = _b64(json.dumps({'alg': 'RS256', 'typ': 'JWT'}).encode())
    corps = _b64(json.dumps({'iss': sa['client_email'], 'scope': 'https://www.googleapis.com/auth/firebase.messaging',
                             'aud': 'https://oauth2.googleapis.com/token', 'iat': t, 'exp': t + 3600}).encode())
    k = serialization.load_pem_private_key(sa['private_key'].encode(), password=None)
    sig = _b64(k.sign(f'{tete}.{corps}'.encode(), padding.PKCS1v15(), hashes.SHA256()))
    r = requests.post('https://oauth2.googleapis.com/token', timeout=10,
                      data={'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion': f'{tete}.{corps}.{sig}'})
    r.raise_for_status()
    j = r.json()
    _jeton_fcm.update(v=j['access_token'], fin=time.time() + int(j.get('expires_in', 3600)), projet=sa['project_id'])
    return _jeton_fcm['v'], _jeton_fcm['projet']


def _envoyer_fcm(ab, charge):
    import requests
    acces, projet = _fcm_acces()
    msg = {'message': {'token': ab['cle'], 'notification': {'title': charge['titre'], 'body': charge['texte']},
                       'data': {'url': charge.get('url', '')},
                       'android': {'priority': 'high', 'notification': {'channel_id': charge.get('canal') or 'copains', 'tag': charge.get('tag', 'copain')}}}}
    if charge.get('ttl'):       # passé ce délai, un téléphone éteint ne reçoit plus un rappel périmé
        msg['message']['android']['ttl'] = '%ds' % charge['ttl']
    r = requests.post(f'https://fcm.googleapis.com/v1/projects/{projet}/messages:send', json=msg, timeout=10,
                      headers={'Authorization': 'Bearer ' + acces})
    if r.status_code in (404, 400) and ('UNREGISTERED' in r.text or 'INVALID_ARGUMENT' in r.text and 'token' in r.text):
        return False
    r.raise_for_status()
    return True


# ---------------- envoi ----------------
def envoyer(c, comptes, charge, bilan=None):
    """Envoie la même alerte à tous les appareils abonnés de ces comptes. Rend le nombre d'envois réussis."""
    if not comptes:
        return 0
    q = ','.join('?' * len(comptes))
    abos = [dict(r) for r in c.execute(f'SELECT * FROM alerte_appareils WHERE compte IN ({q})', list(comptes)).fetchall()]
    if charge.get('usage') != 'courses':
        abos = [a for a in abos if a['usage'] != 'courses']
    n = 0
    if bilan is not None:
        bilan['appareils'] = len(abos)
    for ab in abos:
        try:
            if ab['genre'] == 'fcm':
                if not fcm_pret():
                    if bilan is not None:
                        bilan['erreur'] = 'firebase-compte.json absent'
                    continue
                ok = _envoyer_fcm(ab, charge)
            else:
                ok = _envoyer_web(ab, charge)
            if ok:
                n += 1
            else:
                c.execute('DELETE FROM alerte_appareils WHERE id = ?', (ab['id'],))
                if bilan is not None:
                    bilan['erreur'] = 'abonnement périmé, retiré'
        except Exception as e:   # un appareil injoignable ne bloque pas les autres
            if bilan is not None:
                bilan['erreur'] = f'{type(e).__name__} : {e}'[:200]
            print(f'alertes : envoi impossible ({ab["genre"]}) : {e}', flush=True)
    return n


REPRISE = 60          # s : un envoi pas fini après ce délai a été coupé (l'hébergeur arrête parfois le travail en arrière-plan)
ABANDON = 15 * 60     # s : trop tard pour annoncer un départ


def _amis_abonnes(c, cid):
    return [x[0] for x in c.execute("""SELECT l.b FROM liens l WHERE l.a = ? AND l.etat = 'ami'
        AND EXISTS (SELECT 1 FROM liens m WHERE m.a = l.b AND m.b = l.a AND m.etat = 'ami')
        AND NOT EXISTS (SELECT 1 FROM blocages k WHERE (k.a = l.a AND k.b = l.b) OR (k.a = l.b AND k.b = l.a))
        AND NOT EXISTS (SELECT 1 FROM alertes_off o WHERE o.compte = l.b AND o.copain = l.a)""", (cid,)).fetchall()]


def _traiter(cid, avant):
    """Envoie l'alerte notée pour ce cycliste. « avant » : seulement si elle n'a pas bougé depuis ce moment (un seul s'en charge)."""
    import cafe
    c, t = cafe.db(), time.time()
    if c.execute("UPDATE alertes_envoyees SET etat = 'envoi', maj = ? WHERE compte = ? AND etat IN ('attente', 'envoi') AND maj <= ?",
                 (t, cid, avant)).rowcount != 1:
        return
    amis = _amis_abonnes(c, cid)
    b = {'appareils': 0, 'erreur': None}
    charge = json.loads(c.execute('SELECT charge FROM alertes_envoyees WHERE compte = ?', (cid,)).fetchone()[0])
    n = envoyer(c, amis, charge, b)
    c.execute("UPDATE alertes_envoyees SET etat = 'faite', maj = ?, copains = ?, appareils = ?, recus = ?, erreur = ? WHERE compte = ?",
              (time.time(), len(amis), b['appareils'], n, b['erreur'], cid))


def _sans_bruit(cid, avant):
    try:
        _traiter(cid, avant)
    except Exception as e:
        print(f'alertes : départ non annoncé : {e}', flush=True)


def depart(cid, pseudo, parcours, plateforme):
    """Appelée quand un cycliste ouvre une nouvelle sortie : l'alerte est d'abord notée dans la base, puis envoyée en arrière-plan."""
    try:
        import cafe
        c, t = cafe.db(), time.time()
        r = c.execute('SELECT quand FROM alertes_envoyees WHERE compte = ?', (cid,)).fetchone()
        if (r and t - r[0] < ESPACEMENT) or not _amis_abonnes(c, cid):
            return
        ou = f' : {parcours}' if parcours else ''
        charge = {'titre': f'🚴 {pseudo} part rouler', 'texte': f'{pseudo} commence sa sortie{ou}. Touchez pour la suivre au café.',
                  'url': 'cafe.html', 'tag': 'depart-' + str(cid)}
        c.execute("INSERT OR REPLACE INTO alertes_envoyees (compte, quand, etat, maj, charge) VALUES (?, ?, 'attente', ?, ?)",
                  (cid, t, t, json.dumps(charge)))
        threading.Thread(target=_sans_bruit, args=(cid, t), daemon=True).start()
    except Exception as e:   # une alerte ratée ne doit jamais gêner la sortie
        print(f'alertes : {e}', flush=True)


def reprendre(c, cid):
    """À chaque nouvelle du cycliste (15 s) : envoi resté en plan → refait ici, sans passer par l'arrière-plan."""
    t = time.time()
    if c.execute("SELECT 1 FROM alertes_envoyees WHERE compte = ? AND etat IN ('attente', 'envoi') AND maj <= ? AND quand > ?",
                 (cid, t - REPRISE, t - ABANDON)).fetchone():
        _sans_bruit(cid, t - REPRISE)


def admin_html(c, e, jour):
    """Tableau de /cafe-admin : les derniers départs annoncés, et à combien d'appareils."""
    L = []
    for r in c.execute("""SELECT a.*, p.pseudo FROM alertes_envoyees a LEFT JOIN profils p ON p.compte = a.compte
                          ORDER BY a.quand DESC LIMIT 30""").fetchall():
        etat = {'faite': f'{r["recus"] or 0} sur {r["appareils"] or 0}', None: '–'}.get(r['etat'], 'pas fini')
        L.append(f'<tr><td>{jour(r["quand"])}</td><td>{e(r["pseudo"] or "?")}</td><td>{r["copains"] if r["copains"] is not None else "–"}</td>'
                 f'<td>{etat}</td><td>{e(r["erreur"] or "")}</td></tr>')
    n = c.execute('SELECT COUNT(DISTINCT compte), COUNT(*) FROM alerte_appareils').fetchone()
    return (f'<h2>Alertes « un copain part rouler »</h2><p>{n[1]} appareils abonnés, {n[0]} comptes.</p><table><tr><th>Quand</th><th>Qui part</th>'
            f'<th>Copains à prévenir</th><th>Appareils prévenus</th><th>Problème</th></tr>{"".join(L) or "<tr><td colspan=5>Aucune alerte.</td></tr>"}</table>')


# ---------------- réglages de chacun (café, onglet Copains) ----------------
def lire(c, cid, cle=None):
    import cafe
    copains = c.execute('''SELECT p.compte, p.pseudo FROM liens l JOIN profils p ON p.compte = l.b
        WHERE l.a = ? AND l.etat = 'ami' ORDER BY p.pseudo COLLATE NOCASE''', (cid,)).fetchall()
    off = {r[0] for r in c.execute('SELECT copain FROM alertes_off WHERE compte = ?', (cid,)).fetchall()}
    n = c.execute('SELECT COUNT(*) FROM alerte_appareils WHERE compte = ? AND usage != \'courses\'', (cid,)).fetchone()[0]
    ici = bool(cle) and c.execute('SELECT 1 FROM alerte_appareils WHERE compte = ? AND cle = ? AND usage != \'courses\'', (cid, cle)).fetchone() is not None
    return {'vapid': cle_publique(), 'fcm': fcm_pret(), 'appareils': n, 'ici': ici,
            'copains': [{'pseudo': p, 'actif': k not in off} for k, p in copains]}


def abonner(c, cid, b):
    genre = 'fcm' if b.get('genre') == 'fcm' else 'web'
    if genre == 'web':
        a = b.get('abonnement') or {}
        cle, keys = str(a.get('endpoint') or ''), a.get('keys') or {}
        if not cle.startswith('https://') or len(cle) > 1000 or not keys.get('p256dh') or not keys.get('auth'):
            return '400 Bad Request', {'erreur': 'abonnement incomplet'}
        p256dh, auth = str(keys['p256dh'])[:200], str(keys['auth'])[:100]
    else:
        cle, p256dh, auth = str(b.get('jeton') or '')[:400], None, None
        if len(cle) < 20:
            return '400 Bad Request', {'erreur': 'jeton absent'}
    # « usage » : activé depuis le café (tout) ou depuis les courses (courses, sans jamais retirer les alertes des copains) ;
    # sans précision (entretien, ancienne appli) : comme avant, y compris quand l'adresse d'envoi a changé (« ancien »)
    r = c.execute('SELECT usage FROM alerte_appareils WHERE compte = ? AND cle IN (?, ?) ORDER BY cle = ? DESC', (cid, cle, str(b.get('ancien') or ''), cle)).fetchone()
    usage = 'tout' if b.get('usage') == 'tout' else r[0] if r else 'courses' if b.get('usage') == 'courses' else 'tout'
    if c.execute('SELECT COUNT(*) FROM alerte_appareils WHERE compte = ?', (cid,)).fetchone()[0] >= 10:
        c.execute('DELETE FROM alerte_appareils WHERE id = (SELECT id FROM alerte_appareils WHERE compte = ? ORDER BY quand LIMIT 1)', (cid,))
    c.execute('''INSERT INTO alerte_appareils (compte, genre, cle, p256dh, auth, appareil, quand, usage) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(cle) DO UPDATE SET compte = excluded.compte, p256dh = excluded.p256dh, auth = excluded.auth,
                 appareil = excluded.appareil, quand = excluded.quand, usage = excluded.usage''',
              (cid, genre, cle, p256dh, auth, str(b.get('appareil') or '')[:40], time.time(), usage))
    return '200 OK', {'ok': True}


def desabonner(c, cid, b):
    c.execute('DELETE FROM alerte_appareils WHERE compte = ? AND cle = ?', (cid, str(b.get('cle') or '')))
    return '200 OK', {'ok': True}


def regler_copain(c, cid, b):
    import cafe
    p = cafe._par_pseudo(c, b.get('pseudo'))
    if not p:
        return '404 Not Found', {'erreur': 'aucun cycliste avec ce pseudo'}
    if b.get('actif'):
        c.execute('DELETE FROM alertes_off WHERE compte = ? AND copain = ?', (cid, p['compte']))
    else:
        c.execute('INSERT OR IGNORE INTO alertes_off (compte, copain) VALUES (?, ?)', (cid, p['compte']))
    return '200 OK', {'ok': True}


def essai(c, cid):
    n = envoyer(c, [cid], {'titre': '🔔 Alertes BRIKO-RIDE', 'texte': 'Les alertes marchent : vous serez prévenu quand un copain part rouler.',
                          'url': 'cafe.html', 'tag': 'essai'})
    return '200 OK', {'envoyes': n}


def effacer_compte(c, cid):
    for sql in ('DELETE FROM alerte_appareils WHERE compte = ?', 'DELETE FROM alertes_off WHERE compte = ? OR copain = ?',
                'DELETE FROM alertes_envoyees WHERE compte = ?'):
        c.execute(sql, (cid,) * sql.count('?'))
