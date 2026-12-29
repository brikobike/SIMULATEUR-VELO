"""Corps des passants : MakeHuman (CC0). Le maillage de base est retrouvé depuis src/riderdata.js (cycliste d'origine, même topologie)
et les morphologies viennent de targets.npz (paquet PyPI « makehuman » 1.3.2, data/targets.npz) : python3 build.py <dossier du paquet>"""
import re, json, base64, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
def rider():
    t = open(HERE+'/../../src/riderdata.js').read(); meta = json.loads(re.search(r'RIDER_META = (\{.*?\});\n', t, re.S).group(1)); b = base64.b64decode(re.search(r'RIDER_BIN = "([^"]+)"', t).group(1))
    A = {k: np.frombuffer(b, dt, int(np.prod(sh)), off).reshape(sh) for k, (off, dt, sh) in meta['layout'].items()}; return meta, A
META, A = rider(); BN = META['bones']; BI = {n: i for i, n in enumerate(BN)}; PAR = META['parent']
Z = None
def target(n):
    global Z
    if Z is None: Z = np.load(os.environ['MH']+'/data/targets.npz')
    d = np.zeros((40000, 3)); i, v = Z['targets/'+n+'.index'], Z['targets/'+n+'.vector'].astype(float); d[i] = v*1e-3; return d[:13380]
def base():
    m = A['pm']/1000.-target('macrodetails/caucasian-male-young')-.25*target('macrodetails/universal-male-young-maxmuscle-averageweight')
    f = A['pf']/1000.-target('macrodetails/caucasian-female-young')-.25*target('macrodetails/universal-female-young-maxmuscle-averageweight')
    return m, f
if __name__ == '__main__':
    m, f = base(); print('écart entre les deux bases (dm)', np.abs(m-f).max(), m.min(0), m.max(0), Z['targets/macrodetails/caucasian-male-young.vector'].dtype)
    print([k for k in Z.files if 'height' in k and 'index' in k][:8], [k for k in Z.files if 'proportions' in k][:4])
