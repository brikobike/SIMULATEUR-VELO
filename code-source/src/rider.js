// Cycliste et vélo de route en 3D, orientés vers +z (x à gauche du cycliste vu de derrière : -x = droite).
// v6 : corps « continu » (tronc, jambes, bras = surfaces lisses déformées à chaque image, sans boules
// aux articulations), maillot / cuissard / chaussettes peints en texture, vélo à tubes profilés,
// roues carbone à rayons, transmission complète.
// Animation : pédalage synchronisé sur la cadence (cinématique inverse), roues, balancement du bassin,
// danseuse dans les fortes pentes à forte puissance.
import * as THREE from 'three';
import { makeBody, COAT } from './riderbody.js';
import { rider2 } from './riderglb.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), X = V(1, 0, 0);
const TAU = Math.PI * 2;

// ---------- surface balayée : tube à section elliptique variable le long d'une courbe ----------
// keys : [[t, rx, ry], ...] avec t ∈ [0,1] en « indice de point de contrôle » (t = i/(n-1) au point i).
// rx est mesuré selon « side » (projeté), ry selon tangente × side.
class Sweep {
  constructor(rings, segs, material, caps = false) {
    this.R = rings; this.S = segs; this.caps = caps;
    const nv = rings * (segs + 1) + (caps ? 2 : 0);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2), idx = [];
    for (let r = 0; r < rings; r++) for (let s = 0; s <= segs; s++) { const k = r * (segs + 1) + s; uv[2 * k] = s / segs; uv[2 * k + 1] = r / (rings - 1); }
    for (let r = 0; r < rings - 1; r++) for (let s = 0; s < segs; s++) {
      const a = r * (segs + 1) + s, b = a + segs + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    if (caps) {
      const c0 = rings * (segs + 1), c1 = c0 + 1, L = (rings - 1) * (segs + 1);
      uv[2 * c0] = 0.5; uv[2 * c1] = 0.5; uv[2 * c1 + 1] = 1;
      for (let s = 0; s < segs; s++) { idx.push(c0, s, s + 1); idx.push(c1, L + s + 1, L + s); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material); this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.curve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 1, 0)], false, 'centripetal');
    this._c = V(0, 0, 0); this._t = V(0, 0, 0); this._n1 = V(0, 0, 0); this._n2 = V(0, 0, 0);
  }
  update(ctrl, keys, side = X) {
    const { R, S, pos } = this, c = this._c, t = this._t, n1 = this._n1, n2 = this._n2;
    this.curve.points = ctrl;
    let ki = 0;
    for (let r = 0; r < R; r++) {
      const u = r / (R - 1);
      this.curve.getPoint(u, c); this.curve.getTangent(u, t);
      while (ki < keys.length - 2 && keys[ki + 1][0] < u) ki++;
      const k0 = keys[ki], k1 = keys[Math.min(keys.length - 1, ki + 1)];
      let f = k1[0] > k0[0] ? Math.min(1, Math.max(0, (u - k0[0]) / (k1[0] - k0[0]))) : 0; f = f * f * (3 - 2 * f);
      const rx = k0[1] + (k1[1] - k0[1]) * f, ry = k0[2] + (k1[2] - k0[2]) * f;
      n1.copy(side).addScaledVector(t, -side.dot(t)).normalize(); n2.crossVectors(t, n1);
      for (let s = 0; s <= S; s++) {
        const a = s / S * TAU, ca = Math.cos(a) * rx, sa = Math.sin(a) * ry, k = 3 * (r * (S + 1) + s);
        pos[k] = c.x + n1.x * ca + n2.x * sa; pos[k + 1] = c.y + n1.y * ca + n2.y * sa; pos[k + 2] = c.z + n1.z * ca + n2.z * sa;
      }
    }
    if (this.caps) {
      const c0 = 3 * R * (S + 1);
      this.curve.getPoint(0, c); pos[c0] = c.x; pos[c0 + 1] = c.y; pos[c0 + 2] = c.z;
      this.curve.getPoint(1, c); pos[c0 + 3] = c.x; pos[c0 + 4] = c.y; pos[c0 + 5] = c.z;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    // couture : même normale des deux côtés
    const nr = this.geo.attributes.normal.array;
    for (let r = 0; r < R; r++) {
      const a = 3 * r * (S + 1), b = a + 3 * S;
      for (let j = 0; j < 3; j++) { const m = (nr[a + j] + nr[b + j]) / 2; nr[a + j] = nr[b + j] = m; }
    }
    return this;
  }
}

// ---------- textures peintes ----------
const canvasTex = (w, h, draw, repeatU = false) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeatU) t.wrapS = THREE.RepeatWrapping;
  return t;
};
const C = { blue: '#0f4f86', blue2: '#0a3963', yellow: '#f2c230', white: '#f3f3f1', black: '#141518', skin: '#c48a64', skin2: '#b57a55' };
// bruit léger de tissu
const fabric = (g, w, h, a = 0.05) => {
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 255 * a; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
};
// tronc : u autour (0 = côté gauche, 0.25 = dos, 0.5 = côté droit, 0.75 = ventre), v du bassin (0) à la tête (1)
const torsoTex = (J) => canvasTex(512, 1024, (g, w, h) => {
  const V_ = (v) => h * (1 - v);
  g.fillStyle = C.black; g.fillRect(0, 0, w, h);                                   // cuissard
  g.fillStyle = J.main; g.fillRect(0, V_(0.88), w, V_(0.2) - V_(0.88));           // maillot
  // panneaux latéraux
  g.fillStyle = J.dark; for (const u of [0, 0.5, 1]) g.fillRect(u * w - 34, V_(0.8), 68, V_(0.2) - V_(0.8));
  // bande jaune poitrine + dos
  g.fillStyle = J.band; g.fillRect(0, V_(0.62), w, V_(0.55) - V_(0.62));
  g.fillStyle = C.white; g.fillRect(0, V_(0.55), w, 10);
  // poches dorsales (dos = u 0.25)
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3;
  for (let k = -1; k <= 1; k++) { const x = 0.25 * w + k * 46; g.strokeRect(x - 22, V_(0.36), 44, V_(0.22) - V_(0.36)); }
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0.25 * w - 70, V_(0.36) - 4, 140, 4);
  // fermeture éclair (ventre = u 0.75)
  g.fillStyle = '#bfc4c9'; g.fillRect(0.75 * w - 2, V_(0.88), 4, V_(0.22) - V_(0.88));
  // nom « CORSICA » dans le dos
  g.save(); g.translate(0.25 * w, V_(0.70)); g.scale(1, -1); g.fillStyle = C.white; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText('CORSICA', 0, 12); g.restore();
  // ourlet du maillot + col
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, V_(0.2), w, 5); g.fillRect(0, V_(0.88), w, 5);
  // peau du cou
  g.fillStyle = C.skin; g.fillRect(0, 0, w, V_(0.88));
  fabric(g, w, h, 0.04);
});
// jambe : v de la hanche (0) à la cheville (1)
const legTex = (J) => canvasTex(256, 1024, (g, w, h) => {
  const Y = (v) => h * (1 - v);
  g.fillStyle = C.skin; g.fillRect(0, 0, w, h);
  const grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, C.skin2); grd.addColorStop(0.5, C.skin); grd.addColorStop(1, C.skin2);
  g.fillStyle = C.black; g.fillRect(0, Y(0.47), w, h - Y(0.47));                  // cuissard
  g.fillStyle = J.main; g.fillRect(0, Y(0.47), w, 14);                            // bande élastique
  g.fillStyle = C.white; g.fillRect(0, 0, w, Y(0.9));                             // chaussette
  g.fillStyle = J.main; g.fillRect(0, Y(0.9) - 8, w, 8);
  fabric(g, w, h, 0.05);
});
// bras : v de l'épaule (0) au poignet (1)
const armTex = (J) => canvasTex(256, 512, (g, w, h) => {
  const Y = (v) => h * (1 - v);
  g.fillStyle = C.skin; g.fillRect(0, 0, w, h);
  g.fillStyle = J.main; g.fillRect(0, Y(0.4), w, h - Y(0.4));
  g.fillStyle = J.band; g.fillRect(0, Y(0.4), w, 16);
  g.fillStyle = C.black; g.fillRect(0, 0, w, Y(0.95));                             // gant
  fabric(g, w, h, 0.04);
});
// casque : sphère, u = longitude, v = latitude (0 = sommet)
const helmetTex = (coque = C.white) => canvasTex(1024, 512, (g, w, h) => {
  // coque blanche, filet rouge, larges aérations sombres en arêtes avant-arrière, bord inférieur gris foncé (polystyrène)
  g.fillStyle = coque; g.fillRect(0, 0, w, h);
  const lg = g.createLinearGradient(0, h * 0.35, 0, h); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(40,45,55,.18)'); g.fillStyle = lg; g.fillRect(0, 0, w, h);
  g.fillStyle = '#16171a';
  for (let k = 0; k < 18; k++) {
    const u = (k + 0.5) / 18, front = Math.cos(u * TAU - Math.PI / 2);   // u = 0.25 : avant (z +)
    const len = h * (0.2 + 0.12 * Math.max(0, front)), y = h * (0.3 + 0.06 * Math.sin(k * 2.3));
    g.beginPath(); g.ellipse(u * w, y, 11, len / 2, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(u * w - 13, y - len / 2, 2, len); g.fillStyle = '#16171a';   // arête claire
  }
  g.fillStyle = '#c21a2b'; g.fillRect(0, h * 0.74, w, h * 0.05);
  g.fillStyle = '#2b2e33'; g.fillRect(0, h * 0.86, w, h * 0.14);
});
const rimTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e9e9e9'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const rad = w / 2 * 0.922,   // au milieu de la jante de 45 mm (à 0,81 le nom était coupé par les rayons)
     txt = 'BRIKO-RIDE  45  CARBON';
  for (const base of [0, Math.PI]) {
    let a = base - 0.75;
    for (const ch of txt) { g.save(); g.translate(w / 2 + Math.cos(a) * rad, h / 2 + Math.sin(a) * rad); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); a += 0.075; }
  }
});
// tube diagonal : décor « BRIKO-RIDE » (choix de Patrick, 11.99 ; avant : « CORSICA ») en grand, style vélo de course, sur les deux flancs (u = 0 et u = 0.5), v le long du tube
// tenue personnalisée : « deco » = couleur des inscriptions et du filet, logo du club à la place du nom
const downTubeTex = (base, deco = C.white, logo = null) => canvasTex(256, 1024, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.fillStyle = deco; g.textAlign = 'center'; g.textBaseline = 'middle';
  const GAUCHE = 0.25;
  const nom = (long) => {   // nom en italique épais, ajusté à la longueur voulue quelle que soit la police de l'appareil
    g.font = 'italic 900 100px Arial, Helvetica, sans-serif'; const k = long / g.measureText('BRIKO-RIDE').width;
    g.scale(k, k); g.fillText('BRIKO-RIDE', 0, 4);
  };
  for (const u of [0.25, 0.75]) {
    g.save(); g.translate(u * w, h * (logo ? 0.25 : 0.5)); g.rotate(-Math.PI / 2);
    if (logo) {   // logo du club côté douille de direction (le bidon cache le milieu du tube), filets de la couleur des inscriptions
      const k = Math.min(380 / logo.width, 140 / logo.height), lw = logo.width * k, lh = logo.height * k;
      g.save(); if (u === GAUCHE) g.rotate(Math.PI); g.drawImage(logo, -lw / 2, -lh / 2, lw, lh); g.restore();
      g.fillRect(-lw / 2 - 40, -4, 26, 8); g.fillRect(lw / 2 + 14, -4, 26, 8);
      g.save(); g.translate(-460, 0); if (u === GAUCHE) g.rotate(Math.PI); nom(330); g.restore();
    } else { g.translate(30, 0); if (u === GAUCHE) g.rotate(Math.PI); nom(700); }   // flanc gauche : lu de la douille vers le pédalier, jamais à l'envers
    g.restore();
  }
  g.fillStyle = '#111'; g.fillRect(0, h * 0.86, w, h * 0.14);
});

// Pièces fixes d'un même groupe et d'une même matière fusionnées en un seul maillage : image identique,
// beaucoup moins de dessins par image (≈ 113 → 50 par cycliste). ?nomerge = ancien comportement (mesures).
const NOMERGE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nomerge');
const _mm = new THREE.Matrix4();
function mergeStatic(group) {
  if (NOMERGE) return;
  group.updateMatrix();
  const sets = new Map();
  for (const o of group.children) {
    if (!o.isMesh || o.isSkinnedMesh || !o.visible || Array.isArray(o.material) || o.children.length || o.geometry.morphAttributes?.position) continue;
    o.updateMatrix();
    if (o.matrix.determinant() < 0) continue;   // pièce retournée (miroir) : on la laisse seule
    const g = o.geometry, key = [o.material.uuid, o.castShadow, o.receiveShadow, !!g.index, Object.keys(g.attributes).sort().join(',')].join('|');
    (sets.get(key) || sets.set(key, []).get(key)).push(o);
  }
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const geos = list.map(o => { const g = o.geometry.clone(); g.applyMatrix4(_mm.copy(o.matrix)); for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; });
    let merged;
    try { merged = mergeGeometries(geos); } catch (e) { merged = null; }
    if (!merged) continue;
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, list[0].material);
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.renderOrder = list[0].renderOrder;
    for (const o of list) group.remove(o);
    group.add(m);
  }
}

// Ombre d'un seul tenant pour le cadre et les pièces fixes du vélo (cyclistes virtuels) : les pièces gardent leur
// matière à l'image mais leur ombre est dessinée d'un coup. Ce maillage n'est visible que pendant le calcul des ombres
// (voir shadowOnly dans main.js, autour de renderer.shadowMap.render). ?noproxy = ancien comportement (mesures).
export const SHADOW_ONLY = new Set();
// 11.68 (Patrick : « roue arrière qui ne colle pas à la route ») : les roues touchent la chaussée, mais un pneu de 25 mm
// est trop fin pour l'ombre du soleil et le vélo semblait flotter. Une petite ombre douce sous chaque pneu l'y pose.
let contactG = null, contactM = null, tyreG = null, tyreM = null;
function contactShadow(rear, front, R) {
  if (!contactG) {
    const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, d = Math.max(0, 1 - Math.hypot(u, v)); im.data[(y * N + x) * 4 + 3] = 255 * d * d * (3 - 2 * d); }
    g.putImageData(im, 0, 0);
    contactM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const pos = [], uv = [], idx = [];
    [rear, front].forEach((z, k) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(a * 0.085, 0.006, z + b * 0.26); uv.push((a + 1) / 2, (b + 1) / 2); } const q = k * 4; idx.push(q, q + 2, q + 1, q, q + 3, q + 2); });
    contactG = new THREE.BufferGeometry(); contactG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); contactG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); contactG.setIndex(idx);
  }
  // pneus épaissis, invisibles à l'image : ils servent seulement à dessiner l'ombre des deux roues
  if (!tyreG) {
    const ts = [rear, front].map(z => new THREE.TorusGeometry(R - 0.03, 0.03, 6, 36).rotateY(Math.PI / 2).translate(0, R, z)), n = ts[0].attributes.position.count;
    tyreG = new THREE.BufferGeometry(); tyreG.setAttribute('position', new THREE.Float32BufferAttribute(ts.flatMap(t => [...t.attributes.position.array]), 3));
    tyreG.setIndex(ts.flatMap((t, k) => [...t.index.array].map(i => i + k * n)));
    tyreM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  }
  const m = new THREE.Mesh(contactG, contactM), o = new THREE.Mesh(tyreG, tyreM); m.name = 'contactRoues'; o.name = 'ombreRoues'; o.castShadow = true; m.add(o); return m;
}
const NOPROXY = typeof location !== 'undefined' && new URLSearchParams(location.search).has('noproxy');
function shadowProxy(group) {
  if (NOMERGE || NOPROXY) return;
  const list = group.children.filter(o => o.isMesh && !o.isSkinnedMesh && o.visible && o.castShadow && !Array.isArray(o.material) && !o.children.length);
  if (list.length < 2) return;
  const geos = list.map(o => { o.updateMatrix(); const g = new THREE.BufferGeometry(); g.setAttribute('position', o.geometry.attributes.position.clone()); if (o.geometry.index) g.setIndex(o.geometry.index.clone()); g.applyMatrix4(o.matrix); return g.index ? g.toNonIndexed() : g; });
  let merged; try { merged = mergeGeometries(geos); } catch (e) { merged = null; }
  if (!merged) return;
  merged.computeBoundingSphere();
  const m = new THREE.Mesh(merged, new THREE.MeshBasicMaterial());   // matière jamais affichée : seule l'ombre compte
  m.castShadow = true; m.visible = false; m.name = 'ombreVelo';
  for (const o of list) o.castShadow = false;
  group.add(m); SHADOW_ONLY.add(m);
}

// maillots : 0 = le vôtre ; les autres pour les cyclistes du groupe
export const JERSEYS = [
  { main: '#0f4f86', dark: '#0a3963', band: '#f2c230', frame: 0xb00d26 },
  { main: '#c0392b', dark: '#8e2418', band: '#ffffff', frame: 0x1d1f22 },
  { main: '#1e8449', dark: '#145a32', band: '#f4d03f', frame: 0xf2f2f2 },
  { main: '#f39c12', dark: '#b9770e', band: '#1b2631', frame: 0x1f4e8c },
  { main: '#7d3c98', dark: '#5b2c6f', band: '#f5f5f5', frame: 0x16a085 },
  { main: '#17202a', dark: '#000000', band: '#e74c3c', frame: 0xd4ac0d },
  { main: '#f5f5f5', dark: '#c9c9c9', band: '#2e86c1', frame: 0x922b21 },
];
// look : { sex: 'm' | 'f' } (silhouette, visage, cheveux)
//        tenue : { J (couleurs, voir versJersey dans tenue.js), velo: 'route' | 'gravel' | 'chrono' | 'piste' (vélodrome), logo (image), sur (1 maillot, 2 cuissard, 4 cadre) }
export function makeRider(jersey = 0, look = {}) {
  const T = look.tenue || null, velo = T?.velo || 'route';
  const piste = velo === 'piste';   // vélo de piste : pignon fixe, ni freins, ni dérailleurs, ni bidons, ni compteur
  const J = T ? T.J : JERSEYS[jersey % JERSEYS.length], fem = look.sex === 'f';
  const root = new THREE.Group();      // posé au sol, suit la route
  const bike = new THREE.Group();      // inclinaison latérale du vélo en danseuse
  root.add(bike);
  const M = (c, r = 0.6, m = 0, x = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...x });
  const dtTex = downTubeTex('#' + J.frame.toString(16).padStart(6, '0'), J.deco || C.white, T && (T.sur & 4) ? T.logo : null); dtTex.offset.x = 0.25; dtTex.wrapS = THREE.RepeatWrapping;
  const mat = {
    frame: M(J.frame, 0.32, 0.15, { clearcoat: 1, clearcoatRoughness: 0.06 }),
    frameDT: M(0xffffff, 0.32, 0.15, { clearcoat: 1, clearcoatRoughness: 0.06, map: dtTex }),
    carbon: M(0x17181b, 0.35, 0.25, { clearcoat: 0.8, clearcoatRoughness: 0.15 }), tire: M(0x1b1b1b, 0.9), tape: M(0x151515, 0.95),
    alu: M(0xc3c7cc, 0.28, 1), steel: M(0x6a6e73, 0.35, 1), chain: M(0x55595e, 0.4, 1),
    rim: M(0xffffff, 0.35, 0.2, { clearcoat: 0.8, map: rimTex() }), spoke: M(0x202124, 0.4, 0.6),
    torso: M(0xffffff, 0.75, 0, { map: torsoTex(J), sheen: 0.6, sheenRoughness: 0.5, sheenColor: 0x88aacc }),
    leg: M(0xffffff, 0.6, 0, { map: legTex(J), sheen: 0.5, sheenRoughness: 0.45, sheenColor: 0x777777 }),
    arm: M(0xffffff, 0.65, 0, { map: armTex(J), sheen: 0.4, sheenColor: 0x99aabb }),
    skin: M(0xc48a64, 0.55, 0, { sheen: 0.35, sheenColor: 0xffc8a8 }), hair: M(fem ? 0x6b4428 : 0x3a2a1e, 0.75, 0, { sheen: 0.8, sheenRoughness: 0.35, sheenColor: 0xc89a6a }), cable: M(0x101113, 0.5, 0, { clearcoat: 0.4 }),
    screen: M(0x0d1a14, 0.15, 0, { emissive: 0x1d3b2c, emissiveIntensity: 0.6, clearcoat: 1 }),
    helmet: M(0xffffff, 0.3, 0, { clearcoat: 1, clearcoatRoughness: 0.1, map: helmetTex(J.helmet || C.white), side: THREE.DoubleSide }),
    lens: M(0x1a1024, 0.05, 0.9, { clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [250, 600] }),
    shoe: M(0xf5f5f3, 0.4, 0, { clearcoat: 0.6 }), sole: M(0x111111, 0.5, 0.2), glove: M(0x18191b, 0.8),
    saddle: M(0x161616, 0.55, 0, { clearcoat: 0.3 }), bottle: M(0x2b8fd6, 0.3, 0, { transmission: 0, clearcoat: 0.5 }),
  };
  const shadow = (o) => { o.traverse(m => { if (m.isMesh) m.castShadow = true; }); return o; };
  const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; return o; };
  // tube fixe profilé
  const ftube = (pts, keys, m, rings = 12, segs = 16, caps = true) => { const s = new Sweep(rings, segs, m, caps); s.update(pts, keys); s.mesh.frustumCulled = true; s.geo.computeBoundingSphere(); return s.mesh; };
  const cyl = (r, h, m, seg = 16) => mesh(new THREE.CylinderGeometry(r, r, h, seg), m);

  // ---------- corps d'abord : la hauteur de selle dépend de la longueur des jambes ----------
  const B = makeBody(J, fem, look.skin || 0xc48a64, look.classic ? null : rider2(fem), T ? { img: T.logo, sur: T.sur } : null);
  const legLen = B.L.thigh + B.L.shin;
  // hanche (articulation) assise : jambe presque tendue (≈ 150° au genou) au point bas de la pédale (11.99 : selle un peu remontée, Patrick la trouvait trop basse)
  const HIP_Z = piste ? -0.145 : -0.165, ANK_Y = piste ? 0.198 : 0.18, ANK_Z = -0.07;   // piste : boîtier plus haut (la pédale ne touche pas la pente), selle plus avancée
  const hipY = ANK_Y + Math.sqrt((0.97 * legLen) ** 2 - (HIP_Z - ANK_Z) ** 2);
  // ---------- vélo ----------
  const R = 0.336, SADDLE_DROP = 0.105, SADDLE_BACK = -0.03;
  const rearHub = V(0, R, piste ? -0.388 : -0.405), frontHub = V(0, R, piste ? 0.605 : 0.635), BB = V(0, piste ? 0.286 : 0.268, 0);
  const seatPost = V(0, hipY - SADDLE_DROP, HIP_Z + SADDLE_BACK);   // selle réglée à la taille du cycliste
  // 11.99 (Patrick : « la selle est trop basse, on dirait que le cadre est trop grand ») : cadre à la taille du cycliste.
  // Le tube de selle s'arrête SEATPOST_OUT sous la selle, dans l'axe de la tige ; le tube horizontal descend donc vers l'arrière.
  const FRONT_DY = Math.min(0.03, Math.max(0, 0.89 - seatPost.y));   // petit gabarit : douille plus courte, le cintre reste à hauteur de selle
  // 12.06 (Patrick : « un vélo qui ressemble plus à un vélo de piste, pas un vélo de contre-la-montre ») : cadre court, avant bas, tube horizontal à plat, fourche droite, cintre plongeant
  const SEATPOST_OUT = piste ? Math.max(0.12, Math.min(0.24, seatPost.y - 0.795)) : 0.17, seatTop = BB.clone().lerp(seatPost, 1 - SEATPOST_OUT / seatPost.distanceTo(BB)), headTop = piste ? V(0, 0.812 - FRONT_DY, 0.424) : V(0, 0.855 - FRONT_DY, 0.405), headBot = piste ? V(0, 0.712, 0.453) : V(0, 0.70, 0.455);
  // 11.99 (Patrick : « un léger angle à la fourche afin que la roue avant ne touche pas le cadre ») : moyeu avancé de 5 cm, fourche légèrement cintrée vers l'avant
  const F = mat.frame, kp = (a, b) => piste ? b : a;   // piste : tubes profilés, étroits et profonds
  const tt0 = seatTop.clone().add(V(0, -0.025, 0.01));
  bike.add(ftube([tt0, tt0.clone().lerp(headTop, 0.5).add(V(0, 0.004, 0)), headTop.clone().add(V(0, -0.02, 0))], kp([[0, 0.016, 0.017], [1, 0.018, 0.021]], [[0, 0.0145, 0.02], [1, 0.016, 0.025]]), F));   // tube horizontal
  bike.add(ftube([BB.clone().add(V(0, 0.01, 0.01)), BB.clone().lerp(headBot, 0.5), headBot.clone().add(V(0, 0.01, -0.01))], kp([[0, 0.026, 0.03], [0.3, 0.021, 0.03], [1, 0.024, 0.031]], [[0, 0.024, 0.036], [0.35, 0.018, 0.036], [0.7, 0.017, 0.027], [1, 0.02, 0.03]]), mat.frameDT, 16, 24)); // diagonal
  bike.add(ftube([BB, BB.clone().lerp(seatTop, 0.5), seatTop], kp([[0, 0.024, 0.028], [0.4, 0.018, 0.026], [1, 0.017, 0.022]], [[0, 0.022, 0.026], [0.35, 0.015, 0.021], [0.7, 0.014, 0.033], [1, 0.014, 0.03]]), F));                      // tube de selle
  bike.add(ftube([headBot.clone().add(headBot.clone().sub(headTop).multiplyScalar(0.15)), headTop.clone().add(headTop.clone().sub(headBot).multiplyScalar(0.1))], kp([[0, 0.026, 0.03], [1, 0.021, 0.024]], [[0, 0.021, 0.034], [1, 0.019, 0.031]]), F, 6)); // douille
  const seatJ = BB.clone().lerp(seatTop, 0.8);
  for (const s of [-1, 1]) {
    const hub = rearHub.clone().add(V(s * 0.062, 0, 0));
    bike.add(ftube([BB.clone().add(V(s * 0.03, -0.005, -0.03)), BB.clone().lerp(hub, 0.5).add(V(s * 0.04, -0.01, 0)), hub], [[0, 0.012, 0.019], [1, 0.008, 0.011]], F, 10, 12)); // bases
    bike.add(ftube([seatJ.clone().add(V(s * 0.016, 0, -0.015)), seatJ.clone().lerp(hub, 0.5).add(V(s * 0.035, 0, 0)), hub], [[0, 0.009, 0.012], [1, 0.007, 0.009]], F, 10, 12)); // haubans
    const fh = frontHub.clone().add(V(s * 0.05, 0, 0));
    bike.add(ftube([headBot.clone().add(V(s * 0.03, -0.02, 0)), headBot.clone().lerp(fh, 0.55).add(V(s * 0.012, 0, piste ? 0 : -0.016)), fh], kp([[0, 0.012, 0.022], [1, 0.008, 0.011]], [[0, 0.009, 0.027], [0.6, 0.0075, 0.021], [1, 0.007, 0.014]]), mat.carbon, 12, 12)); // fourche
    // pattes
    const drop = mesh(new THREE.BoxGeometry(0.008, 0.03, 0.03), mat.carbon); drop.position.copy(hub); bike.add(drop);
  }
  const crown = mesh(new THREE.BoxGeometry(0.085, 0.03, 0.05), mat.carbon); crown.position.copy(headBot).add(V(0, -0.03, 0.005)); crown.rotation.x = -0.3; bike.add(crown);
  const bbShell = cyl(0.026, 0.085, F, 20); bbShell.rotation.z = Math.PI / 2; bbShell.position.copy(BB); bike.add(bbShell);
  // tige de selle + selle
  bike.add(ftube([seatTop.clone().lerp(BB, 0.06), seatPost], kp([[0, 0.0135, 0.019], [1, 0.0135, 0.019]], [[0, 0.0115, 0.025], [1, 0.0115, 0.022]]), mat.carbon, 4));
  {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.14); sh.bezierCurveTo(0.022, -0.14, 0.02, -0.06, 0.03, -0.02); sh.bezierCurveTo(0.045, 0.03, 0.075, 0.06, 0.07, 0.115);
    sh.bezierCurveTo(0.06, 0.135, 0.02, 0.13, 0, 0.125); sh.bezierCurveTo(-0.02, 0.13, -0.06, 0.135, -0.07, 0.115);
    sh.bezierCurveTo(-0.075, 0.06, -0.045, 0.03, -0.03, -0.02); sh.bezierCurveTo(-0.02, -0.06, -0.022, -0.14, 0, -0.14);
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 4, curveSegments: 16 });
    sg.rotateX(-Math.PI / 2);
    // creux au centre et bec relevé
    const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); p.setY(i, y + 0.012 * Math.max(0, z / 0.14) ** 2 * (y > 0.01 ? 1 : 0.6) - 0.006 * Math.exp(-((z + 0.03) ** 2) / 0.003)); }
    sg.computeVertexNormals();
    const saddle = mesh(sg, mat.saddle); saddle.position.copy(seatPost).add(V(0, 0.004, 0.02)); bike.add(saddle);
    const rail = ftube([seatPost.clone().add(V(0, 0, -0.08)), seatPost.clone().add(V(0, 0.01, 0.09))], [[0, 0.004, 0.004], [1, 0.004, 0.004]], mat.steel, 3, 8); bike.add(rail);
  }
  // potence + cintre
  const stemEnd = headTop.clone().add(piste ? V(0, 0.018, 0.135) : V(0, 0.03, 0.11));
  bike.add(ftube([headTop.clone().add(V(0, 0, -0.01)), stemEnd], [[0, 0.019, 0.02], [1, 0.016, 0.016]], mat.carbon, 4));
  const spacer = cyl(0.02, 0.025, mat.carbon); spacer.position.copy(headTop).add(V(0, 0.012, -0.007)); bike.add(spacer);
  if (!piste) { const barTop = cyl(0.0135, 0.44, mat.tape, 12); barTop.rotation.z = Math.PI / 2; barTop.position.copy(stemEnd); bike.add(barTop); }
  const clamp = cyl(0.02, 0.045, mat.carbon, 14); clamp.rotation.z = Math.PI / 2; clamp.position.copy(stemEnd); bike.add(clamp);
  const hoods = [];
  for (const s of [-1, 1]) {
    const x = s * 0.225;
    if (piste) {   // cintre de piste : arrondi dès la potence, il plonge vers l'avant puis revient à plat ; ni cocottes ni leviers, guidoline en bas seulement
      const P = [[0, 0, 0], [0.05, 0, 0.004], [0.1, -0.004, 0.022], [0.145, -0.016, 0.052], [0.172, -0.042, 0.079], [0.183, -0.078, 0.086], [0.187, -0.112, 0.068], [0.189, -0.131, 0.03], [0.19, -0.137, -0.012], [0.19, -0.14, -0.05]].map(([x, y, z]) => V(s * x, stemEnd.y + y, stemEnd.z + z));
      bike.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 48, 0.0125, 12), mat.carbon), mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.slice(5)), 28, 0.0155, 12), mat.tape));
      const bout = mesh(new THREE.SphereGeometry(0.0155, 12, 8), mat.tape); bout.position.copy(P[9]); bike.add(bout);
      hoods.push(V(s * 0.188, stemEnd.y - 0.1, stemEnd.z + 0.05)); continue;
    }
    const path = new THREE.CatmullRomCurve3([V(s * 0.215, stemEnd.y, stemEnd.z), V(x, stemEnd.y + 0.004, stemEnd.z + 0.07), V(x, stemEnd.y - 0.045, stemEnd.z + 0.115),
      V(x * (velo === 'gravel' ? 1.1 : 1), stemEnd.y - 0.12, stemEnd.z + 0.085), V(x * (velo === 'gravel' ? 1.16 : 1), stemEnd.y - 0.135, stemEnd.z + 0.005)]);
    bike.add(mesh(new THREE.TubeGeometry(path, 24, 0.0125, 10), mat.tape));
    // cocotte de frein + levier
    const hood = new Sweep(10, 12, mat.carbon, true);
    hood.update([V(x, stemEnd.y + 0.005, stemEnd.z + 0.06), V(x, stemEnd.y + 0.028, stemEnd.z + 0.095), V(x, stemEnd.y + 0.035, stemEnd.z + 0.13)],
      [[0, 0.017, 0.02], [0.6, 0.016, 0.024], [1, 0.012, 0.012]]);
    hood.mesh.frustumCulled = true; bike.add(hood.mesh);
    const lever = new THREE.CatmullRomCurve3([V(x, stemEnd.y + 0.02, stemEnd.z + 0.13), V(x, stemEnd.y - 0.04, stemEnd.z + 0.14), V(x, stemEnd.y - 0.1, stemEnd.z + 0.11)]);
    bike.add(mesh(new THREE.TubeGeometry(lever, 10, 0.006, 6), mat.alu));
    hoods.push(V(x, stemEnd.y + 0.042, stemEnd.z + 0.09));
  }
  // gaines de frein / dérailleur : des cocottes vers le cadre
  if (!piste) for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.19, stemEnd.y + 0.01, stemEnd.z + 0.08), V(s * 0.12, stemEnd.y - 0.02, stemEnd.z + 0.02), V(s * 0.03, headTop.y - 0.02, headTop.z + 0.06), V(s * 0.02, headBot.y - 0.0, headBot.z - 0.03), V(s * 0.016, headBot.y - 0.04, headBot.z - 0.07)]);
    bike.add(mesh(new THREE.TubeGeometry(c, 24, 0.0025, 5), mat.cable));
  }
  // compteur GPS sur support déporté devant le cintre
  if (!piste) { const mount = mesh(new THREE.BoxGeometry(0.02, 0.008, 0.06), mat.carbon); mount.position.copy(stemEnd).add(V(0, 0.012, 0.04)); bike.add(mount);
    const gps = mesh(new THREE.BoxGeometry(0.05, 0.016, 0.075), mat.carbon); gps.position.copy(stemEnd).add(V(0, 0.026, 0.07)); gps.rotation.x = -0.18; bike.add(gps);
    const scr = mesh(new THREE.PlaneGeometry(0.04, 0.055), mat.screen); scr.rotation.x = -Math.PI / 2 - 0.18; scr.position.copy(gps.position).add(V(0, 0.0085, 0.0)); bike.add(scr); }
  // bidon + porte-bidon
  const bottle = mesh(new THREE.LatheGeometry([V(0, -0.1, 0), V(0.034, -0.1, 0), V(0.036, -0.06, 0), V(0.032, 0.0, 0), V(0.036, 0.06, 0), V(0.033, 0.09, 0), V(0.012, 0.11, 0), V(0.008, 0.125, 0), V(0, 0.125, 0)], 20), mat.bottle);
  bottle.position.copy(BB).lerp(headBot, 0.47).add(V(0, 0.047, -0.044)); bottle.quaternion.setFromUnitVectors(UP, headBot.clone().sub(BB).normalize()); if (!piste) bike.add(bottle);
  if (!piste) { const b2 = bottle.clone(); b2.material = M(0xf2f2f0, 0.35, 0, { clearcoat: 0.5 }); b2.position.copy(BB).lerp(seatTop, 0.42).add(V(0, 0, 0.045)); b2.quaternion.setFromUnitVectors(UP, seatTop.clone().sub(BB).normalize()); bike.add(b2);
    for (const [b, p] of [[bottle, 0], [b2, 1]]) { const cage = mesh(new THREE.TorusGeometry(0.037, 0.003, 4, 16, Math.PI * 1.2), mat.carbon); cage.position.copy(b.position); cage.quaternion.copy(b.quaternion); cage.rotateX(Math.PI / 2); cage.rotateZ(p ? Math.PI * 0.9 : -Math.PI * 0.1); bike.add(cage); } }
  // roues
  // route : jantes carbone 45 mm ; gravel : jantes basses, pneus larges à flancs beiges ; chrono : roue avant profonde, roue lenticulaire à l'arrière
  const wheels = [], RIM_IN = velo === 'gravel' ? 0.05 : 0.072, rimGeo = new THREE.RingGeometry(R - RIM_IN, R - 0.024, 64, 1);
  const TIRE_R = velo === 'gravel' ? 0.021 : 0.0135;
  const tanM = M(0xa77b4a, 0.85), discM = M(0x17181b, 0.3, 0.3, { clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
  const spokeGeos = [];
  for (let k = 0; k < 20; k++) {
    const a = k / 20 * TAU, s = k % 2 ? 1 : -1;
    const A = V(s * 0.028, Math.cos(a) * 0.022, Math.sin(a) * 0.022), B = V(s * 0.006, Math.cos(a + 0.05 * s) * (R - RIM_IN + 0.002), Math.sin(a + 0.05 * s) * (R - RIM_IN + 0.002));
    const d = B.clone().sub(A), g = new THREE.CylinderGeometry(0.0011, 0.0011, d.length(), 4);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); g.translate(...A.clone().addScaledVector(d, 0.5).toArray());
    spokeGeos.push(g);
  }
  const spokes = mergeGeometries(spokeGeos);
  for (const hub of [rearHub, frontHub]) {
    const w = new THREE.Group(); w.position.copy(hub);
    const disc = (velo === 'chrono' || piste) && hub === rearHub, deep = velo === 'chrono' && !disc, batons = piste && !disc;
    const rIn = deep ? 0.115 : RIM_IN, rg = deep ? new THREE.RingGeometry(R - rIn, R - 0.024, 64, 1) : rimGeo;
    const tire = mesh(new THREE.TorusGeometry(R - TIRE_R, TIRE_R, 12, 72), mat.tire); tire.rotation.y = Math.PI / 2;
    const rimO = mesh(new THREE.CylinderGeometry(R - 0.024, R - 0.024, 0.026, 72, 1, true), mat.carbon); rimO.rotation.z = Math.PI / 2;
    const rimI = mesh(new THREE.CylinderGeometry(R - rIn, R - rIn, 0.02, 72, 1, true), mat.carbon); rimI.rotation.z = Math.PI / 2;
    w.add(tire, rimO, rimI);
    if (velo === 'gravel') for (const s of [-1, 1]) {   // flancs beiges
      const tw = mesh(new THREE.RingGeometry(R - 0.036, R - 0.011, 72, 1), tanM); tw.position.x = s * 0.0213; tw.rotation.y = s * Math.PI / 2; if (s < 0) tw.scale.x = -1; w.add(tw);
    }
    for (const s of [-1, 1]) {
      const side = mesh(disc ? new THREE.CircleGeometry(R - 0.024, 64) : rg, disc ? discM : velo === 'gravel' ? mat.carbon : mat.rim); side.position.x = s * (disc ? 0.016 : 0.0128); side.rotation.y = s * Math.PI / 2; w.add(side);   // pas de miroir : le nom sur la jante se lit des deux côtés
    }
    if (batons) {   // roue avant à cinq bâtons
      const sh = new THREE.Shape(), r0 = 0.02, r1 = R - RIM_IN + 0.004;
      sh.moveTo(-0.03, r0); sh.bezierCurveTo(-0.024, r0 + 0.05, -0.021, r1 - 0.09, -0.045, r1); sh.lineTo(0.045, r1); sh.bezierCurveTo(0.021, r1 - 0.09, 0.024, r0 + 0.05, 0.03, r0); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.009, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -0.003); g.rotateY(Math.PI / 2);
      w.add(mesh(mergeGeometries([0, 1, 2, 3, 4].map(k => g.clone().rotateX(k / 5 * TAU))), discM));
    } else if (!disc) w.add(mesh(spokes, mat.spoke));
    const hubM = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 14), mat.alu); hubM.rotation.z = Math.PI / 2; w.add(hubM);
    for (const s of [-1, 1]) { const fl = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 16), mat.alu); fl.rotation.z = Math.PI / 2; fl.position.x = s * 0.028; w.add(fl); }
    bike.add(w); wheels.push(w);
  }
  // freins sur jante
  if (!piste) for (const [p, rx] of [[frontHub.clone().addScaledVector(headBot.clone().add(V(0, -0.03, 0.02)).sub(frontHub).normalize(), R + 0.018), 0.4], [rearHub.clone().add(V(0, R + 0.01, 0.06)), -0.3]]) {
    const cal = mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 16, Math.PI), mat.carbon); cal.rotation.set(0, Math.PI / 2, Math.PI + rx); cal.position.copy(p).add(V(0, -0.01, 0)); bike.add(cal);
  }
  // transmission : plateaux dentés, cassette, chaîne, dérailleurs, manivelles, pédales
  const gear = (r, n, depth, hole = 0) => {
    const sh = new THREE.Shape();
    for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, rr = i % 2 ? r - 0.004 : r; i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, TAU, true); sh.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 4 }); g.rotateY(Math.PI / 2); g.translate(-depth / 2, 0, 0); return g;
  };
  const ringsG = new THREE.Group(); ringsG.position.copy(BB); bike.add(ringsG);
  { const r1 = mesh(gear(0.105, 52, 0.004, 0.088), mat.alu); r1.position.x = -0.05; const r2 = mesh(gear(0.073, 36, 0.004, 0.06), mat.alu); r2.position.x = -0.042; ringsG.add(r1); if (!piste) ringsG.add(r2); }
  for (let k = 0; k < 4; k++) { const arm = mesh(new THREE.BoxGeometry(0.006, 0.09, 0.016), mat.carbon); arm.position.set(-0.047, 0, 0); arm.rotation.x = k / 4 * TAU; arm.geometry.translate(0, 0.045, 0); ringsG.add(arm); }
  const cas = new THREE.Group(); cas.position.copy(rearHub); bike.add(cas);
  if (piste) { const g = mesh(gear(0.031, 14, 0.004), mat.steel); g.position.x = -0.05; cas.add(g); }   // un seul pignon, fixe
  else for (let k = 0; k < 11; k++) { const g = mesh(gear(0.025 + k * 0.0028, 11 + k * 2, 0.0018), mat.steel); g.position.x = -0.026 - (10 - k) * 0.0038; cas.add(g); }
  const chainX = -0.05;
  if (piste) {   // chaîne tendue, sans dérailleur
    const pts = [], ring = (c, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(V(chainX, c.y + Math.sin(a) * r, c.z + Math.cos(a) * r)); } };
    ring(BB, 0.103, Math.PI / 2, -Math.PI / 2, 10); ring(rearHub, 0.031, -Math.PI / 2, -Math.PI * 1.5, 6);
    bike.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 160, 0.0035, 6, true), mat.chain));
  }
  const upPul = rearHub.clone().add(V(0, -0.05, 0.012)), loPul = rearHub.clone().add(V(0, -0.115, 0.035));
  if (!piste) {
    const pts = [];
    const ring = (c, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(V(chainX, c.y + Math.sin(a) * r, c.z + Math.cos(a) * r)); } };
    ring(BB, 0.103, Math.PI / 2, -Math.PI / 2, 10);                       // devant le grand plateau
    pts.push(V(chainX, loPul.y - 0.012, loPul.z + 0.02));
    ring(loPul, 0.012, -Math.PI / 2, -Math.PI * 1.4, 3);
    ring(upPul, 0.012, Math.PI * 0.3, Math.PI * 0.75, 2);
    ring(rearHub, 0.046, -Math.PI * 0.4, -Math.PI * 1.5, 6);            // autour du pignon (par l'arrière)
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    bike.add(mesh(new THREE.TubeGeometry(curve, 160, 0.0035, 6, true), mat.chain));
    const cage = mesh(new THREE.BoxGeometry(0.004, 0.09, 0.03), mat.carbon); cage.position.copy(upPul).lerp(loPul, 0.5).add(V(chainX - 0.006, 0, 0)); cage.rotation.x = -0.35; bike.add(cage);
    for (const p of [upPul, loPul]) { const pu = cyl(0.012, 0.008, mat.carbon, 12); pu.rotation.z = Math.PI / 2; pu.position.copy(p).add(V(chainX, 0, 0)); bike.add(pu); }
    const rdBody = mesh(new THREE.BoxGeometry(0.02, 0.035, 0.05), mat.carbon); rdBody.position.copy(rearHub).add(V(-0.07, -0.025, 0.0)); rdBody.rotation.x = 0.5; bike.add(rdBody);
    const fd = mesh(new THREE.BoxGeometry(0.006, 0.03, 0.07), mat.carbon); fd.position.copy(BB).lerp(seatTop, 0.25).add(V(-0.05, 0.0, -0.035)); fd.rotation.x = 0.25; bike.add(fd);
  }
  const crank = new THREE.Group(); crank.position.copy(BB); bike.add(crank);
  const CR = 0.1725, pedals = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.rotation.x = s < 0 ? 0 : Math.PI; crank.add(arm);
    arm.add(ftube([V(s * 0.062, 0, -0.012), V(s * 0.066, 0, CR * 0.5), V(s * 0.07, 0, CR + 0.012)], [[0, 0.009, 0.02], [1, 0.007, 0.013]], mat.carbon, 8, 10));
    const p = new THREE.Group(); p.position.set(s * 0.11, 0, CR); arm.add(p);
    const pb = mesh(new THREE.BoxGeometry(0.065, 0.014, 0.075), mat.carbon); p.add(pb);
    const pa = cyl(0.006, 0.04, mat.steel, 8); pa.rotation.z = Math.PI / 2; pa.position.x = -s * 0.04; p.add(pa);
    pedals.push(p);
  }
  shadow(bike);

  // ---------- cycliste : corps MakeHuman (CC0) avec squelette ----------
  const body = new THREE.Group(); root.add(body);
  body.add(B.mesh);
  const headBone = B.bones[B.bi.head];
  // casque, lunettes, sangles : accrochés à l'os de la tête (repère de repos du crâne)
  const hat = new THREE.Group(); headBone.add(hat);
  if (!B.glb) {
    const c = B.headCenter, sz = B.headSize;   // crâne au repos (largeur, hauteur, profondeur)
    const hx = sz.x / 2 + 0.014, hy = sz.y / 2 + 0.012, hz = sz.z / 2 + 0.022;
    // coque profilée : allongée, arrière plongeant sur la nuque, flancs plus bas au-dessus des oreilles
    const hg = new THREE.SphereGeometry(1, 56, 28, 0, TAU, 0, Math.PI * 0.56);
    { const p = hg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const back = Math.max(0, -z), side = Math.abs(x);
        z *= 1.1 + 0.08 * back;                  // un peu plus long, surtout vers l'arrière
        y -= 0.12 * back * back * (1 - y);       // l'arrière descend vers la nuque
        y -= 0.04 * side * side * (1 - y);       // flancs un peu plus bas
        x *= 1 - 0.06 * back;                    // arrière légèrement effilé
        p.setXYZ(i, x, y, z);
      }
      hg.computeVertexNormals(); }
    const helm = mesh(hg, mat.helmet);
    helm.scale.set(hx * 1.03, hy * 1.24, hz * 1.02); helm.position.set(c.x, c.y - sz.y * 0.05 + hy * 0.05, c.z - 0.004); helm.rotation.x = 0.12; hat.add(helm);   // coque bombée (casque route)
    // lunettes de vélo : écran enveloppant d'une seule pièce, monture sur le haut, pont de nez, branches jusqu'aux oreilles
    const gl = new THREE.Group(); gl.position.set(c.x, c.y - sz.y * 0.39, c.z + 0.004); hat.add(gl);
    const gx = sz.x / 2 + 0.014, gz = sz.z / 2 + 0.02, PH = 1.3;   // demi-ouverture de l'écran (rad)
    const sg = new THREE.SphereGeometry(1, 48, 10, Math.PI / 2 - PH, 2 * PH, Math.PI * 0.44, Math.PI * 0.17);
    { const p = sg.attributes.position;   // bas de l'écran découpé en deux verres + échancrure du nez, bords relevés vers les tempes
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const ax = Math.abs(x), lo = Math.max(0, -y * 4 - 0.3);
        const nose = Math.exp(-(x * x) / 0.01) * 0.28 * lo;
        p.setXYZ(i, x, y + nose + 0.22 * Math.pow(ax, 3) * lo, z * (1 + 0.04 * (1 - ax)));
      }
      sg.computeVertexNormals(); }
    const lens = mesh(sg, mat.lens); lens.scale.set(gx, sz.y / 2, gz); gl.add(lens);
    const frameM = mat.sole;
    { const pts = []; for (let k = 0; k <= 24; k++) { const ph = Math.PI / 2 - PH + 2 * PH * k / 24, th = Math.PI * 0.44;
        pts.push(V(-Math.cos(ph) * Math.sin(th) * gx, Math.cos(th) * sz.y / 2 + 0.002, Math.sin(ph) * Math.sin(th) * gz)); }
      gl.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0045, 6), frameM));
      for (const s of [-1, 1]) {   // branches : du bord de l'écran jusqu'au-dessus de l'oreille, légère courbe
        const e = pts[s < 0 ? 0 : 24];
        const arm = new THREE.CatmullRomCurve3([e, V(s * (sz.x / 2 + 0.006), e.y + 0.004, e.z - 0.04), V(s * (sz.x / 2 + 0.002), e.y - 0.002, -sz.z * 0.12), V(s * (sz.x / 2 - 0.004), e.y - 0.02, -sz.z * 0.2)]);
        gl.add(mesh(new THREE.TubeGeometry(arm, 12, 0.0028, 5), frameM));
      }
      const pad = mesh(new THREE.BoxGeometry(0.014, 0.008, 0.006), frameM); pad.position.set(0, -sz.y * 0.05, gz * 0.97); gl.add(pad);
    }
    for (const s of [-1, 1]) {
      const strap = new THREE.CatmullRomCurve3([V(c.x + s * hx * 0.95, c.y - 0.0, c.z - 0.02), V(c.x + s * sz.x * 0.5, c.y - sz.y * 0.35, c.z + 0.0), V(c.x + s * sz.x * 0.32, c.y - sz.y * 0.62, c.z + sz.z * 0.12), V(c.x, c.y - sz.y * 0.68, c.z + sz.z * 0.2)]);
      hat.add(mesh(new THREE.TubeGeometry(strap, 8, 0.004, 4), mat.sole));
    }
    if (fem) {   // queue de cheval sous le casque, pivot à la nuque
      const pg = new THREE.Group(); pg.position.set(c.x, c.y - sz.y * 0.12, c.z - sz.z * 0.5); hat.add(pg);
      const pc = new THREE.CatmullRomCurve3([V(0, 0.01, 0.02), V(0, -0.03, -0.03), V(0, -0.1, -0.05), V(0, -0.17, -0.03)]);
      const pony = new THREE.Mesh(new THREE.TubeGeometry(pc, 16, 0.024, 10), mat.hair); pony.castShadow = true; pg.add(pony);
      hat.userData.pony = pg;
    }
    // cheveux visibles sous le casque (nuque)
    // cheveux courts visibles sous le casque : tempes, au-dessus des oreilles, nuque
    const hair = mesh(new THREE.SphereGeometry(0.098, 32, 14, Math.PI / 2 + 0.75, TAU - 1.5, Math.PI * 0.3, Math.PI * 0.32), mat.hair);
    hair.scale.set(sz.x / 0.182, sz.y / 0.19, sz.z / 0.182); hair.position.copy(c); hat.add(hair);
  }
  // femme (Patrick : « dos plat », pas de vagues) : colonne abaissée au niveau des reins et du milieu du dos (m), sinon le dos se casse sous les omoplates
  const DOS = B.glb && fem ? [-0.08, -0.06, 0, -0.01] : [0, 0, 0, 0];
  const SH_W = 0, HIP_W = 0, HEAD_UP = -0.5;
  const TILT_G = B.glb ? +(new URLSearchParams(location.search).get('tg') || 0.55) : 0;
  const TORSO_D = +(new URLSearchParams(location.search).get('td') || 0);
  const QS = new URLSearchParams(location.search), SWAY_K = B.glb ? +(QS.get('sk') ?? 0.3) : 1, AERO_DY = B.glb ? +(QS.get('ady') || 0.12) : 0, AERO_DZ = B.glb ? +(QS.get('adz') || 0.1) : 0;
  const REACH_D = B.glb ? Math.max(0, 0.517 - (B.L.upper + B.L.fore)) * +(new URLSearchParams(location.search).get('rf') || 1.05) : 0, _rd = new THREE.Vector3();
  shadow(body);

  // IK deux segments : renvoie la position de l'articulation intermédiaire (côté « bend »)
  const ik = (A, Cc, l1, l2, bend) => {
    const d = new THREE.Vector3().subVectors(Cc, A), dist = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, d.length()));
    const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
    const dir = d.normalize(); const p = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
    return A.clone().addScaledVector(dir, Math.cos(a) * l1).addScaledVector(p, Math.sin(a) * l1);
  };

  const PQ = (QS.get('pq') || '').split(',').length > 7 ? QS.get('pq').split(',').map(Number) : [0.3, 0.03, -0.16, 0.05, -0.048, -0.045, 0.047, 0.35];   // position du pistard (?pq= pour essais)
  let ang = 0, stand = 0, climbT = 0, effort = 0;
  // salut : la main droite quitte le cintre quelques secondes (cycliste virtuel qui nous double)
  let waveT = 0, waveW = 0, waveA = 0;
  root.userData.wave = (sec = 2.6) => { waveT = sec; };
  // petit signe de tête (deux hochements), l'autre façon de saluer
  let nodT = 0;
  root.userData.nod = (sec = 1.4) => { nodT = sec; };
  const tmp = new THREE.Vector3(), side = V(1, 0, 0), zAxis = V(0, 0, 1);
  const tubeBag = new THREE.Group(), bagGroups = [tubeBag];   // petite sacoche de tube horizontal ; groupes de sacoches à fusionner
  // ---------- bikepacking : sacoches de selle, de cadre, de cintre (visibles si chargées) ----------
  {
    const bagM2 = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.85 });
    const strapM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
    const bags = new THREE.Group(); bags.visible = false; bike.add(bags);
    // selle : fuseau qui part sous la selle vers l'arrière, un peu relevé
    const sb = new THREE.Group(); sb.position.copy(seatPost).add(V(0, -0.075, -0.03)); sb.rotation.x = -0.12; bags.add(sb);
    // 11.99 (Patrick : « assortir les autres sacoches en noir et kaki comme celle de l'avant ») : toile kaki, sangles et renforts noirs
    const fuseau = (z0, z1, m, e = 0) => {   // tranche du fuseau entre z0 (avant) et z1 (arrière), épaissie de e
      const ray = (z) => 0.04 + 0.045 * (z + 0.36) / 0.38 + e, g = new THREE.CylinderGeometry(ray(z1), ray(z0), z0 - z1, 16, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, (z0 + z1) / 2);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); p.setY(i, (y > 0 ? y * 0.45 : y * 0.95) - z * 0.15); } g.computeVertexNormals();
      sb.add(mesh(g, m));
    };
    fuseau(0.02, -0.36, bagM2); fuseau(0.022, -0.01, strapM, 0.002); fuseau(-0.1, -0.122, strapM, 0.003); fuseau(-0.2, -0.222, strapM, 0.003); fuseau(-0.31, -0.362, strapM, 0.002);
    { const cl = mesh(new THREE.BoxGeometry(0.03, 0.05, 0.05), strapM); cl.position.set(0, 0.035, 0.0); sb.add(cl); }   // attache à la tige de selle
    // cadre : prisme qui remplit le triangle avant
    const sh = new THREE.Shape(), P = (v) => [v.z, v.y];
    // bord haut collé sous le tube horizontal (Patrick : la sacoche paraissait trop basse, un vide sous le tube)
    const ttEnd = headTop.clone().add(V(0, -0.02, 0)), ttUnder = (z, gap) => { const k = (z - tt0.z) / (ttEnd.z - tt0.z); return V(0, tt0.y + (ttEnd.y - tt0.y) * k - gap, z); };
    // même sacoche (taille, forme) remontée d'un bloc : son bord haut vient sous le tube
    const a = seatTop.clone().lerp(BB, 0.12).add(V(0, -0.03, 0.03)), b = headTop.clone().lerp(headBot, 0.25).add(V(0, -0.035, -0.035));
    const c = BB.clone().lerp(headBot, 0.62).add(V(0, 0.04, -0.02)), d = BB.clone().lerp(seatTop, 0.42).add(V(0, 0, 0.035));
    const lift = Math.min(ttUnder(a.z, 0.012).y - a.y, ttUnder(b.z, 0.004).y - b.y);   // côté selle : juste sous le tube ; côté guidon : rentre dans le tube (caché)
    for (const q of [a, b, c, d]) q.y += lift;
    sh.moveTo(...P(a)); sh.lineTo(...P(b)); sh.lineTo(...P(c)); sh.lineTo(...P(d)); sh.closePath();
    const fg = new THREE.ExtrudeGeometry(sh, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    fg.rotateY(-Math.PI / 2); fg.translate(0.0275, 0, 0);
    const fb = new THREE.Group(); fb.add(mesh(fg, bagM2)); bags.add(fb);
    for (const [k0, k1] of [[0, 0.16], [0.86, 1]]) {   // bande de fermeture en haut, renfort en bas
      const q = new THREE.Shape(); q.moveTo(...P(a.clone().lerp(d, k0))); q.lineTo(...P(b.clone().lerp(c, k0))); q.lineTo(...P(b.clone().lerp(c, k1))); q.lineTo(...P(a.clone().lerp(d, k1))); q.closePath();
      const g = new THREE.ExtrudeGeometry(q, { depth: 0.058, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.009, bevelSegments: 2 }); g.rotateY(-Math.PI / 2); g.translate(0.029, 0, 0); fb.add(mesh(g, strapM));
    }
    // cintre : rouleau sous le cintre, sangles
    const hb = new THREE.Group(); hb.position.copy(stemEnd).add(V(0, -0.075, 0.05)); bags.add(hb);
    const roll = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.36, 18), bagM2); roll.rotation.z = Math.PI / 2; hb.add(roll);
    for (const x of [-0.19, 0.19]) { const cap = mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.03, 18), bagM2); cap.rotation.z = Math.PI / 2; cap.position.x = x; hb.add(cap); }
    for (const x of [-0.08, 0.08]) { const st = mesh(new THREE.TorusGeometry(0.077, 0.006, 4, 20), strapM); st.rotation.y = Math.PI / 2; st.position.x = x; hb.add(st); }
    bagGroups.push(sb, hb, fb);
    // petite sacoche de tube horizontal
    // 11.99 (Patrick : « elle est de travers ») : posée à plat sur le tube, dans sa pente, contre la potence, plus basse vers la selle
    {
      const tb = tubeBag, dir = ttEnd.clone().sub(tt0).normalize(), up = V(0, dir.z, -dir.y);
      tb.position.copy(ttEnd).addScaledVector(dir, -0.032).addScaledVector(up, 0.018); tb.rotation.x = -Math.atan2(dir.y, dir.z); bags.add(tb);
      const p = new THREE.Shape(); p.moveTo(0, 0); p.lineTo(0, 0.05); p.quadraticCurveTo(-0.002, 0.056, -0.012, 0.055); p.lineTo(-0.15, 0.036); p.quadraticCurveTo(-0.17, 0.032, -0.17, 0.018); p.lineTo(-0.17, 0); p.closePath();
      const g = new THREE.ExtrudeGeometry(p, { depth: 0.034, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2 });
      g.rotateY(-Math.PI / 2); g.translate(0.017, 0, 0); tb.add(mesh(g, bagM2));
      const q = new THREE.Shape(); q.moveTo(0, 0.04); q.lineTo(0, 0.05); q.quadraticCurveTo(-0.002, 0.056, -0.012, 0.055); q.lineTo(-0.15, 0.036); q.quadraticCurveTo(-0.165, 0.032, -0.168, 0.024); q.closePath();
      const h = new THREE.ExtrudeGeometry(q, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 }); h.rotateY(-Math.PI / 2); h.translate(0.018, 0, 0); tb.add(mesh(h, strapM));   // rabat noir
      for (const z of [-0.035, -0.135]) { const st = mesh(new THREE.TorusGeometry(0.0215, 0.003, 4, 16), strapM); st.scale.z = 3; st.position.set(0, -0.018, z); tb.add(st); }   // sangles autour du tube
    }
    // feu arrière : sur la tige de selle, ou au bout de la sacoche de selle quand elle est là
    { const k = 0.09 / (seatPost.y - seatTop.y + 0.03), on = V(0, seatPost.y - 0.09, seatPost.z + (seatTop.z + 0.008 - seatPost.z) * k - 0.031), bag = seatPost.clone().add(V(0, -0.064, -0.402));
      root.userData.rearLight = () => bags.visible ? bag : on; }
    root.userData.setBags = (kg) => {
      bags.visible = kg > 0;
      const f = Math.max(0.7, Math.min(1.25, 0.65 + kg / 16));
      sb.scale.set(f, f, 0.8 + 0.2 * f); hb.scale.set(1, f, f); fb.scale.set(1, 1, 1);
    };
  }
  // ---------- prolongateurs (option) : deux barres vers l'avant + repose-coudes ----------
  const aeroG = new THREE.Group(); aeroG.visible = false; bike.add(aeroG);
  const padY = stemEnd.y + 0.06, padZ = stemEnd.z - 0.125, PADX = 0.085;   // repose-coudes un peu en arrière du cintre (montage « ultra »)
  for (const s of [-1, 1]) {
    const ext = new THREE.CatmullRomCurve3([V(s * 0.045, stemEnd.y + 0.04, stemEnd.z - 0.15), V(s * 0.047, stemEnd.y + 0.045, stemEnd.z + 0.08), V(s * 0.048, stemEnd.y + 0.05, stemEnd.z + 0.17), V(s * 0.048, stemEnd.y + 0.08, stemEnd.z + 0.22), V(s * 0.047, stemEnd.y + 0.11, stemEnd.z + 0.235)]);
    aeroG.add(mesh(new THREE.TubeGeometry(ext, 24, 0.011, 10), mat.carbon));
    const grip = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.048, stemEnd.y + 0.05, stemEnd.z + 0.08), V(s * 0.048, stemEnd.y + 0.052, stemEnd.z + 0.18)]), 6, 0.0135, 10), mat.tape); aeroG.add(grip);
    const post = cyl(0.009, 0.05, mat.carbon, 8); post.position.set(s * PADX, stemEnd.y + 0.03, padZ); aeroG.add(post);
    const pad = mesh(new THREE.BoxGeometry(0.075, 0.018, 0.11), mat.sole); pad.position.set(s * PADX, padY - 0.004, padZ); aeroG.add(pad);
    const cup = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.11, 12, 1, true, Math.PI / 2 - 1.1 + (s < 0 ? 0 : 0), 2.2), mat.sole); cup.rotation.x = Math.PI / 2; cup.rotation.z = Math.PI; cup.position.set(s * PADX, padY + 0.03, padZ); cup.material = mat.sole; aeroG.add(cup);
    const bar = cyl(0.008, PADX * 2, mat.carbon, 8); bar.rotation.z = Math.PI / 2; bar.position.set(0, stemEnd.y + 0.012, padZ); if (s > 0) aeroG.add(bar);
  }
  let aeroOn = false, aeroW = 0;
  root.userData.setAero = (on) => { aeroOn = !piste && (!!on || velo === 'chrono'); aeroG.visible = aeroOn; };   // vélo chrono : prolongateurs toujours montés ; vélo de piste : jamais
  root.userData.velo = velo;
  root.userData.veloG = bike;
  root.userData.cadre = { tige: seatPost.distanceTo(seatTop), selle: seatPost.y, cintre: stemEnd.y, jeuRoue: new THREE.Line3(BB, headBot).closestPointToPoint(frontHub, true, V(0, 0, 0)).distanceTo(frontHub) - R - 0.031, sacoche: tubeBag.rotation.x, tube: -Math.atan2(headTop.y - 0.02 - tt0.y, headTop.z - tt0.z) };   // contrôlé par tests/regression/cycliste-femme.cjs
  root.userData.aeroW = () => aeroW;
  // ---------- lampe frontale sur le casque, feu avant sous le compteur ----------
  // 12.75 : visibles de jour aussi (prises dans les sacoches, voir nightlights.js), donc posées contre le casque et fixées au cintre
  {
    const c = B.headCenter, sz = B.headSize;
    const verre = () => new THREE.MeshStandardMaterial({ color: 0xd9e2ea, roughness: 0.12, metalness: 0.35, emissive: 0xfff6e0, emissiveIntensity: 0 });
    const boitier = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.45, metalness: 0.2 }), cerclage = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.3, metalness: 0.75 });
    // surface du casque : points au repos, repère de l'os de la tête
    const pts = [];
    if (B.glb) {
      const P = B.mesh.geometry.attributes.position, h0 = B.restHead[B.bi.head];
      for (let i = 0; i < P.count; i++) { const y = P.getY(i) - h0.y; if (y > c.y && y < c.y + sz.y) { const x = P.getX(i) - h0.x, z = P.getZ(i) - h0.z; if (Math.abs(x - c.x) < sz.x && Math.abs(z - c.z) < sz.z) pts.push(x, y, z); } }
    } else {
      hat.updateMatrix(); const h = hat.children[0]; h.updateMatrix(); const P = h.geometry.attributes.position, v = V();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(h.matrix); pts.push(v.x, v.y, v.z); }
    }
    const devant = (y, e) => { let z = -9; for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i] - c.x) < 0.03 && Math.abs(pts[i + 1] - y) < e && pts[i + 2] > z) z = pts[i + 2]; return z; };
    let haut = -9; for (let i = 1; i < pts.length; i += 3) if (pts[i] > haut) haut = pts[i];
    const y0 = haut - 0.075, z0 = devant(y0, 0.01), pente = Math.atan2(devant(y0 - 0.02, 0.01) - devant(y0 + 0.02, 0.01), 0.04);
    const lamp = new THREE.Group(); lamp.position.set(c.x, y0, z0); hat.add(lamp);
    const vis = new THREE.Group(); vis.visible = false; lamp.add(vis);
    // sangle : fait le tour du casque, un peu plus basse derrière
    const N = 28, PL = 0.12, r = new Array(N).fill(0), zc = c.z;
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i] - c.x, z = pts[i + 2] - zc; if (Math.abs(pts[i + 1] - (y0 + (z - (z0 - zc)) * PL)) > 0.013) continue;
      const k = Math.round(Math.atan2(x, z) / TAU * N + N) % N, d = Math.hypot(x, z); if (d > r[k]) r[k] = d;
    }
    for (let k = 0; k < N; k++) if (!r[k]) r[k] = Math.max(r[(k + 1) % N], r[(k + N - 1) % N]) || z0 - zc;
    const tour = r.map((d, k) => { const m = Math.max(d, (r[(k + 1) % N] + r[(k + N - 1) % N]) / 2), t = k / N * TAU; return V(Math.sin(t) * m, 0, Math.cos(t) * m); });
    const sg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tour, true), 72, 0.0035, 6, true); sg.scale(1, 2.4, 1);
    { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (p.getZ(i) - (z0 - zc)) * PL); }
    const sangle = mesh(sg, boitier); sangle.position.z = zc - z0; vis.add(sangle);
    // lampe : platine contre le casque, boîtier rond, cerclage, verre clair ; orientée vers la route
    const plat = mesh(new THREE.BoxGeometry(0.046, 0.034, 0.012), boitier); plat.rotation.x = -pente; vis.add(plat);
    const corps = new THREE.Group(); corps.position.set(0, 0, 0.004); corps.rotation.x = 0.2; vis.add(corps);
    const fut = mesh(new THREE.CylinderGeometry(0.0185, 0.021, 0.034, 20), boitier); fut.rotation.x = Math.PI / 2; fut.position.z = 0.012; corps.add(fut);
    const ann = mesh(new THREE.TorusGeometry(0.0165, 0.0028, 8, 24), cerclage); ann.position.z = 0.029; corps.add(ann);
    const lensM = verre(), ln = new THREE.Mesh(new THREE.CircleGeometry(0.0158, 20), lensM); ln.position.z = 0.0298; corps.add(ln);
    root.userData.headlamp = { anchor: lamp, lensM, parts: [vis] };
    // feu avant : sous le compteur, au bout du même support (au-dessus de la sacoche de cintre, sous les prolongateurs)
    const feu = new THREE.Group(); feu.visible = false; feu.position.copy(stemEnd).add(V(0, -0.006, 0.105)); bike.add(feu);
    const fc = mesh(new THREE.CylinderGeometry(0.0175, 0.0155, 0.07, 20), boitier); fc.rotation.x = Math.PI / 2; feu.add(fc);
    const fa = mesh(new THREE.TorusGeometry(0.0155, 0.003, 8, 24), cerclage); fa.position.z = 0.035; feu.add(fa);
    const fm = verre(), fl = new THREE.Mesh(new THREE.CircleGeometry(0.0148, 20), fm); fl.position.z = 0.036; feu.add(fl);
    const patte = mesh(new THREE.BoxGeometry(0.014, 0.02, 0.03), boitier); patte.position.set(0, 0.018, -0.012); feu.add(patte);
    root.userData.frontLight = { group: feu, lensM: fm };
  }
  // ---------- 🎒 équipement : sac d'hydratation (dos) et vestes (imperméable, doudoune) ----------
  {
    const sp = B.bi.spine03 ?? B.bi.spine02, P = B.mesh.geometry.attributes.position, h0 = B.restHead[sp];
    let zb = 0;   // surface du dos (z le plus petit) à hauteur de l'os
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (Math.abs(x) < 0.08 && Math.abs(y - (h0.y - 0.05)) < 0.06 && z < zb) zb = z; }
    const pack = new THREE.Group(); pack.visible = false; B.bones[sp].add(pack);
    pack.position.set(0, -0.06, zb - h0.z - 0.012);
    if (B.glb && fem) { pack.position.set(0, -0.06, zb - h0.z + 0.012); pack.rotation.x = -0.35; pack.scale.setScalar(0.88); }   // dos plus court et plus arrondi : sac plus petit, couché sur le dos
    const packM = new THREE.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.8 }), strapM = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.9 });
    const bag = mesh(new THREE.CapsuleGeometry(0.1, 0.16, 4, 12), packM); bag.scale.set(1.1, 1, 0.55); pack.add(bag);
    const lid = mesh(new THREE.BoxGeometry(0.17, 0.05, 0.025), strapM); lid.position.set(0, 0.06, -0.035); pack.add(lid);
    for (const sx of [-1, 1]) { const st = mesh(new THREE.BoxGeometry(0.03, 0.3, 0.008), strapM); st.position.set(sx * 0.075, 0.05, 0.03); st.rotation.x = -0.25; pack.add(st); }
    const hose = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 6), strapM); hose.position.set(0.1, 0.12, 0.02); hose.rotation.set(-0.5, 0, -0.35); pack.add(hose);
    root.userData.setKit = (k) => {
      if (!k) return;
      pack.visible = !!k.camel;
      const C = COAT, col = k.coat === 'rain' ? [0.78, 0.95, 0.08] : k.coat === 'puffy' ? [0.09, 0.1, 0.13] : null;
      C.uCoat.value.set(col ? col[0] : 0, col ? col[1] : 0, col ? col[2] : 0, col ? 1 : 0);
      C.uPuff.value = k.coat === 'puffy' ? 0.014 : k.coat === 'rain' ? 0.004 : 0;
      C.uQuilt.value = k.coat === 'puffy' ? 1 : 0;
      C.uGlove.value = k.gloves ? 1 : 0;
    };
  }
  const contact = contactShadow(rearHub.z, frontHub.z, R); let leanStop = false;
  root.userData.animate = (dt, speed, cadence, grade = 0, power = 0) => {
    for (const w of wheels) w.rotation.x += speed / R * dt;
    // 12.33 : penché dans un virage (main.js). Au-delà d'environ 28° la pédale intérieure toucherait la route : comme en vrai,
    // on arrête de pédaler ; en roue libre dans un virage, le pied extérieur descend et le porte.
    const lean = root.userData.penche || 0;
    contact.rotation.z = -lean; contact.children[0].rotation.z = lean;   // l'ombre sous les pneus reste à plat sur la route
    leanStop = Math.abs(lean) > (leanStop ? 0.40 : 0.49);
    const pedaling = cadence > 0 && speed > 0.4 && !leanStop;
    ang += (pedaling ? cadence / 60 * TAU : 0) * dt;
    if (!pedaling && !piste && speed > 2 && Math.abs(lean) > 0.17) {
      const reste = (((lean > 0 ? -Math.PI / 2 : Math.PI / 2) - ang) % TAU + TAU) % TAU;   // toujours vers l'avant (roue libre)
      if (reste < TAU - 0.05) ang += Math.min(reste, dt * 7);
    }
    crank.rotation.x = ang; ringsG.rotation.x = ang;
    for (const p of pedals) p.rotation.x = -ang - p.parent.rotation.x;   // pédales à plat
    // danseuse : forte pente ET grosse puissance
    // danseuse : très forte pente ; pente moyenne = par moments (15 s toutes les 45 s) ; sprint
    climbT = grade > 0.06 ? climbT + dt : 0;
    const ftp = root.userData.ftp || 200;
    const wantStand = pedaling && power > 60 && (grade > 0.1 || (grade > 0.07 && climbT % 45 > 30) || power > 1.5 * ftp) ? 1 : 0;
    stand += (wantStand - stand) * Math.min(1, dt * 2.5);
    // Patrick (2026-12-30) : « il se dandine tellement que les jambes passent de l'autre côté du tube horizontal ».
    // Puis « il ne se dandine plus assez, un juste milieu ». Le vélo penche moins (4,6°) et du bon côté : à l'opposé de la jambe qui pousse, le tube s'écarte donc de la cuisse
    // (avant, il penchait vers elle et la cuisse le traversait de 7 cm). Contrôle : tests/regression/danseuse.cjs
    const roll = -stand * 0.08 * Math.sin(ang);
    bike.rotation.z = roll;
    // bassin, épaules, dos voûté : cibles en coordonnées du vélo
    // effort : au-delà d'environ 70 % de la FTP, les épaules roulent et le buste balance avec chaque coup de pédale
    effort += (Math.max(0, Math.min(1, (power / ftp - 0.7) / 0.6)) * (pedaling ? 1 : 0) - effort) * Math.min(1, dt * 1.5);
    const sway = Math.sin(ang) * (0.008 + stand * 0.038 + effort * 0.012 * (1 - 0.7 * stand)) * (stand > 0.05 ? 1 : SWAY_K);   // Patrick : bassin du cycliste homme qui roulait trop en selle
    // position allongée sur les prolongateurs : sur le plat et les faux plats, assis
    aeroW += ((aeroOn && grade < 0.045 && stand < 0.05 && pedaling ? 1 : 0) - aeroW) * Math.min(1, dt * 1.8);
    const aw = aeroW * aeroW * (3 - 2 * aeroW);
    const tilt0 = 0.42 + TILT_G - stand * (B.glb ? +(new URLSearchParams(location.search).get('ts') || 0.05) : 0.25) + aw * 0.14 + (piste ? PQ[0] : 0);   // bassin moins basculé : dos droit, à peine arrondi (pas cambré)
    const pq0 = new THREE.Quaternion().setFromAxisAngle(X, tilt0);
    const hipJ = V(sway * 0.5, hipY + stand * 0.12 + 0.004 * Math.abs(Math.cos(ang)), HIP_Z + stand * (B.glb ? 0.08 : 0.2) + aw * 0.04);
    const hipC = hipJ.clone().sub(B.hipOff.clone().applyQuaternion(pq0));   // bassin placé pour que la hanche tombe juste au-dessus de la selle
    const pump = effort * (1 - stand);   // en selle : épaules qui plongent, assis la tête reste stable
    const shC = V(sway * 0.3 + pump * 0.018 * Math.sin(ang), 1.275 - FRONT_DY + stand * 0.12 - pump * 0.012 * Math.abs(Math.sin(ang)) - effort * 0.01, 0.29 + stand * 0.03 + effort * 0.008);
    shC.lerp(V(sway * 0.3, padY + 0.31 - AERO_DY, padZ + 0.2 - AERO_DZ * 0.5), aw);   // bras plus courts (nouveau corps) : épaules plus bas, coudes posés   // épaules juste au-dessus des repose-coudes
    if (piste) shC.set(shC.x, hipY + PQ[1] + stand * 0.1 - pump * 0.012 * Math.abs(Math.sin(ang)), stemEnd.z + PQ[2] + stand * 0.03 + effort * 0.008);   // pistard : dos presque à plat, épaules au-dessus du cintre
    if (B.glb) shC.addScaledVector(_rd.copy(shC).sub(hipC).normalize(), TORSO_D * (1 - aw));   // buste plus long que l'ancien corps : épaules plus loin, pas de tassement
    if (REACH_D > 0 && !piste) shC.addScaledVector(_rd.set(0, stemEnd.y + 0.077, stemEnd.z + 0.02).sub(shC).normalize(), REACH_D * (1 - aw));   // bras plus courts : épaules un peu plus en avant et plus bas
    // Patrick (2026-12-30) : « les bras plus souples, pas tendus sur le guidon ». En danseuse le guidon s'éloignait d'une main quand le vélo penche
    // (bras à 173°, main qui quittait la cocotte de 5 cm) : épaules un peu plus basses et en avant, qui accompagnent le guidon. Coudes entre 145 et 157°.
    if (B.glb && !piste) { shC.y -= stand * (fem ? 0.03 : 0.06); shC.z += stand * 0.02; }
    shC.x += stand * 0.04 * Math.sin(ang);
    side.set(1, 0, 0).applyAxisAngle(zAxis, roll * 1.5).applyAxisAngle(UP, sway * 2 * (1 - stand)).applyAxisAngle(zAxis, pump * 0.09 * SWAY_K * Math.sin(ang));
    const pelvisQ = pq0.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(UP, sway * 2));
    const headTop = shC.clone().add(V(0, 0.245, 0.175 + stand * 0.02));   // tête relevée : le regard porte sur la route devant
    const curve = new THREE.CatmullRomCurve3([hipC.clone().add(V(0, 0.03, 0.02)), hipC.clone().lerp(shC, 0.2).add(V(0, 0.095 + stand * 0.02 + DOS[0], -0.01)), hipC.clone().lerp(shC, 0.55).add(V(0, 0.075 + stand * 0.02 + DOS[1], 0)), shC.clone().add(V(0, 0.03 + DOS[2], 0)), shC.clone().add(V(0, 0.1 + DOS[3], 0.09)), headTop], false, 'centripetal');
    waveT = Math.max(0, waveT - dt); waveA += dt;
    waveW += ((waveT > 0 ? 1 : 0) - waveW) * Math.min(1, dt * 5);
    const ankles = [], toes = [], wrists = [], handsT = [];
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const a = ang + (s < 0 ? 0 : Math.PI);
      const ped = V(s * 0.1, BB.y - CR * Math.sin(a), BB.z + CR * Math.cos(a));
      tmp.copy(ped).applyAxisAngle(zAxis, roll);
      const ankleTilt = -0.25 + 0.3 * Math.sin(a + 0.6);
      ankles.push(tmp.clone().add(V(0, 0.085 * Math.cos(ankleTilt), -0.07 + 0.04 * Math.sin(ankleTilt))));
      toes.push(tmp.clone().add(V(0, 0.035, 0.11)));
      const hd = hoods[i].clone().applyAxisAngle(zAxis, roll);
      const wr = hd.clone().add(V(s * 0.012, B.glb ? 0.012 : 0.035, -0.07)), hn = hd.clone().add(V(-s * 0.005, 0.0, 0.08)); if (piste) { wr.copy(hd).add(V(0, PQ[3], PQ[4])); hn.copy(hd).add(V(0, PQ[5], PQ[6])); }   // mains au creux du cintre
      if (aw > 0) { wr.lerp(V(s * 0.05, stemEnd.y + 0.08, stemEnd.z + 0.1 - AERO_DZ).applyAxisAngle(zAxis, roll), aw); hn.lerp(V(s * 0.045, stemEnd.y + 0.075, stemEnd.z + 0.19 - AERO_DZ).applyAxisAngle(zAxis, roll), aw); }
      if (s < 0 && waveW > 0.01) {   // main droite levée sur le côté, à hauteur d'épaule, petit signe
        const ww = waveW * waveW * (3 - 2 * waveW), wob = 0.03 * Math.sin(waveA * 8) * ww;
        const wrU = V(s * (0.34 + wob), shC.y + 0.06, shC.z + 0.1), hnU = wrU.clone().add(V(s * 0.02, 0.11, 0.03));
        wr.lerp(wrU, ww); hn.lerp(hnU, ww);
      }
      wrists.push(wr); handsT.push(hn);
    }
    B.pose({ root: hipC, pelvisQ, side, curve, ankles, toes, wrists, hands: handsT });
    headBone.rotateZ(-lean * 0.45);   // la tête se redresse vers l'horizon
    headBone.rotateX(HEAD_UP - aw * 0.3 - (piste ? PQ[7] : 0));
    if (nodT > 0) { nodT = Math.max(0, nodT - dt); headBone.rotateX(0.3 * Math.sin(Math.PI * Math.min(1, nodT / 1.4) * 2) ** 2); }   // le cou se tend, la tête se relève : le regard porte loin devant
    if (hat.userData.pony) { const pg = hat.userData.pony; pg.rotation.set(Math.min(0.5, speed * 0.04), 0, Math.sin(ang) * 0.12 + roll); }
  };
  // fusion des pièces fixes (vélo, roues, cassette, plateaux, casque, lunettes) : mêmes matières, mêmes positions
  root.add(contact);
  for (const g of [bike, ...wheels, cas, ringsG, hat, ...hat.children.filter(c => c.isGroup && c !== hat.userData.pony)]) mergeStatic(g);
  for (const g of bagGroups) mergeStatic(g);
  if (look.shadowProxy && !NOMERGE && !NOPROXY) {
    for (const g of [bike, ...wheels, hat, ...hat.children.filter(c => c.isGroup && c !== hat.userData.pony)]) shadowProxy(g);
    // corps : une seule passe d'ombre au lieu d'une par matière (peau, maillot, cuissard…), même squelette
    const bm = B.mesh, src = bm.geometry, sg = new THREE.BufferGeometry();
    for (const k of ['position', 'skinIndex', 'skinWeight']) if (src.attributes[k]) sg.setAttribute(k, src.attributes[k]);
    if (src.index) sg.setIndex(src.index);
    sg.boundingSphere = src.boundingSphere;
    const sm = new THREE.SkinnedMesh(sg, new THREE.MeshBasicMaterial());
    sm.position.copy(bm.position); sm.quaternion.copy(bm.quaternion); sm.scale.copy(bm.scale);
    sm.frustumCulled = false; sm.castShadow = true; sm.visible = false; sm.name = 'ombreCorps';
    bm.parent.add(sm); sm.bind(bm.skeleton, bm.bindMatrix);
    bm.castShadow = false; SHADOW_ONLY.add(sm);
  }
  root.userData.animate(0, 0, 0);
  return root;
}
