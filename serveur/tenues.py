# Tenues personnalisées (vélo, couleurs, logo du club) : voir code-source/src/tenue.js.
#   POST /api/logo            corps = image PNG/JPEG/WebP brute (≤ 400 Ko) -> {"id": 16 caractères hexadécimaux}
#   GET  /api/logo/<id>       l'image (mise en cache longtemps par les navigateurs : l'id est son empreinte)
#   GET  /api/courses/<id>/tenues   {"tenues": {"<dossard>": "<code de tenue>"}} (codes donnés à l'inscription)
# L'id d'un logo est le début de l'empreinte SHA-256 du fichier : deux cyclistes du même club qui envoient la
# même image partagent le même fichier. Pas de vérification par l'organisateur (choix de Patrick).
import hashlib, os, re
import commun as C

DOSSIER = os.path.join(C.DONNEES, 'logos')
LOGO_MAXI = 400 * 1024   # 400 Ko : maillots complets (motif 2048 px) rangés comme les logos
MAX_LOGOS = int(os.environ.get('SIMVELO_LOGOS_MAX', 50000))
ID_RE = re.compile(r'^[0-9a-f]{16}$')
CODE_RE = re.compile(r'^1\|[0-2]\|[0-9a-f]{6}(\|[0-9a-f]{6}){5}\|[0-7]\|([0-9a-f]{16})?(\|[0-9a-f]{16})?$')   # dernier champ facultatif : maillot complet (motif)
TYPES = {b'\x89PNG': ('png', 'image/png'), b'\xff\xd8\xff': ('jpg', 'image/jpeg'), b'RIFF': ('webp', 'image/webp')}


def _type(data):
    for magie, t in TYPES.items():
        if data.startswith(magie):
            if t[0] == 'webp' and data[8:12] != b'WEBP':
                return None
            return t
    return None


def code_valide(code):
    """Code de tenue envoyé par l'appli, ou '' s'il est absent ou mal formé."""
    code = str(code or '')[:100].lower()
    return code if CODE_RE.match(code) else ''


def recevoir(environ):
    try:
        n = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        n = 0
    if n <= 0:
        return '400 Bad Request', {'erreur': 'image vide'}
    if n > LOGO_MAXI:
        return '413 Payload Too Large', {'erreur': 'image trop lourde (400 Ko au plus)'}
    data = environ['wsgi.input'].read(n)
    t = _type(data)
    if not t:
        return '415 Unsupported Media Type', {'erreur': 'PNG, JPEG ou WebP seulement'}
    ident = hashlib.sha256(data).hexdigest()[:16]
    os.makedirs(DOSSIER, exist_ok=True)
    p = os.path.join(DOSSIER, ident + '.' + t[0])
    if not os.path.exists(p):
        try:
            if len(os.listdir(DOSSIER)) >= MAX_LOGOS:
                return '507 Insufficient Storage', {'erreur': 'serveur plein'}
        except OSError:
            pass
        tmp = p + '.part'
        with open(tmp, 'wb') as f:
            f.write(data)
        os.replace(tmp, p)
    return '200 OK', {'id': ident}


def chemin(ident):
    """(chemin, type MIME) du logo, ou (None, None)."""
    if not ID_RE.match(ident or ''):
        return None, None
    for ext, mime in (('png', 'image/png'), ('jpg', 'image/jpeg'), ('webp', 'image/webp')):
        p = os.path.join(DOSSIER, ident + '.' + ext)
        if os.path.exists(p):
            return p, mime
    return None, None
