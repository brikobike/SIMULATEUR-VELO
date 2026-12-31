import json,math,urllib.request,os,sys
import numpy as np
from PIL import Image,ImageDraw
from concurrent.futures import ThreadPoolExecutor
R=json.load(open('/tmp/mour/bat.json'));P=json.load(open('/tmp/mour/route.json'))
B={b['id']:b for b in R['B']}
J=json.load(open('/tmp/mour/o.json')) if os.path.exists('/tmp/mour/o.json') else None
lat0,lon0=J
kx=math.cos(math.radians(lat0))*111320
XZ=lambda lo,la:((lo-lon0)*kx,(lat0-la)*110540)
F=[f for f in json.load(open('/tmp/mour/all.json')) if 'ovh' in f['assets']['sd']['href'] and (f['properties'].get('pers:interior_orientation')or{}).get('field_of_view')==360]
C=[(XZ(*f['geometry']['coordinates'][:2]),f) for f in F]
ids=[int(a) for a in sys.argv[1].split(',')]
def walls(b):
    p=b['pts'];A=sum(p[i][0]*p[(i+1)%len(p)][1]-p[(i+1)%len(p)][0]*p[i][1] for i in range(len(p)))
    if A<0:p=p[::-1]
    for i in range(len(p)):
        a,c=p[i],p[(i+1)%len(p)];L=math.hypot(c[0]-a[0],c[1]-a[1])
        if L>4: yield i,a,c,L,((c[1]-a[1])/L,-(c[0]-a[0])/L)
def cross(a,b,c,d):
    o=lambda p,q,r:(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
    return o(a,b,c)*o(a,b,d)<0 and o(c,d,a)*o(c,d,b)<0
def visible(m,cam,me):
    m2=(m[0]+(cam[0]-m[0])*.03,m[1]+(cam[1]-m[1])*.03)
    return not any(cross(m2,cam,b['pts'][i-1],b['pts'][i]) for b in B.values() for i in range(len(b['pts'])))
T=[]
for k in ids:
    best=None
    for i,a,c,L,n in walls(B[k]):
        m=((a[0]+c[0])/2,(a[1]+c[1])/2)
        for cam,f in C:
            v=(cam[0]-m[0],cam[1]-m[1]);d=math.hypot(*v)
            if d>45 or d<4:continue
            co=(v[0]*n[0]+v[1]*n[1])/d
            if co<.35:continue
            sc=co*min(L,12)/max(d,B[k]['h']*.6)
            if (best is None or sc>best[0]) and visible(m,cam,k):best=(sc,a,c,L,n,cam,f,d)
    print(k,'mur',best and (round(best[3],1),'photo à',round(best[7],1),'m',best[6]['properties']['datetime'][:10]));
    if best:T.append((k,best))
fs={b[6]['id']:b[6] for _,b in T}
def dl(f):
    q=f'/tmp/mour/hd_{f["id"]}.jpg'
    if not os.path.exists(q):open(q,'wb').write(urllib.request.urlopen(f['assets']['hd']['href'],timeout=60).read())
with ThreadPoolExecutor(3) as e:list(e.map(dl,fs.values()))
tiles=[]
for k,(sc,a,c,L,n,cam,f,d) in T:
    im=np.asarray(Image.open(f'/tmp/mour/hd_{f["id"]}.jpg').convert('RGB'));h,w=im.shape[:2];az=f['properties']['view:azimuth'];H=B[k]['h']+2;s=34
    U,V=np.meshgrid(np.linspace(0,1,int(L*s)),np.linspace(H,-0.3,int(H*s)))
    # vu de l'extérieur : gauche-droite
    U=1-U
    x=a[0]+(c[0]-a[0])*U-cam[0];z=a[1]+(c[1]-a[1])*U-cam[1];y=V-2.3
    brg=np.degrees(np.arctan2(x,-z));px=((brg-az+180)%360)/360*w;py=(90-np.degrees(np.arctan2(y,np.hypot(x,z))))/180*h
    o=Image.fromarray(im[np.clip(py.astype(int),0,h-1),px.astype(int)%w]);o=o.resize((int(o.width*560/o.height),560));ImageDraw.Draw(o).text((6,6),f'{k} h={B[k]["h"]} L={L:.0f}',fill='red');tiles.append(o)
W=2000;x=y=0;pos=[]
for t in tiles:
    if x+t.width>W:x=0;y+=566
    pos.append((x,y));x+=t.width+6
S=Image.new('RGB',(W,y+566))
for t,q in zip(tiles,pos):S.paste(t,q)
S.save('/tmp/mour/facades2.jpg');print(S.size)
OUT={}
for k,(sc,a,c,L,n,cam,f,d) in T:
    ll=lambda x,z:(round(lat0-z/110540,7),round(lon0+x/kx,7))
    p=B[k]['pts'];OUT[k]=dict(c=ll(sum(q[0] for q in p)/len(p),sum(q[1] for q in p)/len(p)),w=ll((a[0]+c[0])/2+n[0]*.3,(a[1]+c[1])/2+n[1]*.3),photo=f['id'])
json.dump(OUT,open('/tmp/mour/murs.json','w'))
