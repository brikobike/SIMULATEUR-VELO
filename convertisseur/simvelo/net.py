# Accès réseau avec cache disque, nouvelles tentatives et annulation.
import hashlib, json, os, sys, threading, time
import requests

USER_AGENT = 'SimulateurVelo-Convertisseur/1.0'
WMS = 'https://data.geopf.fr/wms-r'
WFS = 'https://data.geopf.fr/wfs/ows'
ALTI = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json'


class Cancelled(Exception):
    pass


def default_cache_dir():
    if sys.platform == 'win32':
        base = os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')
        return os.path.join(base, 'SimulateurVelo', 'cache')
    return os.path.join(os.path.expanduser('~'), '.cache', 'simulateur-velo')


class Net:
    def __init__(self, cache_dir=None, cancel=None, log=print):
        self.cache = cache_dir or default_cache_dir()
        os.makedirs(self.cache, exist_ok=True)
        self.cancel = cancel or threading.Event()
        self.log = log
        self.local = threading.local()

    def session(self):
        s = getattr(self.local, 's', None)
        if s is None:
            s = self.local.s = requests.Session()
            s.headers['User-Agent'] = USER_AGENT
        return s

    def check(self):
        if self.cancel.is_set():
            raise Cancelled()

    def _path(self, key):
        h = hashlib.sha1(key.encode()).hexdigest()
        d = os.path.join(self.cache, h[:2])
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, h)

    def get(self, url, params=None, binary=True, tries=6, headers=None, method='GET', data=None,
            ok404=False, timeout=120, cache=True):
        """Télécharge (avec cache). binary=True refuse une réponse XML (erreur WMS).
        ok404=True : renvoie None si la ressource n'existe pas (ex. tuile d'océan)."""
        self.check()
        key = json.dumps([url, params, headers, data], sort_keys=True)
        p = self._path(key)
        if cache and os.path.exists(p):
            b = open(p, 'rb').read()
            return None if b == b'\0404' else b
        err = ''
        for t in range(tries):
            self.check()
            try:
                r = self.session().request(method, url, params=params, headers=headers, data=data, timeout=timeout)
                ct = r.headers.get('content-type', '')
                if ok404 and r.status_code in (403, 404):
                    if cache:
                        open(p, 'wb').write(b'\0404')
                    return None
                if r.status_code in (200, 206) and ('xml' not in ct or not binary):
                    if cache:
                        tmp = p + '.tmp%d' % threading.get_ident()
                        open(tmp, 'wb').write(r.content)
                        os.replace(tmp, p)
                    return r.content
                err = f'{r.status_code} {ct} {r.text[:200]}'
            except requests.RequestException as e:
                err = str(e)
            for _ in range(int((2 + 3 * t) * 4)):
                self.check()
                time.sleep(0.25)
        raise RuntimeError(f'Téléchargement impossible ({url}) : {err}')

    def wms(self, layer, fmt, lat_min, lon_min, lat_max, lon_max, w, h):
        return self.get(WMS, dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS=layer, STYLES='',
                                  CRS='EPSG:4326', BBOX=f'{lat_min:.6f},{lon_min:.6f},{lat_max:.6f},{lon_max:.6f}',
                                  WIDTH=str(w), HEIGHT=str(h), FORMAT=fmt))

    def wfs_all(self, typename, lon_min, lat_min, lon_max, lat_max, props=None):
        out, start = [], 0
        while True:
            params = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES=typename,
                          COUNT='5000', STARTINDEX=str(start), OUTPUTFORMAT='application/json', SRSNAME='EPSG:4326',
                          BBOX=f'{lon_min:.6f},{lat_min:.6f},{lon_max:.6f},{lat_max:.6f},EPSG:4326')
            if props:
                params['PROPERTYNAME'] = props
            d = json.loads(self.get(WFS, params, binary=False))
            f = d.get('features', [])
            out += f
            if len(f) < 5000:
                return out
            start += 5000
