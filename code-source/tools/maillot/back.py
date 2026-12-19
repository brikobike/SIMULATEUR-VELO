import numpy as np
from PIL import Image, ImageOps, ImageFilter, ImageDraw
F=Image.open('/tmp/maillot/out/front.png').convert('RGB')
B=ImageOps.mirror(F)
# manches : non inversées (textes lisibles)
for box in [(0,60,175,240),(505,60,680,240)]: B.paste(F.crop(box),box)
# motif croquis pour le dos
pat=Image.new('RGB',(320,195)); pat.paste(F.crop((180,285,336,480)),(0,0)); pat.paste(F.crop((344,285,508,480)),(156,0))                  # nids d'abeille + arches (sans logos)
tile=Image.new('RGB',(320,410)); tile.paste(pat,(0,0)); tile.paste(ImageOps.mirror(pat),(0,195)); tile.paste(pat.crop((0,0,320,40)),(0,390))
tile=tile.resize((300,410))
mask=Image.new('L',(300,410),0); ImageDraw.Draw(mask).rectangle((8,0,292,410),fill=255); mask=mask.filter(ImageFilter.GaussianBlur(6))
B.paste(tile,(190,62),mask)
# col du dos : jaune uni
yel=tuple(np.asarray(F.crop((300,40,330,50))).reshape(-1,3).mean(0).astype(int))
d=ImageDraw.Draw(B); d.rectangle((258,8,422,58),fill=yel)
# VISMA en haut du dos, lease a bike en bas
def cut(box,thr=170):
  c=F.crop(box); a=np.asarray(c).astype(int); m=((a.min(-1)>thr)).astype(np.uint8)*255
  return c, Image.fromarray(m).filter(ImageFilter.GaussianBlur(0.6))


B.save('/tmp/maillot/out/back.png')
D=Image.new('RGB',(1360,540)); D.paste(F,(0,0)); D.paste(B,(680,0)); D.save('/tmp/maillot/out/motif-visma.png')
D.resize((1024,407),Image.LANCZOS).save('/tmp/maillot/out/motif-visma.webp',quality=88)
g=Image.open('/tmp/maillot/out/gabarit.png').convert('L'); m=g.point(lambda v:255 if v<250 else 0)
chk=Image.composite(D,Image.new('RGB',D.size,'white'),m); chk.save('/tmp/maillot/out/motif-chk.png')
import os; print(os.path.getsize('/tmp/maillot/out/motif-visma.webp'))
# --- vraie photo du dos (portée) collée au centre du dos
import sys; sys.path.insert(0,'/tmp/maillot')
from warp import warp, grid_tris
P=Image.open('/tmp/maillot/dos.png')
X0,X1,Y0,Y1=195,485,50,385
DT=[[(X0,Y0),(340,Y0-4),(X1,Y0)],[(X0,Y1),(340,Y1),(X1,Y1)]]
DP=[[(60,140),(630,140),(1300,140)],[(60,1360),(630,1360),(1300,1360)]]
from PIL import ImageEnhance
Pa=np.asarray(P.convert('RGB')).astype(float)
Lb=np.asarray(P.convert('L').filter(ImageFilter.GaussianBlur(110))).astype(float)+1
Fm=np.asarray(F.convert('L').crop((200,250,480,470))).mean()
Pa=Pa*np.clip(Fm/Lb,0.8,3.5)[...,None]
P=ImageEnhance.Color(Image.fromarray(Pa.clip(0,255).astype(np.uint8))).enhance(1.2)
w=warp(P,680,540,grid_tris(DT,DP)).convert('RGB')
m=Image.new('L',(680,540),0); ImageDraw.Draw(m).rectangle((X0+14,0,X1-14,Y1-16),fill=255); m=m.filter(ImageFilter.GaussianBlur(7))
B=Image.open('/tmp/maillot/out/back.png').convert('RGB')
# bas du dos (poches) : motif croquis déjà en place ; on garde le col jaune
B.paste(w,(0,0),m); d=ImageDraw.Draw(B); d.rectangle((258,8,422,50),fill=yel)
B.save('/tmp/maillot/out/back.png')
D=Image.new('RGB',(1360,540)); D.paste(F,(0,0)); D.paste(B,(680,0)); D.save('/tmp/maillot/out/motif-visma.png')
D.resize((1024,407),Image.LANCZOS).save('/tmp/maillot/out/motif-visma.webp',quality=88)
chk=Image.composite(D,Image.new('RGB',D.size,'white'),m0) if False else Image.composite(D,Image.new('RGB',D.size,'white'),Image.open('/tmp/maillot/out/gabarit.png').convert('L').point(lambda v:255 if v<250 else 0))
chk.save('/tmp/maillot/out/motif-chk.png'); print(os.path.getsize('/tmp/maillot/out/motif-visma.webp'))
# bas du maillot : la doublure grise vue sur la photo à plat devient un ourlet noir
a=np.asarray(D).astype(int); yy=np.arange(a.shape[0])[:,None]
lum=a.mean(-1); sat=a.max(-1)-a.min(-1)
m=(yy>455)&(sat<45)&(lum>70)
a[m]=(24,24,24); D=Image.fromarray(a.astype(np.uint8))
D.save('/tmp/maillot/out/motif-visma.png'); D.resize((1024,407),Image.LANCZOS).save('/tmp/maillot/out/motif-visma.webp',quality=88)
Image.composite(D,Image.new('RGB',D.size,'white'),Image.open('/tmp/maillot/out/gabarit.png').convert('L').point(lambda v:255 if v<250 else 0)).save('/tmp/maillot/out/motif-chk.png')
print(os.path.getsize('/tmp/maillot/out/motif-visma.webp'))
