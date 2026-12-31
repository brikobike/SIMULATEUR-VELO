# couleur du mur lue sans intervention sur la façade redressée ; comparée à la lecture à l'œil
import re,json,subprocess,colorsys,numpy as np
src=open('/tmp/facade.py').read().replace("tiles.append(o)","tiles.append(o);np.save(f'/tmp/mour/f_{k}.npy',im[np.clip(py.astype(int),0,h-1),px.astype(int)%w])").replace("ImageDraw.Draw(o).text","(lambda *a,**q:0)")
open('/tmp/facade_n.py','w').write(src)
ids=[14247,14248,14246,14244,14243,14245,14249,14251,14253,13616,13611,13608,13610,14252]
subprocess.run(['python3','/tmp/facade_n.py',','.join(map(str,ids))],capture_output=True)
D=dict(re.findall(r"(\d{5}):\('(#\w{6})'",open('/tmp/desc.py').read()))
rgb=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
def lab(c):
    c=np.asarray(c,float)/255;c=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1,1.089]);f=np.where(c>.008856,np.cbrt(c),7.787*c+16/116)
    return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
ok=0
for k in ids:
    a=np.load(f'/tmp/mour/f_{k}.npy').astype(float);H=a.shape[0];a=a[int(H*.2):int(H*.75)]   # sans le ciel au-dessus du toit ni le rez-de-chaussée
    p=a.reshape(-1,3);p=p[~((p[:,2]>p[:,0]+12)|(p.max(1)<70)|((p[:,1]>p[:,0]+6)))]        # ni ciel, ni vitres sombres, ni feuillage/stores
    if len(p)<.15*a.shape[0]*a.shape[1]:print(k,'façade cachée : non lue');continue
    q=(p//16).astype(int);u,n=np.unique(q,axis=0,return_counts=True);m=u[n.argmax()];s=p[np.abs(q-m).max(1)<=1];c=np.median(s,0);e=lab(c)-lab(rgb(D[str(k)]));t=np.hypot(e[1],e[2]);ok+=t<12
    print(k,'auto #%02x%02x%02x'%tuple(c.astype(int)),'oeil',D[str(k)],'écart teinte',round(float(t)),'clarté',round(float(e[0])))
print('teinte proche',ok,'/',len(ids))
