import json, math, os, time, hashlib
import requests

CACHE = '/home/user/work/cache'
os.makedirs(CACHE, exist_ok=True)
S = requests.Session()
WMS = 'https://data.geopf.fr/wms-r'
WFS = 'https://data.geopf.fr/wfs/ows'

FT = 1000      # taille tuile fine (m)
FS = 20        # pas grille fine (m)
FN = FT // FS + 1
CS = 100       # pas grille grossière (m)
CORRIDOR = 1600
CMARGIN = 6000


def load_route(path):
    s = open(path).read()
    d = json.loads(s[s.index('{'):s.rindex('}') + 1])
    return d


class Frame:
    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        self.kx = math.cos(lat0 * math.pi / 180) * 111320
        self.kz = 110540

    def xz(self, lat, lon):
        return (lon - self.lon0) * self.kx, -(lat - self.lat0) * self.kz

    def ll(self, x, z):
        return self.lat0 - z / self.kz, self.lon0 + x / self.kx


def get(url, params, binary=True, tries=6):
    key = hashlib.sha1((url + json.dumps(params, sort_keys=True)).encode()).hexdigest()
    p = os.path.join(CACHE, key)
    if os.path.exists(p):
        return open(p, 'rb').read()
    for t in range(tries):
        try:
            r = S.get(url, params=params, timeout=120)
            ct = r.headers.get('content-type', '')
            if r.status_code == 200 and ('xml' not in ct or not binary):
                open(p, 'wb').write(r.content)
                return r.content
            err = f'{r.status_code} {ct} {r.text[:200]}'
        except Exception as e:
            err = str(e)
        time.sleep(2 + 3 * t)
    raise RuntimeError(f'échec {url} {params}: {err}')


def wms(layer, fmt, lat_min, lon_min, lat_max, lon_max, w, h):
    return get(WMS, dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS=layer, STYLES='',
                         CRS='EPSG:4326', BBOX=f'{lat_min:.6f},{lon_min:.6f},{lat_max:.6f},{lon_max:.6f}',
                         WIDTH=str(w), HEIGHT=str(h), FORMAT=fmt))


def wfs_all(typename, lon_min, lat_min, lon_max, lat_max, props=None):
    out, start = [], 0
    while True:
        params = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES=typename,
                      COUNT='5000', STARTINDEX=str(start), OUTPUTFORMAT='application/json', SRSNAME='EPSG:4326',
                      BBOX=f'{lon_min:.6f},{lat_min:.6f},{lon_max:.6f},{lat_max:.6f},EPSG:4326')
        if props:
            params['PROPERTYNAME'] = props
        d = json.loads(get(WFS, params, binary=False))
        f = d.get('features', [])
        out += f
        if len(f) < 5000:
            return out
        start += 5000
