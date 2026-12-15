// Textures de façades et de toits par région (dessinées sur place, aucune image téléchargée).
// Une tuile de façade = une travée de 3,4 m × un étage de 3 m ; la fenêtre est toujours au même
// endroit (x 98-158, y 70-170 sur 256) pour que l'éclairage de nuit des fenêtres reste juste.
import * as THREE from 'three';
import { rng } from './textures.js';

const S = 256, WX = 98, WY = 70, WW = 60, WH = 100;
const cv = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
const tx = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t; };
function grain(g, r, k = 16) { const img = g.getImageData(0, 0, S, S); for (let i = 0; i < img.data.length; i += 4) { const d = (r() - 0.5) * k; img.data[i] += d; img.data[i + 1] += d; img.data[i + 2] += d; } g.putImageData(img, 0, 0); }
function dirt(g) { const gr = g.createLinearGradient(0, S * 0.75, 0, S); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(60,50,40,.22)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
function windowGlass(g, frame = '#d9d4c9', cross = true) {
  g.fillStyle = '#2a2f33'; g.fillRect(WX, WY, WW, WH);
  g.fillStyle = 'rgba(150,170,185,.35)'; g.fillRect(WX + 4, WY + 4, WW - 8, WH * 0.45);
  g.strokeStyle = frame; g.lineWidth = 4; g.strokeRect(WX, WY, WW, WH);
  if (cross) { g.lineWidth = 3; g.beginPath(); g.moveTo(WX + WW / 2, WY); g.lineTo(WX + WW / 2, WY + WH); g.moveTo(WX, WY + WH * 0.4); g.lineTo(WX + WW, WY + WH * 0.4); g.stroke(); }
}
function shutters(g, col, slats = true) {
  for (const sx of [WX - 32, WX + WW + 2]) { g.fillStyle = col; g.fillRect(sx, WY, 30, WH); if (slats) { g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = WY + 6; y < WY + WH; y += 8) g.fillRect(sx + 3, y, 24, 2); } }
}
function sill(g, col = '#c9c2b4') { g.fillStyle = col; g.fillRect(WX - 6, WY + WH, WW + 12, 6); }
function stones(g, r, base, var_, mortar, sz = 22) {
  g.fillStyle = mortar; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += sz * 0.7) {
    let x = -r() * sz;
    while (x < S) { const w = sz * (0.7 + r() * 0.9), h = sz * 0.7 - 3, v = (r() - 0.5) * var_; const [R, G, B] = base;
      g.fillStyle = `rgb(${R + v | 0},${G + v | 0},${B + v * 0.9 | 0})`; g.beginPath(); g.roundRect ? g.roundRect(x + 1.5, y + 1.5, w - 3, h, 4) : g.rect(x + 1.5, y + 1.5, w - 3, h); g.fill(); x += w; }
  }
}
function bricks(g, r, base) {
  g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, S, S);
  for (let y = 0, row = 0; y < S; y += 10, row++) for (let x = row % 2 ? -12 : 0; x < S; x += 24) { const v = (r() - 0.5) * 40; g.fillStyle = `rgb(${base[0] + v | 0},${base[1] + v * 0.6 | 0},${base[2] + v * 0.5 | 0})`; g.fillRect(x + 1, y + 1, 22, 8); }
}
function planks(g, r, base, vertical, w = 16) {
  const [R, G, B] = base;
  for (let k = 0; k * w < S; k++) { const v = (r() - 0.5) * 26; g.fillStyle = `rgb(${R + v | 0},${G + v | 0},${B + v | 0})`; vertical ? g.fillRect(k * w, 0, w, S) : g.fillRect(0, k * w, S, w);
    g.fillStyle = 'rgba(0,0,0,.28)'; vertical ? g.fillRect(k * w, 0, 2, S) : g.fillRect(0, k * w + w - 2, S, 2); }
  for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(40,25,10,${0.05 + r() * 0.08})`; const x = r() * S, y = r() * S; vertical ? g.fillRect(x, y, 1, 6 + r() * 20) : g.fillRect(x, y, 6 + r() * 20, 1); }
}
function render(g, r, col, k = 18) { g.fillStyle = col; g.fillRect(0, 0, S, S); grain(g, r, k); }

// façades par style : 4 variantes chacune
const FACADES = {
  corse: [0, 1, 2, 3].map(n => (g, r) => { stones(g, r, [[150, 140, 125], [128, 122, 112], [165, 150, 128], [140, 132, 120]][n], 38, '#7c766c'); dirt(g); windowGlass(g, '#cfc8ba'); shutters(g, ['#5b6e58', '#6a4a32', '#4a6378', '#7b7f80'][n]); sill(g, '#9a948a'); }),
  alpes: [0, 1, 2, 3].map(n => (g, r) => {
    planks(g, r, [[120, 78, 44], [98, 62, 36], [135, 92, 55], [110, 70, 40]][n], false, 18);
    // balcon en bois sur chaque étage (bas de la tuile)
    g.fillStyle = '#5a3a1e'; g.fillRect(0, 196, S, 10); g.fillStyle = '#6e4826';
    for (let x = 4; x < S; x += 14) g.fillRect(x, 206, 8, 44);
    g.fillStyle = '#4a2e16'; g.fillRect(0, 246, S, 10);
    windowGlass(g, '#efe8da'); shutters(g, ['#3c6e3a', '#a83228', '#ece4d4', '#2f5d7a'][n], true);
  }),
  med: null,                                                  // façades enduites d'origine (textures.js)
  nord: [0, 1, 2, 3].map(n => (g, r) => {
    if (n < 2) bricks(g, r, n ? [150, 62, 42] : [128, 58, 40]); else if (n === 2) stones(g, r, [140, 140, 138], 30, '#8e8e8a', 18); else render(g, r, '#e8e4dc');
    dirt(g); g.fillStyle = '#f2f0ea'; g.fillRect(WX - 8, WY - 8, WW + 16, WH + 16); windowGlass(g, '#f6f6f2'); sill(g, '#d8d6d0');
  }),
  scandi: [0, 1, 2, 3].map(n => (g, r) => { planks(g, r, [[140, 36, 28], [196, 160, 70], [230, 228, 220], [70, 86, 96]][n], true, 14); g.fillStyle = '#f4f2ec'; g.fillRect(WX - 9, WY - 9, WW + 18, WH + 18); windowGlass(g, '#f4f2ec'); }),
  chine: [0, 1, 2, 3].map(n => (g, r) => {
    if (n === 3) bricks(g, r, [112, 112, 116]); else render(g, r, ['#ecebe6', '#e2ddd2', '#d8d4cc'][n], 12);
    g.fillStyle = '#6d6e70'; g.fillRect(0, 214, S, 42);                      // soubassement gris
    g.fillStyle = '#3a2a20'; g.fillRect(WX - 4, WY - 4, WW + 8, WH + 8);
    g.strokeStyle = '#8a6a4a'; g.lineWidth = 3; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(WX + k * WW / 4, WY); g.lineTo(WX + k * WW / 4, WY + WH); g.stroke(); g.beginPath(); g.moveTo(WX, WY + k * WH / 4); g.lineTo(WX + WW, WY + k * WH / 4); g.stroke(); }
    g.fillStyle = 'rgba(255,220,160,.08)'; g.fillRect(WX, WY, WW, WH);
  }),
  afrique: [0, 1, 2, 3].map(n => (g, r) => { render(g, r, ['#b9774a', '#c98d5a', '#a8643c', '#d9b48a'][n], 30); dirt(g); g.fillStyle = '#2b2320'; g.fillRect(WX + 10, WY + 10, WW - 20, WH - 30); g.fillStyle = '#5a3a22'; g.fillRect(WX + 10, WY + WH - 22, WW - 20, 6); }),
  inde: [0, 1, 2, 3].map(n => (g, r) => { render(g, r, ['#e7a0a8', '#9cc4dc', '#efd27a', '#e6e0d2'][n], 22); dirt(g); g.fillStyle = ['#7a3a44', '#2f5a78', '#8a6a20', '#5a5a5a'][n]; g.fillRect(WX - 8, WY - 8, WW + 16, WH + 16); windowGlass(g, '#3a3a3a', false); g.strokeStyle = '#222'; g.lineWidth = 2; for (let x = WX + 6; x < WX + WW; x += 10) { g.beginPath(); g.moveTo(x, WY); g.lineTo(x, WY + WH); g.stroke(); } }),
  usa: [0, 1, 2, 3].map(n => (g, r) => { planks(g, r, [[236, 236, 230], [150, 176, 196], [196, 190, 170], [120, 132, 120]][n], false, 12); g.fillStyle = '#f8f8f4'; g.fillRect(WX - 8, WY - 8, WW + 16, WH + 16); windowGlass(g, '#f8f8f4'); shutters(g, ['#2a3a4a', '#f2f2ee', '#3a4a3a', '#5a2a2a'][n], true); }),
  austral: [0, 1, 2, 3].map(n => (g, r) => { if (n < 2) bricks(g, r, n ? [170, 110, 70] : [150, 80, 50]); else planks(g, r, [[230, 226, 214], [200, 210, 200]][n - 2], false, 14); g.fillStyle = '#f2f0ea'; g.fillRect(WX - 6, WY - 6, WW + 12, WH + 12); windowGlass(g, '#f2f0ea'); }),
  // vieux centres méditerranéens (Bastia, Ajaccio, Nice…) : enduits colorés passés, persiennes, bandeau d'étage en pierre,
  // encadrement clair, balcon en fer forgé une fois sur deux, coulures
  vieux: [0, 1, 2, 3, 4, 5].map(n => (g, r) => {
    const wall = ['#d6a463', '#c98a5e', '#e2c48a', '#d9a092', '#e6dcc4', '#c4b496'][n], shut = ['#4e6b52', '#7d8a86', '#6b4a33', '#3f5f72', '#5f7a5a', '#8a5a3c'][n];
    render(g, r, wall, 22);
    for (let k = 0; k < 14; k++) { const x = r() * S, w = 4 + r() * 16; const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(70,55,40,0)'); gr.addColorStop(0.2 + r() * 0.6, `rgba(70,55,40,${0.05 + r() * 0.08})`); gr.addColorStop(1, 'rgba(70,55,40,0)'); g.fillStyle = gr; g.fillRect(x, 0, w, S); }   // coulures
    for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(255,250,235,${0.05 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * S, r() * S, 10 + r() * 30, 6 + r() * 18, 0, 0, 7); g.fill(); }   // enduit écaillé
    g.fillStyle = '#d8d0bf'; g.fillRect(0, S - 10, S, 10); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, S - 12, S, 2);   // bandeau d'étage
    g.fillStyle = '#e4ddcc'; g.fillRect(WX - 7, WY - 9, WW + 14, WH + 9);   // encadrement
    windowGlass(g, '#efe9dc');
    // persiennes : ouvertes contre le mur, ou à moitié fermées
    const half = n % 3 === 1;
    for (const [sx, k] of [[WX - 33, 0], [WX + WW + 3, 1]]) {
      const x = half && k === 1 ? WX + WW / 2 : sx, w = half && k === 1 ? WW / 2 : 30;
      g.fillStyle = shut; g.fillRect(x, WY, w, WH); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = WY + 5; y < WY + WH; y += 6) g.fillRect(x + 2, y, w - 4, 2);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x, WY, 2, WH);
    }
    if (n % 2 === 0) {   // balcon en fer forgé
      g.fillStyle = '#cfc6b4'; g.fillRect(WX - 16, WY + WH - 2, WW + 32, 7);
      g.strokeStyle = '#2c2c2c'; g.lineWidth = 2; g.strokeRect(WX - 14, WY + WH - 30, WW + 28, 28);
      for (let x = WX - 10; x < WX + WW + 14; x += 6) { g.beginPath(); g.moveTo(x, WY + WH - 30); g.lineTo(x, WY + WH - 2); g.stroke(); }
    } else sill(g, '#d2cab8');
  }),
  ville: [0, 1, 2, 3].map(n => (g, r) => {
    render(g, r, ['#d9d2c4', '#bdb8b0', '#e6dfd0', '#a9aaa8'][n], 12);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 0, S, 8);                  // bandeau d'étage
    windowGlass(g, '#e8e6e0'); sill(g, '#cfcac0');
    if (n % 2 === 0) { g.fillStyle = '#3a3c40'; for (let x = WX - 14; x < WX + WW + 14; x += 7) g.fillRect(x, WY + WH - 34, 2, 34); g.fillRect(WX - 14, WY + WH - 36, WW + 28, 4); }   // balconnet
  }),
};
// toits
const ROOFS = {
  tile: null,                                                // tuiles d'origine (textures.js)
  slate: (g, r) => { g.fillStyle = '#3a3e44'; g.fillRect(0, 0, S, S); for (let y = 0, row = 0; y < S; y += 14, row++) for (let x = row % 2 ? -10 : 0; x < S; x += 20) { const v = (r() - 0.5) * 22; g.fillStyle = `rgb(${62 + v | 0},${66 + v | 0},${74 + v | 0})`; g.fillRect(x + 1, y + 1, 18, 12); } },
  lauze: (g, r) => {
    g.fillStyle = '#4a463e'; g.fillRect(0, 0, S, S);
    for (let y = -10, row = 0; y < S; y += 22 + r() * 6, row++) for (let x = -r() * 30; x < S; ) {
      const w = 28 + r() * 34, h = 30 + r() * 10, v = (r() - 0.5) * 34, warm = r() * 14;
      g.fillStyle = `rgb(${124 + v + warm | 0},${118 + v + warm * 0.6 | 0},${104 + v | 0})`;
      g.beginPath(); g.moveTo(x + r() * 4, y); g.lineTo(x + w - r() * 4, y + r() * 3); g.lineTo(x + w - 2, y + h); g.quadraticCurveTo(x + w / 2, y + h + 4 + r() * 4, x + 2, y + h - r() * 3); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 2, y + h - 3, w - 4, 3);
      x += w - 3;
    }
    for (let k = 0; k < 120; k++) { g.fillStyle = r() < 0.5 ? `rgba(190,180,120,${0.15 + r() * 0.2})` : `rgba(230,225,200,${0.1 + r() * 0.15})`; g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 4, 0, 7); g.fill(); }   // lichen
  },
  shingle: (g, r) => { g.fillStyle = '#3e3028'; g.fillRect(0, 0, S, S); for (let y = 0, row = 0; y < S; y += 12, row++) for (let x = row % 2 ? -8 : 0; x < S; x += 16) { const v = (r() - 0.5) * 26; g.fillStyle = `rgb(${82 + v | 0},${64 + v | 0},${50 + v | 0})`; g.fillRect(x + 1, y, 14, 11); } },
  chinatile: (g, r) => { g.fillStyle = '#2e3134'; g.fillRect(0, 0, S, S); for (let x = 0; x < S; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#2a2c2f'); gr.addColorStop(0.5, '#5a5e62'); gr.addColorStop(1, '#2a2c2f'); g.fillStyle = gr; g.fillRect(x, 0, 16, S); } for (let y = 0; y < S; y += 18) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, S, 2); } },
  metal: (g, r) => { for (let x = 0; x < S; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#8a8e90'); gr.addColorStop(0.5, '#b9bdbf'); gr.addColorStop(1, '#8a8e90'); g.fillStyle = gr; g.fillRect(x, 0, 8, S); } for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(120,70,30,${r() * 0.25})`; g.fillRect(r() * S, r() * S, 6 + r() * 30, 4 + r() * 20); } },
  thatch: (g, r) => { g.fillStyle = '#a88a52'; g.fillRect(0, 0, S, S); for (let k = 0; k < 3000; k++) { const v = 120 + r() * 80; g.strokeStyle = `rgba(${v | 0},${v * 0.8 | 0},${v * 0.45 | 0},.7)`; const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 8 + r() * 10); g.stroke(); } },
  asphalt: (g, r) => { g.fillStyle = '#55575a'; g.fillRect(0, 0, S, S); for (let y = 0, row = 0; y < S; y += 12, row++) for (let x = row % 2 ? -10 : 0; x < S; x += 20) { const v = (r() - 0.5) * 30; g.fillStyle = `rgb(${86 + v | 0},${88 + v | 0},${92 + v | 0})`; g.fillRect(x + 1, y, 18, 11); } },
};
// style → façades, toit, pente (× racine de la surface), débord du toit (m), part de toits plats
export const STYLES = {
  corse: { roof: 'tile', pitch: 0.17, over: 0.25, flat: 0 },
  alpes: { roof: 'shingle', pitch: 0.12, over: 1.0, flat: 0 },
  med: { roof: 'tile', pitch: 0.2, over: 0.25, flat: 0.05 },
  nord: { roof: 'slate', pitch: 0.36, over: 0.25, flat: 0 },
  scandi: { roof: 'slate', pitch: 0.32, over: 0.35, flat: 0 },
  chine: { roof: 'chinatile', pitch: 0.24, over: 0.7, flat: 0.25 },
  afrique: { roof: 'metal', pitch: 0.12, over: 0.3, flat: 0.45, roof2: 'thatch' },
  inde: { roof: 'metal', pitch: 0.12, over: 0.2, flat: 0.7 },
  usa: { roof: 'asphalt', pitch: 0.25, over: 0.45, flat: 0 },
  austral: { roof: 'metal', pitch: 0.18, over: 0.5, flat: 0 },
};
export const STYLE_KEYS = Object.keys(STYLES);
export function facadePainter(style, n) { const L = FACADES[style]; return L ? L[n % L.length] : null; }
export function roofPainter(name) { return ROOFS[name] || null; }
export function paint(fn, seed) { const c = cv(), g = c.getContext('2d'); fn(g, rng(seed)); return tx(c); }
