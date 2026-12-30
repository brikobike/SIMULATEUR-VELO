// Nomades au bord de la route, au Maroc seulement (Patrick, 2026-12-30 : « et de temps en temps des nomades en charrette avec un âne
// ou un truc couleur local »). De loin en loin, l'un des trois :
//  - une charrette de bois tirée par un âne, le conducteur assis devant, une femme qui marche à côté ;
//  - une petite caravane : un chamelier à pied, deux à quatre dromadaires bâtés à la file, reliés par une corde ;
//  - un campement : tente en poil de chèvre (khaïma), tapis, thé, dromadaires et chèvres autour.
// Comme les animaux (règle de Patrick) : TOUJOURS sur le bas-côté, jamais sur la chaussée. Avant d'en poser un, tout le bout de bas-côté
// où il va marcher est vérifié (bord.js : routes voisines, murs, eau, panneaux) ; au bout, il s'arrête. Rien n'est calculé ailleurs qu'au Maroc.
// Essais : ?nonomades ; __dbg.nomades.force = 'charrette' | 'caravane'.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleAt } from './route.js';
import { libre, demiChaussee } from './bord.js';
import { Foule, pietonsPrets } from './pietons.js';
import { makeAnimal, animalsReady } from './animals.js';
import { inTown } from './boars.js';
import { inSight } from './sights.js';
import { inRue } from './rue.js';
import { inRock } from './calanques.js';
import { solEnneige } from './season.js';
import { auMaroc } from './region.js';
import { rng } from './textures.js';
import { BANK } from './trackshape.js';
import { setCamps } from './camps.js';

const NON = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nonomades');
const VUE = 190, PRES = 26, PAS = 3;                 // m : dessinés en deçà ; silhouettes détaillées en deçà ; pas de contrôle du bas-côté
const C = (h) => new THREE.Color(h), Y = new THREE.Vector3(0, 1, 0);
const CHAMELIER = [['#6b7f9c', '#d9cbb0'], ['#8a6f52', '#2c4a86'], ['#c9b796', '#8e3226'], ['#3d4a5c', '#c9a24a'], ['#7a705f', '#e0d8c6']].map(p => p.map(C));   // djellaba, chèche
const FEMME = [['#7a2d3c', '#1f2f55'], ['#1f3f6a', '#b0702c'], ['#a8763c', '#5a2440'], ['#44604a', '#a83a30']].map(p => p.map(C)), PEAUX = ['#8a5a3c', '#a06c48', '#74482e'].map(C);

// ---------- objets : une seule matière, couleur portée par les sommets ----------
class Tas {
  constructor() { this.L = []; }
  g(g, c, m) {   // géométrie, couleur (ou fonction des sommets), déplacement
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); if (m) g.applyMatrix4(m); const p = g.attributes.position, a = new Float32Array(p.count * 3), k = C(typeof c === 'string' ? c : '#fff');
    for (let i = 0; i < p.count; i++) (typeof c === 'string' ? k : c(p.getX(i), p.getY(i), p.getZ(i), i)).toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.L.push(g); return this;
  }
  box(x, y, z, sx, sy, sz, c, rx = 0, ry = 0, rz = 0) { return this.g(new THREE.BoxGeometry(sx, sy, sz), c, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); }
  boule(x, y, z, a, b, d, c, n = 10) { return this.g(new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)), c, new THREE.Matrix4().makeScale(a, b, d).setPosition(x, y, z)); }
  tube(P, r, c, seg = 8, cote = 6) { return this.g(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p))), seg, r, cote), c); }
  // tapis roulé, en travers (x) ou en long (z) : bandes de couleur et spirale au bout
  rouleau(x, y, z, r, l, T, long = false) {
    const n = 9; for (let k = 0; k < n; k++) { const g = new THREE.CylinderGeometry(r, r, l / n, 12, 1, k > 0 && k < n - 1); g.translate(0, (k - (n - 1) / 2) * l / n, 0); if (long) g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2); g.translate(x, y, z); this.g(g, T[k % T.length]); } return this;
  }
  fin() { const g = mergeGeometries(this.L); this.L.forEach(o => o.dispose()); return g; }
}
const BOIS = '#7d5c3c', BOIS2 = '#64482f', TAPIS = [['#8e2f28', '#d8c49a', '#2d3f63'], ['#a8542c', '#e0d2b0', '#6d2436'], ['#2f5560', '#d5b266', '#8e2f28']];
const RAYON = 0.47;
function charrette(charge) {   // essieu au sol en (0, 0, 0), avant = +z ; l'âne est entre les brancards, en z = 2,05
  const t = new Tas(), bleu = charge ? '#3f6f7d' : '#6f7f45';
  for (let k = 0; k < 6; k++) t.box(-0.5 + k * 0.2, 0.80, 0.1, 0.185, 0.04, 1.8, k % 2 ? BOIS : '#8a6847');
  for (const x of [-0.42, 0.42]) t.box(x, 0.735, 0.1, 0.07, 0.09, 1.8, BOIS2); t.box(0, 0.60, 0, 0.09, 0.20, 0.09, BOIS2); for (const x of [-0.42, 0.42]) t.box(x, 0.60, 0, 0.08, 0.20, 0.3, BOIS2);
  t.box(0, RAYON, 0, 1.34, 0.06, 0.06, '#3b3532');
  for (const x of [-0.6, 0.6]) { t.box(x, 0.93, 0, 0.03, 0.10, 1.5, bleu); t.box(x, 1.08, 0, 0.03, 0.10, 1.5, bleu); for (const z of [-0.7, 0, 0.7]) t.box(x * 0.97, 0.97, z, 0.04, 0.36, 0.05, BOIS2); }
  t.box(0, 1.0, -0.78, 1.2, 0.26, 0.03, bleu);
  for (const x of [-1, 1]) t.tube([[x * 0.42, 0.74, 0.8], [x * 0.40, 0.76, 1.3], [x * 0.33, 0.84, 2.0], [x * 0.30, 0.90, 2.72]], 0.028, BOIS2, 10);
  // harnais : sellette, sangle, collier
  t.tube([[-0.33, 0.84, 2.12], [-0.27, 1.12, 2.12], [0, 1.245, 2.12], [0.27, 1.12, 2.12], [0.33, 0.84, 2.12]], 0.026, '#5b2c20', 14, 5); t.boule(0, 1.235, 2.12, 0.15, 0.045, 0.14, '#a03a2c');
  t.tube([[-0.31, 0.88, 2.62], [-0.18, 0.86, 2.74], [0, 0.84, 2.78], [0.18, 0.86, 2.74], [0.31, 0.88, 2.62]], 0.03, '#5b2c20', 12, 5);
  for (const x of [-1, 1]) t.tube([[x * 0.12, 1.16, 1.02], [x * 0.16, 1.20, 1.9], [x * 0.12, 1.42, 2.75], [x * 0.09, 1.37, 3.02]], 0.007, '#4a3526', 10, 4);   // rênes
  if (charge) {   // tapis, sacs, poteries
    t.rouleau(0.05, 0.98, -0.52, 0.155, 1.05, TAPIS[0]).rouleau(-0.05, 0.96, -0.20, 0.14, 1.0, TAPIS[2]).rouleau(0, 1.22, -0.38, 0.145, 1.05, TAPIS[1]);
    t.boule(-0.34, 1.0, 0.22, 0.22, 0.20, 0.19, '#b9a67f').boule(0.36, 0.98, 0.16, 0.20, 0.18, 0.18, '#a58d64');
    t.boule(0.30, 1.38, -0.36, 0.10, 0.12, 0.10, '#a8562f').g(new THREE.CylinderGeometry(0.05, 0.035, 0.09, 10), '#96482a', new THREE.Matrix4().makeTranslation(0.30, 1.51, -0.36));
  } else {   // fourrage : tas de paille qui déborde
    const b = new THREE.SphereGeometry(1, 18, 12), p = b.attributes.position, r = rng(5); for (let i = 0; i < p.count; i++) { const k = 1 + 0.13 * Math.sin(p.getX(i) * 7 + p.getZ(i) * 5) * Math.cos(p.getY(i) * 6 + p.getZ(i) * 3); p.setXYZ(i, p.getX(i) * k, Math.max(-0.3, p.getY(i) * k), p.getZ(i) * k); } b.scale(0.70, 0.62, 0.72); b.translate(0, 1.05, -0.2); b.computeVertexNormals(); const j = [C('#c2a25a'), C('#a98947'), C('#d2b670')]; t.g(b, (x, y, z, i) => j[Math.floor(i / 3) % 3]);
    for (let k = 0; k < 130; k++) { const a = r() * 6.28, h = r(), q = Math.sqrt(1 - h * h); t.box(Math.cos(a) * q * 0.70, 1.05 + h * 0.60, -0.2 + Math.sin(a) * q * 0.72, 0.012, 0.012, 0.28 + r() * 0.2, r() < 0.5 ? '#d6bd7c' : '#b08f4c', r() * 2 - 1, r() * 6.28, 0); }
    t.tube([[-0.62, 0.95, -0.25], [-0.55, 1.42, -0.25], [0, 1.69, -0.25], [0.55, 1.42, -0.25], [0.62, 0.95, -0.25]], 0.014, '#5e4a33', 14, 5);
  }
  return t.fin();
}
function roue() {   // roue à rayons, axe x, centre à l'origine
  const t = new Tas(), tr = new THREE.TorusGeometry(RAYON - 0.035, 0.035, 7, 26); tr.rotateY(Math.PI / 2); t.g(tr, '#3a3431'); const j = new THREE.TorusGeometry(RAYON - 0.075, 0.03, 6, 26); j.rotateY(Math.PI / 2); t.g(j, BOIS);
  for (let k = 0; k < 5; k++) t.box(0, 0, 0, 0.04, (RAYON - 0.07) * 2, 0.045, BOIS, k * Math.PI / 5); const m = new THREE.CylinderGeometry(0.075, 0.075, 0.16, 12); m.rotateZ(Math.PI / 2); return t.g(m, BOIS2).fin();
}
// bât du dromadaire : couverture qui épouse la bosse, ballots de chaque côté, tapis roulés ; repère de l'animal (échelle 1)
function bat(T) {
  const t = new Tas(), P = [], K = [], Z = [[-0.50, 1.79], [-0.40, 1.88], [-0.28, 2.0], [-0.14, 2.10], [0, 2.105], [0.14, 2.02], [0.26, 1.91], [0.36, 1.83]], S = [-1.5, -1, -0.72, -0.45, -0.2, 0, 0.2, 0.45, 0.72, 1, 1.5];
  const pt = ([z, h], s) => { const a = Math.min(1, Math.abs(s)) * Math.PI / 2, bas = Math.max(0, Math.abs(s) - 1) * 0.55; return [Math.sign(s) * 0.335 * Math.sin(a) ** 1.15, 1.42 + (h + 0.03 - 1.42) * Math.cos(a) - bas, z]; };
  for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < S.length - 1; j++) { const a = pt(Z[i], S[j]), b = pt(Z[i + 1], S[j]), c = pt(Z[i], S[j + 1]), d = pt(Z[i + 1], S[j + 1]); P.push(...a, ...b, ...c, ...b, ...d, ...c); for (let q = 0; q < 6; q++) K.push(T[(j === 0 || j === S.length - 2 ? 1 : i) % 3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const k3 = K.map(C); t.g(g, (x, y, z, i) => k3[i]);
  for (const x of [-1, 1]) { t.boule(x * 0.50, 1.40, -0.20, 0.17, 0.27, 0.25, '#a89268').boule(x * 0.49, 1.44, 0.20, 0.16, 0.23, 0.19, x > 0 ? '#7d6a4c' : '#93402f').tube([[x * 0.02, 2.13, -0.06], [x * 0.34, 1.75, -0.02], [x * 0.66, 1.42, 0.0], [x * 0.36, 1.10, 0.02], [0, 1.0, 0.03]], 0.012, '#4a3526', 14, 4); }
  t.rouleau(0, 1.97, -0.44, 0.13, 0.95, T).rouleau(0, 1.95, 0.36, 0.11, 0.85, [T[1], T[2], T[0]]);
  // licol
  return t.fin();
}
// khaïma : longues bandes tissées en poil de chèvre, basse derrière, relevée devant (+z)
function tente() {
  const t = new Tas(), X = 3.4, NX = 18, Zs = [-2.3, -1.9, -1.45, -1.0, -0.55, -0.12, 0.3, 0.75, 1.2, 1.62, 2.05], COL = ['#3a2c25', '#2f2420', '#46352b', '#8c6b47', '#2f2420', '#3a2c25', '#2f2420', '#8f3a2c', '#33271f', '#46352b'];
  const h = (x, z) => { const a = Math.abs(x) / X, f = z < 0 ? 2.05 - 1.95 * (-z / 2.3) ** 1.25 : 2.05 - 0.42 * (z / 2.05) ** 1.2, m = 0.16 * Math.cos(x / X * Math.PI * 3) ** 2 * (z > -1.6 ? 1 : 0.3); return Math.max(0.05, (f - 0.13 + m) * (1 - 0.80 * a ** 2.6)); };
  for (let j = 0; j < Zs.length - 1; j++) { const P = []; for (let i = 0; i < NX; i++) { const x0 = -X + 2 * X * i / NX, x1 = -X + 2 * X * (i + 1) / NX, a = [x0, h(x0, Zs[j]), Zs[j]], b = [x0, h(x0, Zs[j + 1]), Zs[j + 1]], c = [x1, h(x1, Zs[j]), Zs[j]], d = [x1, h(x1, Zs[j + 1]), Zs[j + 1]]; P.push(...a, ...b, ...c, ...b, ...d, ...c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); t.g(g, COL[j]); }
  for (const x of [-2.26, -0.01, 2.26]) { t.box(x, h(x, 2.0) / 2 - 0.25, 2.0, 0.055, h(x, 2.0) + 0.5, 0.055, BOIS); if (x) t.box(x * 0.5, 0.8, -0.1, 0.06, 2.2, 0.06, BOIS2); }
  for (const [x, z, u, v] of [[-3.4, 1.9, -4.6, 2.9], [3.4, 1.9, 4.6, 2.9], [-3.4, -0.2, -4.8, -0.2], [3.4, -0.2, 4.8, -0.2], [-2.26, 2.0, -2.6, 3.9], [2.26, 2.0, 2.6, 3.9], [-3.3, -2.2, -4.2, -3], [3.3, -2.2, 4.2, -3]]) { t.tube([[x, h(x, z), z], [(x + u) / 2, h(x, z) / 2 - 0.05, (z + v) / 2], [u, -0.1, v]], 0.012, '#b7a176', 4, 4); t.box(u, 0.05, v, 0.05, 0.35, 0.05, BOIS2); }
  // tapis, coussins, plateau de thé, foyer, jarres
  const T = TAPIS[0], B = [T[0], T[2], T[0], T[1], T[0], T[0], T[1], T[0], T[2], T[0]]; for (let k = 0; k < 10; k++) t.box(-1.8 + k * 0.4, 0.03, 0.5, 0.4, 0.09, 2.4, B[k]);
  t.rouleau(-1.7, 0.24, -0.7, 0.2, 1.1, TAPIS[1]).rouleau(1.5, 0.24, -0.75, 0.2, 1.3, TAPIS[2]); for (const [x, z, c] of [[-1.35, 1.0, '#a03a2c'], [1.25, 0.9, '#2d4a6e']]) { const g = new THREE.CylinderGeometry(0.27, 0.29, 0.42, 14); g.translate(x, 0.25, z); t.g(g, c); }
  const pl = new THREE.CylinderGeometry(0.30, 0.27, 0.03, 18); pl.translate(-0.05, 0.24, 1.05); t.g(pl, '#b89a55'); t.box(-0.05, 0.15, 1.05, 0.3, 0.16, 0.3, BOIS2); t.boule(-0.05, 0.35, 1.05, 0.075, 0.085, 0.075, '#c9ccd0').tube([[0.02, 0.33, 1.05], [0.09, 0.37, 1.05], [0.12, 0.43, 1.05]], 0.012, '#c9ccd0', 5, 5); for (const [x, z] of [[-0.2, 1.15], [0.1, 1.2], [-0.18, 0.93]]) t.box(x, 0.285, z, 0.035, 0.06, 0.035, '#7a9a6a');
  for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; t.boule(2.9 + Math.cos(a) * 0.34, 0.05, 3.1 + Math.sin(a) * 0.34, 0.12, 0.10, 0.10, k % 2 ? '#6f675d' : '#857b6e', 6); } t.box(2.9, 0.05, 3.1, 0.5, 0.07, 0.07, '#2a211c', 0, 0.5).box(2.9, 0.09, 3.1, 0.45, 0.06, 0.06, '#3a2c22', 0, 1.9);
  t.boule(-2.6, 0.26, 1.3, 0.22, 0.28, 0.22, '#a8562f').boule(-2.95, 0.20, 0.8, 0.17, 0.22, 0.17, '#96482a');
  return t.fin();
}
function corde() { const t = new Tas(), P = []; for (let k = 0; k <= 6; k++) { const u = k / 6; P.push([0, -4 * u * (1 - u), u]); } return t.tube(P, 0.035, '#5a4531', 8, 4).fin(); }   // z de 0 à 1, creux de 1 (aplati ensuite)

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), SC = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3();
export class Nomades {
  constructor(scene) { this.scene = scene; this.G = []; this.next = 0; this.on = false; this.enabled = true; this.r = rng(9191); this.vus = 0; this.camps = []; }
  clear() { for (const g of this.G) this.retirer(g); this.G = []; if (this.foule) this.foule.group.visible = false; }
  setRoute(route, terrain, towns) {
    this.clear(); this.route = route; this.T = terrain; this.towns = towns; const CAMPS = this.camps = []; setCamps(CAMPS); const la = (i) => route.lat0 - route.z[i] / 110540, lo = (i) => route.lon0 + route.x[i] / (Math.cos(route.lat0 * Math.PI / 180) * 111320);
    this.maroc = (s) => { const i = Math.min(route.n - 1, Math.max(0, Math.round(s / route.step))); return auMaroc(la(i), lo(i)); };
    this.on = false; if (NON) return; for (let i = 0; i < route.n && !this.on; i += 100) this.on = auMaroc(la(i), lo(i)); if (!this.on) return;
    const r = rng(Math.round(Math.abs(route.lat0 * 1e4)) + route.n); let s = 2200 + r() * 1800; while (s < route.length - 300) { let ok = null; for (let k = 0; k < 45 && !ok; k++, s += 40) if (s < route.length - 300) ok = this.placeCamp(s, r); if (ok) CAMPS.push(ok); s += 9000 + r() * 6000; }
  }
  reset(s) { this.clear(); this.next = s + 500 + this.r() * 900; }
  sol(x, z) { return this.drawn ? this.drawn(x, z) : this.T.sample(x, z).h; }
  // le point (x, z) convient-il ? hauteur du sol, ou null
  place(x, z, e, marge, dh) {
    const T = this.T, h = T.sample(x, z).h; if (h < 1 || Math.abs(h - e) > dh || !libre(this.route, T, x, z, marge) || inSight(x, z) || inRue(x, z, 1.5) || inRock(x, z)) return null;
    for (const L of this.route.poses?.values() || []) for (const p of L) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 4) return null; return h;
  }
  placeCamp(s, r) {
    const R = this.route; if (!this.maroc(s)) return null; const st = sampleAt(R, s), i = Math.round(s / R.step), rx = -Math.cos(st.head), rz = Math.sin(st.head); if (solEnneige(st.e) || st.e > 2300) return null;
    for (const sd of r() < 0.5 ? [1, -1] : [-1, 1]) {
      const l = demiChaussee(R, i) + 9.5, x = st.x + rx * sd * l, z = st.z + rz * sd * l; if (inTown(this.T, this.towns, s, x, z)) continue; let lo = 1e9, hi = -1e9, ok = true;
      for (let a = -5; a <= 5 && ok; a += 2.5) for (let b = -5; b <= 5; b += 2.5) { const h = this.place(x + a, z + b, st.e, 1.5, 2.2); if (h === null) { ok = false; break; } if (Math.abs(a) < 4 && Math.abs(b) < 4) { lo = Math.min(lo, h); hi = Math.max(hi, h); } }
      if (ok && hi - lo < 0.75) return { s, sd, x, z, y: (lo + hi) / 2, ry: Math.atan2(-rx * sd, -rz * sd) };   // l'ouverture regarde la route
    }
    return null;
  }
  // ---------- fabrication ----------
  init() {
    if (this.foule) return; this.foule = new Foule(this.scene, 8, ['berger', 'nomade']); this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    this.geo = { tapis: charrette(true), paille: charrette(false), roue: roue(), bat: TAPIS.map(bat), tente: tente(), corde: corde() };
  }
  // pendant le chargement : tout est prêt avant la première rencontre (pas d'à-coup) ; rend l'objet à compiler
  preparer() { if (!this.on || !this.enabled || !pietonsPrets()) return null; this.init(); return new THREE.Mesh(this.geo.roue, this.mat); }
  objet(g, geo, ombre = true) { const o = new THREE.Mesh(geo, this.mat); o.castShadow = ombre; o.receiveShadow = true; o.name = 'nomades'; this.scene.add(o); g.O.push(o); return o; }
  bete(g, kind, young = false) { const obj = makeAnimal(kind, young, false, 1 + Math.floor(this.r() * 97)); this.scene.add(obj); const a = { obj, kind }; g.A.push(a); return a; }
  humain(g, nom, clip) { const p = { nom, clip, seed: 0.03 + this.r() * 0.035, frame: this.r() * 24, taille: 0.96 + this.r() * 0.08, skin: PEAUX[Math.floor(this.r() * 3)], hair: C('#1b1410'), pos: new THREE.Vector3(), dir: 0, vu: true }, L = nom === 'berger' ? CHAMELIER : FEMME, c = L[Math.floor(this.r() * L.length)]; p.top = c[0]; p.bot = c[1]; g.P.push(p); return p; }
  retirer(g) { for (const o of g.O) this.scene.remove(o); for (const a of g.A) { this.scene.remove(a.obj); a.obj.userData.dispose?.(); } }
  // bas-côté praticable autour de s : [début, fin] en m du parcours, ou null
  basCote(s, sd, larg, demi) {
    const R = this.route, bon = (q) => {
      if (q < 20 || q > R.length - 20) return false; const st = sampleAt(R, q), i = Math.round(q / R.step), l = demiChaussee(R, i) + 0.45 + larg / 2, rx = -Math.cos(st.head) * sd, rz = Math.sin(st.head) * sd; if (R.br?.[i] || (R.clip && !Number.isNaN(R.clip[i])) || solEnneige(st.e)) return false;
      let a = null, b = null; for (const k of [-0.5, 0, 0.5]) { const x = st.x + rx * (l + k * larg), z = st.z + rz * (l + k * larg), h = this.place(x, z, st.e, 0.3, 1.6); if (h === null) return false; if (k < 0) a = h; else b = h; }
      return Math.abs(b - a) / larg < 0.3 && !inTown(this.T, this.towns, q, st.x + rx * l, st.z + rz * l);
    };
    if (!bon(s)) return null; let a = s, b = s; while (s - a < demi && bon(a - PAS)) a -= PAS; while (b - s < demi && bon(b + PAS)) b += PAS; return [a, b];
  }
  // un groupe qui marche ; rend false si l'endroit ne convient pas
  spawn(s) {
    const r = this.r, at = s + 130 + r() * 50; if (at > this.route.length - 80 || !this.maroc(at) || !animalsReady() || !pietonsPrets()) return false; this.init();
    if (this.camps.some(c => Math.abs(c.s - at) < 250) || this.autres?.(at)) return false;
    const type = this.force || (r() < 0.6 ? 'charrette' : 'caravane'), n = type === 'caravane' ? 2 + Math.floor(r() * 3) : 0, long = type === 'caravane' ? 5 + n * 3.9 : 4.5, larg = type === 'caravane' ? 1.3 : 1.7, bande = type === 'caravane' ? 2.9 : 3.0;   // bande : place vérifiée, avec la personne qui marche à côté
    let z = null, sd = 0; for (const c of r() < 0.5 ? [1, -1] : [-1, 1]) { const q = this.basCote(at, c, bande, 75); if (q && q[1] - q[0] > long + 18) { z = q; sd = c; break; } } if (!z) return false;
    // dans le sens du cycliste une fois sur deux, en marchant toujours vers le bout le plus long ; s = essieu ou guide, av = ce qui dépasse devant
    const dir = r() < 0.5 ? 1 : -1, av = type === 'charrette' ? 3.4 : 0.4, g = { type, sd, dir, larg, long, a: z[0] + (dir > 0 ? long - av : av), b: z[1] - (dir > 0 ? av : long - av), v: type === 'charrette' ? 1.25 : 1.1, va: 0, O: [], A: [], P: [], cri: true, l: larg / 2 + 0.45, tour: 0 }; g.s = dir > 0 ? g.a + (g.b - g.a) * 0.15 : g.b - (g.b - g.a) * 0.15;
    if (type === 'charrette') {
      g.char = this.objet(g, r() < 0.6 ? this.geo.tapis : this.geo.paille); g.roues = [-0.70, 0.70].map(x => { const o = this.objet(g, this.geo.roue); g.char.add(o); o.position.set(x, RAYON, 0); return o; }); this.bete(g, 'donkey'); g.assis = this.humain(g, 'berger', 'sit'); if (r() < 0.6) { g.pied = this.humain(g, 'nomade', 'walk'); g.cotePied = 1; }
    } else {
      g.guide = this.humain(g, 'berger', 'leash'); for (let k = 0; k < n; k++) { const a = this.bete(g, 'dromedary', k === n - 1 && n > 2 && r() < 0.5); if (a.obj.scale.x > 0.8) { const o = this.objet(g, this.geo.bat[Math.floor(r() * 3)]); this.scene.remove(o); a.obj.add(o); } a.corde = this.objet(g, this.geo.corde, false); } if (r() < 0.6) g.suit = this.humain(g, 'nomade', 'walk');
    }
    this.G.push(g); return true;
  }
  camper(c) {
    this.init(); const r = rng(Math.round(c.s)), g = { type: 'camp', s: c.s, c, O: [], A: [], P: [], cri: true }, sauve = this.r; this.r = r; const o = this.objet(g, this.geo.tente); o.position.set(c.x, c.y, c.z); o.rotation.y = c.ry;
    const loc = (x, z, out) => { V.set(x, 0, z).applyAxisAngle(Y, c.ry); out.x = c.x + V.x; out.z = c.z + V.z; return out; };
    const h1 = this.humain(g, 'berger', 'sit'), h2 = this.humain(g, 'nomade', 'talk'); loc(-1.35, 0.98, h1.pos); h1.pos.y = c.y + 0.01; h1.dir = c.ry + 0.55; loc(0.9, 2.5, h2.pos); h2.pos.y = null; h2.dir = c.ry - 0.4;
    for (const [k, x, z, ry, y] of [['dromedary', -6.2, 1.2, 0.9, 0], ['dromedary', -7.4, -1.6, 1.9, 0], ['donkey', 6.3, 0.2, -0.8, 0], ['goat', 5.0, 3.0, 2.2, 0], ['goat', 6.1, 2.4, -2.6, 0], ['goat', 5.4, 4.0, 0.3, 1]]) {
      const p = loc(x, z, {}), st = sampleAt(this.route, c.s); if (this.place(p.x, p.z, st.e, 1.6, 2.6) === null) continue; const a = this.bete(g, k, !!y); Object.assign(a, p, { dir: c.ry + ry }); a.obj.position.set(p.x, this.sol(p.x, p.z) - 0.03, p.z); a.obj.rotation.y = a.dir;
    }
    this.r = sauve; this.G.push(g);
  }
  // point du bas-côté : l = écart au bord de la chaussée ; rend le cap de la route
  lieu(s, sd, l, out) {
    const R = this.route, st = sampleAt(R, s), d = demiChaussee(R, Math.min(R.n - 1, Math.round(s / R.step))) + l; out.x = st.x - Math.cos(st.head) * sd * d; out.z = st.z + Math.sin(st.head) * sd * d; out.y = this.sol(out.x, out.z) - 0.02;
    if (l < BANK && !this.route.br?.[Math.round(s / R.step)]) { const h = st.e + 0.05, g = out.y - 0.1, k = l / BANK; if (h > g) out.y = Math.max(out.y, h - (h - g) * (k < 0.4 ? 0.85 * k : 0.34 + 1.1 * (k - 0.4))); }   // sur le talus de la route (gravel.js), pas dedans
    return st.head;
  }
  pose(o, s, sd, l, demi, dir) {   // objet posé sur ses appuis avant et arrière, penché comme le sol
    const A = V, B = W; this.lieu(s + demi * dir, sd, l, A); this.lieu(s - demi * dir, sd, l, B); const cap = Math.atan2(A.x - B.x, A.z - B.z), h = Math.hypot(A.x - B.x, A.z - B.z) || 1; o.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); o.rotation.set(-Math.max(-0.5, Math.min(0.5, Math.atan2(A.y - B.y, h))), cap, 0, 'YXZ'); return cap;
  }
  avance(g, dt) {
    const reste = g.dir > 0 ? g.b - g.s : g.s - g.a, but = reste < 0.05 ? 0 : g.v * Math.min(1, reste / 1.5 + 0.1); g.va += (but - g.va) * Math.min(1, dt * 2); if (reste < 0.05) g.va = 0; g.s += Math.min(Math.max(0, reste), g.va * dt) * g.dir;
    const v = g.va, marche = v > 0.15, pas = (p) => { const m = this.foule.M[p.nom]; p.frame = (p.frame + (marche ? v / m.pas / p.taille * 24 : 2.4) * dt) % 24; };
    if (g.type === 'charrette') {   // s = essieu
      const cs = g.s; this.pose(g.char, cs, g.sd, g.l, 0.9, g.dir); g.tour += v * dt / RAYON; for (const o of g.roues) o.rotation.x = g.tour;
      const a = g.A[0].obj; g.char.updateMatrixWorld(); V.set(0, 0, 2.05).applyMatrix4(g.char.matrixWorld); a.position.copy(V); this.lieu(cs + 2.05 * g.dir, g.sd, g.l, W); a.position.y = W.y; a.rotation.copy(g.char.rotation); a.userData.animate(dt, v, false);
      const p = g.assis; V.set(0.12, 0.385, 0.62).applyMatrix4(g.char.matrixWorld); p.pos.copy(V); p.dir = g.char.rotation.y; p.pente = g.char.rotation.x; p.frame = (p.frame + dt * 2.4) % 24;
      if (g.pied) { const q = g.pied; q.dir = this.lieu(cs + 1.2 * g.dir, g.sd, g.l + 1.25, q.pos) + (g.dir < 0 ? Math.PI : 0); q.clip = marche ? 'walk' : 'stand'; pas(q); }
    } else {
      const q = g.guide; q.dir = this.lieu(g.s, g.sd, g.l, q.pos) + (g.dir < 0 ? Math.PI : 0); q.clip = marche ? 'leash' : 'stand'; pas(q); let k = 0; W.copy(q.pos); W.y += 0.95; const av = W.clone();
      for (const a of g.A) {
        const ds = 3.1 + k * 3.9; this.pose(a.obj, g.s - ds * g.dir, g.sd, g.l + 0.12 * Math.sin(k * 2.3), 0.5, g.dir); a.obj.userData.animate(dt, v, false); a.obj.updateMatrixWorld(true);
        V.set(0, 1.98, 1.72).applyMatrix4(a.obj.matrixWorld); const c = a.corde; c.position.copy(V); W.copy(av).sub(V); const L = W.length(), u = c.matrix; SC.set(W.z, 0, -W.x).normalize().multiplyScalar(0.31); u.set(SC.x, 0, W.x, V.x, 0, 0.32, W.y, V.y, SC.z, 0, W.z, V.z, 0, 0, 0, 1); c.matrixAutoUpdate = false; c.visible = L < 6;
        av.set(0, 1.62, -0.75).applyMatrix4(a.obj.matrixWorld); k++;
      }
      if (g.suit) { const p = g.suit; p.dir = this.lieu(g.s - (4.4 + (g.A.length - 1) * 3.9 * 0.5) * g.dir, g.sd, g.l + 1.35, p.pos) + (g.dir < 0 ? Math.PI : 0); p.clip = marche ? 'walk' : 'stand'; pas(p); }
    }
  }
  update(dt, s, camera) {
    if (!this.on || !this.enabled) { if (this.G.length) this.clear(); return; }
    if (s > this.next && !this.sansMarche) this.next = s + (this.spawn(s) ? 2600 + this.r() * 3600 : 40);
    if (animalsReady() && pietonsPrets()) for (const c of this.camps) if (c.s - s < VUE + 60 && c.s - s > -60 && !this.G.some(g => g.c === c)) this.camper(c);
    this.G = this.G.filter(g => { if (g.s - s > -90 && g.s - s < VUE + 260) return true; this.retirer(g); return false; });
    if (!this.foule) return; const F = this.foule; F.group.visible = this.G.length > 0; if (!this.G.length) return; F.debut(); this.vus = 0; const cp = camera.position;
    for (const g of this.G) {
      if (g.cri && Math.abs(g.s - s) < 60) { g.cri = false; if (this.r() < 0.6) this.onNear?.(g.A[0]?.kind); }
      if (g.type !== 'camp') this.avance(g, dt); else for (const a of g.A) a.obj.userData.animate(dt, 0, true);
      for (const a of g.A) a.obj.userData.setLod(a.obj.position.distanceTo(cp));
      for (const p of g.P) {
        if (g.type === 'camp') { if (p.pos.y === null) p.pos.y = this.sol(p.pos.x, p.pos.z); p.frame = (p.frame + dt * (p.clip === 'talk' ? 4 : 2.4)) % 24; }
        const d = p.pos.distanceTo(cp); if (d > VUE) continue; this.vus++; Q.setFromAxisAngle(Y, p.dir); if (p.pente) Q.multiply(Q2.setFromAxisAngle(V.set(1, 0, 0), p.pente)); M.compose(p.pos, Q, SC.copy(S1).multiplyScalar(p.taille)); F.pose(p, M, d > PRES);
      }
    }
    F.fin();
  }
}
