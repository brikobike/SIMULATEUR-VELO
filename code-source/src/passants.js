// Passants des villes et villages (13.17, Patrick : « des passants sur les trottoirs avec poussette, chien, etc., à condition que
// cela ne ralentisse pas trop la fluidité »). Ils marchent sur les trottoirs (trottoirs.js), seuls, à deux, avec un enfant, une poussette
// ou un chien en laisse, bavardent, attendent le bus ou s'assoient sur les bancs. Jamais sur la chaussée, sauf pour traverser une rue voisine.
// Fluidité : silhouettes dessinées en « exemplaires » (pietons.js), légères au loin, rien derrière la caméra, nombre limité sur téléphone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Foule, pietonsPrets, MODELES, CLIP } from './pietons.js';
import { makeAnimal, animalsReady } from './animals.js';
import { HAUT } from './trottoirs.js';
import { surTalus } from './bord.js';
import { auMaroc } from './region.js';

const MOBILE = /Android|iPhone|iPad/i.test(navigator.userAgent), NON = new URLSearchParams(location.search).has('nopassants');
const NB = MOBILE ? 7 : 14, VUE = MOBILE ? 120 : 170, PRES = MOBILE ? 16 : 26, DERRIERE = 60, CHIENS = MOBILE ? 2 : 3;
const C = (h) => new THREE.Color(h), un = (L) => L[Math.floor(Math.random() * L.length)], rnd = (a, b) => a + Math.random() * (b - a);
const HAUTS = ['#24324a', '#8c2f2f', '#d8d3c6', '#3f5a45', '#6d7f94', '#b98a3e', '#1f2023', '#7b4c63', '#c9b79a', '#4a6b86', '#a9552f', '#e4e1da', '#5b5f3a', '#8f9296'].map(C);
const BAS = ['#26334a', '#1d2026', '#4d5560', '#8b7a5f', '#384a63', '#5e5347', '#2b2b2e', '#a3967d'].map(C);
const ROBES = ['#7a2d3c', '#2f4a63', '#c08a4a', '#406050', '#8d6c88', '#c9c1b0', '#b4553d'].map(C);
const PEAUX = ['#d9a886', '#c98f6b', '#e2b698', '#b97d58', '#8a5a3c', '#5c3a28'].map(C), CHEVEUX = ['#1b1410', '#2e1f15', '#4a3020', '#6d4a2c', '#a37b45', '#12100f'].map(C), GRIS = ['#b9b6b0', '#8e8b86', '#d6d3cd'].map(C);
const VIT = { homme: 1.35, femme: 1.28, robe: 1.22, papi: 0.85, mamie: 0.78, garcon: 1.1, fille: 1.1, mhomme: 1.25, mpapi: 0.85, berger: 1.05, nomade: 1.1, mfille: 1.05 };

// Maroc (Patrick, 2026-12-30 : « Oui vêtements locaux ») : djellabas, calottes, chèches et foulards, quelques jeunes en jean ; ni poussette ni chien en laisse.
// Couleurs : le vêtement (djellaba), puis le tissu de la tête (foulard, chèche, calotte)
const LOCAUX = ['mhomme', 'mpapi', 'berger', 'nomade', 'mfille', 'garcon', 'homme'];
const DJEL = ['#c9b796', '#8a6f52', '#6b7280', '#e0d8c6', '#4b4038', '#7a705f', '#3d4a5c', '#a48a66', '#5b5648'].map(C), ROBEF = ['#7a2d3c', '#1f3f6a', '#a8763c', '#44604a', '#6a3a5c', '#5c4a3e', '#b08a7a', '#2f6a6a'].map(C), FOUL = ['#e0d4c0', '#1f2f55', '#b0702c', '#5a2440', '#a83a30', '#d8c9c4', '#8c6a4a', '#7f8f6a'].map(C), CALOT = ['#ece6d8', '#e4dcc8', '#7c2a26', '#2b2b2e', '#d8cfb8'].map(C), PEAUM = ['#a9785a', '#b98662', '#8f6144', '#c0906c'].map(C);
const adulteM = () => un(['mhomme', 'mhomme', 'mpapi', 'berger', 'nomade', 'nomade', 'nomade', 'homme']);
function habitM(nom) { const f = nom === 'nomade' || nom === 'mfille', d = f || nom === 'mhomme' || nom === 'mpapi' || nom === 'berger'; return { nom, seed: 0.03 + Math.random() * 0.035, top: un(f ? ROBEF : d ? DJEL : HAUTS), bot: f ? un(FOUL) : d ? un(CALOT) : un(BAS), skin: un(PEAUM), hair: CHEVEUX[Math.random() < 0.7 ? 0 : 5], frame: Math.random() * 24, vf: rnd(0.93, 1.07), taille: rnd(0.96, 1.04) }; }   // seed : tissu uni (jamais de marinière)
function habit(nom) { const vieux = nom === 'papi' || nom === 'mamie'; return { nom, seed: Math.random(), top: un(HAUTS), bot: nom === 'robe' ? un(ROBES) : un(BAS), skin: Math.random() < 0.75 ? un(PEAUX.slice(0, 3)) : un(PEAUX), hair: vieux ? un(GRIS) : un(CHEVEUX), frame: Math.random() * 24, vf: rnd(0.93, 1.07), taille: rnd(0.96, 1.04) }; }
const adulte = () => un(['homme', 'homme', 'femme', 'femme', 'robe', 'robe', 'papi', 'mamie']), jeune = () => un(['homme', 'femme', 'robe']);

// poussette : repère de la personne qui pousse (avant = +z) ; poignée en (0, hy, hz)
function poussette(hy, hz) {
  const L = [], P = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3), k = C(c); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g); };
  const T = (p, r, c, s = 8) => P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q))), s, r, 6), c), N = '#1a1b1e', Z = hz + 0.52, tissu = '#ffffff';
  for (const x of [-0.23, 0.23]) { T([[x, hy, hz + 0.02], [x, 0.62, Z - 0.22], [x, 0.17, Z + 0.34]], 0.013, '#7c8085'); T([[x, 0.60, Z - 0.16], [x, 0.36, Z - 0.16], [x, 0.13, Z - 0.24]], 0.012, '#7c8085'); }
  T([[-0.23, hy, hz + 0.02], [-0.21, hy + 0.012, hz], [0.21, hy + 0.012, hz], [0.23, hy, hz + 0.02]], 0.018, N, 12); T([[-0.24, 0.13, Z - 0.24], [0.24, 0.13, Z - 0.24]], 0.01, '#7c8085', 2); T([[-0.23, 0.30, Z + 0.10], [0.23, 0.30, Z + 0.10]], 0.01, '#7c8085', 2);
  for (const [x, z, r] of [[-0.25, Z - 0.24, 0.13], [0.25, Z - 0.24, 0.13], [-0.23, Z + 0.36, 0.10], [0.23, Z + 0.36, 0.10]]) { const g = new THREE.TorusGeometry(r - 0.02, 0.02, 6, 18); g.rotateY(Math.PI / 2); g.translate(x, r, z); P(g, '#121214'); const d = new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.03, 10); d.rotateZ(Math.PI / 2); d.translate(x, r, z); P(d, '#a9adb0'); for (let k = 0; k < 3; k++) { const b = new THREE.BoxGeometry(0.01, r * 1.8, 0.012); b.rotateX(k * Math.PI / 3); b.translate(x, r, z); P(b, '#a9adb0'); } }
  // nacelle, capote, couverture, bébé, panier
  const n = new THREE.SphereGeometry(1, 16, 8, 0, 2 * Math.PI, Math.PI / 2, Math.PI / 2); n.scale(0.21, 0.24, 0.42); n.translate(0, 0.72, Z + 0.02); P(n, tissu);
  const cap = new THREE.SphereGeometry(1, 16, 10, 0, 2 * Math.PI, 0, Math.PI / 2), q = cap.attributes.position; for (let i = 0; i < q.count; i++) if (q.getZ(i) > 0.05) q.setZ(i, 0.05); cap.scale(0.215, 0.30, 0.43); cap.translate(0, 0.72, Z); cap.computeVertexNormals(); P(cap, tissu);
  const cv = new THREE.SphereGeometry(1, 14, 7, 0, 2 * Math.PI, 0, Math.PI / 2); cv.scale(0.185, 0.09, 0.22); cv.translate(0, 0.715, Z + 0.19); P(cv, '#d9d2c4'); const t = new THREE.SphereGeometry(0.075, 12, 9); t.translate(0, 0.79, Z + 0.03); P(t, '#dcae90'); const bo = new THREE.SphereGeometry(0.08, 12, 6, 0, 6.3, 0, 1.5); bo.rotateX(-0.5); bo.translate(0, 0.795, Z + 0.022); P(bo, '#f0ece2');
  const pa = new THREE.BoxGeometry(0.36, 0.12, 0.34); pa.translate(0, 0.28, Z - 0.02); P(pa, N);
  const g = mergeGeometries(L); L.forEach(o => o.dispose()); return g;
}
const POUSS = ['#2f3f58', '#7c2f35', '#4d5a4a', '#33343a', '#8a7350'].map(C);
function laisse() {   // x de 0 à 1, y = -1 au plus bas
  const p = [], n = 12; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, f = (t) => -4 * t * (1 - t); for (const [dy, dz] of [[0, 1], [0.05, 0]]) { const A = [a, f(a) - dy, -dz], B = [b, f(b) - dy, -dz], D = [b, f(b) + dy, dz], E = [a, f(a) + dy, dz]; p.push(...A, ...B, ...D, ...A, ...D, ...E); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); const k = C('#7d1f1c'); g.setAttribute('color', new THREE.Float32BufferAttribute(p.map((_, i) => [k.r, k.g, k.b][i % 3]), 3)); return g;
}

const sampleE = (r, s) => { const f = Math.max(0, Math.min(r.n - 1.001, s / r.step)), i = Math.floor(f); return r.e[i] + (r.e[i + 1] - r.e[i]) * (f - i); };
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), VA = new THREE.Vector3(), VB = new THREE.Vector3(), SC = new THREE.Vector3(), FR = new THREE.Frustum(), SP = new THREE.Sphere(new THREE.Vector3(), 1.6);
export class Passants {
  constructor(scene, trottoirs) { this.scene = scene; this.T = trottoirs; this.G = []; this.enabled = true; this.foule = null; this.chiens = []; this.t = 0; this.plein = false; this.vus = 0; }
  setRoute(route) {
    this.route = route; this.vider(); const m = !!route && auMaroc(route.lat0, route.lon0); if (m === !!this.maroc) return; this.maroc = m;
    if (this.foule) { this.chauffe = null; if (this.essai) this.scene.remove(this.essai); this.foule.libere(); for (const o of [this.pous, this.lais, this.tel]) { o.geometry.dispose(); o.dispose(); } this.pous.material.dispose(); this.foule = null; }   // autres habitants
  }
  vider() { for (const g of this.G) this.rendre(g); this.G = []; this.plein = false; this.t = 0; }   // t = 0 : nombre recompté tout de suite (sinon celui d'avant les trottoirs, zéro, restait au départ)
  reset() { this.vider(); }
  init() {
    this.foule = new Foule(this.scene, 40, this.maroc ? LOCAUX : MODELES); const F = this.foule.M, inst = (g, m, n, ombre) => { const o = new THREE.InstancedMesh(g, m, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = ombre; this.foule.group.add(o); return o; };
    const m = this.ref = (F.femme || F.nomade).main[1]; this.pous = inst(poussette(m.y, m.z), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 8, true); this.pous.name = 'poussette';
    this.lais = inst(laisse(), this.pous.material, 4, false); this.lais.name = 'laisse';
    const tg = new THREE.BoxGeometry(0.075, 0.15, 0.011).toNonIndexed(); tg.rotateX(-0.75); tg.translate(0.01, 0.05, 0.035); tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(tg.attributes.position.count * 3).fill(0.02), 3)); this.tel = inst(tg, this.pous.material, 8, false); this.tel.name = 'téléphone';
  }
  // pendant le chargement : tout est fabriqué et dessiné une fois (image cachée), pour que le premier passant ne fasse pas d'à-coup
  prepare() {
    if (NON || !this.enabled || !this.route?.trottoirs || !pietonsPrets()) return; if (!this.foule) this.init();
    const m = this.T.mats(); if (!this.essai) { const g = new THREE.BoxGeometry(0.2, 0.2, 0.2); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); this.essai = new THREE.Group(); for (const k in m) { const o = new THREE.Mesh(g, m[k]); o.frustumCulled = false; o.castShadow = k === 'meuble'; o.receiveShadow = k !== 'vitre'; this.essai.add(o); } }
    while (this.chiens.length < CHIENS && animalsReady()) { if (!this.chien()) break; } for (const c of this.chiens) c.libre = true;
    this.scene.add(this.essai); this.chauffe = { P: (this.maroc ? LOCAUX : MODELES).map(n => { const p = this.maroc ? habitM(n) : habit(n); p.clip = 'walk'; return p; }) }; this.vider();
  }
  aCompiler() { return this.chauffe ? [this.foule.group, this.essai, ...this.chiens.slice(0, 1).map(c => c.obj)] : []; }
  pret() { if (!this.chauffe) return; this.chauffe = null; this.scene.remove(this.essai); for (const c of this.chiens) c.obj.visible = false; }
  montre(camera) {   // devant la caméra, dans les deux niveaux de détail
    const F = this.foule; F.group.visible = true; F.debut(); camera.getWorldDirection(V); VA.copy(camera.position).addScaledVector(V, 40); Q.identity(); M.compose(VA, Q, SC.setScalar(1)); for (const p of this.chauffe.P) { F.pose(p, M, false); F.pose(p, M, true); } F.fin();
    for (const o of [this.pous, this.lais, this.tel]) { o.count = 1; o.visible = true; o.setMatrixAt(0, M); o.instanceMatrix.needsUpdate = true; } this.pous.setColorAt(0, POUSS[0]); this.essai.position.copy(VA); this.chiens.forEach((c, i) => { c.obj.visible = true; c.obj.position.copy(VA); c.obj.userData.setLod(i ? 0 : 99); });
  }
  rendre(g) { if (g.chien) { g.chien.libre = true; g.chien.obj.visible = false; g.chien = null; } }
  chien() { let c = this.chiens.find(o => o.libre); if (!c && this.chiens.length < CHIENS && animalsReady()) { c = { obj: makeAnimal('dog', false, false, this.chiens.length * 2 + 1 + Math.floor(Math.random() * 5)) }; this.scene.add(c.obj); this.chiens.push(c); } if (c) c.libre = false; return c; }

  // ---------- la route ----------
  bord(i, sd) { const T = this.T; return !T.largeur(i, sd) ? 0.06 : T.largeur(i - 1, sd) && T.largeur(i + 1, sd) ? HAUT : 0.075; }
  lieu(s, sd, l, out) {   // l : écart au bord de la chaussée ; rend x, y, z et le cap de la route
    const r = this.route, f = Math.max(0, Math.min(r.n - 1.001, s / r.step)), i = Math.floor(f), t = f - i; let d = r.head[i + 1] - r.head[i]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    const h = r.head[i] + d * t, L = this.T.demi(i) + l, nu = this.T.nu(s), m = (A) => A[i] + (A[i + 1] - A[i]) * t; out.set(m(r.x) - Math.cos(h) * sd * L, m(r.e) + this.bord(i, sd) * (1 - t) + this.bord(i + 1, sd) * t - this.T.creux(s, l, 2.4), m(r.z) + Math.sin(h) * sd * L);
    if (nu) { const T = this.T.terrain, y = this.drawn ? this.drawn(out.x, out.z) : T.sample(out.x, out.z).h; out.y = r.br?.[i] ? m(r.e) + 0.06 : surTalus(m(r.e), y - 0.02, l); }   // Maroc : bas-côté en terre
    return h;
  }
  part(s0, s1) { let n = 0, k = 0, p = this.route.step; for (let i = Math.max(0, Math.floor(s0 / p)); i * p < s1; i += 2) { k += 2; for (const d of [1, -1]) if (this.T.fin.get(i * 2 + (d > 0))) n++; } return k ? n / k : 0; }

  // ---------- qui, où ----------
  naitre(r0, r1) {   // r0, r1 : m devant le cycliste
    const a0 = this.s + this.sens * r0, a1 = this.s + this.sens * r1, s0 = Math.min(a0, a1), s1 = Math.max(a0, a1);
    const T = this.T, M = this.maroc, habit1 = M ? habitM : habit, adulte1 = M ? adulteM : adulte, sd = Math.random() < 0.5 ? 1 : -1, s = rnd(s0, s1); if (!T.meubles.has(Math.floor(s / (30 * this.route.step)))) return null;   // trottoir pas encore construit
    const w = T.large(s, sd); if (!w || s < 5 || s > this.route.length - 20) return null;
    const u = Math.random(), c = Math.floor(s / (30 * this.route.step)), pris = (o) => this.G.some(g => g.meuble === o), libre = (d) => !this.G.some(g => g.sd === sd && Math.abs(g.s - s) < d);
    if (u < 0.2) {   // assis sur un banc, ou à l'arrêt de bus
      const L = T.faits(c).filter(o => (o.type === 'banc' || o.type === 'abri') && o.s > s0 && o.s < s1 && !pris(o)); if (!L.length) return null; const o = un(L), G = { type: 'fixe', s: o.s, sd: o.sd, meuble: o, P: [] };
      const mettre = (x, z, clip, tourne = 0, nom = adulte1()) => { const p = habit1(nom); p.clip = clip; V.set(x, 0, z).applyAxisAngle(UP, o.ry); p.pos = new THREE.Vector3(o.x + V.x, o.y, o.z + V.z); p.dir = o.ry + tourne; G.P.push(p); };
      if (o.type === 'banc') { const k = Math.random(); mettre(k < 0.5 ? -0.42 : 0.4, -0.02, 'sit', 0.08); if (Math.random() < 0.45) mettre(k < 0.5 ? 0.42 : -0.4, -0.02, 'sit', -0.1); }
      else { if (Math.random() < 0.7) mettre(-0.9, -0.33, 'sit'); mettre(rnd(0.5, 1.1), 0.02, un(['stand', 'phone']), rnd(-0.5, 0.5)); if (Math.random() < 0.4) mettre(-2.0, -0.3, 'phone', rnd(-0.4, 0.4), M ? 'homme' : jeune()); }
      return G;
    }
    if (u < 0.32) {   // deux personnes qui bavardent, contre le mur
      if (w < 2.3 || !libre(6) || T.faits(c).some(o => o.sd === sd && Math.abs(o.s - s) < 2.5 + o.long) || Math.abs(s / 32 - Math.round(s / 32)) * 32 < 1.5) return null;
      const G = { type: 'fixe', s, sd, P: [] }; for (const k of [-1, 1]) { const p = habit1(adulte1()); p.clip = k < 0 ? 'talk' : un(['talk', 'stand']); p.pos = new THREE.Vector3(); const h = this.lieu(s + k * 0.5, sd, w - 0.38, p.pos); p.dir = h + (k < 0 ? 0 : Math.PI) + rnd(-0.2, 0.2); G.P.push(p); } return G;
    }
    if (!libre(5)) return null; const G = { type: 'marche', s, sd, dir: Math.random() < 0.5 ? 1 : -1, P: [], glisse: 0 }, k = Math.random();
    const add = (nom, a, b, clip = 'walk') => { const p = habit1(nom); p.clip = clip; p.a = a; p.b = b; p.l = null; G.P.push(p); return p; };   // a : devant (m), b : rang (0 côté chaussée, 1 côté mur)
    if (M) {
      if (k < 0.3) { const f = Math.random() < 0.7; add(f ? 'nomade' : 'mhomme', 0, w > 1.6 ? 0 : 0.5); add(un(['garcon', 'mfille']), w > 1.6 ? 0.05 : -0.8, w > 1.6 ? 1 : 0.5); if (Math.random() < 0.35) add(un(['garcon', 'mfille']), -0.9, 0.7); }
      else if (k < 0.55 && w > 1.7) { const f = Math.random() < 0.5; add(f ? 'nomade' : un(['mhomme', 'berger']), 0, 0); add(f ? 'nomade' : un(['mpapi', 'mhomme', 'homme']), 0.06, 1); }
      else add(adulte1(), 0, 0.5);
    }
    else if (k < 0.17) { add(un(['femme', 'robe', 'femme', 'homme']), 0, 0.5, 'push'); G.pous = un(POUSS); if (Math.random() < 0.3 && w > 2) { G.P[0].b = 0; add('homme', 0, 1); } }
    else if (k < 0.36 && (G.chien = this.chien())) { add(un(['homme', 'femme', 'papi', 'robe']), 0, 0.5, 'leash'); }
    else if (k < 0.52) { const p = Math.random() < 0.5; add(p ? 'homme' : un(['femme', 'robe']), 0, w > 1.6 ? 0 : 0.5); add(un(['garcon', 'fille']), w > 1.6 ? 0.05 : -0.8, w > 1.6 ? 1 : 0.5); if (p && Math.random() < 0.3) add(un(['garcon', 'fille']), -0.9, 0.7); }
    else if (k < 0.74 && w > 1.7) { const vieux = Math.random() < 0.35; add(vieux ? 'papi' : 'homme', 0, 0); add(vieux ? 'mamie' : jeune(), 0.06, 1); }
    else add(adulte(), 0, 0.5);
    G.v = Math.min(...G.P.map(p => VIT[p.nom] * p.vf)); if (G.pous || G.chien) G.v = Math.min(G.v, 1.2); return G;
  }

  // ---------- à chaque image ----------
  update(dt, sr, camera, { night = 0, rain = 0, winter = 0, velos = [] } = {}) {
    if (this.chauffe) return this.montre(camera);
    const T = this.T, r = this.route; if (NON || !this.enabled || !r?.trottoirs || !pietonsPrets()) { if (this.G.length) this.vider(); if (this.foule?.group.visible) this.foule.group.visible = false; this.vus = 0; return; }
    const q = T.canon(sr), s = q.s, e = q.sens, but = s + e * (VUE + 90); if (e !== this.sens || Math.abs(s - this.s) > 400) this.plein = false; this.s = s; this.sens = e; this.velos = velos.map(o => ({ s: o.s === sr ? s : T.canon2(o.s), v: o.v, me: !!o.me }));
    // rien du tout loin des villages : ni calcul ni dessin
    if (!this.G.length && !T.zone(s) && !T.zone(but) && !T.zone(s + e * 130)) { if (this.foule) this.foule.group.visible = false; this.vus = 0; return; }
    if (!this.foule) this.init(); this.foule.group.visible = true; dt = Math.min(dt, 0.1); this.hiver = winter > 0.45;
    for (let i = this.G.length - 1; i >= 0; i--) { const g = this.G[i]; const d = (g.s - s) * e; if (d < -DERRIERE || d > VUE + 150) { this.rendre(g); this.G.splice(i, 1); } }
    if ((this.t -= dt || 0.016) <= 0) {
      this.t = 0.4; const z = T.zone(s + e * 100) || T.zone(but) || T.zone(s);
      this.cible = z ? Math.round(NB * ({ 1: 1.4, 2: 1, 3: 0.65, 4: 0.4 }[z.imp] || 0.5) * Math.min(1, this.part(Math.min(s - e * 40, but), Math.max(s - e * 40, but)) * 1.7) * (night > 0.5 ? 0.4 : 1) * (rain ? 0.5 : 1)) : 0;
    }
    if (!this.plein) { this.plein = true; for (let k = 0; k < 160 && this.G.length < this.cible; k++) { const g = this.naitre(-25, VUE + 90); if (g) this.G.push(g); } }
    else if (this.G.length < this.cible) { const g = this.naitre(VUE, VUE + 90); if (g) this.G.push(g); }
    for (const g of this.G) if (g.type === 'marche') this.marche(g, dt);
    this.dessine(dt, camera);
  }
  // aucun cycliste (nous, les copains, les cyclistes virtuels) à moins de 10 s ni de 60 m avant le passage, quel que soit son sens
  voieLibre(s, sec = 10, m = 60) { return !this.velos.some(o => { const d = Math.abs(o.s - s); return d < 6 || d < Math.max(m, Math.abs(o.v) * sec); }); }
  traverse(g, dt) {
    const T = this.T, q = g.trav, H = T.demi(Math.floor(q.s / this.route.step)), total = 2 * H + 0.84, fin = total + (g.P.length - 1) * 0.6; q.t += dt; let v = 0;
    if (!q.va) { if (q.t > 0.8 && this.voieLibre(q.s)) q.va = 1; else if (q.t > 9) { g.trav = null; g.pcVu = q.s; for (const p of g.P) { p.av *= g.dir; p.clip = p.clip0; } return; } }   // pas de place : ils continuent leur chemin
    if (q.va) { v = Math.max(1.25, g.v) * (this.voieLibre(q.s, 5, 25) ? 1 : 1.7); q.u = Math.min(fin, q.u + v * dt); }
    const k = 1 - Math.exp(-dt * 2.5), cap = g.sd * Math.PI / 2;
    g.P.forEach((p, i) => {
      p.l += (0.42 - p.l) * k; const recul = i * 0.6, u = Math.max(0, Math.min(total, q.u - recul)); let d = cap - p.cap; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; p.cap += Math.max(-3.5 * dt, Math.min(3.5 * dt, d));
      const a = (i - (g.P.length - 1) / 2) * 0.62; p.av += (a - p.av) * k; const h = this.lieu(q.s + (g.s - q.s) + p.av, g.sd, p.l, p.pos), l = p.l - u, y = this.lieu(g.s + p.av, l > -H ? g.sd : -g.sd, 0.42, V), haut = V.y, ax = Math.abs(l + H) - H, f = Math.max(0, Math.min(1, ax / 0.25 + 0.5));
      const e = sampleE(this.route, g.s + p.av) + 0.066; p.pos.x += Math.cos(h) * g.sd * u; p.pos.z -= Math.sin(h) * g.sd * u; p.pos.y = e + (haut - e) * f; p.dir = h + p.cap;
      if (u > 0 && u < total) { p.clip = p.clip0; p.frame = (p.frame + v / this.foule.M[p.nom].pas / p.taille * 24 * dt) % 24; } else if (p.clip0 === 'walk') { p.clip = 'stand'; p.frame = (p.frame + dt * 2.4) % 24; }
    });
    g.s += (q.s - g.s) * k; g.va = v;
    if (q.u >= fin) { g.sd = -g.sd; g.dir = Math.random() < 0.5 ? 1 : -1; for (const p of g.P) { p.l = 0.42; p.av *= g.dir; } g.trav = null; g.pcVu = q.s; g.traversees = (g.traversees || 0) + 1; }
    if (!g.trav) for (const p of g.P) p.clip = p.clip0;
  }
  marche(g, dt) {
    if (g.trav) return this.traverse(g, dt);
    const T = this.T; let v = g.v;
    // passage clouté : certains traversent (pas les chiens en laisse, ni quand un cycliste approche)
    const pc = T.pcs.get(Math.floor(g.s / (30 * this.route.step))); if (!pc || Math.abs(pc.s - g.s) > 6) g.pcVu = null;
    else if (g.pcVu !== pc.s && Math.abs(pc.s - g.s) < 0.6 && g.P[0].l != null) { g.pcVu = pc.s; if (!g.chien && Math.random() < 0.45 && !this.G.some(o => o !== g && o.trav && o.trav.s === pc.s)) { g.trav = { s: pc.s, t: 0, u: 0, va: 0 }; for (const p of g.P) { p.clip0 = p.clip; p.av *= g.dir; } return this.traverse(g, dt); } }
    // bout du trottoir : on traverse la rue s'il continue juste après, sinon demi-tour
    const av = g.s + g.dir * 1.6; if (!T.large(av, g.sd) && T.large(g.s, g.sd)) { let ok = 0; for (let k = 2; k <= 17 && !ok; k++) if (T.large(g.s + g.dir * k, g.sd)) ok = k; if (!ok || !T.rueSeule(g.s, g.s + g.dir * ok, g.sd)) { g.dir = -g.dir; for (const p of g.P) p.av = -p.av; } }
    let file = 0, rang = null; for (const o of this.G) if (o !== g && o.sd === g.sd && o.type === 'marche' && !o.trav) { const d = (o.s - g.s) * g.dir; if (o.dir === g.dir) { if (d > 0 && d < 3 && o.v < v) v = o.v; if (Math.abs(d) < 1.8 && (d > 0 || (d === 0 && g.v < o.v))) v *= 0.55; } else if (d > -2.2 && d < 6) { file = 1; rang = g.dir > 0 ? 0 : 1; } }
    const c = Math.floor(g.s / (30 * this.route.step)); let serre = 0; for (const o of T.faits(c)) if (o.type === 'abri' && o.sd === g.sd && Math.abs(o.s - g.s) < 4) serre = 1; for (const q of T.obstacles || []) if (Math.abs(q - g.s) < 2.5) serre = 1; if (Math.abs(g.s / 32 - Math.round(g.s / 32)) * 32 < 2) serre = 1; const nu = T.nu(g.s); if (nu) serre = 0;   // lampadaires tous les 32 m
   
    g.s += v * g.dir * dt; const w = T.large(g.s, g.sd) || g.w || 2; g.w = w; const l0 = nu ? 0.75 : 0.42, l1 = Math.max(l0, Math.min(w - 0.32, nu ? 1.6 : serre ? 0.74 : 1.02)), et = serre || w < 1.6;
    g.P.forEach((p, i) => {
      const seul = file || (et && g.P.length > 1), b = file ? rang : seul ? 0.4 : p.b, l = l0 + (l1 - l0) * b, a = seul ? -i * 0.85 : p.a; const k = 1 - Math.exp(-dt * 1.8);
      if (p.l === null) { p.l = l; p.av = a; p.cap = g.dir > 0 ? 0 : Math.PI; } else { p.l += (l - p.l) * k; p.av += (a - p.av) * k; const c0 = g.dir > 0 ? 0 : Math.PI, d = Math.atan2(Math.sin(c0 - p.cap), Math.cos(c0 - p.cap)); p.cap += Math.max(-3 * dt, Math.min(3 * dt, d)); }
      p.pos ||= new THREE.Vector3(); p.dir = this.lieu(g.s + p.av * g.dir, g.sd, p.l, p.pos) + p.cap; p.frame = (p.frame + v / this.foule.M[p.nom].pas / p.taille * 24 * dt) % 24;
    });
    g.va = v;
  }
  dessine(dt, camera) {
    const F = this.foule; camera.updateMatrixWorld(); M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FR.setFromProjectionMatrix(M); F.debut(); let np = 0, nl = 0, nt = 0, vus = 0; const cp = camera.position;
    for (const g of this.G) {
      if (g.chien) g.chien.obj.visible = false;
      for (const p of g.P) {
        const d = p.pos.distanceTo(cp); if (g.type === 'fixe') p.frame = (p.frame + dt * (p.clip === 'talk' ? 4 : 2.4)) % 24; if (d > VUE) continue;
        SP.center.copy(p.pos); SP.center.y += 0.9; SP.radius = g.pous || g.chien ? 2.6 : 1.6; if (!FR.intersectsSphere(SP)) continue; vus++; p.hiver = this.hiver;
        Q.setFromAxisAngle(UP, p.dir); M.compose(p.pos, Q, SC.setScalar(p.taille)); F.pose(p, M, d > PRES);
        if (p.clip === 'phone' && d < 40 && nt < 8) { V.copy(F.M[p.nom].hd[CLIP.phone]); M2.makeTranslation(V.x, V.y, V.z).premultiply(M); this.tel.setMatrixAt(nt++, M2); }
        if (p.clip === 'push' && np < 8) {   // la poignée de la poussette suit la hauteur des mains de chacun
          const a = this.ref, b = F.M[p.nom].main[1]; V.set(0, 0, b.z * p.taille - a.z).applyQuaternion(Q); M2.compose(V.add(p.pos), Q, SC.set(1, b.y * p.taille / a.y, 1)); this.pous.setMatrixAt(np, M2); this.pous.setColorAt(np++, g.pous);
        }
        if (p.clip === 'leash' && g.chien && d < 110) {
          const o = g.chien.obj, h = this.lieu(g.s + g.dir * 1.0, g.sd, p.l + (p.l > 0.7 ? -0.35 : 0.35), VB); o.visible = true; o.position.copy(VB); o.rotation.y = h + p.cap; o.userData.setLod(d); o.userData.animate(dt, dt ? g.va : 0, false);
          if (d < 60) { VA.copy(F.M[p.nom].hd[2]).applyMatrix4(M); V.set(0, 0.50, 0.20).applyAxisAngle(UP, o.rotation.y).multiplyScalar(o.scale.x).add(VB); V.sub(VA); SC.set(V.z, 0, -V.x).normalize().multiplyScalar(0.007); M2.set(V.x, 0, SC.x, VA.x, V.y, 0.22, 0, VA.y, V.z, 0, SC.z, VA.z, 0, 0, 0, 1); this.lais.setMatrixAt(nl++, M2); }
        }
      }
    }
    F.fin(); this.vus = vus; for (const [o, n] of [[this.pous, np], [this.lais, nl], [this.tel, nt]]) { o.count = n; o.visible = n > 0; if (n) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } }
  }
}
