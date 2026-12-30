// Forts militaires en 3D, au bord du parcours et sur les collines autour (données : fortsdata.js). Chaque fort suit sa vraie
// enceinte : murs à talus posés sur le relief, cordon, parapet percé d'embrasures, rempart de terre, porte tournée vers la route,
// casernes voûtées. Sans forme connue, un petit fort de plan simple est posé au bon endroit. Rien sur la chaussée ni sur les routes
// voisines. Construits un par un quand on s'en approche ; deux dessins par fort au plus.
import * as THREE from 'three';
import { stoneTex } from './landmarks.js';
import { ROAD_HALF } from './road.js';
import { sideRoadClear } from './roads.js';

const TAU = Math.PI * 2, KZ = 110540;
export const dansPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const bordPoly = (P, x, z) => { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const vx = P[i][0] - P[j][0], vz = P[i][1] - P[j][1], t = Math.max(0, Math.min(1, ((x - P[j][0]) * vx + (z - P[j][1]) * vz) / (vx * vx + vz * vz || 1))); m = Math.min(m, Math.hypot(x - P[j][0] - vx * t, z - P[j][1] - vz * t)); } return m; };
const aire = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; a += P[i][0] * q[1] - q[0] * P[i][1]; } return a / 2; };

// pierre du pays : grès rose des Vosges et d'Alsace, brique du Nord, pierre grise des Alpes, calcaire clair ailleurs
function pierre(la, lo) {
  if (la > 49.9 && la < 51.6 && lo > 1.5 && lo < 5) return [0.80, 0.50, 0.40];
  if (la > 47.4 && la < 49.3 && lo > 6.6 && lo < 8.3) return [0.98, 0.74, 0.66];
  if (la > 44 && la < 46.5 && lo > 6 && lo < 8) return [0.98, 1.06, 1.22];
  return [1.22, 1.22, 1.24];
}
const TUILE = [0.62, 0.30, 0.19], HERBE = [0.23, 0.28, 0.12], NOIR = [0.035, 0.032, 0.03], DALLE = [0.85, 0.83, 0.78];

class Maille {
  constructor() { this.s = { p: [], n: [], u: [], c: [] }; this.f = { p: [], n: [], u: [], c: [] }; }
  // quadrilatère a b c d (dans l'ordre du tour), vu du côté de la normale voulue (nx, ny, nz)
  quad(m, col, a, b, c, d, nx, ny, nz, U = null) {
    const B = this[m], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let x = e[1] * g[2] - e[2] * g[1], y = e[2] * g[0] - e[0] * g[2], z = e[0] * g[1] - e[1] * g[0]; let L = Math.hypot(x, y, z);
    if (L < 1e-6) { const k = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; x = e[1] * k[2] - e[2] * k[1]; y = e[2] * k[0] - e[0] * k[2]; z = e[0] * k[1] - e[1] * k[0]; L = Math.hypot(x, y, z) || 1; }
    const inv = x * nx + y * ny + z * nz < 0, s = (inv ? -1 : 1) / L, w = Math.hypot(...e), h = Math.hypot(...g), T = U || [[0, a[1] / 3], [w / 3, b[1] / 3], [w / 3, c[1] / 3], [0, d[1] / 3]];
    if (!U && Math.abs(y / L) > 0.7) { T[0] = [a[0] / 3, a[2] / 3]; T[1] = [b[0] / 3, b[2] / 3]; T[2] = [c[0] / 3, c[2] / 3]; T[3] = [d[0] / 3, d[2] / 3]; }
    const V = [a, b, c, d]; for (const i of inv ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { B.p.push(...V[i]); B.n.push(x * s, y * s, z * s); B.u.push(...T[i]); B.c.push(...col); }
  }
  // boîte orientée : centre (x, z), direction (u, v), longueur L, largeur W, de y0 à y1
  boite(m, col, x, z, u, v, L, W, y0, y1, haut = col, mh = m) {
    const P = (a, b, y) => [x + u * a * L / 2 - v * b * W / 2, y, z + v * a * L / 2 + u * b * W / 2];
    for (const [a, b, c, d, nx, nz] of [[-1, -1, 1, -1, v, -u], [1, -1, 1, 1, u, v], [1, 1, -1, 1, -v, u], [-1, 1, -1, -1, -u, -v]]) this.quad(m, col, P(a, b, y0), P(c, d, y0), P(c, d, y1), P(a, b, y1), nx, 0, nz);
    if (haut) this.quad(mh, haut, P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1), 0, 1, 0);
  }
  // baie en plein cintre, à plat sur un mur : pied (x, z), direction du mur (u, v), normale (nx, nz)
  arche(col, x, z, u, v, nx, nz, l, h, y) {
    const r = l / 2, H = h - r, P = [[-r, 0], [-r, H]]; for (let k = 1; k < 6; k++) { const a = Math.PI - k * Math.PI / 6; P.push([Math.cos(a) * r, H + Math.sin(a) * r]); } P.push([r, H], [r, 0]);
    const V = (q) => [x + u * q[0] + nx * 0.06, y + q[1], z + v * q[0] + nz * 0.06]; for (let i = 0; i + 1 < P.length - 1; i++) this.quad('f', col, V(P[P.length - 1]), V(P[i]), V(P[i + 1]), V(P[i + 1]), nx, 0, nz);
  }
  geo(m) { const B = this[m]; if (!B.p.length) return null; const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', B.p, 3], ['normal', B.n, 3], ['uv', B.u, 2], ['color', B.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.computeBoundingSphere(); return g; }
}

function tour(M, col, x, z, r, y0, y1) {
  const n = r > 15 ? 40 : 24, c = (k, q) => [x + Math.cos(k / n * TAU) * q, z + Math.sin(k / n * TAU) * q], e = Math.min(2.2, r * 0.22), t = y1 - 1.3;
  const an = (m, cl, ra, ya, rb, yb, inv = 1) => { for (let k = 0; k < n; k++) { const a = c(k, ra), b = c(k + 1, ra), d = c(k + 1, rb), f = c(k, rb), h = (k + 0.5) / n * TAU, W = TAU * r / n / 3, plat = Math.abs(yb - ya) < 0.01; M.quad(m, cl, [a[0], ya, a[1]], [b[0], ya, b[1]], [d[0], yb, d[1]], [f[0], yb, f[1]], plat ? 0 : Math.cos(h) * inv, plat ? 1 : 0, plat ? 0 : Math.sin(h) * inv, plat ? null : [[k * W, ya / 3], [(k + 1) * W, ya / 3], [(k + 1) * W, yb / 3], [k * W, yb / 3]]); } };
  an('s', col, r + 0.9, y0, r, t - 0.6); const cl = col.map(v => v * 1.12); an('s', cl, r + 0.25, t - 0.6, r + 0.25, t - 0.2); an('s', cl, r, t - 0.6, r + 0.25, t - 0.6); an('s', cl, r + 0.25, t - 0.2, r, t - 0.2);
  an('s', col, r, t - 0.2, r, y1); an('s', col, r, y1, r - e * 0.6, y1); an('s', col, r - e * 0.6, t, r - e * 0.6, y1, -1); an('s', DALLE, r - e * 0.6, t, 0, t);
  const m = Math.max(4, Math.round(r * 0.6)); for (let k = 0; k < m; k++) { const a = (k + 0.5) / m * TAU, u = -Math.sin(a), v = Math.cos(a); M.boite('f', NOIR, x + Math.cos(a) * (r - 0.05), z + Math.sin(a) * (r - 0.05), u, v, 1.1, 0.5, y1 - 0.85, y1 + 0.02); if (r < 15) M.boite('f', NOIR, x + Math.cos(a + 0.3) * (r + 0.12), z + Math.sin(a + 0.3) * (r + 0.12), u, v, 0.5, 0.6, y0 + (t - y0) * 0.62, y0 + (t - y0) * 0.62 + 1.3); }
}
// caserne voûtée (toit de terre), logis (tuiles) ou corps de défense (terrasse)
function corps(M, col, x, z, L, W, ang, y0, y1, toit) {
  const u = Math.cos(ang), v = Math.sin(ang), h = y1 - y0;
  if (toit === 'tile') {
    M.boite('s', col, x, z, u, v, L, W, y0 - 3, y1, null); const P = (a, b, y) => [x + u * a * (L / 2 + 0.3) - v * b * (W / 2 + 0.4), y, z + v * a * (L / 2 + 0.3) + u * b * (W / 2 + 0.4)], F = y1 + W * 0.22;
    M.quad('f', TUILE, P(-1, -1, y1), P(1, -1, y1), P(1, 0, F), P(-1, 0, F), v, 1, -u); M.quad('f', TUILE, P(-1, 1, y1), P(1, 1, y1), P(1, 0, F), P(-1, 0, F), -v, 1, u);
    for (const a of [-1, 1]) M.quad('s', col, P(a, -1, y1), P(a, 1, y1), P(a, 0, F), P(a, 0, F), u * a, 0, v * a);
  } else {
    M.boite('s', col, x, z, u, v, L, W, y0 - 3, y1, toit === 'earth' ? HERBE : DALLE, toit === 'earth' ? 'f' : 's');
    if (toit === 'earth') { const P = (a, b, y, e) => [x + u * a * (L / 2 - e) - v * b * (W / 2 - e), y, z + v * a * (L / 2 - e) + u * b * (W / 2 - e)], Y = y1 + 1.6, A = 0.7, B = Math.min(3.2, W * 0.3);
      for (const [a, b, c, d, nx, nz] of [[-1, -1, 1, -1, v, -u], [1, -1, 1, 1, u, v], [1, 1, -1, 1, -v, u], [-1, 1, -1, -1, -u, -v]]) M.quad('f', HERBE, P(a, b, y1, A), P(c, d, y1, A), P(c, d, Y, B), P(a, b, Y, B), nx, 1, nz); M.quad('f', HERBE.map(q => q * 1.1), P(-1, -1, Y, B), P(1, -1, Y, B), P(1, 1, Y, B), P(-1, 1, Y, B), 0, 1, 0); }
    else for (const s of [-1, 1]) { M.boite('s', col, x - v * s * (W / 2 - 0.3), z + u * s * (W / 2 - 0.3), u, v, L, 0.6, y1, y1 + 1); M.boite('s', col, x + u * s * (L / 2 - 0.3), z + v * s * (L / 2 - 0.3), -v, u, W, 0.6, y1, y1 + 1); }
  }
  const n = Math.max(1, Math.floor(L / 4.6)), l = Math.min(2.6, L / n * 0.6), H = Math.min(3.6, h * 0.68);
  if (h > 2.4) for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * L - L / 2; M.arche(NOIR, x + u * a - v * s * W / 2, z + v * a + u * s * W / 2, u, v, -v * s, u * s, toit === 'tile' ? l * 0.5 : l, toit === 'tile' ? H * 0.6 : H, y0 + (toit === 'tile' ? h * 0.3 : 0.1)); }
}

// plan simple quand la forme est inconnue : front à cinq côtés tourné vers la vallée, gorge droite derrière
const PLANS = { fort: [66, 46], redoute: [36, 28], batterie: [54, 26], citadelle: [90, 70] };
function planSimple(t, x, z, terrain, place) {
  let [L, W] = PLANS[t] || PLANS.fort; const k = Math.min(1, place / (L * 0.62)); L *= k; W *= k; if (L < 18) return null;
  const e = 30, gx = terrain.sample(x + e, z).h - terrain.sample(x - e, z).h, gz = terrain.sample(x, z + e).h - terrain.sample(x, z - e).h, g = Math.hypot(gx, gz), fx = g > 0.5 ? -gx / g : 0, fz = g > 0.5 ? -gz / g : 1;   // vers le bas de la pente
  const P = t === 'batterie' ? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.15], [0.3, 0.5], [-0.3, 0.5], [-0.5, 0.15]] : [[-0.5, -0.42], [-0.1, -0.42], [0, -0.55], [0.1, -0.42], [0.5, -0.42], [0.46, 0.2], [0, 0.55], [-0.46, 0.2]];
  return P.map(([a, b]) => [x + fz * a * L + fx * b * W, z - fx * a * L + fz * b * W]);
}

let ZONES = [];   // [polygone, xmin, xmax, zmin, zmax]
export function inFort(x, z, m = 5) { for (const q of ZONES) if (x > q[1] - m && x < q[2] + m && z > q[3] - m && z < q[4] + m && (dansPoly(q[0], x, z) || bordPoly(q[0], x, z) < m)) return true; return false; }
const cercle = (x, z, r) => Array.from({ length: 16 }, (_, k) => [x + Math.cos(k / 16 * TAU) * r, z + Math.sin(k / 16 * TAU) * r]);

export class Forts {
  constructor(scene) { this.group = new THREE.Group(); scene.add(this.group); this.list = []; this.shadows = false; }
  vider() { for (const f of this.list) this.defaire(f); this.list = []; ZONES = []; }
  defaire(f) { if (f.obj) { for (const m of f.obj) { this.group.remove(m); m.geometry.dispose(); } f.obj = null; } }
  setRoute(data, route, terrain, real) {
    this.vider(); this.route = route; this.terrain = terrain; this.real = real; if (!data) return;
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, W = (lo, la) => [(lo - route.lon0) * kx, -(la - route.lat0) * KZ];
    for (const d of data.F) {
      const [x, z] = W(d.lo, d.la), f = { ...d, x, z, P: null, obj: null }, s = terrain.sample(x, z);
      if (d.ring) { f.P = d.ring.slice(0, -1).map(p => W(p[0], p[1])); f.C = (d.in || []).map(q => ({ h: q.h, P: q.ring.slice(0, -1).map(p => W(p[0], p[1])) })); }
      else if (d.tours?.length) f.P = cercle(x + d.tours[0][0], z + d.tours[0][1], d.tours[0][2] + 1);
      else {
        let libre = Math.min(60, s.d - ROAD_HALF - 3); for (let r = 8; r < libre; r += 6) for (let a = 0; a < 12; a++) if (sideRoadClear(x + Math.cos(a * TAU / 12) * r, z + Math.sin(a * TAU / 12) * r) < 1.5) { libre = r - 3; break; }
        if (s.h < 1.5) continue;   // au milieu de l'eau : on ne sait pas
        f.P = planSimple(d.t, x, z, terrain, libre); f.simple = true;
      }
      if (!f.P || f.P.length < 3) continue; if (aire(f.P) < 0) f.P.reverse(); f.S = aire(f.P); if (f.S < 60) continue;
      const X = f.P.map(p => p[0]), Z = f.P.map(p => p[1]); f.R = Math.max(...f.P.map(p => Math.hypot(p[0] - x, p[1] - z)));
      // bâtiments de la carte dans l'enceinte : casernes de pierre au toit de terre, pas des immeubles à volets
      if (f.t !== 'citadelle' && !f.aile && f.S < 60000) { const D = this.dedans(f.P, X, Z); if (D.length) f.C = D.map(b => ({ P: b.pts, h: Math.min(8, b.h || 5) })); }
      f.box = [f.P, Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)]; this.list.push(f);
    }
    ZONES = this.list.filter(f => f.t !== 'citadelle' || f.S < 20000).map(f => f.box);   // grande citadelle : une ville avec ses arbres
  }
  // bâtiments de la carte remplacés par le fort : seulement ceux qu'il redessine
  masque() {
    const M = []; for (const f of this.list) { if (f.mask) M.push([f.x, f.z, f.mask]); for (const c of f.corps || []) M.push([f.x + c[0], f.z + c[1], 6]); for (const Q of [...(f.b ? [f.P] : []), ...(f.C || []).map(c => c.P)]) { let x = 0, z = 0; for (const p of Q) { x += p[0]; z += p[1]; } M.push([x / Q.length, z / Q.length, 1.5]); } } return M;
  }
  // forts nommés près de la route : panneau de bord de route et étoile sur le profil, comme les autres lieux connus
  lieux(deja) {
    const L = [], nn = (s) => (s || '').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase().replace(/^ancien/, ''), kx = Math.cos(this.route?.lat0 * Math.PI / 180) * 111320;
    for (const f of this.list) if (f.n && f.dr < (f.imp <= 3 ? 1500 : 900) && !deja.some(s => s.n && (nn(s.n) === nn(f.n) || (s.k === 'fort' && Math.hypot((s.la - f.la) * KZ, (s.lo - f.lo) * kx) < 200)))) L.push({ la: f.la, lo: f.lo, k: 'fort', n: f.n[0].toUpperCase() + f.n.slice(1), sc: Math.round(62 - 4 * (f.imp || 5) - f.dr / 150) });
    return L;
  }
  // un lieu « fort » de region.js déjà dessiné ici ne l'est pas une deuxième fois
  sansDouble(L) { if (!L || !this.list.length) return L; const kx = Math.cos(this.route.lat0 * Math.PI / 180) * 111320; return L.map(s => s.k === 'fort' && s.ring && this.list.some(f => Math.hypot((s.la - f.la) * KZ, (s.lo - f.lo) * kx) < Math.max(140, f.R)) ? { ...s, ring: undefined } : s); }
  setShadows(on) { this.shadows = on; }

  // loin : le relief lointain est dessiné par grands carreaux de 40 m, qui coupent les crêtes. Le fort est posé sur ces carreaux-là,
  // sinon il flotte au-dessus de la montagne ; il est refait sur le relief fin quand on s'en approche.
  batir(f, loin = false) {
    const M = new Maille(), T = this.terrain, col = pierre(f.la, f.lo), P = f.P, ox = f.x, oz = f.z, FOND = loin ? 14 : 5, G = new Map(), C = 40;
    const nd = (i, j) => { const k = i + ',' + j; let h = G.get(k); if (h === undefined) G.set(k, h = T.sample(i * C, j * C).h); return h; };
    const sol = loin ? (x, z) => { const i = Math.floor(x / C), j = Math.floor(z / C), u = x / C - i, v = z / C - j, a = nd(i, j), b = nd(i + 1, j), c = nd(i, j + 1), d = nd(i + 1, j + 1); return Math.min(u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v), u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u); } : (x, z) => T.sample(x, z).h;
    const E = P.map(p => sol(p[0], p[1])), bas = Math.min(...E), haut = Math.max(...E);
    const libre = (x, z, m) => { const d = T.sample(x, z).d; return (d > ROAD_HALF + 6 || T.axisDist(x, z) > ROAD_HALF + m) && sideRoadClear(x, z) > m - 1.5; };
    if (f.t !== 'tour') {
      const H = f.main ? f.h : f.b ? Math.min(11, Math.max(5, (f.h || 7) * 0.75)) : f.t === 'citadelle' ? 8 : f.t === 'batterie' ? 4.2 : f.t === 'redoute' ? 5 : 6.5;
      const EP = f.aile || (f.t === 'batterie' ? 2.4 : 3), petit = Math.sqrt(f.S) < 16, n = P.length, plein = petit && !f.aile;
      // sommets : décalage vers l'intérieur (d > 0) ou l'extérieur, en onglet
      const N = P.map((p, i) => { const q = P[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L, L]; });
      const O = P.map((_, i) => { const a = N[(i + n - 1) % n], b = N[i]; let x = a[0] + b[0], z = a[1] + b[1]; const k = 2 / Math.max(0.5, x * x + z * z); return [x * k, z * k]; });
      // tronçons d'une dizaine de mètres ; dessus horizontal, commun à tout le fort si le terrain est à peu près plat, sinon en gradins
      const S = []; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = N[i][2], m = Math.max(1, Math.round(L / 11)); for (let k = 0; k < m; k++) { const pt = (t) => { const w = 1 - t, X = a[0] * w + b[0] * t, Z = a[1] * w + b[1] * t, e = [0, 1].map(j => t === 0 ? O[i][j] : t === 1 ? O[(i + 1) % n][j] : N[i][j]); return { x: X, z: Z, o: e, h: sol(X, Z) }; }; const A = pt(k / m), B = pt((k + 1) / m), X = (A.x + B.x) / 2, Z = (A.z + B.z) / 2; S.push({ A, B, n: N[i], L: L / m, X, Z, g: Math.max(A.h, B.h, sol(X, Z)), l: Math.min(A.h, B.h), ok: [0.05, 0.5, 0.95].every(t => libre(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t, f.main ? 0.6 : 2.6)) }); } }
      const plat = haut - bas < 5 || (f.main && haut - bas < 9); for (const s of S) s.t = plat ? haut + H : bas + Math.ceil((s.g - bas) / 2.5) * 2.5 + H;
      if (!plat) for (let k = 0; k < 2; k++) S.map((s, i) => Math.max(s.t, Math.min(S[(i + S.length - 1) % S.length].t, S[(i + 1) % S.length].t))).forEach((t, i) => { S[i].t = t; });   // pas de créneau isolé
      const at = (p, d, y) => [p.x - p.o[0] * d, y, p.z - p.o[1] * d], cl = col.map(v => v * 1.13);
      // porte : le tronçon libre le plus proche du parcours
      let porte = null, pd = 1e9; const r = this.route; { let ri = 0, rd = 1e18; for (let i = 0; i < r.n; i += 10) { const d = (r.x[i] - ox) ** 2 + (r.z[i] - oz) ** 2; if (d < rd) { rd = d; ri = i; } } for (const s of S) if (s.ok && s.L > 6) { const vx = r.x[ri] - s.X, vz = r.z[ri] - s.Z, d = Math.hypot(vx, vz), face = (vx * s.n[0] + vz * s.n[1]) / (d || 1); const c = d + (face < 0.2 ? 500 : 0); if (c < pd) { pd = c; porte = s; } } }
      S.forEach((s, i) => {
        if (!s.ok) return; const { A, B, t } = s, [nx, nz] = s.n, w = t - 1.4, y0 = s.l - FOND, bt = Math.min(1.4, (t - s.l) * 0.12), Q = (d0, y00, d1, y1, c = col, m = 's', sg = 1, ny = 0) => M.quad(m, c, at(A, d0, y00), at(B, d0, y00), at(B, d1, y1), at(A, d1, y1), nx * sg, ny, nz * sg);
        Q(-bt, y0, 0, w - 0.3); Q(-0.22, w - 0.3, -0.22, w, cl); Q(0, w - 0.3, -0.22, w - 0.3, cl, 's', 0, -1); Q(-0.22, w, 0, w, cl, 's', 0, 1);   // talus, cordon
        if (plein) Q(0, w, 0, t);
        else if (f.aile) {   // caserne qui fait le tour de la cour
          const F = t + EP * 0.2; Q(0, w, 0, t); Q(-0.3, t, EP / 2, F, TUILE, 'f', 1, 1); Q(EP + 0.3, t, EP / 2, F, TUILE, 'f', -1, 1); Q(EP, y0, EP, t, col, 's', -1);
          const u = -nz, v = nx, k = Math.max(1, Math.floor(s.L / 4)); for (let j = 0; j < k; j++) { const q = (j + 0.5) / k, x = A.x + (B.x - A.x) * q, z = A.z + (B.z - A.z) * q; M.arche(NOIR, x - nx * EP, z - nz * EP, u, v, -nx, -nz, 1.5, 2.6, s.g + 0.2); M.boite('f', NOIR, x + nx * 0.02, z + nz * 0.02, u, v, 0.55, 0.3, w - 2.6, w - 1.5); }
        } else {   // parapet percé d'une embrasure, chemin de ronde, rempart de terre vers la cour
          const g = s.L > 5 ? 0.65 / s.L : 0, mi = (q) => ({ x: A.x + (B.x - A.x) * q, z: A.z + (B.z - A.z) * q, o: s.n });
          for (const [p, q] of g ? [[A, mi(0.5 - g)], [mi(0.5 + g), B]] : [[A, B]]) { M.quad('s', col, at(p, 0, w), at(q, 0, w), at(q, 0, t), at(p, 0, t), nx, 0, nz); M.quad('s', cl, at(p, 0, t), at(q, 0, t), at(q, 1.1, t), at(p, 1.1, t), 0, 1, 0); M.quad('s', col, at(p, 1.1, w), at(q, 1.1, w), at(q, 1.1, t), at(p, 1.1, t), -nx, 0, -nz); if (q !== B) M.quad('s', col, at(q, 0, w), at(q, 1.1, w), at(q, 1.1, t), at(q, 0, t), B.x - A.x, 0, B.z - A.z); if (p !== A) M.quad('s', col, at(p, 0, w), at(p, 1.1, w), at(p, 1.1, t), at(p, 0, t), A.x - B.x, 0, A.z - B.z); }
          Q(0, w, EP, w, DALLE, 's', 0, 1);
          const pied = Math.min(6.5, Math.sqrt(f.S) * 0.16), hA = sol(...at(A, EP + pied, 0).filter((_, k) => k !== 1)), hB = sol(...at(B, EP + pied, 0).filter((_, k) => k !== 1));
          if (plat && f.t !== 'citadelle' && f.t !== 'batterie' && !(f.main && f.mask) && w - Math.min(hA, hB) < 7.5 && [A, B].every(q => { const e = at(q, EP + pied, 0); return T.sample(e[0], e[2]).d > ROAD_HALF + 3; })) M.quad('f', HERBE, at(A, EP, w), at(B, EP, w), at(B, EP + pied, Math.min(w, hB) - 0.3), at(A, EP + pied, Math.min(w, hA) - 0.3), -nx, 1, -nz); else Q(EP, y0, EP, w, col, 's', -1);
        }
        // bouts : à chaque gradin et de part et d'autre d'une route qui traverse
        for (const [p, v, sg] of [[A, S[(i + S.length - 1) % S.length], -1], [B, S[(i + 1) % S.length], 1]]) if (!v.ok || v.t < t - 0.1) { const y = v.ok ? v.t - 1.6 : y0, e = f.aile ? EP : v.ok ? 1.1 : EP; M.quad('s', col, at(p, v.ok ? 0 : -bt, y), at(p, e, y), at(p, e, v.ok || f.aile ? t : w), at(p, 0, t), (B.x - A.x) * sg, 0, (B.z - A.z) * sg); }
        if (s === porte) { const u = -nz, v = nx, y = Math.max(sol(s.X + nx * 2, s.Z + nz * 2), s.l), h = Math.min(5.4, t - y + 0.4); M.boite('s', cl, s.X + nx * 0.5, s.Z + nz * 0.5, u, v, 5.2, 2.2, y - 2, y + h); M.arche(NOIR, s.X + nx * 1.6, s.Z + nz * 1.6, u, v, nx, nz, 2.7, Math.min(3.8, h - 1), y); M.boite('s', cl, s.X + nx * 0.6, s.Z + nz * 0.6, u, v, 6, 2.6, y + h, y + h + 0.35); }
      });
      if (plein || (f.b && f.S < 900)) { const G = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []), y = Math.max(...S.map(s => s.t)) - 0.05; for (const [a, b, c] of G) M.quad('s', DALLE, [P[a][0], y, P[a][1]], [P[b][0], y, P[b][1]], [P[c][0], y, P[c][1]], [P[c][0], y, P[c][1]], 0, 1, 0); }
      // échauguettes aux angles les plus saillants d'une citadelle
      if (f.t === 'citadelle') P.map((p, i) => { const a = N[(i + n - 1) % n], b = N[i]; return [a[0] * b[1] - a[1] * b[0] > 0 ? a[0] * b[0] + a[1] * b[1] : 2, i, a[2] + b[2]]; }).filter(q => q[0] < 0.5 && q[2] > 25).sort((a, b) => a[0] - b[0]).slice(0, 6).forEach(([, i]) => {
        const s = S.find(s => s.A.x === P[i][0] && s.A.z === P[i][1]); if (!s?.ok) return; const x = P[i][0], z = P[i][1], y = s.t - 1.8; for (let k = 0; k < 8; k++) { const c = (j, r) => [x + Math.cos(j * TAU / 8) * r, z + Math.sin(j * TAU / 8) * r], q = (r0, y0, r1, y1, cl2, m) => { const a = c(k, r0), b = c(k + 1, r0), d = c(k + 1, r1), e = c(k, r1); M.quad(m, cl2, [a[0], y0, a[1]], [b[0], y0, b[1]], [d[0], y1, d[1]], [e[0], y1, e[1]], Math.cos((k + 0.5) * TAU / 8), 0.01, Math.sin((k + 0.5) * TAU / 8)); }; q(0.2, y - 1.4, 1, y, col, 's'); q(1, y, 1, y + 2.6, cl, 's'); q(1.15, y + 2.6, 0.05, y + 3.8, col, 's'); } });
      // cour : la caserne voûtée quand la carte n'y montre aucun bâtiment
      for (const c of f.C || []) { if (c.P.some((p, i) => { const q = c.P[(i + 1) % c.P.length]; return [0, 0.25, 0.5, 0.75].some(t => T.axisDist(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) < ROAD_HALF + 1.5); })) continue; const Q = aire(c.P) < 0 ? c.P.slice().reverse() : c.P, y = Math.max(...Q.map(p => sol(p[0], p[1]))) + Math.min(9, Math.max(3.5, c.h || 5)); Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; M.quad('s', col, [p[0], bas - 3, p[1]], [q[0], bas - 3, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], (q[1] - p[1]) / L, 0, -(q[0] - p[0]) / L); }); Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = (q[0] - p[0]) / L, v = (q[1] - p[1]) / L, k = Math.floor(L / 4.8); for (let j = 0; j < k; j++) { const t = (j + 0.5) / k * L, x = p[0] + u * t, z = p[1] + v * t, g = sol(x + v, z - u); if (y - g > 3) M.arche(NOIR, x, z, u, v, v, -u, 2.3, Math.min(3.4, (y - g) * 0.7), g + 0.05); } if (L > 2) M.boite('s', col.map(w => w * 1.13), (p[0] + q[0]) / 2 + v * 0.1, (p[1] + q[1]) / 2 - u * 0.1, u, v, L + 0.3, 0.5, y - 0.1, y + 0.5); });
        for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(Q.map(p => new THREE.Vector2(p[0], p[1])), [])) M.quad('f', HERBE, [Q[a][0], y, Q[a][1]], [Q[b][0], y, Q[b][1]], [Q[d][0], y, Q[d][1]], [Q[d][0], y, Q[d][1]], 0, 1, 0); }
      if (!f.main && !f.C?.length && f.S > 700 && f.t !== 'citadelle') this.caserne(M, f, col, sol, EP + Math.min(6.5, Math.sqrt(f.S) * 0.16));
    }
    for (const c of f.corps || []) { const x = ox + c[0], z = oz + c[1], u = Math.cos(c[4]), v = Math.sin(c[4]), G = [-1, 0, 1].map(k => sol(x + u * k * c[2] / 2, z + v * k * c[2] / 2)), y = Math.max(...G); corps(M, col, x, z, c[2], c[3], c[4], y, y + c[5], c[6]); }
    for (const c of f.tours || []) { const x = ox + c[0], z = oz + c[1], y = Math.max(sol(x, z), 1), b = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(k => sol(x + Math.cos(k * TAU / 8) * c[2], z + Math.sin(k * TAU / 8) * c[2]))); tour(M, col, x, z, c[2], b - FOND, y + c[3]); }
    // repère local : plus précis loin de l'origine
    for (const m of ['s', 'f']) for (let i = 0, p = M[m].p; i < p.length; i += 3) { p[i] -= ox; p[i + 2] -= oz; }
    return M;
  }
  dedans(P, X, Z) {
    if (!this.real?.buildingsIn) return []; const L = [], vu = new Set(), x0 = Math.floor(Math.min(...X) / 160), x1 = Math.floor(Math.max(...X) / 160), z0 = Math.floor(Math.min(...Z) / 160), z1 = Math.floor(Math.max(...Z) / 160);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) for (const b of this.real.buildingsIn(i * 160 + 1, j * 160 + 1) || []) { if (vu.has(b.id) || b.pts.length < 3) continue; vu.add(b.id); const S = Math.abs(aire(b.pts)); let x = 0, z = 0; for (const p of b.pts) { x += p[0]; z += p[1]; } if (S > 25 && S < 0.6 * aire(P) && dansPoly(P, x / b.pts.length, z / b.pts.length)) L.push({ pts: b.pts.slice(), h: b.h }); }
    return L;
  }
  // la plus longue caserne qui tient dans la cour, sur un sol à peu près plat
  caserne(M, f, col, sol, marge) {
    let best = null; const [P, x0, x1, z0, z1] = f.box, W = f.S > 2500 ? 10 : 7;
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const x = x0 + (x1 - x0) * (a + 0.5) / 5, z = z0 + (z1 - z0) * (b + 0.5) / 5; if (!dansPoly(P, x, z)) continue;
      for (let k = 0; k < 6; k++) { const g = k * Math.PI / 6, u = Math.cos(g), v = Math.sin(g); let L = 0; for (let l = 5; l < 26; l += 3) { if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([s, t]) => { const X = x + u * s * l - v * t * W / 2, Z = z + v * s * l + u * t * W / 2; return !dansPoly(P, X, Z) || bordPoly(P, X, Z) < marge || this.terrain.sample(X, Z).d < ROAD_HALF + 5 || sideRoadClear(X, Z) < 1.5; })) break; if (Math.abs(sol(x + u * l, z + v * l) - sol(x - u * l, z - v * l)) > 3) break; L = l * 2; } if (L >= 10 && (!best || L > best.L)) best = { x, z, g, L }; } }
    if (best) { const y = Math.max(sol(best.x, best.z), sol(best.x + Math.cos(best.g) * best.L / 2, best.z + Math.sin(best.g) * best.L / 2), sol(best.x - Math.cos(best.g) * best.L / 2, best.z - Math.sin(best.g) * best.L / 2)); corps(M, col, best.x, best.z, best.L, W, best.g, y, y + 4.6, 'earth'); }
  }
  // un seul fort fabriqué par image, le plus proche d'abord ; oublié quand il est loin derrière
  update(x, z, portee, pres = 900, sol = null, visible = true) {
    this.group.visible = visible; if (!visible || !this.list.length) return 0;
    this.mats ||= [new THREE.MeshStandardMaterial({ map: stoneTex(), vertexColors: true, roughness: 0.95 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })];
    const V = Math.min(7000, portee); let but = null, reste = 0;
    for (const f of this.list) {
      f.d = Math.hypot(f.x - x, f.z - z) - f.R; const loin = f.d > pres - 220 - 2 * f.R + (f.loin === false ? 60 : 0);
      if (f.obj) { for (const m of f.obj) { m.visible = f.d < V && (!sol || sol(f.x, f.z, f.d)); m.castShadow = this.shadows && f.d < 500; } if (f.d > V + 2500) this.defaire(f); }
      if (f.d < V + 600 && (!f.obj || f.loin !== loin)) { reste++; if (!but || f.d < but.d) { but = f; but.va = loin; } }
    }
    if (!but) return 0;
    const M = this.batir(but, but.va); this.defaire(but); but.loin = but.va; but.obj = [];
    ['s', 'f'].forEach((m, i) => { const g = M.geo(m); if (!g) return; const o = new THREE.Mesh(g, this.mats[i]); o.position.set(but.x, 0, but.z); o.receiveShadow = true; o.castShadow = this.shadows && but.d < 500; this.group.add(o); but.obj.push(o); });
    return reste - 1;
  }
}
