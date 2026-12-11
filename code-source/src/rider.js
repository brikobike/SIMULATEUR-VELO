// Cycliste et vélo de route en 3D, orientés vers +z (x à gauche du cycliste vu de derrière : -x = droite).
// v6 : corps « continu » (tronc, jambes, bras = surfaces lisses déformées à chaque image, sans boules
// aux articulations), maillot / cuissard / chaussettes peints en texture, vélo à tubes profilés,
// roues carbone à rayons, transmission complète.
// Animation : pédalage synchronisé sur la cadence (cinématique inverse), roues, balancement du bassin,
// danseuse dans les fortes pentes à forte puissance.
import * as THREE from 'three';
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
const helmetTex = () => canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = C.white; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c21a2b'; g.fillRect(0, h * 0.02, w, h * 0.05);
  // aérations : fentes avant-arrière (le long des méridiens, côté dessus)
  g.fillStyle = '#16171a';
  for (let k = 0; k < 14; k++) {
    const u = (k + 0.5) / 14, len = h * (0.22 + 0.08 * Math.sin(k * 1.7));
    g.beginPath(); g.ellipse(u * w, h * 0.33, 9, len / 2, 0, 0, TAU); g.fill();
  }
  g.fillStyle = '#c21a2b'; g.fillRect(0, h * 0.86, w, h * 0.14);
});
const rimTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e9e9e9'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const rad = w / 2 * 0.81, txt = 'CORSICA  45  CARBON';
  for (const base of [0, Math.PI]) {
    let a = base - 0.75;
    for (const ch of txt) { g.save(); g.translate(w / 2 + Math.cos(a) * rad, h / 2 + Math.sin(a) * rad); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); a += 0.085; }
  }
});
// tube diagonal : décor « CORSICA » sur les deux flancs (u = 0 et u = 0.5), v le long du tube
const downTubeTex = (base) => canvasTex(256, 1024, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.fillStyle = C.white; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const u of [0.25, 0.75]) { g.save(); g.translate(u * w, h * 0.5); g.rotate(-Math.PI / 2); g.fillText('CORSICA', 0, 0); g.restore(); }
  g.fillStyle = '#111'; g.fillRect(0, h * 0.86, w, h * 0.14);
});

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
export function makeRider(jersey = 0, look = {}) {
  const J = JERSEYS[jersey % JERSEYS.length], fem = look.sex === 'f';
  const root = new THREE.Group();      // posé au sol, suit la route
  const bike = new THREE.Group();      // inclinaison latérale du vélo en danseuse
  root.add(bike);
  const M = (c, r = 0.6, m = 0, x = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...x });
  const dtTex = downTubeTex('#' + J.frame.toString(16).padStart(6, '0')); dtTex.offset.x = 0.25; dtTex.wrapS = THREE.RepeatWrapping;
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
    helmet: M(0xffffff, 0.3, 0, { clearcoat: 1, clearcoatRoughness: 0.1, map: helmetTex(), side: THREE.DoubleSide }),
    lens: M(0x1a1024, 0.05, 0.9, { clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [250, 600] }),
    shoe: M(0xf5f5f3, 0.4, 0, { clearcoat: 0.6 }), sole: M(0x111111, 0.5, 0.2), glove: M(0x18191b, 0.8),
    saddle: M(0x161616, 0.55, 0, { clearcoat: 0.3 }), bottle: M(0x2b8fd6, 0.3, 0, { transmission: 0, clearcoat: 0.5 }),
  };
  const shadow = (o) => { o.traverse(m => { if (m.isMesh) m.castShadow = true; }); return o; };
  const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; return o; };
  // tube fixe profilé
  const ftube = (pts, keys, m, rings = 12, segs = 16, caps = true) => { const s = new Sweep(rings, segs, m, caps); s.update(pts, keys); s.mesh.frustumCulled = true; s.geo.computeBoundingSphere(); return s.mesh; };
  const cyl = (r, h, m, seg = 16) => mesh(new THREE.CylinderGeometry(r, r, h, seg), m);

  // ---------- vélo ----------
  const R = 0.336;
  const rearHub = V(0, R, -0.405), frontHub = V(0, R, 0.585), BB = V(0, 0.268, 0);
  const seatTop = V(0, 0.80, -0.155), headTop = V(0, 0.855, 0.405), headBot = V(0, 0.70, 0.455);
  const F = mat.frame;
  const tt0 = seatTop.clone().add(V(0, -0.025, 0.01));
  bike.add(ftube([tt0, tt0.clone().lerp(headTop, 0.5).add(V(0, 0.004, 0)), headTop.clone().add(V(0, -0.02, 0))], [[0, 0.016, 0.017], [1, 0.018, 0.021]], F));   // tube horizontal
  bike.add(ftube([BB.clone().add(V(0, 0.01, 0.01)), BB.clone().lerp(headBot, 0.5), headBot.clone().add(V(0, 0.01, -0.01))], [[0, 0.026, 0.03], [0.3, 0.021, 0.03], [1, 0.024, 0.031]], mat.frameDT, 16, 24)); // diagonal
  bike.add(ftube([BB, BB.clone().lerp(seatTop, 0.5), seatTop], [[0, 0.024, 0.028], [0.4, 0.018, 0.026], [1, 0.017, 0.022]], F));                      // tube de selle
  bike.add(ftube([headBot.clone().add(headBot.clone().sub(headTop).multiplyScalar(0.15)), headTop.clone().add(headTop.clone().sub(headBot).multiplyScalar(0.1))], [[0, 0.026, 0.03], [1, 0.021, 0.024]], F, 6)); // douille
  const seatJ = BB.clone().lerp(seatTop, 0.8);
  for (const s of [-1, 1]) {
    const hub = rearHub.clone().add(V(s * 0.062, 0, 0));
    bike.add(ftube([BB.clone().add(V(s * 0.03, -0.005, -0.03)), BB.clone().lerp(hub, 0.5).add(V(s * 0.04, -0.01, 0)), hub], [[0, 0.012, 0.019], [1, 0.008, 0.011]], F, 10, 12)); // bases
    bike.add(ftube([seatJ.clone().add(V(s * 0.016, 0, -0.015)), seatJ.clone().lerp(hub, 0.5).add(V(s * 0.035, 0, 0)), hub], [[0, 0.009, 0.012], [1, 0.007, 0.009]], F, 10, 12)); // haubans
    const fh = frontHub.clone().add(V(s * 0.05, 0, 0));
    bike.add(ftube([headBot.clone().add(V(s * 0.03, -0.02, 0)), headBot.clone().lerp(fh, 0.5).add(V(s * 0.012, 0, 0.035)), fh], [[0, 0.012, 0.022], [1, 0.008, 0.011]], mat.carbon, 12, 12)); // fourche
    // pattes
    const drop = mesh(new THREE.BoxGeometry(0.008, 0.03, 0.03), mat.carbon); drop.position.copy(hub); bike.add(drop);
  }
  const crown = mesh(new THREE.BoxGeometry(0.085, 0.03, 0.05), mat.carbon); crown.position.copy(headBot).add(V(0, -0.03, 0.005)); crown.rotation.x = -0.3; bike.add(crown);
  const bbShell = cyl(0.026, 0.085, F, 20); bbShell.rotation.z = Math.PI / 2; bbShell.position.copy(BB); bike.add(bbShell);
  // tige de selle + selle
  const seatPost = seatTop.clone().add(V(0, 0.175, -0.055));
  bike.add(ftube([seatTop.clone().add(V(0, -0.03, 0.008)), seatPost], [[0, 0.0135, 0.019], [1, 0.0135, 0.019]], mat.carbon, 4));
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
  const stemEnd = headTop.clone().add(V(0, 0.03, 0.11));
  bike.add(ftube([headTop.clone().add(V(0, 0, -0.01)), stemEnd], [[0, 0.019, 0.02], [1, 0.016, 0.016]], mat.carbon, 4));
  const spacer = cyl(0.02, 0.025, mat.carbon); spacer.position.copy(headTop).add(V(0, 0.012, -0.007)); bike.add(spacer);
  const barTop = cyl(0.0135, 0.39, mat.tape, 12); barTop.rotation.z = Math.PI / 2; barTop.position.copy(stemEnd); bike.add(barTop);
  const clamp = cyl(0.02, 0.045, mat.carbon, 14); clamp.rotation.z = Math.PI / 2; clamp.position.copy(stemEnd); bike.add(clamp);
  const hoods = [];
  for (const s of [-1, 1]) {
    const x = s * 0.2;
    const path = new THREE.CatmullRomCurve3([V(s * 0.19, stemEnd.y, stemEnd.z), V(x, stemEnd.y + 0.004, stemEnd.z + 0.07), V(x, stemEnd.y - 0.045, stemEnd.z + 0.115),
      V(x, stemEnd.y - 0.12, stemEnd.z + 0.085), V(x, stemEnd.y - 0.135, stemEnd.z + 0.005)]);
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
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.19, stemEnd.y + 0.01, stemEnd.z + 0.08), V(s * 0.12, stemEnd.y - 0.02, stemEnd.z + 0.02), V(s * 0.03, headTop.y - 0.02, headTop.z + 0.06), V(s * 0.02, headBot.y - 0.0, headBot.z - 0.03), V(s * 0.016, headBot.y - 0.04, headBot.z - 0.07)]);
    bike.add(mesh(new THREE.TubeGeometry(c, 24, 0.0025, 5), mat.cable));
  }
  // compteur GPS sur support déporté devant le cintre
  { const mount = mesh(new THREE.BoxGeometry(0.02, 0.008, 0.06), mat.carbon); mount.position.copy(stemEnd).add(V(0, 0.012, 0.04)); bike.add(mount);
    const gps = mesh(new THREE.BoxGeometry(0.05, 0.016, 0.075), mat.carbon); gps.position.copy(stemEnd).add(V(0, 0.026, 0.07)); gps.rotation.x = -0.18; bike.add(gps);
    const scr = mesh(new THREE.PlaneGeometry(0.04, 0.055), mat.screen); scr.rotation.x = -Math.PI / 2 - 0.18; scr.position.copy(gps.position).add(V(0, 0.0085, 0.0)); bike.add(scr); }
  // bidon + porte-bidon
  const bottle = mesh(new THREE.LatheGeometry([V(0, -0.1, 0), V(0.034, -0.1, 0), V(0.036, -0.06, 0), V(0.032, 0.0, 0), V(0.036, 0.06, 0), V(0.033, 0.09, 0), V(0.012, 0.11, 0), V(0.008, 0.125, 0), V(0, 0.125, 0)], 20), mat.bottle);
  bottle.position.copy(BB).lerp(headBot, 0.45).add(V(0, 0.04, -0.02)); bottle.quaternion.setFromUnitVectors(UP, headBot.clone().sub(BB).normalize()); bike.add(bottle);
  { const b2 = bottle.clone(); b2.material = M(0xf2f2f0, 0.35, 0, { clearcoat: 0.5 }); b2.position.copy(BB).lerp(seatTop, 0.42).add(V(0, 0, 0.045)); b2.quaternion.setFromUnitVectors(UP, seatTop.clone().sub(BB).normalize()); bike.add(b2);
    for (const [b, p] of [[bottle, 0], [b2, 1]]) { const cage = mesh(new THREE.TorusGeometry(0.037, 0.003, 4, 16, Math.PI * 1.2), mat.carbon); cage.position.copy(b.position); cage.quaternion.copy(b.quaternion); cage.rotateX(Math.PI / 2); cage.rotateZ(p ? Math.PI * 0.9 : -Math.PI * 0.1); bike.add(cage); } }
  // roues
  const wheels = [], rimGeo = new THREE.RingGeometry(R - 0.072, R - 0.024, 64, 1);
  const spokeGeos = [];
  for (let k = 0; k < 20; k++) {
    const a = k / 20 * TAU, s = k % 2 ? 1 : -1;
    const A = V(s * 0.028, Math.cos(a) * 0.022, Math.sin(a) * 0.022), B = V(s * 0.006, Math.cos(a + 0.05 * s) * (R - 0.07), Math.sin(a + 0.05 * s) * (R - 0.07));
    const d = B.clone().sub(A), g = new THREE.CylinderGeometry(0.0011, 0.0011, d.length(), 4);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); g.translate(...A.clone().addScaledVector(d, 0.5).toArray());
    spokeGeos.push(g);
  }
  const spokes = mergeGeometries(spokeGeos);
  for (const hub of [rearHub, frontHub]) {
    const w = new THREE.Group(); w.position.copy(hub);
    const tire = mesh(new THREE.TorusGeometry(R - 0.0135, 0.0135, 12, 72), mat.tire); tire.rotation.y = Math.PI / 2;
    const rimO = mesh(new THREE.CylinderGeometry(R - 0.024, R - 0.024, 0.026, 72, 1, true), mat.carbon); rimO.rotation.z = Math.PI / 2;
    const rimI = mesh(new THREE.CylinderGeometry(R - 0.072, R - 0.072, 0.02, 72, 1, true), mat.carbon); rimI.rotation.z = Math.PI / 2;
    w.add(tire, rimO, rimI);
    for (const s of [-1, 1]) {
      const side = mesh(rimGeo, mat.rim); side.position.x = s * 0.0128; side.rotation.y = s * Math.PI / 2; if (s < 0) side.scale.x = -1; w.add(side);
    }
    w.add(mesh(spokes, mat.spoke));
    const hubM = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 14), mat.alu); hubM.rotation.z = Math.PI / 2; w.add(hubM);
    for (const s of [-1, 1]) { const fl = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 16), mat.alu); fl.rotation.z = Math.PI / 2; fl.position.x = s * 0.028; w.add(fl); }
    bike.add(w); wheels.push(w);
  }
  // freins sur jante
  for (const [p, rx] of [[frontHub.clone().add(V(0, R + 0.012, -0.035)), 0.4], [rearHub.clone().add(V(0, R + 0.01, 0.06)), -0.3]]) {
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
  { const r1 = mesh(gear(0.105, 52, 0.004, 0.088), mat.alu); r1.position.x = -0.05; const r2 = mesh(gear(0.073, 36, 0.004, 0.06), mat.alu); r2.position.x = -0.042; ringsG.add(r1, r2); }
  for (let k = 0; k < 4; k++) { const arm = mesh(new THREE.BoxGeometry(0.006, 0.09, 0.016), mat.carbon); arm.position.set(-0.047, 0, 0); arm.rotation.x = k / 4 * TAU; arm.geometry.translate(0, 0.045, 0); ringsG.add(arm); }
  const cas = new THREE.Group(); cas.position.copy(rearHub); bike.add(cas);
  for (let k = 0; k < 11; k++) { const g = mesh(gear(0.025 + k * 0.0028, 11 + k * 2, 0.0018), mat.steel); g.position.x = -0.026 - (10 - k) * 0.0038; cas.add(g); }
  const chainX = -0.05;
  const upPul = rearHub.clone().add(V(0, -0.05, 0.012)), loPul = rearHub.clone().add(V(0, -0.115, 0.035));
  {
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

  // ---------- cycliste ----------
  const body = new THREE.Group(); root.add(body);
  const torso = new Sweep(40, 28, mat.torso), legSw = [new Sweep(40, 18, mat.leg), new Sweep(40, 18, mat.leg)], armSw = [new Sweep(30, 14, mat.arm), new Sweep(30, 14, mat.arm)];
  body.add(torso.mesh, ...legSw.map(s => s.mesh), ...armSw.map(s => s.mesh));
  const TK = fem
    ? [[0, 0.05, 0.04], [0.07, 0.158, 0.118], [0.16, 0.17, 0.122], [0.3, 0.132, 0.094], [0.45, 0.14, 0.104], [0.6, 0.158, 0.118], [0.72, 0.163, 0.094], [0.78, 0.09, 0.066], [0.86, 0.05, 0.054], [1, 0.046, 0.05]]
    : [[0, 0.05, 0.04], [0.07, 0.15, 0.115], [0.16, 0.165, 0.12], [0.3, 0.148, 0.1], [0.45, 0.158, 0.108], [0.6, 0.178, 0.118], [0.72, 0.185, 0.098], [0.78, 0.1, 0.07], [0.86, 0.055, 0.058], [1, 0.05, 0.052]];
  // jambe : quadriceps, genou marqué, mollet galbé, cheville fine
  const LK = [[0, 0.06, 0.06], [0.14, 0.085, 0.086], [0.26, 0.081, 0.083], [0.4, 0.066, 0.07], [0.48, 0.054, 0.058], [0.53, 0.047, 0.05], [0.58, 0.046, 0.051], [0.64, 0.05, 0.06], [0.71, 0.052, 0.063], [0.8, 0.042, 0.046], [0.88, 0.033, 0.035], [0.97, 0.03, 0.031], [1, 0.012, 0.012]].map(k => fem ? [k[0], k[1] * 0.95, k[2] * 0.95] : k);
  const SH_W = fem ? 0.158 : 0.175, HIP_W = fem ? 0.095 : 0.09;
  const AK = [[0, 0.045, 0.045], [0.12, 0.057, 0.055], [0.3, 0.046, 0.044], [0.45, 0.038, 0.036], [0.52, 0.036, 0.034], [0.62, 0.04, 0.036], [0.88, 0.028, 0.024], [0.97, 0.026, 0.022], [1, 0.015, 0.012]];
  // tête
  const head = new THREE.Group(); body.add(head);
  {
    const skull = mesh(new THREE.SphereGeometry(0.095, 24, 18), mat.skin); skull.scale.set(0.86, 1.02, 1.08); head.add(skull);
    const jaw = mesh(new THREE.SphereGeometry(0.06, 18, 12), mat.skin); jaw.scale.set(fem ? 0.82 : 0.92, fem ? 0.72 : 0.8, fem ? 0.92 : 1.0); jaw.position.set(0, -0.058, 0.018); head.add(jaw);
    if (!fem) { const st = mesh(new THREE.SphereGeometry(0.0605, 18, 12, 0, TAU, Math.PI * 0.45, Math.PI * 0.4), M(0x5a4030, 0.95, 0, { transparent: true, opacity: 0.35, depthWrite: false })); st.scale.copy(jaw.scale); st.position.copy(jaw.position); head.add(st); }   // barbe de 3 jours
    for (const s of [-1, 1]) { const brow = mesh(new THREE.CapsuleGeometry(0.004, 0.026, 3, 6), mat.hair); brow.rotation.z = Math.PI / 2 + s * 0.12; brow.position.set(s * 0.032, 0.036, 0.092); head.add(brow); }
    const nose = mesh(new THREE.ConeGeometry(0.014, 0.035, 8), mat.skin); nose.position.set(0, -0.01, 0.105); nose.rotation.x = Math.PI / 2 + 0.3; head.add(nose);
    for (const s of [-1, 1]) { const ear = mesh(new THREE.SphereGeometry(0.022, 10, 8), mat.skin); ear.scale.set(0.4, 1, 0.75); ear.position.set(s * 0.083, -0.01, -0.005); head.add(ear); }
    const hair = mesh(new THREE.SphereGeometry(0.097, 20, 12, Math.PI / 2 + 1.1, TAU - 2.2, Math.PI * 0.3, Math.PI * 0.3), mat.hair); hair.scale.set(0.88, 1.02, 1.08); head.add(hair);
    const helm = mesh(new THREE.SphereGeometry(0.125, 40, 20, 0, TAU, 0, Math.PI * 0.56), mat.helmet);
    helm.scale.set(0.93, 0.84, 1.18); helm.position.set(0, 0.012, -0.02); helm.rotation.x = -0.12; head.add(helm);
    const lens = mesh(new THREE.SphereGeometry(0.104, 24, 6, Math.PI / 2 - 1.0, 2.0, Math.PI * 0.43, Math.PI * 0.11), mat.lens); lens.scale.set(0.98, 1, 1.12); lens.position.y = -0.01; head.add(lens);
    for (const s of [-1, 1]) {
      const strap = new THREE.CatmullRomCurve3([V(s * 0.082, 0.0, -0.035), V(s * 0.078, -0.06, -0.015), V(s * 0.055, -0.105, 0.0), V(0, -0.115, 0.005)]);
      head.add(mesh(new THREE.TubeGeometry(strap, 8, 0.004, 4), mat.sole));
    }
  }
  // queue de cheval (cycliste femme) : sort sous le casque et balance avec le pédalage
  const pony = fem ? new Sweep(14, 12, mat.hair, true) : null;
  if (pony) { pony.mesh.castShadow = true; body.add(pony.mesh); }
  // mains (gants) et chaussures
  const hands = [], shoes = [];
  for (const s of [-1, 1]) {
    const h = new THREE.Group();
    const palm = mesh(new THREE.CapsuleGeometry(0.03, 0.05, 4, 10), mat.glove); palm.scale.set(0.75, 1, 1.15); palm.rotation.x = Math.PI / 2; palm.position.z = 0.025; h.add(palm);
    const fingers = mesh(new THREE.CapsuleGeometry(0.02, 0.05, 4, 8), mat.glove); fingers.rotation.z = Math.PI / 2; fingers.position.set(0, -0.028, 0.05); h.add(fingers);
    body.add(h); hands.push(h);
    const sh = new THREE.Group();
    const up = new Sweep(16, 16, mat.shoe, true);
    up.update([V(0, 0.0, -0.075), V(0, 0.012, -0.02), V(0, 0.004, 0.06), V(0, -0.018, 0.155)], [[0, 0.036, 0.04], [0.3, 0.042, 0.05], [0.7, 0.042, 0.032], [1, 0.025, 0.01]]);
    up.mesh.position.y = -0.03; up.mesh.frustumCulled = true; sh.add(up.mesh);
    const sole = mesh(new THREE.BoxGeometry(0.074, 0.012, 0.25), mat.sole); sole.position.set(0, -0.062, 0.035); sh.add(sole);
    const dial = cyl(0.014, 0.012, mat.sole, 12); dial.rotation.z = Math.PI / 2; dial.position.set(s * 0.04, -0.015, 0.0); sh.add(dial);
    body.add(sh); shoes.push(sh);
  }
  shadow(body);

  // IK deux segments : renvoie la position de l'articulation intermédiaire (côté « bend »)
  const ik = (A, Cc, l1, l2, bend) => {
    const d = new THREE.Vector3().subVectors(Cc, A), dist = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, d.length()));
    const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
    const dir = d.normalize(); const p = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
    return A.clone().addScaledVector(dir, Math.cos(a) * l1).addScaledVector(p, Math.sin(a) * l1);
  };

  let ang = 0, stand = 0;
  const tmp = new THREE.Vector3(), side = V(1, 0, 0), zAxis = V(0, 0, 1);
  root.userData.animate = (dt, speed, cadence, grade = 0, power = 0) => {
    for (const w of wheels) w.rotation.x += speed / R * dt;
    const pedaling = cadence > 0 && speed > 0.4;
    ang += (pedaling ? cadence / 60 * TAU : 0) * dt;
    crank.rotation.x = ang; ringsG.rotation.x = ang;
    for (const p of pedals) p.rotation.x = -ang - p.parent.rotation.x;   // pédales à plat
    // danseuse : forte pente ET grosse puissance
    const wantStand = pedaling && grade > 0.075 && power > 300 ? 1 : 0;
    stand += (wantStand - stand) * Math.min(1, dt * 2.5);
    const roll = stand * 0.12 * Math.sin(ang);
    bike.rotation.z = roll;
    // bassin, épaules, dos voûté
    const sway = Math.sin(ang) * (0.008 + stand * 0.05);
    const hipC = V(sway * 0.5, 0.995 + stand * 0.14 + 0.005 * Math.abs(Math.cos(ang)), -0.17 + stand * 0.2);
    const shC = V(sway * 0.3, 1.34 + stand * 0.08, 0.25 + stand * 0.07);
    side.set(1, 0, 0).applyAxisAngle(UP, sway * 2);
    const d = shC.clone().sub(hipC), L = d.length(); d.normalize();
    const back = V(0, d.z, -d.y);
    const headC = shC.clone().add(V(0, 0.115, 0.14));
    torso.update([
      hipC.clone().add(V(0, -0.1, -0.03)), hipC.clone().add(V(0, 0, -0.02)),
      hipC.clone().addScaledVector(d, 0.2 * L).addScaledVector(back, 0.035), hipC.clone().addScaledVector(d, 0.5 * L).addScaledVector(back, 0.055),
      hipC.clone().addScaledVector(d, 0.8 * L).addScaledVector(back, 0.04), shC.clone().add(V(0, 0.015, 0.0)),
      shC.clone().add(V(0, 0.06, 0.06)), headC.clone().add(V(0, -0.06, -0.04)),
    ], TK, side);
    head.position.copy(headC); head.rotation.set(-0.42 - stand * 0.1, sway * 1.5, 0);
    if (pony) {
      const sw = Math.sin(ang) * 0.02 + roll * 0.15, bob = Math.abs(Math.cos(ang)) * 0.008, drag = Math.min(0.06, speed * 0.004);
      head.updateMatrix(); const pb = V(0, -0.01, -0.13).applyMatrix4(head.matrix);   // nuque, sous le casque
      pony.update([pb, pb.clone().add(V(sw * 0.4, 0.03 + drag * 0.2, -0.06 - drag)), pb.clone().add(V(sw, 0.05 + bob + drag * 0.4, -0.13 - drag * 1.4)), pb.clone().add(V(sw * 1.4, 0.05 + bob + drag * 0.6, -0.2 - drag * 2)), pb.clone().add(V(sw * 1.8, 0.04 + bob + drag * 0.7, -0.25 - drag * 2.4))],   // posée sur le haut du dos
        [[0, 0.03, 0.024], [0.25, 0.034, 0.026], [0.7, 0.026, 0.02], [1, 0.006, 0.006]]);
    }
    // jambes
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const a = ang + (s < 0 ? 0 : Math.PI);
      const ped = V(s * 0.11, BB.y - CR * Math.sin(a), BB.z + CR * Math.cos(a));
      tmp.copy(ped).applyAxisAngle(zAxis, roll);
      const ankleTilt = -0.25 + 0.3 * Math.sin(a + 0.6);
      const ankle = tmp.clone().add(V(0, 0.07 * Math.cos(ankleTilt), -0.06 + 0.04 * Math.sin(ankleTilt)));
      const hip = hipC.clone().add(V(s * HIP_W, 0, 0));
      const knee = ik(hip, ankle, 0.44, 0.43, V(s * 0.08, 0.35, 1));
      legSw[i].update([hip.clone().add(V(-s * 0.02, 0.05, -0.04)), hip, hip.clone().lerp(knee, 0.5).add(V(0, 0.01, 0)), knee, knee.clone().lerp(ankle, 0.45).add(V(0, 0, -0.012)), ankle],
        LK, side);
      shoes[i].position.copy(tmp).add(V(0, 0.072, -0.03)); shoes[i].rotation.set(ankleTilt * 0.6 + 0.1, 0, roll);
    }
    // bras vers les cocottes
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const sh = shC.clone().add(V(s * SH_W, -0.01, 0)).applyAxisAngle(UP, sway * 2);
      const hd = hoods[i].clone().applyAxisAngle(zAxis, roll);
      const wrist = hd.clone().add(V(0, 0.01, -0.045));
      const el = ik(sh, wrist, 0.3, 0.27, V(s * 0.5, -0.5, -0.5));
      armSw[i].update([sh.clone().add(V(-s * 0.04, 0.0, -0.03)), sh, sh.clone().lerp(el, 0.5), el, el.clone().lerp(wrist, 0.5), wrist], AK, side);
      hands[i].position.copy(hd); hands[i].rotation.set(0.25, 0, roll);
    }
  };
  root.userData.animate(0, 0, 0);
  return root;
}
