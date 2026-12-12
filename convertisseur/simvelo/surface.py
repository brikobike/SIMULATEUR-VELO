# Revêtement le long du tracé (gravel, VTT) : 0 asphalte, 1 gravier/empierré, 2 chemin de terre/piste, 3 sentier, 4 pavés.
import collections, math
import numpy as np

ROAD_TYPE_IGN = {'Route à 2 chaussées': 0, 'Route à 1 chaussée': 1, 'Rond-point': 2, 'Bretelle': 3,
                 'Route empierrée': 4, 'Chemin': 5, 'Type autoroutier': 6}


def osm_road_type(tags):
    """Type « roads » du simulateur pour une voie OSM (None = ignorée)."""
    if tags.get('bridge') not in (None, 'no') or tags.get('tunnel') not in (None, 'no'):
        return None
    hw = tags.get('highway', '')
    if tags.get('junction') in ('roundabout', 'circular'): return 2
    if hw == 'motorway': return 6
    if hw.endswith('_link'): return 3
    if hw in ('trunk', 'primary') and tags.get('oneway') == 'yes': return 0
    if hw in ('trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service'): return 1
    if hw == 'track': return 4
    if hw in ('path', 'footway', 'cycleway', 'bridleway'): return 5
    return None


IGN_NATURE = {'Route empierrée': 1, 'Chemin': 2, 'Sentier': 3, 'Escalier': 3}
PAVED = {'asphalt', 'paved', 'concrete', 'concrete:plates', 'concrete:lanes', 'chipseal', 'metal', 'wood'}
COBBLES = {'sett', 'cobblestone', 'unhewn_cobblestone', 'paving_stones', 'cobblestone:flattened'}
GRAVEL = {'gravel', 'fine_gravel', 'compacted', 'pebblestone', 'shells'}
DIRT = {'unpaved', 'dirt', 'earth', 'ground', 'grass', 'mud', 'sand', 'woodchips', 'rock', 'grass_paver', 'soil'}


def osm_class(tags):
    hw = tags.get('highway')
    s = (tags.get('surface') or '').split(';')[0]
    path_like = hw in ('path', 'bridleway', 'footway') and tags.get('footway') != 'sidewalk'
    if s in PAVED: return 0
    if s in COBBLES: return 4
    if s in GRAVEL: return 1
    if s in DIRT: return 3 if path_like else 2
    if hw == 'track':
        g = tags.get('tracktype')
        return {'grade1': 0, 'grade2': 1}.get(g, 2)
    if hw in ('path', 'bridleway'): return 3
    return 0


def osm_width(tags):
    try:
        return float(str(tags.get('width', '')).replace(',', '.').split()[0])
    except (ValueError, IndexError):
        return None


def assign(pts_xz, lines, maxd=15.0, min_run=60.0):
    """pts_xz : (n,2) ; lines : [(xy_list, code, width)]. Renvoie [[i, code(, largeur)], ...] lissé."""
    n = len(pts_xz)
    if not lines or n < 2:
        return None
    C = 40.0
    grid = collections.defaultdict(list)
    segs = []
    for xy, code, w in lines:
        for a, b in zip(xy, xy[1:]):
            k = len(segs); segs.append((a[0], a[1], b[0], b[1], code, w))
            for i in range(int(min(a[0], b[0]) // C) - 1, int(max(a[0], b[0]) // C) + 2):
                for j in range(int(min(a[1], b[1]) // C) - 1, int(max(a[1], b[1]) // C) + 2):
                    grid[(i, j)].append(k)
    codes = np.zeros(n, int); widths = np.full(n, np.nan)
    for p, (x, z) in enumerate(pts_xz):
        best, bc, bw = maxd * maxd, 0, None
        for k in grid.get((int(x // C), int(z // C)), ()):
            ax, az, bx, bz, c, w = segs[k]
            dx, dz = bx - ax, bz - az
            L = dx * dx + dz * dz
            t = 0 if L == 0 else max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L))
            d = (ax + t * dx - x) ** 2 + (az + t * dz - z) ** 2
            if d < best - 1e-9 or (abs(d - best) < 1e-9 and c < bc):
                best, bc, bw = d, c, w
        codes[p] = bc
        if bw: widths[p] = bw
    # longueur de chaque point, puis suppression des tronçons trop courts (bruit GPS aux croisements)
    seg_len = np.r_[np.hypot(*np.diff(pts_xz, axis=0).T), 0]
    for _ in range(3):
        runs = []
        s = 0
        for i in range(1, n + 1):
            if i == n or codes[i] != codes[s]:
                runs.append((s, i)); s = i
        changed = False
        for r, (a, b) in enumerate(runs):
            if seg_len[a:b].sum() < min_run and len(runs) > 1:
                nb = runs[r - 1] if r > 0 else runs[r + 1]
                codes[a:b] = codes[nb[0]]; changed = True
        if not changed:
            break
    out = []
    for i in range(n):
        if i == 0 or codes[i] != codes[i - 1]:
            out.append([i, int(codes[i])])
    # largeur médiane par tronçon quand elle est connue
    for r, seg in enumerate(out):
        a = seg[0]; b = out[r + 1][0] if r + 1 < len(out) else n
        w = widths[a:b]; w = w[np.isfinite(w)]
        if len(w) >= max(1, (b - a) // 3):
            seg.append(round(float(np.median(w)), 1))
    return out
