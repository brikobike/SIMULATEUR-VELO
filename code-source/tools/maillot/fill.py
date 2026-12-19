import numpy as np
from PIL import Image, ImageDraw
def key_bg(img):
  im=img.convert('RGB').copy()
  for p in [(0,0),(im.width-1,0),(2,im.height-1),(im.width-3,im.height-1),(im.width//2,2)]:
    ImageDraw.floodfill(im,p,(255,0,255),thresh=40)
  a=np.asarray(im); m=(a[...,0]==255)&(a[...,1]==0)&(a[...,2]==255)
  o=np.dstack([np.asarray(img.convert('RGB')),np.where(m,0,255)]).astype(np.uint8)
  return Image.fromarray(o,'RGBA')
def fill_holes(img, it=200):
  a=np.asarray(img).astype(float); rgb=a[...,:3]*(a[...,3:]>127); w=(a[...,3]>127).astype(float)
  for _ in range(it):
    if w.min()>0: break
    s=np.zeros_like(rgb); n=np.zeros_like(w)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
      s+=np.roll(np.roll(rgb*w[...,None],dy,0),dx,1); n+=np.roll(np.roll(w,dy,0),dx,1)
    new=(w==0)&(n>0); rgb[new]=s[new]/n[new][:,None]; w[new]=1
  return Image.fromarray(np.dstack([rgb,np.full(w.shape,255)]).clip(0,255).astype(np.uint8),'RGBA')
