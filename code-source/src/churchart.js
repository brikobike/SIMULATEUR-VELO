// Portes en bois et vitraux des églises (12.65, Patrick : « une jolie porte en bois et quelques vitraux aux fenêtres »).
// Une seule image pour tout : porte, vitraux, abat-son et une case blanche pour les parties unies (moulures, cloches, croix).
// Les églises gardent ainsi leurs quatre matières, donc le même nombre de dessins par image.
import * as THREE from 'three';
import { rng } from './textures.js';
import { NIGHT } from './daylight.js';

const S = 1024;
// cases de l'image : x, y, largeur, hauteur (pixels). Les vitraux occupent toute la moitié haute : c'est ce que lit l'éclairage de nuit.
export const CELL = { glass0: [8, 8, 208, 480], glass1: [232, 8, 208, 480], glass2: [456, 8, 208, 480], rose: [680, 8, 336, 336], door: [8, 528, 272, 480], louvre: [296, 528, 160, 400], blank: [600, 640, 256, 256] };
const LEAD = '#17140f', JEWEL = ['#c3202b', '#1c4fb4', '#e6a91c', '#1f8a4c', '#7a2c94', '#d9631e', '#2f8fc9'];

function pane(g, r, col, path) {   // un morceau de verre : couleur un peu inégale, serti de plomb
  g.beginPath(); path(); g.fillStyle = col; g.fill();
  g.fillStyle = `rgba(${r() < 0.55 ? '255,250,225' : '0,0,20'},${(r() * 0.24).toFixed(3)})`; g.fill();
  g.strokeStyle = LEAD; g.stroke();
}
const disc = (g, x, y, a) => () => g.arc(x, y, a, 0, 7);
const quad = (g, ...p) => () => { p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };

function lancet(g, [X, Y, W, H], kind) {
  const r = rng(311 + kind * 17), ground = ['#1d459c', '#8f1d2b', '#1b6b52'][kind], ground2 = ['#2f6fc4', '#b8323a', '#2c9470'][kind];
  g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.translate(X, Y); g.lineWidth = 3.5; g.lineJoin = 'round';
  const w = W / 6, h = w * 1.25;   // fond de losanges
  for (let j = -1; j * h / 2 < H + h; j++) for (let i = -1; i <= 6; i++) { const x = i * w + (j & 1 ? w / 2 : 0), y = j * h / 2; pane(g, r, r() < 0.5 ? ground : ground2, quad(g, [x + w / 2, y - h / 2], [x + w, y], [x + w / 2, y + h / 2], [x, y])); }
  const B = 24, n = 15;            // bordure de petits carreaux de couleur
  for (let k = 0; k < n; k++) for (const x of [0, W - B]) pane(g, r, JEWEL[(k + kind) % 2 ? 2 : k % 4 ? 0 : 3], quad(g, [x, k * H / n], [x + B, k * H / n], [x + B, (k + 1) * H / n], [x, (k + 1) * H / n]));
  g.lineWidth = 5; const cx = W / 2;
  if (kind === 1) for (let k = 0; k < 3; k++) {   // trois médaillons à fleur
    const y = H * (0.24 + k * 0.27), R = 54; pane(g, r, '#e6a91c', disc(g, cx, y, R)); pane(g, r, ['#1c4fb4', '#1f8a4c', '#1c4fb4'][k], disc(g, cx, y, R - 11));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; pane(g, r, i % 2 ? '#f2e6c4' : '#d9402f', disc(g, cx + Math.cos(a) * 24, y + Math.sin(a) * 24, 14)); }
    pane(g, r, '#f3c531', disc(g, cx, y, 11));
  } else {                         // un personnage auréolé, en robe et manteau
    const robe = ['#c3202b', '#1c4fb4'][kind >> 1], cloak = ['#e6a91c', '#f0e2bd'][kind >> 1], y = H * 0.3;
    pane(g, r, '#f3c531', disc(g, cx, y, 40));
    pane(g, r, robe, () => { g.moveTo(cx - 20, y + 26); g.lineTo(cx + 20, y + 26); g.lineTo(cx + 44, H * 0.8); g.lineTo(cx - 44, H * 0.8); g.closePath(); });
    for (const s of [-1, 1]) pane(g, r, cloak, () => { g.moveTo(cx + s * 16, y + 24); g.quadraticCurveTo(cx + s * 56, y + 44, cx + s * 58, H * 0.8); g.lineTo(cx + s * 30, H * 0.8); g.quadraticCurveTo(cx + s * 30, H * 0.55, cx + s * 10, y + 40); g.closePath(); });
    pane(g, r, '#e9c39c', () => g.ellipse(cx, y + 2, 17, 22, 0, 0, 7));
    pane(g, r, '#e9c39c', disc(g, cx, H * 0.52, 12));
    pane(g, r, '#e6a91c', quad(g, [B, H * 0.8], [W - B, H * 0.8], [W - B, H * 0.86], [B, H * 0.86]));
    for (let i = 0; i < 4; i++) { const q = (W - 2 * B) / 4; pane(g, r, JEWEL[(i * 3 + kind) % 7], quad(g, [B + i * q, H * 0.86], [B + (i + 1) * q, H * 0.86], [B + (i + 1) * q, H], [B + i * q, H])); }
  }
  g.fillStyle = LEAD; for (let k = 1; k < 5; k++) g.fillRect(0, H * k / 5 - 2, W, 4);   // barlotières
  g.restore();
}
function rose(g, [X, Y, W]) {   // rosace : cœur, douze pétales, couronne de ronds
  const r = rng(77), c = W / 2, N = 12, da = Math.PI * 2 / N; g.save(); g.beginPath(); g.rect(X, Y, W, W); g.clip(); g.translate(X + c, Y + c); g.lineWidth = 5; g.lineJoin = 'round';
  g.fillStyle = '#1d459c'; g.fillRect(-c, -c, W, W);
  for (let i = 0; i < N; i++) {
    const a = i * da, p = (R, b) => [Math.cos(b) * R, Math.sin(b) * R];
    pane(g, r, i % 2 ? '#1c4fb4' : '#7a2c94', () => { g.arc(0, 0, c * 1.02, a, a + da); g.arc(0, 0, c * 0.66, a + da, a, true); g.closePath(); });
    pane(g, r, i % 2 ? '#c3202b' : '#e6a91c', () => { g.moveTo(...p(c * 0.24, a + da / 2)); g.quadraticCurveTo(...p(c * 0.5, a + da * 0.02), ...p(c * 0.7, a + da / 2)); g.quadraticCurveTo(...p(c * 0.5, a + da * 0.98), ...p(c * 0.24, a + da / 2)); });
    pane(g, r, i % 2 ? '#f3c531' : '#2f8fc9', disc(g, ...p(c * 0.84, a + da / 2), c * 0.115));
  }
  pane(g, r, '#e6a91c', disc(g, 0, 0, c * 0.25)); pane(g, r, '#c3202b', disc(g, 0, 0, c * 0.17)); pane(g, r, '#f7ecc8', disc(g, 0, 0, c * 0.07));
  g.restore();
}
function door(g, [X, Y, W, H]) {   // deux vantaux de noyer : planches veinées, panneaux moulurés, pentures et anneaux de fer
  const r = rng(58); g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.translate(X, Y);
  g.fillStyle = '#7b4a28'; g.fillRect(0, 0, W, H);
  const n = 10, pw = W / n;
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,18,4' : '196,128,70'},${0.06 + r() * 0.16})`; g.fillRect(i * pw, 0, pw, H);
    for (let k = 0; k < 9; k++) { g.strokeStyle = `rgba(48,22,6,${0.1 + r() * 0.2})`; g.lineWidth = 0.6 + r(); const x = i * pw + r() * pw, d = (r() - 0.5) * 5; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + d, H * 0.3, x - d, H * 0.6, x + d * 0.5, H); g.stroke(); } }
  const relief = (x, y, w, h, up) => { const t = 5; g.fillStyle = up ? 'rgba(255,205,150,.38)' : 'rgba(25,10,2,.62)'; g.fillRect(x, y, w, t); g.fillRect(x, y, t, h); g.fillStyle = up ? 'rgba(25,10,2,.62)' : 'rgba(255,205,150,.34)'; g.fillRect(x, y + h - t, w, t); g.fillRect(x + w - t, y, t, h); };
  const top = W / 2;   // naissance de l'arc
  for (const x0 of [0, W / 2]) { const w = W / 2;
    for (const [a, b] of [[top + 8, 118], [top + 142, 88], [top + 246, 84]]) { g.fillStyle = 'rgba(38,16,4,.22)'; g.fillRect(x0 + 20, a, w - 40, b); relief(x0 + 20, a, w - 40, b, false); relief(x0 + 32, a + 12, w - 64, b - 24, true); }
  }
  g.strokeStyle = 'rgba(25,10,2,.6)'; g.lineWidth = 5; g.beginPath(); g.arc(W / 2, top - 6, W / 2 - 18, Math.PI, 0); g.closePath(); g.stroke();   // imposte rayonnante
  for (let i = 1; i < 8; i++) { const a = Math.PI + i * Math.PI / 8; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * 24, top - 6 + Math.sin(a) * 24); g.lineTo(W / 2 + Math.cos(a) * (W / 2 - 18), top - 6 + Math.sin(a) * (W / 2 - 18)); g.stroke(); }
  g.fillStyle = '#1b0d04'; g.fillRect(W / 2 - 2.5, top - 4, 5, H); g.fillRect(0, top - 8, W, 5);
  g.fillStyle = '#1f1c1a'; g.strokeStyle = '#1f1c1a';
  for (const y of [top + 134, top + 238]) for (const s of [0, 1]) { const at = (x) => s ? W - x : x; g.fillRect(s ? W - 92 : 0, y - 5, 92, 9); g.lineWidth = 5; for (const v of [-1, 1]) { g.beginPath(); g.arc(at(92), y + v * 9, 9, 0, 7); g.stroke(); }
    g.fillStyle = '#6d675f'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(at(14 + k * 22), y - 1, 2.6, 0, 7); g.fill(); } g.fillStyle = '#1f1c1a'; }
  g.lineWidth = 4; g.strokeStyle = '#c79a45'; for (const x of [W / 2 - 13, W / 2 + 13]) { g.beginPath(); g.arc(x, top + 188, 8, 0, 7); g.stroke(); }
  const G = g.createLinearGradient(0, H - 90, 0, H); G.addColorStop(0, 'rgba(30,16,6,0)'); G.addColorStop(1, 'rgba(30,16,6,.5)'); g.fillStyle = G; g.fillRect(0, H - 90, W, 90);
  g.restore();
}
function louvre(g, [X, Y, W, H]) {   // abat-son des clochers : lames de bois inclinées
  g.fillStyle = '#15110d'; g.fillRect(X, Y, W, H); const n = 11, h = H / n;
  for (let k = 0; k < n; k++) { const G = g.createLinearGradient(0, Y + k * h, 0, Y + (k + 0.72) * h); G.addColorStop(0, '#6f5a45'); G.addColorStop(1, '#3a2c20'); g.fillStyle = G; g.fillRect(X, Y + k * h, W, h * 0.72); }
}

export function churchMaterial() {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 3; k++) lancet(g, CELL['glass' + k], k);
  rose(g, CELL.rose); door(g, CELL.door); louvre(g, CELL.louvre);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.92, metalness: 0 });
  // vitraux : couleurs lisibles même à l'ombre, église éclairée de l'intérieur la nuit
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vMapUv.y > 0.51) totalEmissiveRadiance += diffuseColor.rgb * mix(0.22, 1.1, uNight);');
  };
  m.customProgramCacheKey = () => 'eglises-vitraux';
  return m;
}

// Met une surface plate (repère local x, y) dans une case de l'image ; crop : garde les proportions en coupant le bas de la case
export function toCell(g, cell, crop) {
  g.computeBoundingBox(); const { min, max } = g.boundingBox, [X, Y, W, H] = CELL[cell], w = max.x - min.x, h = max.y - min.y;
  const part = crop ? Math.min(1, (h / w) / (H / W)) : 1, p = g.attributes.position, uv = g.attributes.uv, e = 2;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (X + e + (p.getX(i) - min.x) / w * (W - 2 * e)) / S, 1 - (Y + e + (max.y - p.getY(i)) / h * (H * part - 2 * e)) / S);
  return g;
}
export const BLANK = [(CELL.blank[0] + 128) / S, 1 - (CELL.blank[1] + 128) / S];
