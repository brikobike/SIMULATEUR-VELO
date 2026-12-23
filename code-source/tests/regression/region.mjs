// Décor de la région (11.72) : lecture d'une réponse OpenStreetMap fabriquée (côte, plage, église, moulin) et moulin Mattei au Cap Corse
import {fetchRegion} from '../../src/region.js';
const g=(a)=>a.map(([lat,lon])=>({lat,lon})), sq=(la,lo,w,h)=>g([[la,lo],[la,lo+w],[la+h,lo+w],[la+h,lo],[la,lo]]);
const els=[{type:'way',id:1,tags:{natural:'coastline'},geometry:g([[52.10,4.26],[52.105,4.265]])},{type:'way',id:2,tags:{natural:'coastline'},geometry:g([[52.105,4.265],[52.11,4.27]])},
{type:'way',id:3,tags:{natural:'beach',surface:'sand'},geometry:sq(52.104,4.262,.002,.002)},{type:'way',id:4,tags:{building:'church',religion:'christian'},geometry:sq(52.104,4.27,.0005,.0002)},
{type:'way',id:5,tags:{building:'mosque',amenity:'place_of_worship',religion:'muslim'},geometry:sq(52.103,4.27,.0005,.0002)},{type:'node',id:6,lat:52.103,lon:4.271,tags:{man_made:'windmill',name:'De Test',wikidata:'Q1'}},{type:'node',id:7,lat:52.104,lon:4.272,tags:{historic:'wayside_cross',name:'x'}}];
globalThis.fetch=async(u,o)=>({ok:true,json:async()=>String(u).includes('wikidata')?{results:{bindings:[]}}:{elements:els}});
let part=0; const r=await fetchRegion([[52.10,4.268],[52.104,4.268],[52.11,4.275]],{log:console.log,part:()=>part++});
import { CORSE_SIGHTS } from '../../src/sightsCorse.js';
const mat = CORSE_SIGHTS.some(s => s.n === 'Moulin Mattei' && s.k === 'mill'); console.log((mat ? 'OK     ' : 'ÉCHEC  ') + 'moulin Mattei');
const ok=mat&&r.ok&&r.ch.length===1&&r.co.lines.length===1&&r.co.beaches.length===1&&!r.co.free&&r.sights.some(s=>s.n==='De Test')&&!r.sights.some(s=>s.n==='X')&&part===1; console.log(ok?'OK     lecture OpenStreetMap':'ÉCHEC  lecture OpenStreetMap',JSON.stringify(r));process.exit(ok?0:1);
