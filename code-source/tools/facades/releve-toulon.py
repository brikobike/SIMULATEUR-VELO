import json
M=json.load(open('/tmp/mour/murs.json'))
D={14247:('#e3bd92','#a5a99a',5),14248:('#eceae4','#9aa0a0',5),14246:('#d9935c','#8f9482',5),14244:('#e4e1dc','#8a8c8c',6),14243:('#d9935c','#8f9482',4),14245:('#ecd9a6','#b5bcbc',5),14249:('#f1eee6','#9a9aa0',5),14251:('#dd9f74','#7a7468',5),14253:('#e0a052','#77705c',5,'boutique','','#1f8a80'),13616:('#ddd6a4','#a7b0ae',5,'boutique','Élégance Marine','#3a3d42'),13611:('#dfd7a0','#8f9a98',5,'cafe','Temple Beer','#2b2f7e'),13608:('#e2daa6','#a7b0ae',5),13610:('#efe2bd','#c9c4b4',5,'boutique','','#1d8c84'),14252:('#ece0bb','#6fa79c',5,'boutique','','#0f8a94')}
L=[]
for k,d in D.items():
    m=M[str(k)];o=dict(la=m['c'][0],lo=m['c'][1],mur=d[0],vol=d[1],n=d[2])
    if len(d)>3:o['com']=[dict(la=m['w'][0],lo=m['w'][1],k=d[3],n=d[4],c=d[5],t=0)]
    L.append(o)
json.dump(L,open('/tmp/mour/facades.json','w'),ensure_ascii=False);print(len(L))
