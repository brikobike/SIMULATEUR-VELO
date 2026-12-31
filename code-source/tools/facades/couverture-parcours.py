import json,re,struct,math,urllib.request,urllib.parse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
s=open('/home/user/simulateur-velo/code-source/src/pack.js').read();a,b=re.search(r"KM = '(\w+)', KA = '(\w+)'",s).groups();k=bytes(x^y for x,y in zip(bytes.fromhex(a),bytes.fromhex(b)))
d=open('/tmp/pret/mourillon.simvelo','rb').read();print(d[:8])
if d[:8]==b'SIMVELO3':d=d[76+struct.unpack('<I',d[72:76])[0]:]
p=AESGCM(k).decrypt(d[8:20],d[20:],None);H=json.loads(p[12:12+struct.unpack('<I',p[8:12])[0]]);P=H['route']['pts'];json.dump(P,open('/tmp/pret/route.json','w'))
KX=81200;D=lambda a,b:math.hypot((a[0]-b[0])*111200,(a[1]-b[1])*KX)
print(H['name'],H.get('km'),len(P),P[0],P[-1],H.get('created'),H.get('generator'))
# un point tous les 10 m
S=[];acc=0;nx=0
for i in range(1,len(P)):
    L=D(P[i-1],P[i])
    while L and nx<=acc+L:
        f=(nx-acc)/L;S.append((nx,P[i-1][0]+f*(P[i][0]-P[i-1][0]),P[i-1][1]+f*(P[i][1]-P[i-1][1])));nx+=10
    acc+=L
la=[x[1] for x in S];lo=[x[2] for x in S];B=(min(lo)-.001,min(la)-.001,max(lo)+.001,max(la)+.001);print('long',round(acc),'emprise',B)
def q(b):return json.load(urllib.request.urlopen('https://api.panoramax.xyz/api/search?limit=1000&bbox='+','.join(map(str,b)),timeout=50))['features']
n=6;T=[(B[0]+(B[2]-B[0])*i/n,B[1]+(B[3]-B[1])*j/n,B[0]+(B[2]-B[0])*(i+1)/n,B[1]+(B[3]-B[1])*(j+1)/n) for i in range(n) for j in range(n)]
with ThreadPoolExecutor(5) as e:F={f['id']:f for r in e.map(q,T) for f in r}
F=list(F.values());host=lambda f:f['assets']['sd']['href'].split('/')[2]
print('photos',len(F),Counter((host(f)[:25],f['properties']['datetime'][:4]) for f in F))
W=[];st=0
while True:
    u=urllib.parse.urlencode(dict(service='WFS',version='2.0.0',request='GetFeature',typeName='BDTOPO_V3:batiment',count=5000,startIndex=st,outputFormat='application/json',bbox=f"{B[1]},{B[0]},{B[3]},{B[2]},urn:ogc:def:crs:EPSG::4326"))
    r=json.load(urllib.request.urlopen('https://data.geopf.fr/wfs/ows?'+u,timeout=50))['features'];W+=r;st+=5000
    if len(r)<5000:break
G=[(f['geometry']['coordinates'][1],f['geometry']['coordinates'][0]) for f in F];Gi=[g for g,f in zip(G,F) if 'openstreetmap' not in host(f)]
bat=[]
for w in W:
    c=[(y,x) for poly in w['geometry']['coordinates'] for x,y,*_ in poly[0]]
    m=min((min(D(v,(x[1],x[2])) for v in c),x[0]) for x in S)
    if m[0]<25:bat.append((m[1],m[0],c,w['properties']))
uniq=len(bat)
ph=[min((D(v,g) for v in b[2] for g in G),default=1e9)<30 for b in bat];phi=[min((D(v,g) for v in b[2] for g in Gi),default=1e9)<30 for b in bat]
print('batiments <25 m',uniq,'avec photo <30 m',sum(ph),'dont accessibles',sum(phi),'materiau mur connu',sum((b[3].get('materiaux_des_murs')or'') not in('','00') for b in bat))
for km in range(0,int(acc)//500+1):
    I=[i for i,b in enumerate(bat) if km*500<=b[0]<(km+1)*500];X=[x for x in S if km*500<=x[0]<(km+1)*500]
    print(f'{km*.5:.1f} km  bat {len(I):3}  photo {sum(ph[i] for i in I):3} (acces {sum(phi[i] for i in I)})  route<20m {sum(min((D((x[1],x[2]),g) for g in G),default=1e9)<20 for x in X)}/{len(X)}',tuple(round(v,5) for v in X[0][1:]) if X else '')
u=urllib.parse.urlencode(dict(service='WFS',version='2.0.0',request='GetFeature',typeName='BDTOPO_V3:troncon_de_route',count=5000,outputFormat='application/json',bbox=f"{B[1]},{B[0]},{B[3]},{B[2]},urn:ogc:def:crs:EPSG::4326"))
R=json.load(urllib.request.urlopen('https://data.geopf.fr/wfs/ows?'+u,timeout=50))['features'];last=None
for x in S[::5]:
    m=min(((min(D((x[1],x[2]),(c[1],c[0])) for c in f['geometry']['coordinates']),f['properties'].get('nom_voie_ban_gauche') or f['properties'].get('nom_collaboratif_gauche') or '?') for f in R))
    if m[1]!=last and m[1]!='?':print(round(x[0]/1000,2),m[1]);last=m[1]
from PIL import Image,ImageDraw
X=lambda la,lo:((lo-B[0])/(B[2]-B[0])*1200,(B[3]-la)/(B[3]-B[1])*800);im=Image.new('RGB',(1200,800),'white');dr=ImageDraw.Draw(im)
for g,f in zip(G,F):
    x,y=X(*g);dr.ellipse((x-2,y-2,x+2,y+2),fill='gray' if 'openstreetmap' in host(f) else 'red')
dr.line([X(x[1],x[2]) for x in S],fill='blue',width=2)
for i in range(0,len(S),100):dr.text(X(S[i][1],S[i][2]),str(i//100),fill='black')
im.save('/tmp/pret/map.png')
