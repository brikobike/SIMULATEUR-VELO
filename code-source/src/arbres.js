// Arbres en volume près de la caméra (Patrick, 2026-12-30 : « que les arbres ne ressemblent pas à juste un tronc et 4 faces de feuillage
// plat », « en gardant une image fluide, un graphisme léger »).
// Feuillus, pins, buissons : un tronc et une trentaine de touffes de feuilles réparties dans le houppier ; chaque touffe (2 triangles) se
// tourne vers la caméra, donc jamais vue par la tranche. Épicéas et mélèzes : étages de branches en cônes. Une seule image pour toutes les
// espèces, un seul dessin par espèce. Au-delà de R mètres, les plans croisés prennent le relais en fondu ; leurs images (images()) sont
// dessinées d'après ces mêmes arbres. Essai : ?vol=0 = arbres d'avant, ?vol=120 = rayon imposé.
import * as THREE from 'three';

const QS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const VOLUME = QS.get('vol') !== '0', RAYON = +QS.get('vol') || 0;
export const HAUT = [14, 11, 3, 15, 14], LARGE = [7, 5.5, 3, 5.4, 5];   // pin, feuillu, buisson, épicéa, mélèze (mêmes mesures que TREE_KINDS)
const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- image commune : 3 × 2 cases de 512 ----------
const C = 512, CASE = { broad: [0, 0], pine: [1, 0], bush: [2, 0], spruce: [0, 1], larch: [1, 1], bark: [2, 1] };
const teinte = ([r, g, b], k) => `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`;
// touffe : feuilles de l'arrière (sombres) vers l'avant (claires), en petits rameaux ; contour découpé, feuilles éparses au bord
function touffe(g, r, n, cols, feuille) {
  const R = Array.from({ length: 34 }, () => { const a = r() * 6.283, d = Math.sqrt(r()) * 178; return [256 + Math.cos(a) * d, 258 + Math.sin(a) * d * 0.92, 34 + r() * 34, r()]; }).sort((a, b) => a[3] - b[3]);
  for (let k = 0; k < n; k++) {
    const av = k / n, [lx, ly, lr] = R[Math.min(33, (av * 34 + (r() - 0.5) * 12 + 34) % 34 | 0)], a = r() * 6.283, d = Math.pow(r(), 0.6) * lr * 1.25, x = lx + Math.cos(a) * d, y = ly + Math.sin(a) * d * 0.8;
    if (Math.hypot(x - 256, y - 256) > 240) continue;
    const k2 = (0.5 + 0.42 * av) * (1 + 0.3 * (ly - y) / lr * 0.6 + 0.16 * (256 - y) / 256) + (r() - 0.5) * 0.2;
    feuille(x, y, a, teinte(cols[(r() * cols.length) | 0], k2), r);
  }
}
// étage de conifère : branches côte à côte qui descendent du tronc (en haut) vers la pointe (en bas), avec leurs rameaux ; du vide entre les pointes
function rameaux(g, r, cols, n, dense) {
  const B = Array.from({ length: n }, (_, k) => ({ x: (k + 0.5) / n * 512, y: 395 + r() * 105, o: r() })).sort((a, b) => a.o - b.o);
  g.fillStyle = teinte(cols[0], 0.4); g.fillRect(0, 0, 512, 150);
  B.forEach((q, rang) => {
    const cl = 0.72 + 0.4 * rang / n, bord = 512 / n;
    for (const d of [-512, 0, 512]) {
      const e = rng(1 + (q.o * 1e6 | 0)), m = dense;
      for (let k = 0; k < m; k++) {   // rameaux de part et d'autre, plus longs au milieu de la branche
        const t = k / m, y = t * (q.y - 26), sd = k % 2 ? 1 : -1, L = bord * (0.95 - 0.62 * Math.max(0, t - 0.45) / 0.55) * (0.7 + e() * 0.5), pente = 0.35 + e() * 0.95, v = cl * (0.6 + 0.42 * t) * (0.78 + e() * 0.42), x = q.x + d + (e() - 0.5) * 16;
        g.strokeStyle = teinte(cols[(e() * cols.length) | 0], v); g.lineWidth = 9 + e() * 8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + sd * L * 0.55, y + L * pente * 0.35, x + sd * L, y + L * pente); g.stroke();
        g.strokeStyle = teinte(cols[(e() * cols.length) | 0], v * 1.22); g.lineWidth = 2; for (let j = 1; j < 5; j++) { const f = j / 5, u = x + sd * L * f, w = y + L * pente * f * f; g.beginPath(); g.moveTo(u, w); g.lineTo(u + sd * 5 + (e() - 0.5) * 12, w + 12 + e() * 9); g.stroke(); }
      }
    }
  });
}
let ATLAS = null;
export function atlas() {
  if (ATLAS) return ATLAS;
  const c = toile(C * 3, C * 2), g = c.getContext('2d'); g.lineCap = 'round';
  const dans = (k, f) => { const [i, j] = CASE[k]; g.save(); g.beginPath(); g.rect(i * C, j * C, C, C); g.clip(); g.translate(i * C, j * C); f(rng(700 + i * 7 + j * 31)); g.restore(); };
  const ovale = (L, l) => (x, y, a, col, r) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, L * (0.7 + r() * 0.6), l * (0.7 + r() * 0.6), a + (r() - 0.5) * 1.6, 0, 6.283); g.fill(); };
  dans('broad', (r) => touffe(g, r, 2100, [[80, 112, 52], [72, 104, 49], [92, 120, 57], [108, 126, 68]], ovale(11, 5)));
  dans('bush', (r) => touffe(g, r, 2100, [[82, 110, 58], [74, 102, 54], [114, 124, 80]], ovale(11, 5)));
  dans('pine', (r) => touffe(g, r, 330, [[64, 100, 51], [58, 92, 47], [77, 112, 58]], (x, y, a, col, q) => {   // bouquets d'aiguilles
    g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); for (let m = 0; m < 17; m++) { const b = q() * 6.283, L = 20 + q() * 18; g.moveTo(x, y); g.lineTo(x + Math.cos(b) * L, y + Math.sin(b) * L * 0.85 - 5); } g.stroke(); }));
  dans('spruce', (r) => rameaux(g, r, [[60, 94, 58], [54, 86, 54], [74, 106, 62]], 5, 44));
  dans('larch', (r) => rameaux(g, r, [[108, 136, 62], [98, 126, 58], [124, 144, 70]], 5, 30));
  dans('bark', (r) => { g.fillStyle = '#5a4433'; g.fillRect(0, 0, C, C); for (let k = 0; k < 900; k++) { const v = 0.55 + r() * 0.75; g.strokeStyle = teinte([92, 70, 52], v); g.lineWidth = 3 + r() * 8; const x = r() * C, y = r() * C; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 14, y + 20 + r() * 60); g.stroke(); } });
  // sous la transparence : couleur moyenne des feuilles (sinon un liseré noir apparaît en réduisant l'image)
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data, M = {};
  for (const [k, [i, j]] of Object.entries(CASE)) { let s = [0, 0, 0], n = 0; for (let y = j * C; y < j * C + C; y += 3) for (let x = i * C; x < i * C + C; x += 3) { const o = (y * c.width + x) * 4; if (d[o + 3] > 200) { s[0] += d[o]; s[1] += d[o + 1]; s[2] += d[o + 2]; n++; } } M[k] = s.map(v => v / Math.max(1, n)); }
  const data = new Uint8Array(d.length);
  for (const [k, [i, j]] of Object.entries(CASE)) for (let y = j * C; y < j * C + C; y++) for (let x = i * C; x < i * C + C; x++) { const o = (y * c.width + x) * 4, p = ((c.height - 1 - y) * c.width + x) * 4, a = d[o + 3]; for (let q = 0; q < 3; q++) data[p + q] = a > 40 ? d[o + q] : M[k][q]; data[p + 3] = a; }
  const t = new THREE.DataTexture(data, c.width, c.height, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return ATLAS = { t, c };
}

// ---------- formes ----------
// touffes et cônes d'une espèce, en mètres à l'échelle 1 : { bois: tubes, touf: [x, y, z, taille, ombre], etages: [y bas, y haut, rayon, ombre] }
function forme(kind) {
  const r = rng([11, 31, 51, 71, 91][kind]), F = { bois: [], touf: [], etages: [], centre: [0, 0, 0], case: ['pine', 'broad', 'bush', 'spruce', 'larch'][kind] };
  const boule = (cx, cy, cz, R, h, n, t) => { for (let k = 0; k < n; k++) { const y = 1 - 2 * (k + 0.5) / n, a = k * 2.4 + r() * 0.5, q = Math.sqrt(1 - y * y), e = 0.72 + r() * 0.3; F.touf.push([cx + Math.cos(a) * q * R * e, cy + y * h * e, cz + Math.sin(a) * q * R * e, t * (0.95 + r() * 0.4), 0]); } };
  if (kind === 0) {   // pin : long fût, couronne en parasol faite de plateaux
    F.bois.push([0, -0.6, 0, 0.15, 6, 0.05, 0.31, 0.22, 5], [0.15, 6, 0.05, 0.1, 11.6, 0, 0.22, 0.08, 5]);
    for (const [a, y, d, R, n] of [[0.3, 9.6, 2.0, 1.25, 5], [2.3, 10.2, 1.9, 1.3, 5], [4.3, 10.0, 2.0, 1.25, 5], [1.3, 11.4, 1.15, 1.2, 5], [3.9, 11.7, 0.95, 1.2, 5], [0, 12.6, 0.1, 1.15, 5]]) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (d > 0.5) F.bois.push([0.1, y - 1.7, 0, x, y - 0.2, z, 0.1, 0.04, 3]); boule(x, y, z, R, 0.55, n, 1.95); }
    F.centre = [0, 10.2, 0];
  } else if (kind === 1) {   // feuillu : houppier arrondi en plusieurs masses
    F.bois.push([0, -0.6, 0, 0, 4.2, 0, 0.36, 0.22, 6]);
    for (const [a, y, d, R, n] of [[0.2, 5.2, 1.25, 1.1, 6], [1.8, 5.7, 1.3, 1.1, 6], [3.4, 5.1, 1.25, 1.1, 6], [5.0, 5.8, 1.25, 1.1, 6], [1.0, 7.4, 0.7, 1.15, 6], [4.0, 7.7, 0.6, 1.15, 6], [0, 8.8, 0.1, 0.8, 4]]) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (d > 1) F.bois.push([0, 3.4, 0, x, y, z, 0.14, 0.05, 3]); boule(x, y, z, R, 0.95, n, 1.75); }
    F.centre = [0, 6.2, 0];
  } else if (kind === 2) {   // buisson
    for (const [a, y, d, R, n] of [[0, 1.35, 0.1, 0.62, 5], [0.6, 0.7, 0.8, 0.45, 4], [2.7, 0.75, 0.78, 0.45, 4], [4.7, 0.68, 0.8, 0.45, 4]]) boule(Math.cos(a) * d, y, Math.sin(a) * d, R, 0.45, n, 1.4);
    F.centre = [0, 0.5, 0];
  } else {   // épicéa, mélèze : étages de branches qui retombent, de plus en plus courts
    const H = HAUT[kind], m = kind === 4, n = m ? 10 : 12, R0 = m ? 2.35 : 2.6, y0 = m ? 2.4 : 1.1;
    F.bois.push([0, -0.6, 0, 0, H * 0.93, 0, m ? 0.27 : 0.3, 0.03, 5]);
    for (let k = 0; k < n; k++) { const t = k / n, y = y0 + (H - y0) * Math.pow(t, 0.93), R = R0 * Math.pow(1 - t, 0.82) * (0.92 + r() * 0.16) + 0.12, h = (H - y0) / n * (m ? 1.7 : 1.9); F.etages.push([y, Math.min(H, y + h), R, 0.72 + 0.28 * t, r() * 6.283]); }
    F.centre = [0, 0, 0];
  }
  const [, cy] = F.centre; let mx = 0.01; for (const p of F.touf) mx = Math.max(mx, Math.hypot(p[0], (p[1] - cy) * 1.1, p[2]));
  const lo = Math.min(...F.touf.map(p => p[1])), hi = Math.max(...F.touf.map(p => p[1]));
  for (const p of F.touf) p[4] = 0.56 + 0.3 * Math.min(1, Math.hypot(p[0], (p[1] - cy) * 1.1, p[2]) / mx) + 0.22 * (p[1] - lo) / (hi - lo);   // cœur et dessous du houppier plus sombres
  return F;
}
const FORMES = [0, 1, 2, 3, 4].map(forme);

export function geometrie(kind) {
  const F = FORMES[kind], pos = [], nor = [], uv = [], col = [], ap = [], idx = [], e = 2 / 512;
  const U = (k, u, v) => { const [i, j] = CASE[k]; return [(i + e + u * (1 - 2 * e)) / 3, 1 - (j + e + (1 - v) * (1 - 2 * e)) / 2]; };
  const s = (x, y, z, n, k, u, v, a, p = [0, 0, 0]) => { pos.push(x, y, z); nor.push(...n); uv.push(...U(k, u, v)); col.push(a, a, a); ap.push(...p); return pos.length / 3 - 1; };
  for (const [x0, y0, z0, x1, y1, z1, r0, r1, n] of F.bois) {
    const ax = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), L = ax.length(); ax.normalize(); const u = new THREE.Vector3(0, 0, 1).cross(ax).normalize(), w = ax.clone().cross(u); let a0, b0;
    for (let k = 0; k <= n; k++) { const t = k / n * 6.283, d = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)), N = [d.x, d.y, d.z], a = s(x0 + d.x * r0, y0 + d.y * r0, z0 + d.z * r0, N, 'bark', k / n, 0, 0.8), b = s(x1 + d.x * r1, y1 + d.y * r1, z1 + d.z * r1, N, 'bark', k / n, Math.min(1, L / 7), 0.8); if (k) idx.push(a0, a, b0, b0, a, b); a0 = a; b0 = b; }
  }
  const [cx, cy, cz] = F.centre, q = rng(5 + kind);
  for (const [x, y, z, t, o] of F.touf) {
    const N = new THREE.Vector3(x - cx, (y - cy) * 0.8, z - cz).normalize().multiplyScalar(0.8).add(new THREE.Vector3(0, 0.62, 0)).normalize(), n = [N.x, N.y, N.z], a = (q() - 0.5) * 1.1, m = q() < 0.5 ? 1 : 0, I = [];   // tournée un peu, une sur deux en miroir
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) I.push(s(x, y, z, n, F.case, m ? (1 - i) / 2 : (1 + i) / 2, (1 + j) / 2, o * (0.93 + 0.07 * j), [i * Math.cos(a) - j * Math.sin(a), i * Math.sin(a) + j * Math.cos(a), t / 2]));
    idx.push(I[0], I[1], I[2], I[0], I[2], I[3]);
  }
  const S = 7;
  for (const [y0, y1, R, o, a0] of F.etages) { let A, B; for (let k = 0; k <= S; k++) { const t = a0 + k / S * 6.283, c = Math.cos(t), z = Math.sin(t), j = 1 + (k % S % 2 ? 0.1 : -0.08);
      const a = s(c * R * j, y0 - 0.12 * R * j, z * R * j, [c * 0.8, 0.6, z * 0.8], F.case, k & 1 ? 1 : 0, 0, o, [0, -0.75, 0]), b = s(c * R * 0.07, y1, z * R * 0.07, [c * 0.6, 0.8, z * 0.6], F.case, k & 1 ? 1 : 0, 1, o * 0.62, [0, 0.35, 0]);
      if (k) idx.push(A, B, a, a, B, b); A = a; B = b; } }
  const g = new THREE.BufferGeometry(), at = (n, a, d) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, d));
  at('position', pos, 3); at('normal', nor, 3); at('uv', uv, 2); at('color', col, 3); at('aP', ap, 3); g.setIndex(idx);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-LARGE[kind] / 2, -0.6, -LARGE[kind] / 2), new THREE.Vector3(LARGE[kind] / 2, HAUT[kind], LARGE[kind] / 2)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

// ---------- images des arbres lointains, dessinées d'après les mêmes formes (vue de face) ----------
export function images() {
  const { c: at } = atlas(), P = 256, T = toile(P, P), tg = T.getContext('2d'), fin = (g) => { g.imageSmoothingQuality = 'high'; return g; }, petit = {};
  // case réduite par moitiés (512 → 256) : réduite d'un coup, elle laissait un quadrillage
  const reduit = (k) => petit[k] ||= [P].reduce((src, n) => { const c = toile(n, n), g = fin(c.getContext('2d')); src ? g.drawImage(src, 0, 0, n, n) : g.drawImage(at, CASE[k][0] * C, CASE[k][1] * C, C, C, 0, 0, n, n); return c; }, null);
  const morceau = (k, ombre) => { tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, P, P); tg.drawImage(reduit(k), 0, 0); tg.globalCompositeOperation = 'source-atop'; tg.fillStyle = `rgba(8,12,6,${Math.max(0, Math.min(0.85, 1 - ombre))})`; tg.fillRect(0, 0, P, P); return T; };
  return FORMES.map((F, kind) => {
    const W = kind === 2 ? 512 : 768, H = kind === 2 ? 512 : 1536, c = toile(W, H), g = fin(c.getContext('2d')), kx = W / LARGE[kind], ky = H / HAUT[kind], X = (x) => W / 2 + x * kx, Y = (y) => H - y * ky;
    for (const [x0, y0, , x1, y1, , r0, r1] of F.bois) { const d = Math.hypot((x1 - x0) * kx, (y1 - y0) * ky), nx = (y1 - y0) * ky / d, ny = (x1 - x0) * kx / d, a = r0 * kx, b = r1 * kx; const gr = g.createLinearGradient(X(x0) - a, 0, X(x0) + a, 0); gr.addColorStop(0, '#6d533e'); gr.addColorStop(1, '#3b2c20'); g.fillStyle = gr; g.beginPath(); g.moveTo(X(x0) - nx * a, Y(y0) - ny * a); g.lineTo(X(x1) - nx * b, Y(y1) - ny * b); g.lineTo(X(x1) + nx * b, Y(y1) + ny * b); g.lineTo(X(x0) + nx * a, Y(y0) + ny * a); g.fill(); }
    for (const [x, y, , t, o] of [...F.touf].sort((a, b) => a[2] - b[2])) { const m = morceau(F.case, o); g.save(); g.translate(X(x), Y(y)); g.rotate(Math.sin(x * 9 + y * 5) * 0.8); g.drawImage(m, -t / 2 * kx, -t / 2 * ky, t * kx, t * ky); g.restore(); }
    for (const [y0, y1, R, o, a0] of F.etages) for (let k = -2; k <= 2; k++) {   // cinq pans par étage, les bords d'abord
      const p = [-2, 2, -1, 1, 0][k + 2], t = p * 0.62 + Math.sin(a0) * 0.1, xa = Math.sin(t - 0.34) * R, xb = Math.sin(t + 0.34) * R, h = (y1 - y0) * ky * 1.08; g.save(); g.beginPath(); g.moveTo(X(0) - 1, Y(y1)); g.lineTo(X(0) + 1, Y(y1)); g.lineTo(X(R * 1.12), Y(y1) + h); g.lineTo(X(-R * 1.12), Y(y1) + h); g.clip(); g.setTransform((xb - xa) * kx / P, 0, (xa + xb) / 2 * 0.9 * kx / P, h / P, X((xa + xb) / 2 * 0.1) - (xb - xa) / 2 * kx, Y(y1)); g.drawImage(morceau(F.case, o * (0.96 - 0.12 * Math.abs(p))), 0, 0); g.restore(); }
    const c2 = toile(W / 2, H / 2); fin(c2.getContext('2d')).drawImage(c, 0, 0, W / 2, H / 2);   // dessiné en double puis réduit : pas de quadrillage
    const t = new THREE.CanvasTexture(c2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  });
}

// ---------- matières ----------
export const VOL_U = { uVol: { value: new THREE.Vector4(0, 0, 0, 0) } };   // x, z de la caméra, rayon, inutilisé
const PART = 'uniform vec4 uVol; varying float vVol;\nfloat volPart(vec2 p) { return uVol.z > 0.0 ? clamp((uVol.z - distance(p, uVol.xy)) / (0.1 * uVol.z), 0.0, 1.0) : 0.0; }\n';
const GRAIN = 'fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453)';
const TOUF = `attribute vec3 aP;
vec3 volDir(vec3 w) { mat3 M = mat3(instanceMatrix); return vec3(dot(M[0], w) / dot(M[0], M[0]), dot(M[1], w) / dot(M[1], M[1]), dot(M[2], w) / dot(M[2], M[2])) ; }
vec3 volCoin() { return volDir(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])) * aP.x + volDir(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])) * aP.y; }
vec3 volJeu(vec3 p) { vec3 o = instanceMatrix[3].xyz; return aP.z > 0.0 ? sin(o.xzx * vec3(1.7, 2.3, 1.1) + p.yzx * vec3(3.1, 2.7, 3.7)) * 0.28 * aP.z : vec3(0.0); }\n`;
const POSE = '#include <begin_vertex>\n if (aP.z > 0.0) { float volE = length(instanceMatrix[0].xyz); transformed += volJeu(position) + volCoin() * aP.z * volE; }';
// enveloppe commune : matière(s) déjà préparées (saisons, lumière des feuilles…) → touffes face caméra ; fondu = disparaît au-delà du rayon
export function enVolume(mat, fondu) {
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r); Object.assign(sh.uniforms, VOL_U);
    let v = sh.vertexShader.replace('#include <begin_vertex>', POSE);
    if (!mat.isMeshDepthMaterial) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n if (aP.z > 0.0) objectNormal = normalize(objectNormal + normalize(volCoin()) * 0.3 * length(aP.xy));');
    if (fondu) v = v.replace('#include <project_vertex>', '#include <project_vertex>\n vVol = volPart(instanceMatrix[3].xz); if (vVol <= 0.0) gl_Position = vec4(0.0, 0.0, -9.0, 1.0);');
    if (!mat.isMeshDepthMaterial) { v = 'varying float vHa;\n' + v.replace('#include <uv_vertex>', '#include <uv_vertex>\n vHa = aP.y;'); sh.fragmentShader = 'varying float vHa;\n' + sh.fragmentShader; }   // haut (+1) ou bas (-1) de la touffe : la neige tient en haut
    sh.vertexShader = (fondu ? PART : '') + TOUF + v;
    if (fondu) sh.fragmentShader = 'varying float vVol;\n' + sh.fragmentShader.replace('void main() {', `void main() {\n if (vVol < 1.0 && ${GRAIN} >= vVol) discard;`);
  };
  mat.customProgramCacheKey = () => (pk ? pk() : '') + 'vol' + (fondu ? 1 : 0); return mat;
}
// plans croisés : s'effacent là où l'arbre en volume est dessiné ; un plan vu par la tranche s'efface aussi (« fente verticale »)
export function horsVolume(mat) {
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey?.bind(mat), D = mat.isMeshDepthMaterial;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r); Object.assign(sh.uniforms, VOL_U);
    sh.vertexShader = PART + 'varying float vTra;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
 vVol = volPart(instanceMatrix[3].xz); vTra = 1.0;
 ${D ? '' : '{ vec2 pn = normalize((mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z)).xz), pv = cameraPosition.xz - instanceMatrix[3].xz; vTra = smoothstep(0.1, 0.24, abs(dot(pn, pv)) / max(length(pv), 0.01)); }'}
 if (vVol >= 1.0 || vTra <= 0.0) gl_Position = vec4(0.0, 0.0, -9.0, 1.0);`);
    sh.fragmentShader = 'varying float vVol; varying float vTra;\n' + sh.fragmentShader.replace('void main() {', `void main() {\n { float gr = ${GRAIN}; if ((vVol > 0.0 && gr < vVol) || (vTra < 1.0 && gr >= vTra)) discard; }`);
  };
  mat.customProgramCacheKey = () => (pk ? pk() : '') + 'hors'; return mat;
}
export const matiereVolume = () => new THREE.MeshStandardMaterial({ map: atlas().t, vertexColors: true, alphaTest: 0.45, roughness: 0.9, side: THREE.DoubleSide });
export const ombre = () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

// ---------- arbres proches : un seul groupe par espèce, rempli d'après les tuiles autour de la caméra ----------
export class ArbresProches {
  constructor(scene, mats) {
    this.scene = scene; this.mats = mats; this.im = []; this.x = 1e9; this.z = 1e9; this.R = 0; this.sale = true; this.n = 0;
    this.prof = enVolume(ombre(), true);
  }
  groupe(k, n) {
    let im = this.im[k]; if (im && im.instanceMatrix.count >= n) return im;
    if (im) { this.scene.remove(im); im.dispose(); }
    im = this.im[k] = new THREE.InstancedMesh((this.geo ||= [])[k] ||= geometrie(k), this.mats[k], Math.ceil(n * 1.4) + 32);
    im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.name = 'arbres-volume'; im.frustumCulled = false; im.receiveShadow = true; im.customDepthMaterial = this.prof; this.scene.add(im); return im;
  }
  // appelé à chaque image : ne refait la liste que tous les 8 m, ou quand une tuile change
  maj(cam, tiles, taille, R, ombres) {
    const u = VOL_U.uVol.value; u.set(cam.x, cam.z, R, 0);
    if (!(R > 0)) { for (const im of this.im) if (im) im.visible = false; this.R = 0; return; }
    if (!this.sale && R === this.R && Math.hypot(cam.x - this.x, cam.z - this.z) < 8) return;
    this.sale = false; this.x = cam.x; this.z = cam.z; this.R = R; const L = R + 9, L2 = L * L, src = [[], [], [], [], []], N = [0, 0, 0, 0, 0];
    for (const [c, t] of tiles) {
      if (!t.trees) continue; const [i, j] = c.split(','), dx = Math.max(i * taille - cam.x, 0, cam.x - (+i + 1) * taille), dz = Math.max(j * taille - cam.z, 0, cam.z - (+j + 1) * taille); if (dx * dx + dz * dz > L2) continue;
      for (const m of t.trees) { src[m.userData.kind].push(m); N[m.userData.kind] += m.count; }
    }
    this.n = 0;
    for (let k = 0; k < 5; k++) {
      if (!N[k]) { if (this.im[k]) this.im[k].visible = false; continue; }
      const im = this.groupe(k, N[k]), A = im.instanceMatrix.array, B = im.instanceColor.array; let n = 0;
      for (const m of src[k]) { const a = m.instanceMatrix.array, b = m.instanceColor.array; for (let q = 0; q < m.count; q++) { const o = q * 16, x = a[o + 12] - cam.x, z = a[o + 14] - cam.z; if (x * x + z * z > L2) continue; for (let e = 0; e < 16; e++) A[n * 16 + e] = a[o + e]; B[n * 3] = b[q * 3]; B[n * 3 + 1] = b[q * 3 + 1]; B[n * 3 + 2] = b[q * 3 + 2]; n++; } }
      im.count = n; im.visible = n > 0; im.castShadow = ombres; this.n += n;
      for (const [at, d] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * d); at.needsUpdate = true; }
    }
  }
}
