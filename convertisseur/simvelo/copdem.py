# Relief mondial de repli : Copernicus DEM GLO-30 (30 m), COG publics sur AWS.
# Lecture par morceaux (requêtes HTTP Range) : seules les tuiles 1024x1024 utiles sont téléchargées.
# © DLR e.V. 2010-2014 et © Airbus Defence and Space GmbH 2014-2018, fourni dans le cadre du programme
# Copernicus (licence d'utilisation libre).
import threading
import numpy as np
from .tiffio import Tiff

BASE = 'https://copernicus-dem-30m.s3.amazonaws.com'


def tile_name(lat, lon):
    ns = 'N' if lat >= 0 else 'S'
    ew = 'E' if lon >= 0 else 'W'
    n = f'Copernicus_DSM_COG_10_{ns}{abs(lat):02d}_00_{ew}{abs(lon):03d}_00_DEM'
    return f'{BASE}/{n}/{n}.tif'


class CopTile:
    """Une tuile de 1°x1° (fichier COG) et ses niveaux de réduction."""
    VIDE = 0.0                 # valeur hors fichier (océan)

    def __init__(self, net, lat, lon):
        self.net, self.lat, self.lon = net, lat, lon
        self.url = self.adresse()
        self.cache = {}
        self.lock = threading.Lock()
        head = self._range(0, 65536)
        if head is None:
            self.levels = None  # océan : pas de fichier
            return
        self.tiff = Tiff(self._range, head)
        self.levels = self.tiff.levels

    def adresse(self):
        return tile_name(self.lat, self.lon)

    def pixels(self, lat, lon, lv):
        """Position (colonne, ligne) dans un niveau, centre du premier pixel = 0."""
        return (lon - self.lon) * lv.w - 0.5, (self.lat + 1 - lat) * lv.h - 0.5

    def _range(self, a, n):
        return self.net.get(self.url, headers={'Range': f'bytes={a}-{a + n - 1}'}, ok404=True)

    def _block(self, li, tx, ty):
        key = (li, tx, ty)
        with self.lock:
            if key in self.cache:
                return self.cache[key]
        a = self.tiff.block(li, tx, ty)
        with self.lock:
            if len(self.cache) > 24:
                self.cache.pop(next(iter(self.cache)))
            self.cache[key] = a
        return a

    def sample(self, lat, lon, level=0):
        """Altitude (bilinéaire) pour des tableaux lat/lon tous dans cette tuile."""
        if self.levels is None:
            return np.full(lat.shape, self.VIDE, np.float32)
        level = min(level, len(self.levels) - 1)
        lv = self.levels[level]
        u, v = self.pixels(lat, lon, lv)
        u = np.clip(u, 0, lv.w - 1.001)
        v = np.clip(v, 0, lv.h - 1.001)
        i0 = np.floor(u).astype(int); j0 = np.floor(v).astype(int)
        fu = u - i0; fv = v - j0
        out = np.zeros(lat.shape, np.float64)
        for di, dj, w in ((0, 0, (1 - fu) * (1 - fv)), (1, 0, fu * (1 - fv)), (0, 1, (1 - fu) * fv), (1, 1, fu * fv)):
            ii = np.minimum(i0 + di, lv.w - 1); jj = np.minimum(j0 + dj, lv.h - 1)
            vals = np.zeros(lat.shape, np.float64)
            tx = ii // lv.tw; ty = jj // lv.th
            for key in set(zip(tx.ravel().tolist(), ty.ravel().tolist())):
                m = (tx == key[0]) & (ty == key[1])
                blk = self._block(level, key[0], key[1])
                vals[m] = blk[jj[m] - key[1] * lv.th, ii[m] - key[0] * lv.tw]
            out += vals * w
        return out.astype(np.float32)


class CopDEM:
    TUILE = CopTile

    def __init__(self, net):
        self.net = net
        self.tiles = {}
        self.lock = threading.Lock()
        self.used = False

    def tile(self, la, lo):
        with self.lock:
            t = self.tiles.get((la, lo))
            if t is None:
                t = self.tiles[(la, lo)] = [threading.Lock(), None]
        with t[0]:
            if t[1] is None:
                t[1] = self.TUILE(self.net, la, lo)
        return t[1]

    def sample(self, lat, lon, level=0):
        """lat, lon : tableaux numpy (même forme). Renvoie l'altitude (m) ; 0 sur l'océan."""
        self.used = True
        lat = np.asarray(lat, np.float64); lon = np.asarray(lon, np.float64)
        out = np.zeros(lat.shape, np.float32)
        tla = np.floor(lat).astype(int); tlo = np.floor(lon).astype(int)
        for key in set(zip(tla.ravel().tolist(), tlo.ravel().tolist())):
            m = (tla == key[0]) & (tlo == key[1])
            out[m] = self.tile(*key).sample(lat[m], lon[m], level)
        return out
