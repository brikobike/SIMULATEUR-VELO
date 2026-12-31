import json,urllib.request
from concurrent.futures import ThreadPoolExecutor
V=dict(Toulon=(5.931,43.124),Annecy=(6.129,45.899),Bruxelles=(4.352,50.847),Gerone=(2.824,41.983),Florence=(11.255,43.770),Berlin=(13.390,52.520),Amsterdam=(4.895,52.370),Londres=(-0.128,51.508),Girardot_Colombie=(-74.80,4.30),Bogota=(-74.075,4.598),New_York=(-73.985,40.750),Montreal=(-73.560,45.505),Boulder=(-105.279,40.017),Tokyo=(139.767,35.681),Sydney=(151.209,-33.868),Marrakech=(-7.989,31.629),Alpe_dHuez=(6.069,45.092),Bormio=(10.370,46.467),Le_Cap=(18.424,-33.925),Rio=(-43.180,-22.905))
def f(kv):
    n,(x,y)=kv;d=.006
    try:
        F=json.load(urllib.request.urlopen(f'https://api.panoramax.xyz/api/search?limit=1000&bbox={x-d},{y-d*.7},{x+d},{y+d*.7}',timeout=40))['features'];return n,len(F),sum((q['properties'].get('pers:interior_orientation')or{}).get('field_of_view')==360 for q in F)
    except Exception as e:return n,str(e)[:60],0
with ThreadPoolExecutor(5) as e:
    for r in e.map(f,V.items()):print(*r)
