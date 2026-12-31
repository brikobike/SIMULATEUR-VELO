# plusieurs photos par bâtiment : façades redressées sauvées en npy (4 vues au plus, prises de points différents)
import json,math,urllib.request,os,sys,datetime
import numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
M='/tmp/mour/';O='/tmp/lec/';B={b['id']:b for b in json.load(open(M+'bat.json'))['B']};lat0,lon0=json.load(open(M+'o.json'));kx=math.cos(math.radians(lat0))*111320
F=[f for f in json.load(open(M+'all.json')) if 'ovh' in f['assets']['sd']['href'] and (f['properties'].get('pers:interior_orientation')or{}).get('field_of_view')==360]
C=[(((f['geometry']['coordinates'][0]-lon0)*kx,(lat0-f['geometry']['coordinates'][1])*110540),f) for f in F]
S=[(b['pts'][i-1],b['pts'][i],k) for k,b in B.items() for i in range(len(b['pts']))];S0=np.array([[*a,*c] for a,c,_ in S])
def hit(p,q):
    a,b,c,d=S0.T;o=lambda ax,ay,bx,by,cx,cy:(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
    return bool(np.any((o(*p,*q,a,b)*o(*p,*q,c,d)<0)&(o(a,b,c,d,*p)*o(a,b,c,d,*q)<0)))
def soleil(f):   # azimut et hauteur du soleil, degrés
    t=datetime.datetime.fromisoformat(f['properties']['datetime']);n=t.timetuple().tm_yday;h=t.hour+t.minute/60+lon0/15
    B_=2*math.pi*(n-81)/364;h+=(9.87*math.sin(2*B_)-7.53*math.cos(B_)-1.5*math.sin(B_))/60
    de=math.radians(23.45)*math.sin(2*math.pi*(284+n)/365);la=math.radians(lat0);H=math.radians(15*(h-12))
    al=math.asin(math.sin(la)*math.sin(de)+math.cos(la)*math.cos(de)*math.cos(H));az=math.atan2(math.sin(H),math.cos(H)*math.sin(la)-math.tan(de)*math.cos(la))
    return math.degrees(az)+180,math.degrees(al)
def choix(k,n=4):
    b=B[k];p=b['pts'];A=sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p)));p=p[::-1] if A<0 else p;L=[]
    for i in range(len(p)):
        a,c=p[i-1],p[i];l=math.hypot(c[0]-a[0],c[1]-a[1])
        if l<4:continue
        nn=((c[1]-a[1])/l,-(c[0]-a[0])/l);m=((a[0]+c[0])/2,(a[1]+c[1])/2)
        for cam,f in C:
            v=(cam[0]-m[0],cam[1]-m[1]);d=math.hypot(*v)
            if d>40 or d<4:continue
            co=(v[0]*nn[0]+v[1]*nn[1])/d
            if co<.5:continue
            L.append((co*min(l,12)/max(d,b['h']*.6),i,a,c,l,nn,cam,f,d,co))
    L.sort(key=lambda t:-t[0]);R=[]
    for t in L:
        if len(R)>=n:break
        if any(math.hypot(t[6][0]-r[6][0],t[6][1]-r[6][1])<5 and r[1]==t[1] for r in R):continue
        a,c,cam=t[2],t[3],t[6]
        if sum(hit((a[0]+(c[0]-a[0])*u+(cam[0]-a[0]-(c[0]-a[0])*u)*.03,a[1]+(c[1]-a[1])*u+(cam[1]-a[1]-(c[1]-a[1])*u)*.03),cam) for u in(.25,.5,.75)):continue
        R.append(t)
    return R
def dl(f):
    q=O+f'hd_{f["id"]}.jpg'
    if os.path.exists(M+f'hd_{f["id"]}.jpg'):return M+f'hd_{f["id"]}.jpg'
    if not os.path.exists(q):
        with urllib.request.urlopen(f['assets']['sd' if '--sd' in sys.argv else 'hd']['href'],timeout=60) as r:open(q,'wb').write(r.read())
    return q
if __name__=='__main__':
    ids=[int(x) for x in sys.argv[1].split(',')] if sys.argv[1]!='tous' else [k for k,b in B.items()]
    T={k:choix(k) for k in ids};print('bâtiments',len(T),'avec photo',sum(bool(v) for v in T.values()),'vues',sum(map(len,T.values())))
    fs={t[7]['id']:t[7] for v in T.values() for t in v};print('photos',len(fs),flush=True)
    if '--n' in sys.argv:sys.exit()
    with ThreadPoolExecutor(8) as e:pq=dict(zip(fs,e.map(dl,fs.values())))
    meta=json.load(open(O+'meta.json')) if os.path.exists(O+'meta.json') else {}
    byf={}
    for k,v in T.items():
        for j,t in enumerate(v):byf.setdefault(t[7]['id'],[]).append((k,j,t))
    def trait(fid):
        im=np.asarray(Image.open(pq[fid]).convert('RGB'));h,w=im.shape[:2];f=fs[fid];az=f['properties']['view:azimuth'];sz,sh=soleil(f);r=[]
        g=im[int(h*.66):int(h*.75)].reshape(-1,3)[::50]   # sol, 30 à 45 degrés sous l'horizon
        for k,j,(sc,i,a,c,l,nn,cam,_,d,co) in byf[fid]:
            H=B[k]['h']+1.5;s=24;U,V=np.meshgrid(np.linspace(1,0,int(l*s)),np.linspace(H,-.3,int(H*s)))
            x=a[0]+(c[0]-a[0])*U-cam[0];z=a[1]+(c[1]-a[1])*U-cam[1];y=V-2.3
            px=((np.degrees(np.arctan2(x,-z))-az+180)%360)/360*w;py=(90-np.degrees(np.arctan2(y,np.hypot(x,z))))/180*h
            np.save(O+f'f_{k}_{j}.npy',im[np.clip(py.astype(int),0,h-1),px.astype(int)%w])
            s_=(math.sin(math.radians(sz))*nn[0]-math.cos(math.radians(sz))*nn[1])*math.cos(math.radians(sh))
            r.append((f'{k}_{j}',dict(mur=i,l=round(l,1),h=B[k]['h'],d=round(d,1),co=round(co,2),soleil=round(s_,2),sol=np.median(g,0).tolist(),photo=fid)))
        return r
    with ThreadPoolExecutor(4) as e:
        for r in e.map(trait,byf):meta.update(r)
    json.dump(meta,open(O+'meta.json','w'))
