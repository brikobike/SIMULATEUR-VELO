# Bâtiments redessinés par Claude d'après les photos de l'utilisateur (FACULTATIF).
# Rien n'est appelé et rien n'est payé tant qu'aucune clé Anthropic n'est enregistrée ET que l'utilisateur n'a
# pas lancé lui-même « Faire redessiner par Claude » sur un bâtiment. Les plans obtenus sont gardés dans la
# bibliothèque (%LOCALAPPDATA%\SimulateurVelo\batiments.json) et ajoutés gratuitement à chaque conversion dont
# le parcours passe à moins de 700 m.
#
# Format du plan = champ "plans" du pack (voir FORMAT-PACK.md et plans.js du simulateur) : purement déclaratif.
import base64, io, json, math, os, re, time, uuid

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

from .sources import photo_sources, FRANCE, intersects
from .net import ALTI

MODEL = 'claude-opus-5-5'
PRICE_IN, PRICE_OUT = 4.0, 20.0          # $ par million de jetons (Claude Opus 5.5)
MAX_PHOTOS = 6
OVERPASS = 'https://overpass-api.de/api/interpreter'
MATS = ('plaster', 'stone', 'wood', 'tile', 'metal', 'glass', 'slate', 'concrete')
EXTRA_PLANS = []                         # plans ajoutés en ligne de commande (--plan fichier.json), pour les essais
STYLES = ('gable', 'gablez', 'hip', 'shed', 'flat')
KX = lambda lat: math.cos(math.radians(lat)) * 111320
KZ = 110540


# ------------------------------------------------------------------ bibliothèque
def lib_path():
    base = os.environ.get('LOCALAPPDATA') or os.path.expanduser('~/.local/share')
    d = os.path.join(base, 'SimulateurVelo'); os.makedirs(d, exist_ok=True)
    return os.path.join(d, 'batiments.json')


def export_dir():
    d = os.path.join(os.path.expanduser('~'), 'Documents', 'BRIKO-RIDE', 'Bâtiments Claude'); os.makedirs(d, exist_ok=True)
    return d


def load_lib():
    try:
        with open(lib_path(), encoding='utf-8') as f:
            d = json.load(f)
        return d if isinstance(d, list) else []
    except Exception:
        return []


def save_lib(lib):
    p = lib_path(); tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(lib, f, ensure_ascii=False, indent=1)
    os.replace(tmp, p)


def new_entry(photos, lat=None, lon=None, name=''):
    return dict(id=uuid.uuid4().hex[:12], name=name, photos=list(photos), lat=lat, lon=lon, ring=None, cam=None,
                plan=None, cost=0.0, created=time.strftime('%Y-%m-%d %H:%M'))


def plans_near_route(route_pts, lib=None, maxd=700):
    """Plans de la bibliothèque à moins de maxd m du tracé ([[lat, lon, …]…]) : ajoutés au pack (gratuit)."""
    out = []
    for e in (lib if lib is not None else load_lib()):
        p = e.get('plan')
        if not p:
            continue
        kx = KX(p['lat'])
        best = min(math.hypot((q[1] - p['lon']) * kx, (q[0] - p['lat']) * KZ) for q in route_pts[::3] or route_pts)
        if best <= maxd:
            out.append(p)
    return out


# ------------------------------------------------------------------ photos
def exif_info(path):
    """Position GPS (et direction de prise de vue si l'appareil l'écrit) d'une photo, sinon None."""
    try:
        im = Image.open(path)
        ex = im.getexif()
        g = ex.get_ifd(0x8825)
        if not g or 2 not in g or 4 not in g:
            return None
        def deg(v):
            return float(v[0]) + float(v[1]) / 60 + float(v[2]) / 3600
        lat, lon = deg(g[2]), deg(g[4])
        if g.get(1) == 'S': lat = -lat
        if g.get(3) == 'W': lon = -lon
        d = g.get(17)
        return dict(lat=lat, lon=lon, dir=float(d) if d is not None else None)
    except Exception:
        return None


def photo_b64(path, side=1568):
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    im.thumbnail((side, side), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=85)
    return base64.standard_b64encode(b.getvalue()).decode()


def img_b64(im, fmt='PNG'):
    b = io.BytesIO(); im.save(b, fmt)
    return base64.standard_b64encode(b.getvalue()).decode()


# ------------------------------------------------------------------ emprises et vue aérienne
def footprints_near(net, lat, lon, r=110):
    """Emprises des bâtiments autour d'un point : [{ring:[[lon,lat]…], h, usage}] (BD TOPO en France, sinon OSM)."""
    dla, dlo = r / KZ, r / KX(lat)
    bll = (lat - dla, lon - dlo, lat + dla, lon + dlo)
    out = []
    if intersects(FRANCE, bll):
        for f in net.wfs_all('BDTOPO_V3:batiment', bll[1], bll[0], bll[3], bll[2], 'hauteur,nombre_d_etages,usage_1,nature,geometrie'):
            g = f.get('geometry') or {}
            c = g.get('coordinates')
            if not c:
                continue
            while isinstance(c[0][0][0], list):   # MultiPolygon → premier polygone
                c = c[0]
            ring = [[round(p[0], 7), round(p[1], 7)] for p in c[0]]
            pr = f.get('properties') or {}
            out.append(dict(ring=ring, h=float(pr.get('hauteur') or ((pr.get('nombre_d_etages') or 0) * 3) or 6),
                            usage=pr.get('usage_1') or pr.get('nature') or ''))
    if not out:
        b = f'{bll[0]:.6f},{bll[1]:.6f},{bll[2]:.6f},{bll[3]:.6f}'
        try:
            raw = net.get(OVERPASS, method='POST', data={'data': f'[out:json][timeout:60];way["building"]({b});out geom;'},
                          binary=False, tries=2, timeout=60)
            for e in json.loads(raw).get('elements', []):
                geo = e.get('geometry') or []
                if len(geo) < 4:
                    continue
                tg = e.get('tags') or {}
                h = tg.get('height') or ''
                try: h = float(re.sub('[^0-9.]', '', h) or 0)
                except ValueError: h = 0
                out.append(dict(ring=[[round(p['lon'], 7), round(p['lat'], 7)] for p in geo],
                                h=h or (float(tg.get('building:levels') or 0) * 3) or 6, usage=tg.get('building', '')))
        except Exception:
            pass
    return out


def local_xy(ring, lat0, lon0):
    kx = KX(lat0)
    return [((p[0] - lon0) * kx, (p[1] - lat0) * KZ) for p in ring]   # x = est, y = nord


def point_in(poly, x, y):
    ins = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1:
            ins = not ins
    return ins


def road_near(net, lat, lon, r=90):
    """Point [lat, lon] de la route la plus proche (BD TOPO en France, sinon OSM), ou None."""
    dla, dlo = r / KZ, r / KX(lat)
    bll = (lat - dla, lon - dlo, lat + dla, lon + dlo)
    lines = []
    try:
        if intersects(FRANCE, bll):
            for f in net.wfs_all('BDTOPO_V3:troncon_de_route', bll[1], bll[0], bll[3], bll[2], 'nature,geometrie'):
                g = f.get('geometry') or {}
                if (f.get('properties') or {}).get('nature') in ('Sentier', 'Escalier', 'Piste cyclable'):
                    continue
                c = g.get('coordinates') or []
                for part in (c if g.get('type') == 'MultiLineString' else [c]):
                    lines.append([(p[0], p[1]) for p in part])
        else:
            b = f'{bll[0]:.6f},{bll[1]:.6f},{bll[2]:.6f},{bll[3]:.6f}'
            raw = net.get(OVERPASS, method='POST', data={'data': f'[out:json][timeout:60];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service)$"]({b});out geom;'},
                          binary=False, tries=2, timeout=60)
            for e in json.loads(raw).get('elements', []):
                lines.append([(p['lon'], p['lat']) for p in e.get('geometry') or []])
    except Exception:
        return None
    kx = KX(lat); best = None
    for ln in lines:
        P = [((p[0] - lon) * kx, (p[1] - lat) * KZ) for p in ln]
        for (x1, y1), (x2, y2) in zip(P, P[1:]):
            dx, dy = x2 - x1, y2 - y1; L2 = dx * dx + dy * dy or 1e-9
            t = max(0.0, min(1.0, -(x1 * dx + y1 * dy) / L2)); x, y = x1 + t * dx, y1 + t * dy
            dd = math.hypot(x, y)
            if best is None or dd < best[0]:
                best = (dd, lat + y / KZ, lon + x / kx)
    return [best[1], best[2]] if best else None


def ortho(net, lat, lon, half=45.0, px=800, log=print):
    """Vue aérienne carrée (2·half m de côté) centrée sur le point, à la meilleure source disponible."""
    dla, dlo = half / KZ, half / KX(lat)
    bll = (lat - dla, lon - dlo, lat + dla, lon + dlo)
    for s in photo_sources():
        if s.res > 1.0 or not s.covers(bll):
            continue
        try:
            a, ok = s.fetch(net, bll, px, px, 2 * half / px)
            if ok.mean() > 0.5:
                return Image.fromarray(a.astype(np.uint8)), s.credit
        except Exception as e:
            log(f'Vue aérienne {s.key} : {str(e)[:100]}')
    return Image.new('RGB', (px, px), (128, 128, 128)), 'aucune vue aérienne'


def obb(pts):
    """Rectangle orienté minimal (points x est, y nord) : centre, axe u (long côté), demi-longueurs."""
    best = None
    for i in range(len(pts)):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % len(pts)]
        L = math.hypot(x2 - x1, y2 - y1)
        if L < 0.5:
            continue
        ux, uy = (x2 - x1) / L, (y2 - y1) / L
        a = [x * ux + y * uy for x, y in pts]; b = [-x * uy + y * ux for x, y in pts]
        area = (max(a) - min(a)) * (max(b) - min(b))
        if not best or area < best[0]:
            ca, cb = (max(a) + min(a)) / 2, (max(b) + min(b)) / 2
            best = (area, ux, uy, ca * ux - cb * uy, ca * uy + cb * ux, (max(a) - min(a)) / 2, (max(b) - min(b)) / 2)
    if not best:
        return dict(cx=0, cy=0, ux=1, uy=0, ha=4, hb=4)
    _, ux, uy, cx, cy, ha, hb = best
    if hb > ha:   # u = côté le plus long
        ux, uy, ha, hb = -uy, ux, hb, ha
    return dict(cx=cx, cy=cy, ux=ux, uy=uy, ha=ha, hb=hb)


def make_frame(entry):
    """Repère du plan : origine = centre de l'emprise, x = long côté, façade (+z) tournée vers l'appareil photo
    (sinon vers le sud). cap = direction de la façade en degrés depuis le nord."""
    lat0, lon0 = entry['lat'], entry['lon']
    ring = entry.get('ring')
    if ring:
        B = obb(local_xy(ring, lat0, lon0))
    else:
        B = dict(cx=0, cy=0, ux=1, uy=0, ha=5, hb=4)
    lat = lat0 + B['cy'] / KZ; lon = lon0 + B['cx'] / KX(lat0)
    # 4 façades possibles (±normale au long côté, ±long côté) : on prend celle qui regarde l'appareil / la route
    ux, uy = B['ux'], B['uy']
    cands = [((uy, -ux), B['ha'], B['hb']), ((-uy, ux), B['ha'], B['hb']), ((ux, uy), B['hb'], B['ha']), ((-ux, -uy), B['hb'], B['ha'])]
    cam = entry.get('cam') or entry.get('road')   # vers l'appareil photo, sinon vers la route la plus proche
    if cam:
        vx, vy = (cam[1] - lon) * KX(lat), (cam[0] - lat) * KZ
    else:
        vx, vy = 0.0, -1.0                        # par défaut : façade au sud
    (nx, ny), B['ha'], B['hb'] = max(cands, key=lambda c: c[0][0] * vx + c[0][1] * vy)
    cap = (math.degrees(math.atan2(nx, ny)) + 360) % 360
    return dict(lat=lat, lon=lon, cap=round(cap, 2), w=2 * B['ha'], d=2 * B['hb'])


def to_local(lat, lon, fr):
    """(lat, lon) → coordonnées (x, z) du plan."""
    e, n = (lon - fr['lon']) * KX(fr['lat']), (lat - fr['lat']) * KZ
    b = math.radians(fr['cap'])
    fx, fy = math.sin(b), math.cos(b)      # avant (+z)
    rx, ry = -fy, fx                       # droite (+x) pour quelqu'un qui regarde la façade
    return e * rx + n * ry, e * fx + n * fy


def ground_profile(net, fr):
    """Hauteur du sol (m) autour du bâtiment, relative au centre : {'centre': 0, 'avant': …} (France seulement)."""
    b = math.radians(fr['cap']); fx, fy = math.sin(b), math.cos(b); rx, ry = -fy, fx
    kx = KX(fr['lat']); W, D = fr['w'] / 2 + 6, fr['d'] / 2 + 6
    pts = {'centre': (0, 0), 'avant (+z)': (0, D), 'arriere (-z)': (0, -D), 'droite (+x)': (W, 0), 'gauche (-x)': (-W, 0)}
    ll = {k: (fr['lat'] + (x * ry + z * fy) / KZ, fr['lon'] + (x * rx + z * fx) / kx) for k, (x, z) in pts.items()}
    if not intersects(FRANCE, (fr['lat'], fr['lon'], fr['lat'], fr['lon'])):
        return None
    try:
        d = json.loads(net.get(ALTI, dict(lon='|'.join(f'{v[1]:.7f}' for v in ll.values()), lat='|'.join(f'{v[0]:.7f}' for v in ll.values()),
                                          resource='ign_rge_alti_wld', zonly='true'), binary=False, tries=3))
        z = d['elevations']; z0 = z[0]
        return {k: round(v - z0, 1) for k, v in zip(ll, z)}
    except Exception:
        return None


def draw_aerial(img, fr, ring, foot_all, cam, half):
    """Vue aérienne annotée pour Claude : emprise en rouge, autres bâtiments en jaune, axes x/z, appareil photo."""
    im = img.convert('RGB').copy(); d = ImageDraw.Draw(im); W = im.width
    kx = KX(fr['lat'])
    P = lambda lon, lat: (W / 2 + (lon - fr['lon']) * kx / (2 * half) * W, W / 2 - (lat - fr['lat']) * KZ / (2 * half) * W)
    for f in foot_all:
        if f['ring'] is not ring:
            d.line([P(*p) for p in f['ring']], fill=(255, 220, 0), width=2)
    if ring:
        d.line([P(*p) for p in ring], fill=(255, 30, 30), width=4)
    b = math.radians(fr['cap']); fx, fy = math.sin(b), math.cos(b); rx, ry = -fy, fx
    c = (W / 2, W / 2); s = W / (2 * half)
    d.line([c, (c[0] + rx * 8 * s, c[1] - ry * 8 * s)], fill=(0, 160, 255), width=4)
    d.line([c, (c[0] + fx * 8 * s, c[1] - fy * 8 * s)], fill=(0, 255, 120), width=4)
    d.text((c[0] + rx * 8.6 * s, c[1] - ry * 8.6 * s), '+x', fill=(0, 160, 255))
    d.text((c[0] + fx * 8.6 * s, c[1] - fy * 8.6 * s), '+z (facade)', fill=(0, 255, 120))
    if cam:
        q = P(cam[1], cam[0]); d.ellipse([q[0] - 7, q[1] - 7, q[0] + 7, q[1] + 7], outline=(255, 0, 255), width=3)
        d.text((q[0] + 9, q[1] - 6), 'photo', fill=(255, 0, 255))
    d.text((6, 6), f'N en haut - {2 * half:.0f} m de cote', fill=(255, 255, 255))
    return im


# ------------------------------------------------------------------ nettoyage du plan (mêmes bornes que plans.js)
def _n(v, d=0.0, lo=-200.0, hi=200.0):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return d
    return d if not math.isfinite(v) else max(lo, min(hi, v))


def _c(v, d='#cccccc'):
    return v.lower() if isinstance(v, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', v) else d


def clean_parts(parts):
    out = []
    for q in (parts or [])[:1500]:
        if not isinstance(q, dict) or q.get('t') not in ('box', 'roof', 'cyl', 'win', 'rail', 'awning', 'sign'):
            continue
        r = {'t': q['t']}
        for k, v in q.items():
            if k in ('t',):
                continue
            if k in ('c', 'c2', 'bg', 'fg', 'wall'):
                r[k] = _c(v)
            elif k == 'm':
                if v in MATS: r[k] = v
            elif k == 'style':
                r[k] = v if v in STYLES else 'gable'
            elif k == 'text':
                r[k] = str(v)[:60]
            elif k in ('x', 'y', 'z', 'w', 'h', 'd', 'ry', 'r', 'n', 'gap', 'rise', 'ov', 'depth', 'drop', 'x1', 'z1', 'x2', 'z2'):
                r[k] = round(_n(v, 0, -720, 720), 3)
        out.append(r)
    return out


# ------------------------------------------------------------------ géométrie (miroir de plans.js) et rendu d'aperçu
def _rot(pts, ry_deg):
    t = math.radians(ry_deg); c, s = math.cos(t), math.sin(t)
    return [(x * c + z * s, y, -x * s + z * c) for x, y, z in pts]


def _box(w, h, d):
    x, z = w / 2, d / 2
    v = [(-x, 0, -z), (x, 0, -z), (x, h, -z), (-x, h, -z), (-x, 0, z), (x, 0, z), (x, h, z), (-x, h, z)]
    F = [(4, 5, 6, 7), (1, 0, 3, 2), (5, 1, 2, 6), (0, 4, 7, 3), (7, 6, 2, 3), (0, 1, 5, 4)]
    return [[v[i] for i in f] for f in F]


def triangles(plan):
    """Polygones (sommets locaux, couleur RGB, texte éventuel) d'un plan, comme le simulateur les dessine."""
    polys = []

    def put(faces, q, x, y, z, color, text=None):
        for f in faces:
            f = _rot(f, _n(q.get('ry'), 0, -720, 720))
            polys.append(([(a + x, b + y, c + z) for a, b, c in f], color, text))

    def rgb(c):
        c = _c(c); return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))

    for q in plan.get('parts', []):
        t = q.get('t'); x, y, z = _n(q.get('x')), _n(q.get('y'), 0, -30, 200), _n(q.get('z'))
        col = rgb(q.get('c'))
        if t == 'box':
            put(_box(_n(q.get('w'), 1, .02, 160), _n(q.get('h'), 1, .02, 200), _n(q.get('d'), 1, .02, 160)), q, x, y, z, col)
        elif t == 'cyl':
            r, h, n = _n(q.get('r'), .3, .02, 30), _n(q.get('h'), 1, .02, 200), 12
            ring = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
            faces = [[(a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], h, b[1]), (a[0], h, a[1])] for a, b in zip(ring, ring[1:] + ring[:1])]
            faces.append([(a[0], h, a[1]) for a in ring])
            put(faces, {}, x, y, z, col)
        elif t == 'roof':
            w, d = _n(q.get('w'), 4, .2, 160), _n(q.get('d'), 4, .2, 160)
            ov, rise = _n(q.get('ov'), .4, 0, 3), _n(q.get('rise'), 2, 0, 40)
            st = q.get('style') if q.get('style') in STYLES else 'gable'
            W, D, w2, d2 = w / 2 + ov, d / 2 + ov, w / 2, d / 2
            wall = rgb(q.get('wall') or '#e8e2d6')
            if st == 'flat':
                put(_box(w + 2 * ov, max(.15, rise or .3), d + 2 * ov), q, x, y, z, col); continue
            faces, walls = [], []
            if st in ('gable', 'gablez'):
                ax = st == 'gable'
                P = (lambda a, h, b: (a, h, b)) if ax else (lambda a, h, b: (b, h, a))
                A, B_, a2, b2 = (W, D, w2, d2) if ax else (D, W, d2, w2)
                r = rise * (B_ / b2)
                faces += [[P(-A, rise - r, B_), P(A, rise - r, B_), P(A, rise, 0), P(-A, rise, 0)],
                          [P(A, rise - r, -B_), P(-A, rise - r, -B_), P(-A, rise, 0), P(A, rise, 0)]]
                walls += [[P(a2, 0, b2), P(a2, 0, -b2), P(a2, rise, 0)], [P(-a2, 0, -b2), P(-a2, 0, b2), P(-a2, rise, 0)]]
            elif st == 'hip':
                L = max(0.0, W - D); rr = rise * (D / d2)
                faces += [[(-W, rise - rr, D), (W, rise - rr, D), (L, rise, 0), (-L, rise, 0)],
                          [(W, rise - rr, -D), (-W, rise - rr, -D), (-L, rise, 0), (L, rise, 0)],
                          [(W, rise - rr, D), (W, rise - rr, -D), (L, rise, 0)], [(-W, rise - rr, -D), (-W, rise - rr, D), (-L, rise, 0)]]
            else:   # shed : monte vers l'arrière (-z)
                s = rise / d; lo, hi = -ov * s, rise + ov * s
                faces += [[(-W, lo, D), (W, lo, D), (W, hi, -D), (-W, hi, -D)]]
                walls += [[(w2, 0, d2), (w2, 0, -d2), (w2, rise, -d2)], [(-w2, 0, -d2), (-w2, 0, d2), (-w2, rise, -d2)],
                          [(-w2, 0, -d2), (w2, 0, -d2), (w2, rise, -d2), (-w2, rise, -d2)]]
            put(faces, q, x, y, z, col); put(walls, q, x, y, z, wall)
        elif t == 'win':
            n, w, h = int(round(_n(q.get('n'), 1, 1, 60))), _n(q.get('w'), 1, .2, 20), _n(q.get('h'), 1.3, .2, 20)
            gap = _n(q.get('gap'), w, 0, 40); c = rgb(q.get('c') or '#2a3138')
            for k in range(n):
                ox = (k - (n - 1) / 2) * (w + gap)
                put([[(a + ox, b, cc) for a, b, cc in f] for f in _box(w, h, .12)], q, x, y, z, c)
        elif t == 'rail':
            x1, z1, x2, z2, h = _n(q.get('x1')), _n(q.get('z1')), _n(q.get('x2')), _n(q.get('z2')), _n(q.get('h'), 1, .3, 3)
            L = math.hypot(x2 - x1, z2 - z1)
            if L < .1: continue
            ry = math.degrees(math.atan2(-(z2 - z1), x2 - x1)); c = rgb(q.get('c') or '#1a1a1a')
            qq = {'ry': ry}; mx, mz = (x1 + x2) / 2, (z1 + z2) / 2
            put([[(a, b + h - .06, cc) for a, b, cc in f] for f in _box(L, .06, .05)], qq, mx, y, mz, c)
            nb = min(60, int(L / .3))
            for k in range(nb + 1):
                ox = -L / 2 + k * L / max(1, nb)
                put([[(a + ox, b, cc) for a, b, cc in f] for f in _box(.035, h, .05)], qq, mx, y, mz, c)
        elif t == 'awning':
            w, dep, drop = _n(q.get('w'), 4, .3, 80), _n(q.get('depth'), 1.5, .2, 8), _n(q.get('drop'), .6, 0, 4)
            c1, c2 = col, rgb(q.get('c2') or '#f4f1ea'); n = max(2, int(w / .5))
            for k in range(n):
                a0, a1 = -w / 2 + k * w / n, -w / 2 + (k + 1) * w / n
                put([[(a0, 0, 0), (a1, 0, 0), (a1, -drop, dep), (a0, -drop, dep)]], q, x, y, z, c1 if k % 2 == 0 else c2)
            put([[(-w / 2, -drop - .45, dep + .01), (w / 2, -drop - .45, dep + .01), (w / 2, -drop, dep + .01), (-w / 2, -drop, dep + .01)]],
                q, x, y, z, c2, q.get('text') or None)
        elif t == 'sign':
            w, h = _n(q.get('w'), 2, .2, 40), _n(q.get('h'), .6, .1, 10)
            put([[(-w / 2, 0, .06), (w / 2, 0, .06), (w / 2, h, .06), (-w / 2, h, .06)]], q, x, y, z, rgb(q.get('bg') or '#efe6d2'),
                (q.get('text') or '', rgb(q.get('fg') or '#2a2a2a')))
    return polys


def _font(size):
    for f in ('arialbd.ttf', 'DejaVuSans-Bold.ttf', 'arial.ttf'):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def render(plan, az, el=18, dist=None, size=(640, 480), fov=50, target=None, title=''):
    """Aperçu du plan vu depuis l'azimut az (0 = en face de la façade, 90 = côté droit), élévation el (degrés)."""
    polys = triangles(plan)
    pts = [p for f, _, _ in polys for p in f] or [(0, 0, 0)]
    xs, ys, zs = zip(*pts)
    R = max(4.0, max(math.hypot(a, c) for a, c in zip(xs, zs)), max(ys))
    tgt = target or (0.0, max(ys) * 0.4, 0.0)
    dist = dist or R * 2.6
    a, e = math.radians(az), math.radians(el)
    eye = (tgt[0] + dist * math.cos(e) * math.sin(a), tgt[1] + dist * math.sin(e), tgt[2] + dist * math.cos(e) * math.cos(a))
    f = np.subtract(tgt, eye); f /= np.linalg.norm(f)
    r = np.cross(f, (0, 1, 0)); r /= (np.linalg.norm(r) or 1); u = np.cross(r, f)
    SS = 2; W, H = size[0] * SS, size[1] * SS; foc = (H / 2) / math.tan(math.radians(fov) / 2)
    im = Image.new('RGB', (W, H), (190, 214, 235)); d = ImageDraw.Draw(im)
    def proj(p):
        v = np.subtract(p, eye); zc = float(v @ f)
        return (W / 2 + foc * float(v @ r) / max(zc, .05), H / 2 - foc * float(v @ u) / max(zc, .05)), zc
    # sol : damier de 2 m + emprise
    G = int(R * 1.8 / 2) * 2 + 2
    sky_h = proj((tgt[0] + f[0] * 1e4, 0, tgt[2] + f[2] * 1e4))[0][1]
    d.rectangle([0, max(0, min(H, sky_h)), W, H], fill=(136, 150, 112))
    ground = []
    for i in range(-G, G, 2):
        for j in range(-G, G, 2):
            q = [(i, 0, j), (i + 2, 0, j), (i + 2, 0, j + 2), (i, 0, j + 2)]
            ground.append((q, (128, 142, 105) if (i + j) // 2 % 2 else (140, 154, 116), None))
    L = np.array([0.45, 0.8, 0.4]); L /= np.linalg.norm(L)
    items = []
    for gi, (poly, color, text) in enumerate(ground + polys):
        P3 = np.array(poly, float)
        PR = [proj(p) for p in poly]
        if any(z < .1 for _, z in PR):
            continue
        n = np.cross(P3[1] - P3[0], P3[2] - P3[0]); nl = np.linalg.norm(n)
        if nl < 1e-9:
            continue
        n /= nl
        if n @ np.subtract(eye, P3[0]) < 0:
            n = -n   # double face : on éclaire la face vue
        k = 1.0 if gi < len(ground) else 0.45 + 0.55 * max(0.0, float(n @ L))
        layer = 0 if gi < len(ground) else 1          # le sol toujours dessous
        items.append((layer, -float(np.mean([z for _, z in PR])), [p for p, _ in PR], tuple(int(c * k) for c in color), text))
    items.sort(key=lambda t: (t[0], t[1]))
    for _, _, pp, c, text in items:
        d.polygon(pp, fill=c, outline=tuple(max(0, v - 25) for v in c))
        if text:
            if isinstance(text, tuple):
                txt, fg = text
            else:
                txt, fg = text, (30, 30, 30)
            if txt:
                xs_, ys_ = [p[0] for p in pp], [p[1] for p in pp]
                bw, bh = max(xs_) - min(xs_), max(ys_) - min(ys_)
                if bw > 30 and bh > 6:
                    fs = int(max(8, min(bh * .7, bw / max(1, len(txt)) * 1.7)))
                    d.text(((min(xs_) + max(xs_)) / 2, (min(ys_) + max(ys_)) / 2), txt, fill=fg, font=_font(fs), anchor='mm')
    im = im.resize(size, Image.LANCZOS)
    if title:
        ImageDraw.Draw(im).text((8, 6), title, fill=(20, 20, 20), font=_font(15))
    return im


def render_sheet(plan, cam_view=None):
    """Planche de 4 vues (+ vue depuis l'appareil photo si connue) pour que Claude compare avec les photos."""
    views = [(0, 12, 'Facade (+z), de face'), (35, 20, 'Trois-quarts avant droit'), (-40, 20, 'Trois-quarts avant gauche'),
             (180, 25, 'Arriere (-z)'), (0, 75, 'Dessus')]
    ims = [render(plan, az, el, title=t) for az, el, t in views]
    if cam_view:
        ims.insert(0, render(plan, cam_view[0], cam_view[1], dist=cam_view[2], title='Depuis l\'endroit de la photo'))
    cols = 2; rows = (len(ims) + 1) // 2
    sheet = Image.new('RGB', (640 * cols, 480 * rows), (255, 255, 255))
    for i, im in enumerate(ims):
        sheet.paste(im, ((i % cols) * 640, (i // cols) * 480))
    return sheet


# ------------------------------------------------------------------ Claude
SYSTEM = """Tu es l'outil de modélisation de BRIKO-RIDE ULTRA, un simulateur de vélo en 3D. Tu reconstruis UN bâtiment réel \
d'après des photos prises par l'utilisateur, la vue aérienne et l'emprise cadastrale, en écrivant un « plan » : une liste \
de pièces simples que le simulateur assemble. Tu travailles comme un modeleur 3D soigneux : proportions justes d'abord \
(emprise, hauteurs, pente et sens du toit), puis les éléments qui font reconnaître le lieu (couleurs des murs et du toit, \
vérandas, balcons, garde-corps, stores, enseignes lisibles, terrasses, annexes, cheminées), et seulement ensuite les détails.

REPÈRE (mètres) : origine = centre de l'emprise au niveau du sol ; x vers la droite quand on regarde la façade principale ; \
y vers le haut ; z vers l'avant (la façade principale est du côté +z). La vue aérienne montre l'emprise en rouge et les axes. \
Le sol peut être en pente : prévois un socle (box qui descend à y négatif, ex. y=-2) si le terrain descend.

PIÈCES (champ t ; c = couleur "#rrggbb" ; m = matière parmi plaster, stone, wood, tile, metal, glass, slate, concrete ; \
ry = rotation autour de la verticale en degrés, sens trigonométrique vu de dessus) :
- box : x y z w h d [ry] — pavé, centre (x,z), base à y, largeur w (x), hauteur h, profondeur d (z).
- roof : x y z w d rise style [ry] [ov] [wall] — toit posé à la hauteur d'égout y sur w × d. style : gable (2 pans, faîtage \
parallèle à x), gablez (faîtage parallèle à z), hip (4 pans), shed (1 pan, bas côté +z, haut côté -z ; tourne avec ry=180 pour \
l'inverse, ry=90/-90 pour un pan qui monte vers x), flat (dalle d'épaisseur rise). ov = débord (m). wall = couleur des pignons.
- cyl : x y z r h — cylindre (poteau rond, cheminée ronde, citerne).
- win : x y z w h [ry] [n] [gap] — n fenêtres w × h côte à côte (écart gap), posées sur le plan z de la façade (vitrage sombre \
par défaut ; c pour une autre couleur, ex. volets) ; pour une façade latérale, ry=90 (côté +x) ou -90 (côté -x).
- rail : x1 z1 x2 z2 y h — garde-corps à barreaux de (x1,z1) à (x2,z2), base à y.
- awning : x y z w depth drop [ry] c c2 [text] [fg] — store à rayures c/c2, accroché à la hauteur y sur le mur z, avance de depth, \
descend de drop, lambrequin avec text.
- sign : x y z w h text [ry] [bg] [fg] — panneau ou enseigne (bas à y), face vers +z (après ry). Recopie le texte exact des photos.

RÈGLES : 40 à 400 pièces. Pas de pièces invisibles, pas de mobilier minuscule (< 0,3 m). Les fenêtres et enseignes affleurent \
la façade (z = d/2 + 0,05 pour la façade avant d'un box de profondeur d centré en 0). Respecte l'emprise rouge (le bâtiment \
générique est retiré à cet endroit) ; terrasses et annexes peuvent dépasser, et si une emprise jaune collée fait partie du même \
ensemble sur les photos (véranda, annexe), inclus-la dans le plan. Hauteur cadastrale indiquée = repère, les photos \
priment.

RÉPONSE : uniquement un bloc ```json { "name": "...", "notes": "ce que tu as vu, en une phrase", "fini": false, "parts": [ ... ] } ```. \
Quand on te montre le rendu de ton plan, compare-le aux photos point par point (silhouette, proportions, toit, couleurs, \
éléments marquants), puis renvoie le plan COMPLET corrigé ; mets "fini": true seulement si le rendu ressemble déjà bien aux photos."""


class Designer:
    def __init__(self, key, net, log=print, model=MODEL, effort='high', passes=2):
        self.key, self.net, self.log, self.model, self.effort, self.passes = key, net, log, model, effort, passes
        self.cost = 0.0

    def client(self):
        import anthropic   # importé seulement quand l'utilisateur lance Claude
        return anthropic.Anthropic(api_key=self.key, max_retries=3, timeout=600)

    def ask(self, cli, messages):
        with cli.beta.messages.stream(
            model=self.model, max_tokens=64000, system=SYSTEM, messages=messages,
            thinking={'type': 'adaptive'}, output_config={'effort': self.effort},
            betas=['server-side-fallback-2026-07-01'], fallbacks='default',
        ) as st:
            msg = st.get_final_message()
        u = msg.usage
        tin = (u.input_tokens or 0) + (getattr(u, 'cache_creation_input_tokens', 0) or 0) * 1.25 + (getattr(u, 'cache_read_input_tokens', 0) or 0) * 0.1
        c = tin * PRICE_IN / 1e6 + (u.output_tokens or 0) * PRICE_OUT / 1e6
        self.cost += c
        self.log(f'  Claude : {u.output_tokens} jetons écrits, ≈ {c:.2f} $ (total {self.cost:.2f} $)')
        if msg.stop_reason == 'refusal':
            raise RuntimeError('Claude a refusé cette demande (photo jugée non conforme).')
        text = ''.join(b.text for b in msg.content if getattr(b, 'type', '') == 'text')
        return msg, text

    @staticmethod
    def parse(text):
        m = re.search(r'```(?:json)?\s*(\{.*\})\s*```', text, re.S) or re.search(r'(\{.*\})', text, re.S)
        if not m:
            raise ValueError('pas de plan JSON dans la réponse')
        d = json.loads(m.group(1))
        if not isinstance(d.get('parts'), list):
            raise ValueError('plan sans pièces')
        return d

    def prepare(self, e):
        """Position de l'appareil (GPS des photos), emprise du bâtiment, repère."""
        if e.get('cam') is None:
            for p in e['photos']:
                g = exif_info(p)
                if g:
                    e['cam'] = [g['lat'], g['lon'], g.get('dir')]; break
        if e.get('lat') is None:
            if not e.get('cam'):
                raise RuntimeError('position inconnue : place le bâtiment sur la carte ou indique ses coordonnées')
            e['lat'], e['lon'] = e['cam'][0], e['cam'][1]
        feet = footprints_near(self.net, e['lat'], e['lon'])
        if not e.get('ring') and feet:
            kx = KX(e['lat'])
            def score(f):
                pts = local_xy(f['ring'], e['lat'], e['lon'])
                if point_in(pts, 0, 0):
                    return -1
                return min(math.hypot(x, y) for x, y in pts)
            best = min(feet, key=score)
            if score(best) < 40:
                e['ring'] = best['ring']; e['h_cad'] = best['h']; e['usage'] = best['usage']
        if not e.get('cam') and not e.get('road'):
            e['road'] = road_near(self.net, e['lat'], e['lon'])
        return feet

    def run(self, e, progress=lambda s: None):
        feet = self.prepare(e)
        fr = make_frame(e)
        ring = e.get('ring')
        half = max(30.0, (max(fr['w'], fr['d']) / 2 + 18))
        progress('vue aérienne')
        img, credit = ortho(self.net, fr['lat'], fr['lon'], half=half, log=self.log)
        cam = e.get('cam')
        aerial = draw_aerial(img, fr, ring, feet, cam, half)
        out = os.path.join(export_dir(), (re.sub(r'[^\w\- ]', '_', e.get('name') or '') or e['id'])[:60])
        os.makedirs(out, exist_ok=True)
        aerial.save(os.path.join(out, 'vue-aerienne.png'))
        foot_local = [[round(a, 2) for a in to_local(p[1], p[0], fr)] for p in (ring or [])][:60]
        cam_view = None
        info = [f'Emprise : {fr["w"]:.1f} m (x) × {fr["d"]:.1f} m (z).',
                f'Hauteur cadastrale : {e.get("h_cad", "inconnue")} m ; usage : {e.get("usage") or "inconnu"}.',
                f'Contour de l\'emprise dans le repère du plan (x, z) : {json.dumps(foot_local)}' if foot_local else 'Pas d\'emprise cadastrale trouvée : déduis-la de la vue aérienne.']
        if cam:
            cx, cz = to_local(cam[0], cam[1], fr)
            info.append(f'Position de la première photo dans le repère : x={cx:.1f}, z={cz:.1f} (GPS, précision ±5 m).')
            az = math.degrees(math.atan2(cx, cz)); dist = max(6.0, math.hypot(cx, cz))
            cam_view = (az, 6, dist)
        gp = ground_profile(self.net, fr)
        if gp:
            info.append('Sol autour du bâtiment, relatif au centre (6 m au-delà de l\'emprise) : ' + ', '.join(f'{k} {v:+.1f} m' for k, v in gp.items() if k != 'centre')
                        + '. Le simulateur pose l\'origine du plan sur le sol au centre : terrasses et socles doivent suivre ces hauteurs.')
        if e.get('name'):
            info.append(f'Nom donné par l\'utilisateur : {e["name"]}.')
        cli = self.client()
        content = [{'type': 'text', 'text': 'Vue aérienne annotée (' + credit + ') :'},
                   {'type': 'image', 'source': {'type': 'base64', 'media_type': 'image/png', 'data': img_b64(aerial)}}]
        for i, p in enumerate(e['photos'][:MAX_PHOTOS]):
            content += [{'type': 'text', 'text': f'Photo {i + 1} :'},
                        {'type': 'image', 'source': {'type': 'base64', 'media_type': 'image/jpeg', 'data': photo_b64(p)}}]
        content.append({'type': 'text', 'text': '\n'.join(info) + '\n\nÉcris le plan de ce bâtiment.', 'cache_control': {'type': 'ephemeral'}})
        messages = [{'role': 'user', 'content': content}]
        progress('Claude dessine le plan')
        msg, text = self.ask(cli, messages)
        plan = self.parse(text)
        for k in range(self.passes):
            plan['parts'] = clean_parts(plan['parts'])
            sheet = render_sheet(plan, cam_view)
            sheet.save(os.path.join(out, f'rendu-{k + 1}.png'))
            if plan.get('fini'):
                break
            progress(f'Claude vérifie son rendu ({k + 1}/{self.passes})')
            messages.append({'role': 'assistant', 'content': msg.content})
            messages.append({'role': 'user', 'content': [
                {'type': 'text', 'text': 'Voici le rendu de ton plan (aperçu simplifié : pas d\'ombres ni de textures, le texte des enseignes est approximatif). Compare avec les photos et renvoie le plan complet corrigé.'},
                {'type': 'image', 'source': {'type': 'base64', 'media_type': 'image/png', 'data': img_b64(sheet)}}]})
            msg, text = self.ask(cli, messages)
            try:
                plan = self.parse(text)
            except ValueError as ex:
                self.log(f'  réponse illisible ({ex}), on garde le plan précédent'); break
        plan['parts'] = clean_parts(plan['parts'])
        render_sheet(plan, cam_view).save(os.path.join(out, 'rendu-final.png'))
        final = dict(name=(e.get('name') or plan.get('name') or 'Bâtiment')[:60], lat=round(fr['lat'], 7), lon=round(fr['lon'], 7),
                     cap=fr['cap'], parts=plan['parts'])
        if ring:
            final['ring'] = ring
        with open(os.path.join(out, 'plan.json'), 'w', encoding='utf-8') as f:
            json.dump(final, f, ensure_ascii=False, indent=1)
        e['plan'] = final; e['cost'] = round((e.get('cost') or 0) + self.cost, 3); e['notes'] = plan.get('notes', '')
        e['dossier'] = out
        return final
