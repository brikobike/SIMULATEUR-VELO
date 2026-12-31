import json,urllib.request,collections,math,sys
sys.path[:0]=[]
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import re,struct
s=open('/home/user/simulateur-velo/code-source/src/pack.js').read()
a,b=re.search(r"KM = '(\w+)', KA = '(\w+)'",s).groups();k=bytes(x^y for x,y in zip(bytes.fromhex(a),bytes.fromhex(b)))
d=open('/mnt/project-files/simulateur/essais-mourillon/toulon-forts.simvelo','rb').read();print(d[:8])
if d[:8]==b'SIMVELO3': d=d[76+struct.unpack('<I',d[72:76])[0]:]
p=AESGCM(k).decrypt(d[8:20],d[20:],None);L=struct.unpack('<I',p[8:12])[0];H=json.loads(p[12:12+L]);P=H['route']['pts']
print(H['name'],len(P),P[0],P[-1],[x for x in H])
json.dump(P,open('/tmp/mour/route.json','w'))
def q(b):return json.load(urllib.request.urlopen('https://api.panoramax.xyz/api/search?limit=1000&bbox='+','.join(map(str,b)),timeout=60))['features']
from concurrent.futures import ThreadPoolExecutor
B=[(5.920+i*.007,43.096+j*.006,5.927+i*.007,43.102+j*.006) for i in range(9) for j in range(5)]
F={}
with ThreadPoolExecutor(5) as e:
    for r in e.map(q,B):
        for f in r:F[f['id']]=f
F=list(F.values());json.dump(F,open('/tmp/mour/all.json','w'))
I=[f for f in F if 'ovh' in f['assets']['sd']['href'] or 'ign.fr' in f['assets']['sd']['href']];print(len(F),'IGN',len(I))
D=lambda a,b:math.hypot((a[0]-b[0])*111200,(a[1]-b[1])*81200)
n=0;out=[];acc=0
for i,pt in enumerate(P):
    if i:acc+=D(P[i-1],pt)
    m=min(D(pt,(f['geometry']['coordinates'][1],f['geometry']['coordinates'][0])) for f in I)
    a=min(D(pt,(f['geometry']['coordinates'][1],f['geometry']['coordinates'][0])) for f in F);out.append((round(acc),round(m),round(a)))
print('route',round(acc),'m ; <20 m IGN',sum(o[1]<20 for o in out)/len(out),'toutes',sum(o[2]<20 for o in out)/len(out));print(out[::max(1,len(out)//40)])
from PIL import Image,ImageDraw
im=Image.new('RGB',(1260,820),'white');dr=ImageDraw.Draw(im);X=lambda lo,la:((lo-5.92)/.063*1260,(43.126-la)/.030*820)
for f in F:
    x,y=X(*f['geometry']['coordinates'][:2]);dr.ellipse((x-1,y-1,x+1,y+1),fill='red' if f in I else 'gray')
dr.line([X(p[1],p[0]) for p in P],fill='blue',width=2);im.save('/tmp/mour/map.png')
