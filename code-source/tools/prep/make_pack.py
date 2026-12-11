# Assemble un « pack de parcours » .simvelo (voir FORMAT-PACK.md).
# usage : python3 make_pack.py route.json terrain.bin [ortho.bin|-] sortie.simvelo ["Nom affiché"]
#   route.json  : {"name": ..., "pts": [[lat, lon, alt], ...]} (sortie terrain.bin.route.json de build.py)
#   terrain.bin : sortie de build.py (gzip) ; ortho.bin : sortie de ortho.py (facultatif, « - » pour aucun)
import sys, json, struct

route = json.load(open(sys.argv[1], encoding='utf-8'))
terrain = open(sys.argv[2], 'rb').read()
ortho = open(sys.argv[3], 'rb').read() if sys.argv[3] != '-' else None
name = sys.argv[5] if len(sys.argv) > 5 else route.get('name', 'Parcours')
assert terrain[:2] == b'\x1f\x8b', 'terrain.bin doit être compressé gzip (sortie de build.py)'

def build(offsets):
    secs = {'terrain': {'offset': offsets[0], 'length': len(terrain)}}
    if ortho: secs['ortho'] = {'offset': offsets[1], 'length': len(ortho)}
    h = json.dumps({'version': 1, 'name': name, 'route': route, 'sections': secs,
                    'source': 'IGN Géoplateforme : RGE ALTI, BD ORTHO, BD TOPO (licence ouverte Etalab 2.0)'},
                   ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    return h

# l'en-tête contient les positions des sections, qui dépendent de sa propre longueur : on itère
off = [0, 0]
for _ in range(5):
    h = build(off)
    start = 8 + 4 + len(h); start += (-start) % 4
    new = [start, start + len(terrain) + ((-len(terrain)) % 4)]
    if new == off: break
    off = new
h = build(off)
with open(sys.argv[4], 'wb') as f:
    f.write(b'SIMVELO1'); f.write(struct.pack('<I', len(h))); f.write(h)
    f.write(b'\0' * (off[0] - f.tell()))
    f.write(terrain)
    if ortho: f.write(b'\0' * (off[1] - f.tell())); f.write(ortho)
print('pack écrit :', sys.argv[4], '%.1f Mo' % ((off[1] + len(ortho) if ortho else off[0] + len(terrain)) / 1e6))
