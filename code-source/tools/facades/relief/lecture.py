"""relevé d'une façade : tout en mètres, x depuis la gauche, y depuis le sol"""
import sys,pickle,io,json,numpy as np
sys.path.insert(0,'/tmp/vf')
from PIL import Image,ImageDraw
import pl3
from lire import flou,droit,PX
from det import suites,ecart
from grille import lit,note,L
hx=lambda c:'#%02x%02x%02x'%tuple(int(round(max(0,min(255,v)))) for v in c)
def releve(im,g,sol=None):
    H,W=im.shape[:2];l,h=W/PX,H/PX;I=g['im'];c=g['c'];E=ecart(I,c);fond=np.median(E[E<30])
    # étages : rangées trop proches réunies, rangée manquante ajoutée quand l'écart vaut deux étages
    R=[[a,b] for a,b in g['et']];i=0
    while i+1<len(R):
        if (R[i+1][0]+R[i+1][1]-R[i][0]-R[i][1])/2<2.15*PX:R[i][1]=R[i+1][1];del R[i+1]
        else:i+=1
    if not R:return None
    hm=np.median([b-a for a,b in R]);Q=[]
    for a,b in R:   # plage trop haute : deux étages ou plus lus d'un bloc
        k=round((b-a)/(3.1*PX)) if b-a>2.75*PX else 1;p=(b-a+1.3*PX)/k if k>1 else 0
        Q+=[[a,b]] if k<2 else [[a+i*p,a+(i+1)*p-1.3*PX] for i in range(k)]
    R=Q
    m=np.array([(a+b)/2 for a,b in R]);d=np.diff(m);pas=np.median([v for v in d if 2.2*PX<v<4.2*PX]) if ((d>2.2*PX)&(d<4.2*PX)).any() else (d.min()/2 if len(d) and 4.6*PX<d.min()<7.4*PX else 3.1*PX)
    ha=np.median([b-a for a,b in R]);N=[]
    for i,(a,b) in enumerate(R):
        N.append([a,b])
        if i+1<len(R):
            e=m[i+1]-m[i];k=round(e/pas)
            for j in range(1,k):y=m[i]+e*j/k;N.append([y-ha/2,y+ha/2])
    while N[0][0]+N[0][1]>2*(pas+.9*PX):y=(N[0][0]+N[0][1])/2-pas;N.insert(0,[y-ha/2,y+ha/2]) if y>.6*PX else None;break
    while (H-(N[-1][0]+N[-1][1])/2)>pas+4.1*PX:y=(N[-1][0]+N[-1][1])/2+pas;N.append([y-ha/2,y+ha/2])
    # colonnes
    C=[[p,q] for p,q in g['co'] if not((p<4 or q>W-4) and q-p<.55*PX)]
    if len(C)>1:   # fenêtre coupée par le bord : c'est celle du voisin
        lm=np.median([q-p for p,q in C]);C=[c for c in C if not((c[0]<4 or c[1]>W-4) and c[1]-c[0]<.8*lm)] or C
    if not C:return None
    B=[];S=[]
    for a,b in N:
        a,b=int(max(0,a)),int(min(H,b));t=[]
        for p,q in C:
            w=(q-p);z=E[a:b]
            if w>1.55*PX:o0,o1=p+w*.25,q-w*.25;s0,s1=(p,o0),(o1,q)   # volets ouverts compris dans la plage
            else:o0,o1=p,q;s0,s1=(p-w*.55,p-2),(q+2,q+w*.55)
            f=[]
            for u,v in (s0,s1):
                u,v=int(max(0,u)),int(min(W,v))
                if v-u>.18*PX:f.append((np.median(z[:,u:v]),u,v))
            t.append(dict(x=(o0+o1)/2,w=o1-o0,cote=[k[0] for k in f],zone=f))
            if len(f)==2 and min(k[0] for k in f)>fond+7:
                for _,u,v in f:S.append(np.median(I[a+4:b-4,u:v].reshape(-1,3),0))
        B.append(t)
    mm=[min(o['cote'])-fond for t in B for o in t if len(o['cote'])==2];md=float(np.median(mm)) if mm else 0
    if md>5.4:S=[np.median(I[int(max(0,a))+4:int(min(H,b))-4,u:v].reshape(-1,3),0) for (a,b),t in zip(N,B) for o in t if len(o['zone'])==2 for _,u,v in o['zone'] if int(min(H,b))-int(max(0,a))>12]
    ouv=len(S)>=max(2,.3*len(N)*len(C)) or (md>5.4 and len(S)>1);vol=np.median(S,0) if ouv else None
    F=[];ferm=[]
    for (a,b),t in zip(N,B):
        a_,b_=int(max(0,a)),int(min(H,b));T=[]
        for o in t:
            u,v=int(o['x']-o['w']*.4),int(o['x']+o['w']*.4);z=I[a_+4:b_-4,max(0,u):v].reshape(-1,3)
            if len(z)<50:T.append([o['x'],o['w'],0]);continue
            k=np.median(z,0);lum=k@L;bleu=(k[2]-k[0])/lum;e=np.percentile(z@L,85)-np.percentile(z@L,15)
            cote=len(o['cote'])==2 and min(o['cote'])>fond+7
            if cote:etat=1
            elif vol is not None and np.abs(k-vol).max()<30:etat=2
            elif lum>62 and bleu<.12 and e<62 and np.abs(k-c).max()>18:etat=2;ferm.append(k)
            else:etat=0
            T.append([o['x'],o['w'],etat])
        F.append([a,b,T])
    tc=c/(c@L);fr=lambda v:np.abs(v/(v@L)-tc).max()
    Z=[]
    for (a,b),t in zip(N,B):
        for o in t:
            z=I[int(max(0,a))+4:int(min(H,b))-4,max(0,int(o['x']-o['w']*.4)):int(o['x']+o['w']*.4)].reshape(-1,3)
            if len(z)>50:
                k=np.median(z,0)
                if k@L>75 and np.percentile(z@L,85)-np.percentile(z@L,15)<48 and fr(k)>.12 and k[2]<k[1]*1.12:Z.append(k)
    if len(Z)>=3 and (vol is None or fr(np.median(Z,0))>1.4*fr(vol)):vol=np.median(Z,0);ferm=Z
    elif vol is not None and fr(vol)<.09 and vol@L>.5*(c@L) and vol@L<.93*(c@L) and md<7:   # même teinte que le mur en plus sombre : une ombre, pas des volets
        vol=None;ouv=False
        for f in F:
            for o in f[2]:o[2]=2 if o[2]==2 else 0
    if vol is None and len(ferm)>=2:vol=np.median(ferm,0)
    if vol is not None:
        for f in F:
            for o in f[2]:
                if o[2]==0 and ouv:o[2]=1      # sur un mur à volets, une fenêtre nue est une lecture ratée
    # balcons : barreaux sombres serrés en bas et de part et d'autre de la fenêtre
    gr=I@L;gx=np.abs(np.gradient(gr,axis=1));out=[]
    for a,b,T in F:
        hh=b-a
        if hh<1.15*PX and a>1.2*PX:a=b-1.6*PX   # haut mangé par l'ombre
        k=0
        if (b-a)>1.75*PX or True:
            y0,y1=int(max(0,b-.75*PX)),int(min(H,b-.05*PX));m0,m1=int(max(0,a+2)),int(max(3,a+.5*PX));r=[]
            for x,w,e in T:
                for s in(-1,1):
                    u=x+s*w*(1.15 if e==1 else .62);v=u+s*.35*PX;u,v=sorted((int(u),int(v)))
                    if u<0 or v>W:continue
                    so=(gr<.62*(c@L));r.append((so[y0:y1,u:v].mean()-so[m0:m1,u:v].mean())*10)
            k=float(np.median(r)) if r else 0
        out.append([round((H-b)/PX,2),round((b-a)/PX,2),round(k,1),[[round(x/PX,2),round(w/PX,2),e] for x,w,e in T]])
    # couleur : enduit au soleil (moitié claire), les autres gardent leur rapport avec lui
    P=im.reshape(-1,3)[(E<26).reshape(-1)];lu=P@L;c2=np.median(P[lu>=np.percentile(lu,55)],0);k=np.clip(max(c2@L,172)/(c2@L),1,1.6);c2=np.minimum(c2*k,238);rap=(c2@L)/(c@L)
    if sol is not None:c2=sol
    teint=lambda v:hx(v*min(rap,1.35))
    # rez-de-chaussée
    ys,ye=int(H-2.3*PX),int(H-1.3*PX);bande=(E[ys:ye]>fond+14).mean(0);G=[[p/PX,q/PX] for p,q in suites(bande>.55,int(.6*PX),int(.25*PX))]
    y=I[int(H-3.5*PX):int(H-2.6*PX)];ez=E[int(H-3.5*PX):int(H-2.6*PX)]
    ens=None
    if (ez>fond+16).mean()>.5:ens=teint(np.median(y[ez>fond+16],0))
    if ens:   # soubassement au soleil ou à l'ombre, de la même teinte que le mur : pas une enseigne
        q=np.array([int(ens[i:i+2],16) for i in(1,3,5)],float);v=q@L
        if v<1 or (np.abs(q/v-c2/(c2@L)).max()<.22 and v>.6*(c2@L)):ens=None
    bb=[f[2] for f in out]
    so=lambda v:1<v<3.6;n=sum(so(f[2]) for f in out if f[0]>4.5) if not any(f[2]>6 for f in out) else 0
    for f in out:f[2]=2 if n>=max(2,len(out)/2) and so(f[2]) and f[0]>4.5 else 1 if f[1]>2.05 else 0
    c2=(lambda v:np.clip(v+(c2-v)*1.12,0,245))(c2@L);return dict(l=round(l,2),h=round(h,2),c=hx(c2),v=teint(vol) if vol is not None else None,f=out,r=[[round(a,2),round(b,2)] for a,b in G],e=ens,md=round(md,1),bb=bb)
def dessin(r,s=PX):
    W,H=int(r['l']*s),int(r['h']*s);k=Image.new('RGB',(W,H),r['c']);d=ImageDraw.Draw(k)
    for y,h,b,T in r['f']:
        for x,w,e in T:
            q=lambda a,z,col:d.rectangle((a*s,H-(y+h)*s,z*s,H-y*s),fill=col)
            if e==1:q(x-w,x+w,r['v'] or '#888')
            q(x-w/2,x+w/2,(r['v'] or '#888') if e==2 else '#26303a')
        d.text((2,H-(y+h)*s),'%.0f'%b,fill='red')
    for a,b in r['r']:d.rectangle((a*s,H-2.4*s,b*s,H),fill='#333')
    if r['e']:d.rectangle((0,H-3.4*s,W,H-2.6*s),fill=r['e'])
    return k
def soleil(T):
    """couleur du mur sur la meilleure photo : partie au soleil, à l'écart des fenêtres, ni ciel ni brûlé"""
    q,im,g=T[0];H=len(im);X=np.ones(im.shape[1],bool)
    for p,r in g['co']:X[max(0,p-20):r+20]=False
    if X.sum()<20:X[:]=True
    z=im[int(.12*H):H-int(3.6*PX)][:,X].reshape(-1,3);l=z@L;c0=g['c'];t0=c0/(c0@L)
    k=(l>45)&(l<243)&(np.abs(z/np.maximum(l,1)[:,None]-t0).max(1)<.32)&((z[:,2]<1.06*l)|(c0[2]>1.1*(c0@L)))
    if k.sum()<400:return np.minimum(c0*np.clip(168/(c0@L),1,2),240)
    z=z[k];l=l[k];a,b=np.percentile(l,(60,97));z=z[(l>=a)&(l<=b)];sa=(z.max(1)-z.min(1))/(z@L);c=np.median(z[(sa>=np.percentile(sa,60))&(sa<=np.percentile(sa,96))],0);return np.minimum(c*np.clip(168/(c@L),1,2),240)
def meilleur(w,G=None):
    T=[]
    for i,(s,r,p) in enumerate(w['C']):
        im=np.asarray(Image.open(io.BytesIO(p)).convert('RGB'))
        if G:im=np.uint8((im*G[i]).clip(0,255))
        d,_=droit(im);g=lit(d);T.append((note(g,w['h']),d,g))
    T.sort(key=lambda t:-t[0]);return T
if __name__=='__main__':
    D=pickle.load(open('/tmp/vf/murs.pkl','rb'));I=[];O={}
    for n in (range(len(D)) if sys.argv[1]=='tout' else map(int,sys.argv[1].split(','))):
        T=meilleur(D[n]);q,d,g=T[0]
        if q<.12:continue
        r=releve(d,g,soleil(T))
        if not r:continue
        O[n]=dict(r,q=round(q,2),i=n);I+=[('%d %.2f'%(n,q),Image.fromarray(np.uint8(g['im'].clip(0,255)))),('',dessin(r))]
    json.dump(O,open('/tmp/vf/rel.json','w'));pl3.planche(I,'/tmp/vf/d.jpg',h=400)
