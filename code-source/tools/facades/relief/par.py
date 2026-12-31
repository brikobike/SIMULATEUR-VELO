import sys,pickle,json;from multiprocessing import Pool;import lecture as l
D=pickle.load(open('/tmp/vf/murs.pkl','rb'))
import io,numpy as np;from PIL import Image;sys.path.insert(0,'/home/user/simulateur-velo/convertisseur')
from simvelo.net import Net;import simvelo.facades as fa
net=Net('/tmp/vf/netcache')
def blanc(r):
    # balance des blancs : la chaussée est grise
    im=np.asarray(Image.open(io.BytesIO(fa.charge(net,r['hd']))).convert('RGB').resize((1440,720)),float)[410:490].reshape(-1,3);l=im@l_;k=(l>45)&(l<235)&((im.max(1)-im.min(1))<.35*l);m=np.median(im[k]/l[k][:,None],0);g=1/np.clip(m,.8,1.25);return g if g[2]<1 else np.ones(3)   # soleil chaud : la photo est gardée telle quelle
l_=np.array([.3,.59,.11])
def f(n):
    G=[blanc(r) for _,r,_ in D[n]['C']];T=[t for t in l.meilleur(D[n],G) if t[2]]
    if not T or T[0][0]<.12:return n,None
    q,d,g=T[0];r=l.releve(d,g,l.soleil(T));print(n,[g.round(2).tolist() for g in G][:3]) if n in(15,46,48,44) else 0;return n,r and dict(r,q=round(float(q),2),i=n)
if __name__=='__main__':
    with Pool(4) as p:O={n:r for n,r in p.map(f,range(len(D)),2) if r}
    json.dump(O,open('/tmp/vf/rel.json','w'),default=float);print(len(O),43 in O,45 in O)
