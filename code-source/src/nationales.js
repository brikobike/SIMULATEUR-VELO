// Routes nationales du parcours (Patrick, 2026-12-29 : « Les bornes de jalonnement en bordure de route ne sont présentes que
// sur les routes Nationales »). Cherchées à l'ouverture du parcours, même converti il y a longtemps : classement administratif
// de l'IGN BD TOPO en France (en Corse, les routes territoriales T10, T20… y sont classées « Nationale ») ; ailleurs, les
// grandes routes d'OpenStreetMap (trunk, primary). Classement inconnu (hors connexion) : pas de balises.
// Ne dépend ni du moteur 3D ni de la page (essais dans node).
import { Trace, wfs, overpass, lines, thin, inFrance, KZ } from './region.js';
import { abroad, dec } from './waterdata.js';
export const NAT_V = 1;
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

// pts : [[lat, lon, …]…]. Rend { v, ok, la0, lo0, N: [q…] }, q en quarts de mètre, différences successives (comme waterdata.js)
export async function fetchNationales(pts, { log = () => {} } = {}) {
  const T = new Trace(pts), fr = pts.some((p, i) => i % 50 === 0 && inFrance(p[0], p[1])); let ok = true, n = 0;
  const hors = !fr || await abroad(pts).catch(() => false), R = [];
  const lire = async (nom, f) => { try { R.push(...await f(T)); n++; } catch (e) { ok = false; log(nom + ' : ' + (e?.message || e)); } };
  await Promise.all([fr && lire('IGN', ign), hors && lire('OpenStreetMap', osm)]);
  if (!n) return null;
  return { v: NAT_V, ok, la0: T.la0, lo0: T.lo0, N: R.map(c => c.map(q => T.xz(q[1], q[0]))).filter(c => c.some((p, i) => { const b = c[i + 1] || p; return [0, 0.5].some(k => { const x = p[0] + (b[0] - p[0]) * k, z = p[1] + (b[1] - p[1]) * k; return T.dist(T.la0 - z / KZ, T.lo0 + x / T.kx, 60) < 60; }); })).map(c => enc(thin(c, 0.6))) };
}

const PRES = 18, SENS = Math.cos(35 * Math.PI / 180);   // m entre le tracé GPS et l'axe de la route ; même direction (une nationale traversée ne compte pas)
// échantillons du parcours posés sur une route nationale : Uint8Array de route.n, ou null si le classement est inconnu
export function surNationale(D, r) {
  if (!D) return null;
  const n = r.n, on = new Uint8Array(n), C = 50, G = new Map(), kx = Math.cos(r.lat0 * Math.PI / 180) * 111320, dx = (D.lo0 - r.lon0) * kx, dz = -(D.la0 - r.lat0) * KZ, fx = Math.cos(r.lat0 * Math.PI / 180) / Math.cos(D.la0 * Math.PI / 180);
  for (const q of D.N) {
    const p = dec(q).map(([x, z]) => [x * fx + dx, z + dz]);
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue; const s = [ax, az, (bx - ax) / L, (bz - az) / L, L];
      for (let a = Math.floor((Math.min(ax, bx) - PRES) / C); a <= Math.floor((Math.max(ax, bx) + PRES) / C); a++) for (let b = Math.floor((Math.min(az, bz) - PRES) / C); b <= Math.floor((Math.max(az, bz) + PRES) / C); b++) { const k = a + ',' + b, l = G.get(k); l ? l.push(s) : G.set(k, [s]); }
    }
  }
  if (!G.size) return on;
  for (let i = 0; i < n; i++) {
    const L = G.get(Math.floor(r.x[i] / C) + ',' + Math.floor(r.z[i] / C)); if (!L) continue;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), ux = r.x[b] - r.x[a], uz = r.z[b] - r.z[a], u = Math.hypot(ux, uz) || 1;
    for (const [x, z, vx, vz, l] of L) {
      if (Math.abs(ux * vx + uz * vz) / u < SENS) continue;
      const px = r.x[i] - x, pz = r.z[i] - z, t = Math.max(0, Math.min(l, px * vx + pz * vz)); if (Math.hypot(px - vx * t, pz - vz * t) < PRES) { on[i] = 1; break; }
    }
  }
  // petits trous (rond-point, GPS qui s'écarte) comblés, petits bouts (croisement en biais) retirés
  const lisse = (v, m) => { const max = Math.round(m / r.step); for (let i = 0; i < n;) { let j = i; while (j < n && on[j] === on[i]) j++; if (on[i] === v && j - i < max && i > 0 && j < n) on.fill(1 - v, i, j); i = j; } };
  lisse(0, 80); lisse(1, 120);
  return on;
}
