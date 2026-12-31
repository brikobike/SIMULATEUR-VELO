// Commerces, terrasses, cimetières et points d'eau réels du parcours (12.77), d'après ruedata.js (ou rueCorse.js, hors ligne).
//  - devantures : posées sur le vrai mur du vrai bâtiment (gabarit de buildings.js), avec le nom du commerce ;
//  - terrasses : tables et parasols devant les cafés et restaurants, seulement là où il y a la place, jamais sur la chaussée ;
//  - cimetières : mur, portail et tombes dans l'emprise réelle ;
//  - eau : borne ou fontaine à sa place, panneau bleu au bord de la route 100 m avant, gouttes sur les cartes et le profil.
// Tout est construit par cases de 200 m autour du cycliste : quelques dessins par case, rien au loin.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleAt, offBridge } from './route.js';
import { ROAD_HALF } from './road.js';
import { placeAuBord, reserve, libre } from './bord.js';
import { roadClear } from './roads.js';
import { gabarit } from './buildings.js';
import { saillieRelief } from './facadesrelief.js';
import { NIGHT } from './daylight.js';
import { stoneTex } from './landmarks.js';
import { t } from './i18n.js';
import { auMaroc } from './region.js';

const CELL = 200, BLEU = '#0d5eaf';
const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const segDist = (a, b, x, z) => { const ux = b[0] - a[0], uz = b[1] - a[1], k = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1), 0, 1); return [Math.hypot(x - a[0] - ux * k, z - a[1] - uz * k), k]; };
const polyDist = (P, x, z) => { let m = 1e9; for (let i = 0; i < P.length; i++) m = Math.min(m, segDist(P[i], P[(i + 1) % P.length], x, z)[0]); return m; };

// genres de commerces : case du dessin, nom si le commerce n'en a pas, couleurs de la boiserie, store
const KIND = {
  cafe: { c: 0, n: 'Café', b: ['#6b2a22', '#23402f', '#2b3a4d', '#4a2f1f'], s: 1 }, resto: { c: 1, n: 'Restaurant', b: ['#3b2a20', '#5a1f24', '#26373a', '#39452f'], s: 0.7 },
  pain: { c: 2, n: 'Boulangerie', b: ['#8a5a2b', '#a8793f', '#5b3a24', '#d9c7a3'], s: 0.7 }, epicerie: { c: 3, n: 'Épicerie', b: ['#2f5d3a', '#7a2f24', '#3f6a45', '#c9b98f'], s: 0.8 },
  boucher: { c: 4, n: 'Boucherie', b: ['#8e1f22', '#a83232', '#e4ded2'], s: 0.6 }, tabac: { c: 5, n: 'Tabac Presse', b: ['#7d1d1d', '#35322e', '#a12a22'], s: 0.2 },
  fleurs: { c: 6, n: 'Fleuriste', b: ['#56705a', '#7c5470', '#d6d2c2'], s: 0.7 }, velo: { c: 7, n: 'Cycles', b: ['#23303c', '#a83a1e', '#2e5a78'], s: 0.1 },
  coiffeur: { c: 8, n: 'Coiffeur', b: ['#2a2a2d', '#d8d4cc', '#7c6a78'], s: 0.1 }, livres: { c: 9, n: 'Librairie', b: ['#23475c', '#33573f', '#6b4a2a'], s: 0.4 },
  pharmacie: { c: 10, n: 'Pharmacie', b: ['#e6ebe6', '#2f7a4d', '#dfe5df'], s: 0 }, banque: { c: 11, n: 'Banque', b: ['#d5d8da', '#3a4650', '#c4c7c5'], s: 0 },
  boutique: { c: 12, n: 'Boutique', b: ['#3a3f45', '#d9d2c3', '#54636a', '#7a5a4a', '#2f4a45'], s: 0.3 },
};
const STORE = ['#9c2b2b', '#2f6b46', '#c98a2b', '#2b4f7a', '#7a2f4a'], ORDER = { cafe: 0, pain: 1, resto: 2, epicerie: 3, pharmacie: 4 };

// ---------- vitrines : une seule image pour tous les genres ; la boiserie reste à jour (transparent) pour montrer la couleur du commerce ----------
const CW = 512, CH = 288;
function vitrines(k) {
  const cv = document.createElement('canvas'); cv.width = CW * 4 * k; cv.height = CH * 4 * k; const g = cv.getContext('2d'); g.scale(k, k);
  let seed = 7; const r = () => hash(seed++), R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, D = (c, x, y, a, b = a) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  const pick = (L) => L[r() * L.length | 0];
  const shelf = (x, y, w, f, st) => { R('#6d5335', x, y, w, 5); for (let u = x + 5; u < x + w - 8; u += st) f(u, y); };
  const bottles = (x, y, w) => shelf(x, y, w, (u, v) => { const h = 20 + r() * 10; R(pick(['#3a5a34', '#7a4a1c', '#b9c7b0', '#8c2f2a', '#d8c890']), u, v - h, 7, h); R('#ddd4bd', u, v - h * 0.6, 7, 6); }, 12);
  const INSIDE = {
    0: (x, w) => { R('#3a2417', x, 40, w, 210); bottles(x + 6, 96, w - 12); bottles(x + 6, 136, w - 12); R('#5a3820', x, 186, w, 60); R('#8a6236', x, 182, w, 7); for (let u = x + 22; u < x + w; u += 52) { D('#ffd9a0', u, 52, 9, 7); R('#241812', u - 1, 30, 2, 16); } },
    1: (x, w) => { R('#4a2f22', x, 40, w, 210); for (let u = x + 30; u < x + w; u += 66) { R('#f1ece0', u - 22, 184, 44, 5); R('#e2dac8', u - 20, 189, 40, 34); D('#ffdca8', u, 74, 13, 9); D('#c9e0ea', u - 9, 177, 4, 7); D('#7a1f28', u + 8, 177, 4, 7); } },
    2: (x, w) => { R('#7a5532', x, 40, w, 210); for (const y of [104, 150]) shelf(x + 4, y, w - 8, (u, v) => { D(pick(['#c98a45', '#b8752f', '#d9a25c']), u + 10, v - 9, 13, 9); }, 27); for (let u = x + 8; u < x + w - 10; u += 11) { g.save(); g.translate(u, 188); g.rotate(-0.25); R('#d19a52', 0, 0, 7, 46); g.restore(); } R('#efe3cb', x, 222, w, 28); for (let u = x + 14; u < x + w; u += 24) D(pick(['#e8b1b4', '#5a3322', '#f0d79a', '#b9333a']), u, 218, 9, 6); },
    3: (x, w) => { R('#574a38', x, 40, w, 210); for (const y of [92, 130]) bottles(x + 4, y, w - 8); for (const [y, h] of [[170, 0], [206, 9]]) for (let u = x + 4; u < x + w - 34; u += 40) { const c = pick(['#d9581f', '#b81f28', '#5f8f2f', '#e0b52a', '#6b2f58']); for (let q = 0; q < 14; q++) D(c, u + 5 + (q % 7) * 4.6, y - (q > 6 ? 6 : 0) + 4, 4); R('#a37a48', u, y + 6, 36, 20 + h); } },
    4: (x, w) => { R('#ece8e2', x, 40, w, 210); g.strokeStyle = '#cfcac2'; for (let u = x; u < x + w; u += 16) { g.beginPath(); g.moveTo(u, 40); g.lineTo(u, 170); g.stroke(); } R('#8a8d90', x, 66, w, 4); for (let u = x + 18; u < x + w; u += 34) { D(pick(['#a8443a', '#7d2a24', '#c46a58']), u, 100, 10, 30); } R('#d5dade', x, 184, w, 62); for (let u = x + 16; u < x + w; u += 28) D(pick(['#b5443c', '#8e2b28', '#d8918a']), u, 184, 12, 6); },
    5: (x, w) => { R('#4b4640', x, 40, w, 210); for (const y of [70, 118, 166, 214]) for (let u = x + 5; u < x + w - 20; u += 25) { R(pick(['#c43a30', '#2f5f9a', '#e0c23a', '#e8e4da', '#3f8f5a', '#d47a2a']), u, y - 26, 21, 32); R('rgba(255,255,255,.75)', u + 2, y - 22, 17, 5); } },
    6: (x, w) => { R('#3c4a38', x, 40, w, 210); for (let q = 0; q < w * 1.9; q++) { const y = 96 + r() * 128; D(pick(['#d84a6a', '#f0d23c', '#f2ede6', '#b84ac0', '#e87a2c', '#4f7f3a', '#3f6b30', '#5a8f42']), x + 6 + r() * (w - 12), y, 4 + r() * 4); } },
    7: (x, w) => { R('#c9ccce', x, 40, w, 210); g.lineWidth = 3.5; for (let u = x + 34; u < x + w - 44; u += 96) for (const y of [118, 212]) { g.strokeStyle = '#1d2023'; for (const d of [0, 56]) { g.beginPath(); g.arc(u + d, y, 23, 0, 7); g.stroke(); } g.strokeStyle = pick(['#c4281f', '#1f5fa8', '#e0b020', '#1d8a5a']); g.beginPath(); g.moveTo(u, y); g.lineTo(u + 15, y - 32); g.lineTo(u + 46, y - 34); g.lineTo(u + 24, y); g.lineTo(u + 15, y - 32); g.moveTo(u + 24, y); g.lineTo(u, y); g.moveTo(u + 56, y); g.lineTo(u + 46, y - 40); g.stroke(); } },
    8: (x, w) => { R('#dcd3c6', x, 40, w, 210); for (let u = x + 36; u < x + w; u += 74) { R('#8f7a5c', u - 24, 70, 48, 78); R('#b9ccd2', u - 20, 74, 40, 70); R('#26262a', u - 17, 178, 34, 30); R('#26262a', u - 15, 150, 7, 34); R('#9a9da0', u - 3, 208, 6, 28); } },
    9: (x, w) => { R('#5c452f', x, 40, w, 210); for (const y of [88, 132, 176, 222]) shelf(x + 3, y, w - 6, (u, v) => R(pick(['#8c2f2a', '#2f4f6b', '#d8c9a0', '#3f6b4a', '#c98a3a', '#5a3f5c']), u, v - 24 - r() * 8, 7, 32), 8); },
    10: (x, w) => { R('#eef3ef', x, 40, w, 210); for (const y of [92, 136, 180]) shelf(x + 4, y, w - 8, (u, v) => R(pick(['#f7f7f4', '#8fc4a4', '#5fa8c4', '#e4a0a8', '#dfe4da']), u, v - 24, 13, 24), 17); R('#cfe0d4', x, 206, w, 44); },
    11: (x, w) => { R('#aeb6ba', x, 40, w, 210); R('#8d979c', x, 190, w, 60); R('#e8ebec', x + 14, 74, Math.min(74, w - 28), 96); R('#5f7f98', x + 20, 82, Math.min(62, w - 40), 40); },
    12: (x, w) => { R('#cfc5b5', x, 40, w, 210); for (let u = x + 34; u < x + w - 12; u += 58) { const c = pick(['#8c3a44', '#2f4a63', '#d9b25a', '#efe9dd', '#3c5c4a', '#262629']); D('#e4d6c4', u, 92, 7, 9); g.fillStyle = c; g.beginPath(); g.moveTo(u - 17, 108); g.lineTo(u + 17, 108); g.lineTo(u + 11, 150); g.lineTo(u + 19, 198); g.lineTo(u - 19, 198); g.lineTo(u - 11, 150); g.fill(); R('#6f665a', u - 1.5, 198, 3, 40); } },
  };
  for (let c = 0; c < 13; c++) {
    const x0 = (c % 4) * CW, y0 = (c >> 2) * CH; g.save(); g.translate(x0, y0); g.beginPath(); g.rect(0, 0, CW, CH); g.clip();
    // deux vitrines et une porte vitrée ; soubassement plein sous les vitrines
    for (const [x, w, bas] of [[14, 164, 250], [206, 92, 282], [326, 172, 250]]) {
      g.save(); g.beginPath(); g.rect(x, 14, w, bas - 14); g.clip(); R('#2c2a28', x, 14, w, 270); INSIDE[c](x, w);
      const o = g.createLinearGradient(0, 14, 0, 110); o.addColorStop(0, 'rgba(0,0,0,.55)'); o.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = o; g.fillRect(x, 14, w, 96);   // plafond dans l'ombre
      if (w < 100) { R('rgba(30,26,22,.45)', x, 14, w, 270); R('#cfd2d2', x + 10, 128, 5, 60); }
      g.fillStyle = 'rgba(205,225,235,.16)'; g.fillRect(x, 14, w, 270); g.fillStyle = 'rgba(255,255,255,.17)'; g.beginPath(); g.moveTo(x + w * 0.25, 14); g.lineTo(x + w * 0.55, 14); g.lineTo(x + w * 0.2, 284); g.lineTo(x - w * 0.1, 284); g.fill();   // reflets
      g.restore();
      if (w > 100) { g.globalCompositeOperation = 'destination-out'; g.fillRect(x + w / 2 - 3, 14, 6, 260); g.globalCompositeOperation = 'source-over'; }
    }
    g.restore();
  }
  const x = new THREE.CanvasTexture(cv); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x;
}

// ---------- pièces simples à couleur de sommet ----------
const paint = (g, col, uv = false) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(col); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!uv) g.deleteAttribute('uv'); return g; };
const box = (col, x, y, z, w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return paint(g, col); };
const cyl = (col, x, y, z, r0, r1, h, n = 10) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(x, y, z); return paint(g, col); };
const fusion = (L) => { const g = mergeGeometries(L); L.forEach(q => q.dispose()); return g; };
function tableGeo() {   // guéridon et deux chaises de bistrot (avant = +z)
  const L = [cyl('#efe9dc', 0, 0.73, 0, 0.34, 0.34, 0.035, 14), cyl('#2b2b2b', 0, 0.37, 0, 0.03, 0.03, 0.7, 6), cyl('#2b2b2b', 0, 0.02, 0, 0.2, 0.22, 0.04, 8)];
  for (const s of [-1, 1]) { const x = s * 0.62; L.push(box('#ffffff', x, 0.45, 0, 0.4, 0.045, 0.42), box('#ffffff', x + s * 0.2, 0.72, 0, 0.04, 0.34, 0.4)); for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) L.push(box('#4a4038', x + a, 0.22, b, 0.03, 0.45, 0.03)); }
  return fusion(L);
}
function parasolGeo() { const c = new THREE.ConeGeometry(1.35, 0.42, 8, 1, true); c.translate(0, 2.45, 0); const v = new THREE.CylinderGeometry(1.35, 1.35, 0.16, 8, 1, true); v.translate(0, 2.17, 0); return fusion([paint(c, '#ffffff'), paint(v, '#e6e6e6'), cyl('#c9c2b4', 0, 1.25, 0, 0.025, 0.025, 2.5, 6), cyl('#55524d', 0, 0.05, 0, 0.26, 0.28, 0.1, 10)]); }
// tombes : tête du côté -z ; dalle et stèle, dalle et croix, stèle seule, croix militaire, chapelle
function tombes() {
  const dalle = () => [box('#c9c6c0', 0, 0.06, 0, 1.1, 0.4, 2.1), box('#ffffff', 0, 0.32, 0.03, 0.96, 0.14, 1.95)], pot = (x, z, c) => [cyl('#8a5a3c', x, 0.47, z, 0.09, 0.07, 0.16, 7), cyl(c, x, 0.62, z, 0.15, 0.1, 0.16, 7)];
  const arc = (y) => { const g = new THREE.CylinderGeometry(0.44, 0.44, 0.14, 14, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); g.translate(0, y, -0.9); return paint(g, '#ffffff'); };
  return [
    fusion([...dalle(), box('#ffffff', 0, 0.68, -0.9, 0.88, 0.75, 0.14), arc(1.05), ...pot(0.28, -0.55, '#c23a5a'), ...pot(-0.26, -0.5, '#e8c23a')]),
    fusion([...dalle(), box('#ffffff', 0, 0.5, -0.9, 0.5, 0.3, 0.3), box('#ffffff', 0, 1.05, -0.9, 0.13, 1.0, 0.13), box('#ffffff', 0, 1.2, -0.9, 0.56, 0.13, 0.13), ...pot(0.3, 0.5, '#f0ede4')]),
    fusion([box('#ffffff', 0, 0.55, -0.9, 0.62, 1.2, 0.13), box('#d6d3cc', 0, 0.02, -0.9, 0.8, 0.2, 0.3)]),
    fusion([box('#ffffff', 0, 0.5, 0, 0.13, 1.25, 0.09), box('#ffffff', 0, 0.78, 0, 0.55, 0.13, 0.09)]),
    fusion([box('#efe8da', 0, 1.05, 0, 1.9, 2.5, 2.2), box('#4a4640', 0, 0.95, 1.105, 0.75, 1.75, 0.03), (() => { const g = new THREE.CylinderGeometry(0.01, 1.52, 0.75, 4, 1); g.rotateY(Math.PI / 4); g.translate(0, 2.65, 0); return paint(g, '#b9b0a0'); })(), box('#efe8da', 0, 3.2, 0.6, 0.09, 0.6, 0.09), box('#efe8da', 0, 3.3, 0.6, 0.36, 0.09, 0.09)]),
  ];
}
// borne-fontaine en fonte (eau potable), fontaine de village en pierre
function eauGeo() {
  const goutte3 = () => { const a = new THREE.CylinderGeometry(0.1, 0.1, 0.01, 16), b = new THREE.CylinderGeometry(0, 0.092, 0.18, 12); a.rotateX(Math.PI / 2); a.translate(0.42, 2.08, 0.035); b.scale(1, 1, 0.06); b.translate(0.42, 2.2, 0.035); return [paint(a, '#ffffff'), paint(b, '#ffffff')]; };
  const V = '#1f5a3d', bec = (y, z, c) => box(c, 0, y, z, 0.05, 0.05, 0.22);
  const borne = [cyl(V, 0, 0.55, 0, 0.14, 0.17, 1.1, 12), cyl(V, 0, 0.06, 0, 0.24, 0.26, 0.14, 12), cyl(V, 0, 1.13, 0, 0.17, 0.17, 0.07, 12), cyl(V, 0, 1.21, 0, 0.03, 0.15, 0.12, 12), bec(0.82, 0.22, '#c9a24a'), box('#a9d8ef', 0, 0.45, 0.32, 0.025, 0.74, 0.025), box('#8f8b84', 0, 0.02, 0.4, 0.55, 0.08, 0.5), cyl('#aeb3b8', 0.42, 1.1, -0.05, 0.025, 0.025, 2.2, 6), box('#ffffff', 0.42, 2.12, 0, 0.5, 0.5, 0.02), box(BLEU, 0.42, 2.12, 0.015, 0.45, 0.45, 0.02), ...goutte3()];
  const P = '#b9ae99', pierre = [box(P, 0, 0.3, 0.55, 1.9, 0.6, 0.14), box(P, -0.88, 0.3, 0.1, 0.14, 0.6, 1), box(P, 0.88, 0.3, 0.1, 0.14, 0.6, 1), box(P, 0, 0.75, -0.42, 1.9, 1.5, 0.3), box('#a79c87', 0, 1.55, -0.42, 2.1, 0.12, 0.42), box('#3f7f96', 0, 0.45, 0.1, 1.7, 0.04, 0.95), bec(1.02, -0.2, '#6b5a3a'), box('#b4dcee', 0, 0.73, -0.1, 0.03, 0.56, 0.03)];
  return [fusion(borne), fusion(pierre)];
}

// ---------- panneau bleu « Eau potable » ----------
const goutte = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y - r * 1.5); g.bezierCurveTo(x + r * 0.35, y - r * 0.75, x + r, y - r * 0.2, x + r, y + r * 0.3); g.arc(x, y + r * 0.3, r, 0, Math.PI); g.bezierCurveTo(x - r, y - r * 0.2, x - r * 0.35, y - r * 0.75, x, y - r * 1.5); g.fill(); };
export { goutte as dessinGoutte };
function panneau(txt, dist, side) {   // side : 1 à gauche, -1 à droite ; dist '' = plaque au point d'eau
  const c = document.createElement('canvas'), W = c.width = 768, H = c.height = 300, g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, W, H, 34); g.fill(); g.fillStyle = BLEU; g.beginPath(); g.roundRect(13, 13, W - 26, H - 26, 24); g.fill();
  g.fillStyle = g.strokeStyle = '#fff'; goutte(g, 122, 162, 62); g.textBaseline = 'middle'; g.textAlign = 'left'; const X = 222;
  let f = 92; const F = () => { g.font = `bold ${f}px Arial, Helvetica, sans-serif`; }; F(); while (g.measureText(txt).width > W - X - 40) { f -= 4; F(); }
  g.fillText(txt, X, 104); f = 72; F(); g.fillText(dist, X + 110, 212); g.lineWidth = 15; g.lineCap = g.lineJoin = 'round'; const y = 208, d = side > 0 ? -1 : 1, m = X + 42;
  g.beginPath(); g.moveTo(m - d * 36, y); g.lineTo(m + d * 36, y); g.moveTo(m + d * 8, y - 28); g.lineTo(m + d * 36, y); g.lineTo(m + d * 8, y + 28); g.stroke();
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x;
}

// pas d'arbre ni d'herbe haute dans les cimetières, sur les terrasses et les points d'eau
let VIDE = new Map();
const VC = 64;
const vide = (o, x0, x1, z0, z1) => { for (let i = Math.floor(x0 / VC); i <= x1 / VC; i++) for (let j = Math.floor(z0 / VC); j <= z1 / VC; j++) { const k = i + ',' + j, L = VIDE.get(k); L ? L.push(o) : VIDE.set(k, [o]); } };
export function inRue(x, z, marge = 0) {
  const L = VIDE.size && VIDE.get(Math.floor(x / VC) + ',' + Math.floor(z / VC)); if (!L) return false;
  for (const o of L) if (o.r ? Math.hypot(x - o.x, z - o.z) < o.r + marge : inPoly(o.P, x, z) || (marge && polyDist(o.P, x, z) < marge)) return true; return false;
}

export class Rue {
  constructor(scene) { this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.cells = new Map(); this.on = false; this.shops = []; this.cems = []; this.eaux = []; this.pass = []; this.approches = []; this.signs = new THREE.Group(); this.group.add(this.signs); this.tex = new Map(); }
  init() {
    if (this.geo) return;
    const petit = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent), v = vitrines(petit ? 0.5 : 1);
    this.mats = { flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), verre: new THREE.MeshStandardMaterial({ map: v, alphaTest: 0.5, roughness: 0.25, emissive: 0xffd9a8, emissiveMap: v, emissiveIntensity: 0 }), mur: new THREE.MeshStandardMaterial({ map: stoneTex(), vertexColors: true, roughness: 0.95 }), vif: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    const tb = tombes(), e = eauGeo(); this.geo = { table: tableGeo(), parasol: parasolGeo(), tb, borne: e[0], pierre: e[1] };
    this.plane = new THREE.PlaneGeometry(1, 1); this.poste = new THREE.CylinderGeometry(0.035, 0.035, 1, 8); this.poste.translate(0, 0.5, 0); this.gris = new THREE.MeshStandardMaterial({ color: 0xaeb3b8, roughness: 0.5, metalness: 0.5 });
  }
  clear() { for (const c of this.cells.values()) this.drop(c); this.cells.clear(); this.signs.clear(); for (const m of this.tex.values()) { m.map.dispose(); m.dispose(); } this.tex.clear(); this.built = -1e9; }
  drop(c) { if (!c) return; this.group.remove(c); c.traverse(o => { if (o.isInstancedMesh) o.dispose(); else o.geometry?.dispose(); }); for (const m of c.userData.mats) { m.map.dispose(); m.dispose(); } }
  // garde : hors de la chaussée du parcours (aller-retour compris), avec la case de 200 m où se trouve l'objet
  setRoute(D, route, terrain, eviter = []) {
    this.clear(); VIDE = new Map(); this.shops = []; this.cems = []; this.eaux = []; this.pass = []; this.approches = []; this.murs = new Map(); this.gab = new Map(); this.route = route; this.terrain = terrain; this.grid = new Map();
    this.on = !!(D && terrain.real?.bcell); if (!this.on) return; this.init();
    this.maroc = auMaroc(route.lat0, route.lon0);   // villages du Maroc : ni tables ni parasols (Patrick, 2026-12-30), sauf dans une grande ville
    this.villes = (route.places || []).filter(p => p.typ === 0 && p.imp === 1).map(p => { const i = Math.max(0, Math.min(route.n - 1, Math.round(p.s / route.step))); return { x: route.x[i], z: route.z[i] }; });
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, f = kx / (Math.cos(D.la0 * Math.PI / 180) * 111320), ox = (D.lo0 - route.lon0) * kx, oz = -(D.la0 - route.lat0) * 110540;
    const P = (x, z) => [x * f + ox, z + oz], put = (x, z, q, o) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = this.grid.get(k); if (!c) this.grid.set(k, c = { S: [], C: [], W: [] }); c[q].push(o); };
    D.S.forEach((s, i) => { const [x, z] = P(s[0] / 10, s[1] / 10), o = { x, z, k: KIND[s[2]] ? s[2] : 'boutique', n: s[3], t: s[4], c: s[5], i }; this.shops.push(o); put(x, z, 'S', o); const r = s[4] ? 9 : 5; vide({ x, z, r }, x - r, x + r, z - r, z + r); });
    for (const c of D.C) {
      const R = []; let x = 0, z = 0; for (let i = 1; i + 1 < c.length; i += 2) { x += c[i]; z += c[i + 1]; R.push(P(x / 4, z / 4)); }
      if (R.length > 3 && Math.hypot(R[0][0] - R[R.length - 1][0], R[0][1] - R[R.length - 1][1]) < 0.6) R.pop(); if (R.length < 3) continue;
      const X = R.map(q => q[0]), Z = R.map(q => q[1]), b = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)], o = { P: R, k: this.maroc && c[0] === 3 ? 0 : c[0], x: (b[0] + b[1]) / 2, z: (b[2] + b[3]) / 2, b };
      this.cems.push(o); put(o.x, o.z, 'C', o); vide(o, b[0] - 4, b[1] + 4, b[2] - 4, b[3] + 4);
    }
    D.W.forEach((w, i) => { const [x, z] = P(w[0] / 10, w[1] / 10), o = { x, z, k: w[2], n: w[3], i }; this.placeEau(o); if (o.d > 150) return; this.eaux.push(o); put(o.x, o.z, 'W', o); vide({ x: o.x, z: o.z, r: 2 }, o.x - 4, o.x + 4, o.z - 4, o.z + 4); });
    this.passages(eviter);
  }
  // le point d'eau peut tomber sur la chaussée ou dans un mur (précision des relevés) : il est poussé juste à côté, tourné vers la route
  placeEau(o) {
    const R = this.route; let b = 1e18, bi = 0; for (let i = 0; i < R.n; i += 2) { const d = (R.x[i] - o.x) ** 2 + (R.z[i] - o.z) ** 2; if (d < b) { b = d; bi = i; } }
    let dx = R.x[bi] - o.x, dz = R.z[bi] - o.z, d = Math.hypot(dx, dz); const h = R.head[bi], m = ROAD_HALF + 1.6;
    const lat = dx * Math.cos(h) - dz * Math.sin(h), av = dx * Math.sin(h) + dz * Math.cos(h);   // écart de travers (> 0 : point à droite) et le long de la route
    o.d = Math.min(d, Math.abs(av) < R.step + 1 ? Math.abs(lat) : d);
    const bord = o.d < m; if (bord) { const c = lat < 0 ? 1 : -1; o.x = R.x[bi] - Math.sin(h) * av + Math.cos(h) * m * c; o.z = R.z[bi] - Math.cos(h) * av - Math.sin(h) * m * c; dx = -Math.cos(h) * c; dz = Math.sin(h) * c; }
    else { dx /= d; dz /= d; }
    if (!bord) for (let k = 0; k < 24 && o.d - k * 0.5 > m && this.voisins(o.x, o.z).some(q => inPoly(q.pts, o.x, o.z) || polyDist(q.pts, o.x, o.z) < 0.7); k++) { o.x += dx * 0.5; o.z += dz * 0.5; }
    // sur une route voisine ou dans un mur : la place libre la plus proche, à 12 m au plus, tournée vers la route (bord.js)
    if (o.d < 40 && !libre(R, this.terrain, o.x, o.z, 0.6, false)) {
      const x0 = o.x, z0 = o.z; let p = null;
      for (let q = 1; q <= 12 && !p; q++) for (let k = 0; k < 16 && !p; k++) { const a = Math.atan2(dx, dz) + (k % 2 ? 1 : -1) * (k + 1 >> 1) * Math.PI / 8, x = x0 + Math.sin(a) * q, z = z0 + Math.cos(a) * q; if (libre(R, this.terrain, x, z, 0.6, false)) p = [x, z]; }
      if (!p) { o.d = 1e9; return; }
      [o.x, o.z] = p; const b = Math.hypot(R.x[bi] - o.x, R.z[bi] - o.z) || 1; dx = (R.x[bi] - o.x) / b; dz = (R.z[bi] - o.z) / b;
    }
    o.ry = Math.atan2(dx, dz);
  }
  // un panneau à chaque passage du parcours près d'un point d'eau ; l'eau potable confirmée d'abord, jamais serrés
  passages(eviter) {
    const R = this.route, out = [], stp = Math.max(1, Math.round(10 / R.step));
    for (const o of this.eaux) {
      if (o.d > 85) continue; let run = null; const runs = [];
      for (let i = 0; i < R.n; i += stp) { const d = Math.hypot(R.x[i] - o.x, R.z[i] - o.z); if (d > o.d + 25) continue; if (!run || i - run.last > 400 / R.step) runs.push(run = { d: 1e9 }); run.last = i; if (d < run.d) { run.d = d; run.i = i; } }
      for (const r of runs) { const h = R.head[r.i], side = (o.x - R.x[r.i]) * Math.cos(h) - (o.z - R.z[r.i]) * Math.sin(h) > 0 ? 1 : -1; out.push({ s: r.i * R.step, d: r.d, side, k: o.k, n: o.n, x: o.x, z: o.z }); }
    }
    out.sort((a, b) => b.k - a.k || a.d - b.d);
    for (const p of out) if (!this.approches.some(q => Math.abs(q.s - p.s) < 120)) this.approches.push(p); this.approches.sort((a, b) => a.s - b.s);   // bulles (bulleeau.js) : plus serrées que les panneaux
    for (const p of out) if (!this.pass.some(q => Math.abs(q.s - p.s) < 400)) this.pass.push(p);
    this.pass.sort((a, b) => a.s - b.s); const L = reserve(R, 'eau');
    for (const p of this.pass) { let a = Math.max(20, p.s - 100); for (let k = 0; k < 4 && eviter.some(e => Math.abs(e - a) < 13); k++) a = Math.max(20, a - 16); p.pl = placeAuBord(R, this.terrain, offBridge(R, a), { off: ROAD_HALF + 1.2, demi: 0.72, loin: Math.max(24, Math.min(100, p.s - a - 10)), eviter: L.occupe }); if (p.pl) L.prend(p.pl); p.at = p.pl ? p.pl.s : null; }
  }
  setShadows(on) { this.ombres = on; for (const c of this.cells.values()) c?.traverse(o => { if (o.userData.ombre) o.castShadow = on; }); }
  voisins(x, z, R = 160) { const r = this.terrain.real, L = []; for (let i = Math.floor((x - R / 2) / 160); i <= Math.floor((x + R / 2) / 160); i++) for (let j = Math.floor((z - R / 2) / 160); j <= Math.floor((z + R / 2) / 160); j++) { const k = i + ',' + j; let B = this.murs.get(k); if (!B) this.murs.set(k, B = r.buildingsIn((i + 0.5) * 160, (j + 0.5) * 160).map(b => { const X = b.pts.map(p => p[0]), Z = b.pts.map(p => p[1]); return { ...b, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; })); for (const b of B) if (x > b.x0 - 14 && x < b.x1 + 14 && z > b.z0 - 14 && z < b.z1 + 14) L.push(b); } return L; }
  gabarit(b) { let g = this.gab.get(b.id); if (g === undefined) { g = gabarit(this.terrain, b); if (g) g.pris = []; this.gab.set(b.id, g); } return g; }

  // mur du commerce : celui de son bâtiment, de préférence tourné vers la route, jamais contre la maison voisine
  place(o) {
    if (o.pl !== undefined) return o.pl; o.pl = null;
    const near = this.voisins(o.x, o.z), C = [];
    for (const b of near) {
      const dans = inPoly(b.pts, o.x, o.z), dd = dans ? 0 : polyDist(b.pts, o.x, o.z); if (dd > 12) continue;
      const g = this.gabarit(b); if (!g || g.annexe || g.usine && g.area > 4000 || g.top - g.ymax < 2.4 && g.top - g.ymin < 2.6) continue;
      const P = g.pts;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2.6) continue;
        const [dn, k] = segDist(a, c, o.x, o.z), nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L, mx = a[0] + (c[0] - a[0]) * k, mz = a[1] + (c[1] - a[1]) * k;
        const d0 = this.terrain.sample(mx, mz).d, d1 = this.terrain.sample(mx + nx * 3, mz + nz * 3).d;
        C.push({ g, i, a, c, L, k, nx, nz, cout: dn + dd * 0.6 + (d1 < d0 - 1 ? 0 : d1 < d0 ? 4 : 9) + Math.min(6, d0 * 0.12) });
      }
    }
    C.sort((p, q) => p.cout - q.cout);
    for (const m of C.slice(0, 5)) {
      const W = clamp(m.L - 0.5, 2.3, o.k === 'cafe' || o.k === 'resto' ? 6.4 : 5.4), pris = m.g.pris.filter(p => p[0] === m.i); let u = clamp(m.k * m.L, W / 2 + 0.1, m.L - W / 2 - 0.1), w = W;
      if (pris.length) {   // plusieurs commerces sur la même façade : le plus près de sa place parmi les trous restants
        const T = pris.map(p => [p[1], p[2]]).sort((p, q) => p[0] - q[0]), H = []; let s = 0.1; for (const [a, b] of [...T, [m.L - 0.1, 0]]) { if (a - s >= 2.4) H.push([s, a]); s = b + 0.15; }
        if (!H.length) continue; const at = ([a, b]) => { const ww = Math.min(W, b - a); return [clamp(m.k * m.L, a + ww / 2, b - ww / 2), ww]; }; [u, w] = H.map(at).sort((p, q) => Math.abs(p[0] - m.k * m.L) - Math.abs(q[0] - m.k * m.L))[0];
      }
      const ux = (m.c[0] - m.a[0]) / m.L, uz = (m.c[1] - m.a[1]) / m.L, e = saillieRelief(m.a[0] + ux * u, m.a[1] + uz * u, m.nx, m.nz), x = m.a[0] + ux * u + m.nx * e, z = m.a[1] + uz * u + m.nz * e, X = (s, d) => [x + ux * s + m.nx * d, z + uz * s + m.nz * d];
      let hi = -1e9, lo = 1e9, mur = false;
      for (const s of [-w / 2, -w / 4, 0, w / 4, w / 2]) { const p = X(s, 0.5), g0 = this.terrain.sample(p[0], p[1]).h, h = Math.max(g0, this.route.trottoirs?.sol(p[0], p[1]) ?? -1e9); hi = Math.max(hi, h); lo = Math.min(lo, g0); const q = X(s * 0.9, 0.9); if (near.some(b => inPoly(b.pts, q[0], q[1]))) mur = true; }
      if (mur || hi - lo > (this.route.trottoirs ? 1.4 : 1.1)) continue;
      const g = m.g, n = Math.max(Math.ceil((hi - 0.35 - g.base) / g.eh), -6), y = g.base + n * g.eh, gap = y - hi; if (n >= g.nF) continue;
      const haut = Math.min(g.top - 0.08, gap < 1.6 ? Math.max(y + g.eh - 0.05, hi + 2.5) : y + 0.85); if (haut - hi < 2.25) continue;
      g.pris.push([m.i, u - w / 2, u + w / 2]);
      return o.pl = { x, z, ux, uz, nx: m.nx, nz: m.nz, w, y0: hi + 0.02, lo: lo - 0.3, y1: haut, u, L: m.L, X, near };
    }
    return null;
  }
  // le sol est-il libre ici (ni chaussée, ni route voisine, ni mur) ?
  libre(near, x, z, m = 0.6) { const s = this.terrain.sample(x, z), tr = this.route.trottoirs?.sol(x, z); if (tr != null) { if (m >= 0.45 && s.d < ROAD_HALF + 1.55) return null; s.h = Math.max(s.h, tr); }   /* trottoir : un passage reste libre entre la chaussée et les tables */
    return s.d > ROAD_HALF + m && roadClear(x, z) > m * 0.6 && !near.some(b => inPoly(b.pts, x, z) || polyDist(b.pts, x, z) < 0.35) ? s.h : null; }

  commerce(o, K) {
    const p = this.place(o); if (!p) return; const T = KIND[o.k], r = (n) => hash(o.i * 977 + n), pick = (L, n) => L[r(n) * L.length | 0], bois = o.c || pick(T.b, 1), clair = parseInt(bois.slice(1, 3), 16) > 150;
    const q = (B, s0, s1, y0, y1, d, uv, n = [p.nx, 0, p.nz]) => {   // panneau vertical vu de la rue : u croît vers la droite de celui qui regarde
      const a = p.X(s1, d), b = p.X(s0, d); B.p.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]); for (let k = 0; k < 6; k++) B.n.push(...n);
      const [u0, v0, u1, v1] = uv; B.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    };
    const H = p.y1 - p.y0, bh = Math.min(0.62, H * 0.2), yv = p.y1 - bh, ry = Math.atan2(p.nx, p.nz), piece = (g) => { g.rotateY(ry); g.translate(p.x, 0, p.z); K.flat.push(g); };
    // (dans piece(), x croît vers la droite de celui qui regarde : l'opposé de s)
    // boiserie : coffre peint de 12 cm, corniche, puis la vitrine et l'enseigne
    piece(box(bois, 0, (p.lo + p.y1) / 2, 0.03, p.w, p.y1 - p.lo, 0.18)); piece(box(bois, 0, p.y1 + 0.03, 0.1, p.w + 0.14, 0.09, 0.34));
    const cx = T.c % 4, cy = T.c >> 2; q(K.verre, -p.w / 2 + 0.06, p.w / 2 - 0.06, p.y0, yv - 0.02, 0.135, [cx / 4 + 0.001, 1 - (cy + 0.995) / 4, (cx + 1) / 4 - 0.001, 1 - (cy + 0.005) / 4]);
    const nom = o.n || t(T.n), e = K.noms.length; if (e < 64) { K.noms.push({ nom, clair, w: p.w - 0.2, h: bh - 0.12, serif: r(3) < 0.45, fond: bois }); q(K.ens, -p.w / 2 + 0.1, p.w / 2 - 0.1, yv + 0.04, p.y1 - 0.08, 0.135, [e, 0, e, 1]); }
    // store en toile, s'il ne dépasse pas sur la chaussée
    const store = !o.c && r(5) < T.s && [-p.w / 2, 0, p.w / 2].every(s => { const c = p.X(s, 1.3); return this.libre(p.near, c[0], c[1], 0.3) != null; });
    if (store && yv - p.y0 > 2) {
      const n = Math.max(4, Math.round(p.w / 0.42)), c1 = pick(STORE, 6), ray = r(7) < 0.6, y = yv, yb = Math.max(p.y0 + 2, yv - 0.42);
      for (let k = 0; k < n; k++) { const w = p.w / n, x = -p.w / 2 + (k + 0.5) * w, col = ray && k % 2 ? '#efe8d8' : c1, dy = y - yb, a = Math.atan2(dy, 1.15), g = new THREE.PlaneGeometry(w, Math.hypot(1.15, dy)); g.rotateX(-Math.PI / 2 + a); g.translate(x, (y + yb) / 2, 0.14 + 0.575); piece(paint(g, col)); const v = new THREE.PlaneGeometry(w, 0.2); v.translate(x, yb - 0.1, 1.29); piece(paint(v, col)); }
    }
    // enseignes en drapeau : croix verte de la pharmacie, carotte rouge du tabac
    if (o.k === 'pharmacie' || o.k === 'tabac' && !this.maroc) { const y = p.y1 + 0.55, x = p.w / 2 - 0.4, add = (w, h, c, d = 0.1) => { const g = box(c, 0, 0, 0, w, h, d); g.rotateY(Math.PI / 2); g.translate(x, y, 0.62); g.rotateY(ry); g.translate(p.x, 0, p.z); K.vif.push(g); }; if (o.k === 'pharmacie') { add(0.75, 0.26, '#1fae4e'); add(0.26, 0.75, '#1fae4e', 0.11); } else { const g = new THREE.CylinderGeometry(0.28, 0.28, 0.12, 4); g.rotateZ(Math.PI / 2); g.scale(1, 1.6, 0.8); g.translate(x, y, 0.55); g.rotateY(ry); g.translate(p.x, 0, p.z); K.vif.push(paint(g, '#c8201c')); } piece(box('#333333', x, y, 0.2, 0.04, 0.04, 0.4)); }
    // étal de fleurs ou de fruits contre la vitrine
    if (o.k === 'fleurs' || o.k === 'epicerie') for (let s = -p.w / 2 + 0.45, k = 0; s < p.w / 2 - 0.3; s += 0.62, k++) {
      if (Math.abs(s) < 0.65) continue; const c = p.X(s, 0.62), h = this.libre(p.near, c[0], c[1], 0.3); if (h == null || Math.abs(h - p.y0) > 0.5) continue; const G = [];
      if (o.k === 'fleurs') { G.push(cyl('#6d7276', -s, h + 0.17, 0.55, 0.17, 0.13, 0.34, 9)); for (let j = 0; j < 7; j++) { const f = new THREE.IcosahedronGeometry(0.075, 0); f.translate(-s + (r(j + k * 9) - 0.5) * 0.36, h + 0.42 + r(j + k * 7 + 3) * 0.2, 0.55 + (r(j + k * 5 + 8) - 0.5) * 0.34); G.push(paint(f, pick(['#d84a6a', '#f0d23c', '#f2ede6', '#b84ac0', '#e87a2c', '#5a8f42'], j + k * 3 + 20))); } }
      else { G.push(box('#a37a48', -s, h + 0.5, 0.52, 0.54, 0.16, 0.4), box('#6d5335', -s, h + 0.21, 0.5, 0.46, 0.42, 0.3)); const f = pick(['#d9581f', '#b81f28', '#5f8f2f', '#e0b52a', '#6b2f58'], k + 30); G.push(box(f, -s, h + 0.585, 0.52, 0.48, 0.05, 0.34)); }
      G.forEach(piece);
    }
    if (o.t && !(this.maroc && !this.villes.some(v => Math.hypot(v.x - o.x, v.z - o.z) < 2500))) this.terrasse(o, p, K, r, pick, store, piece);
  }
  terrasse(o, p, K, r, pick, store, piece) {
    const col = pick(['#b5483a', '#3f6f56', '#c9a45a', '#4a6d8c', '#e2dccd', '#8a5a3a'], 11), toile = pick(['#f2ead8', '#b23a34', '#2f6b52', '#e6c98a', '#36567c'], 12), deb = Math.min(1.6, Math.max(0, (p.L - p.w) / 2)); let n = 0;
    const plat = (x, z, h) => [[0.7, 0], [-0.7, 0], [0, 0.6], [0, -0.6]].every(([a, b]) => { const q = this.libre(p.near, x + a * p.ux + b * p.nx, z + a * p.uz + b * p.nz, 0.45); return q != null && Math.abs(q - h) < 0.17; });
    for (let rang = 0; rang < 3; rang++) for (let s = -p.w / 2 - deb + 0.9; s <= p.w / 2 + deb - 0.7 && n < 10; s += 1.95) {
      const c = p.X(s, 1.05 + rang * 1.7), h = this.libre(p.near, c[0], c[1], 0.45); if (h == null || Math.abs(h - p.y0) > 0.9 || !plat(c[0], c[1], h) || this.pose.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 1.6)) continue;
      this.pose.push(c); K.table.push([c[0], h, c[1], Math.atan2(p.nx, p.nz) + (r(n + 40) - 0.5) * 0.25, col]); n++;
      if (rang >= (store ? 1 : 0) && (Math.round(s / 1.95) + rang) % 2 === 0) { const e = p.X(s, 1.05 + rang * 1.7 + 0.1); if (this.libre(p.near, e[0] + p.nx * 0.9, e[1] + p.nz * 0.9, 0.1) != null) K.parasol.push([e[0] - p.ux * 0.02, h, e[1], r(2) * 3, toile]); }
    }
    if (n) { const s = -p.w / 2 - 0.1, c = p.X(s, 0.75), h = this.libre(p.near, c[0], c[1], 0.3); if (h != null && Math.abs(h - p.y0) < 0.4) for (const a of [-1, 1]) { const g = box('#23282a', 0, 0.45, 0, 0.55, 0.9, 0.03); g.rotateX(a * 0.2); g.translate(-s, h, 0.75 + a * -0.09); piece(g); } }   // ardoise du menu
    o.tables = n;
  }

  cimetiere(o, K) {
    const T = this.terrain, P = o.P, near = [], vus = new Set(); for (let x = o.b[0]; x < o.b[1] + 80; x += 80) for (let z = o.b[2]; z < o.b[3] + 80; z += 80) for (const b of this.voisins(x, z)) if (!vus.has(b.id)) { vus.add(b.id); near.push(b); }
    const dehors = (x, z, m) => { const s = T.sample(x, z); return s.d < ROAD_HALF + m || roadClear(x, z) < m * 0.4 || s.h < 0.4; };
    // mur d'enceinte découpé tous les 2,5 m ; portail au plus près d'une route
    const M = []; let port = null, best = 1e9;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.5)); if (L < 0.2) continue;
      for (let k = 0; k < n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], s = T.sample(m[0], m[1]), w = { p, q, m, l: L / n, k }; M.push(w); const d = Math.min(s.d, roadClear(m[0], m[1]) + 3); if (L / n > 2 && d < best && ![p, m, q].some(e => dehors(e[0], e[1], 0.6))) { best = d; port = w; } } }
    const mil0 = o.k === 2, mur = mil0 ? '#a89f8d' : hash(Math.round(o.x)) < 0.55 ? '#cfc4ae' : '#b3a68e', hm = o.k === 2 ? 0.9 : 1.75, bat = (x, z) => near.some(b => inPoly(b.pts, x, z));
    for (const w of M) {
      if (w === port || [w.p, w.m, w.q].some(q => dehors(q[0], q[1], 0.6)) || bat(w.m[0], w.m[1])) continue;
      const h0 = T.sample(...w.p).h, h1 = T.sample(...w.q).h, ang = Math.atan2(w.q[0] - w.p[0], w.q[1] - w.p[1]);
      for (const [c, y0, y1, e] of [[mur, -0.5, hm, 0.32], ['#8d8272', hm, hm + 0.1, 0.44]]) { const g = new THREE.BoxGeometry(e, y1 - y0, w.l + 0.12), A = g.attributes.position; g.translate(0, (y0 + y1) / 2, 0); for (let i = 0; i < A.count; i++) A.setY(i, A.getY(i) + (A.getZ(i) < 0 ? h0 : h1)); const U = g.attributes.uv, N = g.attributes.normal; for (let i = 0; i < U.count; i++) U.setXY(i, (A.getZ(i) + A.getX(i) + (w.k % 7) * w.l) / 3, (Math.abs(N.getY(i)) > 0.5 ? A.getX(i) : A.getY(i) - (A.getZ(i) < 0 ? h0 : h1)) / 3);
        g.rotateY(ang); g.translate(w.m[0], 0, w.m[1]); K.mur.push(paint(g, c, true)); }
    }
    if (port) {
      const ang = Math.atan2(port.q[0] - port.p[0], port.q[1] - port.p[1]) + Math.PI / 2, y = T.sample(...port.m).h, l = port.l, G = [];
      for (const s of [-1, 1]) { G.push(box(mur, s * l / 2, 0.95, 0, 0.5, 2.9, 0.5), box('#8d8272', s * l / 2, 2.45, 0, 0.64, 0.12, 0.64)); for (let k = 0; k < 7; k++) G.push(box('#23262a', s * (0.1 + k * (l / 2 - 0.35) / 6.5), 0.98 + k * 0.03, 0, 0.03, 1.9 + k * 0.06, 0.03)); for (const h of [0.25, 1.6]) G.push(box('#23262a', s * l / 4, h, 0, l / 2 - 0.3, 0.05, 0.04)); }
      if (o.k === 1 || mil0) for (const s of [-1, 1]) G.push(box('#8d8272', s * l / 2, 2.85, 0, 0.09, 0.7, 0.09), box('#8d8272', s * l / 2, 2.98, 0, 0.38, 0.09, 0.09));
      for (const g of G) { g.rotateY(ang); g.translate(port.m[0], y, port.m[1]); K.flat.push(g); }
    }
    // tombes en rangées, dans le sens du plus long côté ; allées tous les 8 rangs
    let u = 1, v = 0, lm = 0; for (let i = 0; i < P.length; i++) { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - P[i][0], b[1] - P[i][1]); if (L > lm) { lm = L; u = (b[0] - P[i][0]) / L; v = (b[1] - P[i][1]) / L; } }
    const U = P.map(q => (q[0] - o.x) * u + (q[1] - o.z) * v), V = P.map(q => (q[1] - o.z) * u - (q[0] - o.x) * v), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), mil = o.k === 2, du = mil ? 1.5 : 1.75, dv = mil ? 2.6 : 3.7, L = [];
    for (let a = v0 + 2.2, j = 0; a < v1 - 1.5; a += dv, j++) for (let b = u0 + 1.8, i = 0; b < u1 - 1; b += du, i++) {
      if (i % 9 === 8 || L.length >= 1600) continue; const x = o.x + b * u - a * v, z = o.z + b * v + a * u, h = hash(Math.round(x * 10) * 31 + Math.round(z * 10)); if (!mil && h < 0.1) continue;
      if (!inPoly(P, x, z) || polyDist(P, x, z) < (mil ? 1 : 1.55) || dehors(x, z, 1.5) || near.some(q => inPoly(q.pts, x, z) || polyDist(q.pts, x, z) < 1.3)) continue;
      const ya = T.sample(x + v * 0.8, z - u * 0.8).h, yb = T.sample(x - v * 0.8, z + u * 0.8).h, y = Math.min(ya, yb); if (Math.abs(ya - yb) > 1) continue; L.push([x, y, z, h]);
    }
    if (L.length > 500) { L.forEach(q => q.push(T.sample(q[0], q[2]).d)); L.sort((a, b) => a[4] - b[4]); L.length = 500; }   // très grand cimetière : les tombes que l'on voit de la route
    const ry = Math.atan2(v, -u), teinte = ['#d9d6cf', '#8f8d8a', '#b8b3a8', '#5a5a5e', '#c4ada0', '#e9e6de'];
    for (const [x, y, z, h] of L) { const k = mil ? 3 : !o.k ? 2 : o.k === 3 ? (h > 0.7 ? 2 : 0) : h > 0.97 ? 4 : h > 0.55 ? 1 : 0; (K.tb[k] ||= []).push([x, y, z, ry + (mil ? 0 : (h * 50 % 1 - 0.5) * 0.05), mil ? '#f4f2ec' : k === 4 ? '#ece4d4' : teinte[h * 997 % 1 * 6 | 0]]); }
    o.tombes = L.length;
  }

  build(key) {
    const c = this.grid.get(key), B = () => ({ p: [], n: [], uv: [] }), K = { flat: [], mur: [], vif: [], verre: B(), ens: B(), noms: [], table: [], parasol: [], tb: [], borne: [], pierre: [] }; this.pose = [];
    for (const o of c.S.slice().sort((a, b) => (ORDER[a.k] ?? 9) - (ORDER[b.k] ?? 9) || a.i - b.i)) this.commerce(o, K);
    for (const o of c.C) this.cimetiere(o, K);
    for (const o of c.W) { const s = this.terrain.sample(o.x, o.z); if (s.h < 0.3) continue; K[o.k === 2 ? 'borne' : 'pierre'].push([o.x, Math.max(s.h, this.route.trottoirs?.sol(o.x, o.z) ?? -1e9), o.z, o.ry, '#ffffff']); }
    const G = new THREE.Group(); G.userData.mats = []; const add = (m, ombre) => { m.userData.ombre = ombre; m.castShadow = ombre && this.ombres; m.receiveShadow = true; G.add(m); };
    if (K.flat.length) add(new THREE.Mesh(fusion(K.flat), this.mats.flat), true);
    if (K.mur.length) add(new THREE.Mesh(fusion(K.mur), this.mats.mur), true);
    if (K.vif.length) add(new THREE.Mesh(fusion(K.vif), this.mats.vif), false);
    const buf = (b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); return g; };
    if (K.verre.p.length) add(new THREE.Mesh(buf(K.verre), this.mats.verre), false);
    if (K.noms.length) { const m = this.enseignes(K); G.userData.mats.push(m); add(new THREE.Mesh(buf(K.ens), m), false); }
    const inst = (g, L) => { if (!L?.length) return; const m = new THREE.InstancedMesh(g, this.mats.flat, L.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), un = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), co = new THREE.Color(); L.forEach(([x, y, z, r, c], i) => { m.setMatrixAt(i, M.compose(v.set(x, y, z), q.setFromEuler(e.set(0, r, 0)), un)); m.setColorAt(i, co.set(c)); }); m.computeBoundingSphere(); add(m, true); };
    inst(this.geo.table, K.table); inst(this.geo.parasol, K.parasol); this.geo.tb.forEach((g, i) => inst(g, K.tb[i])); inst(this.geo.borne, K.borne); inst(this.geo.pierre, K.pierre);
    this.group.add(G); return G;
  }
  enseignes(K) {   // une seule image par case, une ligne par nom
    const n = K.noms.length, rows = Math.ceil(n / 2), LH = 64, c = document.createElement('canvas'); c.width = 1024; c.height = rows * LH; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
    K.noms.forEach((e, i) => {
      const x = (i % 2) * 512, y = (i >> 1) * LH, sx = (512 / 64) / (e.w / e.h); g.fillStyle = e.fond; g.fillRect(x, y, 512, LH); g.save(); g.beginPath(); g.rect(x, y, 512, LH); g.clip(); g.translate(x + 256, y + LH / 2 + 2); g.scale(sx, 1);
      let f = 50; const F = () => { g.font = `bold ${f}px ${e.serif ? 'Georgia, "Times New Roman", serif' : 'Arial, Helvetica, sans-serif'}`; }; F(); while (f > 20 && g.measureText(e.nom).width * sx > 480) { f -= 3; F(); } g.fillStyle = e.clair ? '#2a2622' : '#f3ead6'; g.fillText(e.nom, 0, 0, 480 / sx); g.restore();
    });
    const uv = K.ens.uv; for (let i = 0; i < uv.length; i += 2) { const k = i / 2 % 6, e = uv[i], d = k === 1 || k === 2 || k === 4, cx = e % 2, cy = e >> 1; uv[i] = (cx + (d ? 0.998 : 0.002)) / 2; uv[i + 1] = 1 - (cy + (uv[i + 1] ? 0.02 : 0.98)) / rows; }
    const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: x, roughness: 0.6, emissive: 0xffffff, emissiveMap: x, emissiveIntensity: 0 });
  }
  signe(p, s, proche) {
    const { st, x, z } = p.pl, rx = -Math.cos(st.head), rz = Math.sin(st.head), fx = Math.sin(st.head), fz = Math.cos(st.head), a = 0.35;
    const dist = Math.max(10, Math.round((p.s - s + (p.d > 15 ? p.d : 0)) / 10) * 10) + ' m', key = p.k + p.side + dist; let m = this.tex.get(key);
    if (!m) this.tex.set(key, m = new THREE.MeshStandardMaterial({ map: panneau(t(p.k === 2 ? 'Eau potable' : 'Fontaine'), dist, p.side), roughness: 0.5 }));
    const g = new THREE.Group(), W = 1.5, H = W * 300 / 768, y0 = 1.15; g.position.set(x, Math.max(Math.min(this.terrain.sample(x, z).h, st.e + 1), this.route.trottoirs?.sol(x, z) ?? -1e9), z); g.rotation.y = Math.atan2(-fx * Math.cos(a) - rx * Math.sin(a), -fz * Math.cos(a) - rz * Math.sin(a));
    const f = new THREE.Mesh(this.plane, m), b = new THREE.Mesh(this.plane, this.gris); f.scale.set(W, H, 1); b.scale.set(W, H, 1); f.position.y = b.position.y = y0 + H / 2; b.position.z = -0.015; b.rotation.y = Math.PI; f.castShadow = !!this.ombres; g.add(f, b);
    for (const px of [-W * 0.32, W * 0.32]) { const q = new THREE.Mesh(this.poste, this.gris); q.position.set(px, -0.3, -0.04); q.scale.set(1, y0 + H + 0.3, 1); g.add(q); }
    return g;
  }
  // rend le nombre de cases proches encore à construire
  update(s, x, z, rayon = 700, budget = 1) {
    if (!this.on) return 0;
    this.mats.verre.emissiveIntensity = NIGHT.value * 0.75; const R = Math.min(700, rayon), want = [];
    for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) { const k = i + ',' + j; if (!this.grid.has(k) || this.cells.has(k)) continue; const d = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z); if (d < R + 140) want.push([d, k]); }
    want.sort((a, b) => a[0] - b[0]); for (const [, k] of want.slice(0, budget)) this.cells.set(k, this.build(k));
    for (const [k, c] of this.cells) { const [i, j] = k.split(','), d = Math.hypot((+i + 0.5) * CELL - x, (+j + 0.5) * CELL - z); if (d > R + 340) { this.drop(c); this.cells.delete(k); } else for (const m of c.userData.mats) m.emissiveIntensity = NIGHT.value * 0.3; }
    if (Math.abs(s - this.built) > 400) { this.built = s; this.signs.clear(); for (const p of this.pass) if (p.at != null && p.at > s - 200 && p.at < s + 1200) this.signs.add(this.signe(p, p.at)); }
    return Math.max(0, want.length - budget);
  }
}
