// Routes nationales du parcours (Patrick, 2026-12-29 : « Les bornes de jalonnement en bordure de route ne sont présentes que
// sur les routes Nationales »). Cherchées à l'ouverture du parcours, même converti il y a longtemps : classement administratif
// de l'IGN BD TOPO en France (en Corse, les routes territoriales T10, T20… y sont classées « Nationale ») ; ailleurs, les
// grandes routes d'OpenStreetMap (trunk, primary). Classement inconnu (hors connexion) : pas de balises.
// Ne dépend ni du moteur 3D ni de la page (essais dans node).
import { Trace, wfs, overpass, lines, thin, inFrance, KZ } from './region.js';
import { abroad, dec } from './waterdata.js';
// Largeurs (Patrick, 2026-12-31 : « certains accès aux cols possèdent des belles routes à 2 voies, comme la montée du Ventoux ») :
// L = routes des parties en montagne, [classe, largeur m (0 inconnue), q…], classe 1 = petite route, 2 = belle route à deux voies.
export const NAT_V = 2;
export const DEUX_VOIES = 5.5;   // m : à partir de là, deux voies peintes (Ventoux, Galibier 5,5 à 7 m ; Montvernier, Sarenne, Marie-Blanque 4 m)
const enc = (p) => { const o = []; let x = 0, z = 0; for (const [a, b] of p) { const i = Math.round(a * 4), j = Math.round(b * 4); o.push(i - x, j - z); x = i; z = j; } return o; };

async function ign(T) {
  return (await wfs('troncon_de_route', "cpx_classement_administratif LIKE '%Nationale%'", T.boxes(40, 4000), 'geometrie', 'cpx_classement_administratif')).flatMap(f => lines(f.geometry));
}
async function osm(T) {
  const line = thin(T.p, 15), out = [], seen = new Set(), step = 220;
  for (let i = 0; i < line.length - 1; i += step) {
    const P = line.slice(i, i + step + 1).map(([x, z]) => (T.la0 - z / KZ).toFixed(5) + ',' + (T.lo0 + x / T.kx).toFixed(5)).join(',');
    for (const e of await overpass(`[out:json][timeout:50];way["highway"~"^(trunk|primary)$"](around:40,${P});out tags geom;`)) {
      if (seen.has(e.id)) continue; seen.add(e.id); const c = (e.geometry || []).filter(Boolean).map(g => [g.lon, g.lat]); if (c.length < 2) continue;
      // parcours à cheval sur la frontière : côté français, une « primary » est souvent une départementale
      if (inFrance(c[0][1], c[0][0]) && /^[DMC] ?\d/.test(e.tags?.ref || '')) continue;
      out.push(c);
    }
  }
  return out;
}

// points du parcours en montagne (mêmes seuils que montagne.js, sans la pente) : seuls ceux-là ont besoin des largeurs
export function enMontagne(pts) {
  const n = pts.length, cum = new Float64Array(n), out = []; for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * KZ, (pts[i][1] - pts[i - 1][1]) * Math.cos(pts[i][0] * Math.PI / 180) * 111320);
  // par cases de 500 m : le plus bas et le plus haut à 3 km à la ronde
  const C = [], k = (i) => Math.floor(cum[i] / 500); for (let i = 0; i < n; i++) { const e = +pts[i][2]; if (!Number.isFinite(e)) continue; const c = C[k(i)] ||= [e, e]; c[0] = Math.min(c[0], e); c[1] = Math.max(c[1], e); }
  const on = Array.from(C, (_, j) => { let lo = 1e9, hi = -1e9; for (let a = Math.max(0, j - 6); a <= j + 6; a++) if (C[a]) { lo = Math.min(lo, C[a][0]); hi = Math.max(hi, C[a][1]); } return hi >= 330 && hi - lo >= 130; });
  for (let i = 0; i < n; i++) if (on[k(i)]) out.push(pts[i]);
  return out;
}
// classe d'une route d'après la fiche de l'IGN ou d'OpenStreetMap ; 0 = on ne sait pas
export function classeIgn(p) {
  const w = +p.largeur_de_chaussee || 0; if (/2 chauss/.test(p.nature || '')) return [2, 0];
  return /Rond-point|Bretelle/.test(p.nature || '') || !w ? [0, w] : [w >= DEUX_VOIES ? 2 : 1, w];
}
export function classeOsm(t) {
  const w = parseFloat(String(t.width || '').replace(',', '.')) || 0, l = parseInt(t.lanes, 10) || 0;
  if (t.junction) return [0, 0];
  if (w > 2) return [w >= DEUX_VOIES ? 2 : 1, w];
  if (t.lane_markings === 'no') return [1, 0];
  if (l === 1 && t.oneway !== 'yes') return [1, 0];
  if (l >= 2 || t.lane_markings === 'yes' || t.oneway === 'yes' && /^(trunk|primary)$/.test(t.highway) || /^(trunk|primary)$/.test(t.highway)) return [2, 0];
  return [0, 0];
}
async function largeurs(T, fr, hors, rate) {   // parcours à cheval sur la frontière (7 Majeurs) : les deux sources
  const out = [], K = (c, g) => { if (g.length > 1) out.push([c, g]); };
  if (fr) for (const f of await wfs('troncon_de_route', "importance IN ('1','2','3','4')", T.boxes(40, 4000), 'geometrie', 'importance,largeur_de_chaussee,nature')) for (const g of lines(f.geometry)) K(classeIgn(f.properties), g);
  if (!hors) return out;
  const line = thin(T.p, 15), seen = new Set(), step = 220;
  try { for (let i = 0; i < line.length - 1; i += step) {
    const S = line.slice(i, i + step + 1), P = S.map(([x, z]) => (T.la0 - z / KZ).toFixed(5) + ',' + (T.lo0 + x / T.kx).toFixed(5)).join(',');
    for (const e of await overpass(`[out:json][timeout:50];way["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential)$"](around:25,${P});out tags geom;`)) if (!seen.has(e.id)) { seen.add(e.id); const c = classeOsm(e.tags || {}); if (c[0]) K(c, (e.geometry || []).filter(Boolean).map(g => [g.lon, g.lat])); }
  } } catch (e) { if (!out.length) throw e; rate(e); }   // ce qui est déjà lu sert, le reste sera redemandé
  return out;
}

// pts : [[lat, lon, …]…]. Rend { v, ok, la0, lo0, N: [q…] }, q en quarts de mètre, différences successives (comme waterdata.js)
export async function fetchNationales(pts, { log = () => {} } = {}) {
  const T = new Trace(pts), fr = pts.some((p, i) => i % 50 === 0 && inFrance(p[0], p[1])); let ok = true, n = 0;
  const hors = !fr || await abroad(pts).catch(() => false), R = [];
  const lire = async (nom, f) => { try { R.push(...await f(T)); n++; } catch (e) { ok = false; log(nom + ' : ' + (e?.message || e)); } };
  const haut = enMontagne(pts), M = haut.length > 1 ? new Trace(haut) : null; let L = null;
  await Promise.all([fr && lire('IGN', ign), hors && lire('OpenStreetMap', osm)]);
  if (M) try { L = await largeurs(M, fr, hors, (e) => { ok = false; log('largeurs, OpenStreetMap : ' + (e?.message || e)); }); } catch (e) { ok = false; log('largeurs : ' + (e?.message || e)); }
  if (!n && !L) return null;
  // N absent : classement inconnu ; fr : parcours tout en France, une route absente de L est une toute petite route (importance 5)
  const garde = (C) => C.some((p, i) => { const b = C[i + 1] || p; return [0, 0.5].some(k => { const x = p[0] + (b[0] - p[0]) * k, z = p[1] + (b[1] - p[1]) * k; return T.dist(T.la0 - z / KZ, T.lo0 + x / T.kx, 60) < 60; }); }), xz = (c) => c.map(q => T.xz(q[1], q[0]));
  return { v: NAT_V, ok, la0: T.la0, lo0: T.lo0, ...(n ? { N: R.map(xz).filter(garde).map(c => enc(thin(c, 0.6))) } : {}), ...(L ? { fr: hors ? 0 : 1, L: L.map(([c, g]) => [c, xz(g)]).filter(([, g]) => garde(g)).map(([c, g]) => [...c, ...enc(thin(g, 0.6))]) } : {}) };
}

const PRES = 18, SENS = Math.cos(35 * Math.PI / 180);   // m entre le tracé GPS et l'axe de la route ; même direction (une nationale traversée ne compte pas)
// segments des routes R (q en quarts de mètre) rangés par cases de 50 m, dans le repère du parcours ; v = ce que porte chaque route
const C = 50;
function ranger(D, r, R, q = (x) => x, v = () => 1) {
  const G = new Map(), kx = Math.cos(r.lat0 * Math.PI / 180) * 111320, dx = (D.lo0 - r.lon0) * kx, dz = -(D.la0 - r.lat0) * KZ, fx = Math.cos(r.lat0 * Math.PI / 180) / Math.cos(D.la0 * Math.PI / 180);
  for (const l of R) {
    const p = dec(q(l)).map(([x, z]) => [x * fx + dx, z + dz]), o = v(l);
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue; const s = [ax, az, (bx - ax) / L, (bz - az) / L, L, o];
      for (let a = Math.floor((Math.min(ax, bx) - PRES) / C); a <= Math.floor((Math.max(ax, bx) + PRES) / C); a++) for (let b = Math.floor((Math.min(az, bz) - PRES) / C); b <= Math.floor((Math.max(az, bz) + PRES) / C); b++) { const k = a + ',' + b, l = G.get(k); l ? l.push(s) : G.set(k, [s]); }
    }
  }
  return G;
}
// route la plus proche de l'échantillon i, dans la même direction : ce qu'elle porte, ou undefined
function proche(G, r, i) {
  const L = G.get(Math.floor(r.x[i] / C) + ',' + Math.floor(r.z[i] / C)); if (!L) return;
  const a = Math.max(0, i - 1), b = Math.min(r.n - 1, i + 1), ux = r.x[b] - r.x[a], uz = r.z[b] - r.z[a], u = Math.hypot(ux, uz) || 1; let m = PRES, o;
  for (const [x, z, vx, vz, l, v] of L) {
    if (Math.abs(ux * vx + uz * vz) / u < SENS) continue;
    const px = r.x[i] - x, pz = r.z[i] - z, t = Math.max(0, Math.min(l, px * vx + pz * vz)), d = Math.hypot(px - vx * t, pz - vz * t); if (d < m) { m = d; o = v; }
  }
  return o;
}
// vraies largeurs le long du parcours : { c : classe 0/1/2 par échantillon, w : largeur en m (0 inconnue) }, ou null si rien n'est connu
export function largeursRoute(D, r) {
  if (!D?.L || !D.L.length && !(D.fr && D.ok)) return null;
  const G = ranger(D, r, D.L, (l) => l.slice(2), (l) => l), c = new Uint8Array(r.n), w = new Float32Array(r.n);
  for (let i = 0; i < r.n; i++) { const o = proche(G, r, i); if (o) { c[i] = o[0]; w[i] = o[1]; } else if (D.fr && D.ok) c[i] = 1; }
  return { c, w };
}
// échantillons du parcours posés sur une route nationale : Uint8Array de route.n, ou null si le classement est inconnu
export function surNationale(D, r) {
  if (!D?.N) return null;
  const n = r.n, on = new Uint8Array(n), G = ranger(D, r, D.N); if (!G.size) return on;
  for (let i = 0; i < n; i++) if (proche(G, r, i)) on[i] = 1;
  // petits trous (rond-point, GPS qui s'écarte) comblés, petits bouts (croisement en biais) retirés
  const lisse = (v, m) => { const max = Math.round(m / r.step); for (let i = 0; i < n;) { let j = i; while (j < n && on[j] === on[i]) j++; if (on[i] === v && j - i < max && i > 0 && j < n) on.fill(1 - v, i, j); i = j; } };
  lisse(0, 80); lisse(1, 120);
  return on;
}
