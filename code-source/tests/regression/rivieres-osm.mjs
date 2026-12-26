// Cours d'eau et ponts hors de France : réponse OpenStreetMap imitée (serveurs publics souvent saturés), lue puis retrouvée sur le tracé.
import { fetchWater, dec } from '../../src/waterdata.js';
import { buildRoute } from '../../src/route.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'OK     ' : 'ÉCHEC  ') + m); if (!c) bad = 1; };
const la0 = 47.499, lo0 = 19.04, kx = Math.cos(la0 * Math.PI / 180) * 111320, G = (x, z) => ({ lat: la0 - z / 110540, lon: lo0 + x / kx });
// fleuve de 300 m nord → sud, tracé ouest → est, pont de 340 m au milieu ; un îlot ; un ruisseau couvert par le même chemin
const way = (id, tags, p) => ({ type: 'way', id, tags, geometry: p.map(q => G(...q)) }), m = (role, p) => ({ type: 'way', role, geometry: p.map(q => G(...q)) });
const elements = [
  way(1, { waterway: 'river', name: 'Danube', width: '300' }, [[0, -1500], [0, 0], [0, 1500]]),
  way(2, { highway: 'primary', bridge: 'yes', width: '9' }, [[-170, 0], [0, 0], [170, 0]]),
  { type: 'relation', id: 3, tags: { natural: 'water', water: 'river' }, members: [m('outer', [[-150, -1500], [150, -1500], [150, 1500]]), m('outer', [[150, 1500], [-150, 1500], [-150, -1500]]), m('inner', [[-20, 600], [20, 600], [20, 800], [-20, 800], [-20, 600]])] },
  way(4, { waterway: 'stream' }, [[600, -300], [600, 300]])];
let vus = []; globalThis.fetch = async (u) => { vus.push(String(u)); if (/geopf/.test(u)) return { ok: true, json: async () => ({ features: [] }) }; return { ok: true, json: async () => ({ elements }) }; };
const pts = []; for (let x = -1000; x <= 1000; x += 10) { const g = G(x, 0); pts.push([g.lat, g.lon, 105 - (Math.abs(x) < 150 ? 8 : 0)]); }
const w = await fetchWater(pts, { log: console.log });
ok(w?.ok && w.L.some(l => l[1] === 'Danube') && w.B.length === 1 && w.P.length >= 2, `lu : ${w?.L.length} cours d'eau, ${w?.P.length} rives, ${w?.B.length} pont`);
ok(!vus.some(u => /geopf/.test(u)), 'IGN non demandé à l\'étranger');
// l'eau est à gauche de chaque rive : le milieu du fleuve doit être du côté de l'eau, l'îlot non
const side = (x, z) => { let b = 1e9, s = 0; for (const p of w.P.map(dec)) for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], vx = p[i + 1][0] - ax, vz = p[i + 1][1] - az, l = vx * vx + vz * vz, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l)), d = Math.hypot(x - ax - vx * t, z - az - vz * t); if (d < b - 1e-6) { b = d; s = vz * (x - ax) - vx * (z - az); } } return s; };
const o = [(lo0 - w.lo0) * Math.cos(w.la0 * Math.PI / 180) * 111320, -(la0 - w.la0) * 110540];
ok(side(o[0] + 60, o[1] + 40) < 0 && side(o[0] + 200, o[1] + 40) > 0 && side(o[0], o[1] + 700) > 0, 'eau du bon côté des rives, îlot au sec');
const r = buildRoute({ name: 'essai', pts, ponts: w });
ok(r.bridges.length === 1 && Math.abs(r.bridges[0].s1 - r.bridges[0].s0 - 340) < 6, `pont retrouvé (${r.bridges.map(b => Math.round(b.s1 - b.s0) + ' m')})`);
let min = 1e9; for (let i = 0; i < r.n; i++) if (r.br[i]) min = Math.min(min, r.e[i]); ok(min > 104, `chaussée droite d'une rive à l'autre (${min.toFixed(1)} m, rives 105 m, fleuve 97 m)`);
process.exit(bad);
