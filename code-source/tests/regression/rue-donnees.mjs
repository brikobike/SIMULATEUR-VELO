// Lecture des commerces, cimetières et points d'eau : réponses OpenStreetMap et IGN imitées (serveurs publics souvent saturés).
import { fetchRue, shopKind, waterKind } from '../../src/ruedata.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'OK     ' : 'ÉCHEC  ') + m); if (!c) bad = 1; };
const la0 = 44, lo0 = 5, kx = Math.cos(la0 * Math.PI / 180) * 111320, G = (x, z) => ({ lat: la0 - z / 110540, lon: lo0 + x / kx }), C = (x, z) => { const g = G(x, z); return [g.lon, g.lat]; };
const node = (id, x, z, tags) => ({ type: 'node', id, ...G(x, z), tags }), carre = (x, z, d) => [[x, z], [x + d, z], [x + d, z + d], [x, z + d], [x, z]];
const elements = [node(1, 100, 12, { amenity: 'cafe', name: 'Café du Centre' }), node(2, 120, -14, { shop: 'bakery' }), node(3, 200, 300, { shop: 'bakery', name: 'Trop loin' }), node(4, 140, 10, { shop: 'vacant' }), node(5, 160, 10, { shop: 'car_repair' }),
  node(6, 400, 20, { amenity: 'drinking_water' }), node(7, 500, 20, { amenity: 'fountain' }), node(8, 600, 20, { amenity: 'fountain', drinking_water: 'no' }), node(9, 180, 12, { amenity: 'restaurant', outdoor_seating: 'no' }),
  { type: 'way', id: 10, tags: { landuse: 'cemetery', religion: 'christian' }, geometry: carre(700, 60, 50).map(q => G(...q)) }, { type: 'way', id: 11, tags: { landuse: 'cemetery', religion: 'jewish' }, geometry: carre(900, 60, 40).map(q => G(...q)) }];
const ignCem = [{ geometry: { type: 'MultiPolygon', coordinates: [[carre(703, 62, 50).map(q => C(...q))]] }, properties: { cleabs: 'a', nature: 'Civil' } }];
const ignEau = [{ geometry: { type: 'Point', coordinates: C(405, 24) }, properties: { cleabs: 'b', nature: 'Fontaine' } }, { geometry: { type: 'Point', coordinates: C(800, -20) }, properties: { cleabs: 'c', nature: 'Fontaine' } }];
let panne = false; globalThis.fetch = async (u) => { u = String(u); if (/geopf/.test(u)) return { ok: true, json: async () => ({ features: /cimetiere/.test(u) ? ignCem : ignEau }) }; if (panne) return { ok: false, status: 504 }; return { ok: true, json: async () => ({ elements }) }; };
const pts = []; for (let x = 0; x <= 1000; x += 10) { const g = G(x, 0); pts.push([g.lat, g.lon, 100]); }
const r = await fetchRue(pts);
ok(r.ok && r.S.length === 3 && r.S.some(s => s[2] === 'cafe' && s[3] === 'Café du Centre' && s[4] === 1) && r.S.some(s => s[2] === 'resto' && s[4] === 0), `commerces ouverts au bord de la route seulement (${r.S.length})`);
ok(r.C.length === 2 && r.C.some(c => c[0] === 1) && r.C.some(c => c[0] === 0), 'cimetière connu des deux sources dessiné une seule fois, sans croix pour un cimetière juif');
ok(r.W.length === 3 && r.W.filter(w => w[2] === 2).length === 1, 'eau potable confirmée, fontaines à part, eau non potable écartée');
ok(waterKind({ amenity: 'drinking_water', access: 'private' }) === 0 && shopKind({ shop: 'vacant' }) === null, 'accès privé et boutique vide écartés');
// OpenStreetMap en panne : cimetières et fontaines de l'IGN quand même, réponse marquée incomplète (redemandée plus tard)
panne = true; const T0 = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => T0(f, Math.min(ms, 5), ...a);
const q = await fetchRue(pts); globalThis.setTimeout = T0;
ok(q && !q.ok && q.C.length === 1 && q.W.length === 2, 'OpenStreetMap en panne : IGN seul, à redemander');
process.exit(bad);
