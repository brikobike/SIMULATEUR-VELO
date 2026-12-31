# niveaux (période verticale des fenêtres) et volets (couleur dominante de ce qui borde les vitres sombres)
import re,sys,json,numpy as np
sys.argv=['x','.35','86'];exec(open('couleur.py').read().split("if __name__")[0])
B={b['id']:b for b in json.load(open('/tmp/mour/bat.json'))['B']}
D=eval(re.search(r'^D=(\{.*\})$',open('/tmp/desc.py').read(),re.M)[1])
X={13760:(None,'#8f9496',4),14270:(None,None,6),14272:(None,'#a9a6a0',5),14391:(None,None,6),13764:(None,'#8d8f96',4),14015:(None,'#7d5a3c',4),17348:(None,'#8e938c',3),13747:(None,None,1),13761:(None,'#8f949c',4)}
def lire(n,h):
    a=np.load(f'f_{n}.npy').astype(float);H,w=a.shape[:2];a=a[int(H*.06):,int(w*.08):int(w*.92)];s=24
    L=lab(a.reshape(-1,3)).reshape(a.shape);r=L[int(H*.1):int(H*.7),:,0];mur=np.percentile(r,70);somb=L[...,0]<mur*.55
    p=somb.mean(1);p=p[int(H*.04):int(H*.75)];p=np.convolve(p,np.ones(9)/9,'same');p-=np.convolve(p,np.ones(81)/81,'same')
    lag=range(int(2.5*s),int(4.3*s));c=[(p[:-l]*p[l:]).sum()/max(1e-6,(p*p).sum())*len(p)/(len(p)-l) if l<len(p)-20 else -1 for l in lag];i=int(np.argmax(c));per=lag[i]/s
    # volets : pixels à moins de 0,6 m à gauche ou à droite d'une vitre, ni mur ni vitre
    k=int(.6*s);z=np.zeros_like(somb)
    for d in range(4,k):z[:,d:]|=somb[:,:-d];z[:,:-d]|=somb[:,d:]
    m0=np.median(L[int(H*.1):int(H*.7)].reshape(-1,3)[r.ravel()>mur-6],0);q=z&~somb&(np.abs(L[...,0]-m0[0])+np.hypot(L[...,1]-m0[1],L[...,2]-m0[2])>16)&(L[...,0]<m0[0]);q[int(H*.7):]=0;q[:int(H*.1)]=0
    v=np.median(L[q],0) if q.sum()>200 else None
    return per,c[i],v,m0
o=f=ok=0;fb=0;nb=0;tv=ov=0
for k,t in {**D,**X}.items():
    if k not in B: continue
    r=[lire(f'{k}_{j}',B[k]['h']) for j in range(4) if f'{k}_{j}' in m and vue(f'{k}_{j}')]
    nb+=1;base=max(1,round(B[k]['h']/3.2));fb+=base==t[2];line=f'{k} h={B[k]["h"]} vrai {t[2]} hauteur seule {base} '
    if r:
        b=max(r,key=lambda x:x[1]);n=max(1,round((B[k]['h']-.6)/b[0]));o+=1;ok+=n==t[2];line+=f'photo {n} (corr {b[1]:.2f}) '
        vs=[x[2]+np.array([12,0,0]) for x in r if x[2] is not None]
        if vs and t[1]:
            c=np.median(vs,0);T=lab(np.array([int(t[1][i:i+2],16) for i in(1,3,5)]));e=np.hypot(*(c-T)[1:]);tv+=1;ov+=e<12;line+='volets #%02x%02x%02x'%tuple(srgb(c).astype(int))+f' vrai {t[1]} teinte {e:.0f}'
    print(line)
print('niveaux hauteur seule',fb,'/',nb,'photo',ok,'/',o,'volets',ov,'/',tv)
