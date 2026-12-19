import sys; sys.path.insert(0,'/tmp/maillot')
import numpy as np
from PIL import Image
from warp import warp, grid_tris
from fill import key_bg, fill_holes
src=key_bg(Image.open('/tmp/maillot/photo.png'))
def mirT(r): return [(680-x,y) for x,y in r][::-1]
def mirP(r): return [(1002-x,y) for x,y in r][::-1]
# corps : épaules / aisselles / bas
BT=[[(150,72),(262,45),(340,30),(418,45),(530,72)],[(152,215),(262,215),(340,215),(418,215),(528,215)],[(185,508),(262,510),(340,512),(418,510),(495,508)]]
BP=[[(235,62),(350,40),(500,85),(650,40),(767,62)],[(195,500),(360,500),(500,500),(640,500),(807,500)],[(215,1180),(360,1150),(500,1105),(640,1150),(788,1180)]]
# manche gauche (vue de face : à gauche de l'image)
ST=[[(22,103),(86,88),(150,72)],[(42,149),(96,147),(151,143)],[(62,195),(107,205),(152,215)]]
SP=[[(0,612),(0,200),(235,62)],[(80,612),(95,420),(215,280)],[(160,612),(180,560),(195,500)]]
tris=grid_tris(BT,BP)+grid_tris(ST,SP)+grid_tris([mirT(r) for r in ST],[mirP(r) for r in SP])
im=warp(src,680,540,tris)
im.save('/tmp/maillot/out/front_raw.png'); fill_holes(im).save('/tmp/maillot/out/front.png')
