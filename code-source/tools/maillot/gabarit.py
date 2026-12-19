import json,numpy as np,sys
from PIL import Image,ImageDraw
m=json.load(open('meta.json')); b=open('body.bin','rb').read()
def g(k):
  off,dt,sh=m['layout'][k]; n=int(np.prod(sh)); return np.frombuffer(b,dtype=np.dtype(dt),count=n,offset=off).reshape(sh)
pos=g('pos').astype(float)/10000; tag=g('tag'); idx=g('idx'); nrm=g('nrm').astype(float)/127
ci=[i for i,e in enumerate(m['mats']) if e['name']=='CLOTHING'][0]
tris=[]
for s,c,mi in m['groups']:
  if mi==ci: tris.append(idx[s:s+c].reshape(-1,3))
tris=np.concatenate(tris)
top=tris[(tag[tris]<0.5).all(1)]
X,YT,H=0.34,0.78,0.54; W=1360; S=1000  # px per m
im=Image.new('RGB',(W,540),'white'); d=ImageDraw.Draw(im)
for t in top:
  p=pos[t]; n=nrm[t].mean(0)
  if n[2]>=-0.05:
    d.polygon([((x+X)*S,(YT-y)*S) for x,y,z in p],fill=(200,200,200),outline=(150,150,150))
  if n[2]<=0.05:
    d.polygon([(680+(X-x)*S,(YT-y)*S) for x,y,z in p],fill=(200,200,200),outline=(150,150,150))
d.line([(680,0),(680,540)],fill='red')
im.save('out/gabarit.png'); print(len(top))
