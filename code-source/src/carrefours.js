// Vrais carrefours (Patrick, 2026-12-29 : « des routes qui partent en arrondi sur les côtés, ça ne ressemble pas du tout à la
// réalité », puis « des panneaux stop avec des bandes blanches au sol pour les autres usagers et que le cycliste soit prioritaire »).
// Avant : la route voisine arrivait comme une digue aux flancs noirs, posée contre la chaussée. Maintenant, à chaque carrefour :
//  - la chaussée s'ouvre entre deux angles arrondis de rayon réel (3 à 8 m), quelle que soit l'incidence de la route ;
//  - ligne de rive en pointillés devant l'ouverture, bande STOP et axe sur la route voisine, panneau STOP pour ses usagers ;
//  - côté cycliste, panneau « priorité au prochain carrefour » (AB2) avant les routes importantes ;
//  - les bas-côtés sont en herbe ou en terre, plus en bitume.
// Tout est calculé d'après la forme des routes : convient aux parcours déjà convertis.
// Sens de circulation : à droite, comme partout dans l'appli.
import * as THREE from 'three';
import { dansMur, reserve } from './bord.js';

const RADIUS = (k, w) => k === 0 || k === 6 ? 8 : w >= 5 ? 6 : w >= 3.8 ? 4.5 : 3;   // rayon des angles (m)
const IN = 0.4;          // m : recouvrement de la chaussée du parcours (cache sa ligne de rive)
const VERGE = 1.2;       // m : largeur du bas-côté des routes voisines
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// distance de (x, z) à une ligne [[x, z], …], point le plus proche et rang du segment
function toLine(P, x, z) {
  let b = Infinity, bi = 0, bt = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], vx = P[i + 1][0] - a[0], vz = P[i + 1][1] - a[1], ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / ll)) : 0;
    const d = (x - a[0] - vx * t) ** 2 + (z - a[1] - vz * t) ** 2; if (d < b) { b = d; bi = i; bt = t; }
  }
  return { d: Math.sqrt(b), i: bi, t: bt };
}

// ouverture d'une route voisine sur le parcours, à son bout e (0 : début, 1 : fin) ; null = raccord simple d'avant
export function mouth(S, l, e) {
  const R = S.route, Q = e ? [...l.pts].reverse() : l.pts, a = Q[0], f = S.near(a[0], a[1]);
  if (f.i < 0 || (R.surf && R.surf[f.i]) || (R.br && R.br[f.i]) || l.k === 2) return null;
  let len = 0; const cum = [0]; for (let i = 1; i < Q.length; i++) cum.push(len += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
  const room = Math.min(24, l.a0 && l.a1 ? len * 0.45 : len * 0.9); if (room < 6) return null;
  // parcours autour du carrefour, dans le repère du calcul
  const i0 = Math.max(0, f.i - 9), i1 = Math.min(R.n - 1, f.i + 10), way = []; for (let i = i0; i <= i1; i++) way.push([R.x[i], R.z[i]]);
  const H = S.half(f.i), hw = l.w / 2, near = (x, z) => { const n = toLine(way, x, z), A = way[n.i], B = way[n.i + 1]; return { d: n.d, i: i0 + n.i, t: n.t, px: mix(A[0], B[0], n.t), pz: mix(A[1], B[1], n.t) }; };
  if (f.i < 2 || f.i > R.n - 4) return null;   // départ et arrivée : la route continue tout droit
  const at = (s) => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++; const A = Q[i], B = Q[i + 1], t = (s - cum[i]) / ((cum[i + 1] - cum[i]) || 1), p = []; for (let j = 0; j < 6; j++) p[j] = A[j] !== undefined && B[j] !== undefined ? mix(A[j], B[j], t) : (t < 0.5 ? A : B)[j]; const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return { p, ax: (B[0] - A[0]) / L, az: (B[1] - A[1]) / L }; };
  // direction du parcours et côté de la route voisine
  const h = R.head[f.i], q8 = at(Math.min(8, room)).p, dx = q8[0] - a[0], dz = q8[1] - a[1], dl = Math.hypot(dx, dz) || 1, sin = Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) / dl;
  if (sin < 0.3) return null;                  // presque parallèle : bretelle, pas un carrefour
  const E = (x, z) => near(x, z).d - H;
  let r = RADIUS(l.k, l.w), eRoom = 0; for (let s = room; s > 0 && !eRoom; s -= 0.5) { const p = at(s).p; if (E(p[0], p[1]) > 0) eRoom = E(p[0], p[1]); }
  r = Math.min(r, eRoom - 2.5); if (r < 1) return null;
  const axis = []; for (let s = 0; s <= room; s += 1) axis.push(at(s).p); { const p = at(room).p; axis.push(p); }
  // point à l'intérieur de la chaussée ? (réunion des deux routes, angles arrondis de rayon r)
  const inside = (x, z) => { const u = toLine(axis, x, z).d - hw; if (u <= 0) return true; if (u >= r) return false; const v = Math.max(0, E(x, z)); return v < r && (r - u) ** 2 + (r - v) ** 2 >= r * r; };
  // rangées : le long du parcours au bord de la chaussée, puis de plus en plus en travers de la route voisine
  const rows = []; let s0 = -1, end = room;
  const row = (s) => {
    const { p, ax, az } = at(s), n = near(p[0], p[1]), A = way[n.i - i0], B = way[n.i - i0 + 1], tl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    let tx = (B[0] - A[0]) / tl, tz = (B[1] - A[1]) / tl; const gx = -az, gz = ax; if (tx * gx + tz * gz < 0) { tx = -tx; tz = -tz; }
    const ev = n.d - H; if (s0 < 0 && ev > 1) s0 = s;
    const w = s0 < 0 ? 0 : smooth(s0, Math.max(s0 + 4, end), s); let ux = mix(tx, gx, w), uz = mix(tz, gz, w); const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const ext = (g) => { let a = hw, b = hw; while (b < 16 && inside(p[0] + ux * b * g, p[1] + uz * b * g)) { a = b; b += 0.4; } if (b > hw) for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (inside(p[0] + ux * m * g, p[1] + uz * m * g)) a = m; else b = m; } return a; };
    return { s, p, ux, uz, ev, L: ext(1), R: ext(-1) };
  };
  for (let s = 0; s <= room; s += 0.5) { const p = at(s).p; if (E(p[0], p[1]) > r + 2.5) { end = s; break; } }
  for (let s = 0; s < end - 0.2;) { const q = row(s); rows.push(q); s += q.ev < 0 ? Math.max(0.2, -q.ev) : q.ev < 0.6 ? 0.3 : q.ev < 2 ? 0.5 : 1; }
  rows.push(row(end));
  // usagers de cette route : cédez le passage au rond-point, STOP ailleurs
  const ring = S.islands.some(o => Math.hypot(a[0] - o.x, a[1] - o.z) < o.r + H + 4);
  return { l, e, H, hw, r, len, end, rows, axis, near, inside, at, ring, f, way, i0, x: a[0], z: a[1], sin, side: -1 };
}

// deux ouvertures voisines (carte dessinée en double, voies d'entrée et de sortie) : une seule est peinte et a son panneau
export function pairs(M) {
  const C = new Map(), key = (x, z) => Math.floor(x / 40) * 100003 + Math.floor(z / 40), dir = (m) => { const a = m.at(Math.min(8, m.end)).p, l = Math.hypot(a[0] - m.x, a[1] - m.z) || 1; return [(a[0] - m.x) / l, (a[1] - m.z) / l]; };
  for (const m of M) { m.by = []; m.mute = false; const k = key(m.x, m.z); let L = C.get(k); if (!L) C.set(k, L = []); L.push(m); }
  for (const m of M) for (const i of [-40, 0, 40]) for (const j of [-40, 0, 40]) for (const o of C.get(key(m.x + i, m.z + j)) || []) if (o !== m && Math.hypot(o.x - m.x, o.z - m.z) < 26) m.by.push(o);
  for (const m of M) { const a = dir(m); m.mute = m.by.some(o => { const b = dir(o); return !o.mute && Math.hypot(o.x - m.x, o.z - m.z) < 7 && a[0] * b[0] + a[1] * b[1] > 0.85 && (o.l.w > m.l.w || (o.l.w === m.l.w && (o.len > m.len || (o.len === m.len && M.indexOf(o) < M.indexOf(m))))); }); }
}

// chaussée voisine sans ses deux bouts : l'ouverture les remplace
export function trimmed(l) {
  let P = l.pts;
  for (const e of [0, 1]) {
    const m = l.m[e]; if (!m) continue;
    const Q = e ? [...P].reverse() : P.slice(), cut = m.end - 0.15; let s = 0, i = 0;
    while (i + 1 < Q.length) { const d = Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]); if (s + d > cut) break; s += d; i++; }
    P = [m.at(cut).p, ...Q.slice(i + 1)]; if (e) P.reverse();
  }
  return P;
}

// bas-côté : bande de sol qui part du bord de la chaussée et descend jusqu'au sol dessiné. edge : [[x, y, z], …], g : côté
export function verge(edge, g, S, y, buf) {
  const n = edge.length; if (n < 2 || !S.colAt) return;
  const pos = [], uv = [], idx = [], col = [], c = VCOL;
  for (let i = 0; i < n; i++) {
    const A = edge[Math.max(0, i - 1)], B = edge[Math.min(n - 1, i + 1)], [x, h, z] = edge[i]; let dx = B[0] - A[0], dz = B[2] - A[2]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const X = x - dz * g * VERGE, Z = z + dx * g * VERGE, gr = y(X, Z) - 0.16;
    if (i % 4 === 0 || i === n - 1) S.colAt(X, Z, c);
    pos.push(x, h - 0.03, z, X, Math.max(h - 5, Math.min(h - 0.06, gr - 0.1)), Z); uv.push(0, 0, 0, 0); col.push(c.r, c.g, c.b, 1, c.r, c.g, c.b, 1);
    if (i < n - 1) { const a = i * 2; g > 0 ? idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  buf.verge.push({ pos, uv, idx, col });
}
const VCOL = new THREE.Color();

// dessine une ouverture : chaussée, bas-côtés, marquages
export function drawMouth(S, m, buf, y) {
  const { rows, near, H, hw, l } = m, bias = 0.012, pos = [], uv = [], idx = [], col = [], W = 9, mt = !!S.route.mont && S.route.mont[m.f.i] > 0, big = !mt && !S.route.worn && (l.k === 0 || l.k === 6 || l.w >= 5.5);
  const Y = (x, z, p) => S.lift(x, z, p, l.k, bias, y, near(x, z));
  const edges = [[], []];
  // à l'intérieur d'un virage serré, les segments droits de l'ouverture passent à côté du bord arrondi de la chaussée :
  // sa ligne de rive pleine restait visible. Le recouvrement grandit de la flèche de l'arc (pas du parcours + pas de l'ouverture).
  const pas0 = Math.max(rows[0].L - hw, rows[0].R - hw, hw) / 2, way = m.way;
  const over = (i) => {
    let k = 0;
    for (let j = Math.max(1, i - 1); j <= Math.min(way.length - 2, i + 2); j++) {
      const a = way[j - 1], b = way[j], c = way[j + 1], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
      k = Math.max(k, Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) / (Math.hypot(ux, uz) || 1));
    }
    return Math.min(1.2, IN + k * (S.route.step ** 2 + pas0 * pas0) / 8);
  };
  rows.forEach((q, i) => {
    const c = q.p, lat = [q.L, (q.L + hw) / 2, hw, hw / 2, 0, -hw / 2, -hw, -(q.R + hw) / 2, -q.R];
    lat.forEach((w, j) => {
      let x = c[0] + q.ux * w, z = c[1] + q.uz * w; const n = near(x, z), bord = H - over(n.i - m.i0);
      if (i === 0 || n.d < bord) { const nx = (x - n.px) / (n.d || 1), nz = (z - n.pz) / (n.d || 1); x = n.px + nx * bord; z = n.pz + nz * bord; }
      const h = Y(x, z, c); pos.push(x, h, z); uv.push((1 - w / (w > 0 ? q.L : q.R)) / 2, q.s / 12); col.push(1, 1, 1, 1);
      if (j === 0 && n.d > H - 0.05) edges[0].push([x, h, z]); if (j === W - 1 && n.d > H - 0.05) edges[1].push([x, h, z]);
    });
    if (i) for (let j = 0; j < W - 1; j++) { const b = i * W + j, a = b - W; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  });
  if (mt) S.gris(col);
  buf.small.push({ pos, uv, idx, col });
  // ux, uz pointe à droite du sens « en s'éloignant du parcours » : bord 0 = côté positif
  verge(edges[0], 1, S, y, buf); verge(edges[1], -1, S, y, buf);
  if (S.route.worn) return;                    // pays aux petites routes usées : pas de peinture
  // ---- marquages
  const quad = (A, B, C, D, dy = 0.02) => { const o = { pos: [], uv: [0, 0, 0, 0, 0, 0, 0, 0], idx: [0, 1, 2, 1, 3, 2], col: new Array(16).fill(1) }; for (const p of [A, B, C, D]) o.pos.push(p[0], p[2] + dy, p[1]); const ux = B[0] - A[0], uz = B[1] - A[1], vx = C[0] - A[0], vz = C[1] - A[1]; if (uz * vx - ux * vz < 0) o.idx = [0, 2, 1, 1, 2, 3]; buf.paint.push(o); };
  const rowAt = (s) => { let i = 0; while (i < rows.length - 2 && rows[i + 1].s < s) i++; const A = rows[i], B = rows[i + 1], t = Math.min(1, Math.max(0, (s - A.s) / ((B.s - A.s) || 1))); return { p: A.p.map((v, j) => mix(v, B.p[j], t)), ux: mix(A.ux, B.ux, t), uz: mix(A.uz, B.uz, t), L: mix(A.L, B.L, t), R: mix(A.R, B.R, t) }; };
  const P = (s, w) => { const q = rowAt(s), x = q.p[0] + q.ux * w, z = q.p[1] + q.uz * w; return [x, z, Y(x, z, q.p)]; };
  // ligne de rive du parcours, en pointillés devant l'ouverture (0,5 m peints, 0,5 m vides)
  if (!mt) { const e = rows[0], A = near(e.p[0] + e.ux * e.L, e.p[1] + e.uz * e.L), B = near(e.p[0] - e.ux * e.R, e.p[1] - e.uz * e.R), sg = Math.sign((e.p[0] - m.f.px) * Math.cos(S.route.head[m.f.i]) - (e.p[1] - m.f.pz) * Math.sin(S.route.head[m.f.i])) || 1;
    let a = A.i - m.i0 + A.t, b = B.i - m.i0 + B.t; if (a > b) [a, b] = [b, a]; const st = 0.5 / S.route.step;
    const pt = (u, d) => { const i = Math.min(m.way.length - 2, Math.max(0, Math.floor(u))), t = u - i, p = m.way[i], q = m.way[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = mix(p[0], q[0], t) + (q[1] - p[1]) / L * d * sg, z = mix(p[1], q[1], t) - (q[0] - p[0]) / L * d * sg; return [x, z, Y(x, z, e.p)]; };
    for (let u = Math.ceil((a + m.i0) / (2 * st)) * 2 * st - m.i0; u + st < b; u += 2 * st) quad(pt(u, H - 0.3), pt(u + st, H - 0.3), pt(u, H - 0.16), pt(u + st, H - 0.16)); }
  if (m.mute) return;
  const autre = (x, z) => m.by.some(o => toLine(o.axis, x, z).d < o.hw - 0.1 && o.near(x, z).d > o.H - 0.3);   // sur la chaussée d'une autre ouverture : pas de peinture
  // bande d'arrêt : moitié droite de la chaussée de celui qui arrive (toute la largeur sur une petite route)
  const two = l.w >= 4.8, ss = m.stop = (rows.find(q => q.ev >= 1.2) || rows[rows.length - 1]).s;
  const q = rowAt(ss), hi = (m.side > 0 ? q.L : q.R) - 0.3, lo = two ? 0.06 : -((m.side > 0 ? q.R : q.L) - 0.3);   // à droite de celui qui arrive
  const from = m.side > 0 ? lo : -hi, to = m.side > 0 ? hi : -lo, wide = m.ring ? 0.3 : 0.5;
  for (let w = from; w < to - 0.05;) { const n = Math.min(to, w + (m.ring ? 0.5 : 1)); quad(P(ss, w), P(ss, n), P(ss + wide, w), P(ss + wide, n)); w = n + (m.ring ? 0.5 : 0); }
  if (two) for (let s = ss; s < m.end - 0.1; s += 1) { const n = Math.min(m.end, s + 1); quad(P(s, -0.06), P(s, 0.06), P(n, -0.06), P(n, 0.06)); }
  // lignes de rive de la route voisine, raccordées à celles du parcours dans les angles
  if (big) for (const [k, sg] of [['L', 1], ['R', -1]]) for (let i = 1; i < rows.length; i++) { const A = rows[i - 1], B = rows[i]; if (A.ev < -0.01) continue; const o = (q, d) => { const w = (q[k] - d) * sg, x = q.p[0] + q.ux * w, z = q.p[1] + q.uz * w; return [x, z, Y(x, z, q.p)]; }, c = o(A, 0.24); if (autre(c[0], c[1])) continue; quad(o(A, 0.3), o(A, 0.18), o(B, 0.3), o(B, 0.18)); }
}

// ---------- panneaux ----------
let SIGN = null;
function signAssets() {
  if (SIGN) return SIGN;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  // zone grise (poteau, dos), octogone STOP, triangle AB2
  g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#c1121c'; g.fillRect(0, 0, 230, 256);
  const oct = (r) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; g.lineTo(115 + Math.cos(a) * r, 115 + Math.sin(a) * r); } g.closePath(); };
  g.fillStyle = '#fff'; oct(118); g.fill(); g.fillStyle = '#c1121c'; oct(110); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 82px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(115, 120); g.scale(0.84, 1.15); g.fillText('STOP', 0, 0); g.restore();
  const tri = (r, y) => { g.beginPath(); for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3; g.lineTo(370 + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
  g.fillStyle = '#c1121c'; g.fillRect(232, 0, 276, 220); g.fillStyle = '#fff'; tri(108, 140); g.fill();
  g.fillStyle = '#111'; g.fillRect(361, 90, 18, 94); g.beginPath(); g.moveTo(370, 62); g.lineTo(390, 98); g.lineTo(350, 98); g.fill(); g.fillRect(338, 134, 64, 10);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const G = [0.97, 0.03];
  const build = (shape, u) => {   // shape : contour du panneau (x, y), face vers +z ; u : (x, y) → texture
    const pos = [], uv = [], nor = [], idx = [], n = shape.length, cy = shape.reduce((s, p) => s + p[1], 0) / n;
    for (const [z, nz] of [[0.045, 1], [0.03, -1]]) { const b = pos.length / 3; pos.push(0, cy, z); uv.push(...(nz > 0 ? u(0, cy) : G)); nor.push(0, 0, nz); for (const [x, y] of shape) { pos.push(x, y, z); uv.push(...(nz > 0 ? u(x, y) : G)); nor.push(0, 0, nz); } for (let k = 0; k < n; k++) { const p = b + 1 + k, q = b + 1 + (k + 1) % n; nz > 0 ? idx.push(b, p, q) : idx.push(b, q, p); } }
    const top = Math.max(...shape.map(p => p[1])) - 0.08, b = pos.length / 3, K = 6;
    for (let k = 0; k <= K; k++) { const a = k / K * 2 * Math.PI, x = Math.cos(a), z = Math.sin(a); for (const y of [-0.6, top]) { pos.push(x * 0.03, y, z * 0.03); uv.push(...G); nor.push(x, 0, z); } if (k) { const p = b + (k - 1) * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setIndex(idx); return o;
  };
  const O = [], T = []; for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; O.push([Math.cos(a) * 0.43, 2.3 + Math.sin(a) * 0.43]); }
  for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * 2 * Math.PI / 3; T.push([Math.cos(a) * 0.56, 2.1 + Math.sin(a) * 0.56]); }
  const stop = build(O, (x, y) => [(115 + x / 0.43 * 118) / 512, 1 - (115 - (y - 2.3) / 0.43 * 118) / 256]);
  const prio = build(T, (x, y) => [(370 + x / 0.56 * 138) / 512, 1 - (140 - (y - 2.1) / 0.56 * 138) / 256]);
  return (SIGN = { stop, prio, mat: new THREE.MeshStandardMaterial({ map, roughness: 0.5 }) });
}

// emplacements des panneaux de tout le parcours (une fois, au chargement)
export function placeSigns(S) {
  const out = [], R = S.route; if (R.worn) return out;
  const libre = (x, z, d) => { const n = S.near(x, z); return (n.d === Infinity || n.d > S.half(n.i) + d) && S.clearance(x, z, n.d) > 0.35 && !dansMur(S.terrain, x, z); }, P = reserve(R, 'carrefours');
  let last = -1e9; const big = [];
  for (const m of S.mouths) {
    if (m.ring || m.mute) continue;
    const s0 = (m.rows.find(q => q.ev >= 1.2) || m.rows[0]).s;
    if (m.len > 20) for (const s of [s0 + 0.4, s0 + 2, s0 + 4, m.end]) {
      if (s > m.end) break;
      const q = m.rows.find(r => r.s >= s) || m.rows[m.rows.length - 1], w = (m.side > 0 ? q.L : q.R) + 0.75, x = q.p[0] + q.ux * w * m.side, z = q.p[1] + q.uz * w * m.side; if (!libre(x, z, 1)) continue;
      const a = m.at(s); out.push({ t: 'stop', m, x, z, a: Math.atan2(a.ax, a.az) }); break;   // face à celui qui arrive
    }
    if (m.l.w >= 5 && m.len > 40) big.push((m.f.i + m.f.t) * R.step);
  }
  big.sort((a, b) => a - b);
  for (const s of big) for (const d of [60, 45, 75]) {   // panneau AB2, pour le cycliste, avant les routes importantes
    const i = Math.round((s - d) / R.step); if (i < 4 || s - last < 300 || (R.br && R.br[i]) || (R.surf && R.surf[i])) continue;
    const h = R.head[i], o = S.half(i) + 1.5, x = R.x[i] - Math.cos(h) * o, z = R.z[i] + Math.sin(h) * o; if (!libre(x, z, 1)) continue;
    out.push({ t: 'prio', i, x, z, a: h + Math.PI }); last = s; break;
  }
  out.forEach(P.prend);
  return out;
}
export function drawSigns(S, x, z, group, y) {
  const m = new THREE.Matrix4(), A = signAssets();
  for (const t of ['stop', 'prio']) {
    const L = S.signs.filter(q => q.t === t && Math.hypot(q.x - x, q.z - z) < S.R); if (!L.length) continue;
    const im = new THREE.InstancedMesh(A[t], A.mat, L.length); im.userData.keep = true; im.castShadow = true; im.name = t;
    L.forEach((q, k) => { m.makeRotationY(q.a).setPosition(q.x, y(q.x, q.z) - 0.16, q.z); im.setMatrixAt(k, m); }); im.computeBoundingSphere(); group.add(im);
  }
}
