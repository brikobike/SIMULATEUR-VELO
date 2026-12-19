import numpy as np, os
from PIL import Image, ImageFilter, ImageDraw
W,H=1360,540
NAVY=np.array([43,40,104.]); RED=np.array([222,18,46.]); GREEN=np.array([96,201,150.]); BLK=np.array([22,22,26.])
yy,xx=np.mgrid[0:H,0:W].astype(float)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
img=np.zeros((H,W,3))
for half in (0,1):
  x=xx[:,:680] if half==0 else xx[:,680:]-680; y=yy[:,:680]
  # x « porteur » : -1 = côté droit du cycliste, +1 = côté gauche (devant : à droite de l'image ; dos : à gauche)
  s=(x-340)/190*(1 if half==0 else -1)
  t=ss(250,430,y+28*s)
  c=NAVY*(1-t[...,None])+RED*t[...,None]
  c=c*(1-0.18*np.sin(np.clip(t,0,1)*np.pi)[...,None])  # passage violet un peu plus sombre
  if half==1:   # dos : reflet vert en bas, côté droit du cycliste
    g=np.exp(-(((s+0.75)/0.6)**2+((y-450)/130)**2))*0.62*ss(300,400,y)
    c=c*(1-g[...,None])+GREEN*g[...,None]
  # manches : droite du cycliste verte, gauche bleu marine
  sl=(np.abs(x-340)>185)&(y<240)
  arm=np.where(s<0,1,0)[...,None]
  c=np.where(sl[...,None], GREEN*arm+NAVY*(1-arm), c)
  # col bleu marine
  c=np.where((y<62)[...,None], NAVY*0.85, c)
  img[:,half*680:(half+1)*680]=c
# panneau de côté bleu marine (devant, côté droit du cycliste)
img[60:500,150:186]=NAVY
img[60:500,680+470:680+504]=NAVY
# bas du maillot : bande noire à filets blancs devant, rouge derrière
img[492:,0:680]=BLK; 
for yb in (497,503): img[yb:yb+2,0:680]=(235,235,235)
im=Image.fromarray(img.clip(0,255).astype(np.uint8))
d=ImageDraw.Draw(im)
# poche du dos : liseré vert vertical + bande réfléchissante
d.rectangle((680+336,380,680+344,455),fill=tuple(GREEN.astype(int))); d.rounded_rectangle((680+305,466,680+375,471),radius=2,fill=(205,205,210))
d.line((680+230,372,680+450,372),fill=(160,10,30),width=2)
def cut(src,box,w,pos,rot=0,stretch=1.0):
  c=Image.open(src).convert('RGB').crop(box); a=np.asarray(c).astype(float)
  m=ss(150,215,a.min(-1))*(1-ss(40,90,a.max(-1)-a.min(-1)))
  # blanc touchant le bord du cadrage = fond de la photo, pas une inscription
  bi=Image.fromarray((m>0.3).astype(np.uint8)*255).convert('RGB')
  for px in [(0,0),(bi.width-1,0),(0,bi.height-1),(bi.width-1,bi.height-1)]:
    if bi.getpixel(px)[0]==255: ImageDraw.floodfill(bi,px,(255,0,0))
  q=np.asarray(bi); kill=(q[...,0]==255)&(q[...,1]==0)
  kill=np.asarray(Image.fromarray(kill.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(3)))>0
  m=np.where(kill,0,m)
  wh=np.full(a.shape,245.)
  L=Image.fromarray(np.dstack([wh,m*255]).clip(0,255).astype(np.uint8),'RGBA')
  h=int(L.height*w/L.width*stretch); L=L.resize((w,h),Image.LANCZOS)
  if rot: L=L.rotate(rot,expand=True,resample=Image.BICUBIC)
  im.paste(L,(int(pos[0]-L.width/2),int(pos[1]-L.height/2)),L)
F,B='/tmp/deca/d1.png','/tmp/deca/d0.png'
cut(F,(300,200,592,264),238,(334,138),stretch=0.95)
cut(F,(350,274,594,340),204,(340,188))
cut(F,(300,130,420,195),72,(262,96))
cut(F,(488,128,588,190),66,(420,100))
#cut(F,(320,205,586,258),280,(168,320),rot=90,stretch=0.62)
cut(B,(326,174,598,234),232,(680+340,128))
cut(B,(362,262,574,322),200,(680+340,180))
cut(B,(440,48,596,142),90,(680+340,84),rot=22)
cut(B,(352,278,582,338),230,(680+512,330),rot=-90,stretch=0.8) if False else None
#cut(F,(352,278,582,338),220,(680+487,320),rot=-90,stretch=0.7)
im.save('/tmp/deca/motif-decathlon.png')
im.resize((1024,407),Image.LANCZOS).save('/tmp/deca/motif-decathlon.webp',quality=88)
g=Image.open('/tmp/maillot/out/gabarit.png').convert('L').point(lambda v:255 if v<250 else 0)
Image.composite(im,Image.new('RGB',im.size,'white'),g).save('/tmp/deca/chk.png')
print(os.path.getsize('/tmp/deca/motif-decathlon.webp'))
