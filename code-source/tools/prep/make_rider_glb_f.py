# Prépare la cycliste femme achetée (« GODOT+RIG 2.glb », même artiste et même squelette que l'homme) pour le simulateur.
# Le squelette du simulateur (os MakeHuman) est repris du fichier de l'homme (rider2.bin) puis recalé sur les articulations du modèle.
# Les textures communes aux deux modèles (chaussures, gants, lunettes) ne sont pas recopiées : renvoi [-1, n° chez l'homme].
# Le fichier d'origine ne doit JAMAIS être publié : seule la sortie, réduite et chiffrée, va dans l'appli.
# Usage : python3 make_rider_glb_f.py femme.glb homme.glb rider2.bin rider2f.bin   (numpy, pillow, cryptography)
import sys, io, json, struct, os, re, hashlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
SRC, SRCM, BINM, OUT = sys.argv[1:5]
_s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_rider_glb.py')).read()
KEY = bytes(a ^ b for a, b in zip(*[bytes.fromhex(h) for h in re.findall(r"fromhex\('([0-9a-f]{64})'\)", _s)]))
CT = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
class Glb:
    def __init__(s, path):
        f = s.f = open(path, 'rb').read(); L = struct.unpack('<I', f[12:16])[0]; s.j = json.loads(f[20:20 + L]); s.b0 = 28 + L
        sk = s.j['skins'][0]; s.names = [s.j['nodes'][k]['name'] for k in sk['joints']]
        ibm = s.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4)
        s.RJ = {n: np.linalg.inv(ibm[k].T)[:3, 3].astype(float) for k, n in enumerate(s.names)}
    def acc(s, i):
        a = s.j['accessors'][i]; bv = s.j['bufferViews'][a['bufferView']]; n = NC[a['type']]; dt = np.dtype(CT[a['componentType']])
        assert bv.get('byteStride') in (None, dt.itemsize * n)
        x = np.frombuffer(s.f, dt, count=a['count'] * n, offset=s.b0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0))
        return x.reshape(-1, n) if n > 1 else x
    def raw(s, tex):
        bv = s.j['bufferViews'][s.j['images'][s.j['textures'][tex]['source']]['bufferView']]
        o = s.b0 + bv.get('byteOffset', 0); return s.f[o:o + bv['byteLength']]
G, GM = Glb(SRC), Glb(SRCM); j = G.j
d = open(BINM, 'rb').read(); d = AESGCM(KEY).decrypt(d[8:20], d[20:], None); L = struct.unpack('<I', d[8:12])[0]; MM = json.loads(d[12:12 + L])
def marr(k): o, dt, sh = MM['layout'][k]; return np.frombuffer(d, dt, count=int(np.prod(sh)), offset=12 + L + o).reshape(sh).astype(float)
B, par = MM['bones'], MM['parent']; bi = {b: i for i, b in enumerate(B)}

# ---- squelette : articulations du modèle, os sans équivalent calés comme chez l'homme ----
OFF = np.array([0, 0.75, 0.0]); RJ = {k: v - OFF for k, v in G.RJ.items()}
Hp, Tp = np.zeros((len(B), 3)), marr('bt') - marr('bh')   # Tp : d'abord les longueurs d'os de l'homme (extrémités)
HIP = np.array([0.104, 0.862, 0.008]) - OFF   # vraie hanche (celle du rig est 12 cm trop haut) : même écart à l'entrejambe que chez l'homme
Hp[bi['root']] = [0, HIP[1] - 0.007, HIP[2] - 0.057]; Hp[bi['spine05']] = [0, HIP[1] + 0.005, HIP[2] + 0.011]
RMAP = {'Root': 'root', 'Hips': 'root', 'Spine': 'spine04', 'Chest': 'spine03', 'UpperChest': 'spine02', 'Neck': 'neck01', 'Head': 'head'}
mid = lambda a, b, t=0.5: a + (b - a) * t
for S, sd in (('L', 'Left'), ('R', 'Right')):
    q = lambda n: RJ[sd + n]
    for a, b in (('LowerArm', 'lowerarm01'), ('LowerArm_twist_01', 'lowerarm02'), ('Hand', 'wrist'), ('UpperArm', 'upperarm01'), ('UpperArm_twist_01', 'upperarm02'), ('UpperLeg', 'upperleg01'),
                 ('UpperLeg_twist_01', 'upperleg02'), ('LowerLeg', 'lowerleg01'), ('LowerLeg_twist_01', 'lowerleg02'), ('Foot', 'foot'), ('Toes', 'toe1-1'), ('Shoulder', 'clavicle')): RMAP[sd + a] = f'{b}.{S}'
    for fi, fn in ((2, 'Index'), (3, 'Middle'), (4, 'Ring'), (5, 'Little')):
        for k, pn in ((1, 'Proximal'), (2, 'Intermediate'), (3, 'Distal')): RMAP[sd + fn + pn] = f'finger{fi}-{k}.{S}'
    for k, pn in ((1, 'Metacarpal'), (2, 'Proximal'), (3, 'Distal')): RMAP[sd + 'Thumb' + pn] = f'finger1-{k}.{S}'
    for n, b in RMAP.items():
        if n.startswith(sd): Hp[bi[b]] = RJ[n]
    hip = HIP * [1 if S == 'L' else -1, 1, 1]
    Hp[bi['upperleg01.' + S]] = hip; Hp[bi['upperleg02.' + S]] = mid(hip, q('LowerLeg')); Hp[bi['pelvis.' + S]] = Hp[bi['root']]
    Hp[bi['shoulder01.' + S]] = mid(q('Shoulder'), q('UpperArm'), 0.7); Hp[bi['upperarm02.' + S]] = mid(q('UpperArm'), q('LowerArm'))
    for m in range(1, 5): Hp[bi[f'metacarpal{m}.{S}']] = q('Hand')
for b, n in (('spine04', 'Spine'), ('spine03', 'Chest'), ('spine02', 'UpperChest'), ('neck01', 'Neck'), ('head', 'Head')): Hp[bi[b]] = RJ[n]
Hp[bi['spine01']] = mid(RJ['UpperChest'], RJ['Neck']); Hp[bi['neck02']] = mid(RJ['Neck'], RJ['Head'], 1 / 3); Hp[bi['neck03']] = mid(RJ['Neck'], RJ['Head'], 2 / 3)
Tp += Hp   # extrémités sans enfant
def to(a, b): Tp[bi[a]] = Hp[bi[b]]
for a, b in zip(['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03'], ['spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head']): to(a, b)
for S in 'LR':
    ch = ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist']
    for a, b in list(zip(ch, ch[1:])) + [('pelvis', 'upperleg01'), ('upperleg01', 'upperleg02'), ('upperleg02', 'lowerleg01'), ('lowerleg01', 'lowerleg02'), ('lowerleg02', 'foot'), ('foot', 'toe1-1'), ('wrist', 'finger3-1')] + [(f'metacarpal{m}', f'finger{m + 1}-1') for m in range(1, 5)]: to(f'{a}.{S}', f'{b}.{S}')
    for fi in range(1, 6):
        h = [Hp[bi[f'finger{fi}-{k}.{S}']] for k in (1, 2, 3)]
        Tp[bi[f'finger{fi}-1.{S}']], Tp[bi[f'finger{fi}-2.{S}']], Tp[bi[f'finger{fi}-3.{S}']] = h[1], h[2], h[2] + (h[2] - h[1]) * 0.8

# ---- maillage ----
def islands(n, idx):
    p = np.arange(n)
    def fr(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for a, b, c in idx: p[fr(a)] = fr(b); p[fr(b)] = fr(c)
    r = np.array([fr(a) for a in range(n)]); return [np.nonzero(r == k)[0] for k in np.unique(r)]
pos, nrm, uv, si, sw, tag, idx, groups = [], [], [], [], [], [], [], []; mats = []; base = ni = 0; CL = None
def group(tri, name, src):
    global ni
    k = next((i for i, m in enumerate(mats) if m[0] == name), None)
    if k is None: mats.append((name, src)); k = len(mats) - 1
    groups.append([ni, tri.size, k]); idx.append((tri + base).ravel()); ni += tri.size
for me in j['meshes']:
    for q in me['primitives']:
        at = q['attributes']; name = j['materials'][q['material']]['name']
        X = G.acc(at['POSITION']).astype(float) - OFF; J, W = G.acc(at['JOINTS_0']), G.acc(at['WEIGHTS_0']).astype(float); T = G.acc(q['indices']).astype(int).reshape(-1, 3); n = len(X)
        y = X[:, 1] + OFF[1]
        rigid = np.full(n, me['name'] in ('HELMET', 'GLASSES')) | (me['name'] == 'HEAD') & ((y > 1.452) | (X[:, 2] < -0.10))   # tête et queue de cheval d'un bloc avec le casque
        D = np.zeros((n, len(B)))
        for c in range(4): np.add.at(D, (np.arange(n), np.array([bi[RMAP[k]] for k in G.names])[J[:, c]]), W[:, c])
        D[rigid] = 0; D[rigid, bi['head']] = 1
        I = np.argsort(-D, 1, kind='stable')[:, :4]; w = np.take_along_axis(D, I, 1); w = np.round(255 * w / w.sum(1, keepdims=True)); w[:, 0] += 255 - w.sum(1); I[w == 0] = 0
        tg = np.zeros(n, np.uint8)
        if name == 'CLOTHING':   # cuissard : 1 (la fermeture éclair, petits îlots, reste au maillot)
            for vs in islands(n, T):
                if len(vs) > 100 and y[vs].max() < 1.1: tg[vs] = 1
            CL = dict(pos=X, nrm=G.acc(at['NORMAL']).astype(float), uv=G.acc(at['TEXCOORD_0']).astype(float), idx=T, tag=tg)
        if name == 'BODY':   # peau : bras et jambes séparés (la veste et les gants d'hiver ne touchent que les bras)
            arm = y[T].mean(1) > 1.05; group(T[arm], 'ARM', q['material']); group(T[~arm], 'LEGS', q['material'])
        else: group(T, name, q['material'])
        pos.append(X); nrm.append(G.acc(at['NORMAL']).astype(float)); uv.append(G.acc(at['TEXCOORD_0']).astype(float)); si.append(I.astype('u1')); sw.append(w.astype('u1')); tag.append(tg); base += n
pos, nrm, uv, si, sw, tag, idx = map(np.concatenate, (pos, nrm, uv, si, sw, tag, idx)); assert base < 65536
# creux des reins (Patrick : « un dos avec des vagues au lieu d'un dos plat ») : debout, la modèle est cambrée ; penchée sur le vélo,
# ce creux faisait une vague. Le bas du dos est ramené sur la droite sacrum -> haut du dos ; seul l'arrière du buste bouge, le ventre non.
FY0, FY1, FILL = 0.955, 1.215, float(os.environ.get('FILL', '1'))
cl = np.zeros(base, bool)
for a, n, k in groups:
    if mats[k][0] == 'CLOTHING': cl[idx[a:a + n]] = True
Y = pos[:, 1] + OFF[1]; yb = np.arange(0.93, 1.27, 0.0125); mid_ = cl & (np.abs(pos[:, 0]) < 0.05)
def bord(y, dos):
    q = mid_ & (np.abs(Y - y) < 0.014) & ((nrm[:, 2] < -0.3) if dos else (nrm[:, 2] > 0.3)); return (np.median if dos else np.median)(pos[q, 2]) if q.any() else np.nan
zb, zf = np.array([bord(y, True) for y in yb]), np.array([bord(y, False) for y in yb])
ok = ~np.isnan(zb); zb = np.interp(yb, yb[ok], zb[ok]); ok = ~np.isnan(zf); zf = np.interp(yb, yb[ok], zf[ok])
lin = np.interp(yb, [FY0, FY1], np.interp([FY0, FY1], yb, zb)); dz = np.where((yb > FY0) & (yb < FY1), np.minimum(lin - zb, 0), 0) * FILL
dz = np.convolve(np.pad(dz, 2, 'edge'), [.1, .2, .4, .2, .1], 'valid'); print('creux des reins comblé (mm)', dict(zip(yb.round(3).tolist(), (-dz * 1000).round().tolist())))
w = np.clip((np.interp(Y, yb, (zb + zf) / 2) - pos[:, 2]) / np.interp(Y, yb, (zf - zb) / 2), 0, 1); w = np.where(cl & (Y > yb[0]) & (Y < yb[-1]), w * w * (3 - 2 * w), 0)
pos[:, 2] += w * np.interp(Y, yb, dz); nrm[:, 1] -= nrm[:, 2] * w * np.interp(Y, yb, np.gradient(dz, yb))

# ---- textures ----
def bake_logo(im):   # inscriptions de l'artiste en bas du dos effacées, « briko-bike.com » à la place (discret, comme sur l'homme)
    im = im.convert('RGB'); w, h = im.size; X, UV, T = CL['pos'] + OFF, CL['uv'], CL['idx']; a = np.asarray(im).astype(np.float32)
    s = w / 2048; x0, y0, x1, y1 = [int(v * s) for v in PATCH]   # carré blanc du bas du dos : tout ce qui n'est pas orange ni bleu redevient blanc
    z = a[y0:y1, x0:x1]; white = np.array([240., 240., 236.]); sat = (z.max(2) - z.min(2)) / np.maximum(z.max(2), 60)
    m = np.asarray(Image.fromarray(((sat < 0.3) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1))).astype(np.float32)[..., None] / 255
    m = m * np.clip((x1 - x0 - np.arange(x1 - x0)) / (30 * s), 0, 1)[None, :, None]; z[:] = z * (1 - m) + white * m
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 180)
    M = Image.new('L', (2000, 300), 0); ImageDraw.Draw(M).text((1000, 150), 'briko-bike.com', font=font, fill=255, anchor='mm')
    M = M.transform(M.size, Image.AFFINE, (1, 0.21, -0.21 * 150, 0, 1, 0), Image.BICUBIC); M = np.asarray(M.crop(M.getbbox())).astype(np.float32) / 255; th, tw = M.shape
    LW, LH, yc = 0.16, 0.0228, LOGO_Y
    sel = (CL['tag'] == 0) & (X[:, 2] < -0.0) & (np.abs(X[:, 0]) < LW / 2 + 0.03) & (np.abs(X[:, 1] - yc) < 0.05)
    A = np.linalg.lstsq(np.c_[UV[sel] * [w, h], np.ones(sel.sum())], X[sel][:, :2], rcond=None)[0]   # dépliage de l'artiste, affine autour du texte
    print('logo : écart du dépliage (mm)', np.abs(np.c_[UV[sel] * [w, h], np.ones(sel.sum())] @ A - X[sel][:, :2]).max() * 1000)
    c = UV[sel] * [w, h]; u0, v0 = np.floor(c.min(0)).astype(int); u1, v1 = np.ceil(c.max(0)).astype(int)
    uu, vv = np.meshgrid(np.arange(u0, u1), np.arange(v0, v1)); xy = np.stack([uu + .5, vv + .5, np.ones(uu.shape)], -1) @ A
    lu, lv = (LW / 2 - xy[..., 0]) / LW, 0.5 - (xy[..., 1] - yc) / LH; ok = (lu >= 0) & (lu < 1) & (lv >= 0) & (lv < 1)
    al = np.zeros(uu.shape, np.float32); al[ok] = M[(lv[ok] * th).astype(int), (lu[ok] * tw).astype(int)]; al = al[..., None]
    a[v0:v1, u0:u1] = a[v0:v1, u0:u1] * (1 - al) + np.array([20, 42, 105]) * al
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))
PATCH, LOGO_Y = (1190, 494, 1375, 688), 1.20
HEAD_GAIN = (1.36, 1.31, 1.22)   # l'artiste éclaircit la tête par une lumière propre (émissif) : intégrée ici à la couleur, sinon visage plus sombre que les bras (et lumineux la nuit)
SIZE = {'CLOTHING': (2048, 512), 'ARM': (1024, 512), 'LEGS': (1024, 512), 'HEAD': (1024, 512), 'HELMET': (1024, 512)}
hm = {hashlib.md5(GM.raw(i)).digest(): i for i in reversed(range(len(GM.j['textures'])))}
mtex = {}   # n° de texture d'origine chez l'homme → n° dans rider2.bin
for m, e in zip(GM.j['materials'], MM['mats']):
    pb = m['pbrMetallicRoughness']; mtex.update({('map', pb['baseColorTexture']['index']): e['map'], ('nrm', m['normalTexture']['index']): e['nrm'], ('mr', pb['metallicRoughnessTexture']['index']): e['mr']})
tex, blobs, seen, out_m = [], [], {}, []
def put(kind, t, name):
    if t is None: return -1
    key = (kind, j['textures'][t]['source'])
    if key in seen: return seen[key]
    twin = mtex.get((kind, hm.get(hashlib.md5(G.raw(t)).digest())))
    if twin is not None: tex.append([-1, twin])
    else:
        im = Image.open(io.BytesIO(G.raw(t))); s0, s1 = SIZE[name]
        if kind == 'map' and name == 'CLOTHING': im = bake_logo(im)
        im = im.convert('RGB').resize((s0 if kind == 'map' else s1 if kind == 'nrm' else s1 // 2,) * 2, Image.LANCZOS)
        if kind == 'map' and name == 'HEAD': im = Image.fromarray((np.asarray(im) * np.array(HEAD_GAIN)).clip(0, 255).astype(np.uint8))
        b = io.BytesIO(); im.save(b, 'WEBP', quality={'map': 84, 'nrm': 85, 'mr': 75}[kind], method=6); blobs.append((len(tex), b.getvalue())); tex.append(None)
    seen[key] = len(tex) - 1; return seen[key]
for name, k in mats:
    m = j['materials'][k]; pb = m['pbrMetallicRoughness']; ix = lambda o, n: o.get(n, {}).get('index')
    shared = name.startswith('Material') or name == 'SHOE'
    out_m.append({'name': name, 'map': put('map', ix(pb, 'baseColorTexture'), name), 'nrm': put('nrm', ix(m, 'normalTexture'), name), 'mr': put('mr', ix(pb, 'metallicRoughnessTexture'), name),
                  'alpha': pb.get('baseColorFactor', [1] * 4)[3], 'blend': shared and m.get('alphaMode') == 'BLEND', 'metal': pb.get('metallicFactor', 1)})
meta = {'sex': 'f', 'bones': B, 'parent': par, 'groups': groups, 'mats': out_m, 'blueV': 84, 'layout': {}, 'tex': tex}
buf = bytearray()
def pad():
    while len(buf) % 4: buf.append(0)
for k, a in {'pos': np.round(pos * 10000).astype('<i2'), 'nrm': np.round(nrm / np.linalg.norm(nrm, axis=1, keepdims=True) * 127).astype('i1'), 'uv': np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'),
             'si': si, 'sw': sw, 'tag': tag, 'idx': idx.astype('<u2'), 'bh': Hp.astype('<f4'), 'bt': Tp.astype('<f4')}.items():
    pad(); meta['layout'][k] = [len(buf), a.dtype.str, list(a.shape)]; buf += np.ascontiguousarray(a).tobytes()
for k, b in blobs: pad(); tex[k] = [len(buf), len(b)]; buf += b
mj = json.dumps(meta, separators=(',', ':')).encode(); nonce = os.urandom(12)
open(OUT, 'wb').write(b'BRRIDER2' + nonce + AESGCM(KEY).encrypt(nonce, b'BRRIDER1' + struct.pack('<I', len(mj)) + mj + bytes(buf), None))
print('sommets', base, 'triangles', len(idx) // 3, 'textures', len(blobs), '+', len(tex) - len(blobs), 'communes,', os.path.getsize(OUT) // 1024, 'Ko')
