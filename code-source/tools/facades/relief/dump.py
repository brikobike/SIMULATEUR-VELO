import sys,json,pickle;sys.path.insert(0,'/home/user/simulateur-velo/convertisseur')
from simvelo.builder import Builder;from simvelo.net import Net;import simvelo.facades as f
D=[]
o=f.choisir
f.lancer=None
src=open(f.__file__).read()
class W(f.Mur):
    def __init__(s,*a):super().__init__(*a);D.append(s)
f.Mur=W
b=Builder('d',[tuple(p) for p in json.load(open(sys.argv[1]))],net=Net('/tmp/vf/netcache'),ortho=False);b.build()
pickle.dump([dict(a=w.a,c=w.c,l=w.l,n=w.n,y0=w.y0,h=w.h,C=[(s,{k:v for k,v in r.items() if k not in('bon',)},p) for s,r,p in w.C]) for w in D if w.C],open(sys.argv[2],'wb'))
print(len([w for w in D if w.C]),sum(len(w.C) for w in D))
