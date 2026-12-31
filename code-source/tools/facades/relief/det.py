import sys,pickle,io,json,numpy as np
sys.path.insert(0,'/tmp/vf')
from PIL import Image,ImageDraw
import lire,pl3
from lire import flou,droit,PX
def suites(v,mini,trou):
    """plages vraies de v ; trous plus courts que trou bouchés, plages plus courtes que mini oubliées"""
    R=[];i=0;n=len(v)
    while i<n:
        if v[i]:
            j=i
            while j<n and v[j]:j+=1
            if R and i-R[-1][1]<=trou:R[-1][1]=j
            else:R.append([i,j])
            i=j
        i+=1
    return [r for r in R if r[1]-r[0]>=mini]
def ecart(im,c):
    d=im-c;l=d@np.array([.3,.59,.11]);k=d-l[...,None];return np.sqrt((k**2).sum(-1)*3+np.where(l<0,l*l*.45,l*l*.2))
def enduit(im):
    H=len(im);z=im[int(H*.05):int(H*.75)].reshape(-1,3);q=(z//12).astype(int);k=q[:,0]*484+q[:,1]*22+q[:,2];b=np.bincount(k);
    m=b.argmax();c=z[k==m].mean(0)
    for _ in range(3):c=np.median(z[np.abs(z-c).max(1)<26],0)
    return c
def lit(im):
    im=np.stack([flou(im[...,k],1) for k in range(3)],-1);H,W=im.shape[:2]
    # lumière : l'enduit varie doucement du haut en bas
    c=enduit(im);E=ecart(im,c);clair=(E<30)
    lum=np.array([np.median(im[max(0,y-25):y+25][clair[max(0,y-25):y+25]]@[.3,.59,.11]) if clair[max(0,y-25):y+25].sum()>150 else np.nan for y in range(0,H,25)])
    ok=~np.isnan(lum)
    if ok.sum()<3:return None
    g=np.interp(np.arange(H),np.arange(0,H,25)[ok],lum[ok]);im=im*(c@[.3,.59,.11]/g)[:,None,None];E=ecart(im,c);M=E>30
    part=(E<30).mean()
    bas=int(H-3.0*PX);cov=flou(M[:, int(.03*W):int(.97*W)]*255.,2).mean(1)/255
    et=[r for r in suites(cov>.17,int(.7*PX),int(.12*PX))]
    # une plage trop haute = plusieurs étages reliés (câble, gouttière) : seuil relevé
    F=[]
    for a,b in et:
        if b-a>3.0*PX:
            t=.17
            while t<.6:
                t+=.04;r=suites(cov[a:b]>t,int(.7*PX),int(.1*PX))
                if len(r)>1 and max(q-p for p,q in r)<3.3*PX:break
            F+=[[a+p,a+q] for p,q in r]
        else:F.append([a,b])
    O=[]
    for f,(a,b) in enumerate(F):
        if b>bas+.9*PX:continue
        cc=M[a:b].mean(0)
        for p,q in suites(cc>.42,int(.55*PX),int(.2*PX)):
            r=M[a:b,p:q].mean(1);s=suites(r>.5,int(.6*PX),int(.3*PX))
            if not s:continue
            u,v=max(s,key=lambda t:t[1]-t[0]);O.append([f,p,a+u,q,a+v])
    return dict(c=c,part=part,et=F,O=O,M=M,im=im)
if __name__=='__main__':
    D=pickle.load(open('/tmp/vf/murs.pkl','rb'));I=[]
    for n in map(int,sys.argv[1].split(',')):
        w=D[n];C=sorted(w['C'],key=lambda c:-c[0])[:3]
        for s,r,p in C:
            im=np.asarray(Image.open(io.BytesIO(p)).convert('RGB'));d,_=droit(im);L=lit(d)
            if not L:continue
            k=Image.fromarray(np.uint8(L['im'].clip(0,255)));dr=ImageDraw.Draw(k);dr.rectangle((0,0,30,30),fill=tuple(int(v) for v in L['c']))
            for f,x0,y0,x1,y1 in L['O']:dr.rectangle((x0,y0,x1,y1),outline='red',width=4)
            I.append(('%d %.2f'%(n,L['part']),k))
    pl3.planche(I,'/tmp/vf/d.jpg',h=420)
