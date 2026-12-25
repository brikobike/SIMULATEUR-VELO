# Remplace dans rider2.bin (homme) la tenue par la tenue d'origine SANS « briko-bike.com » peint : l'inscription du dos est dessinée
# par l'appli (logoOn, riderbody.js), pour toutes les tenues, à la hauteur réglée par DOS_Y.
# Usage : python3 tenue_sans_texte.py homme.glb rider2.bin sortie.bin   (à relancer si rider2.bin est refait)
import sys, io, json, os, re, struct
from PIL import Image
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
SRC, IN, OUT = sys.argv[1:4]
s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_rider_glb.py')).read()
KEY = bytes(a ^ b for a, b in zip(*[bytes.fromhex(h) for h in re.findall(r"fromhex\('([0-9a-f]{64})'\)", s)]))
d = open(IN, 'rb').read(); d = AESGCM(KEY).decrypt(d[8:20], d[20:], None); L = struct.unpack('<I', d[8:12])[0]; meta, buf = json.loads(d[12:12 + L]), bytearray(d[12 + L:])
f = open(SRC, 'rb').read(); n = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + n])
m = next(m for m in j['materials'] if m['name'] == 'CLOTHING'); bv = j['bufferViews'][j['images'][j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']]
o = 28 + n + bv.get('byteOffset', 0); im = Image.open(io.BytesIO(f[o:o + bv['byteLength']])).convert('RGB').resize((2048, 2048), Image.LANCZOS)
b = io.BytesIO(); im.save(b, 'WEBP', quality=82, method=6); e = next(e for e in meta['mats'] if e['name'] == 'CLOTHING')
if 'nu' in e: assert e['nu'] == len(meta['tex']) - 1; o, n = meta['tex'].pop(); del buf[o:]; del e['nu']   # 11.98 : texture ajoutée en double
o, n = meta['tex'][e['map']]; q = -(-n // 4) * 4; w = b.getvalue(); w += bytes(-len(w) % 4)   # nouvelle image à la place de l'ancienne, la suite est décalée
buf[o:o + q] = w; meta['tex'] = [[p + (len(w) - q if p > o else 0), len(b.getvalue()) if i == e['map'] else k] for i, (p, k) in enumerate(meta['tex'])]
mj = json.dumps(meta, separators=(',', ':')).encode(); nonce = os.urandom(12)
open(OUT, 'wb').write(b'BRRIDER2' + nonce + AESGCM(KEY).encrypt(nonce, b'BRRIDER1' + struct.pack('<I', len(mj)) + mj + bytes(buf), None)); print(os.path.getsize(IN) // 1024, '->', os.path.getsize(OUT) // 1024, 'Ko')
