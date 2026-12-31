import json,math,numpy as np
from PIL import Image
M=json.load(open('/tmp/mour/murs.json'));R=json.load(open('/tmp/mour/bat.json'));lat0,lon0=json.load(open('/tmp/mour/o.json'));kx=math.cos(math.radians(lat0))*111320
F={f['id']:f for f in json.load(open('/tmp/mour/all.json'))};V=[]
xz=lambda la,lo:((lo-lon0)*kx,(lat0-la)*110540)
def vue(nom,pid,cible,dy,fov=78):
    f=F[pid];lo,la=f['geometry']['coordinates'][:2];c=xz(la,lo);t=[xz(*M[str(k)]['w']) for k in cible];t=(sum(a[0] for a in t)/len(t),sum(a[1] for a in t)/len(t))
    brg=math.degrees(math.atan2(t[0]-c[0],-(t[1]-c[1])));V.append(dict(nom=nom,x=c[0],z=c[1],brg=brg,tilt=dy,fov=fov))
    im=np.asarray(Image.open(f'/tmp/mour/hd_{pid}.jpg').convert('RGB'));h,w=im.shape[:2];az=f['properties']['view:azimuth'];W,H=1100,760;fl=H/2/math.tan(math.radians(fov/2))
    X,Y=np.meshgrid(np.arange(W)-W/2,H/2-np.arange(H));t=math.radians(dy);y=Y*math.cos(t)+fl*math.sin(t);d=fl*math.cos(t)-Y*math.sin(t)
    b=brg+np.degrees(np.arctan2(X,d));px=((b-az+180)%360)/360*w;py=(90-np.degrees(np.arctan2(y,np.hypot(X,d))))/180*h
    Image.fromarray(im[np.clip(py.astype(int),0,h-1),px.astype(int)%w]).save(f'/tmp/mour/reel-{nom}.jpg',quality=90)
vue('beer',M['13611']['photo'],[13611,13616],14);vue('beer2',M['13608']['photo'],[13608],10);vue('place',M['14243']['photo'],[14246,14245],16);vue('place2',M['14247']['photo'],[14247,14248],10)
json.dump(V,open('/tmp/mour/vues.json','w'));print(V)
