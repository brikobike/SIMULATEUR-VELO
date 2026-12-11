# Prépare le corps du cycliste à partir du modèle libre MakeHuman (assets CC0) :
# maillage « body », squelette simplifié, poids de peau, morphologies homme / femme, zones de tenue.
# Sortie : src/riderdata.js (données binaires en base64).
import json, base64, os, sys
import numpy as np
D = os.path.join(os.path.dirname(__file__), 'mh')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../src/riderdata.js')

# ---- maillage ----
V, faces, grp = [], [], None
for l in open(os.path.join(D, 'base.obj')):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): grp = l.split()[1]
    elif l.startswith('f ') and grp == 'body': faces.append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
V = np.array(V, dtype=np.float64)

def target(name, w=1.0):
    d = np.zeros_like(V)
    for l in open(os.path.join(D, name)):
        if l[0] == '#' or not l.strip(): continue
        p = l.split(); d[int(p[0])] += [float(p[1]), float(p[2]), float(p[3])]
    return d * w
VM = V + target('caucasian-male-young.target') + target('universal-male-young-maxmuscle-averageweight.target', 0.25)
VF = V + target('caucasian-female-young.target') + target('universal-female-young-maxmuscle-averageweight.target', 0.25)

# ---- squelette ----
sk = json.load(open(os.path.join(D, 'default.mhskel')))
B, J = sk['bones'], sk['joints']
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head']
for s in ['L', 'R']:
    KEEP += [f'{b}.{s}' for b in ['pelvis', 'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe1-1', 'clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist',
             'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4'] + [f'finger{i}-{k}' for i in range(1, 6) for k in range(1, 4)]]
def kept(n):
    while n not in KEEP: n = B[n]['parent']
    return n
# ordre parent avant enfant
order = []
def visit(n):
    order.append(n)
    for c in sorted(k for k in KEEP if B[k]['parent'] and kept(B[k]['parent']) == n): visit(c)
visit('root')
idx = {n: i for i, n in enumerate(order)}
jp = lambda VV, j: VV[J[j]].mean(0)
def heads(VV): return np.array([jp(VV, B[n]['head']) for n in order]), np.array([jp(VV, B[n]['tail']) for n in order])

# ---- poids (fusion des os non gardés dans leur parent gardé) ----
W = json.load(open(os.path.join(D, 'default_weights.mhw')))['weights']
nv = len(V); acc = [dict() for _ in range(nv)]
for b, lst in W.items():
    if b not in B: continue
    k = idx[kept(b)]
    for v, w in lst: acc[v][k] = acc[v].get(k, 0) + w

# ---- sommets utilisés ----
used = sorted(set(i for f in faces for i in f)); remap = {o: n for n, o in enumerate(used)}
tris = []
for f in faces:
    f = [remap[i] for i in f]
    tris += [[f[0], f[1], f[2]]] + ([[f[0], f[2], f[3]]] if len(f) == 4 else [])
tris = np.array(tris, dtype=np.uint16)
SI = np.zeros((len(used), 4), np.uint8); SW = np.zeros((len(used), 4), np.uint8)
for n, o in enumerate(used):
    it = sorted(acc[o].items(), key=lambda x: -x[1])[:4]
    s = sum(w for _, w in it) or 1
    q = [int(round(255 * w / s)) for _, w in it]
    if q: q[0] += 255 - sum(q)
    for k, ((bi, _), qq) in enumerate(zip(it, q)): SI[n, k] = bi; SW[n, k] = qq

# ---- zones de tenue (calculées sur le corps homme, même topologie) ----
# 0 peau, 1 maillot, 2 maillot côtés, 3 bande, 4 cuissard, 5 chaussette, 6 gant, 7 chaussure, 8 semelle, 9 lèvres
H, T = heads(VM)
P = VM[used]
dom = SI[:, 0]
name = lambda i: order[i]
zone = np.zeros(len(used), np.uint8)
def seg_t(p, a, b): d = b - a; return np.clip(((p - a) @ d) / (d @ d), 0, 1)
for n in range(len(used)):
    nm = name(dom[n]); p = P[n]
    base = nm.split('.')[0]
    if base in ('spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'clavicle', 'shoulder01', 'breast') or nm == 'root': zone[n] = 1
    elif base in ('neck01',): zone[n] = 1 if p[1] < H[idx['neck01']][1] + 0.25 else 0
    elif base in ('pelvis',): zone[n] = 4
    elif base == 'upperarm01': zone[n] = 1
    elif base == 'upperarm02':
        s = nm.split('.')[1]; t = seg_t(p, H[idx['upperarm01.' + s]], H[idx['lowerarm01.' + s]]); zone[n] = 1 if t < 0.55 else (3 if t < 0.62 else 0)
    elif base in ('upperleg01',): zone[n] = 4
    elif base == 'upperleg02':
        s = nm.split('.')[1]; t = seg_t(p, H[idx['upperleg01.' + s]], H[idx['lowerleg01.' + s]]); zone[n] = 4 if t < 0.72 else (3 if t < 0.77 else 0)
    elif base == 'lowerleg02':
        s = nm.split('.')[1]; t = seg_t(p, H[idx['lowerleg01.' + s]], H[idx['foot.' + s]]); zone[n] = 5 if t > 0.78 else 0
    elif base in ('foot', 'toe1-1'): zone[n] = 7
    elif base in ('wrist', 'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4') or base.startswith('finger'):
        zone[n] = 6 if not (base.startswith('finger') and base.endswith('-3')) else 0
# maillot : côtés plus sombres, bande de poitrine / dos, semelles
sp = H[idx['spine01']]; root = H[idx['root']]
for n in range(len(used)):
    p = P[n]
    if zone[n] == 7 and p[1] < P[:, 1].min() + 0.12: zone[n] = 8
# lèvres : sommets surtout liés aux os « oris »
for b, lst in W.items():
    if b.startswith('oris'):
        for v, w in lst:
            if v in remap and w > 0.5 and zone[remap[v]] == 0: zone[remap[v]] = 9

# ---- sortie ----
S = 0.1   # décimètres -> mètres
def q16(VV):   # positions en 1/10 mm, autour de l'origine (pieds non compris)
    return np.round(VV[used] * S * 10000).astype(np.int16)
out = {}
blob = bytearray()
def add(key, arr):
    global blob
    while len(blob) % 4: blob += b'\0'
    out[key] = [len(blob), arr.dtype.str, list(arr.shape)]; blob += arr.tobytes()
jer = np.array([1 if zone[n] == 1 and not name(dom[n]).startswith('upperarm') else 0 for n in range(len(used))], np.uint8)
add('jer', jer)
add('pm', q16(VM)); add('pf', q16(VF)); add('idx', tris); add('si', SI); add('sw', SW); add('zone', zone)
for k, VV in (('m', VM), ('f', VF)):
    h, t = heads(VV); add('bh' + k, (h * S).astype(np.float32)); add('bt' + k, (t * S).astype(np.float32))
meta = {'bones': order, 'parent': [idx[kept(B[n]['parent'])] if B[n]['parent'] else -1 for n in order], 'layout': out}
js = '// Corps du cycliste : MakeHuman (assets CC0, makehumancommunity.org), préparé par tools/prep/make_rider.py\n'
js += 'export const RIDER_META = ' + json.dumps(meta, separators=(',', ':')) + ';\n'
js += 'export const RIDER_BIN = "' + base64.b64encode(bytes(blob)).decode() + '";\n'
open(OUT, 'w').write(js)
print('sommets', len(used), 'triangles', len(tris), 'os', len(order), 'octets', len(blob), 'zones', np.bincount(zone))
