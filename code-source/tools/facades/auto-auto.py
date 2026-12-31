# relevé entièrement automatique -> facades-auto.json (mêmes champs que le relevé à l'œil, sans rez-de-chaussée ni enseigne)
import re,sys,json,math,numpy as np
exec(open('volets.py').read().split("\no=f=ok=0")[0])
lat0,lon0=json.load(open('/tmp/mour/o.json'));kx=math.cos(math.radians(lat0))*111320
C=[]
for f in json.load(open('ign.json')):
    g=f['geometry'];r=g['coordinates'][0][0] if g['type']=='MultiPolygon' else g['coordinates'][0];C.append((sum((p[0]-lon0)*kx for p in r)/len(r),sum((lat0-p[1])*110540 for p in r)/len(r),f['properties']))
hx=lambda c:'#%02x%02x%02x'%tuple(srgb(c).astype(int))
L=[];vol=0
for k in sorted({n.split('_')[0] for n in m}):
    b=B[int(k)];c,s=batiment(k)
    if c is None:continue
    x=sum(p[0] for p in b['pts'])/len(b['pts']);z=sum(p[1] for p in b['pts'])/len(b['pts']);q=min(C,key=lambda c:math.hypot(c[0]-x,c[1]-z))[2]
    an=int((q.get('date_d_apparition') or '1900')[:4]);n=max(1,round(b['h']/(3.7 if an<1950 else 3.0)))
    o=dict(la=round(lat0-z/110540,6),lo=round(lon0+x/kx,6),mur=hx(c),n=n)
    V=[v[2] for j in range(4) if f'{k}_{j}' in m and vue(f'{k}_{j}') and (v:=lire(f'{k}_{j}',b['h']))[2] is not None]
    if len(V)>=2 and np.hypot(*(np.array(V)-np.median(V,0))[:,1:].T).max()<10:o['vol']=hx(np.median(V,0)+np.array([10,0,0]));vol+=1
    L.append(o)
json.dump(L,open('facades-auto.json','w'));print(len(L),'bâtiments relevés, volets',vol)
