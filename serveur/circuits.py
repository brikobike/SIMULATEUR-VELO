# Circuits Premium (serveur 1.16.0, demande de Patrick le 2026-12-29) : circuits préparés par Patrick, réservés aux abonnés.
# Rangés dans un dossier à part (DONNEES/circuits-premium), sans aucun lien avec les parcours des utilisateurs (synchro.py).
# FERMÉ tant que Patrick n'appuie pas sur « Ouvrir » : seul un compte administrateur les voit. Aucun paiement ici : l'accès
# d'un compte est donné à la main sur la page de Patrick (plus tard, le paiement appellera donner_acces()).
#   GET  /api/circuits               -> {ouvert, abonne, fin, jours, circuits: [{id, nom, texte, region, km, dplus, profil, n, octets,
#                                        serie, h, gratuit, images, dossier, acces, valable}], dossiers: [{id, nom}]}   liste visible par tous, « acces » selon le compte
#   GET  /api/circuits/<id>/image/<photo>  -> une photo du circuit (la première de la liste « images » sert de couverture)
#   GET  /api/circuits/<id>/pack/<i> -> tronçon i (de 0 à n-1), seulement si le circuit est gratuit ou le compte abonné
#   PUT  /api/circuits/ajouter?dossier=<id>  (administrateur, 1.19.0) -> un fichier .simvelo déposé dans l'appli, rangé en brouillon
#   PUT  /api/circuits/publier {ids}         (administrateur) -> publie ces brouillons
#   Pour l'administrateur, la liste a aussi « admin », les brouillons (publie: false), les dossiers vides et « incomplets ».
#   /circuits-admin?cle=…            page de Patrick (même clé que /stats) ; envois de fichiers en PUT (?a=pack ou ?a=image)
# « dossiers » (1.18.0) : dans l'ordre choisi par Patrick, seulement ceux qui contiennent un circuit visible ; « dossier » vaut null si non classé
# « h » : empreinte de chaque tronçon, pour que l'appli ne retélécharge que ce qui a changé
# « valable » : date (secondes) jusqu'à laquelle l'appli peut garder le circuit pour rouler sans internet, au plus JOURS jours
# et jamais après la fin de l'abonnement ; elle redemande la liste pour prolonger.
import html, json, math, os, re, secrets, shutil, struct, time
import commun as C
import comptes as K
from partage import _Index, _lire, _nombre, _recevoir, _texte

DOSSIER = os.path.join(C.DONNEES, 'circuits-premium')
ABONNES = os.path.join(DOSSIER, 'abonnes')       # index.json : {e-mail: {fin, source, depuis}}
ID_RE = re.compile(r'^[0-9a-f]{10}$')
JOURS = 30
TRONCONS_MAX = 60
IMAGE_MAX = 4 * 1024 * 1024      # la page réduit les photos avant l'envoi
IMAGES_MAX = 12
DOSSIERS_MAX = 40
POINTS_PROFIL = 120
IMAGES = {b'\xff\xd8\xff': 'image/jpeg', b'\x89PNG': 'image/png'}


# ---------------------------------------------------------------- réglage et lecture
def _tout():
    d = _lire(DOSSIER)
    return bool((d.get('_') or {}).get('ouvert')), {k: v for k, v in d.items() if ID_RE.match(k)}


def _dossiers(d=None):
    """Dossiers de classement [{id, nom}], dans l'ordre de Patrick (rangés avec le réglage « ouvert »)."""
    return ((_lire(DOSSIER) if d is None else d).get('_') or {}).get('dossiers') or []


def _complet(v):
    return v['n'] > 0 and len(v['troncons']) == v['n']


def _admin(compte):
    import courses
    return courses.est_admin(compte)


def fin_abonnement(compte):
    """Fin de l'accès de ce compte (secondes), ou 0."""
    a = _lire(ABONNES).get((compte or {}).get('email', '').lower()) if compte else None
    return a['fin'] if a and a['fin'] > time.time() else 0


def _acces(v, admin, fin):
    return bool(admin or v['gratuit'] or fin)


def liste(compte):
    ouvert, d = _tout()
    admin, fin, t = _admin(compte), fin_abonnement(compte), time.time()
    r = {'ouvert': ouvert, 'abonne': bool(fin), 'fin': fin or None, 'jours': JOURS, 'circuits': [], 'dossiers': []}
    if not ouvert and not admin:
        return r
    D = _dossiers()
    connus = {x['id'] for x in D}
    for k, v in sorted(d.items(), key=lambda x: (not x[1]['gratuit'], x[1]['nom'].lower())):
        if not _complet(v):
            if admin:
                r.setdefault('incomplets', []).append({'nom': v['nom'], 'recus': len(v['troncons']), 'n': v['n']})
            continue
        if not v['publie'] and not admin:
            continue
        a = _acces(v, admin, fin)
        limite = t + JOURS * 86400
        if a and not admin and not v['gratuit']:
            limite = min(limite, fin)
        r['circuits'].append(dict(id=k, publie=v['publie'], acces=a, valable=limite if a else None, **{x: v[x] for x in
                             ('nom', 'texte', 'region', 'km', 'dplus', 'profil', 'n', 'serie', 'gratuit')},
                             images=[x['id'] for x in v['images']], dossier=v.get('dossier') if v.get('dossier') in connus else None, h=[v['troncons'][str(i)]['sha'][:12] for i in range(v['n'])],
                             octets=sum(x['octets'] for x in v['troncons'].values())))
    pleins = {c['dossier'] for c in r['circuits']}
    r['dossiers'] = [x for x in D if admin or x['id'] in pleins]
    if admin:
        r['admin'] = True
    return r


def _visible(cid, compte):
    ouvert, d = _tout()
    v = d.get(cid)
    if not v or not ((ouvert and v['publie'] and _complet(v)) or _admin(compte)):
        return None
    return v


def pack(cid, i, compte):
    """Rend (chemin, None) ou (None, (code HTTP, réponse))."""
    v = _visible(cid, compte)
    if not v or i not in v['troncons']:
        return None, ('404 Not Found', {'erreur': 'circuit inconnu'})
    if not _acces(v, _admin(compte), fin_abonnement(compte)):
        if not compte:
            return None, ('401 Unauthorized', {'erreur': 'connectez-vous à votre compte', 'compte_requis': True})
        return None, ('403 Forbidden', {'erreur': 'circuit réservé aux abonnés', 'abonnement_requis': True})
    p = _fichier(cid, i)
    return (p, None) if os.path.exists(p) else (None, ('404 Not Found', {'erreur': 'fichier absent'}))


def image(cid, photo):
    """Photo (publique, comme une affiche) : (chemin, type) ou (None, None)."""
    v = _tout()[1].get(cid)
    x = next((x for x in v['images'] if x['id'] == photo), None) if v else None
    p = os.path.join(DOSSIER, cid, 'photo-' + x['id']) if x else None
    return (p, x['type']) if p and os.path.exists(p) else (None, None)


def _fichier(cid, i):
    return os.path.join(DOSSIER, cid, '%d.simvelo' % int(i))


# ---------------------------------------------------------------- accès donné à un compte
def donner_acces(email, fin, source):
    """Accès jusqu'à « fin » ; ne raccourcit jamais un accès déjà donné."""
    with _Index(ABONNES) as d:
        a = d.get(email)
        d[email] = {'fin': max(fin, a['fin'] if a else 0), 'source': source, 'depuis': a['depuis'] if a else time.time()}


def retirer_acces(email):
    with _Index(ABONNES) as d:
        d.pop(email, None)


def effacer_compte(email):
    if email in _lire(ABONNES):
        retirer_acces(email)


# ---------------------------------------------------------------- lecture d'un parcours .simvelo
def lire_pack(chemin):
    """En-tête du parcours : nom, tronçon, distance, dénivelé, relief [(m, altitude)]. ValueError si illisible."""
    from simvelo.packcrypt import decrypt_pack
    try:
        with open(chemin, 'rb') as f:
            b = f.read()
        if b[:8] == b'SIMVELO3':
            b = b[76 + struct.unpack('<I', b[72:76])[0]:]
        b = decrypt_pack(b)           # SIMVELO1 (non protégé) refusé, comme dans l'appli
        h = json.loads(b[12:12 + struct.unpack('<I', b[8:12])[0]])
        s, prec, relief = 0.0, None, []
        for p in h['route']['pts']:
            if prec:
                s += math.hypot((p[0] - prec[0]) * 110540, (p[1] - prec[1]) * 111320 * math.cos(math.radians(p[0])))
            relief.append((s, float(p[2])))
            prec = p
        if len(relief) < 2:
            raise ValueError
    except Exception:
        raise ValueError('parcours illisible')
    return {'nom': str(h.get('name') or 'Circuit'), 'serie': h.get('serie'), 'm': s, 'relief': relief, 'dplus': h.get('dplus')}


def _montee(relief):
    """D+ de secours (parcours sans dénivelé écrit) : les bosses de moins de 3 m ne comptent pas."""
    bas, total = relief[0][1], 0.0
    for _, z in relief:
        if z > bas + 3:
            total += z - bas
            bas = z
        elif z < bas:
            bas = z
    return total


def _profil(relief, n):
    """n altitudes régulièrement espacées."""
    fin, j, r = relief[-1][0], 0, []
    for k in range(n):
        x = fin * k / (n - 1)
        while j < len(relief) - 2 and relief[j + 1][0] < x:
            j += 1
        (a, za), (b, zb) = relief[j], relief[j + 1]
        r.append(round(za + (zb - za) * (min(1, max(0, (x - a) / (b - a))) if b > a else 0)))
    return r


def _resumer(v):
    """Distance, dénivelé et profil du circuit entier. Les tronçons débordent un peu l'un sur l'autre : chacun s'arrête où le suivant commence."""
    L = [v['troncons'][str(i)] for i in range(v['n'])]
    long = [(L[i + 1]['km0'] - t['km0']) if i + 1 < len(L) else t['km'] for i, t in enumerate(L)]
    v['km'] = round(sum(long), 1)
    v['dplus'] = round(sum(t['dplus'] * min(1, a / t['km']) for t, a in zip(L, long)))
    pts = []
    for t, a in zip(L, long):
        m = len(t['profil']) - 1
        pts += [((t['km0'] + t['km'] * k / m), z) for k, z in enumerate(t['profil']) if t['km'] * k / m <= a + 1e-6]
    v['profil'] = _profil([(x - pts[0][0], z) for x, z in pts], POINTS_PROFIL)


# ---------------------------------------------------------------- page de Patrick
def _neuf(d, **champs):
    """Ajoute un circuit vide, en brouillon, et rend son identifiant."""
    cid = secrets.token_hex(5)
    os.makedirs(os.path.join(DOSSIER, cid), exist_ok=True)
    d[cid] = {'dossier': None, 'nom': '', 'region': '', 'texte': '', 'gratuit': False, 'publie': False, 'images': [], 'n': 0, 'serie': '',
              'troncons': {}, 'km': 0, 'dplus': 0, 'profil': [], 'ajoute': time.time(), **champs}
    return cid


def _recevoir_pack(environ, ranger):
    """Reçoit un fichier .simvelo et le contrôle, puis appelle ranger(index, tronçon) qui rend l'identifiant du circuit ou (code, refus)."""
    tmp = os.path.join(DOSSIER, 'envoi-' + secrets.token_hex(4))
    try:
        r = _recevoir(environ, tmp)
        if isinstance(r, str):
            return '400 Bad Request', {'erreur': r}
        try:
            p = lire_pack(tmp)
            S = p['serie'] or {'n': 1, 'total': 1, 'km0': 0}
            i, total, km0 = int(S['n']) - 1, int(S['total']), float(S['km0'])
        except (ValueError, KeyError, TypeError):
            return '400 Bad Request', {'erreur': 'fichier illisible : il faut un parcours .simvelo du convertisseur'}
        import droits
        refus = droits.pack_refuse(tmp)
        if refus:
            return '403 Forbidden', {'erreur': refus}
        if not 0 <= i < total <= TRONCONS_MAX:
            return '400 Bad Request', {'erreur': 'numéro de tronçon invalide'}
        if i > 0 and km0 <= 0:
            return '400 Bad Request', {'erreur': 'tronçon sans position dans le parcours'}
        serie = str(S.get('id') or '')
        with _Index(DOSSIER) as d:
            cid = ranger(d, {'n': total, 'serie': serie, 'sha': r[0]})
            if isinstance(cid, tuple):
                return cid
            v = d[cid]
            deja = v['troncons'].get(str(i), {}).get('sha') == r[0]
            os.replace(tmp, _fichier(cid, i))
            v['n'], v['serie'] = total, serie
            v['troncons'][str(i)] = {'octets': r[1], 'sha': r[0], 'km0': km0, 'km': p['m'] / 1000,
                                     'dplus': _nombre(p['dplus'], 0, 100000, None) if p['dplus'] is not None else _montee(p['relief']),
                                     'profil': _profil(p['relief'], POINTS_PROFIL)}
            v['nom'] = v['nom'] or _texte(S.get('nom') or p['nom'], 80)
            if _complet(v):
                _resumer(v)
            return '200 OK', {'ok': True, 'id': cid, 'nom': v['nom'], 'deja': deja, 'recus': len(v['troncons']), 'n': total}
    except OSError as e:
        import errno
        if e.errno in (errno.ENOSPC, errno.EDQUOT):
            return '507 Insufficient Storage', {'erreur': 'plus de place sur le serveur'}
        raise
    finally:
        for x in (tmp, tmp + '.part'):
            if os.path.exists(x):
                os.remove(x)


def recevoir_troncon(cid, environ):
    if cid not in _tout()[1]:
        return '404 Not Found', {'erreur': 'circuit inconnu'}

    def ranger(d, t):
        v = d.get(cid)
        if not v:
            return '404 Not Found', {'erreur': 'circuit inconnu'}
        if v['troncons'] and (v['n'], v['serie']) != (t['n'], t['serie']):
            return '400 Bad Request', {'erreur': 'ces fichiers ne viennent pas du même parcours'}
        return cid
    return _recevoir_pack(environ, ranger)


def ajouter(dossier, environ):
    """Fichier déposé dans l'appli (1.19.0) : complète le circuit de la même série, reconnaît un fichier déjà reçu, sinon nouveau circuit en brouillon.
    dossier : identifiant, ou vide (un circuit déjà classé garde alors son dossier)."""
    def ranger(d, t):
        if dossier and not any(y['id'] == dossier for y in _dossiers(d)):
            return '404 Not Found', {'erreur': 'dossier introuvable'}
        cid = next((k for k, v in d.items() if ID_RE.match(k) and v['n'] == t['n'] and
                    ((t['serie'] and v['serie'] == t['serie']) or any(x['sha'] == t['sha'] for x in v['troncons'].values()))), None) or _neuf(d)
        if dossier:
            d[cid]['dossier'] = dossier
        return cid
    return _recevoir_pack(environ, ranger)


def publier(ids):
    """Publie les brouillons complets de cette liste ; rend leur nombre."""
    k = 0
    with _Index(DOSSIER) as d:
        for cid in ids if isinstance(ids, list) else []:
            v = d.get(cid) if isinstance(cid, str) and ID_RE.match(cid) else None
            if v and _complet(v) and not v['publie']:
                v['publie'] = True
                k += 1
    return k


def recevoir_image(cid, environ):
    v = _tout()[1].get(cid)
    if not v:
        return '404 Not Found', {'erreur': 'circuit inconnu'}
    if len(v['images']) >= IMAGES_MAX:
        return '400 Bad Request', {'erreur': f'{IMAGES_MAX} photos au plus par circuit'}
    try:
        n = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        n = 0
    if not 8 < n <= IMAGE_MAX:
        return '413 Payload Too Large', {'erreur': 'photo vide ou trop lourde (4 Mo au plus)'}
    b = environ['wsgi.input'].read(n)
    mime = next((m for s, m in IMAGES.items() if b.startswith(s)), 'image/webp' if b[:4] == b'RIFF' and b[8:12] == b'WEBP' else None)
    if not mime or len(b) != n:
        return '400 Bad Request', {'erreur': 'photo illisible : JPG, PNG ou WebP'}
    photo = secrets.token_hex(5)
    with open(os.path.join(DOSSIER, cid, 'photo-' + photo), 'wb') as f:
        f.write(b)
    with _Index(DOSSIER) as d:
        if cid in d:
            d[cid]['images'].append({'id': photo, 'type': mime})
    return '200 OK', {'ok': True}


def action(form):
    """Boutons de la page. Rend (message, identifiant du circuit créé ou None)."""
    a, cid = form.get('action'), form.get('id') or ''
    if a == 'creer':
        with _Index(DOSSIER) as d:
            x = form.get('dossier')
            cid = _neuf(d, dossier=x if any(y['id'] == x for y in _dossiers(d)) else None, nom=_texte(form.get('nom'), 80), region=_texte(form.get('region'), 60),
                        texte=_texte(form.get('texte'), 400), gratuit=form.get('gratuit') == '1')
        return 'Circuit ajouté en brouillon.', cid
    if a in ('ouvrir', 'fermer'):
        with _Index(DOSSIER) as d:
            d['_'] = {**(d.get('_') or {}), 'ouvert': a == 'ouvrir'}
        return ('Rubrique ouverte : tout le monde voit les circuits publiés.' if a == 'ouvrir' else 'Rubrique fermée : vous seul voyez les circuits.'), None
    if a == 'acces':
        email = K.email_valide(form.get('email'))
        jours = int(_nombre(form.get('jours'), 1, 3650, 0))
        if not email or not jours:
            return 'Adresse e-mail ou durée invalide.', None
        donner_acces(email, time.time() + jours * 86400, 'offert')
        return f'Accès donné à {email}.', None
    if a == 'retirer-acces':
        retirer_acces(str(form.get('email') or '').lower())
        return 'Accès retiré.', None
    if a and a.startswith('dossier-'):
        return _action_dossier(a, cid, _texte(form.get('nom'), 40)), None
    with _Index(DOSSIER) as d:
        v = d.get(cid) if ID_RE.match(cid) else None
        if not v:
            return 'Circuit introuvable.', None
        if a == 'modifier':
            v.update(nom=_texte(form.get('nom'), 80) or v['nom'], region=_texte(form.get('region'), 60), texte=_texte(form.get('texte'), 400),
                     gratuit=form.get('gratuit') == '1')
            return f'« {v["nom"]} » modifié.', None
        if a == 'classer':
            x = next((x for x in _dossiers(d) if x['id'] == form.get('dossier')), None)
            v['dossier'] = x['id'] if x else None
            return f'« {v["nom"]} » ' + (f'classé dans « {x["nom"]} ».' if x else 'sorti de son dossier.'), None
        if a == 'publier' and not _complet(v):
            return f'Il manque des tronçons : {len(v["troncons"])} reçus sur {v["n"] or "?"}.', None
        if a in ('publier', 'brouillon'):
            v['publie'] = a == 'publier'
            return f'« {v["nom"]} » ' + ('publié.' if v['publie'] else 'remis en brouillon.'), None
        if a in ('photo-premiere', 'photo-supprimer'):
            x = next((x for x in v['images'] if x['id'] == form.get('photo')), None)
            if not x:
                return 'Photo introuvable.', None
            v['images'].remove(x)
            if a == 'photo-premiere':
                v['images'].insert(0, x)
                return 'Photo mise en premier.', None
            try:
                os.remove(os.path.join(DOSSIER, cid, 'photo-' + x['id']))
            except OSError:
                pass
            return 'Photo supprimée.', None
        if a == 'supprimer':
            d.pop(cid)
            shutil.rmtree(os.path.join(DOSSIER, cid), ignore_errors=True)
            return f'« {v["nom"]} » supprimé.', None
    return '', None


def _action_dossier(a, x, nom):
    """Créer, renommer, monter ou supprimer un dossier. Supprimer un dossier garde ses circuits, qui redeviennent non classés."""
    with _Index(DOSSIER) as d:
        D = _dossiers(d)
        i = next((i for i, y in enumerate(D) if y['id'] == x), None)
        if a in ('dossier-creer', 'dossier-renommer'):
            if not nom:
                return 'Donnez un nom au dossier.'
            if any(y['nom'].lower() == nom.lower() and y['id'] != x for y in D):
                return f'Le dossier « {nom} » existe déjà.'
        if a == 'dossier-creer':
            if len(D) >= DOSSIERS_MAX:
                return f'{DOSSIERS_MAX} dossiers au plus.'
            d['_'] = {**(d.get('_') or {}), 'dossiers': D + [{'id': secrets.token_hex(5), 'nom': nom}]}
            return f'Dossier « {nom} » créé.'
        if i is None:
            return 'Dossier introuvable.'
        if a == 'dossier-renommer':
            D[i]['nom'] = nom
            return f'Dossier renommé en « {nom} ».'
        y = D.pop(i)
        if a == 'dossier-supprimer':
            for v in d.values():
                if v.get('dossier') == x:
                    v['dossier'] = None
            return f'Dossier « {y["nom"]} » supprimé. Ses circuits sont gardés, sans dossier.'
        D.insert(max(0, i - 1), y)
        return f'Dossier « {y["nom"]} » monté.'


def _svg(profil):
    if not profil:
        return ''
    a, b = min(profil), max(profil)
    e = max(b - a, 60)
    pts = ' '.join(f'{i * 300 / (len(profil) - 1):.1f},{56 - (z - a) * 50 / e:.1f}' for i, z in enumerate(profil))
    return f'<svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,60 {pts} 300,60"/></svg>'


STYLE = '''
#info{position:sticky;top:8px;z-index:5;box-shadow:var(--ombre)}.c>p{overflow-wrap:anywhere}.c.x{display:flex;flex-direction:column;gap:12px}.c.x>p{margin:0}.h span{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.h .gra{font-size:13px;font-weight:600;padding:3px 10px;border-radius:99px;color:var(--lien);background:var(--bleu2)}
.chif{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;color:var(--doux)}.chif b{color:var(--texte);font-size:16px}
.c.x>svg{width:100%;height:56px;display:block;background:var(--creux);border-radius:8px}.c.x polygon{fill:#4d8a5f}
.ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}figure{margin:0;min-width:0}.ph img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:9px;display:block;background:var(--creux)}
figcaption{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px;font-size:14px}figcaption button{font-size:13px;min-height:36px;padding:5px 10px}
textarea,select{font:inherit;width:100%;padding:9px 11px;border:1px solid var(--doux);border-radius:9px;background:var(--carte);color:var(--texte);min-height:42px}input[type=file]{display:block;width:100%;margin-top:6px;padding:10px;border:1px dashed var(--doux);border-radius:9px;font:inherit;font-size:14px;background:var(--creux);color:var(--texte)}input[type=checkbox]{width:20px;height:20px;margin:0;flex:none;accent-color:var(--orange)}
.f textarea{margin-top:4px;display:block}.f .l{grid-column:1/-1}.f .k{display:flex;align-items:center;gap:10px}.cl label,.lab{font-size:14px;font-weight:550;display:block}.cl select,.lab select{margin-top:4px}
.x .b button,.x .b .bt{font-size:14px;padding:7px 11px}.bas{margin-top:auto;flex-wrap:nowrap}.bas .cl{flex:1;min-width:0}.bas select{min-height:40px;margin:0;padding:6px 8px;font-size:14px}.bas button{white-space:nowrap}.couv{width:100%;aspect-ratio:2/1;object-fit:cover;border-radius:9px;display:block;background:var(--creux)}.gere .ph{margin:16px 0}.gere>.n{margin:12px 0 8px}.x:has(.gere[open]){grid-column:1/-1}.x:has(.gere[open])>.couv{display:none}details .f{margin-top:14px}summary{cursor:pointer}.gere>summary,.plus>summary{font-weight:600;color:var(--lien);padding:4px 0}.gere[open]>summary,.plus[open]>summary{margin-bottom:10px}
.grp{margin-bottom:18px}.grp>summary{font-size:17px;font-weight:650;padding:10px 0;overflow-wrap:anywhere}.grp>summary small{font-weight:400;color:var(--doux);font-size:14px}
.dos,.acc{list-style:none;margin:14px 0;padding:0}.dos li,.acc li{padding:12px 0;border-top:1px solid var(--trait)}.acc li{display:flex;justify-content:space-between;align-items:center;gap:10px;overflow-wrap:anywhere}.dos li>span{display:flex;justify-content:space-between;gap:10px;margin-bottom:8px;overflow-wrap:anywhere}.dos small{color:var(--doux);font-size:14px;white-space:nowrap;padding-top:2px}
.dos button,.dos .bt,.acc button{font-size:14px;min-height:38px;padding:6px 11px}.dos summary{list-style:none}.dos summary::-webkit-details-marker{display:none}.dos details[open]{flex-basis:100%;order:9}.dos details .b{margin-top:8px}.dos details form{flex-direction:row}.dos details input,.neuf input{flex:1 1 150px;width:auto;min-width:0}form.neuf{flex-direction:row}
@media(max-width:900px){#etat{order:-1}#dossiers{order:-1}}
'''


def page(cle, info=''):
    import habillage as H
    e, t = html.escape, time.time()
    ouvert, d = _tout()
    act = f'action="circuits-admin?cle={e(cle)}"'
    bt = lambda a, txt, cid='', cl='', conf='', plus='': (f'<form method=post {act}' + (f' data-sur="{e(conf)}"' if conf else '') +
        f'><input type=hidden name=action value={a}><input type=hidden name=id value="{e(cid)}">{plus}<button class="{cl}">{txt}</button></form>')
    D = _dossiers()
    pl = lambda n, mot: f'{n} {mot}{"s" if n > 1 else ""}'
    choix = lambda x: '<option value="">Sans dossier</option>' + ''.join(f'<option value={y["id"]} {"selected" if y["id"] == x else ""}>{e(y["nom"])}</option>' for y in D)
    champs = lambda v: (f'<label>Nom<input name=nom maxlength=80 value="{e(v.get("nom", ""))}" placeholder="Celui du fichier si vide"></label>'
        f'<label>Région<input name=region maxlength=60 value="{e(v.get("region", ""))}" placeholder="Corse"></label>'
        f'<label class=l>Description<textarea name=texte maxlength=400 rows=3>{e(v.get("texte", ""))}</textarea></label>'
        f'<label class="l k"><input type=checkbox name=gratuit value=1 {"checked" if v.get("gratuit") else ""}> Circuit gratuit (ouvert à tous, sans abonnement)</label>')
    photos = lambda k, v: '<div class=ph>' + ''.join(
        f'<figure><img src="api/circuits/{k}/image/{x["id"]}" alt="" loading=lazy><figcaption>'
        + ('<b>Couverture</b>' if not i else bt('photo-premiere', 'En premier', k, plus=f'<input type=hidden name=photo value={x["id"]}>'))
        + bt('photo-supprimer', 'Supprimer', k, 'rouge', 'Supprimer cette photo ?', f'<input type=hidden name=photo value={x["id"]}>') + '</figcaption></figure>'
        for i, x in enumerate(v['images'])) + '</div>' if v['images'] else ''
    # rangés comme dans l'appli : dossier par dossier, puis les circuits sans dossier
    rang, groupes, nb = {y['id']: i for i, y in enumerate(D)}, {}, {'publie': 0, 'brouillon': 0, 'manque': 0}
    for k, v in sorted(d.items(), key=lambda x: (rang.get(x[1].get('dossier'), len(D)), -x[1]['ajoute'])):
        ok = _complet(v)
        genre = 'publie' if v['publie'] else 'brouillon' if ok else 'manque'
        nb[genre] += 1
        st = {'publie': '<span class=oui>publié</span>', 'brouillon': '<span class=att>brouillon</span>'}.get(genre) or f'<span class=non>envoi incomplet ({len(v["troncons"])} sur {v["n"] or "?"})</span>'
        km, mo = str(v['km']).replace('.', ','), math.ceil(sum(x['octets'] for x in v['troncons'].values()) / 1e6)
        groupes.setdefault(v.get('dossier') if v.get('dossier') in rang else '', []).append(
            f'<article class="c x" data-e={genre} data-q="{e((v["nom"] + " " + v["region"]).lower())}"><div class=h><b>{e(v["nom"] or "Sans nom")}</b><span>{"<i class=gra style=font-style:normal>gratuit</i>" if v["gratuit"] else ""}{st}</span></div>'
            + (f'<img class=couv src="api/circuits/{k}/image/{v["images"][0]["id"]}" alt="" loading=lazy>' if v['images'] else '') + _svg(v['profil'])
            + f'<div class=chif><span><b>{km}</b> km</span><span><b>{v["dplus"]}</b> m D+</span>' + (f'<span>{e(v["region"])}</span>' if v['region'] else '') + '</div>'
            + (f'<p class=n>{e(v["texte"])}</p>' if v['texte'] else '')
            + '<div class="b bas">' + (f'<form method=post {act} class=cl><input type=hidden name=action value=classer><input type=hidden name=id value={k}><select name=dossier data-auto aria-label="Dossier">{choix(v.get("dossier"))}</select></form>' if D else '')
            + (bt('brouillon', 'Retirer de la liste', k) if v['publie'] else bt('publier', 'Publier', k, 'vert') if ok else '') + '</div>'
            # tout le reste est replié : une fiche courte par circuit, même avec des dizaines de cols
            + f'<details class=gere><summary>Modifier, photos, fichiers</summary><form method=post {act} class=f><input type=hidden name=action value=modifier><input type=hidden name=id value={k}>{champs(v)}<button>Enregistrer</button></form>'
            + photos(k, v) + f'<p class=n>{pl(v["n"], "fichier")} .simvelo, {mo} Mo</p><div class=b><label class="bt photo">Ajouter des photos<input type=file multiple hidden data-id={k} accept="image/*"></label>'
            + f'<label class=bt>Ajouter ou remplacer les fichiers .simvelo<input type=file multiple hidden data-id={k}></label>'
            + bt('supprimer', 'Supprimer le circuit', k, 'rouge', 'Supprimer ce circuit du serveur ? Cette action est définitive.') + '</div></details></article>')
    nom_dossier = {y['id']: y['nom'] for y in D}
    liste_c = ''.join((f'<details class=grp open data-g="{g}"><summary>{"📁 " + e(nom_dossier[g]) if g else "Sans dossier"} <small>{pl(len(L), "circuit")}</small></summary>' if D else '<div class=grp>')
                      + f'<div class=liste>{"".join(L)}</div>' + ('</details>' if D else '</div>') for g, L in groupes.items())
    DO = ''.join(f'<li><span><span>📁 <b>{e(y["nom"])}</b></span><small>{pl(len(groupes.get(y["id"], [])), "circuit")}</small></span><div class=b>' + (bt('dossier-monter', '↑ Monter', y['id']) if i else '')
                 + f'<details><summary class=bt>Renommer</summary><form method=post {act} class=b><input type=hidden name=action value=dossier-renommer><input type=hidden name=id value={y["id"]}><input name=nom maxlength=40 required aria-label="Nouveau nom" value="{e(y["nom"])}"><button>Enregistrer</button></form></details>'
                 + bt('dossier-supprimer', 'Supprimer', y['id'], 'rouge', 'Supprimer ce dossier ? Ses circuits sont gardés, sans dossier.') + '</div></li>' for i, y in enumerate(D))
    abo = sorted(_lire(ABONNES).items(), key=lambda x: -x[1]['fin'])
    from droits import _jour
    A = ''.join(f'<li><span>{e(m)}<br><small class=n>' + (f'jusqu\'au {_jour(a["fin"])}' if a['fin'] > t else 'terminé') + '</small></span>'
                + bt('retirer-acces', 'Retirer', '', 'rouge', 'Retirer l\'accès de ce compte ?', f'<input type=hidden name=email value="{e(m)}">') + '</li>' for m, a in abo)
    etat = ('<section id=etat class="c on"><h2>Rubrique ouverte</h2><p>Tout le monde voit les circuits publiés dans l\'appli. Seuls les abonnés peuvent rouler ceux qui ne sont pas gratuits.</p>'
            + bt('fermer', 'Fermer la rubrique', conf='Fermer ? Plus personne ne verra les circuits, abonnés compris.') if ouvert else
            '<section id=etat class="c off"><h2>🔒 Rubrique fermée</h2><p>Vous seul voyez les circuits. Vous pouvez les préparer tranquillement.</p>'
            + bt('ouvrir', 'Ouvrir la rubrique', conf='Ouvrir ? Tout le monde verra les circuits publiés.')) + '</section>'
    n = len(d)
    tuiles = ''.join(f'<div class=t><b>{x}</b><small>{y}</small></div>' for x, y in (
        (n, 'circuits' if n > 1 else 'circuit'), (nb['publie'], 'publiés' if nb['publie'] > 1 else 'publié'), (nb['brouillon'], 'brouillons' if nb['brouillon'] > 1 else 'brouillon'), (len(D), 'dossiers' if len(D) > 1 else 'dossier')))
    filtres = ''.join(f'<button type=button data-f={f} aria-pressed={"true" if f == "tous" else "false"}>{x} ({y})</button>'
                      for f, x, y in (('tous', 'Tous', n), ('publie', 'Publiés', nb['publie']), ('brouillon', 'Brouillons', nb['brouillon']), ('manque', 'Incomplets', nb['manque'])) if y or f != 'manque')
    corps = f'''<p class=info id=info role=status {"" if info else "hidden"}>{e(info)}</p><div class=tuiles>{tuiles}</div><div class=cols><div>
<details class="c plus"><summary>Ajouter un circuit</summary><form id=nouveau><input type=hidden name=action value=creer><div class=f>
<label class=l>Fichiers .simvelo du convertisseur (tous les tronçons ensemble)<input type=file id=fic multiple required></label>
<label class=l>Vos captures d'écran ou photos ({IMAGES_MAX} au plus, vous pourrez en ajouter plus tard)<input type=file id=pho multiple accept="image/*"></label>
{'<label class="l lab">Dossier <select name=dossier>' + choix(None) + '</select></label>' if D else ''}{champs({})}</div><p style="margin-top:14px"><button class=vert>Ajouter en brouillon</button></p></form></details>
<section><h2>Mes circuits</h2>{f"""<div class=outils><input type=search id=cherche placeholder="Chercher un nom, une région" aria-label="Chercher un circuit"><div class=filtres role=group aria-label="Afficher">{filtres}</div></div>{liste_c}<p id=rien class=n hidden>Aucun circuit ne correspond.</p>""" if n else "<p class=n>Aucun circuit pour le moment.</p>"}</section></div>
<div>{etat}<section id=dossiers class=c><h2>Mes dossiers</h2><p class=n>L'appli les montre dans cet ordre. Un dossier vide n'y apparaît que pour vous. Vous pouvez aussi glisser vos fichiers .simvelo sur un dossier directement dans l'appli.</p>
<ul class=dos>{DO}</ul><form method=post {act} class="b neuf"><input type=hidden name=action value=dossier-creer><input name=nom maxlength=40 required placeholder="Nom du dossier" aria-label="Nom du dossier"><button class=vert>Créer le dossier</button></form></section>
<section class=c><h2>Comptes qui ont l'accès ({len(abo)})</h2><p class=n>Pour essayer ou offrir l'accès, avec l'e-mail du compte BRIKO-RIDE.</p><form method=post {act} class=f><input type=hidden name=action value=acces>
<label>E-mail<input name=email type=email required></label><label>Durée en jours<input name=jours type=number min=1 max=3650 value=30></label><button>Donner l'accès</button></form><ul class=acc>{A}</ul></section></div></div>
'''
    script = f'''<script>const U='circuits-admin?cle='+encodeURIComponent({json.dumps(cle).replace("<", chr(92) + "u003c")}),I=document.getElementById('info');
const dire=(m)=>{{I.hidden=false;I.textContent=m;I.scrollIntoView({{block:'nearest'}})}};
const envoi=(a,id,f,p)=>new Promise((ok,ko)=>{{const x=new XMLHttpRequest();x.open('PUT',U+'&a='+a+'&id='+id);x.setRequestHeader('Content-Type','application/octet-stream');
x.upload.onprogress=e=>p(e.loaded/e.total);x.onerror=()=>ko(Error('connexion coupée'));x.onload=()=>{{let j={{}};try{{j=JSON.parse(x.responseText)}}catch(e){{}}x.status===200?ok(j):ko(Error(j.erreur||'erreur '+x.status))}};x.send(f)}});
// photo réduite avant l'envoi : une capture de téléphone pèse souvent plus de 4 Mo
const reduire=async f=>{{let b;try{{b=await createImageBitmap(f)}}catch(e){{throw Error('photo illisible sur cet appareil')}}
const k=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext('2d').drawImage(b,0,0,c.width,c.height);b.close();
return new Promise((ok,ko)=>c.toBlob(x=>x?ok(x):ko(Error('photo illisible')),'image/jpeg',.86))}};
async function tout(id,F){{let i=0;for(const f of F){{i++;const im=f.type.startsWith('image/');
try{{await envoi(im?'image':'pack',id,im?await reduire(f):f,q=>dire('Envoi '+i+' sur '+F.length+' : '+f.name+' ('+Math.round(q*100)+' %)'))}}catch(e){{throw Error(f.name+' : '+e.message)}}}}}}
const fini=(m)=>{{location.href=U+'&info='+encodeURIComponent(m)}};
document.getElementById('nouveau').onsubmit=async e=>{{e.preventDefault();const f=e.target,b=f.querySelector('button'),F=[...document.getElementById('fic').files,...document.getElementById('pho').files];
if(!F.some(x=>/\\.simvelo$/i.test(x.name)))return dire('Choisissez au moins un fichier .simvelo.');b.disabled=true;let id;
try{{const r=await fetch(U+'&a=creer',{{method:'PUT',headers:{{'Content-Type':'application/x-www-form-urlencoded'}},body:new URLSearchParams(new FormData(f))}});if(!r.ok)throw Error('erreur '+r.status);
id=(await r.json()).id;await tout(id,F);fini('Circuit ajouté en brouillon : vérifiez-le puis appuyez sur Publier.')}}
catch(x){{id?fini('Envoi arrêté. '+x.message+'. Le circuit est resté dans la liste : complétez-le ou supprimez-le.'):dire('Envoi impossible : '+x.message);b.disabled=false}}}};
document.querySelectorAll('input[data-id]').forEach(n=>n.onchange=async()=>{{try{{await tout(n.dataset.id,[...n.files]);fini(n.accept?'Photos ajoutées.':'Fichiers ajoutés.')}}catch(x){{dire('Envoi arrêté. '+x.message)}}n.value=''}});
// tous les boutons passent en PUT : la protection de l'hébergeur renvoie les POST des navigateurs (voir passenger_wsgi.py, 1.13.6)
const partir=async f=>{{try{{const r=await fetch(U,{{method:'PUT',headers:{{'Content-Type':'application/x-www-form-urlencoded'}},body:new URLSearchParams(new FormData(f))}});
if(!r.ok)throw Error('erreur '+r.status);location.href=r.url}}catch(x){{dire('Impossible : '+x.message)}}}};
document.querySelectorAll('select[data-auto]').forEach(n=>n.onchange=()=>partir(n.form));
// confirmation en deux appuis (la page s'ouvre dans l'appli, où le navigateur bloque confirm())
document.querySelectorAll('form[method=post]').forEach(f=>f.onsubmit=e=>{{e.preventDefault();if(!f.dataset.sur||f.dataset.ok)return partir(f);f.dataset.ok=1;const b=f.querySelector('button'),x=b.textContent;
b.textContent='Confirmer : '+x.toLowerCase();const p=document.createElement('p');p.textContent=f.dataset.sur;p.setAttribute('role','alert');f.prepend(p);
setTimeout(()=>{{delete f.dataset.ok;b.textContent=x;p.remove()}},15000)}})
// recherche, filtres, dossiers repliés (retenus : la page se recharge après chaque bouton)
document.querySelectorAll('.grp[data-g]').forEach(g=>{{const k='circuits-replie-'+g.dataset.g;try{{if(sessionStorage.getItem(k))g.open=false}}catch(x){{}}
g.querySelector('summary').addEventListener('click',()=>{{try{{g.open?sessionStorage.setItem(k,'1'):sessionStorage.removeItem(k)}}catch(x){{}}}})}});
(()=>{{const q=document.getElementById('cherche'),F=[...document.querySelectorAll('[data-f]')],r=document.getElementById('rien');if(!q)return;let f='tous';
const m=()=>{{const s=q.value.trim().toLowerCase();let n=0;document.querySelectorAll('.grp').forEach(g=>{{let k=0;g.querySelectorAll('.x').forEach(l=>{{const v=(f==='tous'||l.dataset.e===f)&&l.dataset.q.includes(s);l.hidden=!v;k+=v}});g.hidden=!k;n+=k;if(k&&s)g.open=true}});
r.hidden=!!n;F.forEach(b=>b.setAttribute('aria-pressed',b.dataset.f===f))}};q.oninput=m;F.forEach(b=>b.onclick=()=>{{f=b.dataset.f;m()}})}})()</script>'''
    return H.page(cle, 'circuits-admin', 'Circuits Premium', corps + script, STYLE)
