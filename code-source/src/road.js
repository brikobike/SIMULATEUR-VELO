// Route (ruban d'asphalte) construite par tronçons le long du parcours
import * as THREE from 'three';
import { dUnBloc, avance } from './etale.js';
import { asphalt, gravel, trackTex, ASPHALT_VARIANTS } from './textures.js';
import { natural, trackGeometry, trackMaterial, reliefAt, rutPos, BASE, WORN, MONT, texturesMontagne, adoucir } from './gravel.js';
import { SEASON_U, SEA_GLSL, SNOW_EDGE } from './season.js';
import { demiRoute } from './montagne.js';
import { libre } from './bord.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const OLD_OVERLAP = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldoverlap');   // essais : passages superposés d'avant la 11.34
const OLD_EDGES = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldedges');   // essais : bords d'avant la 11.30

// balise de bord de route (blanche à bande noire et catadioptre orange)
function baliseGeo() {
  const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const body = paint(new THREE.CylinderGeometry(0.055, 0.07, 1.0, 8).translate(0, 0.5, 0), 0xf0efe9);
  const band = paint(new THREE.CylinderGeometry(0.058, 0.06, 0.25, 8).translate(0, 0.78, 0), 0x151515);
  const refl = paint(new THREE.BoxGeometry(0.05, 0.1, 0.13).translate(0, 0.78, 0), 0xff8a1c);
  return mergeGeometries([body, band, refl]);
}
const BALISE = baliseGeo(), BALISE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });

// neige sur les bords de la chaussée peinte (season.js) ; sans neige, image inchangée
function bordNeige(m) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SEASON_U);
    sh.vertexShader = 'varying vec3 vSnW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vSnW;\n' + SEA_GLSL + SNOW_EDGE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float sn = seaSnow(vSnW, 0.0); if (sn > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, SEA_SNOW, sn * seaEdge(vSnW.xz, min(vMapUv.x, 1.0 - vMapUv.x) * ${(2 * ROAD_HALF).toFixed(1)} - 0.2)); }`);
  };
  m.customProgramCacheKey = () => 'routeneige';
  return m;
}
export const ROAD_HALF = 3.2;   // demi-largeur de chaussée (m)
const SHOULDER = 0.9;
const OLD_SHOULDER = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldshoulder');   // essais : accotement en gravier marron
const BANK_W = 1.5;             // m : petit talus entre l'accotement et le sol (ni vide sous la chaussée, ni bord flottant)
const OLD_BANK = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldbank');   // essais : bord de route sans talus
// largeur par défaut des pistes (m) : gravier, terre, sentier, pavés
export const TRACK_W = [0, 3.8, 3.4, 1.6, 4.0];   // pistes élargies (retour Patrick : trop étroites)
// cailloux et branches tombées sur les pistes (gravier, terre, sentier)
const STONE = new THREE.DodecahedronGeometry(1, 0), BRANCH = new THREE.CylinderGeometry(0.5, 1, 1, 5, 1).rotateZ(Math.PI / 2);
const STONE_MAT = new THREE.MeshStandardMaterial({ color: 0x8e8a82, roughness: 0.95, flatShading: true }), BRANCH_MAT = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 });
const STONE_DRY = new THREE.MeshStandardMaterial({ color: 0x9a8264, roughness: 0.95, flatShading: true });   // pierres couleur de terre (régions sèches)
const DEBRIS = [null, [1.4, 22], [2.5, 12], [6, 7], null];   // [un caillou tous les … m, une branche tous les … m]
const rnd = (k) => { const x = Math.sin(k * 12.9898) * 43758.5453; return x - Math.floor(x); };

function asphaltTexture() {
  const W = 256, H = 512, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#4a4b4d'; g.fillRect(0, 0, W, H);
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 34; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  // usure au centre des voies
  g.fillStyle = 'rgba(30,30,32,0.18)'; g.fillRect(W * 0.18, 0, W * 0.12, H); g.fillRect(W * 0.7, 0, W * 0.12, H);
  g.fillStyle = '#e9e7df';
  g.fillRect(W * 0.035, 0, 5, H); g.fillRect(W * 0.965 - 5, 0, 5, H); // lignes de rive
  g.fillRect(W / 2 - 3, 0, 6, H * 0.38);                              // axe discontinu
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// points de bord gardés sur place dans une épingle (held) : hauteur répartie selon la distance parcourue sur ce bord ; m = points par rangée
function levelHeld(pos, held, cnt, m) {
  const st = m * 3, W = 8;
  for (let j = 0; j < m; j++) {
    const H = held[j], o = 1 + j * 3;
    for (let k = 1; k < cnt;) {
      if (!H[k]) { k++; continue; }
      let q1 = k; while (q1 < cnt && H[q1]) q1++;
      const kA = Math.max(0, k - 1 - W), kB = Math.min(cnt - 1, q1 + W), d = [0];
      for (let q = kA + 1; q <= kB; q++) d.push(d[d.length - 1] + Math.hypot(pos[q * st + o - 1] - pos[(q - 1) * st + o - 1], pos[q * st + o + 1] - pos[(q - 1) * st + o + 1]));
      const yA = pos[kA * st + o], yB = pos[kB * st + o], D = d[d.length - 1] || 1;
      for (let q = kA + 1; q < kB; q++) pos[q * st + o] = yA + (yB - yA) * d[q - kA] / D;
      k = Math.max(kB, q1);
    }
  }
}
// petit talus au bord du goudron : part de l'accotement et rejoint le sol tel qu'il est dessiné, 10 cm dedans ; même matière et
// même neige que le sol. Rien sur les ponts, au rond-point de demi-tour ni devant une route voisine.
function bankGeometry(C, q, W, route, env, level) {
  const n = C.length, pos = new Float32Array(n * 6), col = new Float32Array(n * 6), skip = new Uint8Array(n), held = [new Uint8Array(n), new Uint8Array(n)], idx = [], c = new THREE.Color(), T = env.terrain, ex = [NaN, NaN], ez = [NaN, NaN];
  for (let k = 0; k < n; k++) {
    const [x, z, e, px, pz, , i, clip] = C[k], A = C[Math.max(0, k - 1)], B = C[Math.min(n - 1, k + 1)];
    for (let j = 0; j < 2; j++) {
      const w = q * (W + j * BANK_W); let X = x + px * w, Z = z + pz * w;
      if (k > 0 && (X - ex[j]) * (B[0] - A[0]) + (Z - ez[j]) * (B[1] - A[1]) <= 0) { X = ex[j]; Z = ez[j]; held[j][k] = 1; }   // épingle : voir mk
      ex[j] = X; ez[j] = Z; pos.set([X, e - 0.015, Z], (k * 2 + j) * 3);
    }
    if ((q < 0 && !Number.isNaN(clip)) || (route.br && (route.br[i] || route.br[Math.min(route.n - 1, i + 1)])) || env.clear(ex[1], ez[1]) < 0.4 || env.clear(ex[0], ez[0]) < 0.4) skip[k] = 1;
    if (k % 4 === 0 || k === n - 1) env.colAt(ex[1], ez[1], c);
    col.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6);
  }
  level(pos, held, n, 2);
  for (let k = 0; k < n; k++) { const o = k * 6, y = pos[o + 1]; pos[o + 4] = Math.max(y - 9, Math.min(y - 0.02, env.ground(pos[o + 3], pos[o + 5]) - 0.1)); }
  for (let k = 0; k < n - 1; k++) if (!skip[k] && !skip[k + 1]) { const a = k * 2; q > 0 ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); if (!OLD_SHOULDER) adoucir(g); g.computeBoundingSphere(); return g;
}
const asphVar = (c) => { let h = Math.imul(c ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) % ASPHALT_VARIANTS; };
// axe de la chaussée du parcours, partagé avec les trottoirs (trottoirs.js) : [x, z, e, px, pz, s, i, coupe] ; (px, pz) vers la droite
export function axe(r, i0, i1) { const g = axePas(r, i0, i1); let q; do q = g.next(); while (!q.done); return q.value; }
function* axePas(r, i0, i1) {   // par petits morceaux (yield) : descente sans saccade
  // centre de chaussée sur-échantillonné (spline de Catmull-Rom, un point tous les 1,25 m) : bords bien ronds dans les virages
  const SUB = 4, C = [];
  const at = (i) => Math.max(0, Math.min(r.n - 1, i));
  // coupe interpolée ; bord de zone : NaN = « pas de coupe » (côté rond-point, l'autre branche est déjà loin)
  const clipAt = (i, t) => {
    const K = r.clip; if (!K) return NaN;
    let a = K[at(i)], b = K[at(i + 1)];
    if (Number.isNaN(a) && Number.isNaN(b)) return NaN;
    if (Number.isNaN(a)) a = Math.abs(b) < 1 ? b : -6; if (Number.isNaN(b)) b = Math.abs(a) < 1 ? a : -6;
    return a + (b - a) * t;
  };
  const cr = (A, i, t) => {
    const p0 = A[at(i - 1)], p1 = A[at(i)], p2 = A[at(i + 1)], p3 = A[at(i + 2)], t2 = t * t, t3 = t2 * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
  const dcr = (A, i, t) => {
    const p0 = A[at(i - 1)], p1 = A[at(i)], p2 = A[at(i + 1)], p3 = A[at(i + 2)];
    return 0.5 * ((-p0 + p2) + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t * t);
  };
  for (let i = i0; i <= i1; i++) for (let k = 0; k < (i < i1 ? SUB : 1); k++) {
    if (!k && i % 24 === 0) yield;
    // 11.30 (Patrick, sommet du Ventoux : bords « en dents de scie ») : trace GPS bruitée = direction qui oscille d'un
    // point à l'autre, et les bords, à 3-4 m de l'axe, zigzaguaient. La direction est moyennée sur ±1 point (≈ ±5 m),
    // calculée d'après la position sur le parcours seulement : identique des deux côtés d'un raccord de tronçon.
    const t = k / SUB;
    let dx = 0, dz = 0;
    for (const o of OLD_EDGES ? [0] : [-1, -0.5, 0, 0.5, 1]) { const u = i + t + o, iu = Math.floor(u), tu = u - iu; dx += dcr(r.x, iu, tu); dz += dcr(r.z, iu, tu); }
    const l = Math.hypot(dx, dz) || 1;
    C.push([cr(r.x, i, t), cr(r.z, i, t), cr(r.e, i, t), -dz / l, dx / l, (i + t) * r.step, i, clipAt(i, t)]);
  }
  return C;
}
export class Road {
  constructor(route, scene, env = null) {
    this.env = env; this.r = route; this.scene = scene; this.chunks = new Map(); this.chunkLen = 300; // échantillons (1,5 km)
    // plusieurs revêtements alternés d'un tronçon de 1,5 km à l'autre (raccords de bitume moins répétitifs)
    this.mats = []; for (let v = 0; v < ASPHALT_VARIANTS; v++) { const at = asphalt(true, v); this.mats.push(bordNeige(new THREE.MeshStandardMaterial({ map: at, bumpMap: at, bumpScale: 0.9, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }))); }
    this.mat = this.mats[0];
    const gv = gravel(); gv.repeat.set(1, 0.6);
    this.matLine = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    this.matSh = new THREE.MeshStandardMaterial({ map: gv, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.trackMats = [];
    if (route.mont) { texturesMontagne(); this.trackMat(MONT); } else if (route.worn) texturesMontagne();
  }
  trackMat(k) {
    if (natural(k) || k >= WORN) { const nw = !this.trackMats[k], m = this.trackMats[k] ||= trackMaterial(k); if (nw && k >= WORN) this.mats.push(m); return m; }   // goudron usé : foncé par la pluie comme l'autre (mats)
    if (natural(k)) return this.trackMats[k] ||= trackMaterial(k);
    return this.trackMats[k] ||= new THREE.MeshStandardMaterial({ map: trackTex(k), roughness: k === 4 ? 0.8 : 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  }
  // échantillons posés sur un passage précédent du parcours (pas dessinés : le 1er passage les couvre) (aller-retour, boucle) : à moins de 3,5 m d'un point passé au
  // moins 200 m plus tôt, à la même altitude (±1,5 m : pas un pont ni le lacet du dessus)
  overlap() {
    if (this._ov) return this._ov;
    // ov[i] = 1 + indice du point du passage précédent sous l'échantillon i (0 = aucun) : à moins de 3,5 m, passé au
    // moins 200 m plus tôt, à la même altitude (±1,5 m : pas un pont ni le lacet du dessus)
    const r = this.r, n = r.n, ov = new Int32Array(n), G = new Map(), C = 10, key = (a, b) => a * 100003 + b;
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(r.x[i] / C), cz = Math.floor(r.z[i] / C);
      search: for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) {
        const L = G.get(key(a, b)); if (!L) continue;
        for (const j of L) if (i - j > 40 && Math.hypot(r.x[i] - r.x[j], r.z[i] - r.z[j]) < 3.5 && Math.abs(r.e[i] - r.e[j]) < 1.5) { ov[i] = j + 1; break search; }
      }
      const k = key(cx, cz); (G.get(k) || G.set(k, []).get(k)).push(i);
    }
    return (this._ov = ov);
  }
  buildChunk(...a) { return dUnBloc(this.buildChunkG(...a)); }
  *buildChunkG(c, shown) {
    const r = this.r, i0 = c * this.chunkLen, i1 = Math.min(r.n - 1, i0 + this.chunkLen + 1);
    const C = yield* axePas(r, i0, i1);
    // cl : couper le ruban à gauche à la ligne médiane de l'entrée du rond-point de demi-tour (route.clip)
    const mk = (C, w0, w1, dy, vScale = 12, cl = false) => {
      const cnt = C.length;
      const pos = new Float32Array(cnt * 2 * 3), uvs = new Float32Array(cnt * 2 * 2), idx = [];
      // épingle plus serrée que la demi-largeur (dernier virage du Ventoux) : le bord intérieur repartait en arrière
      // et le ruban se repliait (lames tordues). Un point de bord qui recule par rapport au sens de la route reste
      // sur le précédent (le bord intérieur se resserre en un point, comme sur une vraie épingle).
      const ex = [NaN, NaN], ez = [NaN, NaN], held = [new Uint8Array(cnt), new Uint8Array(cnt)];
      const edge = (k, j, x, z, w) => {
        let X = x + C[k][3] * w, Z = z + C[k][4] * w;
        if (k > 0 && !Number.isNaN(ex[j])) {
          const a = C[Math.max(0, k - 1)], b = C[Math.min(cnt - 1, k + 1)], tx = b[0] - a[0], tz = b[1] - a[1];
          if ((X - ex[j]) * tx + (Z - ez[j]) * tz <= 0) { X = ex[j]; Z = ez[j]; held[j][k] = 1; }
        }
        ex[j] = X; ez[j] = Z; return [X, Z];
      };
      for (let k = 0; k < cnt; k++) {
        const [x, z, e, px, pz, s, , c] = C[k], y = e + dy;
        const a = cl && !Number.isNaN(c) ? Math.min(w1, Math.max(w0, c)) : w0, ua = (a - w0) / (w1 - w0);
        const [x0, z0] = edge(k, 0, x, z, a), [x1, z1] = edge(k, 1, x, z, w1);
        pos.set([x0, y, z0, x1, y, z1], k * 6);
        const v = s / vScale;
        uvs.set([ua, v, 1, v], k * 4);
        if (k < cnt - 1) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      // 11.34 (Patrick, dernière épingle du Ventoux : bord en escalier, bas-côté sur la route) : le point de bord gardé
      // montait sur place avec la route (12 %) = lames de bitume verticales. Autour du point gardé (quelques points avant
      // et après), la hauteur du bord suit la distance parcourue SUR LE BORD : pente régulière, aucune marche.
      if (!OLD_OVERLAP) levelHeld(pos, held, cnt, 2);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      return g;
    };
    const grp = new THREE.Group();
    // tronçons de même revêtement (asphalte ou piste), raccordés sur leur point commun
    const sf = r.surf, runs = [], ov = OLD_OVERLAP ? null : this.overlap(), dep = new Set();
    for (let k = 0; k < C.length; k++) {
      const o = ov ? ov[C[k][6]] : 0, code = sf ? sf[C[k][6]] : 0, dp = (r.dup ? r.dup[C[k][6]] : 0), oc = o > 0 ? Math.floor((o - 1) / this.chunkLen) : -1, hide = oc >= 0 && !!shown && shown.has(oc), last = runs[runs.length - 1], mt = !code && !!r.mont && r.mont[C[k][6]] > 0;
      if (hide) dep.add(oc);
      if (last && last.code === code && last.dp === dp && last.hide === hide && last.mt === mt) last.C.push(C[k]);
      else { if (last) last.C.push(C[k]); runs.push({ k0: k, code, dp, hide, mt, w: sf ? r.surfW[C[k][6]] : 0, C: [C[k]] }); }
    }
    for (const run of runs) {
      if (run.C.length < 2 || run.hide) continue;
      yield;
      if (run.code === 0) {
        const H = run.w > 2 && run.w < 2 * ROAD_HALF ? run.w / 2 : ROAD_HALF;   // route étroite si la largeur est connue
        if (run.mt) {   // petite route de montagne : sans marquage, abîmée, largeur qui change en douceur (montagne.js)
          const demi = (q) => { const i = q[6], j = Math.min(r.n - 1, i + 1), a = demiRoute(r, i); return a + (demiRoute(r, j) - a) * (q[5] / r.step - i); };
          const m = new THREE.Mesh(trackGeometry(run.C, MONT, demi, r, this.env, run.dp ? 0.018 : 0, OLD_OVERLAP ? () => {} : levelHeld), this.trackMat(MONT));
          m.receiveShadow = true; m.renderOrder = -2; m.name = 'montagne'; grp.add(m); continue;
        }
        if (r.worn) {   // pays aux petites routes usées (climat.js)
          const m = new THREE.Mesh(trackGeometry(run.C, WORN, H, r, this.env, run.dp ? 0.018 : 0, OLD_OVERLAP ? () => {} : levelHeld), this.trackMat(WORN));
          m.receiveShadow = true; m.renderOrder = -2; grp.add(m); continue;
        }
        // 2e passage sur la même route : un poil plus bas, pour que le 1er passage gagne quand les deux sont affichés
        // 11.34 (Patrick, dernière épingle du Ventoux : bord en escalier, bas-côté beige sur la route) : le retour repassait
        // sur l'aller, décalé par le GPS : rives et bas-côtés des deux rubans s'entremêlaient. Un passage posé sur un passage
        // précédent n'est plus dessiné (overlap, run.hide) ; le 2e passage recalé (dup) reste un peu plus bas.
        const lo = run.dp ? -0.018 : 0, loS = lo;
        const road = new THREE.Mesh(mk(run.C, -H, H, 0.06 + lo, 12, true), this.mats[asphVar(c)]); road.receiveShadow = true; yield;
        // accotement : plus de bande marron (Patrick, 2026-12-30), le sol du pays (herbe, terre, neige) arrive au bord du goudron
        const sol = !OLD_SHOULDER && this.env?.groundMat ? this.env.groundMat : null, teinte = (g, q) => {
          if (!sol) return g; const a = new Float32Array(run.C.length * 6), c = new THREE.Color(), w = q * (H + SHOULDER);
          run.C.forEach(([x, z, , px, pz], k) => { if (k % 4 === 0 || k === run.C.length - 1) this.env.colAt(x + px * w, z + pz * w, c); a.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6); });
          g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
        const l = new THREE.Mesh(teinte(mk(run.C, -H - SHOULDER, -H, loS, 12, true), -1), sol || this.matSh); yield;
        const rr = new THREE.Mesh(teinte(mk(run.C, H, H + SHOULDER, loS), 1), sol || this.matSh); l.name = rr.name = 'accotement';
        l.receiveShadow = rr.receiveShadow = true;
        grp.add(road, l, rr);
        if (!OLD_BANK && !run.dp && this.env?.groundMat) for (const q of [-1, 1]) {
          const g = bankGeometry(run.C, q, H + SHOULDER, r, this.env, levelHeld); if (!g) continue;
          const m = new THREE.Mesh(g, this.env.groundMat); m.receiveShadow = true; m.name = 'talus'; grp.add(m);
        }
        // entrée du rond-point de demi-tour : ligne continue sur la médiane, jusqu'au nez où les deux rives se rejoignent
        let seg = [];
        const flush = () => {
          if (seg.length > 1) {
            const g = mk(seg.map(q => [q[0] + q[3] * q[7], q[1] + q[4] * q[7], q[2], q[3], q[4], q[5]]), -0.075, 0.075, 0.07 + lo);
            const m = new THREE.Mesh(g, this.matLine); m.receiveShadow = true; grp.add(m);
          }
          seg = [];
        };
        for (const q of run.C) { if (!Number.isNaN(q[7]) && q[7] > -H + 0.1) seg.push(q); else flush(); }
        flush();
      } else {
        const hw = Math.max(run.w > 0.4 && run.w < 12 ? run.w : 0, TRACK_W[run.code]) / 2;
        const nat = natural(run.code), ex = [0, 0]; let TC = run.C;
        if (nat) {   // le gravier déborde de 5 m sur le goudron voisin
          const kA = run.k0, kB = run.k0 + run.C.length - 1, tar = (k) => k >= 0 && k < C.length && !natural(sf[C[k][6]]) && !(r.br && r.br[C[k][6]]);
          if (kA > 0 && tar(kA - 1)) ex[0] = Math.min(4, kA); if (kB < C.length - 1 && tar(kB)) ex[1] = Math.min(4, C.length - 1 - kB);
          if (ex[0] || ex[1]) TC = C.slice(kA - ex[0], kB + ex[1] + 1);
        }
        const tr = new THREE.Mesh(nat ? trackGeometry(TC, run.code, hw, r, this.env, run.dp ? 0.015 : 0, OLD_OVERLAP ? () => {} : levelHeld, ex) : mk(run.C, -hw, hw, run.dp ? 0.035 : 0.05, run.code === 4 ? 4 : hw * 4, true), this.trackMat(run.code)); tr.receiveShadow = true;
        if (nat) tr.renderOrder = -1;   // bords fondus : avant les autres objets transparents (chemins voisins, ombres, pluie)
        grp.add(tr);
        const dd = run.dp ? null : DEBRIS[run.code];   // cailloux déjà posés au 1er passage
        if (dd) {
          const s0 = run.C[0][5], s1 = run.C[run.C.length - 1][5], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
          const at = (sx) => { let k = 0; while (k < run.C.length - 2 && run.C[k + 1][5] < sx) k++; const A = run.C[k], B = run.C[k + 1], f = Math.min(1, Math.max(0, (sx - A[5]) / ((B[5] - A[5]) || 1))); return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f, A[3], A[4]]; };
          for (const [geo, mat, step, isB] of [[STONE, nat && r.dry ? STONE_DRY : STONE_MAT, dd[0], false], [BRANCH, BRANCH_MAT, dd[1], true]]) {
            const list = [];
            for (let sx = Math.ceil(s0 / step) * step; sx < s1; sx += step) {
              const key = sx * (isB ? 7.31 : 3.17), j = (rnd(key) - 0.5) * step, ss = sx + j;
              if (ss < s0 || ss > s1) continue;
              const [x, z, e, px, pz] = at(ss), u0 = (rnd(key + 1) - 0.5) * 2 * hw * (isB ? 0.8 : nat ? 0.95 : 0.55);   // surtout au milieu, entre les traces de roues
              const rp = rutPos(run.code), dr = Math.abs(u0) - rp, u = nat && !isB && Math.abs(dr) < 0.28 ? Math.sign(u0 || 1) * (rp + (dr < 0 && rp ? -0.3 : 0.3)) : u0, lift = nat ? reliefAt(r, ss, u, x + px * u, z + pz * u) : 0;   // les roues chassent les cailloux des ornières
              if (isB) { const L = 0.6 + rnd(key + 2) * 1.1, r0 = 0.02 + rnd(key + 3) * 0.025; sc.set(L, r0, r0); e3.set(0, rnd(key + 4) * Math.PI * 2, 0); v.set(x + px * u, e + BASE + lift + r0, z + pz * u); }
              else { const r0 = nat ? 0.035 + Math.pow(rnd(key + 2), 4) * 0.1 : 0.05 + Math.pow(rnd(key + 2), 3) * 0.14; sc.set(r0 * 1.2, r0 * 0.6, r0); e3.set(rnd(key + 3) * 3, rnd(key + 4) * 6, 0); v.set(x + px * u, e + BASE + lift + r0 * 0.25, z + pz * u); }
              list.push(m.compose(v, q.setFromEuler(e3), sc).clone());
            }
            if (!list.length) continue;
            const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((mm, k) => im.setMatrixAt(k, mm)); im.castShadow = !isB; im.receiveShadow = true; grp.add(im);
          }
        }
      }
    }
    yield;
    this.poseBalises(c, grp);
    if (dep.size) grp.userData.dep = dep;
    return grp;
  }
  // balises de bord de route tous les 50 m, seulement sur les routes nationales (Patrick, 2026-12-29) : r.nat, voir nationales.js
  poseBalises(c, grp) {
    const r = this.r, i0 = c * this.chunkLen, i1 = Math.min(r.n - 1, i0 + this.chunkLen + 1), n = Math.floor((i1 - i0 + 1) / 10), L = [];
    if (grp.userData.post) { grp.remove(grp.userData.post); grp.userData.post.dispose(); grp.userData.post = null; }
    if (!r.nat || r.worn) return;
    for (let k = 0; k < n; k++) {
      const i = i0 + k * 10, h = r.head[i], px = -Math.cos(h), pz = Math.sin(h);
      if (!r.nat[i] || (r.surf && r.surf[i]) || (r.br && r.br[i]) || (r.dup && r.dup[i]) || (r.junctions && r.junctions.some(js => Math.abs(js - i * r.step) < 14))) continue;   // pas de balises sur les pistes
      for (const s of [-1, 1]) if ((!this.env?.terrain || libre(r, this.env.terrain, r.x[i] + px * s * (ROAD_HALF + 1.4), r.z[i] + pz * s * (ROAD_HALF + 1.4), 0.3)) && !(r.trottoirs && (r.trottoirs.largeur(i, s) || (r.trottoirs.double(i) && r.trottoirs.sol(r.x[i] + px * s * (ROAD_HALF + 1.4), r.z[i] + pz * s * (ROAD_HALF + 1.4), 0.3) != null)))) L.push(new THREE.Matrix4().makeTranslation(r.x[i] + px * s * (ROAD_HALF + 1.4), r.e[i] - 0.05, r.z[i] + pz * s * (ROAD_HALF + 1.4)).multiply(new THREE.Matrix4().makeRotationY(-h - Math.PI / 2 * s)));
    }
    if (!L.length) return;
    const post = new THREE.InstancedMesh(BALISE, BALISE_MAT, L.length); L.forEach((m, k) => post.setMatrixAt(k, m)); post.castShadow = true; post.name = 'balises';
    grp.add(post); grp.userData.post = post;
  }
  balises() { for (const [c, g] of this.chunks) this.poseBalises(c, g); }
  // réglage de qualité changé : maille du sol différente, les talus des pistes sont refaits
  refresh() { this.job = null; for (const g of this.chunks.values()) { this.scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== BALISE && o.geometry !== STONE && o.geometry !== BRANCH) o.geometry.dispose(); }); } this.chunks.clear(); }
  // fin : heure limite ; un tronçon encore loin devant se prépare sur plusieurs images
  update(s, ahead, behind, fin = 0) {
    const r = this.r, cl = this.chunkLen;
    const a = Math.max(0, Math.floor((s - behind) / r.step / cl)), b = Math.min(Math.floor((r.n - 1) / cl), Math.floor((s + ahead) / r.step / cl));
    for (const [c, g] of this.chunks) if (c < a - 1 || c > b + 1) {
      this.scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== BALISE && o.geometry !== STONE && o.geometry !== BRANCH) o.geometry.dispose(); }); this.chunks.delete(c);
    }
    // un tronçon qui cache sa partie posée sur un tronçon précédent (aller-retour) dépend de lui : refait s'il disparaît
    for (const [c, g] of this.chunks) if (g.userData.dep && [...g.userData.dep].some(d => !this.chunks.has(d) && !(d >= a && d <= b))) { this.scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== BALISE && o.geometry !== STONE && o.geometry !== BRANCH) o.geometry.dispose(); }); this.chunks.delete(c); }
    const shown = new Set([...this.chunks.keys()]); for (let c = a; c <= b; c++) shown.add(c);
    for (let c = a; c <= b; c++) if (!this.chunks.has(c)) {
      let g;
      if (fin && this.chunks.size && c * cl * r.step > s + 500) {
        if (this.job?.c !== c) this.job = { c, g: this.buildChunkG(c, shown) };
        const v = avance(this.job.g, fin); if (!v) break; g = v.v; this.job = null;
      } else { g = this.buildChunk(c, shown); if (this.job?.c === c) this.job = null; }
      this.scene.add(g); this.chunks.set(c, g);
    }
  }
  // Repère simple à proximité de la route : voisinage pour la vue du dessus (non utilisé en v0)
}
