# Lecture minimale de GeoTIFF (tuilé ou en bandes), flottant 32 bits, une bande.
# Compressions : aucune, LZW, Deflate ; prédicteurs 1 et 3. Lecture à la demande par une fonction fetch(offset, n).
import struct, zlib
import numpy as np


def lzw_decode(data):
    """Décodeur LZW au format TIFF (MSB d'abord, changement de taille anticipé)."""
    out = bytearray()
    table = [bytes([i]) for i in range(256)] + [b'', b'']
    bits, pos, nbits = 0, 0, 9
    acc = 0
    prev = None
    n = len(data) * 8
    while pos + nbits <= n:
        # lecture de nbits bits
        byte_i = pos >> 3
        chunk = int.from_bytes(data[byte_i:byte_i + 4].ljust(4, b'\0'), 'big')
        code = (chunk >> (32 - (pos & 7) - nbits)) & ((1 << nbits) - 1)
        pos += nbits
        if code == 256:  # remise à zéro
            table = table[:258]; nbits = 9; prev = None
            continue
        if code == 257:
            break
        if code < len(table):
            entry = table[code]
            if prev is not None:
                table.append(prev + entry[:1])
        else:
            entry = prev + prev[:1]
            table.append(entry)
        out += entry
        prev = entry
        if len(table) + 1 >= (1 << nbits) and nbits < 12:
            nbits += 1
    return bytes(out)


class Level:
    pass


class Tiff:
    def __init__(self, fetch, head=None):
        self.fetch = fetch
        self.head = head if head is not None else fetch(0, 65536)
        assert self.head[:4] == b'II*\0', 'TIFF inattendu'
        off = struct.unpack_from('<I', self.head, 4)[0]
        self.levels = []
        while off:
            lv, off = self._ifd(off)
            self.levels.append(lv)

    @classmethod
    def from_bytes(cls, b):
        return cls(lambda a, n: b[a:a + n], b)

    def _bytes(self, a, n):
        if a + n <= len(self.head):
            return self.head[a:a + n]
        return self.fetch(a, n)

    def _ifd(self, off):
        n = struct.unpack_from('<H', self._bytes(off, 2))[0]
        raw = self._bytes(off + 2, n * 12 + 4)
        tags = {}
        sizes = {1: 1, 2: 1, 3: 2, 4: 4, 11: 4, 12: 8, 16: 8}
        fmts = {1: 'B', 3: 'H', 4: 'I', 11: 'f', 12: 'd', 16: 'Q'}
        for k in range(n):
            tag, typ, cnt = struct.unpack_from('<HHI', raw, k * 12)
            size = sizes.get(typ, 1) * cnt
            data = raw[k * 12 + 8:k * 12 + 8 + size] if size <= 4 else self._bytes(struct.unpack_from('<I', raw, k * 12 + 8)[0], size)
            if typ in fmts:
                tags[tag] = struct.unpack('<%d%s' % (cnt, fmts[typ]), data)
        nxt = struct.unpack_from('<I', raw, n * 12)[0]
        lv = Level()
        lv.w, lv.h = tags[256][0], tags[257][0]
        if 322 in tags:
            lv.tw, lv.th = tags[322][0], tags[323][0]
            lv.offs, lv.cnts = tags[324], tags[325]
        else:  # bandes
            lv.tw, lv.th = lv.w, tags.get(278, (lv.h,))[0]
            lv.offs, lv.cnts = tags[273], tags[279]
        lv.pred = tags.get(317, (1,))[0]
        lv.comp = tags.get(259, (1,))[0]
        lv.bps = tags.get(258, (32,))[0]
        lv.ntx = (lv.w + lv.tw - 1) // lv.tw
        lv.tie = tags.get(33922)
        lv.scale = tags.get(33550)
        return lv, nxt

    def block(self, li, tx, ty):
        lv = self.levels[li]
        k = ty * lv.ntx + tx
        raw = self._bytes(lv.offs[k], lv.cnts[k])
        if lv.comp in (8, 32946):
            raw = zlib.decompress(raw)
        elif lv.comp == 5:
            raw = lzw_decode(raw)
        elif lv.comp != 1:
            raise RuntimeError('compression TIFF non gérée : %d' % lv.comp)
        rows = len(raw) // (lv.tw * 4)
        b = np.frombuffer(raw[:rows * lv.tw * 4], np.uint8).reshape(rows, lv.tw * 4)
        if lv.pred == 3:
            b = np.cumsum(b, axis=1, dtype=np.uint8)
            b = b.reshape(rows, 4, lv.tw).transpose(0, 2, 1)[:, :, ::-1]
            a = np.ascontiguousarray(b).view('<f4').reshape(rows, lv.tw)
        else:
            a = b.view('<f4').reshape(rows, lv.tw)
        if rows < lv.th:
            a = np.vstack([a, np.full((lv.th - rows, lv.tw), np.nan, np.float32)])
        return a

    def read(self, li=0):
        lv = self.levels[li]
        out = np.zeros((lv.h, lv.w), np.float32)
        for ty in range((lv.h + lv.th - 1) // lv.th):
            for tx in range(lv.ntx):
                b = self.block(li, tx, ty)
                h = min(lv.th, lv.h - ty * lv.th); w = min(lv.tw, lv.w - tx * lv.tw)
                out[ty * lv.th:ty * lv.th + h, tx * lv.tw:tx * lv.tw + w] = b[:h, :w]
        return out
