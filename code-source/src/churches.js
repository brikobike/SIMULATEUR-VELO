// Églises et chapelles à leur vraie place (11.68, Patrick : « important également Corse, les églises »).
// Emprise, direction et hauteur : BD TOPO. Le reste suit les églises du Cap Corse : façade baroque enduite à fronton,
// toit de tuiles, chevet arrondi, clocher carré à étages avec cloches ; petites chapelles à clocher-mur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './road.js';
import { rng } from './textures.js';
import { churchMaterial, toCell, BLANK } from './churchart.js';

const COLORS = { ochre: 0xe2bd7e, cream: 0xeee2c6, rose: 0xdfae93, stone: 0xb3a68f, trim: 0xf3eee1, tile: 0xc08262, slate: 0x565c66, wood: 0x5a3a24, bell: 0x9a7a35, iron: 0x24221f, terre: 0xb98672, creme: 0xe6d5bb, vert: 0x3f7a5c, art: 0xffffff };
const MAT = { slate: 'tile', ochre: 'plaster', cream: 'plaster', rose: 'plaster', terre: 'plaster', creme: 'plaster', stone: 'stone', tile: 'tile' };
const WALLS = ['ochre', 'cream', 'rose', 'stone', 'cream', 'ochre'];
function plaster(kind) {   // enduit patiné, ou moellons
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), r = rng(kind === 'stone' ? 91 : 23);
  g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, S, S);
  if (kind === 'stone') for (let y = 0; y < S; y += 16) for (let x = -(r() * 20); x < S;) { const w = 14 + r() * 26, l = 175 + r() * 75 | 0; g.fillStyle = `rgb(${l},${l},${l})`; g.fillRect(x + 1, y + 1, w - 2, 14); x += w; }
  else if (kind === 'tile') for (let x = 0; x < S; x += 16) { const G = g.createLinearGradient(x, 0, x + 16, 0); G.addColorStop(0, '#8d8d8d'); G.addColorStop(0.5, '#fff'); G.addColorStop(1, '#8d8d8d'); g.fillStyle = G; g.fillRect(x, 0, 16, S); g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = r() * 24; y < S; y += 24) g.fillRect(x, y, 16, 2); }
  else for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '120,105,85' : '255,255,255'},${0.02 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * S, r() * S, 4 + r() * 22, 8 + r() * 46, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Construction dans un repère simple : façade vers +z, nef vers -z, x en travers, y = hauteur au-dessus du sol
class Kit {
  constructor(roof) { this.g = {}; this.roof = roof; }
  add(k, g) { if (k === 'tile' && this.roof) k = this.roof; (this.g[k] ||= []).push(g.index ? g.toNonIndexed() : g); }
  box(k, x, y, z, w, h, d) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); this.add(k, g); }
  extr(k, pts, depth, z, x = 0, y = 0, turn = 0) { const g = new THREE.ExtrudeGeometry(pts, { depth, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, z); if (turn) g.rotateY(turn); g.translate(x, y, 0); this.add(k, g); }
  // croix de fer forgé sur son dé de pierre (12.68, Patrick : « et une croix sur le toit » : l'ancienne, trop fine, ne se voyait pas)
  cross(x, y, z, s = 1) {
    const t = 0.15 * s; this.box('trim', x, y - 0.12, z, 0.5 * s, 0.34, 0.5 * s); this.box('iron', x, y + 0.2, z, t, 1.75 * s, t); this.box('iron', x, y + 0.2 + 1.08 * s, z, 1.05 * s, t, t * 0.98);
    for (const [a, b] of [[-0.52, 1.155], [0.52, 1.155], [0, 1.75]]) this.box('iron', x + a * s, y + 0.2 + b * s - t * 0.75, z, t * 1.5, t * 1.5, t * 1.5);
  }
  art(cell, g, crop) { g = toCell(g, cell, crop).toNonIndexed(); this.add('art', g); return g; }
  // fenêtre : encadrement en relief, vitrail (ou abat-son) en retrait ; posée sur un mur tourné de turn, à la distance d de l'axe (x, z)
  window(cell, w, h, y, d, turn, x = 0, z = 0) {
    const e = Math.min(0.16, w * 0.2), s = arch(w + 2 * e, h + 2 * e), hole = arch(w, h); s.holes.push(new THREE.Path(hole.getPoints(6).map(p => p.setY(p.y + e))));
    const f = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 6 }); f.translate(0, y - e, d - 0.04);
    const v = new THREE.ShapeGeometry(hole, 6); v.translate(0, y, d + 0.05);
    const put = q => { q.rotateY(turn); q.translate(x, 0, z); };
    put(f); this.add('trim', f); put(this.art(cell, v, true));
  }
  bell(x, y, z, s) { const g = new THREE.CylinderGeometry(0.16 * s, 0.42 * s, 0.7 * s, 10); g.translate(x, y, z); this.add('bell', g); }
}
const arch = (w, h) => { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return s; };
const poly = (...p) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));

function nave(K, wall, W, L, H, rise, base) {
  K.extr(wall, poly([-W / 2, -base], [W / 2, -base], [W / 2, H], [0, H + rise], [-W / 2, H]), L, -L);
  for (const s of [-1, 1]) {   // deux pans de tuiles avec débord
    const l = Math.hypot(W / 2 + 0.45, rise * (W / 2 + 0.45) / (W / 2)), g = new THREE.BoxGeometry(l, 0.18, L + 0.3); g.rotateZ(-s * Math.atan2(rise, W / 2));
    g.translate(s * (W / 4 + 0.22), H + rise / 2 - 0.45 * rise / W + 0.1, -L / 2 - 0.25); K.add('tile', g);
    K.box('trim', s * (W / 2 + 0.08), H - 0.4, -L / 2, 0.22, 0.3, L);   // corniche
  }
}
function door(K, w, h, z) { K.extr('trim', arch(w + 0.6, h + 0.35), 0.14, z); { const g = new THREE.ShapeGeometry(arch(w, h), 10); g.translate(0, 0, z + 0.19); K.art('door', g); K.extr('wood', arch(w, h), 0.18, z); } K.box('stone', 0, -2.6, z + 0.35, w + 1, 2.72, 1.1); }
function oculus(K, r, y, z) {   // rosace
  const o = new THREE.Shape(), h = new THREE.Path(); o.absarc(0, 0, r + 0.2, 0, Math.PI * 2, false); h.absarc(0, 0, r, 0, Math.PI * 2, true); o.holes.push(h);
  K.extr('trim', o, 0.18, z, 0, y); const g = new THREE.CircleGeometry(r, 20); g.translate(0, y, z + 0.06); K.art('rose', g);
}
function apseWindows(K, r, y, h, L, seg) {   // trois vitraux autour du chevet, un seul s'il est étroit
  const w = Math.min(0.9, r * 0.36), a = seg === 10 ? Math.PI / 4 : Math.PI * 9 / 32;
  (r < 2 ? [0] : [-a, 0, a]).forEach((q, k) => K.window('glass' + (k + 1) % 3, w, h, y, r * (q ? Math.cos(Math.PI / seg / 2) : 1), Math.PI + q, 0, -L + 0.05));
}

// clocher carré : étages séparés par des corniches, chambre des cloches ouverte, coiffe en dôme ou en pyramide
function belfry(K, wall, x, z, w, H, base, dome) {
  const n = Math.max(3, Math.round(H / 6)), step = H / n;
  K.box(wall, x, -base, z, w, H + base - step, w);
  for (let i = 1; i <= n; i++) K.box('trim', x, i * step - 0.18, z, w + 0.5, 0.34, w + 0.5);
  const y = H - step, p = w * 0.24;                                   // chambre des cloches : quatre piliers
  for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(wall, x + a * (w - p) / 2, y, z + b * (w - p) / 2, p, step, p);
  K.box(wall, x, H - step * 0.2, z, w, step * 0.2, w);
  K.bell(x, y + step * 0.55, z, w / 3.2); K.box('wood', x, y + step * 0.7, z, w * 0.8, 0.16, 0.16);
  for (let i = 1; i < n - 1; i++) for (let f = 0; f < 4; f++) {       // fenêtres en plein cintre des étages
    K.window('glass' + (i + f) % 3, w * 0.2, step * 0.42, i * step + step * 0.3, w / 2, f * Math.PI / 2, x, z);
  }
  if (dome) { const g = new THREE.SphereGeometry(w * 0.46, 14, 7, 0, 7, 0, Math.PI / 2); g.scale(1, 1.15, 1); g.translate(x, H + 0.1, z); K.add('tile', g); K.cross(x, H + w * 0.5, z); }
  else { const g = new THREE.ConeGeometry(w * 0.72, w * 0.6, 4); g.rotateY(Math.PI / 4); g.translate(x, H + w * 0.3 + 0.1, z); K.add('tile', g); K.cross(x, H + w * 0.55, z); }
}
function church(K, o) {
  const { W, L, H, wall, base } = o, rise = W * 0.24, F = H + rise + 0.9;
  nave(K, wall, W, L, H, rise, base);
  if (!o.plat) { const r = W * 0.34, g = new THREE.CylinderGeometry(r, r, H * 0.8 + base, 16, 1, false, Math.PI / 2, Math.PI); g.translate(0, (H * 0.8 - base) / 2, -L + 0.05); K.add(wall, g);   // chevet
    const c = new THREE.ConeGeometry(r + 0.3, r * 0.5, 16, 1, false, Math.PI / 2, Math.PI); c.translate(0, H * 0.8 + r * 0.25, -L + 0.05); K.add('tile', c); }
  // façade : mur-écran un peu plus haut que la nef, épaules adoucies, fronton, pilastres, corniches
  const f = W / 2 + 0.25, s = new THREE.Shape(); s.moveTo(-f, -base); s.lineTo(f, -base); s.lineTo(f, H * 0.72); s.quadraticCurveTo(f * 0.62, H * 0.76, f * 0.6, H); s.lineTo(f * 0.6, F - W * 0.1); s.lineTo(0, F + W * 0.08); s.lineTo(-f * 0.6, F - W * 0.1); s.lineTo(-f * 0.6, H); s.quadraticCurveTo(-f * 0.62, H * 0.76, -f, H * 0.72);
  K.extr(wall, s, 0.7, 0);
  for (const x of [-f + 0.35, -f * 0.55, f * 0.55, f - 0.35]) K.box('trim', x, 0, 0.72, 0.55, H * 0.62, 0.26);
  K.box('trim', 0, H * 0.62, 0.72, f * 2 + 0.3, 0.42, 0.5); K.box('trim', 0, F - W * 0.1 - 0.3, 0.72, f * 1.2 + 0.3, 0.3, 0.4);
  door(K, Math.min(2.4, W * 0.22), Math.min(4, H * 0.42), 0.7); oculus(K, Math.min(1, W * 0.08), H * 0.84, 0.7); K.cross(0, F + W * 0.08, 0.35);
  for (const q of [-1, 1]) for (let k = 1; k <= Math.max(2, Math.round(L / 7)); k++) K.window('glass' + k % 3, 0.9, 1.9, H * 0.58, W / 2, q * Math.PI / 2, 0, -L * k / (Math.max(2, Math.round(L / 7)) + 1));   // fenêtres hautes de la nef
  if (!o.plat) apseWindows(K, W * 0.34, H * 0.42, Math.min(1.9, H * 0.3), L, 16); K.cross(0, H + rise + 0.2, -L + 0.4, 0.85);
  if (o.tower) belfry(K, wall, o.tower * (W / 2 + o.tw / 2 - 0.2), -L * 0.72, o.tw, o.th, base, o.dome);
}
// hors de Corse (11.72) : église de pierre à pignon, contreforts, porche en arc, rosace, clocher-porche à flèche ; deux tours pour les plus grandes
function stoneChurch(K, o) {
  const { W, L, H, wall, base } = o, rise = W * 0.42, two = L > 55 && W > 16;
  nave(K, wall, W, L, H, rise, base);
  if (!o.plat) { const r = W * 0.36, g = new THREE.CylinderGeometry(r, r, H * 0.85 + base, 10, 1, false, Math.PI / 2, Math.PI); g.translate(0, (H * 0.85 - base) / 2, -L + 0.05); K.add(wall, g);
    const c = new THREE.ConeGeometry(r + 0.3, r * 0.9, 10, 1, false, Math.PI / 2, Math.PI); c.translate(0, H * 0.85 + r * 0.45, -L + 0.05); K.add('tile', c); }
  K.extr(wall, poly([-W / 2 - 0.2, -base], [W / 2 + 0.2, -base], [W / 2 + 0.2, H + 0.3], [0, H + rise + 0.6], [-W / 2 - 0.2, H + 0.3]), 0.6, 0);
  const n = Math.max(2, Math.round(L / 6));
  for (const q of [-1, 1]) for (let k = 0; k <= n; k++) {   // contreforts et fenêtres entre eux
    const z = -L * k / n; K.box(wall, q * (W / 2 + 0.45), -base, z, 1, H * 0.78 + base, 0.8); if (k === n) continue;
    K.window('glass' + k % 3, 1, H * 0.42, H * 0.34, W / 2, q * Math.PI / 2, 0, z - L / n / 2); }
  if (!o.plat) apseWindows(K, W * 0.36, H * 0.34, H * 0.34, L, 10); K.cross(0, H + rise + 0.2, -L + 0.4, 0.85); K.cross(0, H + rise + 0.6, 0.3);
  door(K, Math.min(2.6, W * 0.24), Math.min(4.4, H * 0.45), 0.6);
  const spire = (x, z, w, h) => { K.box(wall, x, -base, z, w, h + base, w); K.box(wall, x, h - 0.35, z, w + 0.5, 0.35, w + 0.5);
    for (let f = 0; f < 4; f++) for (const u of [-0.2, 0.2]) K.window('louvre', w * 0.2, w * 0.55, h - w * 0.95, w / 2, f * Math.PI / 2, x + Math.cos(f * Math.PI / 2) * u * w, z - Math.sin(f * Math.PI / 2) * u * w);
    const t = o.pointed ? w * 1.9 : w * 0.55, c = new THREE.ConeGeometry(w * 0.76, t, 4); c.rotateY(Math.PI / 4); c.translate(x, h + t / 2, z); K.add('tile', c); K.cross(x, h + t - 0.1, z); };
  if (two) for (const q of [-1, 1]) spire(q * W * 0.36, -W * 0.13, W * 0.26, Math.max(H * 1.7, o.th * 1.2));
  else { oculus(K, Math.min(1.5, W * 0.1), H * 0.85, 0.6); if (o.tower) spire(o.tower * (W / 2 + o.tw / 2 - 0.2), -L * 0.3, o.tw, o.th); else spire(0, -o.tw / 2, o.tw, Math.max(o.th, H + rise + 4)); }
}
// style d'après l'endroit : baroque enduit en Corse, Italie et Ligurie ; pierre et tuiles au sud ; pierre et ardoise au nord
export function churchStyle(la, lo) {
  if ((la < 43.1 && la > 41.2 && lo > 8.4 && lo < 9.7) || (la > 36 && la < 46.6 && lo > 7.55 && lo < 18.6)) return null;
  return la > 45.6 ? { roof: 'slate', pointed: true } : { roof: 'tile', pointed: false };
}
function chapel(K, o) {
  const { W, L, H, wall, base } = o, rise = W * 0.26, T = H + rise;
  nave(K, wall, W, L, H, rise, base);
  K.extr(wall, poly([-W / 2 - 0.12, -base], [W / 2 + 0.12, -base], [W / 2 + 0.12, H + 0.15], [0, T + 0.4], [-W / 2 - 0.12, H + 0.15]), 0.45, 0);
  door(K, Math.min(1.4, W * 0.3), Math.min(2.5, H * 0.62), 0.45); if (H > 3.4) oculus(K, 0.3, H * 0.86, 0.45);
  const b = Math.min(1.7, W * 0.32), s = arch(b, 2.1), hole = new THREE.Path(); { const r = b * 0.27; hole.moveTo(-r, 0.45); hole.lineTo(r, 0.45); hole.lineTo(r, 1.2); hole.absarc(0, 1.2, r, 0, Math.PI, false); hole.lineTo(-r, 0.45); } s.holes.push(hole);
  K.extr(wall, s, 0.45, 0, 0, T); K.bell(0, T + 1.05, 0.22, b * 0.42); K.cross(0, T + 2.05, 0.22, 0.75);   // clocher-mur
  if (L > 7 && H > 3.2) for (const q of [-1, 1]) K.window('glass' + (q + 1) / 2, 0.55, 1.2, H * 0.48, W / 2, q * Math.PI / 2, 0, -L * 0.55);
}

// mosquée marocaine : salle basse à toit plat et muret crénelé, minaret carré à lanternon, arcs, tuiles vertes, trois boules
// dorées au sommet. Porte à l'ouest : la prière se fait vers l'est, comme au Maroc.
function mosque(K, o) {
  const { W, L, H, wall, base } = o, w = o.tw, x = o.tower * (W / 2 - w / 2 + 0.05), z = -w / 2 + 0.05, T = o.th;
  K.box(wall, 0, -base, -L / 2, W, H + base, L); K.box('trim', 0, H - 0.1, -L / 2, W + 0.16, 0.2, L + 0.16);
  for (const [a, n, turn] of [[W, 0, 0], [W, 0, 2], [L, 1, 1], [L, 1, 3]]) {   // muret et merlons
    const s = turn > 1 ? -1 : 1, k = Math.max(2, Math.round(a / 1.3)); if (n) K.box(wall, s * (W / 2 - 0.12), H, -L / 2, 0.24, 0.5, L); else K.box(wall, 0, H, turn ? -L + 0.12 : -0.12, W, 0.5, 0.24);
    for (let i = 0; i < k; i++) { const u = (i + 0.5) / k * a; if (n) K.box('trim', s * (W / 2 - 0.12), H + 0.5, -u, 0.24, 0.35, 0.55); else K.box('trim', u - W / 2, H + 0.5, turn ? -L + 0.12 : -0.12, 0.55, 0.35, 0.24); }
  }
  const dx = -o.tower * w * 0.5, dh = Math.min(3, H * 0.66), dw = Math.min(1.9, W * 0.22), add = (g) => { g.translate(dx, 0, 0); return g; };
  K.add('trim', add(new THREE.ExtrudeGeometry(arch(dw + 0.9, dh + 0.55), { depth: 0.14, bevelEnabled: false, curveSegments: 8 }))); K.add('wood', add(new THREE.ExtrudeGeometry(arch(dw, dh), { depth: 0.2, bevelEnabled: false, curveSegments: 8 })));
  K.box('vert', dx, dh + 0.75, 0.3, dw + 1.7, 0.16, 0.8); K.box('stone', dx, -2.6, 0.4, dw + 0.8, 2.68, 1);
  const n = Math.max(1, Math.round(L / 4.5)), baie = (cw, ch, y, d, turn, X = 0, Z = 0) => { for (const [k, a, b, t] of [['trim', cw + 0.3, ch + 0.3, 0.05], ['iron', cw, ch, 0.09]]) { const g = new THREE.ShapeGeometry(arch(a, b), 6); g.translate(0, y - (a - cw) / 2, d + t); g.rotateY(turn); g.translate(X, 0, Z); K.add(k, g); } };
  for (const q of [-1, 1]) for (let k = 1; k <= n; k++) { const zz = -L * k / (n + 1); if (q === o.tower && -zz < w + 1) continue; baie(0.75, Math.min(1.5, H * 0.36), H * 0.42, W / 2, q * Math.PI / 2, 0, zz); }
  K.box(wall, x, -base, z, w, T + base, w);   // minaret
  for (const y of [T * 0.62, T - 0.9]) K.box('trim', x, y, z, w + 0.12, 0.16, w + 0.12);
  for (let f = 0; f < 4; f++) { baie(w * 0.2, w * 0.5, T * 0.4, w / 2, f * Math.PI / 2, x, z); for (const u of [-0.23, 0.23]) baie(w * 0.26, T * 0.2, T * 0.66, w / 2, f * Math.PI / 2, x + Math.cos(f * Math.PI / 2) * u * w, z - Math.sin(f * Math.PI / 2) * u * w); }
  K.box('vert', x, T - 0.62, z, w + 0.14, 0.42, w + 0.14); K.box('trim', x, T, z, w + 0.2, 0.18, w + 0.2);
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) K.box('trim', x + a * (w / 2 - 0.16), T + 0.18, z + b * (w / 2 - 0.16), 0.36, 0.5, 0.36);
  const l = w * 0.48, h = w * 0.85; K.box(wall, x, T, z, l, h, l); K.box('trim', x, T + h, z, l + 0.2, 0.16, l + 0.2); for (let f = 0; f < 4; f++) baie(l * 0.4, h * 0.55, T + h * 0.3, l / 2, f * Math.PI / 2, x, z);
  { const g = new THREE.SphereGeometry(l * 0.44, 10, 6, 0, 7, 0, Math.PI / 2); g.translate(x, T + h + 0.16, z); K.add('vert', g); }
  const y = T + h + l * 0.44; K.box('bell', x, y, z, 0.07, 1.5, 0.07); [0.2, 0.15, 0.1].forEach((r, i) => { const g = new THREE.SphereGeometry(r, 8, 6); g.translate(x, y + 0.42 + i * 0.4, z); K.add('bell', g); });
}

let CLEAR = new Map();
export function inChurch(x, z) {
  const c = CLEAR.size && CLEAR.get(Math.floor(x / 64) + ',' + Math.floor(z / 64)); if (!c) return false;
  return c.some(([cx, cz, a, l, w]) => { const u = x - cx, v = z - cz; return Math.abs(u * Math.cos(a) + v * Math.sin(a)) < l && Math.abs(v * Math.cos(a) - u * Math.sin(a)) < w; });
}

// tour de l'église telle qu'elle est dessinée (nef, contreforts, marches, chevet arrondi) : c'est lui, et pas la seule emprise de la
// carte, qui ne doit pas toucher la route
const OLD_BORD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldbord');   // essais : églises d'avant
export function contour(o, pierre) {
  let dx = Math.cos(o.a), dz = Math.sin(o.a); if (dx > 0) { dx = -dx; dz = -dz; }   // vers la façade (ouest), comme build
  const grande = o.k === 1 && o.L * o.W > 60, out = [], h = o.W / 2 + (grande && pierre ? 1 : 0.5), a = o.L / 2 + (o.k === 3 || o.k === 4 ? 0.5 : 1.6), b = o.L / 2 + (grande && pierre ? 0.5 : 0.4);
  const P = (u, v) => out.push([o.x + dx * u - dz * v, o.z + dz * u + dx * v]), nu = Math.ceil((a + b) / 1.5), nv = Math.ceil(2 * h / 1.5);
  for (let i = 0; i <= nu; i++) for (const q of [-1, 1]) { const u = -b + (a + b) * i / nu; P(u, q * (u > o.L / 2 + 1.1 ? o.W / 4 : h)); }
  for (let i = 0; i <= nv; i++) P(-b, -h + 2 * h * i / nv);
  P(a, 0); P(o.L / 2 + 1, h); P(o.L / 2 + 1, -h);
  if (grande && !o.plat) { const r = o.W * 0.36 + 0.3; for (let i = 0; i <= 8; i++) { const t = (i / 8 - 0.5) * Math.PI; P(-o.L / 2 - r * Math.cos(t), r * Math.sin(t)); } }
  return out;
}
export class Churches {
  constructor(scene) { this.scene = scene; this.group = null; this.mats = null; this.list = []; }
  local(list, route) {
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, out = [];
    for (const [la, lo, k, a, L, W, h] of list || []) {
      const x = (lo - route.lon0) * kx, z = -(la - route.lat0) * 110540; let near = false;
      for (let i = 0; i < route.n && !near; i += 20) near = Math.hypot(route.x[i] - x, route.z[i] - z) < 1700;
      if (near) out.push({ x, z, k, a, L, W, h });
    }
    return out;
  }
  // points [x, z, rayon] où le bâtiment ordinaire n'est pas dessiné ; terrain : pour écarter celles qui touchent la route
  maskFor(list, route, terrain) {
    const free = OLD_BORD ? o => [-1, 1].every(i => [-1, 0, 1].every(j => terrain.sample(o.x + Math.cos(o.a) * j * o.L / 2 - Math.sin(o.a) * i * o.W / 2, o.z + Math.sin(o.a) * j * o.L / 2 + Math.cos(o.a) * i * o.W / 2).d > ROAD_HALF + 0.9))
      : o => contour(o, !!this.style).every(([x, z]) => terrain.axisDist(x, z) > ROAD_HALF + 0.9);
    this.style = churchStyle(route.lat0, route.lon0); this.rouge = route.lat0 < 32.2 && route.lat0 > 30.4 && route.lon0 < -6.9;
    this.list = this.local(list, route).filter(o => {
      if (terrain.sample(o.x, o.z).h <= 0.3) return false;
      if (free(o)) return true;
      // un angle touche la route (dessinée plus large que la vraie rue) : un peu plus loin, puis un peu plus petite
      const d = (x, z) => OLD_BORD ? terrain.sample(x, z).d : terrain.axisDist(x, z), gx = d(o.x + 2, o.z) - d(o.x - 2, o.z), gz = d(o.x, o.z + 2) - d(o.x, o.z - 2), g = Math.hypot(gx, gz) || 1;
      const essai = (k, m, plat) => { const q = { ...o, x: o.x + gx / g * m, z: o.z + gz / g * m, L: o.L * k, W: o.W * k, plat }; if (!free(q)) return false; Object.assign(o, q); return true; };
      // le chevet arrondi, ajouté au bout de la nef, est la première chose qu'on enlève (Patrick, Lombarde : il était posé sur la route)
      for (const k of [1, 0.85, 0.7]) for (const plat of OLD_BORD ? [false] : [false, true]) for (let m = 0; m <= (OLD_BORD ? 6 : 10.5); m += 1.5) if (essai(k, m, plat)) return true;
      return false;
    });
    CLEAR = new Map();   // pas d'arbre dans l'église ni devant sa porte
    for (const o of this.list) { const R = o.L / 2 + 8, e = [o.x, o.z, o.a, o.L / 2 + 6, o.W / 2 + 4]; for (let i = Math.floor((o.x - R) / 64); i <= Math.floor((o.x + R) / 64); i++) for (let j = Math.floor((o.z - R) / 64); j <= Math.floor((o.z + R) / 64); j++) { const k = i + ',' + j; (CLEAR.get(k) || CLEAR.set(k, []).get(k)).push(e); } }
    return this.list.map(o => [o.x, o.z, Math.max(3, o.W * 0.3), o.a, o.L, o.W]);
  }
  update(x, z) { if (this.group) for (const m of this.group.children) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - x, b.center.z - z) < 3500 + b.radius; } }   // au loin : pas dessinées
  setShadows(on) { this.group?.traverse(m => { if (m.isMesh) m.castShadow = on; }); }
  build(terrain, shadows) {
    if (this.group) { this.scene.remove(this.group); this.group.traverse(m => m.geometry?.dispose()); this.group = null; }
    if (!this.list.length) return;
    // quatre matières seulement (couleurs portées par les sommets) : peu de dessins par image
    this.mats ||= Object.fromEntries(['plaster', 'stone', 'tile', 'flat'].map(k => [k, k === 'flat' ? churchMaterial() : new THREE.MeshStandardMaterial({ vertexColors: true, map: plaster(k), roughness: 0.92, metalness: 0, side: k === 'tile' ? THREE.DoubleSide : THREE.FrontSide })]));
    const cells = new Map();   // regroupées par case de 1,5 km : hors champ, rien n'est dessiné
    this.list.forEach((o, n) => {
      const seed = Math.abs(Math.round(o.x * 7 + o.z * 13)), st = this.style, K = new Kit(st?.roof), big = o.k === 1;
      // façade à l'ouest (chevet vers l'est, comme le veut l'usage) : bout de la nef le plus à l'ouest
      let dx = Math.cos(o.a), dz = Math.sin(o.a); if (dx > 0) { dx = -dx; dz = -dz; }
      const fx = o.x + dx * o.L / 2, fz = o.z + dz * o.L / 2, ry = Math.atan2(dx, dz), side = [Math.cos(ry), -Math.sin(ry)];
      let lo = Infinity, hi = -Infinity;
      for (const u of [0, 0.5, 1]) for (const v of [-0.5, 0.5]) { const h = terrain.sample(fx - dx * o.L * u + side[0] * o.W * v, fz - dz * o.L * u + side[1] * o.W * v).h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const y = Math.max(terrain.sample(fx + dx, fz + dz).h, lo + (hi - lo) * 0.4), base = y - lo + 1.5, wall = st ? 'stone' : WALLS[seed % WALLS.length];
      if (o.k === 4) {   // mosquée (Maroc)
        const W = Math.max(5, o.W), H = Math.min(6.5, Math.max(4, (o.h > 2 ? o.h : 4.6))), tw = Math.min(4, Math.max(2.4, W * 0.26));
        mosque(K, { W, L: Math.max(5, o.L), H, wall: this.rouge ? 'terre' : 'creme', base, tower: seed % 2 ? 1 : -1, tw, th: Math.max(H + 5, Math.min(19, 8.5 + W * 0.45)) });
      } else if (o.k === 3) belfry(K, wall, 0, -o.L / 2, Math.min(6, Math.max(3, o.W)), Math.max(16, Math.min(30, o.h || 20)), base, seed % 2);
      else if (big && o.L * o.W > 60) {
        const H = Math.min(13, Math.max(5.5, (o.h || 8.5) * 0.85)), tw = Math.min(5, Math.max(3, o.W * 0.34)); let tower = 0;
        if (!this.list.some(q => q.k === 3 && Math.hypot(q.x - o.x, q.z - o.z) < o.L / 2 + 25)) for (const s of seed % 2 ? [1, -1] : [-1, 1]) {   // clocher : du côté libre, jamais sur la route
          const d = o.W / 2 + tw / 2, tx = fx - dx * o.L * 0.72 + side[0] * s * d, tz = fz - dz * o.L * 0.72 + side[1] * s * d;
          if (!tower && (OLD_BORD ? terrain.sample(tx, tz).d > ROAD_HALF + tw * 0.8 : terrain.axisDist(tx, tz) > ROAD_HALF + 1.2 + tw * 0.72)) tower = s;
        }
        (st ? stoneChurch : church)(K, { ...st, W: o.W, L: o.L, plat: o.plat, H, wall, base, tower, tw, th: Math.max(H * 1.9, 16), dome: seed % 3 === 0 });
      } else chapel(K, { W: Math.max(3, o.W), L: Math.max(4, o.L), H: Math.min(6, Math.max(3, (o.h || 4.2) * 0.8)), wall, base });
      const key = Math.floor(o.x / 1500) + ',' + Math.floor(o.z / 1500), C = cells.get(key) || cells.set(key, {}).get(key);
      const M = new THREE.Matrix4().makeRotationY(ry).setPosition(fx, y, fz);
      for (const k in K.g) for (const g of K.g[k]) { const roofed = k === 'tile' || k === 'slate';
        const p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv;   // texture en mètres : 3 m par motif
        if (k !== 'art') for (let i = 0; i < p.count; i++) { if (!MAT[k]) { uv.setXY(i, ...BLANK); continue; } const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)); uv.setXY(i, (roofed ? p.getZ(i) : ax > 0.7 ? p.getZ(i) : p.getX(i)) / 3, (roofed ? p.getX(i) : ay > 0.7 ? p.getZ(i) : p.getY(i)) / 3); }
        const q = new THREE.Color(COLORS[k]), col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) q.toArray(col, i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.applyMatrix4(M); (C[MAT[k] || 'flat'] ||= []).push(g);
      }
    });
    this.group = new THREE.Group();
    for (const C of cells.values()) for (const k in C) { const m = new THREE.Mesh(mergeGeometries(C[k]), this.mats[k]); C[k].forEach(g => g.dispose()); m.castShadow = shadows; m.receiveShadow = true; m.geometry.computeBoundingSphere(); this.group.add(m); }
    this.scene.add(this.group);
  }
}
