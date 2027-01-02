# Accès réseau avec cache disque, nouvelles tentatives et annulation.
import hashlib, json, os, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
import requests

USER_AGENT = 'SimulateurVelo-Convertisseur/1.0'
WMS = 'https://data.geopf.fr/wms-r'
WMTS = 'https://data.geopf.fr/wmts'
WFS = 'https://data.geopf.fr/wfs/ows'
ALTI = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json'


class Cancelled(Exception):
    pass


class Injoignable(RuntimeError):
    """Serveur en panne, trop lent ou Internet coupé : la même demande peut réussir plus tard."""


def default_cache_dir():
    if sys.platform == 'win32':
        base = os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')
        return os.path.join(base, 'SimulateurVelo', 'cache')
    if sys.platform == 'darwin':
        return os.path.join(os.path.expanduser('~'), 'Library', 'Application Support', 'SimulateurVelo', 'cache')
    return os.path.join(os.path.expanduser('~'), '.cache', 'simulateur-velo')


class Net:
    def __init__(self, cache_dir=None, cancel=None, log=print):
        self.cache = cache_dir or default_cache_dir()
        os.makedirs(self.cache, exist_ok=True)
        self.cancel = cancel or threading.Event()
        self.stop = threading.Event()   # échec d'une étape : arrête ses autres téléchargements, sans annuler la conversion
        self.log = log
        self.local = threading.local()
        # santé des serveurs : échecs de suite par hôte, début de panne, dernier essai pendant la panne
        self.hlock = threading.Lock()
        self.hfail = {}
        self.hdown = {}
        self.hprobe = {}
        self.hrates = {}           # essais ratés pendant la panne en cours
        self.pace = {}             # hôte -> [intervalle entre requêtes (s), prochaine requête, pause jusqu'à]
        self.plog = {}
        self.pool = None           # fils de téléchargement (voir ouvrir / plusieurs)
        self.places = {}           # serveur -> demandes en même temps
        self.encours = {}          # fichier du cache -> [verrou, nombre de demandeurs]

    # cadence de départ par serveur (requêtes par seconde, tous fils confondus) ; s'adapte ensuite tout seul
    # (l'IGN limite ses objets à 30 par seconde et ses altitudes à 5, par adresse ; on reste nettement en dessous)
    RATE0 = {'data.geopf.fr': 8.0, 'data.geopf.fr/wmts': 30.0, 'data.geopf.fr/wfs': 15.0, 'data.geopf.fr/altimetrie': 4.0}
    SIMULT = {'data.geopf.fr/wmts': 16}     # demandes en même temps vers un service
    SIMULT0 = 6
    MIN_INTERVAL = 0.05
    MAX_INTERVAL = 4.0

    def ouvrir(self, fils):
        """Fils de téléchargement de plusieurs(). Sans eux, les demandes se font l'une après l'autre."""
        self.pool = ThreadPoolExecutor(fils)

    def fermer(self):
        p, self.pool = self.pool, None
        if p: p.shutdown(wait=True, cancel_futures=True)

    def plusieurs(self, fn, items):
        """[fn(x)] avec les téléchargements en même temps. fn ne doit faire que des demandes (jamais plusieurs(), sinon blocage)."""
        items = list(items)
        if self.pool is None or len(items) < 2:
            return [fn(x) for x in items]
        futs = [self.pool.submit(fn, x) for x in items]
        try:
            return [f.result() for f in futs]
        except BaseException:
            for f in futs: f.cancel()
            raise

    @staticmethod
    def service(url):
        """Serveur, et service pour l'IGN : ses images peuvent être en panne alors que ses carreaux répondent."""
        u = urlsplit(url)
        return u.netloc + '/' + u.path.split('/')[1] if u.netloc == 'data.geopf.fr' else u.netloc

    def _rate0(self, host):
        return self.RATE0.get(host) or self.RATE0.get(host.split('/')[0])

    def _prendre(self, verrou):
        while not verrou.acquire(timeout=0.3):
            self.check()

    def _place(self, host):
        with self.hlock:
            s = self.places.get(host)
            if s is None:
                s = self.places[host] = threading.BoundedSemaphore(self.SIMULT.get(host, self.SIMULT0))
        return s

    def _pace_wait(self, host):
        """Espace les requêtes vers un serveur et respecte ses demandes de pause (429 / Retry-After)."""
        while True:
            self.check()
            with self.hlock:
                pc = self.pace.get(host)
                if pc is None:
                    r0 = self._rate0(host)
                    pc = self.pace[host] = [1.0 / r0 if r0 else 0.0, 0.0, 0.0]
                now = time.time()
                w = max(pc[1], pc[2]) - now
                if w <= 0:
                    pc[1] = now + pc[0]
                    return
            time.sleep(min(w, 0.5))

    def _pace_slow(self, host, retry_after, status):
        with self.hlock:
            pc = self.pace.setdefault(host, [0.0, 0.0, 0.0])
            now = time.time()
            pc[0] = min(self.MAX_INTERVAL, max(pc[0] * 2, 0.25))
            pc[2] = max(pc[2], now + retry_after)
            if now - self.plog.get(host, 0) > 60:
                self.plog[host] = now
                self.log(f'Le serveur {host} demande de ralentir ({status}) : pause de {retry_after:.0f} s, '
                         f'puis {1 / pc[0]:.1f} requête(s) par seconde. La conversion continue, plus lentement.')

    def _pace_ok(self, host):
        with self.hlock:
            pc = self.pace.get(host)
            if pc and pc[0] > 0:
                r0 = self._rate0(host)
                pc[0] = max(1.0 / r0 if r0 else self.MIN_INTERVAL, pc[0] * 0.97)

    OUTAGE_FAILS = 10          # échecs de suite (tous fils confondus) = serveur en panne
    OUTAGE_PROBE = 120         # pendant une panne : un seul essai à la fois, après 5 s, 10 s, 20 s… puis toutes les 2 min
    OUTAGE_ESSAIS = 30         # après 30 essais ratés (environ 1 h) : erreur claire, sans attendre ; on compte les essais et non
                               # l'heure, car le PC a pu dormir. Un essai toutes les 2 min continue : le serveur peut revenir.

    def _wait_host(self, host, attendre=True):
        """Pendant une panne d'un serveur, les fils attendent au lieu d'enchaîner les délais d'attente ;
        un seul fil réessaie de temps en temps. Lève une erreur claire si la panne dure trop."""
        while True:
            self.check()
            with self.hlock:
                t0 = self.hdown.get(host)
                if t0 is None:
                    return
                now = time.time()
                if not attendre and now - self.hprobe.get(host, 0) < self.OUTAGE_PROBE:
                    raise Injoignable(f'Le serveur {host} ne répond pas en ce moment.')
                if now - self.hprobe.get(host, 0) >= min(self.OUTAGE_PROBE, 5 * 2 ** min(self.hrates.get(host, 0), 6)):
                    self.hprobe[host] = now
                    return
                if self.hrates.get(host, 0) >= self.OUTAGE_ESSAIS:
                    raise Injoignable(f'Le serveur {host} ne répond plus depuis environ une heure. '
                                      'Ce qui est fait est gardé : relancez la conversion plus tard, elle reprendra où elle s\'est arrêtée.')
            time.sleep(1)

    def _host_result(self, host, ok, debut=None):
        with self.hlock:
            if ok:
                if host in self.hdown:
                    self.log(f'Le serveur {host} répond de nouveau, la conversion continue.')
                self.hfail[host] = 0; self.hdown.pop(host, None); self.hrates.pop(host, None)
                return
            n = self.hfail[host] = self.hfail.get(host, 0) + 1
            if host in self.hdown and (debut is None or debut >= self.hdown[host]):     # pas celles parties avant la panne
                self.hrates[host] = self.hrates.get(host, 0) + 1
            if n >= self.OUTAGE_FAILS and host not in self.hdown:
                self.hdown[host] = self.hprobe[host] = time.time()
                self.log(f'Le serveur {host} ne répond plus. Nouveaux essais de plus en plus espacés (pendant 1 h au plus).')

    def session(self):
        s = getattr(self.local, 's', None)
        if s is None:
            s = self.local.s = requests.Session()
            s.headers['User-Agent'] = USER_AGENT
        return s

    DUREE_MAX = 300            # durée totale d'une demande (s) : « timeout » ne limite que l'attente entre deux morceaux de réponse

    def _demande(self, method, url, timeout, **k):
        """Demande faite dans un fil à part : « Annuler » agit tout de suite, et une demande qui n'en finit pas
        (réponse au compte-gouttes, connexion perdue pendant une mise en veille) est abandonnée puis réessayée."""
        s, res, fini = self.session(), {}, threading.Event()

        def faire():
            try:
                res['r'] = s.request(method, url, timeout=timeout, **k)
            except BaseException as e:
                res['e'] = e
            fini.set()
        threading.Thread(target=faire, daemon=True).start()
        lecture = timeout[1] if isinstance(timeout, tuple) else timeout
        maxi = max(self.DUREE_MAX, 3 * lecture)
        fin = time.monotonic() + maxi
        while not fini.wait(0.2):
            if self.cancel.is_set() or self.stop.is_set() or time.monotonic() > fin:
                self.local.s = None      # cette connexion reste au fil abandonné, la prochaine demande en ouvre une neuve
                self.check()
                raise requests.Timeout(f'pas de réponse complète en {maxi:.0f} s, demande abandonnée')
        if 'e' in res:
            raise res['e']
        return res['r']

    def check(self):
        if self.cancel.is_set() or self.stop.is_set():
            raise Cancelled()

    def _path(self, key):
        h = hashlib.sha1(key.encode()).hexdigest()
        d = os.path.join(self.cache, h[:2])
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, h)

    @staticmethod
    def _read_cache(p):
        """Lit un fichier du cache ; sous Windows il peut être bloqué un instant (antivirus, autre fil)."""
        for k in range(5):
            try:
                with open(p, 'rb') as f:
                    return f.read()
            except FileNotFoundError:
                return None
            except OSError:
                time.sleep(0.1 * (k + 1))
        return None   # on retélécharge plutôt que d'échouer

    @staticmethod
    def _store(p, data):
        """Écrit dans le cache sans jamais faire échouer la conversion : sous Windows, le remplacement
        d'un fichier ouvert par un autre fil ou par l'antivirus est refusé (WinError 5) ; le cache n'est
        qu'une aide, la donnée téléchargée est de toute façon utilisée."""
        tmp = p + '.tmp%d' % threading.get_ident()
        try:
            with open(tmp, 'wb') as f:
                f.write(data)
        except OSError:
            return
        for k in range(8):
            try:
                os.replace(tmp, p)
                return
            except OSError:
                if os.path.exists(p):   # un autre fil a déjà écrit la même donnée
                    break
                time.sleep(0.1 * (k + 1))
        try:
            os.remove(tmp)
        except OSError:
            pass

    def get(self, url, params=None, binary=True, tries=6, headers=None, method='GET', data=None,
            ok404=False, timeout=(15, 60), cache=True, attendre=True):
        """Télécharge (avec cache). binary=True refuse une réponse XML (erreur WMS).
        ok404=True : renvoie None si la ressource n'existe pas (ex. tuile d'océan) ; ou la liste des codes qui le disent.
        attendre=False : si le serveur est en panne, échoue tout de suite (il y a une autre source)."""
        self.check()
        if ok404 is True: ok404 = (403, 404)
        key = json.dumps([url, params, headers, data], sort_keys=True)
        p = self._path(key)
        if cache and os.path.exists(p):
            b = self._read_cache(p)
            if b is not None:
                return None if b == b'\0404' else b
        if not cache:
            return self._telecharger(p, url, params, binary, tries, headers, method, data, ok404, timeout, cache, attendre)
        # deux fils veulent souvent le même carreau : le second attend le premier au lieu de le redemander
        with self.hlock:
            v = self.encours.setdefault(p, [threading.Lock(), 0]); v[1] += 1
        try:
            self._prendre(v[0])
            try:
                if os.path.exists(p):
                    b = self._read_cache(p)
                    if b is not None:
                        return None if b == b'\0404' else b
                return self._telecharger(p, url, params, binary, tries, headers, method, data, ok404, timeout, cache, attendre)
            finally:
                v[0].release()
        finally:
            with self.hlock:
                v[1] -= 1
                if not v[1]: self.encours.pop(p, None)

    def _telecharger(self, p, url, params, binary, tries, headers, method, data, ok404, timeout, cache, attendre):
        err = ''
        host = self.service(url)
        place = self._place(host)
        t = busy = 0
        passager = dit = False
        while t < tries:
            self.check()
            self._wait_host(host, attendre)
            try:
                self._prendre(place)
                try:
                    self._pace_wait(host)
                    debut = time.time()
                    r = self._demande(method, url, timeout, params=params, headers=headers, data=data)
                finally:
                    place.release()
                ct = r.headers.get('content-type', '')
                if r.status_code in (429, 503) and busy < (40 if attendre else 4):
                    # serveur saturé : il demande d'attendre. Ce n'est pas une panne, on ne compte pas l'essai.
                    busy += 1
                    try:
                        ra = float(r.headers.get('Retry-After') or 0)
                    except ValueError:
                        ra = 0
                    self._pace_slow(host, max(ra, min(120, 5 * 2 ** min(busy - 1, 5))), r.status_code)
                    continue
                if r.status_code < 500:
                    self._host_result(host, True)
                if r.status_code in (200, 206):
                    self._pace_ok(host)
                if ok404 and r.status_code in ok404:
                    if cache:
                        self._store(p, b'\0404')
                    return None
                if r.status_code in (200, 206) and ('xml' not in ct or not binary):
                    if cache:
                        self._store(p, r.content)
                    return r.content
                err = f'{r.status_code} {r.reason or ""}'.strip()
                if 'xml' in ct or 'json' in ct:
                    import re
                    m = re.search(r'(?:ExceptionText|ServiceException[^>]*)>([^<]{1,160})', r.text) or re.search(r'"(?:message|erreur)"\s*:\s*"([^"]{1,160})', r.text)
                    if m: err += ' : ' + m.group(1).strip()
            except requests.RequestException as e:
                err = type(e).__name__ + ' : ' + str(e)[:120]
            passager = not err.startswith('4') or err.startswith('429')
            if passager:
                self._host_result(host, False, debut)
                if host in self.hdown:
                    continue        # panne générale : c'est _wait_host qui décide d'attendre ou d'abandonner
            if t == 1 and not dit:
                dit = True
                self.log(f'Serveur lent ({host}) : nouvel essai… ({err[:100]})')
            for _ in range(int((2 + 3 * t) * 4)):
                self.check()
                time.sleep(0.25)
            t += 1
        raise (Injoignable if passager else RuntimeError)(f'Téléchargement impossible ({url}) : {err}')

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
