// Textures générées au chargement (aucun fichier image) : grain du sol, mer, feuillages, façades, tuiles, asphalte.
import * as THREE from 'three';
import { asphaltImage } from './phtex.js';
import { LK } from './look2.js';

const LOOK_ROAD = new URLSearchParams(location.search).get('look') !== '0'; // ?look=0 = ancien asphalte dessiné
export function rng(seed) { let s = seed | 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; }; }
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cvBase = cv;
const tex = (c, srgb = true, repeat = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
};
// bruit périodique (raccord parfait) par somme de sinus à fréquences entières
function periodic(N, octaves, seed) {
  const r = rng(seed), waves = [];
  for (let o = 0; o < octaves; o++) for (let k = 0; k < 6; k++) {
    const f = 2 ** o * (1 + Math.floor(r() * 3));
    waves.push([Math.round((r() * 2 - 1) * f), Math.round((r() * 2 - 1) * f), r() * 6.283, 1 / (o + 1) ** 1.3]);
  }
  const out = new Float32Array(N * N);
  let mn = 1e9, mx = -1e9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const [fx, fy, ph, a] of waves) v += a * Math.sin(6.283 * (fx * x + fy * y) / N + ph);
    out[y * N + x] = v; mn = Math.min(mn, v); mx = Math.max(mx, v);
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn);
  return out;
}

// grain du sol : multiplicateur autour de 1 (cailloux, herbe, terre)
export function groundDetail() {
  const N = 256, c = cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), r = rng(7);
  const low = periodic(N, 4, 3);
  for (let i = 0; i < N * N; i++) {
    const v = 0.78 + 0.28 * low[i] + (r() - 0.5) * 0.22;
    const q = Math.max(0, Math.min(255, v * 200));
    img.data[i * 4] = q; img.data[i * 4 + 1] = q; img.data[i * 4 + 2] = q; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, false);
}

// carte de normales pour la mer (vaguelettes)
export function waterNormals() {
  const N = 256, h = periodic(N, 5, 11), c = cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const nx = -dx * 6, ny = -dy * 6, nz = 1, l = Math.hypot(nx, ny, nz), o = (y * N + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, false);
}

// ---------- feuillages (images détourées pour arbres en plans croisés) ----------
function leafCluster(g, r, x, y, rad, n, base, light) {
  if (LK) { n = Math.round(n * 3.5); }
  for (let k = 0; k < n; k++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * rad, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.8;
    // éclairage : haut-gauche plus clair
    const sh = 0.55 + 0.6 * Math.max(0, ((x - px) * 0.5 + (y - py)) / rad + 0.5) * light + (r() - 0.5) * 0.25;
    const [cr, cg, cb] = base;
    g.fillStyle = `rgb(${Math.min(255, cr * sh) | 0},${Math.min(255, cg * sh) | 0},${Math.min(255, cb * sh) | 0})`;
    if (LK) {   // feuillage fin : petites feuilles, reflets jaune-vert côté lumière, cœur du bouquet plus sombre
      const e = Math.max(0, sh - 0.95), dk = 1 - 0.35 * Math.max(0, 1 - d / rad) * (sh < 0.8 ? 1 : 0);
      g.fillStyle = `rgb(${Math.min(255, (cr * sh + e * 90) * dk) | 0},${Math.min(255, (cg * sh + e * 70) * dk) | 0},${Math.min(255, cb * sh * dk) | 0})`;
      const s = 1 + r() * 2.2;
      g.beginPath(); g.ellipse(px, py, s, s * (0.45 + r() * 0.4), r() * 3.14, 0, 6.283); g.fill();
      continue;
    }
    const s = 2 + r() * 4;
    g.beginPath(); g.ellipse(px, py, s, s * (0.5 + r() * 0.5), r() * 3.14, 0, 6.283); g.fill();
  }
}
function trunk(g, r, x0, yb, yt, w, col) {
  g.fillStyle = col; g.beginPath(); g.moveTo(x0 - w, yb); g.lineTo(x0 - w * 0.35, yt); g.lineTo(x0 + w * 0.35, yt); g.lineTo(x0 + w, yb); g.fill();
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0, yt, w * 0.6, yb - yt);
}
export function foliage() {
  if (LK) return foliage2x();
  return foliage1();
}
// même dessin, deux fois plus fin (512 × 1024) : feuilles plus petites, bords moins « pixel »
function foliage2x() {
  const cv0 = cv;
  const big = (w, h) => { const c = cv0(w * 2, h * 2); const g = c.getContext('2d'); g.scale(2, 2); return c; };
  return foliage1(big);
}
function foliage1(cv = cvBase) {
  const W = 256, H = 512;
  // pin (laricio / maritime) : fût haut, houppier en parasol étagé
  const p = cv(W, H), gp = p.getContext('2d'), rp = rng(21);
  trunk(gp, rp, 128, 512, 150, 11, '#5b4130');
  for (let k = 0; k < 4; k++) { gp.strokeStyle = '#4e3828'; gp.lineWidth = 4; gp.beginPath(); const y = 150 + k * 14; gp.moveTo(128, y + 20); gp.lineTo(128 + (k % 2 ? 1 : -1) * (30 + rp() * 30), y - 10); gp.stroke(); }
  for (let k = 0; k < 26; k++) {
    const y = 50 + rp() * 130, spread = 30 + (y - 40) * 0.6;
    leafCluster(gp, rp, 128 + (rp() * 2 - 1) * spread, y, 22 + rp() * 16, 160, [52, 82, 42], 1);
  }
  // chêne vert : couronne dense arrondie
  const o = cv(W, H), go = o.getContext('2d'), ro = rng(33);
  trunk(go, ro, 128, 512, 300, 14, '#4f3c2e');
  for (let k = 0; k < 5; k++) { go.strokeStyle = '#4a382a'; go.lineWidth = 5; go.beginPath(); go.moveTo(128, 360); go.lineTo(60 + k * 34, 250 + ro() * 40); go.stroke(); }
  for (let k = 0; k < 40; k++) {
    const a = ro() * 6.283, d = Math.sqrt(ro()) * 95;
    leafCluster(go, ro, 128 + Math.cos(a) * d, 220 + Math.sin(a) * d * 0.85, 26 + ro() * 14, 170, [58, 84, 40], 1);
  }
  // maquis (arbousier, lentisque, ciste) : buisson bas et large
  const m = cv(W, 256), gm = m.getContext('2d'), rm = rng(45);
  for (let k = 0; k < 30; k++) {
    const x = 30 + rm() * 196, y = 120 + rm() * 110 - (1 - Math.abs(x - 128) / 128) * 60;
    const tint = rm() < 0.3 ? [96, 104, 70] : [64, 86, 46];
    leafCluster(gm, rm, x, y, 20 + rm() * 14, 140, tint, 1);
  }
  const mk = (c) => { const t = tex(c, true, false); t.generateMipmaps = true; return t; };
  return [mk(p), mk(o), mk(m)];
}

// ---------- façades (enduit + fenêtre à volets), une texture par teinte ----------
export function facades() {
  const list = [['#e9dcc3', '#4f6f5a'], ['#d8c29b', '#6a4a32'], ['#cfb38a', '#3f5f7a'], ['#e3d4bd', '#7b7f80'], ['#bfa98e', '#5d6e4a'], ['#ddd3c4', '#8a5a3c']];
  return list.map(([wall, shut], n) => {
    const S = 256, c = cv(S, S), g = c.getContext('2d'), r = rng(100 + n);
    g.fillStyle = wall; g.fillRect(0, 0, S, S);
    const img = g.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) { const k = (r() - 0.5) * 18; img.data[i] += k; img.data[i + 1] += k; img.data[i + 2] += k; }
    g.putImageData(img, 0, 0);
    // salissures en bas
    const gr = g.createLinearGradient(0, S * 0.75, 0, S); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(60,50,40,.25)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // fenêtre + volets ouverts
    const wx = 98, wy = 70, ww = 60, wh = 100;
    g.fillStyle = '#2a2f33'; g.fillRect(wx, wy, ww, wh);
    g.fillStyle = 'rgba(150,170,185,.35)'; g.fillRect(wx + 4, wy + 4, ww - 8, wh * 0.45);
    g.strokeStyle = '#d9d4c9'; g.lineWidth = 3; g.strokeRect(wx, wy, ww, wh); g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.stroke();
    g.fillStyle = shut;
    for (const sx of [wx - 32, wx + ww + 2]) {
      g.fillRect(sx, wy, 30, wh);
      g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = wy + 6; y < wy + wh; y += 8) g.fillRect(sx + 3, y, 24, 2); g.fillStyle = shut;
    }
    g.fillStyle = '#c9c2b4'; g.fillRect(wx - 6, wy + wh, ww + 12, 6); // appui
    return tex(c);
  });
}
export function roofTiles() {
  const W = 256, c = cv(W, W), g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#7d3b26'; g.fillRect(0, 0, W, W);
  for (let y = 0; y < W; y += 16) for (let x = (y / 16) % 2 ? 0 : 10; x < W + 20; x += 20) {
    const k = 0.8 + r() * 0.45;
    g.fillStyle = `rgb(${172 * k | 0},${86 * k | 0},${56 * k | 0})`;
    g.beginPath(); g.ellipse(x, y + 8, 9, 10, 0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 9, y + 14, 18, 2);
  }
  // mousse / patine
  for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(${60 + r() * 40},${55 + r() * 30},40,${r() * 0.15})`; g.fillRect(r() * W, r() * W, 6, 6); }
  return tex(c);
}
export function flatRoof() {
  const W = 128, c = cv(W, W), g = c.getContext('2d'), img = g.createImageData(W, W), r = rng(9);
  for (let i = 0; i < W * W; i++) { const v = 140 + (r() - 0.5) * 50; img.data[i * 4] = v; img.data[i * 4 + 1] = v * 0.98; img.data[i * 4 + 2] = v * 0.93; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  return tex(c);
}

// ---------- asphalte ----------
// variant : 0 = quelques raccords, 1 = sans raccord, 2 = raccords fins et pâles, 3 = enrobé neuf plus sombre (alternés le long de la route)
export const ASPHALT_VARIANTS = 4;
export function asphalt(marks = true, variant = 0) {
  const W = 512, H = 1024, c = cv(W, H), g = c.getContext('2d'), r = rng(3);
  const img = g.createImageData(W, H), low = periodic(256, 4, 17);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4, l = low[((y >> 2) % 256) * 256 + ((x >> 1) % 256)];
    let v = 70 + l * 16 + (r() - 0.5) * 30;
    if (r() < 0.02) v += 40 * r();          // gravillons clairs
    img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v * 1.03; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const NCR = LOOK_ROAD ? [3, 0, 6, 0][variant] : 14, CRA = variant === 2 ? 'rgba(20,20,20,.2)' : 'rgba(20,20,20,.35)';
  const over = (r) => {
    // usure des bandes de roulement
    g.fillStyle = LOOK_ROAD ? 'rgba(25,25,28,.07)' : 'rgba(25,25,28,.16)'; for (const x of [0.17, 0.33, 0.67, 0.83]) g.fillRect(W * x - 22, 0, 44, H);
    // fissures et reprises
    g.strokeStyle = CRA; g.lineWidth = variant === 2 ? 1 : 1.5;
    for (let k = 0; k < NCR; k++) { g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (r() - 0.5) * 30; y += r() * 25; g.lineTo(x, y); } g.stroke(); }
    // marquages (peinture un peu usée)
    const paint = (x, y, w, h) => { g.fillStyle = '#e8e6dd'; g.fillRect(x, y, w, h); for (let k = 0; k < w * h / 30; k++) { g.fillStyle = 'rgba(80,80,80,.5)'; g.fillRect(x + r() * w, y + r() * h, 2, 2); } };
    if (marks) { paint(W * 0.035, 0, 9, H); paint(W * 0.965 - 9, 0, 9, H); paint(W / 2 - 6, 0, 12, H * 0.38); }
  };
  over(r);
  const t = tex(c); t.wrapS = THREE.ClampToEdgeWrapping; t.anisotropy = 16;
  // vrai asphalte photographié (Poly Haven, CC0) sous les marquages
  if (LOOK_ROAD) asphaltImage((im) => {
    const S = W / 3, oy = (variant * 0.37 % 1) * S; g.filter = variant === 3 ? 'brightness(0.86) saturate(0.5)' : variant === 1 ? 'brightness(1.13) saturate(0.6)' : 'brightness(1.08) saturate(0.6)';
    const mir = variant & 1;   // revêtements 1 et 3 : photo en miroir (fissures ailleurs)
    for (let y = -oy; y < H; y += S) for (let x = 0; x < W; x += S) { if (mir) { g.save(); g.translate(x + S, y); g.scale(-1, 1); g.drawImage(im, 0, 0, S, S); g.restore(); } else g.drawImage(im, x, y, S, S); }
    g.filter = 'none'; over(rng(3 + variant * 11)); t.needsUpdate = true;
  });
  return t;
}
// bas-côté (essai lumière) : gravillons gris-beige côté route (u = 1), terre et herbe sèche vers l'extérieur (u = 0), bord irrégulier
export function verge() {
  const W = 256, c = cv(W, W), g = c.getContext('2d'), img = g.createImageData(W, W), r = rng(19);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, u = x / W, v = 0.78 + r() * 0.32;
    const wob = 0.33 + 0.07 * Math.sin(y * 0.11) + 0.05 * Math.sin(y * 0.37 + 1.3) + (r() - 0.5) * 0.08;
    const gr = Math.max(0, Math.min(1, (wob - u) * 9));          // 1 = herbe/terre (extérieur)
    const R = 128 * (1 - gr) + 112 * gr, G = 124 * (1 - gr) + 112 * gr, B = 114 * (1 - gr) + 62 * gr;
    img.data[i] = R * v; img.data[i + 1] = G * v; img.data[i + 2] = B * v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 900; k++) {   // cailloux
    const x = W * (0.3 + r() * 0.7), y = r() * W, s = 0.8 + r() * 2.2, l = 140 + r() * 70;
    g.fillStyle = `rgba(${l | 0},${(l * 0.97) | 0},${(l * 0.9) | 0},.8)`; g.beginPath(); g.ellipse(x, y, s, s * 0.7, r() * 3, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(40,36,30,.35)'; g.beginPath(); g.ellipse(x + 0.6, y + 0.8, s * 0.8, s * 0.4, 0, 0, 6.283); g.fill();
  }
  for (let k = 0; k < 500; k++) {   // brins d'herbe qui débordent
    const y = r() * W, x0 = W * (0.05 + r() * 0.33), len = 4 + r() * 10, t = r();
    g.strokeStyle = t < 0.5 ? 'rgba(120,128,60,.8)' : t < 0.8 ? 'rgba(90,110,50,.8)' : 'rgba(170,160,100,.8)';
    g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y + (r() - 0.5) * 4); g.stroke();
  }
  return tex(c);
}
export function gravel() {
  const W = 256, c = cv(W, W), g = c.getContext('2d'), img = g.createImageData(W, W), r = rng(12);
  for (let i = 0; i < W * W; i++) { const v = 0.75 + r() * 0.4; img.data[i * 4] = 150 * v; img.data[i * 4 + 1] = 138 * v; img.data[i * 4 + 2] = 112 * v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  return tex(c);
}

// ---------- couvert végétal au sol ----------
// touffe d'herbe sèche méditerranéenne (brins), détourée
export function grassTuft() {
  const W = 256, H = 128, c = cv(W, H), g = c.getContext('2d'), r = rng(77);
  for (let k = 0; k < 260; k++) {
    const x = 20 + r() * 216, h = 40 + r() * 80 * (1 - Math.abs(x - 128) / 150), lean = (r() - 0.5) * 40;
    const t = r(), col = t < 0.45 ? [120 + r() * 40, 130 + r() * 30, 60] : t < 0.8 ? [80 + r() * 30, 110 + r() * 30, 50] : [170, 160, 100];
    g.strokeStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`; g.lineWidth = 1.5 + r() * 1.5;
    g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + lean * 0.3, H - h * 0.6, x + lean, H - h); g.stroke();
  }
  const t = tex(c, true, false); return t;
}
// fleurs / cistes en touffe basse
export function flowerTuft() {
  const W = 256, H = 128, c = cv(W, H), g = c.getContext('2d'), r = rng(78);
  for (let k = 0; k < 120; k++) { const x = 30 + r() * 196; g.strokeStyle = `rgb(${70 + r() * 30 | 0},${100 + r() * 30 | 0},50)`; g.lineWidth = 2; g.beginPath(); g.moveTo(x, H); g.lineTo(x + (r() - 0.5) * 20, H - 20 - r() * 60); g.stroke(); }
  leafCluster(g, r, 128, 70, 70, 300, [70, 95, 52], 1);
  for (let k = 0; k < 40; k++) { g.fillStyle = r() < 0.6 ? '#f1efe6' : '#e7b7d0'; g.beginPath(); g.arc(40 + r() * 176, 30 + r() * 60, 3 + r() * 3, 0, 6.283); g.fill(); }
  return tex(c, true, false);
}
// textures de détail du sol (couleur), raccord parfait
function splat(seed, base, spread, fn) {
  const N = 256, c = cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), r = rng(seed), low = periodic(N, 5, seed + 1);
  let s = 0;
  for (let i = 0; i < N * N; i++) {
    const k = 1 + (low[i] - 0.5) * spread + (r() - 0.5) * spread * 0.8;
    const [R, G, B] = fn ? fn(k, r, low[i]) : base.map(v => v * k);
    img.data[i * 4] = Math.min(255, R); img.data[i * 4 + 1] = Math.min(255, G); img.data[i * 4 + 2] = Math.min(255, B); img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return [c, g];
}
export function groundSplats() {
  const [gc, gg] = splat(31, [118, 122, 80], 0.5);
  const r = rng(32);
  for (let k = 0; k < 2500; k++) { const x = r() * 256, y = r() * 256; gg.strokeStyle = r() < 0.5 ? 'rgba(150,150,80,.55)' : 'rgba(70,90,45,.55)'; gg.lineWidth = 1; gg.beginPath(); gg.moveTo(x, y); gg.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 5); gg.stroke(); }
  const [rc, rg] = splat(41, [128, 122, 112], 0.6);
  for (let k = 0; k < 40; k++) { rg.strokeStyle = 'rgba(40,36,32,.45)'; rg.lineWidth = 1 + r() * 1.5; rg.beginPath(); let x = r() * 256, y = r() * 256; rg.moveTo(x, y); for (let s = 0; s < 6; s++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; rg.lineTo(x, y); } rg.stroke(); }
  const [sc, sg] = splat(51, [130, 110, 85], 0.45);
  for (let k = 0; k < 1500; k++) { const v = 90 + r() * 90; sg.fillStyle = `rgb(${v},${v * 0.92 | 0},${v * 0.8 | 0})`; sg.beginPath(); sg.arc(r() * 256, r() * 256, 0.6 + r() * 1.6, 0, 6.283); sg.fill(); }
  // moyenne linéaire de chaque texture : on la divise dans le shader pour ne garder que le détail
  const avg = (cvs) => { const d = cvs.getContext('2d').getImageData(0, 0, 256, 256).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) { const x = d[i + q] / 255; m[q] += x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; } return m.map(v => v / (d.length / 4)); };
  return { grass: tex(gc), rock: tex(rc), soil: tex(sc), avg: [avg(gc), avg(rc), avg(sc)] };
}

// ---------- pistes (gravel / VTT) : texture qui se répète dans le sens de la marche ----------
// kind 1 gravier clair, 2 piste en terre (deux ornières, herbe au milieu), 3 sentier, 4 pavés
export function trackTex(kind) {
  const W = 256, H = 512, c = cv(W, H), g = c.getContext('2d'), r = rng(300 + kind);
  const base = { 1: [176, 164, 138], 2: [139, 112, 80], 3: [118, 96, 70], 4: [120, 116, 110] }[kind];
  const img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, v = 0.78 + r() * 0.34;
    d[i] = base[0] * v; d[i + 1] = base[1] * v; d[i + 2] = base[2] * v; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  if (kind === 4) {                       // pavés : rangées décalées, joints sombres
    const bw = 32, bh = 24;
    for (let y = 0; y < H; y += bh) for (let x = -bw; x < W; x += bw) {
      const ox = (y / bh) % 2 ? bw / 2 : 0, t = 0.8 + r() * 0.35;
      g.fillStyle = `rgb(${118 * t | 0},${113 * t | 0},${106 * t | 0})`;
      g.beginPath(); g.roundRect(x + ox + 2, y + 2, bw - 4, bh - 4, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + ox + 5, y + 4, bw - 12, 3);
    }
    return tex(c);
  }
  // cailloux
  const nS = kind === 1 ? 2600 : kind === 2 ? 900 : 500;
  for (let k = 0; k < nS; k++) {
    const x = r() * W, y = r() * H, rad = 0.8 + r() * (kind === 1 ? 2.4 : 3.2), t = 0.7 + r() * 0.6;
    g.fillStyle = `rgb(${(kind === 1 ? 200 : 165) * t | 0},${(kind === 1 ? 190 : 150) * t | 0},${(kind === 1 ? 168 : 128) * t | 0})`;
    g.beginPath(); g.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, 6.283); g.fill();
  }
  if (kind === 1) {                       // traces de roues plus tassées
    g.fillStyle = 'rgba(90,80,62,.16)'; g.fillRect(W * 0.2, 0, W * 0.14, H); g.fillRect(W * 0.66, 0, W * 0.14, H);
  }
  if (kind === 2) {                       // ornières sombres, bande d'herbe au milieu, bords enherbés
    g.fillStyle = 'rgba(60,44,28,.30)'; g.fillRect(W * 0.16, 0, W * 0.16, H); g.fillRect(W * 0.68, 0, W * 0.16, H);
    for (const [x0, x1, n] of [[0.4, 0.6, 900], [0, 0.08, 500], [0.92, 1, 500]]) for (let k = 0; k < n; k++) {
      const x = (x0 + r() * (x1 - x0)) * W, y = r() * H, t = r();
      g.strokeStyle = t < 0.5 ? 'rgb(96,112,52)' : t < 0.8 ? 'rgb(124,128,66)' : 'rgb(150,140,90)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 8); g.stroke();
    }
  }
  if (kind === 3) {                       // sentier : sillon central tassé, racines
    g.fillStyle = 'rgba(70,52,34,.35)'; g.fillRect(W * 0.3, 0, W * 0.4, H);
    g.strokeStyle = 'rgba(70,50,30,.8)'; g.lineWidth = 4;
    for (let k = 0; k < 5; k++) { const y = r() * H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 40, W * 0.7, y + (r() - 0.5) * 40, W, y + (r() - 0.5) * 30); g.stroke(); }
  }
  return tex(c);
}
