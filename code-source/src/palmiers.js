// Palmiers au bord de la route en bord de mer (Patrick, 2026-12-30, en pensant au Mourillon, à Toulon : « et mettre des palmiers au bord
// de la route en bord de mer »). Seulement là où ils poussent vraiment (Méditerranée, Canaries, tropiques…), près du vrai rivage
// (coast.js) et en bas : alignés dans les villes et le long des plages, en petits groupes isolés sur le reste de la côte.
// Au Maroc (« et quelques palmiers si il y en a vers là-bas »), aussi à l'intérieur, là où pousse le palmier dattier : oasis et vallées
// irriguées au sud de l'Atlas, plaine de Marrakech, Souss, et quelques-uns dans les villages du pied de l'Atlas (oasis()).
// Emplacements vraisemblables, toujours les mêmes, pas relevés sur le terrain. Chaque pied passe par bord.js : jamais sur une chaussée,
// une voie ferrée, dans l'eau ni dans un mur. Un dessin par espèce et par niveau de détail. Essais : ?nopalmiers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './road.js';
import { libre, dansMur, demiChaussee, placeAuBord } from './bord.js';
import { lampTowns } from './nightlights.js';
import { inSight } from './sights.js';
import { inRue } from './rue.js';
import { inRock } from './calanques.js';
import { leafLight } from './leaflight.js';
import { avance, dUnBloc } from './etale.js';
import { auMaroc } from './region.js';
import { sudAtlas } from './climat.js';
import { inCamp } from './camps.js';

const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nopalmiers');
const N = 48, PAS = 16;                 // points par morceau (240 m) ; m entre deux palmiers d'un alignement
const RIVE = 140, HAUTE = 14;           // m : la mer au plus à, la route au plus à
const PRES = 85;                        // m : modèle détaillé en deçà
const hash = (a, b = 0) => { let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// ---------- où poussent les palmiers ----------
// 0 : non ; 1 : bord de mer doux (dattiers des Canaries, washingtonias) ; 2 : tropiques (cocotiers surtout)
const DOUX = [   // [lat sud, lat nord, lon ouest, lon est]
  [30, 44.5, 2.8, 12.2], [30, 42.6, -1.5, 2.8], [30, 37.6, -10, -1.5], [36.9, 39.6, -9.8, -8], [30, 43.7, 12.2, 19.6], [30, 40, 19.6, 36.5],   // Méditerranée, sud du Portugal, Maroc
  [26, 34, -18.5, -9], [31.2, 35, -121, -116], [30, 33.2, -98, -78], [31, 33.6, 129, 133], [-38.6, -28, 113, 154], [-38, -33.5, 172, 179], [-35, -28, 15, 33], [-37, -28, -59, -47], [-34, -28, -73, -70],
];
export function douceur(lat, lon) {
  if (Math.abs(lat) < 23.6) return 2;
  if (Math.abs(lat) < 28.5) return lat > 0 && lon > -20 && lon < 60 ? 1 : 2;
  return DOUX.some(b => lat > b[0] && lat < b[1] && lon > b[2] && lon < b[3]) ? 1 : 0;
}

// Maroc : 0 : pas de dattiers ; 1 : oasis du sud de l'Atlas ; 2 : plaines de Marrakech et du Souss ; 3 : villages bas seulement
export function oasis(lat, lon, e) {
  if (!auMaroc(lat, lon)) return 0; if (sudAtlas(lat, lon)) return e < 1400 ? 1 : 0;
  if ((lat > 31.35 && lat < 32 && lon > -8.7 && lon < -7.2 && e < 620) || (lat > 30.1 && lat < 30.75 && lon > -9.8 && lon < -8.2 && e < 500)) return 2; return e < 1100 ? 3 : 0;
}

// ---------- image : palme, écorce, éventail (fabriquée ici, avec ses réductions : de loin, les folioles ne disparaissent pas) ----------
function image() {
  const W = 512, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); let n = 0; const R = () => hash(++n, 77);
  const vert = (k) => { const v = 0.78 + R() * 0.44; return `rgb(${(74 + k * 22) * v | 0},${(101 + k * 14) * v | 0},${(44 + k * 6) * v | 0})`; };
  // palme : x 0..256, pied en bas (y = H), folioles inclinées vers la pointe
  g.lineCap = 'round';
  for (let k = 0; k < 84; k++) for (const s of [-1, 1]) {
    const t = (k + R() * 0.6) / 84, y = H - 40 - t * (H - 80), L = 118 * Math.min(1, 0.32 + t * 3.4) * (1 - 0.72 * Math.max(0, (t - 0.55) / 0.45) ** 1.6), a = 0.42 + 0.5 * t + (R() - 0.5) * 0.16, x1 = 128 + s * L * Math.cos(a), y1 = y - L * Math.sin(a), bx = (128 + x1) / 2 + s * 5, by = (y + y1) / 2 - 7;
    g.fillStyle = vert(R()); g.beginPath(); g.moveTo(128, y + 7); g.quadraticCurveTo(bx, by - 9, x1, Math.max(3, y1)); g.quadraticCurveTo(bx, by + 9, 128, y - 7); g.fill();
  }
  g.fillStyle = '#a39a5c'; g.beginPath(); g.moveTo(122, H); g.lineTo(134, H); g.lineTo(129, 40); g.lineTo(127, 40); g.fill();
  // écorce : x 256..512, y 0..512 (anneaux et cicatrices des anciennes palmes)
  g.fillStyle = '#8b7a66'; g.fillRect(256, 0, 256, 512);
  for (let j = 0; j < 44; j++) for (let x = 0; x < 13; x++) { const y = j * 12 - 6 + R() * 3, u = 256 + (x + (j & 1) * 0.5) * 21.3 - 10 + R() * 3, v = R() * 38; g.fillStyle = `rgb(${112 + v | 0},${98 + v * 0.95 | 0},${82 + v * 0.88 | 0})`; g.beginPath(); g.moveTo(Math.max(256, u - 11), y + 6); g.lineTo(u, y - 5); g.lineTo(u + 11, y + 6); g.lineTo(u, y + 11); g.fill(); g.strokeStyle = 'rgba(52,42,34,.26)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(Math.max(256, u - 11), y + 6); g.lineTo(u, y + 11); g.lineTo(u + 11, y + 6); g.stroke(); }
  // éventail : x 256..512, y 512..1024, pied en bas
  g.clearRect(0, 0, 0, 0); g.strokeStyle = '#7f8748'; g.lineWidth = 9; g.beginPath(); g.moveTo(384, H); g.lineTo(384, 800); g.stroke();
  for (let k = 0; k <= 30; k++) { const a = -2.05 + k / 30 * 4.1, L = 196 + R() * 26 - Math.abs(a) * 34, w = 0.085, x = Math.max(280, Math.min(492, 384 + Math.sin(a) * L)), y = 805 - Math.cos(a) * L; g.fillStyle = vert(R()); g.beginPath(); g.moveTo(384, 812); g.lineTo(384 + Math.sin(a - w) * L * 0.62, 805 - Math.cos(a - w) * L * 0.62); g.lineTo(x, y); g.lineTo(384 + Math.sin(a + w) * L * 0.62, 805 - Math.cos(a + w) * L * 0.62); g.fill(); }
  // réductions : couleur moyenne des seuls points pleins, transparence recalée pour garder la même surface de feuille
  let d = g.getImageData(0, 0, W, H).data, w = W, h = H; const mips = [], out = (a) => { const o = new Uint8Array(a.length); o.set(a); return o; };
  { const e = out(d); for (let i = 0; i < e.length; i += 4) if (e[i + 3] < 8) { e[i] = 74; e[i + 1] = 98; e[i + 2] = 44; } d = e; mips.push({ data: e, width: w, height: h }); }
  const zones = (w, h) => [[0, w >> 1, 0, h], [w >> 1, w, 0, h >> 1], [w >> 1, w, h >> 1, h]], part = (a, w, [x0, x1, y0, y1], k) => { let q = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a[(y * w + x) * 4 + 3] * k > 110) q++; return q / Math.max(1, (x1 - x0) * (y1 - y0)); }, ref = zones(w, h).map(z => part(d, w, z, 1));
  while (w > 1 || h > 1) {
    const W2 = Math.max(1, w >> 1), H2 = Math.max(1, h >> 1), e = new Uint8Array(W2 * H2 * 4), sx = w > 1 ? 1 : 0, sy = h > 1 ? 1 : 0;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { let r = 0, v = 0, b = 0, a = 0; for (const [i, j] of [[0, 0], [sx, 0], [0, sy], [sx, sy]]) { const o = (((y << sy) + j) * w + (x << sx) + i) * 4, k = d[o + 3] + 1; r += d[o] * k; v += d[o + 1] * k; b += d[o + 2] * k; a += k; } const o = (y * W2 + x) * 4; e[o] = r / a; e[o + 1] = v / a; e[o + 2] = b / a; e[o + 3] = a / 4 - 1; }
    d = e; w = W2; h = H2; const f = out(e);
    if (w >= 4 && h >= 4) zones(w, h).forEach((z, i) => { let k = 1; while (k < 6 && part(e, w, z, k) < ref[i] * 0.97) k += 0.12; for (let y = z[2]; y < z[3]; y++) for (let x = z[0]; x < z[1]; x++) { const o = (y * w + x) * 4 + 3; f[o] = Math.min(255, e[o] * k); } });
    mips.push({ data: f, width: w, height: h });
  }
  const t = new THREE.DataTexture(mips[0].data, W, H); t.mipmaps = mips; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---------- modèles ----------
const geo = (P, N3, U, C, I) => { const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N3, 3)); g.setAttribute('uv', f(U, 2)); g.setAttribute('color', f(C, 3)); g.setIndex(I); return g; };
// tronc : anneaux [y, rayon, décalage x] ; écorce répétée tous les 4 m par un aller-retour dans l'image
function tronc(R, seg, teinte = 1) {
  const P = [], Q = [], U = [], C = [], I = [];
  R.forEach(([y, r, dx = 0], j) => { for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, v = Math.abs((((y + 8) / 4) % 2) - 1), o = (0.62 + 0.38 * Math.min(1, Math.max(0, y) / 0.7)) * teinte; P.push(dx + Math.cos(a) * r, y, Math.sin(a) * r); Q.push(Math.cos(a), 0.1, Math.sin(a)); U.push(0.51 + 0.48 * k / seg, 0.01 + 0.48 * v); C.push(o, o, o); if (j && k) { const q = j * (seg + 1) + k; I.push(q - seg - 2, q - 1, q - seg - 1, q - seg - 1, q - 1, q); } } });
  return geo(P, Q, U, C, I);
}
// palme : part de (x, y), direction az, inclinaison a0 (rad au-dessus de l'horizon), retombe de « chute », longueur L, demi-largeur w
function palme({ x = 0, y, az, a0, chute, L, w, seg, pli, col, eventail, r0 = 0.1 }) {
  const P = [], Q = [], U = [], C = [], I = [], ca = Math.cos(az), sa = Math.sin(az), K = pli ? 3 : 2; let d = r0, h = y;
  for (let j = 0; j <= seg; j++) {
    const t = j / seg, a = a0 - chute * Math.pow(t, 1.25); if (j) { d += Math.cos(a) * L / seg; h += Math.sin(a) * L / seg; }
    const nh = -Math.sin(a), nv = Math.cos(a);
    for (let k = 0; k < K; k++) {
      const u = k / (K - 1) * 2 - 1, b = Math.abs(u) * pli * w * (0.35 + 0.65 * t), px = d - nh * b, py = h - nv * b;   // les folioles retombent de part et d'autre de la tige
      P.push(x + ca * px - sa * u * w, py, sa * px + ca * u * w);
      // lumière douce : normale tirée vers le ciel et l'extérieur de la couronne, pas celle de chaque lame
      const v = new THREE.Vector3(ca * (0.35 + 0.4 * t + nh * 0.3) - sa * u * 0.3, 0.75 + 0.3 * nv, sa * (0.35 + 0.4 * t + nh * 0.3) + ca * u * 0.3).normalize(); Q.push(v.x, v.y, v.z);
      if (eventail) U.push(0.53 + 0.44 * (u + 1) / 2, 0.998 - 0.45 * t); else U.push(0.004 + 0.492 * (u + 1) / 2, 0.998 - 0.996 * t);
      const o = 0.62 + 0.38 * Math.min(1, t * 2.2); C.push(col[0] * o, col[1] * o, col[2] * o);
      if (j && k) { const q = j * K + k; I.push(q - K - 1, q - 1, q - K, q - K, q - 1, q); }
    }
  }
  return geo(P, Q, U, C, I);
}
const SEC = [1.75, 1.18, 1.05];   // palme sèche
// dattier des Canaries : tronc épais, grosse couronne ronde
function dattier(fin) {
  const L = [tronc([[-0.9, 0.5], [0.15, 0.48], [0.7, 0.33], [2.5, 0.29], [4.3, 0.29], [4.9, 0.41], [5.35, 0.46], [5.8, 0.24]], fin ? 11 : 6)], n = fin ? 58 : 30;
  for (let k = 0; k < n; k++) { const t = k / (n - 1), r = hash(k, 5), a0 = 1.42 - 1.72 * Math.pow(t, 0.85) + (r - 0.5) * 0.12; L.push(palme({ y: 5.75 - t * 0.35, az: k * 2.39996 + r * 0.3, a0, chute: 1.0 + 0.35 * r - 0.25 * t, L: 3.5 - 0.5 * Math.abs(t - 0.5) + 0.3 * r, w: fin ? 0.5 : 0.66, seg: fin ? 6 : 3, pli: 0.55, col: t > 0.97 ? SEC : [0.9 + 0.2 * r, 0.95 + 0.15 * r, 0.95], r0: 0.2 })); }
  return L;
}
// washingtonia : haut et mince, palmes en éventail, jupe de palmes sèches sous la couronne
function washingtonia(fin) {
  const L = [tronc([[-0.9, 0.42], [0.1, 0.38], [0.8, 0.25], [4, 0.2], [8.2, 0.17], [9.6, 0.17]], fin ? 9 : 5, 1.08)], n = fin ? 34 : 18, m = fin ? 14 : 6;
  for (let k = 0; k < n; k++) { const t = k / (n - 1), r = hash(k, 9); L.push(palme({ y: 9.75 - t * 0.3, az: k * 2.39996 + r * 0.3, a0: 1.4 - 1.75 * t, chute: 0.75 + 0.3 * r, L: 1.95 + 0.25 * r, w: fin ? 0.72 : 0.85, seg: fin ? 4 : 2, pli: fin ? 0.3 : 0, eventail: true, col: [0.95 + 0.2 * r, 1 + 0.15 * r, 0.95], r0: 0.12 })); }
  for (let k = 0; k < m; k++) { const r = hash(k, 13); L.push(palme({ y: 9.45 - 0.55 * r, az: k * 2.39996, a0: -0.75 - 0.3 * r, chute: 0.7, L: 1.35, w: fin ? 0.45 : 0.6, seg: 2, pli: 0, eventail: true, col: SEC, r0: 0.14 })); }
  return L;
}
// cocotier : tronc mince et penché, longues palmes retombantes, noix
function cocotier(fin) {
  const X = (y) => 1.5 * Math.pow(Math.max(0, y) / 8, 1.7), Y = [-0.9, 0.1, 0.6, 2, 3.6, 5.2, 6.7, 8], L = [tronc(Y.map((y, i) => [y, [0.34, 0.32, 0.21, 0.17, 0.155, 0.145, 0.135, 0.13][i], X(y)]), fin ? 9 : 5, 1.12)], n = fin ? 27 : 18;
  for (let k = 0; k < n; k++) { const t = k / (n - 1), r = hash(k, 21); L.push(palme({ x: X(8), y: 8.05 - t * 0.15, az: k * 2.39996 + r * 0.4, a0: 1.35 - 1.6 * t, chute: 1.35 + 0.35 * r, L: 3.7 + 0.5 * r, w: fin ? 0.5 : 0.64, seg: fin ? 7 : 3, pli: 0.75, col: [1 + 0.2 * r, 1.08 + 0.12 * r, 0.9], r0: 0.08 })); }
  if (fin) for (let k = 0; k < 7; k++) { let g = new THREE.IcosahedronGeometry(0.13, 1); g.scale(1, 1.2, 1); g.translate(X(8) + Math.cos(k * 0.9) * 0.24, 7.78 - (k % 2) * 0.14, Math.sin(k * 0.9) * 0.24); const m = g.attributes.position.count, u = new Float32Array(m * 2).fill(0.25), q = new Float32Array(m * 3); for (let i = 0; i < m; i++) { u[i * 2] = 0.75; q.set(k % 3 ? [0.75, 0.85, 0.4] : [1, 0.75, 0.45], i * 3); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('color', new THREE.BufferAttribute(q, 3)); g.setIndex([...Array(m).keys()]); L.push(g); }
  return L;
}
// palmier dattier (oasis) : tronc droit et mince, couronne aérée gris-vert, régimes de dattes, rejets au pied
function dattierOasis(fin) {
  const L = [tronc([[-0.9, 0.36], [0.1, 0.33], [0.7, 0.225], [3, 0.2, 0.05], [6, 0.195, 0.14], [7.6, 0.22, 0.2], [8.1, 0.17, 0.2]], fin ? 9 : 5, 0.95)], n = fin ? 38 : 20;
  for (let k = 0; k < n; k++) { const t = k / (n - 1), r = hash(k, 31); L.push(palme({ x: 0.2, y: 8.05 - t * 0.35, az: k * 2.39996 + r * 0.35, a0: 1.38 - 1.75 * Math.pow(t, 0.9) + (r - 0.5) * 0.15, chute: 0.8 + 0.35 * r, L: 3.1 + 0.5 * r, w: fin ? 0.4 : 0.56, seg: fin ? 6 : 3, pli: 0.6, col: t > 0.93 ? SEC : [0.95 + 0.12 * r, 0.98 + 0.1 * r, 1.25], r0: 0.12 })); }
  for (const [j, d] of [[0, 0.55], [1, 0.62]]) for (let k = 0, m = fin ? 9 : 5; k < m; k++) { const r = hash(k + 20 * j, 33); L.push(palme({ x: (j ? -1 : 1) * d, y: 0.05, az: k * 2.39996 + r + j, a0: 1.35 - 0.6 * k / m, chute: 0.9, L: 1.5 + 0.5 * r, w: 0.3, seg: fin ? 4 : 2, pli: 0.5, col: [0.95, 1, 1.15], r0: 0.05 })); }
  if (fin) for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.4, g = new THREE.IcosahedronGeometry(0.2, 1); g.scale(0.85, 1.7, 0.85); g.translate(0.2 + Math.cos(a) * 0.52, 7.25 - (k % 2) * 0.15, Math.sin(a) * 0.52); const m = g.attributes.position.count, u = new Float32Array(m * 2).fill(0.25), q = new Float32Array(m * 3); for (let i = 0; i < m; i++) { u[i * 2] = 0.75; q.set([1.5, 0.82, 0.32], i * 3); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('color', new THREE.BufferAttribute(q, 3)); g.setIndex([...Array(m).keys()]); L.push(g); }
  return L;
}
const MODELES = [dattier, washingtonia, cocotier, dattierOasis], fondre = (L) => { const g = mergeGeometries(L); L.forEach(q => q.dispose()); return g; };

export class Palmiers {
  constructor(scene) { this.scene = scene; this.route = null; this.groupe = new THREE.Group(); this.groupe.name = 'palmiers'; scene.add(this.groupe); this.morceaux = []; this.clear(); }
  matiere() {
    if (this.mat) return this.mat; const m = new THREE.MeshStandardMaterial({ map: image(), vertexColors: true, alphaTest: 0.42, roughness: 0.85, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };   // même lumière sur les deux faces d'une palme
    return this.mat = leafLight(m);
  }
  modele(k) { return (this.G ||= [])[k] ||= fondre(MODELES[k >> 1](!(k & 1))); }
  // à appeler quand ce qui borde la route a changé (panneaux, commerces, trottoirs…)
  clear() { this.faits = new Map(); this.encours = null; this.vu = null; this.cases = new Map(); for (const m of this.M || []) { this.groupe.remove(m); m.dispose(); } this.M = []; this.n = 0; }
  setRoute(route, terrain, trottoirs, lamps) {
    this.clear(); this.route = route; this.T = terrain; this.trottoirs = trottoirs; this.lamps = lamps; this.on = false; this.morceaux = [];
    if (OFF) return; const S = terrain.coast?.S || [], kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; this.oasis = (i) => oasis(route.lat0 - route.z[i] / 110540, route.lon0 + route.x[i] / kx, route.e[i]);
    this.terre = false; for (let i = 0; i < route.n && !this.terre; i += 100) this.terre = this.oasis(i) > 0; if (!S.length && !this.terre) return;
    // rivage rangé par cases de 100 m, et morceaux du parcours assez bas et près de la mer (long parcours : le climat est relu en route)
    const G = this.rives = new Map(), k = (a, b) => a * 100003 + b; for (const s of S) { const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 50)); let av = null; for (let j = 0; j <= n; j++) { const q = k(Math.floor((s[0] + (s[2] - s[0]) * j / n) / 100), Math.floor((s[1] + (s[3] - s[1]) * j / n) / 100)); if (q === av) continue; av = q; const L = G.get(q); L ? L.push(s) : G.set(q, [s]); } }
    this.morceaux = []; for (let c = 0; c * N < route.n - 1; c++) { let ok = false; for (let j = 0; j < N && !ok; j += 6) { const i = Math.min(route.n - 1, c * N + j); ok = (this.terre && this.oasis(i) > 0) || (route.e[i] < HAUTE && !!this.mer(route.x[i], route.z[i])); } if (ok) { const m = Math.min(route.n - 1, c * N + N / 2); this.morceaux.push({ c, x: route.x[m], z: route.z[m] }); } }
    this.villes = lampTowns(route, terrain); this.on = this.morceaux.length > 0;
  }
  // point du rivage le plus proche, à RIVE m au plus : { d, x, z } ou null
  mer(x, z) {
    const a = Math.floor(x / 100), b = Math.floor(z / 100); let m = RIVE * RIVE, r = null;
    for (let i = a - 2; i <= a + 2; i++) for (let j = b - 2; j <= b + 2; j++) for (const s of this.rives.get(i * 100003 + j) || []) { const vx = s[2] - s[0], vz = s[3] - s[1], q = Math.max(0, Math.min(1, ((x - s[0]) * vx + (z - s[1]) * vz) / (vx * vx + vz * vz || 1))), px = s[0] + vx * q, pz = s[1] + vz * q, d = (x - px) ** 2 + (z - pz) ** 2; if (d < m) { m = d; r = { d: 0, x: px, z: pz }; } }
    if (r) r.d = Math.sqrt(m); return r;
  }
  douceur(la, lo) { return douceur(la, lo); }   // contrôles
  climat(i) { const r = this.route; return douceur(r.lat0 - r.z[i] / 110540, r.lon0 + r.x[i] / (Math.cos(r.lat0 * Math.PI / 180) * 111320)); }
  // plage à moins de 110 m, du côté de la mer ?
  plage(x, z, m) { const C = this.T.coast; for (const k of [0, 8, 20, 35]) { const L = Math.max(1, m.d); if (C.beach(m.x + (x - m.x) / L * k, m.z + (z - m.z) / L * k)?.w > 0.5) return true; } return false; }
  // le pied est-il possible ? rend la hauteur du sol, ou null
  pied(x, z, e, s) {
    const r = this.route, T = this.T, tr = this.trottoirs;
    if (!libre(r, T, x, z, 1.3) || inSight(x, z) || inRue(x, z, 1) || inRock(x, z) || inCamp(x, z) || tr.gene?.(x, z, 'palmier')) return null;
    for (const [a, b] of [[2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]]) if (dansMur(T, x + a, z + b)) return null;   // la couronne ne traverse pas une façade
    const d = T.coast?.dist(x, z) ?? null; if (d !== null && d < 2.5) return null;
    const h = T.sample(x, z).h; if (h < 0.45 || Math.abs(h - e) > 2.2) return null;
    if (tr.sol?.(x, z, 0.3) != null) return null;   // derrière le trottoir, pas au milieu des passants
    if ((tr.obstacles || []).some(q => Math.abs(q - s) < 4)) return null;
    for (const L of r.poses?.values() || []) for (const p of L) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 12) return null;
    const a = Math.floor(x / 8), b = Math.floor(z / 8); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const p of this.cases.get(i + ',' + j) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 22) return null;   // autre passage du parcours, déjà planté
    return h;
  }
  *semer(c) {
    const r = this.route, out = [], tr = this.trottoirs, p = r.step, s0 = c * N * p, s1 = Math.min(r.length - 5, s0 + N * p), gr = Math.round(r.lat0 * 1e4);
    const planter = (s, sd, recul, esp) => {
      const i = Math.min(r.n - 2, Math.floor(s / p)), t = s / p - i; if (tr.double?.(i) || r.br?.[i] || (r.clip && !Number.isNaN(r.clip[i]))) return false;
      const v = (A) => A[i] + (A[i + 1] - A[i]) * t, hd = r.head[i], w = tr.route === r && r.trottoirs ? tr.large(s, sd) : 0, l = demiChaussee(r, i) + (w ? w + 0.75 : recul), x = v(r.x) - Math.cos(hd) * sd * l, z = v(r.z) + Math.sin(hd) * sd * l, h = this.pied(x, z, v(r.e), s); if (h === null) return false;
      const g = hash(Math.round(x * 4), Math.round(z * 4)), k = Math.floor(x / 8) + ',' + Math.floor(z / 8), C = this.cases.get(k); C ? C.push([x, z]) : this.cases.set(k, [[x, z]]);
      out.push({ x, y: Math.min(h, v(r.e)) - 0.08, z, ry: g * 6.283, k: 0.84 + 0.3 * hash(Math.round(z * 4), 3), esp, s, sd }); return true;
    };
    for (let s = Math.ceil((s0 - PAS / 2) / PAS) * PAS + PAS / 2; s < s1; s += PAS) {   // 8, 24, 40… : entre les lampadaires (0, 32, 64…)
      if (s < s0 || s < 12) continue; yield; const i = Math.floor(s / p); if (this.terre && !(r.e[i] <= HAUTE && this.mer(r.x[i], r.z[i]))) { yield* this.semerOasis(s, i, gr, planter); continue; } if (r.e[i] > HAUTE) continue; const cl = this.climat(i); if (!cl) continue;
      const m = this.mer(r.x[i], r.z[i]); if (!m) continue;
      const hd = r.head[i], mer = (m.x - r.x[i]) * -Math.cos(hd) + (m.z - r.z[i]) * Math.sin(hd) >= 0 ? 1 : -1, q = Math.floor(s / 480), u = hash(gr + q, 1);
      const esp = cl === 2 ? (u < 0.75 ? 2 : 1) : u < 0.62 ? 0 : 1;   // une seule espèce par alignement
      const ville = this.villes.some(z => s > z.a - 100 && s < z.b + 100);
      if (ville || this.plage(r.x[i], r.z[i], m)) {
        for (const sd of [mer, -mer]) { if (sd !== mer && !(ville && hash(gr + q, 2) < 0.5)) continue; if (hash(gr + Math.round(s), 3 + sd) < 0.07) continue; if (this.lampe(s, sd)) continue; yield; planter(s, sd, 1.9, esp); }
      } else if (m.d < 90 && r.e[i] < 10) {   // côte sauvage : un petit groupe de loin en loin
        const g = Math.floor(s / 192), at = g * 192 + PAS / 2 + Math.floor(hash(gr + g, 4) * 11) * PAS; if (Math.abs(s - at) > 1 || hash(gr + g, 5) > 0.6) continue;
        const sd = hash(gr + g, 6) < 0.5 ? 1 : -1, nb = 2 + Math.floor(hash(gr + g, 7) * 2.5);
        for (let k = 0; k < nb; k++) { yield; const a = s + (k - 1) * 5.4, b = 2.6 + 2.6 * hash(gr + g, 10 + k); planter(a, sd, b, esp) || planter(a, -sd, b, esp); }
      }
    }
    return out;
  }
  // à l'intérieur du Maroc : bosquets dans la verdure irriguée des vallées et près des maisons ; un arbre isolé de loin en loin en plaine
  *semerOasis(s, i, gr, planter) {
    const o = this.oasis(i); if (!o) return; const r = this.route, T = this.T, u = hash(gr + Math.round(s), 41), b = T.real?.builtAround?.(r.x[i], r.z[i], 110), bati = b ? b.n >= 4 : false; yield;
    for (const sd of [1, -1]) {
      const hd = r.head[i], x = r.x[i] - Math.cos(hd) * sd * 14, z = r.z[i] + Math.sin(hd) * sd * 14, col = this.col ||= new THREE.Color(); T.wantCol = T.real ? col.setRGB(0, 0, 0) : null; T.sample(x, z); T.wantCol = null; const vert = T.real && col.g > col.r * 1.12 && col.g > col.b * 1.05; yield;
      const k = o === 1 ? (vert ? 0.75 : bati ? 0.4 : 0.02) : o === 2 ? (vert ? 0.3 : bati ? 0.25 : 0.03) : bati ? 0.09 : 0; if (hash(gr + Math.round(s), 42 + sd) > k) continue;
      const nb = o === 3 ? 1 : 1 + Math.floor(u * (o === 1 && vert ? 3.4 : 2.2)); for (let j = 0; j < nb; j++) { yield; planter(s + (hash(gr + Math.round(s), 50 + j * 3 + sd) - 0.5) * 11, sd, 2.6 + j * 4.6 + 2.4 * hash(gr + Math.round(s), 51 + j * 3 + sd), 3); }
    }
  }
  lampe(s, sd) {   // lampadaire glissé jusqu'ici ? (nightlights.js)
    const L = this.lamps; if (!L?.inVillage) return false; const at = Math.round(s / 32) * 32; for (const a of [at, at - 32, at + 32]) { if (Math.abs(a - s) > 28 || !L.inVillage(a)) continue; for (const c of [1, -1]) { if (c !== sd) continue; const P = placeAuBord(this.route, this.T, a, { off: ROAD_HALF + 1.3, cote: c, loin: 12, marge: 0.4 }); if (P && Math.abs(P.s - s) < 3) return true; } } return false;
  }
  tout() { for (const m of this.morceaux) if (!this.faits.has(m.c)) this.faits.set(m.c, dUnBloc(this.semer(m.c))); return [...this.faits.values()].flat(); }   // contrôles
  // cam : où on regarde ; portee en m ; ms : temps donné à la fabrication. Rend le nombre de morceaux restants
  update(x, z, portee, ombres, ms = 0.8) {
    if (!this.on) return 0; const fin = performance.now() + ms, R = Math.min(1200, portee), V = this.V;
    if (!V || Math.hypot(V.x - x, V.z - z) > 12 || V.R !== R || V.r !== this.route || this.vu === null) { this.V = { x, z, R, r: this.route }; this.vu = this.morceaux.map(m => [Math.hypot(m.x - x, m.z - z), m]).filter(a => a[0] < R + 150).sort((a, b) => a[0] - b[0]).map(a => a[1]); this.sale = true; }
    let reste = 0; for (const m of this.vu) {
      if (this.faits.has(m.c)) continue; if (performance.now() >= fin) { reste++; continue; }
      if (this.encours?.c !== m.c) this.encours = { c: m.c, g: this.semer(m.c) };
      const v = avance(this.encours.g, fin); if (v) { this.faits.set(m.c, v.v); this.encours = null; if (v.v.length) this.sale = true; } else reste++;
    }
    if (this.sale) { this.sale = false; this.poser(x, z, ombres); }
    return reste;
  }
  poser(x, z, ombres) {
    const B = {}; this.n = 0; for (const m of this.vu) for (const p of this.faits.get(m.c) || []) { const d = Math.hypot(p.x - x, p.z - z), k = p.esp * 2 + (d < PRES ? 0 : 1); (B[k] ||= []).push(p); this.n++; }
    for (const m of this.M) m.visible = false; if (!this.n) return; const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (const k in B) {
      const L = B[k]; let m = this.M.find(o => o.userData.k === k); if (m && m.instanceMatrix.count < L.length) { this.groupe.remove(m); m.dispose(); this.M.splice(this.M.indexOf(m), 1); m = null; }
      if (!m) { m = new THREE.InstancedMesh(this.modele(+k), this.matiere(), Math.ceil(L.length * 1.4) + 8); m.userData.k = k; m.name = 'palmiers'; this.M.push(m); this.groupe.add(m); }
      L.forEach((p, i) => m.setMatrixAt(i, mt.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(Y, p.ry), sc.set(p.k, p.k, p.k)))); m.count = L.length; m.visible = true; m.castShadow = ombres && !(k & 1); m.receiveShadow = false; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    }
  }
}
