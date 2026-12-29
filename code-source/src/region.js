// Région du parcours (11.72, Patrick : « il faut que l'appli cherche les points les plus importants de la région du parcours
// et les applique », « tous les parcours du monde à la demande »). À l'ouverture d'un parcours, même converti il y a
// longtemps, l'appli demande autour du tracé : les lieux connus, les églises, les tours et phares, le bord de mer et les
// plages. Sources : Wikidata partout (quels lieux sont connus, et à quel point), IGN BD TOPO en France et OpenStreetMap
// ailleurs (forme exacte des bâtiments, rivage).
// Ce fichier ne dépend ni du moteur 3D ni de la page (essais dans node). Le résultat est gardé sur l'appareil.
export const REGION_V = 1;
// au Maroc, les mosquées sont demandées en plus (12.85) : seuls les parcours du Maroc sont relus en ligne
export const regionV = (pts) => pts.some((p, i) => i % 50 === 0 && auMaroc(+p[0], +p[1])) ? 2 : REGION_V;
export const IGN = 'https://data.geopf.fr/wfs/ows';
const OSM = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const WD = 'https://query.wikidata.org/sparql';
export const KZ = 110540, kxAt = (la) => Math.cos(la * Math.PI / 180) * 111320;
export const FRANCE = [[41.2, -5.3, 51.2, 9.7], [15.7, -61.9, 18.2, -60.9], [14.3, -61.3, 15, -60.7], [2, -54.7, 6, -51.5], [-21.5, 55.1, -20.8, 55.9], [-13.1, 44.9, -12.6, 45.4]];
// Maroc (contour simplifié, sans les Canaries, l'Espagne ni l'Algérie) : maisons, mosquées et cimetières du pays
export const auMaroc = (la, lo) => la > 27.6 && la < 35.93 && lo > -13.2 && lo < (la > 32 ? -1.7 : la > 30.5 ? -3 : la > 29 ? -5.5 : -8.7);
export const inFrance = (la, lo) => FRANCE.some(b => la > b[0] && la < b[2] && lo > b[1] && lo < b[3]);

// catégories : [intérêt de base, distance maximale à la route (m), importance Wikidata pleinement comptée]
const cut = (n) => n.length <= 60 ? n : n.slice(0, 59).replace(/[\s,]+\S*$/, '') + '…';   // nom trop long : coupé entre deux mots
export const KINDS = {
  mill: [42, 1500], castle: [36, 2500], fort: [38, 2500], abbey: [40, 2500], church: [14, 1500], antique: [46, 1500], megalith: [34, 700],
  monument: [22, 700], mosque: [14, 1500], light: [44, 3000], tower: [24, 1500], view: [30, 500], museum: [22, 600], bridge: [26, 700], fall: [42, 900], cave: [38, 900],
  gate: [24, 500], ruins: [24, 1000], peak: [20, 3000], garden: [24, 700], zoo: [26, 900], dam: [28, 1200], site: [24, 1000], nature: [22, 2500],
};
const SHOW = 40;            // en dessous : pas assez connu pour un panneau

// ---------- tracé : points tous les ~400 m, distance à la route ----------
export class Trace {
  constructor(pts) {
    this.src = pts; this.la0 = pts[0][0]; this.lo0 = pts[0][1]; this.kx = kxAt(this.la0); this.p = []; this.g = new Map();
    let last = null;
    for (const q of pts) { const x = (q[1] - this.lo0) * this.kx, z = -(q[0] - this.la0) * KZ; if (last && Math.hypot(x - last[0], z - last[1]) < 60) continue; last = [x, z]; this.p.push(last); }
    if (this.p.length < 2) this.p.push([this.p[0][0] + 1, this.p[0][1]]);
    this.C = 1000;
    this.p.forEach((a, i) => { if (!i) return; const b = this.p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / this.C)); for (let k = 0; k <= n; k++) { const key = Math.floor((b[0] + (a[0] - b[0]) * k / n) / this.C) + ',' + Math.floor((b[1] + (a[1] - b[1]) * k / n) / this.C), s = this.g.get(key); s ? s.add(i) : this.g.set(key, new Set([i])); } });
  }
  xz(la, lo) { return [(lo - this.lo0) * this.kx, -(la - this.la0) * KZ]; }
  dist(la, lo, max = 3000) {
    const [x, z] = this.xz(la, lo), R = Math.ceil(max / this.C), ci = Math.floor(x / this.C), cj = Math.floor(z / this.C); let best = max;
    for (let r = 0; r <= R && best > (r - 1) * this.C; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      for (const n of this.g.get((ci + i) + ',' + (cj + j)) || []) {
        const a = this.p[n - 1], b = this.p[n], vx = b[0] - a[0], vz = b[1] - a[1], ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / ll)) : 0;
        best = Math.min(best, Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t));
      }
    }
    return best;
  }
  // rectangles [sud, ouest, nord, est] qui couvrent le tracé et sa marge
  boxes(margin, size = 9000) {
    const out = []; let b = null;
    const flush = () => { if (b) out.push([this.la0 - (b[3] + margin) / KZ, this.lo0 + (b[0] - margin) / this.kx, this.la0 - (b[2] - margin) / KZ, this.lo0 + (b[1] + margin) / this.kx].map(v => +v.toFixed(5))); };
    for (const [x, z] of this.p) {
      const c = b ? [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], z), Math.max(b[3], z)] : [x, x, z, z];
      if (b && Math.max(c[1] - c[0], c[3] - c[2]) > size) { flush(); b = [x, x, z, z]; } else b = c;
    }
    flush();
    return out.filter((q, i) => !out.some((o, j) => j !== i && o[0] <= q[0] && o[1] <= q[1] && o[2] >= q[2] && o[3] >= q[3] && (j < i || o.some((v, k) => v !== q[k]))));   // aller-retour : pas deux fois
  }
}

// ---------- lecture en ligne ----------
export async function get(url, opt, ms, sig) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms); const stop = () => ctl.abort(); sig?.addEventListener('abort', stop);
  try { const r = await fetch(url, { ...opt, signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(tm); sig?.removeEventListener('abort', stop); }
}
export async function pool(jobs, n) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) { const k = i++; out[k] = await jobs[k](); } })); return out; }
export async function wfs(type, cql, boxes, geo = 'geometrie', props = '') {   // props : champs utiles seulement (réponse bien plus légère)
  const jobs = [];
  for (let i = 0; i < boxes.length; i += 8) {
    const bb = boxes.slice(i, i + 8).map(b => `BBOX(${geo},${b[1]},${b[0]},${b[3]},${b[2]},'EPSG:4326')`).join(' OR ');
    jobs.push(async () => {
      const all = [];
      for (let start = 0; start < 15000; start += 5000) {
        const q = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: 'BDTOPO_V3:' + type, outputFormat: 'application/json', SRSNAME: 'EPSG:4326', ...(props ? { PROPERTYNAME: 'cleabs,' + geo + ',' + props } : {}), COUNT: 5000, STARTINDEX: start, SORTBY: 'cleabs', CQL_FILTER: (cql ? cql + ' AND ' : '') + '(' + bb + ')' });
        const url = IGN + '?' + q; let j;
        try { j = await get(url, {}, 40000); } catch (e) { await new Promise(r => setTimeout(r, 1500)); j = await get(url, {}, 40000); }
        all.push(...j.features); if (j.features.length < 5000) break;
      }
      return all;
    });
  }
  const seen = new Set(); return (await pool(jobs, 3)).flat().filter(f => f.geometry && !seen.has(f.properties.cleabs) && seen.add(f.properties.cleabs));
}
// serveurs publics partagés : une seule demande à la fois, et on attend quand ils disent « trop de demandes » (429)
let file = Promise.resolve();   // lieux connus, cours d'eau et commerces du même parcours : chacun son tour
export function overpass(q) { const r = file.then(() => overpassUn(q)); file = r.catch(() => {}); return r; }
async function overpassUn(q) {
  let err;
  for (let k = 0; k < 2; k++) {
    for (const u of OSM) try { const j = await get(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 60000); if (j.remark && /error/i.test(j.remark)) throw new Error(j.remark); return j.elements || []; } catch (e) { err = e; }
    if (!k) await new Promise(r => setTimeout(r, 12000));
  }
  throw err;
}

// ---------- géométrie ----------
const rings = (g) => g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : [];
export const lines = (g) => g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
function center(g) { let c = g.coordinates; if (g.type === 'Point') return [c[1], c[0]]; c = rings(g)[0] || lines(g)[0] || c.flat(9); if (!Array.isArray(c[0])) return [c[1], c[0]]; let a = 0, b = 0; for (const p of c) { a += p[1]; b += p[0]; } return [a / c.length, b / c.length]; }
// rectangle orienté le plus petit autour d'une emprise [[lon, lat]…] : centre, direction (repère x est, z sud), longueur, largeur, surface
export function obb(ring) {
  const la0 = ring[0][1], lo0 = ring[0][0], kx = kxAt(la0), P = ring.map(p => [(p[0] - lo0) * kx, -(p[1] - la0) * KZ]); let best = null, area = 0;
  for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; area += P[i][0] * q[1] - q[0] * P[i][1]; }
  for (let i = 1; i < P.length; i++) {
    const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dz); if (L < 0.8) continue;
    const u = dx / L, v = dz / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const [x, z] of P) { const a = x * u + z * v, b = z * u - x * v; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const S = (a1 - a0) * (b1 - b0); if (!best || S < best.S) best = { S, u, v, a: (a0 + a1) / 2, b: (b0 + b1) / 2, L: a1 - a0, W: b1 - b0 };
  }
  if (!best) return null;
  let { u, v, a, b, L, W } = best, ang = Math.atan2(v, u); const x = a * u - b * v, z = a * v + b * u;
  if (W > L) { [L, W] = [W, L]; ang += Math.PI / 2; } ang = ((ang % Math.PI) + Math.PI) % Math.PI;
  return { la: la0 - z / KZ, lo: lo0 + x / kx, ang, L, W, area: Math.abs(area / 2) };
}
const R = (v, n) => +v.toFixed(n);
export function thin(p, tol) {   // Douglas-Peucker (points en mètres)
  if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let m = tol, k = -1; const vx = p[b][0] - p[a][0], vz = p[b][1] - p[a][1], L = Math.hypot(vx, vz);
    for (let i = a + 1; i < b; i++) { const d = L > 0.01 ? Math.abs((p[i][0] - p[a][0]) * vz - (p[i][1] - p[a][1]) * vx) / L : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > m) { m = d; k = i; } }
    if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return p.filter((_, i) => keep[i]);
}
// bouts de côte mis bout à bout ; free : le sens des morceaux n'est pas connu (IGN), on peut les retourner
export function chain(parts, free) {
  const key = (p) => p[0].toFixed(5) + ',' + p[1].toFixed(5), left = new Set(parts.filter(p => p.length > 1).map(p => p.slice())), ends = new Map();
  const idx = (p) => { for (const e of [p[0], p[p.length - 1]]) { const k = key(e), s = ends.get(k); s ? s.add(p) : ends.set(k, new Set([p])); } }; left.forEach(idx);
  const out = [];
  for (const p0 of left) {
    left.delete(p0); let c = p0;
    for (const back of [false, true]) for (;;) {
      const e = back ? c[0] : c[c.length - 1], k = key(e); if (c.length > 2 && key(c[0]) === key(c[c.length - 1])) break;
      let hit = null; for (const q of ends.get(k) || []) if (left.has(q)) { const st = key(q[0]) === k; if (free || st !== back) { hit = [q, st]; break; } }
      if (!hit) break; left.delete(hit[0]); let q = hit[0]; if (hit[1] === back) q = q.slice().reverse();
      c = back ? q.slice(0, -1).concat(c) : c.concat(q.slice(1));
    }
    out.push(c);
  }
  return out;
}
// format de coast.js : quarts de mètre, différences successives, coupé loin de la route
function coastData(T, parts, beaches, free) {
  const LIM = 1700, enc = (p) => { const o = []; let x = 0, z = 0; for (const [a, b] of p) { const i = Math.round(a * 4), j = Math.round(b * 4); o.push(i - x, j - z); x = i; z = j; } return o; };
  const near = (p) => T.dist(p[1], p[0], LIM) < LIM, out = { lat0: T.la0, lon0: T.lo0, lines: [], beaches: [] }; if (free) out.free = 1;
  for (const c of chain(parts, free)) {
    let run = []; const flush = () => { if (run.length > 1) out.lines.push(enc(thin(run.map(p => T.xz(p[1], p[0])), 0.6))); run = []; };
    const ok = c.map(near); c.forEach((p, i) => { if (ok[i] || ok[i - 1] || ok[i + 1]) run.push(p); else flush(); }); flush();
  }
  for (const [k, r] of beaches) if (r.length > 3 && r.some(near)) out.beaches.push([k, ...enc(thin(r.map(p => T.xz(p[1], p[0])), 0.8))]);
  return out.lines.length ? out : null;
}

// ---------- IGN (France) ----------
const IGN_KIND = { 'Moulin à vent': 'mill', 'Château': 'castle', 'Fort, blockhaus, casemate': 'fort', 'Arène ou théâtre antique': 'antique', 'Arc de triomphe': 'antique', 'Monument': 'monument', 'Tour, donjon': 'tower' };
function zaiKind(n, d) {
  d = d || ''; if (/Moulin à vent/.test(d)) return 'mill'; if (/^Ancien moulin/i.test(d)) return 'mill';
  if (/Abbaye|Monastère|Couvent|prieuré/i.test(d)) return 'abbey'; if (n === 'Culte chrétien') return 'church';
  if (n === 'Mégalithe') return 'megalith'; if (n === 'Vestige archéologique') return /génois|Pont/.test(d) ? 'bridge' : /romain|Oppidum|antique/i.test(d) ? 'antique' : 'site';
  if (/Phare/.test(d)) return 'light'; if (/Château/.test(d)) return 'castle'; if (/Fort|Citadelle/i.test(d)) return 'fort'; if (d === 'Porte' || d === 'Beffroi') return 'gate';
  if (n === 'Point de vue') return 'view'; if (n === 'Musée' || n === 'Ecomusée') return 'museum'; if (n === 'Monument') return 'monument'; if (n === 'Habitation troglodytique') return 'cave';
  if (n === 'Parc zoologique') return 'zoo'; if (d === 'Jardin botanique' || d === 'Arboretum') return 'garden'; if (d === 'Tour') return 'tower'; return null;
}
async function ign(T) {
  const wide = T.boxes(2500, 12000), mid = T.boxes(1600, 9000);
  const [bat, pts, zai, tm, est] = await Promise.all([
    wfs('batiment', "nature IN ('Eglise','Chapelle','Tour, donjon','Moulin à vent','Château','Fort, blockhaus, casemate','Monument','Arc de triomphe','Arène ou théâtre antique')", mid),
    wfs('construction_ponctuelle', "nature IN ('Phare')", wide),
    wfs('zone_d_activite_ou_d_interet', "categorie IN ('Culture et loisirs','Religieux') AND nature IN ('Culte chrétien','Mégalithe','Vestige archéologique','Point de vue','Musée','Ecomusée','Monument','Construction','Habitation troglodytique','Parc zoologique','Espace public')", wide),
    wfs('limite_terre_mer', "niveau = 'Plus hautes eaux'", mid), wfs('zone_d_estran', "nature IN ('Sable','Graviers ou galets')", mid)]);
  const S = [], ch = [], tw = [];
  for (const f of zai) {
    const p = f.properties, k = zaiKind(p.nature, p.nature_detaillee), imp = +p.importance || 9; if (!k || !p.toponyme) continue;
    if (/monument aux morts|stèle/i.test(p.nature_detaillee || '') && imp > 2) continue;
    const [la, lo] = center(f.geometry); S.push({ la, lo, k, n: p.toponyme, add: imp === 1 ? 45 : imp === 2 ? 28 : 0, d: p.nature_detaillee || p.nature });
  }
  for (const f of bat) {
    const p = f.properties, h = +p.hauteur || 0;
    for (const r of rings(f.geometry)) {
      const o = obb(r); if (!o) continue;
      if (p.nature === 'Eglise' || p.nature === 'Chapelle') { if (o.area >= (p.nature === 'Eglise' ? 20 : 25) && T.dist(o.la, o.lo, 1500) < 1500) ch.push([R(o.la, 6), R(o.lo, 6), p.nature === 'Eglise' ? 1 : 2, R(o.ang, 2), R(o.L, 1), R(o.W, 1), R(h, 1)]); continue; }
      const k = IGN_KIND[p.nature]; if (!k || (k === 'fort' && o.area < 450)) continue;   // blockhaus isolés : le bâtiment ordinaire suffit
      if (k === 'tower') { const co = o.la < 43.1 && o.lo > 8.5; tw.push([R(o.la, 6), R(o.lo, 6), co ? 1 : 4, R(Math.min(co ? 20 : 60, Math.max(7, h || 12)), 1), R(Math.min(12, Math.max(2.5, Math.sqrt(o.area / Math.PI))), 1)]); }
      S.push({ la: o.la, lo: o.lo, k, n: null, add: 0, h, r: Math.sqrt(o.area / Math.PI), ring: k === 'fort' || k === 'mill' ? r : null, b: 1 });
    }
  }
  for (const f of pts) { const [la, lo] = center(f.geometry), h = +f.properties.hauteur || 18; tw.push([R(la, 6), R(lo, 6), 2, R(h, 1), 3]); S.push({ la, lo, k: 'light', n: null, add: 0, h, b: 1 }); }
  const co = coastData(T, tm.flatMap(f => lines(f.geometry)), est.flatMap(f => rings(f.geometry).map(r => [f.properties.nature === 'Sable' ? 1 : 2, r])), true);
  return { S, ch, tw, co };
}

// ---------- OpenStreetMap (partout) ----------
function osmKind(t) {
  const h = t.historic, m = t.man_made, tt = t['tower:type'] || '';
  if (m === 'windmill' || t.building === 'windmill') return 'mill'; if (m === 'lighthouse') return 'light';
  if (/^(monastery|abbey)$/.test(h) || t.amenity === 'monastery') return 'abbey';
  if (h === 'castle') return /fortress|defensive|kremlin/.test(t.castle_type || '') ? 'fort' : 'castle'; if (h === 'manor') return 'castle';
  if (h === 'fort' || h === 'city_gate' || h === 'citywalls') return h === 'city_gate' ? 'gate' : 'fort';
  if (t.amenity === 'place_of_worship' || /^(church|cathedral|chapel|basilica)$/.test(t.building || '') || h === 'church') return 'church';
  if (/^(megalith|megalithic_tomb|menhir|dolmen)$/.test(h) || t.megalith_type) return 'megalith';
  if (h === 'archaeological_site' || h === 'aqueduct' || /roman|greek/.test(t['historic:civilization'] || '')) return /roman|greek/.test(t['historic:civilization'] || '') ? 'antique' : 'site';
  if (h === 'tower' || (m === 'tower' && /defensive|bell_tower|observation/.test(tt))) return 'tower'; if (h === 'ruins') return 'ruins';
  if (h === 'monument' || h === 'memorial' || t.tourism === 'artwork') return 'monument';
  if (t.waterway === 'waterfall' || t.natural === 'waterfall') return 'fall'; if (t.natural === 'cave_entrance') return 'cave';
  if (t.tourism === 'viewpoint') return 'view'; if (t.tourism === 'museum') return 'museum'; if (t.tourism === 'zoo' || t.tourism === 'aquarium' || t.tourism === 'theme_park') return 'zoo';
  if (t.leisure === 'garden') return 'garden'; if (t.waterway === 'dam') return 'dam'; if (/bridge/.test(m || '') || h === 'bridge') return 'bridge'; if (t.natural === 'peak') return 'peak';
  if (t.tourism === 'attraction' || h) return 'site'; return null;
}
const oring = (e) => (e.geometry || []).filter(Boolean).map(g => [g.lon, g.lat]);
async function osm(T, lang) {
  const line = thin(T.p, 150), hop = [];   // tracé allégé : 400 points au plus par requête
  for (let i = 0; i < line.length; i += 250) hop.push(line.slice(i, i + 251)); if (hop.length > 1 && hop[hop.length - 1].length < 2) hop.pop();
  const ma = regionV(T.src) === 2, S = [], ch = [], tw = [], coast = [], beach = [], seen = new Set();
  for (const part of hop) {
    const P = part.map(([x, z]) => (T.la0 - z / KZ).toFixed(4) + ',' + (T.lo0 + x / T.kx).toFixed(4)).join(','), A = (r) => `(around:${r},${P})`;
    const q = `[out:json][timeout:50];(nwr["man_made"~"^(windmill|lighthouse)$"]${A(3000)};nwr["historic"]["wikidata"]${A(2500)};nwr["historic"~"^(castle|fort|monastery|city_gate|archaeological_site|tower|monument|ruins|aqueduct)$"]["name"]${A(1500)};`
      + `nwr["tourism"~"^(attraction|viewpoint|museum|zoo|aquarium|theme_park)$"]["name"]${A(1200)};nwr["amenity"="place_of_worship"]["wikidata"]${A(2500)};nwr["waterway"~"^(waterfall|dam)$"]["name"]${A(1200)};`
      + `node["natural"="cave_entrance"]["wikidata"]${A(1000)};node["natural"="peak"]["wikidata"]${A(3000)};nwr["man_made"="bridge"]["wikidata"]${A(800)};nwr["leisure"="garden"]["wikidata"]${A(800)};);out tags center;`
      + `(way["building"~"^(church|cathedral|chapel|basilica)$"]${A(1500)};way["amenity"="place_of_worship"]["religion"="christian"]["building"]${A(1500)};way["natural"="coastline"]${A(1700)};way["natural"="beach"]${A(1700)};way["building"="windmill"]${A(1500)};${ma ? `way["building"="mosque"]${A(1500)};way["amenity"="place_of_worship"]["religion"="muslim"]["building"]${A(1500)};` : ''});out tags geom;`;
    for (const e of await overpass(q)) {
      const id = e.type + e.id + (e.geometry ? 'g' : ''); if (seen.has(id)) continue; seen.add(id); const t = e.tags || {};
      if (e.geometry) {
        const r = oring(e); if (t.natural === 'coastline') { coast.push(r); continue; }
        if (t.natural === 'beach') { beach.push([/pebble|gravel|shingle|stone|rock/.test(t.surface || '') ? 2 : 1, r]); continue; }
        if (r.length < 4) continue; const o = obb(r); if (!o || o.area < 25) continue;
        if (t.building === 'windmill') { S.push({ la: o.la, lo: o.lo, k: 'mill', n: t.name || null, add: 0, h: +t.height || 0, r: Math.sqrt(o.area / Math.PI), q: t.wikidata, b: 1 }); continue; }
        if (ma && (t.religion === 'muslim' || t.building === 'mosque')) { ch.push([R(o.la, 6), R(o.lo, 6), 4, R(o.ang, 2), R(o.L, 1), R(o.W, 1), R(parseFloat(t.height) || 0, 1)]); continue; }
        if (t.religion && t.religion !== 'christian') continue;
        ch.push([R(o.la, 6), R(o.lo, 6), t.building === 'chapel' || o.area < 90 ? 2 : 1, R(o.ang, 2), R(o.L, 1), R(o.W, 1), R(parseFloat(t.height) || 0, 1)]); continue;
      }
      const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon, k0 = osmKind(t), k = ma && k0 === 'church' && t.religion !== 'christian' ? 'mosque' : k0; if (la == null || !k) continue;
      if (/^(plaque|stolperstein|stone|cross)$/.test(t.memorial || '') || h0(t)) continue;
      const h = parseFloat(t.height) || 0; if (k === 'light') tw.push([R(la, 6), R(lo, 6), 2, h || 18, 3]);
      S.push({ la, lo, k, n: t['name:' + lang] || t.name || null, add: (t.wikipedia ? 6 : 0) + (t.heritage ? 6 : 0) + (t.tourism === 'attraction' ? 8 : 0), q: t.wikidata, h });
    }
  }
  return { S, ch, tw, co: coastData(T, coast, beach, false) };
}
const h0 = (t) => /^(wayside_cross|wayside_shrine|boundary_stone|milestone|memorial)$/.test(t.historic || '') && !t.wikidata;

// ---------- Wikidata : lieux connus du monde entier, avec le nombre d'encyclopédies qui en parlent ----------
// type anglais du lieu → catégorie ; ce qui ne correspond à rien (communes, écoles, gares, personnes…) est ignoré
const WTYPE = [[/windmill/, 'mill'], [/lighthouse/, 'light'], [/aquarium|\bzoo\b|zoological|amusement park|theme park/, 'zoo'], [/abbey|monastery|convent|priory|charterhouse/, 'abbey'],
  [/roman (amphi)?theat|amphitheat|triumphal arch|roman (temple|villa|bridge|aqueduct)|ancient (greek|roman)|arena of|oppidum/, 'antique'], [/dolmen|menhir|megalith|stone circle|cromlech|tumulus|passage grave|alignment/, 'megalith'],
  [/fort\b|fortress|fortification|citadel|city walls|redoubt|casemate/, 'fort'], [/castle|château|chateau|palace|manor|villa\b|stately/, 'castle'],
  [/cathedral|basilica/, 'cath'], [/church|chapel|mosque|synagogue|temple|shrine|pagoda|stupa|oratory|hermitage/, 'church'], [/city gate|town gate|belfry|clock tower|bell tower|campanile/, 'gate'],
  [/tower/, 'tower'], [/waterfall|cascade/, 'fall'], [/\bcave\b|grotto|sinkhole/, 'cave'], [/viaduct|aqueduct|bridge/, 'bridge'], [/\bdam\b/, 'dam'], [/observation deck|viewpoint|scenic/, 'view'],
  [/museum/, 'museum'], [/botanical garden|arboretum|\bgarden\b/, 'garden'], [/ruins|ghost town|ruined/, 'ruins'], [/archaeological|world heritage|historic site|necropolis|tourist attraction|battlefield/, 'site'],
  [/monument|memorial|statue|obelisk|sculpture|column|fountain|mausoleum/, 'monument'], [/mountain|volcano|summit|\bpeak\b|\bhill\b/, 'peak'], [/\bisland\b|islet|\bcape\b|headland|\bbeach\b|\blake\b|gorge|canyon|\bcliff|natural arch|\bpond\b|lagoon|glacier/, 'nature']];
export function wdKind(types) {
  const all = types.map(x => x.toLowerCase());
  if (all.some(x => /municipal|commune|mountain pass|former|human settlement|administrative|railway|metro|station|school|university|company|hotel|event|battle$|street|neighborhood|district|family name|protected area|natura 2000|znieff|diocese|parish$|tower block|skyscraper|high-rise|office|water tower|transmission|radio|cell tower/.test(x)) && !all.some(x => /castle|cathedral|abbey|fort\b/.test(x))) return null;
  for (const [re, k] of WTYPE) if (all.some(x => re.test(x) && !/war memorial|gatehouse/.test(x))) return k; return null;
}
async function wikidata(T, lang) {
  const Q = (b) => `SELECT ?i ?iLabel ?c ?n ?tl WHERE { SERVICE wikibase:box { ?i wdt:P625 ?c . bd:serviceParam wikibase:cornerSouthWest "Point(${b[1]} ${b[0]})"^^geo:wktLiteral . bd:serviceParam wikibase:cornerNorthEast "Point(${b[3]} ${b[2]})"^^geo:wktLiteral . } ?i wikibase:sitelinks ?n . FILTER(?n > 0) ?i wdt:P31 ?t . ?t rdfs:label ?tl . FILTER(LANG(?tl) = "en") SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang},en,fr,mul,de,it,es,nl,pt,ja". } } LIMIT 20000`;
  const m = new Map();
  await pool(T.boxes(3000, 14000).map(b => async () => {
    const url = WD + '?' + new URLSearchParams({ query: Q(b), format: 'json' }), opt = { headers: { Accept: 'application/sparql-results+json' } }; let j;
    try { j = await get(url, opt, 40000); } catch (e) { await new Promise(r => setTimeout(r, 6000)); j = await get(url, opt, 40000); }
    for (const r of j.results.bindings) { const c = /Point\(([-\d.e]+) ([-\d.e]+)\)/i.exec(r.c.value); if (!c) continue; const id = r.i.value, o = m.get(id) || m.set(id, { la: +c[2], lo: +c[1], n: /^Q\d+$/.test(r.iLabel?.value || '') ? null : r.iLabel?.value, links: +r.n.value, T: new Set() }).get(id); o.T.add(r.tl.value); }
  }), 2);
  const S = [];
  for (const [id, o] of m) { let k = wdKind([...o.T]); if (k === 'church' && regionV(T.src) === 2 && [...o.T].some(x => /mosque/i.test(x))) k = 'mosque'; if (k && o.n) S.push({ la: o.la, lo: o.lo, k: k === 'cath' ? 'church' : k, n: o.n, links: o.links, add: k === 'cath' ? 22 : 0, q: id.split('/').pop(), w: 1 }); }
  return S;
}

// ---------- choix : les plus importants, pas trop serrés ----------
const flat = (a, b) => Math.hypot((a.la - b.la) * KZ, (a.lo - b.lo) * kxAt(a.la));
const word = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
export function choose(S, T) {
  // le même lieu vu par deux sources (ou bâtiment + nom) : une seule fiche
  const M = [];
  for (const s of S.slice().sort((a, b) => (b.n ? 1 : 0) - (a.n ? 1 : 0) || (b.links || 0) - (a.links || 0))) {
    const lim = s.k === 'fort' || s.k === 'castle' ? 160 : 90;
    const m = M.find(m => { const d = flat(m, s); return (m.k === s.k && d < lim && (!m.n || !s.n || word(m.n) === word(s.n) || d < 40)) || (m.n && s.n && word(m.n) === word(s.n) && d < 400); });
    if (!m) { M.push({ ...s }); continue; }
    m.add = Math.max(m.add, s.add); m.links = Math.max(m.links || 0, s.links || 0); if (s.n && m.n && s.d && word(m.n) === word(s.n)) m.n = s.n; m.q ||= s.q; m.n ||= s.n; m.h ||= s.h; if (s.b) { m.la = s.la; m.lo = s.lo; m.r = s.r; m.ring ||= s.ring; m.h = s.h || m.h; m.b = 1; }
  }
  for (const m of M) {
    const [base, max] = KINDS[m.k]; m.dr = T.dist(m.la, m.lo, max + 1);
    m.sc = base + m.add + (m.links ? Math.min(55, 13 * Math.log(1 + m.links)) : 0) + (m.n ? 0 : -30) - (/^(ancien|site de)/i.test(m.n || '') ? 12 : 0) - 12 * m.dr / max;
  }
  return M.filter(m => m.dr <= KINDS[m.k][1]).sort((a, b) => b.sc - a.sc);
}

// pts : [[lat, lon, …]…]. Rend { v, ok, sights, ch, tw, co } ; ok = false si une source n'a pas répondu (on réessaiera)
export async function fetchRegion(pts, { lang = 'fr', log = () => {}, part = null } = {}) {
  const T = new Trace(pts), fr = pts.some((p, i) => i % 50 === 0 && inFrance(p[0], p[1])); let ok = true;
  const safe = (p, n) => p.catch(e => { ok = false; log(n + ' : ' + (e?.message || e)); return null; });
  // OpenStreetMap seulement là où l'IGN n'a rien (hors de France) : serveurs publics partagés, à ménager
  const pA = fr ? safe(ign(T), 'IGN') : Promise.resolve(null), pW = safe(wikidata(T, lang), 'Wikidata');
  const A = await pA, bx = T.boxes(1600, 9000), known = A ? [...A.ch.map(c => [c[0], c[1]]), ...A.S.map(s => [s.la, s.lo]), ] : [];
  const vide = A ? bx.filter(b => !known.some(p => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3])).length / bx.length : 1, want = fr && !A ? false : vide > 0.3;
  const pB = want ? safe(osm(T, lang), 'OpenStreetMap') : Promise.resolve(null), W = await pW;
  if (want && part && (A || W)) part(assemble(T, A, null, W, false));   // les lieux connus d'abord, sans attendre les serveurs lents
  const B = await pB; if (!A && !B && !W) return null;
  return assemble(T, A, B, W, ok);
}
function assemble(T, A, B, W, ok) {
  const all = choose([...(W || []), ...(A?.S || []), ...(B?.S || [])], T), out = [], dup = (list, more, d) => { const r = list.slice(); for (const m of more) if (!r.some(o => Math.hypot((o[0] - m[0]) * KZ, (o[1] - m[1]) * kxAt(m[0])) < d)) r.push(m); return r; };
  for (const m of all) out.push({ la: R(m.la, 6), lo: R(m.lo, 6), k: m.k, n: cut(cap((m.n || '').trim())), sc: Math.round(m.sc), ...(m.h ? { h: R(m.h, 1) } : {}), ...(m.r ? { r: R(m.r, 1) } : {}), ...(m.b ? { b: 1 } : {}), ...(m.ring && m.k === 'fort' ? { ring: m.ring.map(p => [R(p[0], 6), R(p[1], 6)]) } : {}) });
  // gardés : les lieux assez connus, plus ceux que l'appli sait dessiner (moulins, forts, mégalithes…)
  const drawn = { mill: 1, fort: 1, megalith: 1 };
  return { v: regionV(T.src), ok, sights: out.filter(s => (s.n && s.sc >= SHOW) || (drawn[s.k] && s.b) || (s.n && s.k === 'megalith')).slice(0, 400), ch: dup(A?.ch || [], B?.ch || [], 30), tw: dup(A?.tw || [], B?.tw || [], 60), co: A?.co || B?.co || null };
}
export const SIGHT_MIN = SHOW;
