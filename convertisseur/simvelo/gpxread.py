# Lecture d'un tracé GPX (traces ou itinéraires), TCX (Garmin, Strava) ou FIT (compteurs Garmin, Wahoo, COROS, Hammerhead).
import math, os, struct, xml.etree.ElementTree as ET


def _local(tag):
    return tag.rsplit('}', 1)[-1]


def lire_fit(o):
    """Positions d'un fichier FIT (même lecture que code-source/src/trace.js) -> (nom du parcours ou None, points)."""
    pts, nom, base = [], None, 0
    while base + 14 <= len(o) and o[base + 8:base + 12] == b'.FIT':
        p, defs = base + o[base], {}
        fin = min(len(o), p + struct.unpack_from('<I', o, base + 4)[0])
        while p < fin:
            h = o[p]; p += 1
            if not h & 0x80 and h & 0x40:                      # définition d'un message
                if p + 5 > fin: break
                e = '<' if o[p + 1] == 0 else '>'
                num, n, champs, taille = struct.unpack_from(e + 'H', o, p + 2)[0], o[p + 4], {}, 0
                p += 5
                if p + 3 * n > fin: break
                for _ in range(n):
                    champs[o[p]] = (taille, o[p + 1]); taille += o[p + 1]; p += 3
                if h & 0x20:                                   # champs ajoutés par des applis du compteur
                    n = o[p]; p += 1
                    if p + 3 * n > fin: break
                    for _ in range(n):
                        taille += o[p + 1]; p += 3
                defs[h & 15] = (e, num, champs, taille)
                continue
            d = defs.get((h >> 5) & 3 if h & 0x80 else h & 15)
            if not d or p + d[3] > fin: break                  # fichier coupé : on garde ce qui précède
            e, num, champs, taille = d
            def lire(c, f, t):
                x = champs.get(c)
                return struct.unpack_from(e + f, o, p + x[0])[0] if x and x[1] == t else None
            if num == 20:
                la, lo = lire(0, 'i', 4), lire(1, 'i', 4)
                if la is not None and lo is not None and 0x7fffffff not in (la, lo) and (la or lo):
                    a = lire(78, 'I', 4)
                    if a in (None, 0xffffffff):
                        a = lire(2, 'H', 2)
                        if a == 0xffff: a = None
                    la, lo = la * 180 / 2 ** 31, lo * 180 / 2 ** 31
                    if abs(la) <= 90:
                        pts.append([la, lo, None if a is None else a / 5 - 500])
            elif num == 31 and 5 in champs:
                q = p + champs[5][0]
                nom = o[q:q + champs[5][1]].split(b'\0')[0].decode('utf8', 'ignore').strip() or None
            p += taille
        base = fin + 2
    return nom, pts


def read_track(path):
    with open(path, 'rb') as f:
        fit = f.read(12)[8:12] == b'.FIT'
        if fit:
            f.seek(0); name, pts = lire_fit(f.read())
    if not fit:
        root = ET.parse(path).getroot()
        pts, name = [], None
    kind = 'fit' if fit else _local(root.tag)
    if fit:
        pass
    elif kind == 'gpx':
        for tagset in (('trkpt',), ('rtept',), ('wpt',)):
            for el in root.iter():
                if _local(el.tag) in tagset:
                    lat, lon = el.get('lat'), el.get('lon')
                    if lat is None or lon is None:
                        continue
                    ele = None
                    for c in el:
                        if _local(c.tag) == 'ele' and c.text:
                            try:
                                ele = float(c.text)
                            except ValueError:
                                pass
                    pts.append([float(lat), float(lon), ele])
            if len(pts) >= 2:
                break
            pts = []
        for el in root.iter():
            if _local(el.tag) == 'name' and el.text and el.text.strip():
                name = el.text.strip()
                break
    elif kind == 'TrainingCenterDatabase':
        for el in root.iter():
            if _local(el.tag) == 'Trackpoint':
                lat = lon = ele = None
                for c in el.iter():
                    t = _local(c.tag)
                    if t == 'LatitudeDegrees': lat = float(c.text)
                    elif t == 'LongitudeDegrees': lon = float(c.text)
                    elif t == 'AltitudeMeters': ele = float(c.text)
                if lat is not None and lon is not None:
                    pts.append([lat, lon, ele])
        for el in root.iter():
            if _local(el.tag) in ('Name', 'Id') and el.text and el.text.strip():
                name = el.text.strip()
                break
    else:
        raise ValueError("Ce fichier n'est ni un GPX, ni un TCX, ni un FIT.")
    if len(pts) < 2:
        raise ValueError('Le fichier ne contient pas de tracé (moins de 2 points).')
    if not name:
        name = os.path.splitext(os.path.basename(path))[0]
    # points trop proches (< 2 m) retirés
    out = [pts[0]]
    kx = math.cos(math.radians(pts[0][0])) * 111320
    for p in pts[1:]:
        q = out[-1]
        if math.hypot((p[1] - q[1]) * kx, (p[0] - q[0]) * 110540) >= 2:
            out.append(p)
    if len(out) < 2:
        raise ValueError('Le tracé est trop court.')
    return name, out
