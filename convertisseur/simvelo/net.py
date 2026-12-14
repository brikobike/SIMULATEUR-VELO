# Accès réseau avec cache disque, nouvelles tentatives et annulation.
import hashlib, json, os, sys, threading, time
from urllib.parse import urlsplit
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
        # santé des serveurs : échecs de suite par hôte, début de panne, dernier essai pendant la panne
        self.hlock = threading.Lock()
        self.hfail = {}
        self.hdown = {}
        self.hprobe = {}

    OUTAGE_FAILS = 10          # échecs de suite (tous fils confondus) = serveur en panne
    OUTAGE_PROBE = 120         # pendant une panne : un seul essai toutes les 2 min
    OUTAGE_MAX = 3600          # au-delà d'1 h de panne : arrêt avec un message clair

    def _wait_host(self, host):
        """Pendant une panne d'un serveur, les fils attendent au lieu d'enchaîner les délais d'attente ;
        un seul fil réessaie de temps en temps. Lève une erreur claire si la panne dure trop."""
        while True:
            self.check()
            with self.hlock:
                t0 = self.hdown.get(host)
                if t0 is None:
                    return
                now = time.time()
                if now - t0 > self.OUTAGE_MAX:
                    raise RuntimeError(f'Le serveur {host} ne répond plus depuis plus d\'une heure. '
                                       'Ce qui est fait est gardé : relancez la conversion plus tard, elle reprendra où elle s\'est arrêtée.')
                if now - self.hprobe.get(host, 0) >= self.OUTAGE_PROBE:
                    self.hprobe[host] = now
                    return
            time.sleep(1)

    def _host_result(self, host, ok):
        with self.hlock:
            if ok:
                if host in self.hdown:
                    self.log(f'Le serveur {host} répond de nouveau, la conversion continue.')
                self.hfail[host] = 0; self.hdown.pop(host, None)
                return
            n = self.hfail[host] = self.hfail.get(host, 0) + 1
            if n >= self.OUTAGE_FAILS and host not in self.hdown:
                self.hdown[host] = self.hprobe[host] = time.time()
                self.log(f'Le serveur {host} ne répond plus. Nouvel essai toutes les 2 minutes (pendant 1 h au plus).')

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
            ok404=False, timeout=(15, 60), cache=True):
        """Télécharge (avec cache). binary=True refuse une réponse XML (erreur WMS).
        ok404=True : renvoie None si la ressource n'existe pas (ex. tuile d'océan)."""
        self.check()
        key = json.dumps([url, params, headers, data], sort_keys=True)
        p = self._path(key)
        if cache and os.path.exists(p):
            b = open(p, 'rb').read()
            return None if b == b'\0404' else b
        err = ''
        host = urlsplit(url).netloc
        for t in range(tries):
            self.check()
            self._wait_host(host)
            try:
                r = self.session().request(method, url, params=params, headers=headers, data=data, timeout=timeout)
                ct = r.headers.get('content-type', '')
                if r.status_code < 500 and r.status_code != 429:
                    self._host_result(host, True)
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
            if not err.startswith('4') or err.startswith('429'):
                self._host_result(host, False)
            if t == 1:
                self.log(f'Serveur lent ({host}) : nouvel essai… ({err[:80]})')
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
            if start and f and out and f[0].get('id') is not None and f[0].get('id') == out[start - 5000].get('id'):
                return out   # le serveur renvoie toujours la même page : on s'arrête
            out += f
            if len(f) < 5000 or start >= 100000:
                return out
            start += 5000
