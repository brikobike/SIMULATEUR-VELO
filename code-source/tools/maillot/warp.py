import numpy as np, json, sys
from PIL import Image
def warp(src, W, H, tris, bg=(0,0,0,0)):
  """tris: list of ((d0,d1,d2),(s0,s1,s2)) points (x,y) ; inverse affine per triangle, bilinear sampling"""
  S=np.asarray(src.convert('RGBA')).astype(float); sh,sw=S.shape[:2]
  out=np.zeros((H,W,4)); out[:]=bg
  yy,xx=np.mgrid[0:H,0:W]; P=np.stack([xx+0.5,yy+0.5],-1)
  for D,Sr in tris:
    D=np.array(D,float); Sr=np.array(Sr,float)
    T=np.array([[D[1,0]-D[0,0],D[2,0]-D[0,0]],[D[1,1]-D[0,1],D[2,1]-D[0,1]]])
    if abs(np.linalg.det(T))<1e-6: continue
    Ti=np.linalg.inv(T)
    x0,y0=np.floor(D.min(0)).astype(int); x1,y1=np.ceil(D.max(0)).astype(int)
    x0=max(x0,0);y0=max(y0,0);x1=min(x1,W);y1=min(y1,H)
    if x1<=x0 or y1<=y0: continue
    p=P[y0:y1,x0:x1]-D[0]; uv=p@Ti.T; u,v=uv[...,0],uv[...,1]
    m=(u>=-1e-3)&(v>=-1e-3)&(u+v<=1+1e-3)
    sp=Sr[0]+u[...,None]*(Sr[1]-Sr[0])+v[...,None]*(Sr[2]-Sr[0])
    sx=np.clip(sp[...,0]-0.5,0,sw-1.001); sy=np.clip(sp[...,1]-0.5,0,sh-1.001)
    ix=sx.astype(int); iy=sy.astype(int); fx=(sx-ix)[...,None]; fy=(sy-iy)[...,None]
    c=(S[iy,ix]*(1-fx)*(1-fy)+S[iy,ix+1]*fx*(1-fy)+S[iy+1,ix]*(1-fx)*fy+S[iy+1,ix+1]*fx*fy)
    blk=out[y0:y1,x0:x1]; blk[m]=c[m]
  return Image.fromarray(out.clip(0,255).astype(np.uint8),'RGBA')
def grid_tris(rowsD, rowsS):
  """rows of corresponding points -> triangles between consecutive rows"""
  t=[]
  for r in range(len(rowsD)-1):
    for c in range(len(rowsD[r])-1):
      a,b,cc,d=(r,c),(r,c+1),(r+1,c+1),(r+1,c)
      g=lambda R,k: R[k[0]][k[1]]
      t.append(((g(rowsD,a),g(rowsD,b),g(rowsD,cc)),(g(rowsS,a),g(rowsS,b),g(rowsS,cc))))
      t.append(((g(rowsD,a),g(rowsD,cc),g(rowsD,d)),(g(rowsS,a),g(rowsS,cc),g(rowsS,d))))
  return t
