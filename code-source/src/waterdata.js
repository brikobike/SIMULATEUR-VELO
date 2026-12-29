// Cours d'eau et ponts autour du parcours (12.63, Patrick : « rajouter les cours d'eau et les ponts que l'on traverse en vélo »).
// Cherchés à l'ouverture du parcours, même converti il y a longtemps : IGN BD TOPO en France, OpenStreetMap ailleurs.
// Ce fichier ne dépend ni du moteur 3D ni de la page (essais dans node). Le résultat est gardé sur l'appareil.
import { Trace, wfs, overpass, lines, chain, thin, inFrance, KZ, get, pool, IGN } from './region.js';
export const WATER_V = 1;
const NEAR = 450, WIDE = 1800;     // m autour de la route : ruisseaux ; rives des larges cours d'eau
const CLASSES = { 'Entre 0 et 5 m': 3, 'Entre 5 et 15 m': 9, 'Entre 15 et 50 m': 28, 'Entre 50 et 250 m': 110, 'Plus de 250 m': 300 };
const FLOW = /^(Ecoulement|Canal|Inconnue)/;

const enc = (p) => { const o = []; let x = 0, z = 0; for (const [a, b] of p) { const i = Math.round(a * 4), j = Math.round(b * 4); o.push(i - x, j - z); x = i; z = j; } return o; };
export const dec = (a) => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push([x / 4, z / 4]); } return o; };

// morceaux d'une ligne [[lon, lat]…] à moins de lim du parcours, en mètres
function near(T, c, lim) {
  const out = []; let run = [], last = null;
  const flush = () => { if (run.length > 1) out.push(run); run = []; };
  for (const q of c) {
    const p = T.xz(q[1], q[0]);
    if (last) {
      const n = Math.max(1, Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / 80));
      for (let k = 1; k <= n; k++) { const m = k === n ? p : [last[0] + (p[0] - last[0]) * k / n, last[1] + (p[1] - last[1]) * k / n]; dist(T, m, lim) < lim ? run.push(m) : flush(); }
    } else if (dist(T, p, lim) < lim) run.push(p);
    last = p;
  }
  flush(); return out;
}
const dist = (T, p, lim) => T.dist(T.la0 - p[1] / KZ, T.lo0 + p[0] / T.kx, lim);

// contours fermés → rives orientées (l'eau à gauche), sans les limites communes à deux morceaux de la même rivière
function shores(T, polys) {
  const E = new Map(), K = (p) => Math.round(p[0] * 4) + ',' + Math.round(p[1] * 4);
  for (const poly of polys) poly.forEach((r, ri) => {
    if (r.length < 4) return;
    let p = r.map(q => T.xz(q[1], q[0])), a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
    if ((a > 0) !== (ri === 0)) p = p.reverse();
    if (K(p[0]) !== K(p[p.length - 1])) p.push(p[0]);
    for (let i = 0; i + 1 < p.length; i++) { const u = K(p[i]), v = K(p[i + 1]); if (u === v) continue; if (E.has(v + ';' + u)) E.delete(v + ';' + u); else E.set(u + ';' + v, [p[i], p[i + 1], u, v]); }
  });
  const from = new Map(); for (const e of E.values()) { const l = from.get(e[2]); l ? l.push(e) : from.set(e[2], [e]); }
  const into = new Set([...E.values()].map(e => e[3])), done = new Set(), out = [];
  const walk = (e) => { const c = [e[0]]; while (e && !done.has(e)) { done.add(e); c.push(e[1]); e = (from.get(e[3]) || []).find(n => !done.has(n)); } if (c.length > 2) out.push(c); };
  for (const e of E.values()) if (!into.has(e[2])) walk(e);
  for (const e of E.values()) if (!done.has(e)) walk(e);
  // loin de la route : coupé
  return out.flatMap(c => near(T, c.map(p => [T.lo0 + p[0] / T.kx, T.la0 - p[1] / KZ]), WIDE)).map(c => enc(thin(c, 0.5)));
}

async function ign(T) {
  const [tr, su, po] = await Promise.all([
    wfs('troncon_hydrographique', "(persistance = 'Permanent' OR classe_de_largeur NOT IN ('Entre 0 et 5 m'))", T.boxes(NEAR, 5000), 'geometrie', 'nature,persistance,position_par_rapport_au_sol,classe_de_largeur,sens_de_l_ecoulement,cpx_toponyme_de_cours_d_eau,fictif'),
    wfs('surface_hydrographique', "persistance = 'Permanent' AND (nature LIKE 'Ecoulement%' OR nature = 'Canal')", T.boxes(WIDE, 9000), 'geometrie', 'nature,position_par_rapport_au_sol'),
    wfs('troncon_de_route', "position_par_rapport_au_sol IN ('1','2','3','4')", T.boxes(40, 4000), 'geometrie', 'nature,largeur_de_chaussee,position_par_rapport_au_sol')]);
  const L = [], B = [];
  for (const f of tr) {
    const p = f.properties; if (+p.position_par_rapport_au_sol < 0 || !FLOW.test(p.nature || '')) continue;
    const w = CLASSES[p.classe_de_largeur] || 3.5, name = (p.cpx_toponyme_de_cours_d_eau || '').split('/')[0].trim();
    for (let c of lines(f.geometry)) { if (p.sens_de_l_ecoulement === 'Sens inverse') c = c.slice().reverse(); L.push({ w, name, c }); }
  }
  for (const f of po) for (const c of lines(f.geometry)) {
    const z = (q) => q[2] > -50 ? q[2] : null;
    B.push({ w: +f.properties.largeur_de_chaussee || 0, za: z(c[0]), zb: z(c[c.length - 1]), c });
  }
  const P = su.filter(f => !(+f.properties.position_par_rapport_au_sol < 0)).flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
  return { L, P, B };
}

const OSMW = { river: 14, canal: 9, stream: 2.5, ditch: 2, drain: 2 };
async function osm(T) {
  const line = thin(T.p, 80), L = [], P = [], B = [], seen = new Set(), step = 220;
  for (let i = 0; i < line.length - 1; i += step) {
    const S = line.slice(i, i + step + 1).map(([x, z]) => (T.la0 - z / KZ).toFixed(4) + ',' + (T.lo0 + x / T.kx).toFixed(4)).join(','), A = (r) => `(around:${r},${S})`;
    const q = `[out:json][timeout:50];(way["waterway"~"^(river|canal|stream)$"]["tunnel"!~"."]["intermittent"!="yes"]${A(NEAR)};way["highway"]["bridge"]["bridge"!="no"]${A(40)};`
      + `way["natural"="water"]["water"~"^(river|canal|oxbow)$"]${A(WIDE)};way["waterway"="riverbank"]${A(WIDE)};relation["natural"="water"]["water"~"^(river|canal)$"]${A(WIDE)};relation["waterway"="riverbank"]${A(WIDE)};);out tags geom;`;
    for (const e of await overpass(q)) {
      if (seen.has(e.type + e.id)) continue; seen.add(e.type + e.id);
      const t = e.tags || {}, c = (e.geometry || []).filter(Boolean).map(g => [g.lon, g.lat]);
      if (e.type === 'relation') {
        const parts = (r) => chain((e.members || []).filter(m => m.type === 'way' && (m.role === 'inner') === r && m.geometry).map(m => m.geometry.filter(Boolean).map(g => [g.lon, g.lat])), true).filter(r => r.length > 3);
        for (const r of parts(false)) P.push([r]); for (const r of parts(true)) P.push([[], r]);   // un îlot seul est retourné comme un trou
      } else if (t.highway) { if (c.length > 1) B.push({ w: parseFloat(t.width) || 0, za: null, zb: null, c }); }
      else if (t.waterway && t.waterway !== 'riverbank') { if (c.length > 1) L.push({ w: Math.min(300, parseFloat(t.width) || OSMW[t.waterway]), name: t.name || '', c }); }
      else if (c.length > 3) P.push([c]);
    }
  }
  return { L, P, B };
}

// Le rectangle « France » déborde sur les voisins, où l'IGN n'a presque rien : hors des zones sûres, quelques points du parcours
// sont cherchés dans les communes françaises. Un seul à l'étranger → OpenStreetMap pour tout le parcours.
const SURE = [[43.45, -5.3, 49.4, 5.8], [42.9, 3.2, 45.9, 6.6], [41.3, 8.5, 43.1, 9.6]];
export async function abroad(pts) {
  const out = pts.filter(p => !SURE.some(b => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3])); if (!out.length) return false;
  if (out.some(p => !inFrance(p[0], p[1]))) return true;
  const n = Math.min(12, out.length), P = Array.from({ length: n }, (_, i) => out[Math.floor(i * (out.length - 1) / Math.max(1, n - 1))]);
  const r = await pool(P.map(p => async () => (await get(IGN + '?' + new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: 'BDTOPO_V3:commune', outputFormat: 'application/json', PROPERTYNAME: 'code_insee', CQL_FILTER: `INTERSECTS(geometrie,POINT(${p[0].toFixed(5)} ${p[1].toFixed(5)}))` }), {}, 20000)).features.length), 4);
  return r.some(k => !k);
}

// pts : [[lat, lon, …]…]. Rend { v, ok, la0, lo0, L: [[largeur, nom, q…]…], P: [q…] rives (eau à gauche), B: [[largeur, z début, z fin, q…]…] }, q en quarts de mètre
export async function fetchWater(pts, { log = () => {} } = {}) {
  const T = new Trace(pts), fr = pts.some((p, i) => i % 50 === 0 && inFrance(p[0], p[1])); let R = null, ok = true;
  const vide = (r) => !r || !(r.L.length + r.P.length + r.B.length);
  const hors = !fr || await abroad(pts).catch(() => false);
  if (hors) try { R = await osm(T); } catch (e) { ok = false; log('OpenStreetMap : ' + (e?.message || e)); }
  if (fr && vide(R)) try { R = await ign(T); } catch (e) { ok = false; log('IGN : ' + (e?.message || e)); }
  if (!R) return null;
  const L = []; for (const l of R.L) for (const c of near(T, l.c, l.w >= 15 ? WIDE : NEAR)) L.push([l.w, l.name, ...enc(thin(c, 0.6))]);
  const B = []; for (const b of R.B) { const c = b.c.map(q => T.xz(q[1], q[0])); if (c.some(p => dist(T, p, 30) < 30)) B.push([b.w, b.za, b.zb, ...enc(thin(c, 0.4))]); }
  return { v: WATER_V, ok, la0: T.la0, lo0: T.lo0, L, P: shores(T, R.P), B };
}
