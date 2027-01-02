# Fabrication d'un pack de parcours .simvelo à partir d'un tracé (voir FORMAT-PACK.md du simulateur).
# France : IGN Géoplateforme (RGE ALTI, BD ORTHO, BD TOPO). Ailleurs : relief Copernicus DEM 30 m,
# photo satellite basse résolution de la Géoplateforme, bâtiments et forêts OpenStreetMap si joignable.
import collections, datetime, gzip, io, json, math, struct, threading
from concurrent.futures import ThreadPoolExecutor, wait
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from .net import Net, ALTI, Cancelled
from .copdem import CopDEM
from .sources import (photo_sources, ign_relief, SwissAlti, UsgsDEM, usgs_dem, intersects, pixel_grid, FRANCE, SWITZERLAND, USA)
from . import VERSION, altiroute, frontiere
from .lakes import simplify, area as poly_area, stitch
from .surface import ROAD_TYPE_IGN, osm_road_type, IGN_NATURE, osm_class, osm_width, assign as assign_surface

FT = 1000      # taille tuile fine (m)
FS = 20        # pas grille fine (m)
FN = FT // FS + 1
CS = 100       # pas grille grossière (m)
CORRIDOR = 1600
CMARGIN = 14000   # paysage lointain : vue jusqu'à 14 km en qualité Cinéma
OT = 480       # tuile photo fine (m)

VEG = {'Forêt fermée de feuillus': 1, 'Forêt fermée de conifères': 2, 'Forêt fermée mixte': 3,
       'Forêt ouverte': 4, 'Bois': 1, 'Zone arborée': 4, 'Peupleraie': 1, 'Haie': 4,
       'Lande ligneuse': 5, 'Lande': 5, 'Verger': 6, 'Vigne': 6}
USE = {'Résidentiel': 1, 'Agricole': 2, 'Religieux': 3, 'Industriel': 4, 'Commercial et services': 5, 'Annexe': 6}
OSM_USE = {'house': 1, 'residential': 1, 'apartments': 1, 'detached': 1, 'semidetached_house': 1, 'terrace': 1,
           'farm': 2, 'barn': 2, 'farm_auxiliary': 2, 'stable': 2, 'cowshed': 2, 'greenhouse': 2,
           'church': 3, 'chapel': 3, 'cathedral': 3, 'mosque': 3, 'temple': 3, 'synagogue': 3,
           'industrial': 4, 'warehouse': 4, 'factory': 4, 'commercial': 5, 'retail': 5, 'office': 5,
           'supermarket': 5, 'hotel': 5, 'school': 5, 'garage': 6, 'garages': 6, 'shed': 6, 'roof': 6, 'hut': 6}
OSM_VEG = {('landuse', 'forest'): 3, ('natural', 'wood'): 1, ('natural', 'scrub'): 5, ('natural', 'heath'): 5,
           ('landuse', 'orchard'): 6, ('landuse', 'vineyard'): 6}
BDTOPO = dict(zone_de_vegetation='nature,geometrie',
              troncon_de_route='cleabs,nature,largeur_de_chaussee,position_par_rapport_au_sol,geometrie',
              troncon_de_voie_ferree='cleabs,nature,etat_de_l_objet,position_par_rapport_au_sol,geometrie',
              construction_ponctuelle='nature,hauteur,geometrie', plan_d_eau='cleabs,nature,geometrie',
              zone_d_habitation='nature,toponyme,importance,geometrie', detail_orographique='nature,toponyme,importance,geometrie',
              batiment='hauteur,nombre_d_etages,usage_1,construction_legere,nature,geometrie')
OVERPASS = 'https://overpass-api.de/api/interpreter'


class Frame:
    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        self.kx = math.cos(lat0 * math.pi / 180) * 111320
        self.kz = 110540

    def xz(self, lat, lon):
        return (lon - self.lon0) * self.kx, -(lat - self.lat0) * self.kz

    def ll(self, x, z):
        return self.lat0 - z / self.kz, self.lon0 + x / self.kx


def bilinear(img, u, v):
    h, w = img.shape[:2]
    u = np.clip(u - 0.5, 0, w - 1.001); v = np.clip(v - 0.5, 0, h - 1.001)
    i0 = np.floor(u).astype(int); j0 = np.floor(v).astype(int)
    fu = u - i0; fv = v - j0
    if img.ndim == 3: fu = fu[..., None]; fv = fv[..., None]
    a = img[j0, i0]; b = img[j0, i0 + 1]; c = img[j0 + 1, i0]; d = img[j0 + 1, i0 + 1]
    return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv


def poly_rings(geom):
    t = geom['type']; c = geom['coordinates']
    if t == 'Polygon': return [c]
    if t == 'MultiPolygon': return c
    return []


def _num(s):
    try:
        return float(str(s).split()[0].replace(',', '.'))
    except (ValueError, IndexError):
        return None


class Builder:
    def __init__(self, name, pts, net=None, progress=None, log=print, ortho=True, workers=6, photo_key=None):
        self.name, self.pts = name, pts
        self.net = Net(log=log) if net is None else net
        self.progress = progress or (lambda f, t='': None)
        self.log = log
        self.want_ortho = ortho
        self.workers = workers
        self.cop = CopDEM(self.net)
        self.swiss = SwissAlti(self.net)
        self.usgs = UsgsDEM(self.net)
        self.manque = set()         # ce qui manque faute de serveur (photo, relief, osm) : le tronçon sera refait
        self.photos = photo_sources(photo_key)
        self.fail_lock = threading.Lock()
        self.osm_ok = None          # None : pas encore essayé
        self.osm_lock = threading.Lock()
        self.sources = set()
        self.failures = {}
        self.skips = {}
        self.errors = 0
        self.ortho_warn = False
        self.files, self.futs = [], []     # fils de travail, travaux lancés
        self.prevu = self.fait = self.vu = 0.0
        self.F = Frame(pts[0][0], pts[0][1])
        P = np.array([self.F.xz(a, b) for a, b, _ in pts])
        dens = [P[0]]
        for k in range(1, len(P)):
            a, b = P[k - 1], P[k]
            n = max(1, int(np.hypot(*(b - a)) / 25))
            for t in range(1, n + 1):
                dens.append(a + (b - a) * t / n)
        self.dens = np.array(dens)
        self.km = float(np.hypot(*np.diff(P, axis=0).T).sum() / 1000)
        HC = self.HC = 250
        self.hmap = collections.defaultdict(list)
        for k, (x, z) in enumerate(self.dens):
            self.hmap[(int(x // HC), int(z // HC))].append(k)

    # ------------------------------------------------------------------ utilitaires
    def dist_route(self, x, z, maxd):
        HC = self.HC
        r = int(maxd // HC) + 1
        ci, cj = int(x // HC), int(z // HC)
        best = 1e18
        for i in range(ci - r, ci + r + 1):
            for j in range(cj - r, cj + r + 1):
                for k in self.hmap.get((i, j), ()):
                    d = (self.dens[k, 0] - x) ** 2 + (self.dens[k, 1] - z) ** 2
                    if d < best: best = d
        return math.sqrt(best)

    def block_bounds(self, bi, bj, size, margin):
        x0, z0 = bi * size - margin, bj * size - margin
        x1, z1 = (bi + 1) * size + margin, (bj + 1) * size + margin
        lat_max, lon_min = self.F.ll(x0, z0)
        lat_min, lon_max = self.F.ll(x1, z1)
        return (x0, z0, x1, z1), (lat_min, lon_min, lat_max, lon_max)

    def try_source(self, key, label, fn):
        """Appelle une source facultative. Après 3 échecs de suite elle est mise de côté,
        mais on la réessaie de temps en temps (un serveur lent ou saturé revient souvent)."""
        with self.fail_lock:
            n = self.failures.get(key, 0)
            if n >= 3:
                self.skips[key] = self.skips.get(key, 0) + 1
                if self.skips[key] % 12:
                    return None
        try:
            r = fn()
        except Cancelled:
            raise
        except Exception as e:
            with self.fail_lock:
                n = self.failures[key] = self.failures.get(key, 0) + 1
                self.errors += 1
            if n == 3:
                self.log(f'Source « {label} » ne répond pas bien, on prend la suivante en attendant ({str(e)[:100]})')
            return None
        with self.fail_lock:
            if self.failures.get(key, 0) >= 3:
                self.log(f'Source « {label} » de nouveau disponible')
            self.failures[key] = 0
        return r

    def photo(self, bll, w, h, px, min_res=None):
        """Mosaïque photo : chaque pixel vient de la meilleure source qui le couvre."""
        col = np.zeros((h, w, 3), np.float32); filled = np.zeros((h, w), bool); ign = np.zeros((h, w), bool)
        for p in self.photos:
            if not p.covers(bll) or (min_res and p.res > min_res):
                continue
            r = self.try_source(p.key, p.credit, lambda: p.fetch(self.net, bll, w, h, px))
            if r is None:
                continue
            a, ok = r
            if p.key == 'ign':
                ign = ok
            take = ok & ~filled
            if take.any():
                col[take] = a[take]; filled |= take
                self.sources.add('photo:' + p.key)
            if filled.all():
                break
        return col, filled, ign

    def elevation(self, bll, w, h, cop_level):
        dem = np.full((h, w), np.nan, np.float32)
        ign = None; fr = frontiere.poids_grille(bll, w, h) if intersects(FRANCE, bll) else np.zeros((h, w))
        if fr.any():
            try:
                d = ign_relief(self.net, bll, w, h)
            except Cancelled:
                raise
            except Exception:                  # carreaux indisponibles : relief calculé à la demande, comme avant la 1.20
                d = np.frombuffer(self.net.wms('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', 'image/x-bil;bits=32',
                                               *bll, w, h), '<f4').reshape(h, w).copy()
            ok = d > -1000
            ign = ok & (fr > 0); d_ign = d
            dem[ok & (fr == 1)] = d[ok & (fr == 1)]
            if ign.any(): self.sources.add('alti:ign')
        LAT = LON = None
        if np.isnan(dem).any() and cop_level == 0 and intersects(SWITZERLAND, bll):  # 4 m : seulement près du tracé
            LAT, LON = pixel_grid(bll, w, h)

            def ch():
                self.swiss.index(bll)
                m = np.isnan(dem)
                v = self.swiss.sample(LAT[m], LON[m])
                return m, v
            r = self.try_source('alti:ch', 'swissALTI3D', ch)
            if r is not None:
                m, v = r
                dem[m] = v
                if np.isfinite(v).any(): self.sources.add('alti:ch')
        if np.isnan(dem).any() and intersects(USA, bll):
            LAT, LON = pixel_grid(bll, w, h)
            d = self.try_source('alti:us', 'USGS 3DEP', lambda: self.usgs.sample(LAT, LON, 2 * cop_level))
            if d is None or (bll[2] > 50 and np.isnan(d).any()):      # service calculé à la demande, lent : secours et Alaska
                e = self.try_source('alti:us2', 'USGS 3DEP (service)', lambda: usgs_dem(self.net, bll, w, h))
                if e is None:
                    self.manque.add('relief')
                elif e.shape == dem.shape:
                    d = e if d is None else np.where(np.isnan(d), e, d)
            if d is not None and d.shape == dem.shape:
                m = np.isnan(dem) & np.isfinite(d)
                dem[m] = d[m]
                if m.any(): self.sources.add('alti:us')
        nod = np.isnan(dem)
        if nod.any():  # reste du monde (et mer) : Copernicus, 0 = mer
            if LAT is None:
                LAT, LON = pixel_grid(bll, w, h)
            c = self.cop.sample(LAT[nod], LON[nod], cop_level)
            dem[nod] = np.where(c <= 0.0, -12.0, c)
            if (c > 0).any(): self.sources.add('alti:cop')
        if ign is not None:                      # 300 derniers mètres avant la frontière : passage en douceur au relief du voisin
            ign &= fr < 1
            dem[ign] = np.where(dem[ign] > 0, fr[ign] * d_ign[ign] + (1 - fr[ign]) * dem[ign], d_ign[ign])
        dem[dem < -50] = -12  # mer
        return dem

    def fetch_raster(self, bxz, bll, px, cop_level):
        """Relief + photo d'une emprise. Renvoie dem, photo (float), masque « hors IGN » (pas de BD TOPO)."""
        (x0, z0, x1, z1) = bxz
        w = int(round((x1 - x0) / px)); h = int(round((z1 - z0) / px))
        dem = self.elevation(bll, w, h, cop_level)
        col, filled, ign = self.photo(bll, w, h, px)
        return dem, col, ~ign

    # ------------------------------------------------------------------ OpenStreetMap (hors France)
    def overpass(self, bll):
        with self.osm_lock:
            if self.osm_ok is False:
                return None
            la0, lo0, la1, lo1 = bll
            b = f'{la0:.5f},{lo0:.5f},{la1:.5f},{lo1:.5f}'
            q = (f'[out:json][timeout:90];(way["building"]({b});way["landuse"~"^(forest|orchard|vineyard)$"]({b});'
                 f'way["natural"~"^(wood|scrub|heath)$"]({b});way["highway"]({b});way["railway"~"^(rail|light_rail|narrow_gauge)$"]({b});nwr["historic"="tower"]({b});'
                 f'nwr["man_made"="lighthouse"]({b});nwr["man_made"="tower"]["tower:type"="defensive"]({b});'
                 f'nwr["man_made"~"^(mast|tower)$"]["tower:type"="communication"]({b});'
                 f'way["natural"="water"]({b});relation["natural"="water"]({b});node["place"~"^(city|town|village|hamlet)$"]({b});node["mountain_pass"="yes"]({b});node["natural"="cape"]({b}););out geom;')
            try:
                raw = self.net.get(OVERPASS, method='POST', data={'data': q}, binary=False, tries=4 if self.osm_ok else 2, timeout=90)
                self.osm_ok = True
                self.sources.add('osm')
                return json.loads(raw).get('elements', [])
            except Cancelled:
                raise
            except Exception as e:
                if self.osm_ok is None:
                    self.log('OpenStreetMap injoignable, bâtiments hors de France ignorés (%s)' % str(e)[:120])
                else:
                    self.log('ATTENTION : OpenStreetMap ne répond plus, bâtiments et routes voisines incomplets sur cette partie (%s)' % str(e)[:120])
                self.osm_ok = False
                self.manque.add('osm')
                return None

    # ------------------------------------------------------------------ tuiles fines
    def do_block(self, key, blocks, BT):
        bi, bj = key
        F = self.F
        bxz, bll = self.block_bounds(bi, bj, BT * FT, 60)
        dem, col, outside = self.fetch_raster(bxz, bll, 10, 0)
        col = np.asarray(Image.fromarray(col.astype(np.uint8)).filter(ImageFilter.BoxBlur(1))).astype(np.float32)
        x0, z0, x1, z1 = bxz
        W, H = dem.shape[1], dem.shape[0]
        toxy = lambda ring: [((F.xz(p[1], p[0])[0] - x0) / 10, (F.xz(p[1], p[0])[1] - z0) / 10) for p in ring]
        vimg = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(vimg)
        blds = []
        lines = []
        marks = []
        places = []
        lakes = []   # (clé, anneau lat/lon, liste d'altitudes de l'eau)
        zroads = []  # [(x, z, altitude relevée)…], position : pour l'altitude du tracé (altiroute.py)
        roads = []   # (clé, type, largeur, [(lat, lon)…]) : routes voisines (croisements, ronds-points)
        if not outside.all():
            wfs = dict(zip(BDTOPO, self.net.plusieurs(lambda c: self.net.wfs_all('BDTOPO_V3:' + c, bll[1], bll[0], bll[3], bll[2], BDTOPO[c]), BDTOPO)))
            feats = wfs['zone_de_vegetation']
            for f in feats:
                cls = VEG.get(f['properties'].get('nature'), 0)
                if not cls or not f.get('geometry'): continue
                for poly in poly_rings(f['geometry']):
                    dr.polygon(toxy(poly[0]), fill=cls)
                    for hole in poly[1:]: dr.polygon(toxy(hole), fill=0)
            for f in wfs['troncon_de_route']:
                g = f.get('geometry')
                if not g: continue
                parts = [g['coordinates']] if g['type'] == 'LineString' else (g['coordinates'] if g['type'] == 'MultiLineString' else [])
                pr = f['properties']
                w = pr.get('largeur_de_chaussee') or None
                rt = ROAD_TYPE_IGN.get(pr.get('nature'))
                try: posi = int(pr.get('position_par_rapport_au_sol') or 0)
                except ValueError: posi = 0
                for k, part in enumerate(parts):
                    zroads.append(((pr.get('cleabs'), k), [(*F.xz(p[1], p[0]), *p[2:3]) for p in part], posi))
                    lines.append(([F.xz(p[1], p[0]) for p in part], IGN_NATURE.get(pr.get('nature'), 0), w))
                    if rt is not None and str(pr.get('position_par_rapport_au_sol') or '0') == '0':
                        roads.append(((pr.get('cleabs'), k), rt, w or 0, [(p[1], p[0]) for p in part]))
            for f in wfs['troncon_de_voie_ferree']:
                pr = f['properties']; g = f.get('geometry')
                sv = RAIL_IGN.get(pr.get('nature'))
                if g is None or sv is None or (pr.get('etat_de_l_objet') or 'En service') != 'En service':
                    continue
                try: pos = max(-1, min(1, int(pr.get('position_par_rapport_au_sol') or 0)))
                except ValueError: pos = 0
                parts = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
                for k, part in enumerate(parts):
                    roads.append((('rail', pr.get('cleabs'), k), 'R', (pos, sv), [(p[1], p[0]) for p in part]))
            for f in wfs['construction_ponctuelle']:
                g = f.get('geometry')
                nat = f['properties'].get('nature')
                if nat in ('Phare', 'Antenne') and g:
                    c = g['coordinates']
                    while isinstance(c[0], list): c = c[0]
                    h = float(f['properties'].get('hauteur') or (20 if nat == 'Phare' else 0))
                    if nat == 'Phare':
                        marks.append([round(c[1], 6), round(c[0], 6), 2, round(h, 1), 3.0])
                    elif h >= 25:   # grands pylônes et émetteurs (mont Ventoux, Pic du Midi…), pas les petites antennes
                        marks.append([round(c[1], 6), round(c[0], 6), 5, round(min(h, 250.0), 1), 1.5])
            for f in wfs['plan_d_eau']:
                g = f.get('geometry')
                if not g or f['properties'].get('nature') in ('Marais', 'Lagune'): continue
                for k, poly in enumerate(poly_rings(g)):
                    lakes.append(((f['properties'].get('cleabs'), k), [(p[1], p[0]) for p in poly[0]]))
            for f in wfs['zone_d_habitation']:
                pr = f['properties']; g = f.get('geometry')
                try: imp = int(pr.get('importance') or 9)
                except ValueError: imp = 9
                if pr.get('nature') in ('Lieu-dit habité', 'Quartier') and imp <= 4 and pr.get('toponyme') and g:
                    rings = poly_rings(g)
                    if rings:
                        r0 = rings[0][0]
                        places.append([round(sum(p[1] for p in r0) / len(r0), 6), round(sum(p[0] for p in r0) / len(r0), 6), pr['toponyme'], imp, 0])
            for f in wfs['detail_orographique']:
                pr = f['properties']; g = f.get('geometry')
                typ = {'Col': 1, 'Cap': 2, 'Pointe': 2}.get(pr.get('nature'))
                if typ and pr.get('toponyme') and g:
                    c = g['coordinates']
                    while isinstance(c[0], list): c = c[0]
                    try: imp = int(pr.get('importance') or 4)
                    except ValueError: imp = 4
                    places.append([round(c[1], 6), round(c[0], 6), pr['toponyme'], min(6, imp), typ])
            for f in wfs['batiment']:
                if not f.get('geometry'): continue
                pr = f['properties']
                if pr.get('nature') == 'Tour, donjon':
                    rings = poly_rings(f['geometry'])
                    if rings:
                        ll = rings[0][0]
                        lo = sum(p[0] for p in ll) / len(ll); la = sum(p[1] for p in ll) / len(ll)
                        xy = [F.xz(p[1], p[0]) for p in ll]
                        area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(xy, xy[1:] + xy[:1]))) / 2
                        tt = tower_type(la, lo)
                        hgt = min(20.0 if tt == 1 else 60.0, max(7.0, float(pr.get('hauteur') or 12)))
                        marks.append([round(la, 6), round(lo, 6), tt, round(hgt, 1), round(min(12.0, max(2.5, math.sqrt(area / math.pi))), 1)])
                for poly in poly_rings(f['geometry'])[:1]:
                    ring = [F.xz(p[1], p[0]) for p in poly[0]]
                    hgt = pr.get('hauteur') or ((pr.get('nombre_d_etages') or 0) * 3) or 6
                    blds.append((ring, float(hgt), USE.get(pr.get('usage_1') or '', 0)))
        veg = np.asarray(vimg).copy()
        if outside.any():
            els = self.overpass(bll)
            if els is None:
                # végétation devinée sur la photo : vert sombre = bois
                r, g, b = col[..., 0], col[..., 1], col[..., 2]
                woods = (g > r + 4) & (g >= b) & ((r + g + b) / 3 < 85)
                veg[outside & woods] = 3
            else:
                oimg = Image.new('L', (W, H), 0); od = ImageDraw.Draw(oimg)
                for e in els:
                    tg = e.get('tags', {}); geo = e.get('geometry')
                    if e.get('type') == 'node' and tg.get('name') and (tg.get('place') or tg.get('mountain_pass') == 'yes' or tg.get('natural') == 'cape'):
                        x, z = F.xz(e['lat'], e['lon']); u, v = int((x - x0) / 10), int((z - z0) / 10)
                        if 0 <= u < W and 0 <= v < H and outside[v, u]:
                            if tg.get('place') in ('city', 'town', 'village', 'hamlet'):
                                places.append([round(e['lat'], 6), round(e['lon'], 6), tg['name'], {'city': 1, 'town': 2, 'village': 3, 'hamlet': 4}[tg['place']], 0])
                            elif tg.get('mountain_pass') == 'yes':
                                places.append([round(e['lat'], 6), round(e['lon'], 6), tg['name'], 3, 1])
                            elif tg.get('natural') == 'cape':
                                places.append([round(e['lat'], 6), round(e['lon'], 6), tg['name'], 4, 2])
                        continue
                    if tg.get('natural') == 'water' and tg.get('water', 'lake') in ('lake', 'reservoir', 'pond', 'basin', 'lagoon', 'oxbow'):
                        if e.get('type') == 'relation':
                            parts = [[(g['lat'], g['lon']) for g in m.get('geometry', [])] for m in e.get('members', []) if m.get('role') == 'outer']
                            rings = stitch(parts)
                        else:
                            rings = [[(g['lat'], g['lon']) for g in geo]] if geo else []
                        for k, r in enumerate(rings):
                            x, z = F.xz(*r[0]); u, v = int((x - x0) / 10), int((z - z0) / 10)
                            if not (0 <= u < W and 0 <= v < H) or outside[v, u]:
                                lakes.append((('osm', e.get('id'), k), r))
                        continue
                    lm = 2 if tg.get('man_made') == 'lighthouse' else (1 if tg.get('historic') == 'tower' or (tg.get('man_made') == 'tower' and tg.get('tower:type') == 'defensive') else 0)
                    if tg.get('tower:type') == 'communication' and tg.get('man_made') in ('mast', 'tower'):
                        lm = 5 if (_num(tg.get('height')) or 0) >= 25 else 0
                    if lm:
                        if e.get('type') == 'node':
                            la, lo = e.get('lat'), e.get('lon')
                        elif geo:
                            la = sum(g['lat'] for g in geo) / len(geo); lo = sum(g['lon'] for g in geo) / len(geo)
                        else:
                            la = None
                        if la is not None:
                            x, z = F.xz(la, lo); u, v = int((x - x0) / 10), int((z - z0) / 10)
                            if 0 <= u < W and 0 <= v < H and outside[v, u]:
                                h = _num(tg.get('height'))
                                if lm == 1: lm = tower_type(la, lo)
                                if lm == 5:
                                    marks.append([round(la, 6), round(lo, 6), 5, round(min(250.0, h), 1), 1.5])
                                else:
                                    marks.append([round(la, 6), round(lo, 6), lm, round(min(40.0, h), 1) if h else (20.0 if lm == 2 else 12.0), 3.0 if lm == 2 else 4.0])
                        if e.get('type') == 'node' or 'building' not in tg:
                            continue
                    if not geo or len(geo) < 2: continue
                    ring = [(g['lat'], g['lon']) for g in geo]
                    if tg.get('railway') in ('rail', 'light_rail', 'narrow_gauge'):
                        xy = F.xz(geo[len(geo) // 2]['lat'], geo[len(geo) // 2]['lon'])
                        u, v = int((xy[0] - x0) / 10), int((xy[1] - z0) / 10)
                        if 0 <= u < W and 0 <= v < H and outside[v, u] and not any(tg.get(k) for k in ('abandoned', 'disused')):
                            pos = -1 if tg.get('tunnel') in ('yes', 'building_passage') else 1 if tg.get('bridge') else 0
                            roads.append((('rail', 'osm', e.get('id')), 'R', (pos, 1 if tg.get('service') else 0), ring))
                        continue
                    if 'highway' in tg:
                        xy = [F.xz(g['lat'], g['lon']) for g in geo]
                        u, v = int((xy[len(xy) // 2][0] - x0) / 10), int((xy[len(xy) // 2][1] - z0) / 10)
                        if 0 <= u < W and 0 <= v < H and outside[v, u]:  # en France : BD TOPO
                            lines.append((xy, osm_class(tg), osm_width(tg)))
                            rt = osm_road_type(tg)
                            if rt is not None:
                                roads.append((('osm', e.get('id')), rt, osm_width(tg) or 0, [(g['lat'], g['lon']) for g in geo]))
                        continue
                    if len(geo) < 3: continue
                    if 'building' in tg:
                        xy = [F.xz(a, b) for a, b in ring]
                        cx = sum(p[0] for p in xy) / len(xy); cz = sum(p[1] for p in xy) / len(xy)
                        u, v = int((cx - x0) / 10), int((cz - z0) / 10)
                        if not (0 <= u < W and 0 <= v < H and outside[v, u]): continue
                        hgt = _num(tg.get('height')) or ((_num(tg.get('building:levels')) or 0) * 3 + 1) or 6
                        blds.append((xy, float(hgt), OSM_USE.get(tg.get('building'), 0)))
                    else:
                        cls = next((c for (k, v), c in OSM_VEG.items() if tg.get(k) == v), 0)
                        if cls: od.polygon(toxy([(b, a) for a, b in ring]), fill=cls)
                ov = np.asarray(oimg)
                veg[outside] = ov[outside]
        lake_out = []
        for key_l, ring in lakes:
            xy = [F.xz(a, b) for a, b in ring]
            limg = Image.new('L', (W, H), 0)
            ImageDraw.Draw(limg).polygon([((x - x0) / 10, (z - z0) / 10) for x, z in xy], fill=1)
            m = (np.asarray(limg) > 0) & (dem > -11)
            lake_out.append((key_l, ring, xy, dem[m] if m.sum() >= 3 else np.zeros(0)))
        veg = bare_ground(veg, col)
        out = {}
        g = np.arange(FN) * FS
        for (i, j) in blocks[key]:
            X, Z = np.meshgrid(i * FT + g, j * FT + g)
            u = (X - x0) / 10; v = (Z - z0) / 10
            out[(i, j)] = (bilinear(dem, u, v), bilinear(col, u, v),
                           veg[np.clip(v.astype(int), 0, H - 1), np.clip(u.astype(int), 0, W - 1)])
        res = []
        for ring, hgt, use in blds:
            if ring[0] == ring[-1]: ring = ring[:-1]
            if len(ring) < 3: continue
            cx = sum(p[0] for p in ring) / len(ring); cz = sum(p[1] for p in ring) / len(ring)
            if not (x0 + 60 <= cx < x1 - 60 and z0 + 60 <= cz < z1 - 60): continue  # évite les doublons entre blocs
            res.append((cx, cz, hgt, use, ring))
        return key, out, res, lines, marks, places, lake_out, roads, zroads

    def near_roads(self, roads):
        """Tronçons voisins du parcours, coupés à 450 m (220 m pour les chemins), simplifiés à ~1 m."""
        F = self.F; out = []
        for _, rt, w, ll in roads:
            lim = 220 if rt == 5 else 450
            xy = [F.xz(a, b) for a, b in ll]
            # densification à ~20 m pour couper proprement
            pts = [(ll[0], xy[0])]
            for (la, xa), (lb, xb) in zip(zip(ll, xy), zip(ll[1:], xy[1:])):
                n = max(1, int(math.hypot(xb[0] - xa[0], xb[1] - xa[1]) / 20))
                for t in range(1, n + 1):
                    f = t / n
                    pts.append(((la[0] + (lb[0] - la[0]) * f, la[1] + (lb[1] - la[1]) * f), (xa[0] + (xb[0] - xa[0]) * f, xa[1] + (xb[1] - xa[1]) * f)) if t < n else (lb, xb))
            ok = [self.dist_route(p[1][0], p[1][1], lim) < lim for p in pts]
            run = []
            for p, o in zip(pts + [None], ok + [False]):
                if o:
                    run.append(p); continue
                if len(run) >= 2:
                    idx = simplify([q[1] for q in run], 1.2)
                    out.append([rt, round(float(w), 1), [[round(run[i][0][0], 5), round(run[i][0][1], 5)] for i in idx]])
                run = []
        return out

    def near_rails(self, rails, lim=2000):
        """Voies ferrées à moins de ~2 km du parcours : tronçons gardés entiers (un train doit pouvoir y rouler)."""
        F = self.F; out = []
        for _, _, (pos, sv), ll in rails:
            if len(ll) < 2: continue
            xy = [F.xz(a, b) for a, b in ll]
            # densifie à 100 m pour le test de distance
            near = False
            for (xa, za), (xb, zb) in zip(xy, xy[1:]):
                n = max(1, int(math.hypot(xb - xa, zb - za) / 100))
                if any(self.dist_route(xa + (xb - xa) * t / n, za + (zb - za) * t / n, lim) < lim for t in range(n + 1)):
                    near = True; break
            if not near: continue
            idx = simplify(xy, 1.5)
            out.append([pos, sv, [[round(ll[i][0], 5), round(ll[i][1], 5)] for i in idx]])
        return out

    # ------------------------------------------------------------------ étapes
    def lancer(self, fn, items, poids, file=0):
        """Met des travaux en route sans attendre (à lire ensuite avec recolter). Deux files de fils : le décor détaillé d'un
        côté, le reste de l'autre, pour qu'un serveur lent (OpenStreetMap) ne retienne pas les photos."""
        if not self.files:
            self.files = [ThreadPoolExecutor(self.workers) for _ in range(2)]
        futs = [self.files[file].submit(fn, it) for it in items]
        with self.fail_lock:
            self.prevu += poids * len(futs)
        for f in futs:
            f.add_done_callback(lambda _, p=poids: self._fini(p))
            self.futs.append(f)
        return futs

    def _fini(self, poids):
        with self.fail_lock:
            self.fait += poids

    def recolter(self, futs, label):
        """Résultats dans l'ordre ; l'avancement compte aussi ce qui se télécharge en parallèle."""
        out = []
        for k, f in enumerate(futs):
            while True:
                self.vu = max(self.vu, 0.02 + 0.95 * self.fait / max(1e-9, self.prevu))
                self.progress(self.vu, f'{label} {k + 1}/{len(futs)}')
                if wait([f], timeout=1).done:
                    out.append(f.result()); break
        return out

    def arreter(self, echec=False):
        if echec:
            self.net.stop.set()                 # arrête aussi les téléchargements en cours
        for f in self.futs: f.cancel()
        for p in self.files: p.shutdown(wait=True)
        self.files, self.futs = [], []
        self.net.fermer()

    def lancer_lointain(self):
        """Grille grossière du paysage lointain."""
        dens = self.dens
        mnx, mnz = dens.min(0) - CMARGIN; mxx, mxz = dens.max(0) + CMARGIN
        cx0, cz0 = math.floor(mnx / 1000) * 1000, math.floor(mnz / 1000) * 1000
        cnx = int((mxx - cx0) // CS) + 2; cnz = int((mxz - cz0) // CS) + 2
        CB = 16000
        cblocks = [(bi, bj) for bi in range(int(cx0 // CB), int((cx0 + cnx * CS) // CB) + 1)
                   for bj in range(int(cz0 // CB), int((cz0 + cnz * CS) // CB) + 1)]

        def do_cblock(key):
            bxz, bll = self.block_bounds(key[0], key[1], CB, 300)
            dem, col, _ = self.fetch_raster(bxz, bll, 25, 1)
            col = np.asarray(Image.fromarray(col.astype(np.uint8)).filter(ImageFilter.BoxBlur(2))).astype(np.float32)
            return key, bxz, dem, col

        return cx0, cz0, cnx, cnz, CB, self.lancer(do_cblock, cblocks, 2.0, 1)

    def alti(self, chunk):
        e = np.full(len(chunk), -99999.0)
        la = [p[0] for p in chunk]; lo = [p[1] for p in chunk]
        if intersects(FRANCE, (min(la), min(lo), max(la), max(lo))):
            lats = '|'.join(f'{v:.6f}' for v in la); lons = '|'.join(f'{v:.6f}' for v in lo)
            try:
                d = json.loads(self.net.get(ALTI, dict(lon=lons, lat=lats, resource='ign_rge_alti_wld', zonly='true'), binary=False, tries=4))
                e = np.array(d['elevations'], np.float64)
                e[frontiere.poids(la, lo) < 1] = -99999.0      # à l'étranger, l'altitude de l'IGN est fausse : celle du décor, plus bas
            except Cancelled:
                raise
            except Exception:
                pass
        return e.tolist()

    def build_terrain(self):
        F, dens = self.F, self.dens
        tiles = set()
        for x, z in dens[::4]:
            for i in range(int((x - CORRIDOR) // FT), int((x + CORRIDOR) // FT) + 1):
                for j in range(int((z - CORRIDOR) // FT), int((z + CORRIDOR) // FT) + 1):
                    dx = max(i * FT - x, 0, x - (i + 1) * FT)
                    dz = max(j * FT - z, 0, z - (j + 1) * FT)
                    if dx * dx + dz * dz < CORRIDOR ** 2:
                        tiles.add((i, j))
        BT = 4
        blocks = collections.defaultdict(list)
        for i, j in sorted(tiles):
            blocks[(i // BT, j // BT)].append((i, j))
        self.log(f'Décor détaillé : {len(tiles)} km² en {len(blocks)} blocs')
        f_fins = self.lancer(lambda k: self.do_block(k, blocks, BT), list(blocks), 3.0)
        loin = self.lancer_lointain()
        chunks = [self.pts[k:k + 150] for k in range(0, len(self.pts), 150)]
        f_alti = self.lancer(self.alti, chunks, 0.1, 1)
        fine, buildings, lines, marks, places, lakes, roads, zroads = {}, [], [], {}, {}, {}, {}, {}
        for key, out, blds, lns, mks, pls, lks, rds, zrd in self.recolter(f_fins, 'Relief, photo et bâtiments :'):
            fine.update(out); buildings += blds; lines += lns
            for m in mks: marks[(m[0], m[1], m[2])] = m  # doublons entre blocs voisins
            for p in pls: places[(p[2], p[4], round(p[0], 3), round(p[1], 3))] = p
            for r in rds: roads[r[0]] = r
            for c, ll, posi in zrd: zroads[c] = (ll, posi)
            for kl, ring, xy, hs in lks:
                L = lakes.setdefault(kl, [ring, xy, []]); L[2].append(hs)
        self.lakes = []
        for ring, xy, hs in lakes.values():
            if len(ring) < 4 or poly_area(xy) < 10000: continue
            step = max(1, len(xy) // 200)
            if min(self.dist_route(x, z, 4000) for x, z in xy[::step]) >= 4000: continue
            h = np.concatenate(hs) if hs else np.zeros(0)
            if not len(h): continue
            idx = simplify(xy, 6.0)
            if len(idx) > 3000: idx = idx[::int(np.ceil(len(idx) / 3000))]
            self.lakes.append([round(float(np.median(h)), 1), [[round(ring[i][0], 6), round(ring[i][1], 6)] for i in idx if i < len(ring)]])
        if self.lakes:
            self.log(f'Lacs près du parcours : {len(self.lakes)}')
        self.rails = self.near_rails([r for r in roads.values() if r[1] == 'R'])
        if self.rails:
            self.log(f'Voies ferrées : {len(self.rails)} tronçons')
        self.roads = self.near_roads([r for r in roads.values() if r[1] != 'R'])
        self.log(f'Routes et chemins voisins : {len(self.roads)} tronçons')
        lim = {0: 400, 1: 250, 2: 700, 3: 400}
        self.places = sorted((p for p in places.values() if self.dist_route(*F.xz(p[0], p[1]), lim[p[4]]) < lim[p[4]]), key=lambda p: (p[3], p[2]))
        self.log(f'Lieux nommés le long du tracé : {len(self.places)}')
        self.landmarks = [m for m in marks.values() if self.dist_route(*F.xz(m[0], m[1]), 6000) < 6000]
        if self.landmarks:
            self.log(f'Repères : {sum(m[2] in (1, 4) for m in self.landmarks)} tours, {sum(m[2] == 2 for m in self.landmarks)} phares, {sum(m[2] == 5 for m in self.landmarks)} antennes')
        buildings = [b for b in buildings if self.dist_route(b[0], b[1], 700) < 700]
        self.log(f'Bâtiments gardés : {len(buildings)}')

        cx0, cz0, cnx, cnz, CB, f_loin = loin
        CH = np.zeros((cnz, cnx), np.float32); CC = np.zeros((cnz, cnx, 3), np.float32)
        for key, bxz, dem, col in self.recolter(f_loin, 'Paysage lointain :'):
            x0, z0 = bxz[0], bxz[1]
            xs = cx0 + np.arange(cnx) * CS; zs = cz0 + np.arange(cnz) * CS
            ii = np.where((xs >= key[0] * CB) & (xs < (key[0] + 1) * CB))[0]
            jj = np.where((zs >= key[1] * CB) & (zs < (key[1] + 1) * CB))[0]
            if not len(ii) or not len(jj): continue
            X, Z = np.meshgrid(xs[ii], zs[jj])
            u = (X - x0) / 25; v = (Z - z0) / 25
            CH[np.ix_(jj, ii)] = bilinear(dem, u, v)
            CC[np.ix_(jj, ii)] = bilinear(col, u, v)

        # altitude le long du tracé : API altimétrique IGN (France), sinon relief détaillé déjà calculé
        pts = self.pts
        eles = [e for r in self.recolter(f_alti, 'Altitude du tracé :') for e in r]

        def sol(x, z):
            t = (int(math.floor(x / FT)), int(math.floor(z / FT)))
            if t not in fine: return None
            hgrid = fine[t][0]
            u = (x - t[0] * FT) / FS; v = (z - t[1] * FT) / FS
            i = min(FN - 2, int(u)); j = min(FN - 2, int(v)); fu = u - i; fv = v - j
            return float((hgrid[j, i] * (1 - fu) + hgrid[j, i + 1] * fu) * (1 - fv) + (hgrid[j + 1, i] * (1 - fu) + hgrid[j + 1, i + 1] * fu) * fv)
        for k, p in enumerate(pts):
            if eles[k] < -1000:
                e = sol(*F.xz(p[0], p[1]))
                eles[k] = float(self.cop.sample(np.array([p[0]]), np.array([p[1]]), 0)[0]) if e is None else e
        eles = [e if e > -50 else 0.0 for e in eles]
        # altitude relevée de la route (France), ou celle du GPX à l'étranger : le tracé et le terrain autour la suivent
        self.alti_route = self.alti_gpx = 0.0
        if not getattr(self, 'sans_alti_route', False):
            loin = frontiere.poids([p[0] for p in pts], [p[1] for p in pts]) < 1 if intersects(FRANCE, (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))) else np.ones(len(pts), bool)
            gpx = [np.nan if len(p) < 3 or p[2] is None else p[2] for p in pts]
            e, part, maxi, guide = altiroute.corriger([F.xz(p[0], p[1]) for p in pts], eles, list(zroads.values()), sol, {t: v[0] for t, v in fine.items()}, FT, FS, FN, gpx, loin)
            if part > 0 or guide > 0:
                eles, self.alti_route, self.alti_gpx = e.tolist(), round(part, 3), round(guide, 3)
            if part > 0:
                self.log(f'Altitude relevée de la route : {part * 100:.0f} % du parcours (jusqu\'à {maxi:.0f} m d\'écart avec le relief)')
            if guide > 0:
                self.log(f'Altitude du GPX, plus régulière que le relief à l\'étranger : {guide * 100:.0f} % du parcours')
        newpts = [[round(p[0], 6), round(p[1], 6), round(e, 1)] for p, e in zip(pts, eles)]
        self.surface = assign_surface(np.array([F.xz(p[0], p[1]) for p in pts]), lines)
        if self.surface:
            cnt = collections.Counter()
            for r, sg in enumerate(self.surface):
                b = self.surface[r + 1][0] if r + 1 < len(self.surface) else len(pts)
                cnt[sg[1]] += sum(math.hypot(*np.subtract(F.xz(*pts[k + 1][:2]), F.xz(*pts[k][:2]))) for k in range(sg[0], min(b, len(pts) - 1)))
            names = ['asphalte', 'gravier', 'chemin', 'sentier', 'pavés']
            self.log('Revêtement : ' + ', '.join(f'{names[c]} {d / 1000:.1f} km' for c, d in sorted(cnt.items())))
        self.dplus = float(np.clip(np.diff(_smooth(np.array(eles), 4)), 0, None).sum())

        enc_h = lambda h: np.clip(np.round((h + 20) * 10), 0, 65535).astype('<u2')
        enc_c = lambda c: np.clip(np.round(c), 0, 255).astype(np.uint8)
        buf = io.BytesIO()

        def sec(b):
            buf.write(b)
            while buf.tell() % 4: buf.write(b'\0')
        tl = sorted(fine)
        sec(np.array(tl, '<i2').reshape(-1, 2).tobytes())
        sec(np.concatenate([enc_h(fine[t][0]).ravel() for t in tl]).tobytes())
        sec(np.concatenate([enc_c(fine[t][1]).ravel() for t in tl]).tobytes())
        sec(np.concatenate([fine[t][2].astype(np.uint8).ravel() for t in tl]).tobytes())
        sec(enc_h(CH).tobytes()); sec(enc_c(CC).tobytes())
        sec(np.array([len(b[4]) for b in buildings], '<u2').tobytes())
        sec(np.array([min(255, round(b[2] * 4)) for b in buildings], np.uint8).tobytes())
        sec(np.array([b[3] for b in buildings], np.uint8).tobytes())
        sec(np.array([c for b in buildings for p in b[4] for c in p], '<f4').tobytes())
        header = dict(lat0=F.lat0, lon0=F.lon0, FT=FT, FS=FS, FN=FN, ntiles=len(tl),
                      coarse=dict(x0=cx0, z0=cz0, nx=cnx, nz=cnz, step=CS), nb=len(buildings), source=self.source_text())
        hb = json.dumps(header, ensure_ascii=False).encode()
        hb += b' ' * ((4 - len(hb) % 4) % 4)
        raw = struct.pack('<I', len(hb)) + hb + buf.getvalue()
        self.progress(self.vu, 'Compression du décor…')
        return gzip.compress(raw, 9), newpts

    def ortho_tiles(self, cor=420):
        tiles = set()
        for x, z in self.dens:
            for i in range(int((x - cor) // OT), int((x + cor) // OT) + 1):
                for j in range(int((z - cor) // OT), int((z + cor) // OT) + 1):
                    dx = max(i * OT - x, 0, x - (i + 1) * OT); dz = max(j * OT - z, 0, z - (j + 1) * OT)
                    if dx * dx + dz * dz < cor * cor: tiles.add((i, j))
        return sorted(tiles)

    def lancer_ortho(self, res=2.0, cor=420):
        PX = int(OT / res)
        F = self.F
        tiles = self.ortho_tiles(cor)
        self.log(f'Photo aérienne fine : {len(tiles)} dalles')

        def fetch(t):
            i, j = t
            lat_max, lon_min = F.ll(i * OT, j * OT); lat_min, lon_max = F.ll((i + 1) * OT, (j + 1) * OT)
            col, filled, _ = self.photo((lat_min, lon_min, lat_max, lon_max), PX * 2, PX * 2, res / 2, min_res=2.5)
            if filled.mean() < 0.98:
                return t, None  # pas de photo détaillée ici (Sentinel-2 trop flou pour le sol proche)
            im = Image.fromarray(np.clip(np.round(col), 0, 255).astype(np.uint8))
            im = im.resize((PX, PX), Image.LANCZOS)
            b = io.BytesIO(); im.save(b, 'WEBP', quality=72, method=5)
            return t, b.getvalue()
        return tiles, fetch, self.lancer(fetch, tiles, 0.4, 1)

    def build_ortho(self, lance=None, res=2.0):
        PX = int(OT / res); F = self.F
        tiles, fetch, futs = lance or self.lancer_ortho(res)
        res_ = self.recolter(futs, 'Photo aérienne :')
        got = [(t, d) for t, d in res_ if d]
        miss = [t for t, d in res_ if not d]
        if miss:
            # 2e passage : un serveur lent a pu faire échouer des dalles (ce qui est déjà
            # téléchargé vient du cache, seules les dalles manquantes sont redemandées)
            with self.fail_lock:
                self.failures.clear(); self.skips.clear(); e0 = self.errors
            self.log(f'Photo aérienne : nouvel essai pour {len(miss)} dalles manquantes')
            got += [(t, d) for t, d in self.recolter(self.lancer(fetch, miss, 0.4), 'Photo aérienne (2e essai) :') if d]
            if self.errors > e0:
                self.ortho_warn = True
                self.manque.add('photo')
                self.log('ATTENTION : le serveur de photos a mal répondu, certaines dalles détaillées manquent. '
                         'Relancez la conversion plus tard : ce qui est déjà téléchargé est gardé, seul le manquant est redemandé.')
            got.sort()
        self.ortho_stats = (len(got), len(tiles))
        self.log(f'Photo aérienne fine : {len(got)}/{len(tiles)} dalles en 2 m')
        if not got:
            return None
        hdr = dict(lat0=F.lat0, lon0=F.lon0, OT=OT, PX=PX, n=len(got))
        hb = json.dumps(hdr).encode(); hb += b' ' * ((4 - len(hb) % 4) % 4)
        idx = np.array([t for t, _ in got], '<i2').ravel().tobytes()
        lens = np.array([len(d) for _, d in got], '<u4').tobytes()
        return struct.pack('<I', len(hb)) + hb + idx + lens + b''.join(d for _, d in got)

    def source_text(self):
        names = {p.key: p.credit for p in self.photos}
        s = []
        if 'alti:ign' in self.sources or 'photo:ign' in self.sources:
            s.append('IGN Géoplateforme : RGE ALTI, BD ORTHO, BD TOPO (licence ouverte Etalab 2.0)')
        if 'alti:ch' in self.sources:
            s.append('swisstopo swissALTI3D')
        if 'alti:us' in self.sources:
            s.append('USGS 3DEP (domaine public)')
        if 'alti:cop' in self.sources:
            s.append('Copernicus DEM GLO-30 (© DLR, © Airbus, programme Copernicus)')
        for k in sorted(x[6:] for x in self.sources if x.startswith('photo:') and x != 'photo:ign'):
            s.append(names.get(k, k))
        if 'osm' in self.sources:
            s.append('© contributeurs OpenStreetMap (ODbL)')
        return ' ; '.join(s)

    def build(self):
        self.progress(0.01, 'Préparation…')
        # tout se télécharge en même temps : l'IGN rend des carreaux, des objets et des altitudes par des services différents
        self.net.ouvrir(16 if self.workers > 3 else self.workers)     # 3 fils ou moins : serveur partagé, on reste discret
        try:
            photos = self.lancer_ortho() if self.want_ortho else None
            terrain, newpts = self.build_terrain()
            ortho = self.build_ortho(photos) if self.want_ortho else None
        except BaseException:
            self.arreter(echec=True)
            raise
        self.arreter()
        self.progress(0.99, 'Écriture du pack…')
        route = {'name': self.name, 'pts': newpts}
        extra = dict(surface=self.surface or [[0, 0]], landmarks=self.landmarks, places=self.places, lakes=self.lakes, roads=self.roads, rails=getattr(self, 'rails', []), alti_route=self.alti_route, alti_gpx=self.alti_gpx, km=round(self.km, 1), dplus=round(self.dplus), created=datetime.datetime.now().isoformat(timespec='seconds'),
                     generator='Convertisseur GPX Simulateur vélo ' + VERSION)
        if self.manque:
            extra['incomplet'] = sorted(self.manque)
        extra.update(getattr(self, 'extra_header', None) or {})
        return make_pack(route, terrain, ortho, self.name, self.source_text(), extra)


CORSE = (41.3, 8.5, 43.1, 9.6)   # lat_min, lon_min, lat_max, lon_max


RAIL_IGN = {'Voie ferrée principale': 0, 'LGV': 0, 'Voie de service': 1}


def bare_ground(veg, col):
    """Roche nue, éboulis calcaires (mont Ventoux, Causses…) : la photo y est claire et grise.
    Les landes et forêts ouvertes de la carte qui débordent dessus repassent en « sans végétation »."""
    c = np.asarray(col, np.float32)
    lum = c.mean(2); sat = c.max(2) - c.min(2)
    bare = (sat <= 14) & (((lum >= 145) & np.isin(veg, (4, 5))) | ((lum >= 170) & np.isin(veg, (1, 2, 3))))
    if bare.any():
        veg = veg.copy(); veg[bare] = 0
    return veg


def tower_type(lat, lon):
    """Tour génoise (1) seulement en Corse ; ailleurs tour générique (4)."""
    return 1 if CORSE[0] <= lat <= CORSE[2] and CORSE[1] <= lon <= CORSE[3] else 4


def _smooth(a, sigma):
    r = int(sigma * 3)
    k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma * sigma)); k /= k.sum()
    p = np.pad(a, r, mode='edge')
    return np.convolve(p, k, mode='valid')


def make_pack(route, terrain, ortho, name, source, extra=None):
    """Assemble le fichier .simvelo (même logique que outils-pack/make_pack.py)."""
    assert terrain[:2] == b'\x1f\x8b'

    def build(offsets):
        secs = {'terrain': {'offset': offsets[0], 'length': len(terrain)}}
        if ortho: secs['ortho'] = {'offset': offsets[1], 'length': len(ortho)}
        h = dict(version=1, name=name, route=route, sections=secs, source=source)
        h.update(extra or {})
        return json.dumps(h, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

    off = [0, 0]
    for _ in range(8):
        h = build(off)
        start = 12 + len(h); start += (-start) % 4
        new = [start, start + len(terrain) + ((-len(terrain)) % 4)]
        if new == off: break
        off = new
    h = build(off)
    b = io.BytesIO()
    b.write(b'SIMVELO1'); b.write(struct.pack('<I', len(h))); b.write(h)
    b.write(b'\0' * (off[0] - b.tell())); b.write(terrain)
    if ortho:
        b.write(b'\0' * (off[1] - b.tell())); b.write(ortho)
    return b.getvalue()
