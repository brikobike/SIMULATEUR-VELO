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
        'TTL': '3600', 'Urgency': 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
        'Authorization': f'vapid t={_jwt_es256(k, u.scheme + "://" + u.netloc)}, k={cle_publique()}'})
    return r.status_code not in (404, 410)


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
                       'android': {'priority': 'high', 'notification': {'channel_id': 'copains', 'tag': charge.get('tag', 'copain')}}}}
    r = requests.post(f'https://fcm.googleapis.com/v1/projects/{projet}/messages:send', json=msg, timeout=10,
                      headers={'Authorization': 'Bearer ' + acces})
    if r.status_code in (404, 400) and ('UNREGISTERED' in r.text or 'INVALID_ARGUMENT' in r.text and 'token' in r.text):
        return False
    return True


# ---------------- envoi ----------------
def envoyer(c, comptes, charge):
    """Envoie la même alerte à tous les appareils abonnés de ces comptes. Rend le nombre d'envois réussis."""
    if not comptes:
        return 0
    q = ','.join('?' * len(comptes))
    abos = [dict(r) for r in c.execute(f'SELECT * FROM alerte_appareils WHERE compte IN ({q})', list(comptes)).fetchall()]
    n = 0
    for ab in abos:
        try:
            if ab['genre'] == 'fcm':
                if not fcm_pret():
                    continue
                ok = _envoyer_fcm(ab, charge)
            else:
                ok = _envoyer_web(ab, charge)
            if ok:
                n += 1
            else:
                c.execute('DELETE FROM alerte_appareils WHERE id = ?', (ab['id'],))
        except Exception as e:   # un appareil injoignable ne bloque pas les autres
            print(f'alertes : envoi impossible ({ab["genre"]}) : {e}', flush=True)
    return n


def depart(cid, pseudo, parcours, plateforme):
    """Appelée quand un cycliste ouvre une nouvelle sortie : prévient ses copains abonnés (en arrière-plan)."""
    def tache():
        try:
            import cafe
            c = cafe.db()
            t = time.time()
            r = c.execute('SELECT quand FROM alertes_envoyees WHERE compte = ?', (cid,)).fetchone()
            if r and t - r[0] < ESPACEMENT:
                return
            amis = [x[0] for x in c.execute('''SELECT l.b FROM liens l WHERE l.a = ? AND l.etat = 'ami'
                AND EXISTS (SELECT 1 FROM liens m WHERE m.a = l.b AND m.b = l.a AND m.etat = 'ami')
                AND NOT EXISTS (SELECT 1 FROM blocages k WHERE (k.a = l.a AND k.b = l.b) OR (k.a = l.b AND k.b = l.a))
                AND NOT EXISTS (SELECT 1 FROM alertes_off o WHERE o.compte = l.b AND o.copain = l.a)''', (cid,)).fetchall()]
            if not amis:
                return
            c.execute('INSERT OR REPLACE INTO alertes_envoyees (compte, quand) VALUES (?, ?)', (cid, t))
            ou = f' : {parcours}' if parcours else ''
            envoyer(c, amis, {'titre': f'🚴 {pseudo} part rouler', 'texte': f'{pseudo} commence sa sortie{ou}. Touchez pour la suivre au café.',
                              'url': 'cafe.html', 'tag': 'depart-' + str(cid)})
        except Exception:
            pass
    threading.Thread(target=tache, daemon=True).start()


# ---------------- réglages de chacun (café, onglet Copains) ----------------
def lire(c, cid, cle=None):
    import cafe
    copains = c.execute('''SELECT p.compte, p.pseudo FROM liens l JOIN profils p ON p.compte = l.b
        WHERE l.a = ? AND l.etat = 'ami' ORDER BY p.pseudo COLLATE NOCASE''', (cid,)).fetchall()
    off = {r[0] for r in c.execute('SELECT copain FROM alertes_off WHERE compte = ?', (cid,)).fetchall()}
    n = c.execute('SELECT COUNT(*) FROM alerte_appareils WHERE compte = ?', (cid,)).fetchone()[0]
    ici = bool(cle) and c.execute('SELECT 1 FROM alerte_appareils WHERE compte = ? AND cle = ?', (cid, cle)).fetchone() is not None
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
    if c.execute('SELECT COUNT(*) FROM alerte_appareils WHERE compte = ?', (cid,)).fetchone()[0] >= 10:
        c.execute('DELETE FROM alerte_appareils WHERE id = (SELECT id FROM alerte_appareils WHERE compte = ? ORDER BY quand LIMIT 1)', (cid,))
    c.execute('''INSERT INTO alerte_appareils (compte, genre, cle, p256dh, auth, appareil, quand) VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(cle) DO UPDATE SET compte = excluded.compte, p256dh = excluded.p256dh, auth = excluded.auth,
                 appareil = excluded.appareil, quand = excluded.quand''',
              (cid, genre, cle, p256dh, auth, str(b.get('appareil') or '')[:40], time.time()))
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
