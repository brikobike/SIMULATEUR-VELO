# Prépare le cycliste acheté (CHARACTER.glb, licence CGTrader « Royalty Free ») pour le simulateur :
# squelette du cycliste MakeHuman greffé (bras mis en croix comme le modèle, poids copiés des sommets voisins),
# textures réduites en webp, le tout chiffré (le fichier d'origine ne doit jamais être publié).
# Usage : python3 make_rider_glb.py CHARACTER.glb sortie.bin
import sys, io, json, struct, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from load import glb
import fit   # pose MakeHuman en croix → fit.Mp, fit.Hp, fit.Tp, fit.B
SRC, OUT = sys.argv[1], sys.argv[2]
j, P = glb(SRC)
OFF = fit.OFF; B = fit.B; bi = fit.bi
Mp, SI, SW = fit.Mp, fit.SI, fit.SW
side = np.sign(Mp[:, 0])
trees = {s: (np.where((side == s) | (np.abs(Mp[:, 0]) < 0.03))[0]) for s in (-1, 1)}
trees = {s: (ix, cKDTree(Mp[ix])) for s, ix in trees.items()}
HEAD = bi['head']
skin = j.get('skins', [None])[0]
RIGN = [j['nodes'][k]['name'] for k in skin['joints']] if skin else []
RMAP = {}
for sd, S in (('Left', 'L'), ('Right', 'R')):
    RMAP[sd + 'LowerArm'] = 'lowerarm01.' + S; RMAP[sd + 'LowerArm_twist_01'] = 'lowerarm02.' + S; RMAP[sd + 'Hand'] = 'wrist.' + S
    RMAP[sd + 'UpperArm'] = 'upperarm01.' + S; RMAP[sd + 'UpperArm_twist_01'] = 'upperarm02.' + S
    for fi, fn in ((2, 'Index'), (3, 'Middle'), (4, 'Ring'), (5, 'Little')):
        for k, pn in ((1, 'Proximal'), (2, 'Intermediate'), (3, 'Distal')): RMAP[sd + fn + pn] = f'finger{fi}-{k}.{S}'
    for k, pn in ((1, 'Metacarpal'), (2, 'Proximal'), (3, 'Distal')): RMAP[sd + 'Thumb' + pn] = f'finger1-{k}.{S}'
for sd, S in (('Left', 'L'), ('Right', 'R')):
    RMAP[sd + 'UpperLeg'] = 'upperleg01.' + S; RMAP[sd + 'UpperLeg_twist_01'] = 'upperleg02.' + S
    RMAP[sd + 'LowerLeg'] = 'lowerleg01.' + S; RMAP[sd + 'LowerLeg_twist_01'] = 'lowerleg02.' + S
    RMAP[sd + 'Foot'] = 'foot.' + S; RMAP[sd + 'Toes'] = 'toe1-1.' + S; RMAP[sd + 'Shoulder'] = 'clavicle.' + S
RMAP.update({'Root': 'root', 'Hips': 'root', 'Spine': 'spine04', 'Chest': 'spine03', 'UpperChest': 'spine02', 'Neck': 'neck01', 'Head': 'head'})
HANDB = {i for i, nm in enumerate(RIGN) if ('Hand' in nm or any(f in nm for f in ('Index', 'Middle', 'Ring', 'Little', 'Thumb')))}
# positions de repos des os de la main pris dans le rig (repère MakeHuman)
if skin:
    a = j['accessors'][skin['inverseBindMatrices']]; bv = j['bufferViews'][a['bufferView']]
    _f = open(SRC, 'rb').read(); _L = struct.unpack('<I', _f[12:16])[0]; _b0 = 20 + _L + 8
    ibm = np.frombuffer(_f, np.float32, count=16 * a['count'], offset=_b0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 4, 4)
    RJ = {nm: np.linalg.inv(ibm[k].T)[:3, 3] - OFF for k, nm in enumerate(RIGN)}
    for nm, mhn in RMAP.items():
        if nm in RJ and ('finger' in mhn or 'wrist' in mhn): fit.Hp[bi[mhn]] = RJ[nm]
    for S in 'LR':
        for fi in range(1, 6):
            for k in (1, 2):
                fit.Tp[bi[f'finger{fi}-{k}.{S}']] = fit.Hp[bi[f'finger{fi}-{k + 1}.{S}']]
            h2, h3 = fit.Hp[bi[f'finger{fi}-2.{S}']], fit.Hp[bi[f'finger{fi}-3.{S}']]
            fit.Tp[bi[f'finger{fi}-3.{S}']] = h3 + (h3 - h2) * 0.8
    Hp, Tp = fit.Hp, fit.Tp
    mid = lambda a, b, t=0.5: a + (b - a) * t
    for S, sd in (('L', 'Left'), ('R', 'Right')):
        hip = Hp[bi['upperleg01.' + S]].copy()
        Hp[bi['lowerleg01.' + S]] = RJ[sd + 'LowerLeg']; Hp[bi['upperleg02.' + S]] = mid(hip, RJ[sd + 'LowerLeg'])
        Hp[bi['lowerleg02.' + S]] = RJ[sd + 'LowerLeg_twist_01']; Hp[bi['foot.' + S]] = RJ[sd + 'Foot']; Hp[bi['toe1-1.' + S]] = RJ[sd + 'Toes']
        Hp[bi['clavicle.' + S]] = RJ[sd + 'Shoulder']; Hp[bi['shoulder01.' + S]] = mid(RJ[sd + 'Shoulder'], RJ[sd + 'UpperArm'], 0.7)
        Hp[bi['upperarm01.' + S]] = RJ[sd + 'UpperArm']; Hp[bi['upperarm02.' + S]] = mid(RJ[sd + 'UpperArm'], RJ[sd + 'LowerArm'])
        Hp[bi['lowerarm01.' + S]] = RJ[sd + 'LowerArm']; Hp[bi['lowerarm02.' + S]] = RJ[sd + 'LowerArm_twist_01']
        Tp[bi['toe1-1.' + S]] = RJ[sd + 'Toes'] + np.array([0, 0, 0.06])
        Hp[bi['pelvis.' + S]] = Hp[bi['root']]
    Hp[bi['spine04']] = RJ['Spine']; Hp[bi['spine03']] = RJ['Chest']; Hp[bi['spine02']] = RJ['UpperChest']
    Hp[bi['spine01']] = mid(RJ['UpperChest'], RJ['Neck']); Hp[bi['neck01']] = RJ['Neck']
    Hp[bi['neck02']] = mid(RJ['Neck'], RJ['Head'], 1 / 3); Hp[bi['neck03']] = mid(RJ['Neck'], RJ['Head'], 2 / 3); Hp[bi['head']] = RJ['Head']
    Tp[bi['head']] = RJ['Head'] + np.array([0, 0.2, 0])
    for i in range(len(B)):   # queues = tête de l'enfant de la chaîne
        nm = B[i]
        if 'finger' in nm or nm.startswith('toe') or nm == 'head' or nm.startswith('wrist') or nm.startswith('metacarpal'): continue
        ch = [c for c in range(len(B)) if fit.par[c] == i and not B[c].startswith(('clavicle', 'neck', 'metacarpal', 'finger1', 'pelvis'))]
        if nm == 'spine01': ch = [bi['neck01']]
        if nm == 'root': ch = [bi['spine05']]
        if ch: Tp[i] = Hp[ch[0]]
    pass
    for i in (bi['root'], bi['spine05'], bi['spine04'], bi['spine03'], bi['spine02']):
        ch = [c for c in range(len(B)) if fit.par[c] == i and B[c].startswith('spine')]
        if ch: Tp[i] = Hp[ch[0]]
    fit.Tp[bi['lowerarm02.L']] = fit.Hp[bi['wrist.L']]; fit.Tp[bi['lowerarm02.R']] = fit.Hp[bi['wrist.R']]
    for S in 'LR':   # métacarpiens : du poignet vers la base des doigts
        for m in range(1, 5):
            k = bi.get(f'metacarpal{m}.{S}')
            if k is not None: fit.Hp[k] = fit.Hp[bi['wrist.' + S]]; fit.Tp[k] = fit.Hp[bi[f'finger{m + 1}-1.{S}']]
    fit.Tp[bi['wrist.L']] = fit.Hp[bi['finger3-1.L']]; fit.Tp[bi['wrist.R']] = fit.Hp[bi['finger3-1.R']]
SMOOTH = False
TORSO = {bi['root'], bi['spine05'], bi['spine04']}
TCEN = [(bi['root'], 0.19), (bi['spine05'], 0.32), (bi['spine04'], 0.45)]   # hauteurs (repère MakeHuman)
pos, nrm, uv, sk_i, sk_w, groups, idx, tag = [], [], [], [], [], [], [], []
base = 0
for p in P:
    X = p['pos'] - OFF
    n = len(X); I = np.zeros((n, 4), np.uint8); W = np.zeros((n, 4), np.uint8)
    for v in range(n):
        x = X[v]
        rigid = p['mesh'] in ('HELMET', 'GLASSES') or (p['mesh'] == 'HEAD' and x[1] > 1.60 - OFF[1]) or (p['mesh'].startswith('HEAD') and x[1] > 1.60 - OFF[1])
        if rigid: I[v, 0] = HEAD; W[v, 0] = 255; continue
        if p['J'] is not None and p['W'][v].sum() > 0.5:
            acc = {}
            for c in range(4):
                nm = RIGN[p['J'][v, c]]
                if p['W'][v, c] > 0 and nm in RMAP: acc[bi[RMAP[nm]]] = acc.get(bi[RMAP[nm]], 0) + p['W'][v, c]
            # buste : poids lissés selon la hauteur (le dos se plie sur toute sa longueur, pas d'un coup)
            tor = sum(w for b, w in acc.items() if b in TORSO)
            if SMOOTH and tor > 0.98 and TCEN[0][1] - 0.04 < x[1] < TCEN[-1][1]:
                y = x[1]; acc = {}
                for (b0_, y0), (b1_, y1) in zip(TCEN[:-1], TCEN[1:]):
                    if y0 <= y <= y1: t_ = (y - y0) / (y1 - y0); t_ = t_ * t_ * (3 - 2 * t_); acc = {b0_: 1 - t_, b1_: t_}
                if not acc: acc = {TCEN[-1][0]: 1.0} if y > TCEN[-1][1] else {TCEN[0][0]: 1.0}
            it = sorted(acc.items(), key=lambda t: -t[1])[:4]
            tot = sum(w for _, w in it); q = [int(round(255 * w / tot)) for _, w in it]; q[0] += 255 - sum(q)
            for c, ((b, _), qq) in enumerate(zip(it, q)): I[v, c] = b; W[v, c] = qq
            continue
        s = 1 if x[0] >= 0 else -1
        ix, tr = trees[s]
        d, k = tr.query(x, 6)
        acc = {}
        for dd, kk in zip(d, k):
            m = ix[kk]; f = 1 / (dd + 0.004)
            for c in range(4):
                if SW[m, c] > 0: acc[SI[m, c]] = acc.get(SI[m, c], 0) + f * SW[m, c]
        it = sorted(acc.items(), key=lambda t: -t[1])[:4]
        tot = sum(w for _, w in it); q = [int(round(255 * w / tot)) for _, w in it]; q[0] += 255 - sum(q)
        for c, ((b, _), qq) in enumerate(zip(it, q)): I[v, c] = b; W[v, c] = qq
    tg = np.zeros(n, np.uint8)
    if p['mat'] == 'CLOTHING':   # îlots du cuissard (sous la taille) : 1
        par_ = list(range(n))
        def fr(a):
            while par_[a] != a: par_[a] = par_[par_[a]]; a = par_[a]
            return a
        for t in p['idx']:
            par_[fr(t[0])] = fr(t[1]); par_[fr(t[1])] = fr(t[2])
        comp = {}
        for v in range(n): comp.setdefault(fr(v), []).append(v)
        for vs in comp.values():
            if p['pos'][vs, 1].max() < 1.2: tg[vs] = 1
    tag.append(tg)
    pos.append(X); nrm.append(p['nrm']); uv.append(p['uv']); sk_i.append(I); sk_w.append(W)
    groups.append([len(np.concatenate(idx)) if idx else 0, p['idx'].size, p['matidx']]); idx.append((p['idx'] + base).ravel()); base += n
pos = np.concatenate(pos); nrm = np.concatenate(nrm); uv = np.concatenate(uv); sk_i = np.concatenate(sk_i); sk_w = np.concatenate(sk_w); tag = np.concatenate(tag); idx = np.concatenate(idx)
assert base < 65536
# fesses : elles suivent le bassin (posées sur la selle) plutôt que les cuisses (Patrick : « le cul roule trop »)
# les poids sont ensuite moyennés entre voisins proches, toutes couches confondues : pas de déchirure maillot / cuissard
GLUTE_G = float(os.environ.get('GLUTE_G', '0'))
if GLUTE_G > 0:
    from scipy.spatial import cKDTree
    sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    hl = bi['upperleg01.L']; hx, hy, hz = abs(fit.Hp[hl][0]), fit.Hp[hl][1], fit.Hp[hl][2]
    nb = len(B); D = np.zeros((len(pos), nb), np.float32)
    wf = sk_w.astype(np.float32); wf = wf / np.maximum(wf.sum(1, keepdims=True), 1e-6)
    for k in range(4): np.add.at(D, (np.arange(len(pos)), sk_i[:, k]), wf[:, k])
    x, y, z = np.abs(pos[:, 0]), pos[:, 1], pos[:, 2]
    c = GLUTE_G * sm(-0.06, 0.03, hz - z) * sm(hy - 0.24, hy - 0.12, y) * (1 - sm(hy - 0.03, hy + 0.04, y)) * (1 - sm(1.3, 1.8, x / hx))
    legs = [bi[b] for b in ('upperleg01.L', 'upperleg01.R', 'upperleg02.L', 'upperleg02.R')]
    mv = D[:, legs].sum(1) * c; D[:, legs] *= (1 - c)[:, None]; D[:, 0] += mv
    reg = np.nonzero(c > 0.01)[0]
    if len(reg):
        tr = cKDTree(pos); D2 = D.copy()
        for i, nbrs in zip(reg, tr.query_ball_point(pos[reg], float(os.environ.get('GLUTE_R', '0.05')))):
            D2[i] = D[nbrs].mean(0)
        D = D2
        top = np.argsort(-D, 1)[:, :4]; tw = np.take_along_axis(D, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-6)
        sk_i[reg] = top[reg].astype(sk_i.dtype); sk_w[reg] = np.round(tw[reg] * 255).astype(sk_w.dtype)
    print('fesses', len(reg), 'sommets')
arrays = {
    'pos': np.round(pos * 10000).astype('<i2'), 'nrm': np.round(nrm / np.linalg.norm(nrm, axis=1, keepdims=True) * 127).astype('i1'),
    'uv': np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'), 'si': sk_i, 'sw': sk_w, 'tag': tag, 'idx': idx.astype('<u2'),
    'bh': fit.Hp.astype('<f4'), 'bt': fit.Tp.astype('<f4'),
}
# ---- textures ----
gl = json.load(open('/dev/stdin')) if False else None
f = open(SRC, 'rb').read(); L = struct.unpack('<I', f[12:16])[0]; b0 = 20 + L + 8
def img(texi):
    im = j['images'][j['textures'][texi]['source']]; bv = j['bufferViews'][im['bufferView']]
    out = Image.open(io.BytesIO(f[b0 + bv.get('byteOffset', 0): b0 + bv.get('byteOffset', 0) + bv['byteLength']]))
    if texi == LOGO_TEX: out = bake_logo(out)
    elif texi == LOGO_NRM and LOGO_MASK: out = flat_normal(out)
    return out
# « briko-bike.com » peint dans la texture du maillot, au milieu du dos (demande de Patrick)
from PIL import ImageDraw, ImageFont
CL = [q for q in P if q['mat'] == 'CLOTHING'][0]
LOGO_TEX = j['materials'][CL['matidx']]['pbrMetallicRoughness']['baseColorTexture']['index']
LOGO_NRM = j['materials'][CL['matidx']]['normalTexture']['index']
LOGO_MASK = []
def flat_normal(im):   # sous les lettres, tissu lisse (sinon les plis du dos rayent le texte)
    im = im.convert('RGB'); a = LOGO_MASK[0]
    from scipy.ndimage import maximum_filter
    m = Image.fromarray((maximum_filter(a, 9) * 255).astype(np.uint8)).resize(im.size, Image.BILINEAR)
    m = np.asarray(m).astype(np.float32)[..., None] / 255
    arr = np.asarray(im).astype(np.float32); arr = arr * (1 - m) + np.array([128, 128, 255]) * m
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8))
def bake_logo(im):
    im = im.convert('RGB'); W, H = im.size
    X = CL['pos'] - OFF; UV = CL['uv']
    ys = fit.Hp[bi['spine03']][1] - 0.14; LH = 0.027; LW = 0.19
    # texte
    # même style que l'ancien cycliste (gras penché, lettres larges)
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 180)
    T = Image.new('L', (2000, 300), 0); dr = ImageDraw.Draw(T); dr.text((1000, 150), 'briko-bike.com', font=font, fill=255, anchor='mm')
    T = T.transform(T.size, Image.AFFINE, (1, 0.21, -0.21 * 150, 0, 1, 0), Image.BICUBIC)
    T = np.asarray(T.crop(T.getbbox())).astype(np.float32) / 255; th, tw = T.shape
    # chaque texel du panneau du dos : position au repos exacte (barycentrique dans son triangle)
    # plan local du haut du dos (entre les omoplates) : on projette sur ce plan, pas sur le plan vertical
    sel = (X[:, 2] < -0.03) & (np.abs(X[:, 0]) < LW / 2 + 0.03) & (X[:, 1] > ys - 0.03) & (X[:, 1] < ys + LH + 0.03)
    NR = CL['nrm']; nn = NR[sel].mean(0); nn /= np.linalg.norm(nn)
    c0 = X[sel].mean(0); c0[0] = 0.0
    ex = np.array([1.0, 0, 0]); ex -= nn * (ex @ nn); ex /= np.linalg.norm(ex)
    ey = np.cross(nn, ex); ey = ey if ey[1] > 0 else -ey
    PX = np.stack([(X - c0) @ ex, (X - c0) @ ey], 1)
    FN = NR @ nn
    pan = X[:, 2] < -0.03   # toutes les couches du tissu (le haut du dos en a deux superposées)
    # dépliage de l'artiste (UV) : lien UV -> position au repos, affine, ajusté sur la zone du texte seulement
    Ms = np.c_[UV[sel] * [W, H], np.ones(sel.sum())]
    AFF = np.linalg.lstsq(Ms, PX[sel], rcond=None)[0]
    A_ = np.zeros((H, W), np.float32)
    for tr in CL['idx']:
        if not pan[tr].all(): continue
        P2 = UV[tr] * [W, H]; Q = PX[tr]
        u0, v0 = np.floor(P2.min(0)).astype(int); u1, v1 = np.ceil(P2.max(0)).astype(int)
        uu, vv = np.meshgrid(np.arange(u0, u1 + 1) + 0.5, np.arange(v0, v1 + 1) + 0.5)
        Tm = np.array([[P2[1, 0] - P2[0, 0], P2[2, 0] - P2[0, 0]], [P2[1, 1] - P2[0, 1], P2[2, 1] - P2[0, 1]]])
        if abs(np.linalg.det(Tm)) < 1e-9: continue
        l = np.linalg.solve(Tm, np.stack([uu.ravel() - P2[0, 0], vv.ravel() - P2[0, 1]]))
        b1, b2 = l; b0_ = 1 - b1 - b2; ins = (b0_ >= -1e-4) & (b1 >= -1e-4) & (b2 >= -1e-4)
        if not ins.any(): continue
        xy = np.c_[uu.ravel(), vv.ravel(), np.ones(uu.size)] @ AFF
        lu = (LW / 2 - xy[:, 0]) / LW; lv = (xy[:, 1] + LH / 2) / LH
        ok = ins & (lu >= 0) & (lu < 1) & (lv >= 0) & (lv < 1)
        if not ok.any(): continue
        tx = (lu[ok] * tw).astype(int); ty = ((1 - lv[ok]) * th).astype(int)
        px = uu.ravel()[ok].astype(int); py = vv.ravel()[ok].astype(int)
        m_ = (px >= 0) & (px < W) & (py >= 0) & (py < H)
        A_[py[m_], px[m_]] = T[ty[m_], tx[m_]]
    a = A_; x0, x1, y0, y1 = 0, W, 0, H; LOGO_MASK[:] = [A_]
    arr = np.asarray(im).astype(np.float32); sub = arr[y0:y1, x0:x1]
    sub[:] = sub * (1 - a[..., None]) + 245 * a[..., None]
    out = Image.fromarray(arr.clip(0, 255).astype(np.uint8))
    if os.environ.get('LOGODBG'): out.save('/tmp/logo_tex.png')
    return out
SIZE = {'CLOTHING': (2048, 512), 'LEGS': (1024, 512), 'HEAD': (1024, 512), 'HEAD.001': (1024, 512), 'ARM': (1024, 512), 'HELMET': (1024, 512), 'GLOVE': (512, 256), 'SHOE': (512, 256), 'Material.025': (512, 256), 'Material.026': (512, 256)}
mats, blobs, seen = [], [], {}
def put(texi, size, mode, q):
    key = (texi, size)
    if key in seen: return seen[key]
    im = img(texi); im = im.convert(mode).resize((size, size), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); blobs.append(b.getvalue()); seen[key] = len(blobs) - 1; return seen[key]
for m in j['materials']:
    pb = m['pbrMetallicRoughness']; s0, s1 = SIZE[m['name']]
    a = m.get('alphaMode') == 'BLEND'
    e = {'name': m['name'], 'map': put(pb['baseColorTexture']['index'], s0, 'RGBA' if a else 'RGB', 82),
         'nrm': put(m['normalTexture']['index'], s1, 'RGB', 85), 'mr': put(pb['metallicRoughnessTexture']['index'], s1 // 2, 'RGB', 75),
         'alpha': pb.get('baseColorFactor', [1, 1, 1, 1])[3], 'blend': a, 'metal': pb.get('metallicFactor', 1)}
    mats.append(e)
meta = {'bones': B, 'parent': fit.par, 'groups': groups, 'mats': mats, 'layout': {}, 'tex': []}
bin_ = bytearray()
def add(name, a):
    global bin_
    while len(bin_) % 4: bin_.append(0)
    meta['layout'][name] = [len(bin_), a.dtype.str, list(a.shape)]; bin_ += a.tobytes()
for k, a in arrays.items(): add(k, np.ascontiguousarray(a))
for bb in blobs:
    while len(bin_) % 4: bin_.append(0)
    meta['tex'].append([len(bin_), len(bb)]); bin_ += bb
mj = json.dumps(meta, separators=(',', ':')).encode()
plain = b'BRRIDER1' + struct.pack('<I', len(mj)) + mj + bytes(bin_)
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
KM = bytes.fromhex('afda0f8a02c8912b52b0a979e4796fe6ccafa99206e251f6b6b71fd38f420649'); KA = bytes.fromhex('57aaa5cea071e3013d9223d8a86354051e92ce9e919204804effa334df2d3b94')
key = bytes(a ^ b for a, b in zip(KM, KA)); nonce = os.urandom(12)
open(OUT, 'wb').write(b'BRRIDER2' + nonce + AESGCM(key).encrypt(nonce, plain, None))
print('sommets', base, 'triangles', len(idx) // 3, 'textures', len(blobs), sum(len(b) for b in blobs) // 1024, 'Ko', 'fichier', os.path.getsize(OUT) // 1024, 'Ko')
