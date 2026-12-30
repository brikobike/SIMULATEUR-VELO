// Forts militaires autour du parcours (Patrick, 2026-12-30 : « ajouter les forts militaires sur les parcours et dans les collines
// avoisinantes »). Cherchés à l'ouverture du parcours, même converti il y a longtemps, jusqu'à 5 km de la route : ouvrages
// militaires et bâtiments fortifiés de l'IGN BD TOPO en France ; OpenStreetMap à l'étranger et, en France, pour les forts que
// l'IGN ne situe que par un point. fortsconnus.js complète. Ne dépend ni du moteur 3D ni de la page (essais dans node).
import { Trace, wfs, overpass, thin, obb, inFrance, KZ, kxAt } from './region.js';
import { abroad } from './waterdata.js';
import { CONNUS } from './fortsconnus.js';
export const FORT_V = 1;
export const LOIN = 5000;
const R = (v, n) => +v.toFixed(n), SMAX = 260000;
const dist = (a, b) => Math.hypot((a.la - b.la) * KZ, (a.lo - b.lo) * kxAt(a.la));
const outer = (g) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : []).map(r => r.map(p => [p[0], p[1]]));

// genre d'après le nom et le classement ; null : pas un fort (caserne, abri, chemin couvert, stade du fort…)
export function genre(nom, det = '') {
  const s = (nom || '') + ' ' + (det || '');
  if (/citadel/i.test(s)) return 'citadelle';
  if (/caserne|\babri|poudri[eè]re|communication|cimeti[eè]re|stade|parking|camping|h[oô]tel|restaurant|mus[ée]e|ancien chemin|blockhaus|casemate|retranchement/i.test(nom || '')) return null;
  if (/blockhaus|abri/i.test(det) && !/\bfort/i.test(nom || '')) return null;
  if (/batterie|battery|batteria/i.test(s)) return 'batterie';
  if (/redoute|lunette|redoubt|fortin/i.test(s)) return 'redoute';
  if (/\bfort\b|\bforte\b|fortress|forteresse|festung|fortaleza|fortezza|\bouvrage\b/i.test(s)) return 'fort';
  return /^(Fort|Citadelle)$/.test(det) ? 'fort' : null;
}
const anneau = (r) => { const la0 = r[0][1], lo0 = r[0][0], kx = kxAt(la0), p = thin(r.map(q => [(q[0] - lo0) * kx, -(q[1] - la0) * KZ]), 0.7); return p.map(([x, z]) => [R(lo0 + x / kx, 6), R(la0 - z / KZ, 6)]); };
function fiche(n, t, ring, plus) { const o = obb(ring); return o && { la: R(o.la, 6), lo: R(o.lo, 6), n, t, S: Math.round(o.area), ring: anneau(ring), ...plus }; }

async function ign(T) {
  const bx = T.boxes(LOIN, 16000);
  const [zai, bat] = await Promise.all([
    wfs('zone_d_activite_ou_d_interet', "(nature='Ouvrage militaire' OR (nature IN ('Construction','Enceinte militaire') AND (toponyme LIKE 'Fort %' OR toponyme LIKE 'Ancien Fort %' OR toponyme LIKE 'Citadelle%')))", bx, 'geometrie', 'nature,nature_detaillee,toponyme,importance'),
    wfs('batiment', "nature='Fort, blockhaus, casemate'", bx, 'geometrie', 'nature,hauteur')]);
  const F = [], B = [];
  for (const f of bat) for (const r of outer(f.geometry)) { const o = r.length > 3 && obb(r); if (o && o.area >= 300) B.push({ la: o.la, lo: o.lo, S: o.area, r, h: +f.properties.hauteur || 0 }); }
  for (const f of zai) {
    const p = f.properties, t = genre(p.toponyme, p.nature_detaillee), imp = +p.importance || 5; if (!t) continue;
    const L = outer(f.geometry).filter(r => r.length > 3).map(r => fiche(p.toponyme || '', t, r, { imp })).filter(Boolean).sort((a, b) => b.S - a.S), a = L[0]; if (!a) continue;
    if (a.S < 300 || a.S > (t === 'citadelle' ? SMAX : 90000)) { delete a.ring; a.S = 0; }   // 24 m² : l'IGN n'a que le point ; immense : c'est le terrain militaire
    F.push(a);
  }
  // bâtiments fortifiés : la forme du fort qui n'a qu'un point, un ouvrage dans l'enceinte, ou un fort sans nom
  for (const b of B.sort((a, c) => c.S - a.S)) {
    const f = F.filter(f => dist(f, b) < (f.ring ? Math.sqrt(f.S) * 0.7 : 130)).sort((x, y) => dist(x, b) - dist(y, b))[0], g = fiche(f?.n || '', f?.t || 'fort', b.r, { imp: f?.imp || 6, b: 1, h: R(b.h, 1) });
    if (!f) { if (b.S >= 450) F.push(g); }
    else if (!f.ring || (!f.b && Math.abs(f.S - g.S) < 0.25 * f.S)) Object.assign(f, g);
    else if (!f.b) (f.in ||= []).length < 6 && f.in.push({ ring: g.ring, h: g.h });
  }
  return F;
}

const OUI = 'historic"~"^(fort|fortress|citadel|fortification)$';
const bout = (e) => e.type === 'relation' ? (e.members || []).filter(m => m.role !== 'inner' && m.geometry).map(m => m.geometry) : e.geometry ? [e.geometry] : [];
export function lireOsm(els) {
  const F = [], vu = new Set();
  for (const e of els) {
    const t = e.tags || {}, id = e.type + e.id; if (vu.has(id)) continue; vu.add(id); const nom = t['name:fr'] || t.name || '';
    if (/^(blockhouse|bunker)$/.test(t.building || '') || t.historic === 'castle' && !/fortress|defensive|citadel/.test(t.castle_type || '')) continue;
    const k = t.castle_type === 'citadel' || t.historic === 'citadel' ? 'citadelle' : genre(nom) || (/caserne|abri|camping|stade|parking/i.test(nom) ? null : 'fort'); if (!k) continue;
    const L = bout(e).map(g => g.filter(Boolean).map(p => [p.lon, p.lat])).filter(r => r.length > 3 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 1e-6).map(r => fiche(nom, k, r, { imp: t.wikidata ? 3 : 5, o: 1, ...(t.ruins === 'yes' ? { ruine: 1 } : {}) })).filter(q => q && q.S >= 200 && q.S < SMAX).sort((a, b) => b.S - a.S);
    if (L[0]) { F.push(L[0]); continue; }
    const la = e.lat ?? e.center?.lat ?? e.bounds?.minlat, lo = e.lon ?? e.center?.lon ?? e.bounds?.minlon; if (la != null && nom) F.push({ la: R(la, 6), lo: R(lo, 6), n: nom, t: k, S: 0, imp: 5, o: 1 });
  }
  return F;
}
async function osm(T, pres) {
  const Q = [];
  if (pres) for (let i = 0; i < pres.length; i += 12) Q.push(pres.slice(i, i + 12).map(f => `wr["${OUI}"](around:150,${f.la},${f.lo});wr["historic"="castle"]["castle_type"](around:150,${f.la},${f.lo});`).join(''));
  else { const line = thin(T.p, 300); for (let i = 0; i < line.length - 1; i += 200) { const P = line.slice(i, i + 201).map(([x, z]) => (T.la0 - z / KZ).toFixed(4) + ',' + (T.lo0 + x / T.kx).toFixed(4)).join(','); Q.push(`nwr["${OUI}"](around:${LOIN},${P});nwr["historic"="castle"]["castle_type"~"fortress|defensive|citadel"](around:${LOIN},${P});`); } }
  const out = []; for (const q of Q) out.push(...await overpass(`[out:json][timeout:50];(${q});out tags geom;`));
  return lireOsm(out);
}

export function connus(T) {
  return CONNUS.filter(c => T.dist(c.la, c.lo, LOIN) < LOIN).map(c => { const kx = kxAt(c.la), [x, z] = c.c || [0, 0]; return { ...c, la: R(c.la - z / KZ, 6), lo: R(c.lo + x / kx, 6), S: 1, main: 1, ...(c.p ? { ring: c.p.concat([c.p[0]]).map(([a, b]) => [R(c.lo + a / kx, 6), R(c.la - b / KZ, 6)]) } : {}), tours: (c.tours || []).map(t => [t[0] - x, t[1] - z, t[2], t[3]]), corps: (c.corps || []).map(t => [t[0] - x, t[1] - z, ...t.slice(2)]), p: undefined, c: undefined }; });
}
// un seul fort au même endroit : le relevé à la main d'abord, puis celui dont on connaît la forme
export function fusion(L) {
  const M = [], poids = (f) => (f.main ? 1e9 : 0) + (f.ring ? 1e8 : 0) + (f.o ? 0 : 1e7) + f.S;
  for (const f of L.slice().sort((a, b) => poids(b) - poids(a))) { const m = M.find(m => dist(m, f) < Math.max(m.main ? 150 : 110, Math.sqrt(m.S) * 0.55)); if (!m) M.push({ ...f }); else { m.n ||= f.n; m.imp = Math.min(m.imp || 9, f.imp || 9); } }
  return M;
}

// pts : [[lat, lon, …]…]. Rend { v, ok, F: [{ la, lo, n, t, imp, dr, ring?, h?, b?, in?, tours?, corps? }] }
export async function fetchForts(pts, { log = () => {} } = {}) {
  const T = new Trace(pts), fr = pts.some((p, i) => i % 50 === 0 && inFrance(p[0], p[1])); let ok = true, n = 0, L = connus(T);
  const lire = async (nom, f) => { try { const r = await f(); n++; return r; } catch (e) { ok = false; log(nom + ' : ' + (e?.message || e)); return []; } };
  const hors = !fr || await abroad(pts).catch(() => false);
  const [a, b] = await Promise.all([fr ? lire('IGN', () => ign(T)) : [], hors ? lire('OpenStreetMap', () => osm(T)) : []]);
  L = L.concat(a, b); const seuls = fusion(L).filter(f => !f.ring && !f.main && T.dist(f.la, f.lo, 3500) < 3500);
  if (fr && !hors && seuls.length) L = L.concat(await lire('OpenStreetMap (formes)', () => osm(T, seuls)));
  if (!n && !L.length) return null;
  const F = fusion(L).map(f => ({ ...f, dr: Math.round(T.dist(f.la, f.lo, LOIN)) })).filter(f => f.dr < LOIN).sort((a, b) => a.dr - b.dr).slice(0, 150);
  return { v: FORT_V, ok, F };
}
