const { chromium } = require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:320,height:200}});p.setDefaultTimeout(80000);
await p.goto('http://localhost:8765/?nocafe&noregion&q=basse&tod=noon&test=1');await p.waitForFunction(()=>window.__ready&&window.__dbg?.route());
const L=await p.evaluate(()=>__dbg.route().length);await p.setInputFiles('#gpxfile','/mnt/project-files/simulateur/essais-mourillon/toulon-forts.simvelo');await p.waitForFunction(l=>Math.abs(__dbg.route().length-l)>5,L);
const r=await p.evaluate(()=>{__renderer.render=()=>{};const R=__dbg.route(),T=__dbg.terrain(),S=new Map(),o=[];const step=R.step;
for(let i=Math.round(8050/step);i<9500/step;i+=2){for(const [dx,dz] of [[0,0],[160,0],[-160,0],[0,160],[0,-160]])for(const b of T.real.buildingsIn(R.x[i]+dx,R.z[i]+dz)){let d=1e9;for(const q of b.pts)d=Math.min(d,Math.hypot(q[0]-R.x[i],q[1]-R.z[i]));const k=b.id;if(d<30&&(!S.has(k)||S.get(k).d>d))S.set(k,{id:b.id,d:Math.round(d),s:Math.round(i*step),h:b.h,use:b.use,pts:b.pts.map(q=>q.map(v=>+v.toFixed(1)))});}}
return {len:R.length,first:[R.x[0],R.z[0]],keys:Object.keys(R).slice(0,40),B:[...S.values()],dbg:Object.keys(__dbg)}});
fs.writeFileSync('/tmp/mour/bat.json',JSON.stringify(r));console.log(r.len,r.first,r.keys.join(),r.B.length,r.dbg.join());
for(const x of r.B.sort((a,b)=>a.s-b.s))console.log(x.id,x.s,x.d,x.h,x.use,x.pts.length);await b.close()})();
