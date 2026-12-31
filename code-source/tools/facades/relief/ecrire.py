import json,pickle,sys,math
sys.path.insert(0,'/home/user/simulateur-velo/convertisseur')
from simvelo.builder import Frame
R=json.load(open('/tmp/vf/t4.json'));D=pickle.load(open('/tmp/vf/murs.pkl','rb'))
O=json.load(open('/tmp/vf/rel.json'));la=[p[0] for p in R];lo=[p[1] for p in R]
import re
u=open('/tmp/vf/essai.simvelo','rb').read();i=re.search(rb'\[\[43[^\]]{40,90}"#',u).start();W=json.JSONDecoder().raw_decode(u[i:i+20000].decode('latin1'))[0]
f=Frame(R[0][0],R[0][1]);S=[]
for n,r in O.items():
    if r['q']<.12:continue
    w=D[int(n)];a=f.ll(*w['a']);b=f.ll(*w['c']);t=min(W,key=lambda v:math.hypot(v[0]-a[0],v[1]-a[1]));m=[t[4],t[5]] if math.hypot((t[0]-a[0])*110540,(t[1]-a[1])*81000)<1 else None
    S.append(dict(a=a,b=b,m=m,r=r))
json.dump(S,open('/tmp/vf/relief.json','w'),default=float);print(len(S),sum(1 for s in S if s['m']))
