import pickle,io,sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
PX=30
def gris(m):return m@np.array([.3,.59,.11])
def flou(m,r):
    return np.asarray(Image.fromarray(np.uint8(m.clip(0,255))).filter(ImageFilter.BoxBlur(r)),float)
def aligne(P,Q,w,lim,n):  # P: position transversale (px), Q: -0.5..0.5 le long, w poids ; cherche décalage t(haut/bas) linéaire
    best=None;T=np.linspace(-lim,lim,n)
    return T
def pentes(im):
    """décalages (px) : t1 haut, t2 bas (droite moins gauche) et s1 gauche, s2 droite (bas moins haut)"""
    g=flou(gris(im),1);H,W=g.shape;gy=np.zeros_like(g);gx=np.zeros_like(g);gy[1:-1]=g[2:]-g[:-2];gx[:,1:-1]=g[:,2:]-g[:,:-2]
    def cherche(e,autre,pos,le,trav,LT,LE):
        k=(abs(e)>18)&(abs(e)>2.2*abs(autre));y,x=np.where(k)
        if len(y)<400:return 0,0,0
        if len(y)>40000:
            s=np.random.default_rng(0).choice(len(y),40000,False);y,x=y[s],x[s]
        w=np.sign(e[y,x])*np.minimum(abs(e[y,x]),60);P=(y if pos else x).astype(float);Q=(x if pos else y)/LE-.5;V=P/LT
        def sc(t,u):
            p=((P-Q*(t*(1-V)+u*V))+LT*.2).astype(int).clip(0,int(LT*1.4));b=np.bincount(p,w,int(LT*1.4)+1);b=np.convolve(b,[.5,1,.5],'same');return (b*b).sum()
        z=sc(0,0);best=(z,0,0);m=.13*LE
        for pas,ray in((m/7,7),(m/21,2),(m/63,2),(max(.4,m/190),2)):
            _,a,c=best
            for i in range(-ray,ray+1):
                for j in range(-ray,ray+1):
                    t,u=a+i*pas,c+j*pas
                    if abs(t-u)>.16*LE:continue
                    q=sc(t,u)
                    if q>best[0]:best=(q,t,u)
        return best[1],best[2],best[0]/max(z,1)
    t=cherche(gy,gx,True,None,None,H,W);s=cherche(gx,gy,False,None,None,W,H);return t,s
def droit(im):
    H,W=im.shape[:2]
    for tour in range(2):
        (t1,t2,_),(s1,s2,_)=pentes(im)
        Y,X=np.mgrid[0:H,0:W].astype(float);v=Y/H;u=X/W
        x=X+(v-.5)*(s1*(1-u)+s2*u);y=Y+(u-.5)*(t1*(1-v)+t2*v)
        i=x.clip(0,W-1.01);j=y.clip(0,H-1.01);a=i.astype(int);b=j.astype(int);p=(i-a)[...,None];q=(j-b)[...,None];I=im.astype(float)
        im=(I[b,a]*(1-p)+I[b,a+1]*p)*(1-q)+(I[b+1,a]*(1-p)+I[b+1,a+1]*p)*q
    return im,(t1/W,t2/W,s1/H,s2/H)
if __name__=='__main__':
    sys.path.insert(0,'/tmp/vf');import pl3
    D=pickle.load(open('/tmp/vf/murs.pkl','rb'));I=[]
    for n,w in enumerate(D):
        print(n,'l %.1f h %.1f'%(w['l'],w['h']),len(w['C']),end=' | ')
        s,r,p=max(w['C'],key=lambda c:c[0]);im=np.asarray(Image.open(io.BytesIO(p)).convert('RGB'));d,_=droit(im);w['n']=n
        I.append((n,Image.fromarray(np.uint8(np.concatenate([im,np.zeros((len(im),6,3)),d],1)))))
    m=len(I)//3
    for k in range(3):pl3.planche(I[k*m:(k+1)*m if k<2 else None],f'/tmp/vf/g{k}.jpg',h=300)
