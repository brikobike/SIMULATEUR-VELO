# couleur du mur : pavés unis de la façade, sans ciel, feuillage ni vitres ; vote entre photos ; s'abstient en cas de doute
import json,sys,numpy as np
from PIL import Image
m=json.load(open('meta.json'));V=json.load(open('verite.json'))
lin=lambda c:np.where((c:=np.asarray(c,float)/255)>.04045,((c+.055)/1.055)**2.4,c/12.92)
def lab(c,L=None):
    x=(lin(c) if L is None else L)@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1,1.089]);f=np.where(x>.008856,np.cbrt(np.maximum(x,1e-9)),7.787*x+16/116)
    return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
def srgb(l):
    f=np.zeros(3);f[1]=(l[0]+16)/116;f[0]=f[1]+l[1]/500;f[2]=f[1]-l[2]/200;x=np.where(f>6/29,f**3,(f-16/116)/7.787)*np.array([.9505,1,1.089])
    r=np.clip(x@np.linalg.inv(np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])),0,1);return np.where(r>.0031308,1.055*r**(1/2.4)-.055,12.92*r)*255
W=float(sys.argv[1]) if len(sys.argv)>1 else .5
LC=float(sys.argv[2]) if len(sys.argv)>2 else 84
def vue(n):
    a=np.load(f'f_{n}.npy').astype(float);h,w=a.shape[:2];a=a[int(h*.12):int(h*.72),int(w*.08):int(w*.92)];q=8;h,w=a.shape[0]//q*q,a.shape[1]//q*q
    if min(h,w)<16:return None
    b=a[:h,:w].reshape(h//q,q,w//q,q,3).swapaxes(1,2).reshape(-1,q*q,3);c=b.mean(1);sd=b.std(1).max(1);r,g,bl=c.T
    ciel=(bl>r+14)&(bl>g+4);vert=(sd>12)&(g>r+1)&(g>bl+6)
    if vert.mean()>.22:return None                    # arbre devant
    ok=~ciel&~vert&(c.max(1)>75)&(c.max(1)<252)&(sd<11)
    if ok.mean()<.10:return None
    k=lin(c[ok]);s=lin(np.array(m[n]['sol']));bal=(s/s.mean())**W;L=lab(None,k/bal)   # blanc réglé en partie sur la chaussée
    d=np.hypot(L[:,None,1]-L[None,:,1],L[:,None,2]-L[None,:,2])<6;i=d.sum(1).argmax();g_=L[d[i]]
    l=np.percentile(g_[:,0],70);l2=min(94,LC+.45*(l-70))   # exposition ramenée à celle d'un mur au soleil : la saturation suit
    return np.median(g_[:,1:],0)*(l2+16)/(l+16),l2,len(g_)/len(L),ok.mean()
def batiment(k):
    R=[]
    for j in range(4):
        n=f'{k}_{j}'
        if n in m and (v:=vue(n)) and v[2]>.45:R.append((m[n]['mur'],*v))
    if not R:return None,'cachée'
    G=max({r[0] for r in R},key=lambda u:sum(r[4]*r[3] for r in R if r[0]==u));S=[r for r in R if r[0]==G]
    C=np.array([r[1] for r in S]);c=np.median(C,0);e=np.hypot(*(C-c).T)
    if len(S)>1 and (e<8).sum()<max(2,len(S)*.6):return None,'photos en désaccord'
    if len(S)==1 and (S[0][3]<.7 or S[0][4]<.2):return None,'une seule photo, douteuse'
    if -14<c[1]<2:c=np.array([np.clip(c[0],-1,3),2.])       # mur bleuté = mur clair à l'ombre
    return np.array([np.median([r[2] for r in S]),*c]),len(S)
if __name__=='__main__':
    n=ok=0;out=[];P=[[0,0,[]],[0,0,[]]]
    for k,t in V.items():
        c,s=batiment(k);T=lab(np.array([int(t[i:i+2],16) for i in(1,3,5)]))
        if c is None:out.append(f'{k} -- {s}');continue
        e=np.hypot(c[1]-T[1],c[2]-T[2]);n+=1;ok+=e<12;q=P[len(out)%2];q[0]+=1;q[1]+=e<12;q[2].append(abs(c[0]-T[0]));out.append(f'{k} {"ok " if e<12 else "NON"} auto #%02x%02x%02x oeil {t} teinte {e:.0f} clarté {c[0]-T[0]:.0f} ({s})'%tuple(srgb(c).astype(int)))
    if '-q' not in sys.argv:print('\n'.join(out))
    print('W',W,'lues',n,'/',len(V),'justes',ok,'| réglage',P[0][:2],'contrôle',P[1][:2],'clarté',round(float(np.mean(P[1][2])),1))
