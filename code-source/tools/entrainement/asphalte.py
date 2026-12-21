# Force tout le revêtement d'un pack en asphalte (parcours d'entraînement : pas de vibrations ni de Crr gravier)
import sys, json, struct
sys.path.insert(0, '/home/user/conv/convertisseur')
from simvelo import packcrypt as pc
src, dst = sys.argv[1], sys.argv[2]
b = pc.decrypt_pack(open(src, 'rb').read())
assert b[:8] == b'SIMVELO1'
n = struct.unpack('<I', b[8:12])[0]; h = json.loads(b[12:12 + n])
data = {k: b[v['offset']:v['offset'] + v['length']] for k, v in h['sections'].items()}
w = max([s[2] for s in h.get('surface', []) if len(s) > 2] or [6.0])
h['surface'] = [[0, 0, w]]
order = list(data)
off = {k: 0 for k in order}
for _ in range(6):
    h['sections'] = {k: {'offset': off[k], 'length': len(data[k])} for k in order}
    hb = json.dumps(h, ensure_ascii=False, separators=(',', ':')).encode()
    pos = 12 + len(hb); new = {}
    for k in order:
        pos += (-pos) % 4; new[k] = pos; pos += len(data[k])
    if new == off: break
    off = new
out = bytearray(b'SIMVELO1' + struct.pack('<I', len(hb)) + hb)
for k in order:
    out += b'\0' * (off[k] - len(out)); out += data[k]
open(dst, 'wb').write(pc.encrypt_pack(bytes(out)))
print(dst, len(out), 'surface', h['surface'])
