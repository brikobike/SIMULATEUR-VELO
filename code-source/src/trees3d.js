// Arbres en volume près du cycliste (?gfx=1) : tronc et branches en tubes, houppier fait de 50 à 90 « grappes » de feuilles
// (petites images détourées) réparties dans le volume, avec occlusion (intérieur et bas du houppier plus sombres).
// Mêmes emplacements que les arbres en plans croisés : au-delà du rayon uLod, on repasse en fondu sur les plans croisés.
// Environ 250 à 420 triangles par arbre (2 variantes par espèce pour casser la répétition).
import * as THREE from 'three';

function rng(seed) { let s = seed | 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; }; }
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = (c, k) => `rgb(${Math.max(0, Math.min(255, c[0] * k)) | 0},${Math.max(0, Math.min(255, c[1] * k)) | 0},${Math.max(0, Math.min(255, c[2] * k)) | 0})`;
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t; }

// ---------- images des grappes (256 × 256, détourées) ----------
function twig(g, r, col, n) {
  g.strokeStyle = 'rgb(86,66,48)'; g.lineCap = 'round';
  const pts = [];
  for (let b = 0; b < n; b++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.6, len = 70 + r() * 70, x0 = 128 + (r() - 0.5) * 30, y0 = 236;
    g.lineWidth = 3 - b * 0.3; g.beginPath(); g.moveTo(x0, y0);
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len * 1.3;
    g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 30, (y0 + y1) / 2, x1, y1); g.stroke();
    for (let k = 0; k < 6; k++) { const f = 0.35 + k / 8; pts.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]); }
    pts.push([x1, y1]);
  }
  return pts;
}
function broadLeaves() {
  const c = cv(256, 256), g = c.getContext('2d'), r = rng(501);
  const pts = twig(g, r, null, 5);
  // feuilles : ovales pointus, plus claires vers le haut et l'extérieur, quelques-unes jaunies
  for (let k = 0; k < 460; k++) {
    const [px, py] = pts[(r() * pts.length) | 0], a = r() * 6.283, d = 4 + r() * 34, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
    const up = 1 - y / 256, out = Math.min(1, Math.hypot(x - 128, y - 140) / 120);
    const base = r() < 0.1 ? [118, 120, 60] : r() < 0.5 ? [62, 92, 40] : [72, 104, 46];
    const sh = 0.62 + 0.38 * up + 0.2 * out + (r() - 0.5) * 0.3;
    g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5));
    g.fillStyle = rgb(base, sh); g.beginPath(); g.moveTo(-11, 0); g.quadraticCurveTo(0, -6.5, 11, 0); g.quadraticCurveTo(0, 6.5, -11, 0); g.fill();
    g.strokeStyle = rgb(base, sh * 0.7); g.lineWidth = 0.8; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
    g.restore();
  }
  return tex(c);
}
function pineNeedles() {
  const c = cv(256, 256), g = c.getContext('2d'), r = rng(502);
  const pts = twig(g, r, null, 4);
  for (let k = 0; k < 90; k++) {
    const [px, py] = pts[(r() * pts.length) | 0];
    for (let m = 0; m < 26; m++) {
      const a = r() * 6.283, l = 14 + r() * 22, up = 1 - py / 256;
      g.strokeStyle = rgb([48, 80, 42], 0.6 + 0.45 * up + (r() - 0.5) * 0.35 + 0.2 * Math.max(0, -Math.sin(a))); g.lineWidth = 1.1 + r() * 0.8;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l * 0.8); g.stroke();
    }
  }
  return tex(c);
}
function bushLeaves() {
  const c = cv(256, 256), g = c.getContext('2d'), r = rng(503);
  const pts = twig(g, r, null, 6);
  for (let k = 0; k < 520; k++) {
    const [px, py] = pts[(r() * pts.length) | 0], a = r() * 6.283, d = 4 + r() * 20, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
    const base = r() < 0.3 ? [92, 100, 64] : [62, 88, 42], sh = 0.6 + 0.4 * (1 - y / 256) + (r() - 0.5) * 0.3;
    g.fillStyle = rgb(base, sh); g.beginPath(); g.ellipse(x, y, 5 + r() * 3, 2.5 + r() * 1.5, a, 0, 6.283); g.fill();
  }
  return tex(c);
}

// ---------- géométrie ----------
class Builder {
  constructor() { this.b = { p: [], n: [], c: [] }; this.l = { p: [], n: [], c: [], u: [] }; }
  // tube effilé de a (rayon ra) à b (rayon rb), sides côtés
  tube(a, b, ra, rb, sides, col) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length(); d.normalize();
    const t = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(d, t).normalize(), v = new THREE.Vector3().crossVectors(d, u);
    const ring = (o, r) => { const out = []; for (let s = 0; s < sides; s++) { const an = s / sides * 6.283, n = u.clone().multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an)); out.push([o.clone().addScaledVector(n, r), n]); } return out; };
    const A = ring(a, ra), B = ring(b, rb), P = this.b;
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides;
      for (const [q, k] of [[A[s], 0.75], [B[s], 1], [B[s1], 1], [A[s], 0.75], [B[s1], 1], [A[s1], 0.75]]) {
        P.p.push(q[0].x, q[0].y, q[0].z); P.n.push(q[1].x, q[1].y, q[1].z);
        const sh = k * (0.8 + 0.2 * q[1].x);   // un côté plus sombre (écorce)
        P.c.push(col[0] * sh, col[1] * sh, col[2] * sh);
      }
    }
    return len;
  }
  // grappe : carré de taille s centré en o, orienté par (u, v) ; normale « en boule » depuis le centre du houppier (matériau recto-verso)
  card(o, s, u, v, center, rad, ao) {
    const L = this.l, nrm = new THREE.Vector3().subVectors(o, center).divide(rad).normalize();
    const w = new THREE.Vector3().crossVectors(u, v).normalize();
    nrm.lerp(w.dot(nrm) >= 0 ? w : w.negate(), 0.25).normalize();
    const c = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([a, b, tu, tv]) => [o.clone().addScaledVector(u, a * s / 2).addScaledVector(v, b * s / 2), tu, tv]);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [q, tu, tv] = c[k];
      L.p.push(q.x, q.y, q.z); L.n.push(nrm.x, nrm.y, nrm.z); L.u.push(tu, tv); L.c.push(ao, ao, ao * 0.97);
    }
  }
  geometry() {
    const nb = this.b.p.length / 3, nl = this.l.p.length / 3, g = new THREE.BufferGeometry();
    const f = (a, b) => new Float32Array([...a, ...b]);
    g.setAttribute('position', new THREE.BufferAttribute(f(this.b.p, this.l.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f(this.b.n, this.l.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(f(this.b.c, this.l.c), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(f(new Array(nb * 2).fill(0), this.l.u), 2));
    g.addGroup(0, nb, 0); g.addGroup(nb, nl, 1);
    g.computeBoundingSphere(); g.userData.tris = (nb + nl) / 3;
    return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function randomFrame(r, outward, tiltUp) {
  // orientation d'une grappe : face vers l'extérieur, tournée au hasard, un peu inclinée vers le ciel
  const w = outward.clone().add(V((r() - 0.5) * 1.2, tiltUp + (r() - 0.5), (r() - 0.5) * 1.2)).normalize();
  const t = Math.abs(w.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0);
  let u = new THREE.Vector3().crossVectors(t, w).normalize(), v = new THREE.Vector3().crossVectors(w, u);
  const a = r() * 6.283, cu = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
  v = new THREE.Vector3().crossVectors(w, cu); return [cu, v];
}
// feuillu (chêne vert) : même gabarit que l'image des plans croisés (≈ 5,5 m de large, 11 m de haut)
function broadTree(seed) {
  const r = rng(seed), B = new Builder(), bark = [0.075, 0.052, 0.035];
  const top = V((r() - 0.5) * 0.4, 3.6, (r() - 0.5) * 0.4);
  B.tube(V(0, -0.3, 0), top, 0.34, 0.24, 7, bark);
  const center = V(0, 6.4, 0), rad = V(2.9, 2.6, 2.9);
  for (let k = 0; k < 5; k++) {   // charpentières, visibles dans les trouées
    const a = k / 5 * 6.283 + r(), e = V(Math.cos(a) * 2.0, 5.6 + r() * 1.8, Math.sin(a) * 2.0);
    B.tube(top, e, 0.17, 0.06, 5, bark);
  }
  for (let k = 0; k < 120; k++) {
    const d = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (d.lengthSq() > 1) { k--; continue; }
    const sh = 0.55 + 0.45 * Math.sqrt(r()); d.normalize().multiplyScalar(sh);
    const o = center.clone().add(d.clone().multiply(rad)), hn = (o.y - (center.y - rad.y)) / (2 * rad.y);
    const [u, v] = randomFrame(r, d, 0.3);
    B.card(o, 2.1 + r() * 1.0, u, v, center, rad, (0.56 + 0.44 * sh) * (0.8 + 0.25 * hn));
  }
  return B.geometry();
}
// pin (laricio / maritime) : long fût, couronne en parasol étagé (≈ 7 m de large, 14 m de haut)
function pineTree(seed) {
  const r = rng(seed), B = new Builder(), bark = [0.095, 0.06, 0.038];
  const lean = V((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8), top = V(lean.x, 9.4, lean.z);
  B.tube(V(0, -0.3, 0), V(lean.x * 0.5, 5, lean.z * 0.5), 0.32, 0.22, 7, bark);
  B.tube(V(lean.x * 0.5, 5, lean.z * 0.5), top, 0.22, 0.12, 6, bark);
  const center = V(lean.x, 11.0, lean.z), rad = V(3.6, 1.5, 3.6);
  const tips = [];
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * 6.283 + r() * 0.6, y0 = 7.8 + k * 0.25, e = V(lean.x + Math.cos(a) * (2 + r() * 1.3), 10.2 + r() * 1.2, lean.z + Math.sin(a) * (2 + r() * 1.3));
    B.tube(V(lean.x * 0.9, y0, lean.z * 0.9), e, 0.12, 0.04, 4, bark); tips.push(e);
  }
  for (let k = 0; k < 95; k++) {
    const e = tips[k % tips.length], o = e.clone().add(V((r() - 0.5) * 2.4, (r() - 0.3) * 1.4, (r() - 0.5) * 2.4));
    const d = new THREE.Vector3().subVectors(o, center).divide(rad), hn = Math.min(1, Math.max(0, (o.y - 9.5) / 3));
    const [u, v] = randomFrame(r, d.clone().normalize(), 1.4);   // grappes plutôt à plat : silhouette en parasol
    B.card(o, 2.2 + r() * 0.9, u, v, center, rad, (0.6 + 0.4 * Math.min(1, d.length())) * (0.8 + 0.28 * hn));
  }
  return B.geometry();
}
// buisson de maquis (≈ 3 m)
function bushTree(seed) {
  const r = rng(seed), B = new Builder(), bark = [0.07, 0.05, 0.035];
  for (let k = 0; k < 3; k++) { const a = r() * 6.283; B.tube(V(0, -0.2, 0), V(Math.cos(a) * 0.6, 1.1, Math.sin(a) * 0.6), 0.07, 0.03, 4, bark); }
  const center = V(0, 1.25, 0), rad = V(1.5, 1.05, 1.5);
  for (let k = 0; k < 60; k++) {
    const d = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (d.lengthSq() > 1) { k--; continue; }
    const sh = 0.5 + 0.5 * Math.sqrt(r()); d.normalize().multiplyScalar(sh);
    const o = center.clone().add(d.clone().multiply(rad)); if (o.y < 0.25) o.y = 0.25 + r() * 0.3;
    const [u, v] = randomFrame(r, d, 0.4);
    B.card(o, 1.1 + r() * 0.6, u, v, center, rad, (0.58 + 0.42 * sh) * (0.78 + 0.25 * (o.y / 2.3)));
  }
  return B.geometry();
}

// 2 variantes × 3 espèces (ordre des espèces : pin, feuillu, buisson, comme TREE_KINDS)
export function trees3dKinds() {
  return [[pineTree(11), pineTree(23)], [broadTree(31), broadTree(47)], [bushTree(51), bushTree(67)]];
}
export function trees3dLeafMaps() { return [pineNeedles(), broadLeaves(), bushLeaves()]; }
