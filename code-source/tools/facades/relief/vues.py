import sys,pickle,io,json,numpy as np;sys.path.insert(0,'/home/user/simulateur-velo/convertisseur')
from simvelo.net import Net;from simvelo.builder import Frame;import simvelo.facades as f
from PIL import Image
D=pickle.load(open('/tmp/vf/murs.pkl','rb'));P={r['id'][:8]:r for w in D for _,r,_ in w['C']};net=Net('/tmp/vf/netcache');R=json.load(open('/tmp/vf/t4.json'));F=Frame(*R[0][:2])
V=[('f','d5f4e8cf',(-275,-255)),('h','723fa463',(-268,-251)),('a','344a7a0d',(-266,-328)),('b','35cbee13',(-262,-341)),('c','89667240',(-503,-533)),('d','723fa463',(-281,-262)),('e','fe0d32aa',(-279,-260)),('g','2fff2711',(-262,-342))]
W,H,FO=1100,700,58;out=[]
for n,i,(tx,tz) in V:
    r=P[i];im=np.asarray(Image.open(io.BytesIO(f.charge(net,r['hd']))).convert('RGB'));h,w=im.shape[:2]
    cap=np.degrees(np.arctan2(tx-r['x'],-(tz-r['z'])));fz=H/2/np.tan(np.radians(FO/2));X,Y=np.meshgrid(np.arange(W)-W/2+.5,H/2-np.arange(H)-.5);p=np.radians(9)
    y=Y*np.cos(p)+fz*np.sin(p);z=fz*np.cos(p)-Y*np.sin(p);b=np.degrees(np.arctan2(X,z))+cap-r['yaw'];el=np.degrees(np.arctan2(y,np.hypot(X,z)))
    px=(((b-r['az']+180)%360)/360*w).astype(int)%w;py=((90-el)/180*h).astype(int).clip(0,h-1)
    k=max(1,w//5760);Image.fromarray(im[py,px]).save(f'/tmp/vf/ph-{n}.jpg',quality=93)
    la,lo=F.ll(r['x'],r['z']);out.append(dict(n=n,la=la,lo=lo,cap=float(cap),x=r['x'],z=r['z'],date=r.get('date')));print(n,w,round(float(cap)),r['id'])
json.dump(out,open('/tmp/vf/vues.json','w'))
