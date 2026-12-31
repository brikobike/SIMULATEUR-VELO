import sys,pickle,io,json,numpy as np
sys.path.insert(0,'/tmp/vf')
from PIL import Image,ImageDraw
import pl3
from lire import flou,droit,PX
from det import suites,ecart,enduit
L=np.array([.3,.59,.11])
def liss(v,r):
    k=np.ones(2*r+1);return np.convolve(v,k,'same')/np.convolve(np.ones(len(v)),k,'same')
def otsu(v):
    h,b=np.histogram(v,40);c=(b[1:]+b[:-1])/2;w=np.cumsum(h);m=np.cumsum(h*c);t=w[-1];i=(m[-1]*w/t-m)**2/np.maximum(w*(t-w),1);return c[i[:-1].argmax()]
def lit(im):
    T=[lit1(im,a,b) for a,b in ((1,1),(1,.7),(.7,.8),(1.25,.8),(1.25,1.2))];T=[(note(g,0),-i,g) for i,g in enumerate(T) if g];return max(T,key=lambda t:t[:2])[2] if T else None
def lit1(im,ka=1,kb=1):
    H,W=im.shape[:2];im=np.stack([flou(im[...,k],1) for k in range(3)],-1)
    a0,b0=int(.7*PX),int(H-3.4*PX)
    if b0-a0<2.5*PX:return None
    # enduit : couleur la plus fréquente, luminosité suivie étage par étage
    c=enduit(im);E0=ecart(im,c);ok=E0<34;g=[]
    for y in range(0,H,15):
        s=slice(max(0,y-30),y+30);k=ok[s];g.append(np.median(im[s][k]@L) if k.sum()>200 else np.nan)
    g=np.array(g);v=~np.isnan(g)
    if v.sum()<4:return None
    g=np.interp(np.arange(H),np.arange(0,H,15)[v],g[v]);im=im*((c@L)/g).clip(.5,2)[:,None,None]
    M=(ecart(im,c)/40).clip(0,1);Z=M[a0:b0]
    # rangées et colonnes se précisent l'une l'autre : une ombre ou un câble en travers s'annule
    R=np.ones(b0-a0);X=np.ones(W)
    for t in range(6):
        cx=(Z*R[:,None]).sum(0)/R.sum()
        if t and (1-R).sum()>9:cx=cx-(Z*(1-R)[:,None]).sum(0)/(1-R).sum()
        cx=liss(cx,3);X=(cx>max(.1,ka*otsu(cx))).astype(float)
        if X.sum()<9:return None
        cy=(Z*X).sum(1)/X.sum()-(Z*(1-X)).sum(1)/max(1,(1-X).sum());cy=liss(cy,3)
        R=(cy>max(.1,kb*otsu(cy))).astype(float)
        if R.sum()<9:return None
    et=suites(R>0,int(.6*PX),int(.25*PX));co=suites(X>0,int(.4*PX),int(.18*PX))
    F=[]
    for a,b in et:
        for p,q in co:
            z=Z[a:b,p:q];n=z.mean()
            F.append((a+a0,b+a0,p,q,n))
    dedans=np.mean([f[4] for f in F]) if F else 0
    dehors=(Z*(1-X)).sum()/max(1,(1-X).sum()*len(Z))
    return dict(c=c,F=F,et=et,co=co,net=dedans-dehors,im=im,M=M)
def note(r,h):
    """netteté des fenêtres sur le mur × régularité des étages ; arbres et murs verts écartés"""
    if not r or not r['F']:return -1
    et=[(a+b)/2/PX for a,b in r['et']];d=np.diff(et);d=d[d>1.6]
    if not len(d):return .1*r['net']
    k=max(np.mean([abs(v/p-round(v/p))<.13 and v/p>.8 for v in d]) for p in np.arange(2.5,4.1,.1))
    I=r['im'];v=(I[...,1]>I[...,0]*1.04)&(I[...,1]>I[...,2]*1.12);c=r['c']
    if v.mean()>.3 or c[1]>max(c[0],c[2])*1.03:return -1
    if (r['M']<.8).mean()<.3:return -1
    return r['net']*(.2+.8*k)*min(1,(len(d)+1)/3)*(1 if len(r['co'])>1 else .8)
if __name__=='__main__':
    D=pickle.load(open('/tmp/vf/murs.pkl','rb'));I=[]
    for n in map(int,sys.argv[1].split(',')):
        w=D[n];T=[]
        for s,r,p in w['C']:
            im=np.asarray(Image.open(io.BytesIO(p)).convert('RGB'));d,_=droit(im);g=lit(d)
            T.append((note(g,w['h']),g,s))
        T.sort(key=lambda t:-t[0])
        for q,g,s in T[:2]:
            if not g:continue
            k=Image.fromarray(np.uint8(g['im'].clip(0,255)));dr=ImageDraw.Draw(k);dr.rectangle((0,0,30,30),fill=tuple(int(v) for v in g['c']))
            for a,b,x,y,m in g['F']:dr.rectangle((x,a,y,b),outline='red' if m>.4 else 'yellow',width=4)
            I.append(('%d %.2f'%(n,q),k))
    pl3.planche(I,'/tmp/vf/d.jpg',h=400)
