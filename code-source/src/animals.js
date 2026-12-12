// Animaux du bord de route (hors sanglier, dans boars.js) : vaches, zébus, buffles, bisons, chèvres,
// moutons, ânes, chevaux, zèbres, cerfs, élans, rennes, éléphants. Un seul modèle de quadrupède,
// réglé par espèce (taille, cou, tête, cornes, robe…), avec la même animation que le sanglier.
import * as THREE from 'three';

const TAU = Math.PI * 2;
function latheAlong(profile, seg = 16) {
  const g = new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); return g;
}
// robe : canvas (u = tour du corps, dos en u = 0,25 ; v = longueur)
function coat(base, pattern, seed, spot = '#f4f1ea') {
  const W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  let s = seed; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  // ventre plus clair
  const gb = g.createLinearGradient(0.55 * W, 0, 0.95 * W, 0); gb.addColorStop(0, 'rgba(255,245,230,0)'); gb.addColorStop(0.5, 'rgba(255,245,230,.25)'); gb.addColorStop(1, 'rgba(255,245,230,0)'); g.fillStyle = gb; g.fillRect(0, 0, W, H);
  if (pattern === 'pie') { g.fillStyle = spot; for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(r() * W, r() * H, 18 + r() * 40, 14 + r() * 34, r() * 3, 0, TAU); g.fill(); } }
  if (pattern === 'stripes') { g.fillStyle = '#151515'; for (let v = 0; v < H; v += 16) { g.beginPath(); g.moveTo(0, v); for (let u = 0; u <= W; u += 16) g.lineTo(u, v + Math.sin(u / 30 + v) * 4); g.lineTo(W, v + 8); for (let u = W; u >= 0; u -= 16) g.lineTo(u, v + 8 + Math.sin(u / 25 + v) * 3); g.fill(); } }
  if (pattern === 'wool') { for (let k = 0; k < 2200; k++) { const v = 200 + r() * 50; g.fillStyle = `rgba(${v | 0},${v * 0.97 | 0},${v * 0.9 | 0},.6)`; g.beginPath(); g.arc(r() * W, r() * H, 2 + r() * 4, 0, TAU); g.fill(); } }
  if (pattern === 'rump') { g.fillStyle = 'rgba(240,230,210,.9)'; g.fillRect(0, 0, W, 30); }
  for (let k = 0; k < 3500; k++) { const v = r(); g.fillStyle = `rgba(${v > 0.5 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(r() * W, r() * H, 1, 3 + r() * 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const M = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const HORN = M(0xe8dcc0, 0.5), DARK = M(0x1c1814), HOOF = M(0x2a2420), PINK = M(0x9a6a62, 0.6), IVORY = M(0xf0e8d6, 0.4);

// espèces : L longueur du corps, R rayon, leg hauteur des pattes, neck [longueur, angle], head [longueur, rayon], ears, horns, tail, robe
const SP = {
  cow:      { L: 2.1, R: 0.4, leg: 0.78, neck: [0.35, 0.35], head: [0.45, 0.18], ears: [0.16, 0.07, 1.4], horns: 'cow', tail: 0.75, coats: [['#7a4a2a', 'solid'], ['#1a1a1a', 'pie'], ['#c49a6a', 'solid'], ['#f0ece4', 'pie', '#6a3a22'], ['#8a5a3a', 'pie']], speed: 1.3, herd: [2, 5] },
  zebu:     { L: 2.0, R: 0.38, leg: 0.85, neck: [0.35, 0.3], head: [0.55, 0.14], ears: [0.2, 0.08, 2.2], horns: 'cow', hump: 0.22, tail: 0.75, coats: [['#cfc8bc', 'solid'], ['#e8e2d8', 'solid'], ['#8a7a6a', 'solid']], speed: 1.2, herd: [1, 4] },
  buffalo:  { L: 2.2, R: 0.44, leg: 0.72, neck: [0.3, 0.15], head: [0.55, 0.16], ears: [0.15, 0.07, 1.6], horns: 'buffalo', tail: 0.6, coats: [['#3a3a3c', 'solid'], ['#2c2a2a', 'solid']], speed: 1.1, herd: [1, 3] },
  bison:    { L: 2.4, R: 0.5, leg: 0.75, neck: [0.25, -0.1], head: [0.55, 0.2], ears: [0.1, 0.06, 1.6], horns: 'bison', hump: 0.4, tail: 0.5, coats: [['#3e2a1c', 'solid']], speed: 1.4, herd: [2, 5] },
  goat:     { L: 1.0, R: 0.21, leg: 0.5, neck: [0.25, 0.7], head: [0.3, 0.08], ears: [0.12, 0.04, 1.2], horns: 'goat', beard: true, tail: 0.12, coats: [['#efeae0', 'solid'], ['#6a4a2e', 'solid'], ['#262220', 'solid'], ['#b08a5a', 'pie', '#ffffff']], speed: 2.4, herd: [3, 8] },
  sheep:    { L: 1.1, R: 0.32, leg: 0.42, neck: [0.18, 0.5], head: [0.3, 0.09], ears: [0.1, 0.04, 1.5], tail: 0.15, legCol: 0x2a2420, headCol: 0x2a2420, coats: [['#e6e0d2', 'wool'], ['#d8d0c0', 'wool']], speed: 1.8, herd: [5, 12] },
  donkey:   { L: 1.35, R: 0.3, leg: 0.72, neck: [0.45, 0.75], head: [0.5, 0.11], ears: [0.3, 0.07, 0.4], mane: true, tail: 0.5, coats: [['#7f7870', 'solid'], ['#5a4a3e', 'solid']], speed: 1.5, herd: [1, 2] },
  horse:    { L: 1.8, R: 0.36, leg: 0.95, neck: [0.7, 0.85], head: [0.6, 0.12], ears: [0.14, 0.05, 0.4], mane: true, tail: 0.85, coats: [['#6a3a1e', 'solid'], ['#8a5228', 'solid'], ['#b8b4ae', 'solid'], ['#1c1816', 'solid']], speed: 2.8, herd: [2, 4] },
  zebra:    { L: 1.5, R: 0.33, leg: 0.85, neck: [0.6, 0.8], head: [0.55, 0.11], ears: [0.16, 0.06, 0.4], mane: true, tail: 0.5, coats: [['#f2f0ea', 'stripes']], speed: 3.2, herd: [3, 8] },
  deer:     { L: 1.3, R: 0.25, leg: 0.88, neck: [0.5, 0.95], head: [0.38, 0.08], ears: [0.16, 0.06, 0.6], horns: 'antler', tail: 0.12, coats: [['#8a5a34', 'rump']], speed: 4, herd: [1, 3] },
  elk:      { L: 2.2, R: 0.42, leg: 1.25, neck: [0.45, 0.45], head: [0.65, 0.15], ears: [0.2, 0.08, 0.8], horns: 'palm', hump: 0.15, tail: 0.1, coats: [['#3a2a1e', 'solid']], speed: 2.2, herd: [1, 1] },
  reindeer: { L: 1.5, R: 0.33, leg: 0.8, neck: [0.45, 0.6], head: [0.42, 0.1], ears: [0.12, 0.05, 0.8], horns: 'antler', both: true, tail: 0.12, coats: [['#7a6a5a', 'rump']], speed: 2.5, herd: [3, 7] },
  elephant: { L: 3.0, R: 0.95, leg: 1.35, legR: 0.24, neck: [0.25, 0.1], head: [0.9, 0.48], ears: [0.85, 0.7, 2.6], trunk: true, tusks: true, tail: 0.9, coats: [['#7c7672', 'solid'], ['#8a807a', 'solid']], speed: 1.6, herd: [2, 5] },
};
export const SPECIES = SP;

export function makeAnimal(kind, young = false, male = false, seed = 1) {
  const P = SP[kind] || SP.cow;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const [base, pat, spot] = P.coats[seed % P.coats.length];
  const fur = new THREE.MeshStandardMaterial({ map: coat(base, pat, seed * 7 + 3, spot), roughness: 0.95 });
  const L = P.L, R = P.R, leg = P.leg, by = leg + R * 0.85;
  // corps
  const prof = [[-L / 2, 0], [-L / 2 + 0.06, R * 0.55], [-L * 0.36, R * 0.92], [-L * 0.1, R], [L * 0.2, R * 0.98], [L * 0.38, R * 0.9], [L / 2, R * 0.55], [L / 2 + 0.04, 0]];
  const bg = latheAlong(prof, 18);
  { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i); const z = p.getZ(i); if (P.hump && y > 0) y *= 1 + P.hump * Math.exp(-((z - L * 0.28) ** 2) / (L * L * 0.02)) / R; p.setY(i, y * (y < 0 ? 0.9 : 1)); p.setX(i, p.getX(i) * 0.85); } bg.computeVertexNormals(); }
  const trunk = new THREE.Mesh(bg, fur); trunk.position.y = by; trunk.castShadow = true; body.add(trunk);
  if (pat === 'wool') { const legM = M(P.legCol || 0x2a2420); fur.userData.legM = legM; }
  // cou + tête (pivot au garrot)
  const neck = new THREE.Group(); neck.position.set(0, by + R * 0.5, L * 0.42); body.add(neck);
  const [nl, na] = P.neck, nk = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.45, R * 0.62, nl + R * 0.4, 10), fur);
  nk.position.set(0, Math.sin(na) * nl / 2, Math.cos(na) * nl / 2); nk.rotation.x = Math.PI / 2 - na; nk.castShadow = true; neck.add(nk);
  if (P.mane) { const mn = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, nl + 0.1), M(kind === 'zebra' ? 0x1a1a1a : 0x2a1e16)); mn.position.copy(nk.position).add(new THREE.Vector3(0, R * 0.38 * Math.cos(na) + 0.03, -R * 0.38 * Math.sin(na))); mn.rotation.x = -na; neck.add(mn); }
  const head = new THREE.Group(); head.position.set(0, Math.sin(na) * nl, Math.cos(na) * nl); neck.add(head);
  const [hl, hr] = P.head, hm = P.headCol ? M(P.headCol) : fur;
  const hg = latheAlong([[-hr * 0.6, 0], [-hr * 0.4, hr], [hl * 0.35, hr * 0.85], [hl * 0.85, hr * 0.62], [hl, hr * 0.45], [hl + 0.01, 0]], 12);
  const skull = new THREE.Mesh(hg, hm); skull.rotation.x = 0.9 - na * 0.6; skull.castShadow = true; head.add(skull);
  const tip = new THREE.Vector3(0, 0, hl).applyAxisAngle(new THREE.Vector3(1, 0, 0), skull.rotation.x);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.5, 10, 8), kind === 'elephant' ? fur : PINK); nose.position.copy(tip); nose.scale.set(1, 0.8, 0.5); head.add(nose);
  for (const s of [-1, 1]) {
    const [el, ew, ea] = P.ears;
    if (P.trunk) { const ear = new THREE.Mesh(new THREE.CircleGeometry(el * 0.55, 16), new THREE.MeshStandardMaterial({ color: 0x77706c, roughness: 0.95, side: THREE.DoubleSide })); ear.scale.set(0.8, 1, 1); ear.position.set(s * hr * 0.95, hr * 0.1, -hr * 0.2); ear.rotation.y = s * 1.2; head.add(ear); }
    else { const ear = new THREE.Mesh(new THREE.ConeGeometry(ew, el, 6), hm); ear.position.set(s * hr * 0.75, hr * 0.55, -hr * 0.1); ear.rotation.set(-0.3, 0, s * ea); head.add(ear); }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.014, hr * 0.12), 6, 4), DARK); eye.position.set(s * hr * 0.78, hr * 0.3, hr * 0.5); head.add(eye);
    const hornCol = P.horns === 'antler' || P.horns === 'palm' ? M(0x8a7458, 0.7) : HORN;
    if (P.horns === 'cow' && !young) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.26, 6), hornCol); h.position.set(s * hr * 0.9, hr * 0.85, -hr * 0.3); h.rotation.set(0.2, 0, -s * 1.1); head.add(h); }
    if (P.horns === 'buffalo' && !young) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 12, 2.2), hornCol); c.position.set(s * hr * 0.5, hr * 0.7, -hr * 0.6); c.rotation.set(Math.PI / 2, s * 0.3, s > 0 ? 0.2 : Math.PI - 0.2); head.add(c); }
    if (P.horns === 'bison' && !young) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 6), hornCol); h.position.set(s * hr * 1.0, hr * 0.7, 0); h.rotation.set(0, 0, -s * 0.6); head.add(h); }
    if (P.horns === 'goat' && !young) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 5, 10, 2.4), hornCol); c.position.set(s * hr * 0.45, hr * 0.8, -hr * 0.6); c.rotation.set(0, Math.PI / 2, 0.3); head.add(c); }
    if ((P.horns === 'antler' && (male || P.both) && !young) || (P.horns === 'palm' && male)) {
      const ag = new THREE.Group(); ag.position.set(s * hr * 0.5, hr * 0.9, -hr * 0.3); ag.rotation.set(-0.4, 0, -s * 0.5); head.add(ag);
      const sc = P.horns === 'palm' ? 1.2 : kind === 'reindeer' ? 0.9 : 0.75;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.55 * sc, 5), hornCol); beam.position.y = 0.27 * sc; ag.add(beam);
      if (P.horns === 'palm') { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.25), hornCol); pl.position.set(s * 0.15, 0.5, 0); pl.rotation.z = s * 0.4; ag.add(pl); }
      else for (let k = 1; k <= 3; k++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.2 * sc, 4), hornCol); t.position.set(0, k * 0.15 * sc, 0.06); t.rotation.x = 0.8; ag.add(t); }
    }
    if (P.tusks) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.7, 8), IVORY); t.position.set(s * 0.22, -0.3, hl * 0.55); t.rotation.set(-1.9, 0, 0); head.add(t); }
  }
  if (P.beard) { const bd = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 5), hm); bd.position.copy(tip).add(new THREE.Vector3(0, -0.08, -0.1)); bd.rotation.x = Math.PI; head.add(bd); }
  let trunkG = null;
  if (P.trunk) {     // trompe : segments qui pendent devant
    trunkG = new THREE.Group(); trunkG.position.copy(tip); head.add(trunkG);
    let par = trunkG; for (let k = 0; k < 6; k++) { const sgm = new THREE.Group(); sgm.position.y = k ? -0.22 : 0; par.add(sgm); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11 - k * 0.012, 0.12 - k * 0.012, 0.24, 8), fur); m.position.y = -0.11; m.castShadow = true; sgm.add(m); sgm.rotation.x = 0.1; par = sgm; }
  }
  // queue
  const tail = new THREE.Group(); tail.position.set(0, by + R * 0.6, -L / 2); body.add(tail);
  const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, P.tail, 5), P.mane || kind === 'cow' ? M(0x2a1e16) : fur); tl.position.y = -P.tail / 2; tail.add(tl); tail.rotation.x = 0.25;
  // pattes
  const legs = [], legM = fur.userData.legM || (kind === 'elephant' ? fur : null), lr = P.legR || R * 0.26;
  for (const [x, z, ph] of [[-R * 0.5, L * 0.36, 0], [R * 0.5, L * 0.36, Math.PI], [-R * 0.5, -L * 0.36, Math.PI], [R * 0.5, -L * 0.36, 0]]) {
    const G = new THREE.Group(); G.position.set(x, leg + 0.06, z);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr * 0.7, leg * 0.55, 8), legM || fur); up.position.y = -leg * 0.25; up.castShadow = true;
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(lr * 0.62, lr * (kind === 'elephant' ? 0.95 : 0.5), leg * 0.55, 6), legM || (pat === 'stripes' ? fur : fur)); lo.position.y = -leg * 0.7; lo.castShadow = true;
    const hf = new THREE.Mesh(new THREE.CylinderGeometry(lr * (kind === 'elephant' ? 1 : 0.5), lr * (kind === 'elephant' ? 1 : 0.55), 0.05, 8), kind === 'elephant' ? M(0x5a5450) : HOOF); hf.position.y = -leg - 0.03;
    G.add(up, lo, hf); body.add(G); legs.push([G, ph]);
  }
  const s = young ? 0.5 : 1;
  root.scale.setScalar(s * (male && (kind === 'cow' || kind === 'goat') ? 1.08 : 1));
  let phase = Math.random() * 6, graze = Math.random() * 6;
  const stride = leg * 0.9 * s;
  root.userData.groundOff = 0;
  root.userData.animate = (dt, speed, grazing) => {
    phase += dt * (speed / stride) * 2.0;
    graze += dt * (0.9 + Math.random() * 0.3);
    const amp = Math.min(0.5, speed * 0.25);
    for (const [G, ph] of legs) G.rotation.x = Math.sin(phase + ph) * amp;
    body.position.y = Math.abs(Math.sin(phase)) * amp * 0.04;
    neck.rotation.x = grazing ? (P.trunk ? 0.12 : 0.9) + Math.sin(graze * 1.3) * 0.06 : Math.sin(phase) * amp * 0.06;
    head.rotation.y = grazing ? Math.sin(graze * 0.5) * 0.2 : 0;
    tail.rotation.z = Math.sin(graze * 3) * 0.35;
    if (trunkG) trunkG.rotation.x = 0.1 + Math.sin(graze * 0.8) * 0.15;
  };
  return root;
}
