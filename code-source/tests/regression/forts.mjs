// Forts militaires : lecture des réponses de l'IGN et d'OpenStreetMap (fabriquées), sans réseau
import { fetchForts, genre } from '../../src/fortsdata.js';
let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const sq = (la, lo, h, w) => [[lo, la], [lo + w, la], [lo + w, la + h], [lo, la + h], [lo, la]];
const zone = (id, n, det, r, plus = {}) => ({ geometry: { type: 'MultiPolygon', coordinates: [[r]] }, properties: { cleabs: id, nature: 'Ouvrage militaire', nature_detaillee: det, toponyme: n, importance: '4', ...plus } });
const Z = [zone('1', 'Fort de la Colline', 'Fort', sq(45.02, 6.52, .001, .0015)), zone('2', 'Fort sans Forme', null, sq(45.01, 6.50, .00005, .00006)), zone('3', 'Caserne du Centre', null, sq(45.01, 6.51, .001, .001)), zone('4', 'Fort trop Loin', 'Fort', sq(45.2, 6.5, .001, .001))];
const B = [{ geometry: { type: 'Polygon', coordinates: [sq(45.0202, 6.5204, .0003, .0004)] }, properties: { cleabs: 'b1', nature: 'Fort, blockhaus, casemate', hauteur: 6 } }];
const E = [{ type: 'way', id: 9, tags: { historic: 'fort', name: 'Fort sans Forme' }, geometry: sq(45.0099, 6.4995, .0006, .0009).map(([lon, lat]) => ({ lat, lon })) }, { type: 'way', id: 10, tags: { historic: 'castle', castle_type: 'manor' }, geometry: sq(45.0099, 6.4995, .0006, .0009).map(([lon, lat]) => ({ lat, lon })) }];
let osmKo = false; globalThis.setTimeout = ((f) => (g, ms, ...a) => f(g, Math.min(ms, ms > 30000 ? ms : 5), ...a))(globalThis.setTimeout);
globalThis.fetch = async (u) => { u = decodeURIComponent(String(u)); if (/interpreter/.test(u)) return osmKo ? { ok: false, status: 429 } : { ok: true, json: async () => ({ elements: E }) }; return { ok: true, json: async () => ({ features: /commune/.test(u) ? [1] : /zone_d_act/.test(u) ? Z : B }) }; };
const P = [[45.0, 6.5], [45.015, 6.505], [45.03, 6.51]]; let r = await fetchForts(P, { log: console.log }); const n = r.F.map(f => f.n);
dit('forts gardés, caserne et fort trop loin écartés', r.ok && n.length === 2 && n.includes('Fort de la Colline') && n.includes('Fort sans Forme'), n.join());
dit('bâtiment fortifié rangé dans l\'enceinte', r.F.find(f => f.n === 'Fort de la Colline').in?.length === 1);
dit('forme prise dans OpenStreetMap quand l\'IGN n\'a qu\'un point', r.F.find(f => f.n === 'Fort sans Forme').ring?.length === 5);
osmKo = true; r = await fetchForts(P); dit('serveurs occupés : fort gardé sans sa forme, à redemander', !r.ok && r.F.length === 2 && !r.F.find(f => f.n === 'Fort sans Forme').ring);
r = await fetchForts([[43.1075, 5.935], [43.107, 5.94], [43.107, 5.945]]); dit('fort Saint-Louis au Mourillon, avec sa vraie forme', r.F.some(f => f.n === 'Fort Saint-Louis' && f.ring?.length > 10 && f.dr < 80));
dit('genres', genre('Fort Pépin') === 'fort' && genre('', 'Citadelle') === 'citadelle' && genre('Musée du Fort') === null && genre('Batterie Sud') === 'batterie');
process.exit(ko ? 1 : 0);
