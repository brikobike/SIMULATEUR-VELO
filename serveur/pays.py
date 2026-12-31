# Pays d'une adresse IP, trouvé ici même : ni service extérieur, ni adresse gardée (seules les deux lettres du pays ressortent).
# pays-ip.bin et pays.json sont fabriqués par outils/pays.cjs. Adresse inconnue, ou fichier absent : '??'.
import bisect, html, ipaddress, json, mmap, os, struct
from urllib.parse import quote

ICI = os.path.dirname(os.path.abspath(__file__))
INCONNU = '??'
_table = _noms = None


class _Debuts:
    """Suite triée lue dans le fichier, sans la charger en mémoire (pour bisect)."""
    def __init__(self, m, debut, n, taille):
        self.m, self.debut, self.n, self.taille = m, debut, n, taille

    def __len__(self):
        return self.n

    def __getitem__(self, i):
        p = self.debut + i * self.taille
        return int.from_bytes(self.m[p:p + self.taille], 'big')


def _ouvrir():
    global _table
    if _table is None:
        try:
            with open(os.path.join(ICI, 'pays-ip.bin'), 'rb') as f:
                m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
            if m[:8] != b'BRPAYS1\n':
                raise ValueError('format')
            n4, n6 = struct.unpack('>II', m[8:16])
            d6 = 528 + n4 * 5
            _table = (m, {4: (_Debuts(m, 528, n4, 4), 528 + n4 * 4), 6: (_Debuts(m, d6, n6, 6), d6 + n6 * 6)})
        except (OSError, ValueError, struct.error):
            _table = ()
    return _table


def de_ip(ip):
    T = _ouvrir()
    try:
        a = ipaddress.ip_address(str(ip or '').strip().strip('[]'))
    except ValueError:
        return INCONNU
    a = getattr(a, 'ipv4_mapped', None) or a
    if not T or not a.is_global:
        return INCONNU
    m, V = T
    debuts, suite = V[a.version]
    i = bisect.bisect_right(debuts, int(a) >> (80 if a.version == 6 else 0)) - 1
    if i < 0:
        return INCONNU
    c = m[suite + i]
    return m[16 + 2 * c:18 + 2 * c].decode('ascii')


def _liste():
    global _noms
    if _noms is None:
        try:
            with open(os.path.join(ICI, 'pays.json'), encoding='utf-8') as f:
                _noms = json.load(f)
        except (OSError, ValueError):
            _noms = {}
    return _noms


def nom(cc):
    return (_liste().get(cc) or ['Pays inconnu' if cc == INCONNU else cc])[0]


def drapeau(cc):
    """Petit drapeau (image de fond : voir styles). Windows n'affiche pas les drapeaux en émoji."""
    return f'<i class="fl fl-{html.escape(cc)}" aria-hidden="true"></i>' if (_liste().get(cc) or ['', ''])[1] else '<i class="fl" aria-hidden="true"></i>'


def styles(codes):
    return ''.join(f'.fl-{c}{{background-image:url("data:image/svg+xml,{quote(_liste()[c][1])}")}}' for c in sorted(set(codes)) if (_liste().get(c) or ['', ''])[1])
