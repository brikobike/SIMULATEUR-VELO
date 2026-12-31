// Bâtiments réels (emprises et hauteurs BD TOPO / OSM) posés sur le relief. Refaits en 11.71 (retour de tous les testeurs :
// « les maisons ne sont pas en accord avec le lieu réel, les fenêtres sont dans le sol ou dans les angles, les toits ne
// débordent pas »). Tout vient de données déjà présentes dans les parcours convertis : rien à reconvertir.
//  - batistyle.js : murs, volets, toits selon la région réelle ; batitex.js : dessins et matériau unique ; batiroof.js : toits ;
//  - chaque mur a un nombre entier de travées (jamais de fenêtre coupée par un angle) et d'étages, comptés depuis le haut ;
//    une rangée de fenêtres n'est dessinée que si elle est entièrement hors de terre, mur par mur ;
//  - hauteur = hauteur IGN ; couleur du toit = photo aérienne du bâtiment quand elle est là.
import * as THREE from 'three';
import { dUnBloc } from './etale.js';
import { ROAD_HALF } from './road.js';
import { batiXZ, CABANE } from './batistyle.js';
import { LAY, SCALE, batiMaterial, O_SHOP, O_BALC, O_SIDE, O_ROOF, O_PFEN, O_REL } from './batitex.js';
import { facadeDe } from './facades.js';
import { tidy, offset, rects, convex, rectRoof, convexRoof, skirtRoof, polyArea } from './batiroof.js';

const OLD_BORD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldbord');   // essais : distance à la route d'avant
export function makeBuildingMaterial() { return batiMaterial(); }
function hashi(n) { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return (n ^ (n >>> 16)) >>> 0; }

// emplacements des repères (tours, phares) : le bâtiment générique y est remplacé par le repère
let MASK = [];
export function setBuildingMask(m) { MASK = m || []; }
// zones « techniques » (sommet du Ventoux : station météo, bâtiments de l'émetteur) : bâtiments bas en béton blanc,
// toit plat, petites fenêtres, au lieu des immeubles d'habitation génériques. [[x, z, rayon], …]
let PLAINZ = [];
export function setBuildingPlain(z) { PLAINZ = z || []; }

const HEX = new Map();
const rgb = (h) => { let c = HEX.get(h); if (!c) HEX.set(h, c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))); return c; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BAIE = 3.3, ETAGE = 2.9;

// tampons : 4 sommets par quadrilatère
class Buf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.d = []; this.t = []; this.v = []; this.x = []; this.k = 0; }
  poly(P, nr, uv, cell, I, D, T, V) {
    const k = this.k;
    P.forEach((p, j) => { this.p.push(p[0], p[1], p[2]); this.n.push(nr[0], nr[1], nr[2]); this.uv.push(uv[j][0], uv[j][1]); this.c.push(cell ? cell[j][0] : 0, cell ? cell[j][1] : 0); this.i.push(I[0], I[1], I[2], I[3]); this.d.push(D[0], D[1], D[2], D[3]); this.t.push(T[0], T[1], T[2]); this.v.push(V[0], V[1], V[2]); });
    for (let j = 1; j + 1 < P.length; j++) this.x.push(k, k + j + 1, k + j);
    this.k += P.length;
  }
}
const D0 = [-1, -1, 0, 0], NEUTRE = [235, 230, 220];
const norm = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], L = Math.hypot(...n) || 1; return [n[0] / L, n[1] / L, n[2] / L]; };

// un toit (batiroof.js) : pans, sous-face en bois ou enduite, rives épaisses
const EP = 0.17;
function emitRoof(B, R, y, lay, tint, trim, under, detail) {
  const s = SCALE[Object.keys(LAY)[lay]] || 2.2, I = [lay, 0, 0, O_ROOF];
  for (const f of R.faces) {
    if (f.length < 3) continue;
    const a = f[0], b = f[1], e = [b[0] - a[0], b[2] - a[2]], L = Math.hypot(e[0], e[1]) || 1, u = [e[0] / L, e[1] / L];
    const P = f.map(q => [q[0], q[1] + y, q[2]]), n = norm(P[0], P[1], P[2]); if (n[1] < 0) continue;
    const uv = f.map(q => { const x = q[0] - a[0], z = q[2] - a[2], al = x * u[0] + z * u[1], up = Math.hypot(Math.hypot(x - al * u[0], z - al * u[1]), q[1] - a[1]); return [al / s, up / s]; });
    B.poly(P, n, uv, null, I, D0, tint, NEUTRE);
    if (!detail) continue;
    const U = P.map(q => [q[0], q[1] - EP, q[2]]).reverse(); B.poly(U, [-n[0], -n[1], -n[2]], uv.slice().reverse(), null, [under, 0, 0, O_ROOF], D0, trim, trim);
  }
  if (detail) for (const [a, b] of R.bords) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, n = [(b[2] - a[2]) / L, 0, -(b[0] - a[0]) / L];
    B.poly([[a[0], a[1] + y - EP, a[2]], [b[0], b[1] + y - EP, b[2]], [b[0], b[1] + y, b[2]], [a[0], a[1] + y, a[2]]], n, [[0, 0], [L / 2, 0], [L / 2, 0.08], [0, 0.08]], null, [under, 0, 0, O_ROOF], D0, trim, trim);
  }
}
function emitBox(B, x, z, y0, y1, w, d, ux, uz, lay, tint) {
  const c = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + ux * a - uz * b, z + uz * a + ux * b]), s = SCALE[Object.keys(LAY)[lay]], I = [lay, 0, 0, O_ROOF];
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]); B.poly([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L], [[0, 0], [L / s, 0], [L / s, (y1 - y0) / s], [0, (y1 - y0) / s]], null, I, D0, tint, tint); }
  B.poly(c.map(q => [q[0], y1, q[1]]), [0, 1, 0], [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], null, I, D0, tint.map(v => v * 0.55), tint);
}
// couleur du toit vue du ciel : médiane de quelques points de la photo ; null si illisible (ombre, arbre, pas de photo)
function roofPhoto(photo, pts, cx, cz) {
  if (!photo) return null;
  const S = [];
  for (const [x, z] of pts) for (const k of [0.25, 0.55, 0.78]) { const c = photo(cx + (x - cx) * k, cz + (z - cz) * k); if (c && !(c[1] > c[0] + 4 && c[1] > c[2] + 6) && c[0] + c[1] + c[2] > 100) S.push(c); }
  if (S.length < 4) return null;
  const med = (i) => S.map(c => c[i]).sort((a, b) => a - b)[S.length >> 1];
  return [med(0), med(1), med(2)];
}
const y0toit = (y) => y - 0.6;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// gabarit d'un bâtiment : emprise, murs avec le sol à leur pied, hauteur, étages ; null si le bâtiment n'est pas dessiné.
// Sert aussi aux devantures des vrais commerces (rue.js), qui doivent tomber sur le même mur et au même étage.
export function gabarit(terrain, b) {
  let pts = b.pts.slice();
  if (pts.length < 3) return null;
  if (polyArea(pts) < 0) pts.reverse();        // même sens pour tous : murs tournés vers l'extérieur
  pts = tidy(pts);
  const area = polyArea(pts);
  if (pts.length < 3 || area < 6) return null;
  let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x; cz += z; } cx /= pts.length; cz /= pts.length;
  if (MASK.length && MASK.some(([x, z, r, a, L, W]) => { const u = cx - x, v = cz - z; return Math.hypot(u, v) < r || (L && Math.abs(u * Math.cos(a) + v * Math.sin(a)) < L * 0.45 && Math.abs(v * Math.cos(a) - u * Math.sin(a)) < W * 0.45); })) return null;
  // sol au pied de chaque mur (tous les 2,5 m, au ras du mur et 0,8 m devant)
  let ymin = Infinity, ymax = -Infinity, tooClose = false;
  const W = [];
  for (let i = 0; i < pts.length && !tooClose; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L;
    const m = Math.max(1, Math.round(L / 12)), k = Math.max(1, Math.ceil(L / m / 2.5));
    for (let j = 0; j < m; j++) {
      let hi = -Infinity, lo = Infinity, d = Infinity;
      for (let s = 0; s <= k; s++) { const t = (j + s / k) / m, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; const g = terrain.sample(x, z), g2 = terrain.sample(x + nx * 0.8, z + nz * 0.8); if (g.d < ROAD_HALF + 1.2 || (!OLD_BORD && g.d < ROAD_HALF + 2.4 && terrain.axisDist(x, z) < ROAD_HALF + 1.1)) tooClose = true; hi = Math.max(hi, g.h, g2.h); lo = Math.min(lo, g.h, g2.h); d = Math.min(d, g2.d); }
      ymin = Math.min(ymin, lo); ymax = Math.max(ymax, hi);
      W.push({ a: [p[0] + (q[0] - p[0]) * j / m, p[1] + (q[1] - p[1]) * j / m], b: [p[0] + (q[0] - p[0]) * (j + 1) / m, p[1] + (q[1] - p[1]) * (j + 1) / m], L: L / m, wall: i, hi, lo, d, nx, nz, seg: j });
    }
  }
  if (tooClose || ymin < 0.3) return null;

  const plain = PLAINZ.some(([x, z, r]) => Math.hypot(x - cx, z - cz) < r);
  let H = clamp(b.h || 6, 2.2, 60); if (plain) H = Math.min(H, 6.5);
  // Maroc : maison ancienne en terre ou récente en ciment ; hauteur presque jamais relevée (1 m dans les parcours convertis) : estimée
  const s0 = plain ? null : batiXZ(cx, cz, ymin), maroc = !!s0?.terre, rm = (k) => (hashi(hashi(b.id + 1) + k * 7919) % 1000) / 1000;
  const vieux = maroc && b.use !== 4 && b.use !== 3 && rm(21) < s0.terre[0] + (s0.terre[1] - s0.terre[0]) * clamp((ymin - 800) / 700, 0, 1);
  if (maroc && !(b.h > 1.01) && b.use !== 6) { const q = rm(22); H = area < 30 ? 2.8 : vieux ? (q < 0.72 || area < 45 ? 3.2 : 6) : area > 420 ? (q < 0.6 ? 3.4 : 6.2) : q < 0.38 ? 3.4 : q < 0.84 ? 6.3 : 9.2; }
  const steep = ymax - ymin, annexe = b.use === 6 || (area < 28 && H < 4), usine = b.use === 4 || (!maroc && H < 14 && area > 900 && b.use !== 3 && b.use !== 1), ferme = b.use === 2;
  // petite construction d'un seul niveau en montagne : cabane en pierre et lauzes, encastrée dans la pente (11.30/11.31, Ventoux km 16)
  const low = H < 4.6 && area < 220, hut = low && ymin > 1000 && b.use !== 1 && !maroc;
  const st = hut ? CABANE : s0 || batiXZ(cx, cz, ymin);
  // niveaux : nombre entier, comptés depuis le haut du terrain ; la hauteur IGN est respectée à moins d'un demi-étage près
  let top = plain ? Math.max(ymin + H, (ymin + ymax) / 2 + 3.5) : low ? Math.max(ymin + H, ymax + 0.9, (ymin + ymax) / 2 + 2.8) : Math.max(ymin + H, ymax + 2.6);
  const av = top - ymax; let nF = low || usine ? 1 : Math.max(1, Math.round(av / ETAGE)), eh = low ? Math.min(ETAGE, Math.max(2.5, H)) : usine ? Math.min(av, 4) : clamp(av / nF, 2.6, 3.3);
  const fac = !plain && !annexe && !usine ? facadeDe(b.pts) : null;   // relevé sur photo : vrai nombre de niveaux
  if (fac?.n && !low) { nF = fac.n; eh = clamp(av / nF, 2.6, 4.6); }
  if (!low && !usine) top = ymax + nF * eh;
  const base = top - nF * eh, floors = Math.round(H / ETAGE);
  return { pts, area, cx, cz, ymin, ymax, W, plain, H, steep, annexe, usine, ferme, low, hut, st, top, av, nF, eh, base, floors, maroc, vieux, fac };
}

// detail = false (tuiles lointaines) : sans sous-face ni épaisseur de toit, invisibles à cette distance
export function buildBuildings(...a) { return dUnBloc(buildBuildingsG(...a)); }
export function* buildBuildingsG(terrain, list, photo = null, detail = true) {
  const B = new Buf(), chem = [];   // chem : haut des cheminées, pour la fumée en hiver (fumee.js)
  for (const b of list) {
    yield;
    const gab = gabarit(terrain, b); if (!gab) continue;
    const { pts, area, cx, cz, ymin, ymax, W, plain, H, steep, annexe, usine, ferme, low, hut, st, top, av, nF, eh, base, floors, maroc, vieux, fac } = gab;
    const h0 = hashi(b.id + 1), rnd = (k) => (hashi(h0 + k * 7919) % 1000) / 1000, pick = (L, k) => L[Math.min(L.length - 1, rnd(k) * L.length | 0)];
    // genre de bâtiment
    const tour = fac?.n ? fac.n >= 7 : !plain && !usine && b.use !== 3 && (floors >= 7 || (floors >= 4 && area > 700)), ville = !tour && !plain && !usine && floors >= 3 && b.use !== 3;
    let mat, tint;
    if (plain) { mat = 'beton'; tint = '#eeece6'; }
    else if (usine) { mat = rnd(1) < 0.6 ? 'tole' : 'beton'; tint = pick(['#d8d9d6', '#c3c8ca', '#e6e3da', '#a9b2b6', '#cfc6b4'], 2); }
    else if (vieux) { mat = rnd(1) < 0.25 + 0.35 * clamp((ymin - 900) / 900, 0, 1) ? 'meuliere' : 'pise'; tint = pick(st.sol, 2); }
    else if (tour) { mat = rnd(1) < 0.75 ? 'enduit' : 'beton'; tint = pick(['#ece6da', '#e0d6c4', '#d9d6cf', '#e9dcc4', '#d3cabb'], 2); }
    else {
      const list = ville && st.bois ? st.walls.filter(w => w[0] !== 'chalet') : ferme && st.walls.some(w => w[0] === 'pierre') ? st.walls.filter(w => w[0] === 'pierre') : st.walls;
      const pw = (q) => (q[2] || 1) * (ville && q[0] === 'enduit' ? 4 : 1);   // en ville, surtout de l'enduit
      let t = 0; for (const w of list) t += pw(w); let x = rnd(1) * t, w = list[0]; for (const q of list) { x -= pw(q); if (x < 0) { w = q; break; } }
      mat = w[0]; tint = pick(w[1], 2);
      if (b.use === 3) { const p = st.walls.find(w => w[0] !== 'enduit' && w[0] !== 'chalet' && w[0] !== 'colombage'); if (p) { mat = p[0]; tint = pick(p[1], 2); } }
    }
    if (fac?.mur) { tint = fac.mur; mat = SCALE[fac.mat] ? fac.mat : 'enduit'; }
    const vol = rgb(fac?.vol || (tour ? '#8f969a' : pick(st.vol, 3))), soubois = st.bois && mat === 'chalet';
    const set = maroc && !usine ? (vieux ? 6 : 7) : plain ? 4 : usine || annexe ? 4 : ferme ? 5 : b.use === 3 ? 4 : tour ? 3 : st.ouv === 'volets' ? 1 : 2;
    const shop = fac ? fac.bas === 'boutique' : ((b.use === 5 && nF >= 2) || (ville && b.use !== 1 && rnd(4) < (maroc ? 0.2 : 0.45)));
    // porte : mur qui regarde la route, au plus près du sol
    let door = null, bs = -1e9;
    for (const w of W) { w.n = w.L < 2.1 ? 0 : Math.max(1, Math.round(w.L / BAIE)); w.g = Math.max(Math.ceil((w.hi - 0.35 - base) / eh), -6); w.gap = base + w.g * eh - w.lo; if (w.n && w.g < nF && w.gap < 0.75) { const s = Math.min(w.L, 9) * 0.5 - Math.min(w.d, 80) * 0.25 - w.gap * 3; if (s > bs) { bs = s; door = w; } } }
    const y0 = ymin - 0.8;
    const front = door ? door.wall : -1;
    // longue façade ancienne : plusieurs maisons mitoyennes de couleurs différentes
    const relv = fac ? O_REL | (fac.bas === 'pf' ? O_PFEN : 0) : 0;
    const mito = !fac?.mur && !maroc && ville && W.some(w => w.seg > 0) && rnd(6) < 0.7;
    W.forEach((w, wi) => {
      let m = mat, t = rgb(tint), v = vol;
      if (mito && w.seg > 0) { const k = st.walls[0]; m = k[0]; t = rgb(k[1][hashi(h0 + w.wall * 31 + w.seg) % k[1].length]); v = rgb(st.vol[hashi(h0 + w.seg * 7) % st.vol.length]); }
      const s = SCALE[m], L = w.L, opt = (shop && (w.wall === front || w.d < 25) ? O_SHOP : 0) | ((ville || tour) && rnd(7) < (tour ? 0.75 : 0.5) ? O_BALC : 0) | (w.wall !== front && !tour && !ville && L < 7.5 ? O_SIDE : 0) | (w.n ? clamp(Math.round((L / w.n / BAIE - 1) / 0.05), 0, 15) << 4 : 0);
      const isD = w === door, dc = isD && !(relv & O_PFEN) ? Math.floor(rnd(8) * w.n) : -1, gc = isD && !fac && w.n >= 3 && !ville && !tour && !ferme && set !== 4 && rnd(9) < 0.5 ? (dc === 0 ? w.n - 1 : 0) : (annexe && isD ? dc : -1);
      const D = [annexe ? -1 : dc, gc, w.g, nF], seed = hashi(h0 + w.wall * 131 + (tour ? 0 : w.seg)) % 97;
      const wall = (ya, yb, mt, tt, st2) => { if (yb - ya < 0.05) return; const sc = SCALE[mt]; B.poly([[w.a[0], ya, w.a[1]], [w.b[0], ya, w.b[1]], [w.b[0], yb, w.b[1]], [w.a[0], yb, w.a[1]]], [w.nx, 0, w.nz], [[0, (ya - base) / sc], [L / sc, (ya - base) / sc], [L / sc, (yb - base) / sc], [0, (yb - base) / sc]], [[0, (ya - base) / eh], [w.n || 1, (ya - base) / eh], [w.n || 1, (yb - base) / eh], [0, (yb - base) / eh]], [LAY[mt], w.n ? (st2 && st2 | relv) : vieux ? 8 : 0, seed, opt], D, tt, v); };
      const cut = base + (nF > 1 ? eh : 0.9);
      if (vieux && mat === 'pise' && cut < top) { wall(y0, base + 0.75, 'meuliere', t, 8); wall(base + 0.75, top, m, t, set); }   // terre sur un soubassement de pierre
      else if ((soubois || m === 'bardage' && st.nom === 'jura') && cut < top) { wall(y0, cut, soubois && rnd(5) < 0.5 ? 'pierre' : 'enduit', soubois ? rgb('#e9e4d8') : rgb('#e6dfd0'), nF > 1 ? set : 0); wall(cut, top, m, t, set); }   // chalet : soubassement maçonné
      else wall(y0, top, m, t, set);
    });

    // ---- toit ----
    const ph = roofPhoto(photo, pts, cx, cz);
    let kind = 'red', col;
    if (ph) {
      const l = (ph[0] + ph[1] + ph[2]) / 3, warm = (ph[0] - ph[2]) / l; kind = st.red === st.grey ? (warm > -0.02 ? 'red' : 'grey') : warm > 0.13 ? 'red' : 'grey';
      const ref = rgb(pick(kind === 'red' ? st.tuile : st.ard, 11)), k = clamp((ref[0] + ref[1] + ref[2]) / 3 / l, 0.6, 1.5);
      const sat = kind === 'red' ? 1.5 : 0.9, p2 = ph.map(v => clamp(l + (v - l) * sat, 0, 255) * (0.45 + 0.55 * k));   // photo voilée : on ravive un peu
      col = mix(ref, p2, kind === 'red' ? 0.4 : 0.55);
    } else { kind = rnd(10) < (st.grey === 'ardoise' ? 0.45 : 0.85) ? 'red' : 'grey'; if (st.nom === 'bretagne' || st.nom === 'irlande') kind = 'grey'; col = rgb(pick(kind === 'red' ? st.tuile : st.ard, 11)); }
    const flat = plain || (tour && !(kind === 'red' && floors < 9)) || (usine && rnd(12) < 0.4) || rnd(12) < (st.flat || 0) * (floors >= 2 ? 1 : 0.7);
    const lay = LAY[usine ? 'metal' : st[kind]]; if (usine) col = ph ? mix(ph, [190, 192, 190], 0.4) : [186, 188, 186];
    const trim = st.genoise && !tour ? mix(rgb(tint), [240, 230, 210], 0.4) : st.bois || st.over > 0.6 ? [112, 78, 50] : [226, 221, 210], under = st.genoise || usine ? LAY.enduit : LAY.planches;
    let R = null;
    if (!flat) {
      const deg = usine ? 9 : hut ? 24 : tour || (ville && st.pente > 35 && area > 350) ? Math.min(st.pente, 28) : st.pente, tan = Math.tan(deg * Math.PI / 180);
      const o = { tan, max: usine ? 3 : ville || tour ? 4.2 : 4.8, over: annexe ? Math.min(st.over, 0.3) : st.over, verge: st.verge, gable: annexe || ferme || usine || hut || rnd(13) < (ville ? st.gable * 0.6 : st.gable) };
      const rs = rects(pts);
      if (rs) {
        R = []; rs.forEach((q, i) => { const r = rectRoof(q, i && !o.gable ? o : { ...o, max: i && R[0] ? Math.min(o.max, R[0].rise) : o.max }); r.q = q; R.push(r); });
      } else { const r = convex(pts) ? convexRoof(pts, o) : skirtRoof(pts, o); if (r) R = [r]; }
    }
    if (R) {
      for (const r of R) {
        emitRoof(B, r, top, lay, col, trim, under, detail);
        for (const [a, c, s] of r.pignons) {   // triangle du pignon, même matière que le mur
          const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, sc = SCALE[mat], yb = (top - base) / sc;
          B.poly([[a[0], top, a[1]], [c[0], top, c[1]], [s[0], top + s[1], s[2]]], [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L], [[0, yb], [L / sc, yb], [L / 2 / sc, yb + s[1] / sc]], null, [LAY[mat], 0, 0, O_ROOF], D0, rgb(tint), vol);
        }
      }
      if (R[0].dessus || R.length > 1) emitLid(B, R[0].dessus || pts, top + (R[0].dessus ? R[0].rise : -0.05), col);
      // cheminées : près du faîtage, ou dans l'axe des pignons (Bretagne, îles Britanniques)
      const F = R[0].faite;
      if (F && !annexe && !usine && !ferme && !hut && b.use !== 3 && rnd(14) < st.chem) {
        const dx = F[1][0] - F[0][0], dz = F[1][2] - F[0][2], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, brick = /brique/.test(mat) || (st.pente > 38 && rnd(15) < 0.6);
        const at = st.chemPignon && R[0].pignons.length === 2 && L > 5 ? [0.45 / L, 1 - 0.45 / L] : ville ? [0.2, 0.7] : [0.2 + rnd(16) * 0.5];
        for (const f of at) { const off = st.chemPignon ? 0 : 0.5 + rnd(17) * 0.6; chem.push(F[0][0] + dx * f - uz * off, top + R[0].rise + 0.8, F[0][2] + dz * f + ux * off); emitBox(B, F[0][0] + dx * f - uz * off, F[0][2] + dz * f + ux * off, top + R[0].rise - 0.9, top + R[0].rise + 0.75, 0.42, 0.28, st.chemPignon ? -uz : ux, st.chemPignon ? ux : uz, brick ? LAY.brique : LAY.enduit, brick ? [168, 96, 76] : rgb(tint)); }
      }
    } else if (maroc) {   // toit plat du Maroc
      const T = rgb(tint), quad = (a, c, ya, yb, n, lay2, col2, s2) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; B.poly([[a[0], ya, a[1]], [c[0], ya, c[1]], [c[0], yb, c[1]], [a[0], yb, a[1]]], n, [[0, 0], [L / s2, 0], [L / s2, (yb - ya) / s2], [0, (yb - ya) / s2]], null, [lay2, 0, 0, O_ROOF], D0, col2, col2); };
      const N = (a, c) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L]; }, neg = (n) => [-n[0], 0, -n[2]];
      const plat = (P, Q, y) => { for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; B.poly([[P[i][0], y, P[i][1]], [P[j][0], y, P[j][1]], [Q[j][0], y, Q[j][1]], [Q[i][0], y, Q[i][1]]], [0, 1, 0], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], null, [LAY.enduit, 0, 0, O_ROOF], D0, dessus, dessus); } };
      let dessus = T;
      if (vieux) {   // branchages et terre battue, à peine en débord, de la couleur du sol
        const E = offset(pts, 0.2) || pts, y = top + 0.24, bord = T.map(v => v * 0.72);
        for (let i = 0; i < E.length; i++) { const a = E[i], c = E[(i + 1) % E.length]; quad(a, c, top - 0.02, y, N(a, c), LAY.pise, bord, 1.2); if (detail) { const p = pts[i], q = pts[(i + 1) % E.length]; B.poly([[p[0], top - 0.02, p[1]], [q[0], top - 0.02, q[1]], [c[0], top - 0.02, c[1]], [a[0], top - 0.02, a[1]]], [0, -1, 0], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], null, [LAY.planches, 0, 0, O_ROOF], D0, [92, 68, 50], bord); } }
        emitLid(B, E, y, mix(T, [214, 178, 150], 0.35));
      } else {   // terrasse bordée d'un muret, liseré blanc une fois sur deux, cage d'escalier
        const h = usine ? 0.3 : 0.75, y = top + h, E = offset(pts, 0.07) || pts, I = offset(pts, -0.16), blanc = rnd(23) < 0.55; dessus = blanc ? [238, 232, 222] : T.map(v => v * 0.92);
        for (let i = 0; i < pts.length; i++) {
          const j = (i + 1) % pts.length, n = N(pts[i], pts[j]); quad(pts[i], pts[j], top, y - 0.14, n, LAY[mat], T, SCALE[mat]); quad(E[i], E[j], y - 0.14, y, n, LAY.enduit, dessus, 5);
          if (I) quad(I[j], I[i], top, y, neg(n), LAY.enduit, T, 5);
          if (detail && blanc && nF > 1 && rnd(24) < 0.6) {   // arêtes blanches
            const L = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]), u = [(pts[j][0] - pts[i][0]) / L, (pts[j][1] - pts[i][1]) / L], o = (d) => [pts[i][0] + u[0] * d + n[0] * 0.03, pts[i][1] + u[1] * d + n[2] * 0.03];
            if (L > 2.5) { quad(o(-0.03), o(0.17), y0toit(ymin), y - 0.14, n, LAY.enduit, dessus, 5); quad(o(L - 0.17), o(L + 0.03), y0toit(ymin), y - 0.14, n, LAY.enduit, dessus, 5); }
          }
        }
        if (I) plat(E, I, y);
        emitLid(B, I || pts, top + 0.04, [178, 168, 154]);
        const R0 = nF > 1 && area > 55 && rects(pts), r0 = R0 && R0[0];
        if (r0 && r0.w > 5 && r0.l > 6 && rnd(25) < 0.6) { const p = r0.p, L = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), u = [(p[1][0] - p[0][0]) / L, (p[1][1] - p[0][1]) / L], q = [p[3][0] - p[0][0], p[3][1] - p[0][1]], W = Math.hypot(...q), v = [q[0] / W, q[1] / W]; emitBox(B, p[0][0] + u[0] * 2 + v[0] * 1.6, p[0][1] + u[1] * 2 + v[1] * 1.6, top, top + 2.3, 1.6, 1.25, u[0], u[1], LAY.enduit, T); }
      }
    } else {   // toit-terrasse : corniche en débord et étanchéité
      const E = offset(pts, 0.22) || pts, y = top + 0.28, cor = mix(rgb(tint), [245, 243, 238], 0.45), I = [LAY.beton, 0, 0, O_ROOF];
      for (let i = 0; i < E.length; i++) {
        const a = E[i], c = E[(i + 1) % E.length], p = pts[i], q = pts[(i + 1) % E.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, uv = [[0, 0], [L / 6, 0], [L / 6, 0.06], [0, 0.06]];
        B.poly([[a[0], top - 0.05, a[1]], [c[0], top - 0.05, c[1]], [c[0], y, c[1]], [a[0], y, a[1]]], [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L], uv, null, I, D0, cor, cor);
        if (detail) B.poly([[p[0], top - 0.05, p[1]], [q[0], top - 0.05, q[1]], [c[0], top - 0.05, c[1]], [a[0], top - 0.05, a[1]]], [0, -1, 0], uv, null, I, D0, cor, cor);
      }
      emitLid(B, E, y, ph && kind === 'grey' ? mix(ph, [170, 168, 162], 0.4) : [176, 172, 164]);
    }
  }
  if (!B.k) return null;
  yield;
  const g = new THREE.BufferGeometry(), u8 = (a) => Uint8Array.from(a, v => clamp(Math.round(v), 0, 255));
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(B.n, v => Math.round(v * 127)), 3, true));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
  g.setAttribute('aCell', new THREE.Float32BufferAttribute(B.c, 2));
  g.setAttribute('aI', new THREE.BufferAttribute(Uint8Array.from(B.i), 4));
  g.setAttribute('aD', new THREE.BufferAttribute(Int8Array.from(B.d), 4));
  g.setAttribute('aT', new THREE.BufferAttribute(u8(B.t), 3, true));
  g.setAttribute('aV', new THREE.BufferAttribute(u8(B.v), 3, true));
  g.setIndex(B.k > 65535 ? new THREE.Uint32BufferAttribute(B.x, 1) : new THREE.Uint16BufferAttribute(B.x, 1));
  g.computeBoundingSphere(); if (chem.length) g.userData.chem = Float32Array.from(chem);
  return g;
}
function emitLid(B, P, y, col) {
  const tri = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const t of tri) { let q = t.map(k => P[k]); if (polyArea(q) < 0) q = q.reverse(); B.poly(q.map(p => [p[0], y, p[1]]), [0, 1, 0], q.map(p => [p[0] / 5, p[1] / 5]), null, [LAY.gravier, 0, 0, O_ROOF], D0, col, col); }
}
