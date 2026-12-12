# Lecture d'un tracé GPX (traces ou itinéraires) ou TCX (Garmin, Strava).
import math, os, xml.etree.ElementTree as ET


def _local(tag):
    return tag.rsplit('}', 1)[-1]


def read_track(path):
    root = ET.parse(path).getroot()
    pts, name = [], None
    kind = _local(root.tag)
    if kind == 'gpx':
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
        raise ValueError("Ce fichier n'est ni un GPX ni un TCX.")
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
