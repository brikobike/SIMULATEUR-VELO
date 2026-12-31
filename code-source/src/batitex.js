// Textures du bâti (11.71) : UNE seule pile de petites images (texture array) pour tous les murs, ouvertures et toits,
// donc un seul matériau et un seul dessin par tuile de décor. Les images sont en « valeurs » : la couleur vient des sommets.
//   murs / toits : R = clarté, V = part teintée par la couleur du mur (le reste : joints), B = part teintée par les volets/bois
//   ouvertures   : R = clarté, V = volets/bois, B = vitre, A = opaque (le reste laisse voir le mur)
import * as THREE from 'three';
import { rng } from './textures.js';
import { NIGHT } from './daylight.js';

const S = 256;
export const LAYERS = ['enduit', 'pierre', 'granit', 'meuliere', 'brique', 'clin', 'bardage', 'chalet', 'colombage', 'beton', 'tole',
  'canal', 'plate', 'ardoise', 'lauze', 'bardeau', 'metal', 'chinoise', 'gravier', 'planches',
  'v_ouvert', 'v_ferme', 'v_balcon', 'c_fen', 'c_fen2', 'c_balcon', 'm_fen', 'm_large', 'm_loggia', 'petite', 'porte', 'porte2', 'garage', 'vitrine', 'vitrine2', 'grange', 'k_fen', 'k_porte', 'pise', 'portefen'];   // Maroc en dernier : les numéros et dessins des autres pays ne bougent pas
export const LAY = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
// taille réelle (m) couverte par une image de mur ou de toit
export const SCALE = { enduit: 5, pierre: 2.6, granit: 2.8, meuliere: 2.2, brique: 1.5, clin: 2.4, bardage: 2.4, chalet: 2.8, colombage: 3, beton: 6, tole: 3,
  canal: 2.2, plate: 2, ardoise: 2.2, lauze: 3.2, bardeau: 2.4, metal: 2.4, chinoise: 2.2, gravier: 5, planches: 2, pise: 3.4 };

// deux toiles peintes en même temps : clarté (gris) et rôle (rouge = vitre, vert = mur, bleu = volets/bois, noir = neutre) + opacité
class Pot {
  constructor(seed) {
    this.r = rng(seed);
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }); };
    this.l = mk(); this.m = mk();
  }
  set(v, kind, a = 1) { const q = Math.max(0, Math.min(255, v)) | 0; this.l.fillStyle = this.l.strokeStyle = `rgba(${q},${q},${q},${a})`; this.m.fillStyle = this.m.strokeStyle = { mur: '#00ff00', bois: '#0000ff', vitre: '#ff0000', neutre: '#000' }[kind] || '#000'; this.k = kind; return this; }
  rect(x, y, w, h) { this.l.fillRect(x, y, w, h); if (this.k) this.m.fillRect(x, y, w, h); return this; }
  path(f) { for (const g of this.k ? [this.l, this.m] : [this.l]) { g.beginPath(); f(g); g.fill(); } return this; }
  line(w, f) { for (const g of this.k ? [this.l, this.m] : [this.l]) { g.lineWidth = w; g.beginPath(); f(g); g.stroke(); } return this; }
  shade(x, y, w, h, a) { this.l.fillStyle = `rgba(0,0,0,${a})`; this.l.fillRect(x, y, w, h); return this; }   // ombre : clarté seulement
  light(x, y, w, h, a) { this.l.fillStyle = `rgba(255,255,255,${a})`; this.l.fillRect(x, y, w, h); return this; }
  grain(k) { const im = this.l.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (this.r() - 0.5) * k; d[i] += n; d[i + 1] += n; d[i + 2] += n; } this.l.putImageData(im, 0, 0); return this; }
  blob(n, r0, r1, a) { for (let k = 0; k < n; k++) { const x = this.r() * S, y = this.r() * S, R = r0 + this.r() * (r1 - r0), v = this.r() < 0.5 ? 0 : 255; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -R || x + dx > S + R || y + dy < -R || y + dy > S + R) continue; const g = this.l.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); this.l.fillStyle = g; this.l.fillRect(x + dx - R, y + dy - R, 2 * R, 2 * R); } } return this; }
}
const full = (p, v, k = 'mur') => p.set(v, k).rect(0, 0, S, S);
// pierres en rangs, raccord parfait à gauche/droite et haut/bas
function rows(p, n, wMin, wMax, joint, v, dv, neutral = true) {
  full(p, joint, neutral ? 'neutre' : 'mur'); const h = S / n;
  for (let j = 0; j < n; j++) {
    const cuts = [0]; while (cuts[cuts.length - 1] < S - wMin) cuts.push(Math.min(S, cuts[cuts.length - 1] + wMin + p.r() * (wMax - wMin))); cuts[cuts.length - 1] = S;
    for (let i = 0; i + 1 < cuts.length; i++) { const x = cuts[i], w = cuts[i + 1] - x, y = j * h; p.set(v + (p.r() - 0.5) * dv, 'mur').path(g => g.roundRect(x + 1.2, y + 1.2, w - 2.4, h - 2.4, Math.min(5, h * 0.25))); p.light(x + 3, y + 2, w - 6, 1.5, 0.14); p.shade(x + 3, y + h - 3, w - 6, 1.5, 0.16); }
  }
}
const M = {
  enduit: p => { full(p, 226); p.blob(26, 14, 60, 0.022); p.grain(12); },
  pierre: p => { rows(p, 16, 11, 36, 168, 205, 56); p.blob(20, 10, 40, 0.06); p.grain(22); },
  granit: p => { rows(p, 9, 26, 60, 196, 196, 50); p.grain(34); },
  meuliere: p => { full(p, 186, 'neutre'); for (let k = 0; k < 420; k++) { const x = p.r() * S, y = p.r() * S, r = 5 + p.r() * 8, v = 150 + p.r() * 90; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) p.set(v, 'mur').path(g => g.ellipse(x + dx, y + dy, r, r * 0.7, k % 6 / 2, 0, 7)); } p.grain(18); },
  brique: p => { full(p, 196, 'neutre'); const n = 22, h = S / n, w = S / 7; for (let j = 0; j < n; j++) for (let i = -1; i < 8; i++) { const x = i * w + (j % 2) * w / 2; const v = 188 + ((Math.sin((((i + 7) % 7) * 12.9 + j * 78.2)) * 43758.5) % 1) * 38; p.set(v, 'mur').rect(x + 0.9, j * h + 0.9, w - 1.8, h - 1.8); } p.grain(14); },
  clin: p => { full(p, 236); for (let y = 0; y < S; y += 16) { p.shade(0, y + 13, S, 3, 0.34).light(0, y, S, 2, 0.25); } p.grain(7); },
  bardage: p => { full(p, 224); for (let x = 0; x < S; x += 16) { const d = (p.r() - 0.5) * 0.12; d > 0 ? p.light(x, 0, 16, S, d) : p.shade(x, 0, 16, S, -d); p.shade(x, 0, 2, S, 0.36); } p.grain(9); },
  // chalet : bas des étages enduit géré par les murs ; ici madriers horizontaux
  chalet: p => { full(p, 214); for (let y = 0; y < S; y += 20) { const d = (p.r() - 0.5) * 0.2; d > 0 ? p.light(0, y, S, 20, d) : p.shade(0, y, S, 20, -d); p.shade(0, y + 17, S, 3, 0.45).light(0, y, S, 2, 0.12); } for (let k = 0; k < 260; k++) p.shade(p.r() * S, p.r() * S, 8 + p.r() * 34, 1, 0.12); p.grain(10); },
  colombage: p => { full(p, 230); p.blob(10, 14, 40, 0.05); p.grain(10); const B = (f) => p.set(120 + p.r() * 24, 'bois').path(f);
    for (const y of [0, 238]) B(g => g.rect(0, y, S, 18)); for (const x of [0, 85, 171]) B(g => g.rect(x, 0, 14, S));
    B(g => { g.moveTo(14, 238); g.lineTo(28, 238); g.lineTo(85, 18); g.lineTo(71, 18); }); B(g => { g.moveTo(242, 238); g.lineTo(256, 238); g.lineTo(199, 18); g.lineTo(185, 18); }); },
  beton: p => { full(p, 222); p.blob(14, 20, 80, 0.05); p.shade(0, S - 4, S, 3, 0.16).shade(0, 0, 2, S, 0.1); p.grain(9); },
  tole: p => { full(p, 214); for (let x = 0; x < S; x += 16) { p.shade(x + 9, 0, 5, S, 0.2).light(x + 2, 0, 4, S, 0.25); } p.grain(6); },
  // toits (bas de l'image = bas de la pente)
  canal: p => { full(p, 200); const w = S / 11, h = S / 6; for (let i = 0; i < 11; i++) for (let j = 0; j < 6; j++) { const x = i * w, y = j * h, g = p.l.createLinearGradient(x, 0, x + w, 0), v = 188 + (p.r() - 0.5) * 66; g.addColorStop(0, `rgb(${v * 0.42 | 0},${v * 0.42 | 0},${v * 0.42 | 0})`); g.addColorStop(0.45, `rgb(${Math.min(255, v * 1.2) | 0},${Math.min(255, v * 1.2) | 0},${Math.min(255, v * 1.2) | 0})`); g.addColorStop(1, `rgb(${v * 0.5 | 0},${v * 0.5 | 0},${v * 0.5 | 0})`); p.l.fillStyle = g; p.l.fillRect(x, y, w, h); p.shade(x, y + h - 4, w, 4, 0.36); } p.blob(22, 10, 40, 0.08); p.grain(16); },
  plate: p => { full(p, 120); const w = S / 12, h = S / 13; for (let j = 0; j < 13; j++) for (let i = -1; i < 13; i++) { p.set(196 + (p.r() - 0.5) * 70, 'mur').rect(i * w + (j % 2) * w / 2 + 0.7, j * h, w - 1.4, h - 2); p.shade(i * w + (j % 2) * w / 2, j * h + h - 4, w, 2, 0.2); } p.blob(18, 10, 40, 0.08); p.grain(12); },
  ardoise: p => { full(p, 130); const w = S / 10, h = S / 16; for (let j = 0; j < 16; j++) for (let i = -1; i < 11; i++) p.set(204 + (p.r() - 0.5) * 48, 'mur').rect(i * w + (j % 2) * w / 2 + 0.5, j * h, w - 1, h - 1.4); p.blob(12, 20, 60, 0.06); p.grain(8); },
  lauze: p => { full(p, 110); const n = 11, h = S / n; for (let j = 0; j < n; j++) { let x = -p.r() * 20; while (x < S) { const w = 20 + p.r() * 34; p.set(190 + (p.r() - 0.5) * 80, 'mur').path(g => { g.moveTo(x + 1, j * h); g.lineTo(x + w - 1, j * h); g.lineTo(x + w - 2, j * h + h - 1 - p.r() * 3); g.lineTo(x + w * 0.5, j * h + h); g.lineTo(x + 2, j * h + h - 2 - p.r() * 3); }); x += w; } } p.blob(24, 6, 22, 0.14); p.grain(20); },
  bardeau: p => { full(p, 130); const h = S / 14; for (let j = 0; j < 14; j++) { let x = -p.r() * 20; while (x < S) { const w = 12 + p.r() * 16; p.set(196 + (p.r() - 0.5) * 60, 'mur').rect(x + 0.6, j * h, w - 1.2, h - 2); x += w; } } p.grain(14); },
  metal: p => { full(p, 212); for (let x = 0; x < S; x += 64) p.light(x, 0, 3, S, 0.5).shade(x + 3, 0, 4, S, 0.3); p.blob(16, 14, 50, 0.07); p.grain(5); },
  chinoise: p => { full(p, 190); for (let x = 0; x < S; x += 32) { const g = p.l.createLinearGradient(x, 0, x + 32, 0); g.addColorStop(0, '#444'); g.addColorStop(0.5, '#eee'); g.addColorStop(1, '#444'); p.l.fillStyle = g; p.l.fillRect(x, 0, 32, S); } for (let y = 0; y < S; y += 32) p.shade(0, y + 28, S, 4, 0.35); p.grain(10); },
  gravier: p => { full(p, 200); p.blob(20, 20, 70, 0.08); p.grain(60); },
  // terre banchée : lits d'environ 85 cm, joints décalés, trous de banchage, cailloux et paille, coulures
  pise: p => { full(p, 208); p.blob(34, 10, 46, 0.1); for (let j = 0; j < 4; j++) { const y = j * 64, d = (p.r() - 0.5) * 0.14; d > 0 ? p.light(0, y, S, 64, d) : p.shade(0, y, S, 64, -d); for (let x = 0; x < S; x += 4) p.shade(x, y + 60 + (p.r() - 0.5) * 3, 4, 2 + p.r() * 2, 0.1 + p.r() * 0.14); const a = (j % 2) * 128 + 30 + p.r() * 60; p.shade(a, y, 2, 62, 0.16); for (const x of [a + 36, a + 100]) p.set(92, 'mur').rect(x % 250, y + 46, 6, 6); }
    for (let k = 0; k < 520; k++) { const v = p.r(); v < 0.55 ? p.shade(p.r() * S, p.r() * S, 1 + p.r() * 4, 1 + p.r() * 3, 0.1 + p.r() * 0.16) : p.light(p.r() * S, p.r() * S, 1 + p.r() * 6, 1 + p.r() * 1.5, 0.1 + p.r() * 0.14); } p.grain(20); },
  planches: p => { full(p, 210); for (let y = 0; y < S; y += 32) p.shade(0, y, S, 3, 0.4); p.grain(12); },
};
// ouvertures : image = une travée de 3,3 m × un étage de 2,9 m (78 px/m en largeur, 88 px/m en hauteur)
const vitre = (p, x, y, w, h, frame = 232, cross = 1) => {   // tableau en retrait, dormant, carreaux, rideaux, reflet
  p.set(70, 'neutre').rect(x - 2, y - 2, w + 4, h + 3);
  p.set(frame, 'neutre').rect(x, y, w, h);
  const n = cross, cw = (w - 5 * (n + 1)) / n;
  for (let i = 0; i < n; i++) for (const [a, b] of h > 90 ? [[0, 0.36], [0.36, 1]] : [[0, 1]]) {
    const gx = x + 5 + i * (cw + 5), gy = y + 5 + (h - 7) * a, gh = (h - 7) * (b - a) - 4; if (gh < 4) continue;
    p.set(66, 'vitre').rect(gx, gy, cw, gh);
    const g = p.l.createLinearGradient(gx, gy, gx + cw * 0.5, gy + gh); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(0.55, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,.02)'); p.l.fillStyle = g; p.l.fillRect(gx, gy, cw, gh);
  }
  p.shade(x, y, w, 6, 0.45).shade(x, y, 4, h, 0.28);   // ombre du retrait
};
const appui = (p, x, y, w) => { p.set(222, 'neutre').rect(x - 6, y, w + 12, 7); p.shade(x - 6, y + 7, w + 12, 4, 0.35).shade(x - 6, y + 5, w + 12, 2, 0.2); };
const cadre = (p, x, y, w, h, v = 238) => { p.set(v, 'neutre').rect(x - 9, y - 12, w + 18, h + 12); p.shade(x - 9, y - 1, w + 18, 1, 0.2); };
const volet = (p, x, y, w, h) => { p.set(208, 'bois').rect(x, y, w, h); for (let k = y + 5; k < y + h - 3; k += 6) p.shade(x + 3, k, w - 6, 2, 0.24); p.shade(x + w - 1, y, 2, h, 0.35).shade(x, y + h - 1, w, 2, 0.35).light(x, y, 1.5, h, 0.2); };
const garde = (p, x, y, w, h) => { p.set(38, 'neutre').rect(x, y, w, 4); for (let k = x; k < x + w; k += 7) p.rect(k, y, 2.2, h); p.rect(x, y + h - 3, w, 3); };
const FX = 88, FW = 80, FY = 52, FH = 120;   // fenêtre : bas à 0,95 m, haut à 2,3 m
const O = {
  v_ouvert: p => { vitre(p, FX, FY, FW, FH, 232, 2); volet(p, FX - 44, FY, 41, FH); volet(p, FX + FW + 3, FY, 41, FH); appui(p, FX, FY + FH, FW); },
  v_ferme: p => { p.set(70, 'neutre').rect(FX - 2, FY - 2, FW + 4, FH + 3); volet(p, FX, FY, 40, FH); volet(p, FX + 40, FY, 40, FH); appui(p, FX, FY + FH, FW); },
  v_balcon: p => { vitre(p, FX, 44, FW, 208, 232, 2); volet(p, FX - 44, 44, 41, 206); volet(p, FX + FW + 3, 44, 41, 206); garde(p, FX - 50, 158, FW + 100, 92); p.set(214, 'neutre').rect(FX - 56, 248, FW + 112, 8); },
  c_fen: p => { cadre(p, FX, FY, FW, FH); vitre(p, FX, FY, FW, FH, 246, 2); appui(p, FX, FY + FH, FW); },
  c_fen2: p => { cadre(p, FX, FY, FW, FH); vitre(p, FX, FY, FW, FH, 246, 2); p.set(212, 'neutre').rect(FX + 4, FY + 5, FW - 8, 42); for (let y = FY + 9; y < FY + 46; y += 6) p.shade(FX + 4, y, FW - 8, 1.5, 0.2); appui(p, FX, FY + FH, FW); },
  c_balcon: p => { cadre(p, FX, 44, FW, 212); vitre(p, FX, 44, FW, 208, 246, 2); garde(p, FX - 22, 158, FW + 44, 92); p.set(214, 'neutre').rect(FX - 28, 248, FW + 56, 8); },
  m_fen: p => { vitre(p, 70, 60, 116, 108, 240, 2); p.set(214, 'neutre').rect(70, 60, 116, 22); for (let y = 64; y < 82; y += 5) p.shade(70, y, 116, 1.4, 0.2); appui(p, 70, 168, 116); },
  m_large: p => { vitre(p, 38, 62, 180, 104, 240, 3); appui(p, 38, 166, 180); },
  m_loggia: p => { p.set(96, 'neutre').rect(16, 28, 224, 224); vitre(p, 56, 44, 150, 206, 236, 3); p.shade(16, 28, 224, 46, 0.4).shade(16, 28, 22, 224, 0.3); p.set(226, 'neutre').rect(8, 160, 240, 90); p.shade(8, 160, 240, 4, 0.12).shade(8, 246, 240, 4, 0.3); p.set(120, 'neutre').rect(8, 148, 240, 4); for (const x of [10, 126, 242]) p.rect(x, 148, 3, 14); },
  petite: p => { vitre(p, 106, 78, 44, 56, 236, 1); appui(p, 106, 134, 44); },
  // porte-fenêtre du rez-de-chaussée (relevés sur photo, facades.js) : deux vantaux peints, vitrés en haut, panneau plein en bas
  portefen: p => { p.set(74, 'neutre').rect(68, 50, 120, 206); p.set(196, 'bois').rect(71, 53, 114, 203);
    for (const x of [78, 131]) { p.set(66, 'vitre').rect(x, 62, 47, 112); p.light(x, 62, 18, 112, 0.16); p.set(206, 'bois').rect(x, 114, 47, 4); p.shade(x + 5, 190, 37, 56, 0.12).light(x + 7, 192, 33, 52, 0.12); }
    p.shade(127, 53, 2, 203, 0.5).shade(71, 53, 114, 6, 0.35).shade(71, 53, 4, 203, 0.2); p.set(206, 'neutre').rect(66, 252, 124, 4); },
  porte: p => { cadre(p, 90, 62, 76, 194, 226); p.set(176, 'bois').rect(90, 62, 76, 194); p.set(60, 'vitre').rect(98, 68, 60, 26); for (const [y, h] of [[104, 58], [172, 68]]) for (const x of [97, 131]) p.shade(x, y, 28, h, 0.2).light(x + 2, y + 2, 24, h - 4, 0.1); p.set(230, 'neutre').rect(156, 158, 5, 12); p.shade(90, 62, 76, 8, 0.35).shade(90, 62, 5, 194, 0.25); p.set(190, 'neutre').rect(78, 249, 100, 7); },
  porte2: p => { p.set(80, 'neutre').rect(80, 56, 96, 200); p.set(190, 'bois').rect(84, 60, 88, 196); p.shade(127, 60, 2, 196, 0.5); for (let x = 92; x < 172; x += 11) p.shade(x, 60, 1.5, 196, 0.22); p.set(222, 'neutre').rect(122, 158, 5, 10); p.shade(84, 60, 88, 9, 0.35); p.set(190, 'neutre').rect(72, 249, 112, 7); },
  garage: p => { p.set(80, 'neutre').rect(24, 58, 208, 198); p.set(216, 'bois').rect(28, 62, 200, 194); for (let y = 62; y < 256; y += 24) p.shade(28, y, 200, 3, 0.26).light(28, y + 3, 200, 1.5, 0.2); p.shade(28, 62, 200, 10, 0.35); },
  vitrine: p => { p.set(214, 'bois').rect(8, 18, 240, 238); p.light(16, 24, 224, 34, 0.25); vitre(p, 20, 74, 142, 150, 70, 2); vitre(p, 172, 74, 62, 176, 70, 1); p.shade(8, 66, 240, 8, 0.4).shade(8, 226, 158, 4, 0.2); },
  vitrine2: p => { p.set(60, 'neutre').rect(8, 60, 240, 196); vitre(p, 18, 76, 220, 170, 90, 3); for (let x = 4; x < 252; x += 31) p.set((x / 31 | 0) % 2 ? 236 : 200, (x / 31 | 0) % 2 ? 'neutre' : 'bois').path(g => { g.moveTo(x, 34); g.lineTo(x + 31, 34); g.lineTo(x + 31, 78); g.lineTo(x, 78); }); p.shade(4, 74, 248, 14, 0.4).light(4, 34, 248, 8, 0.15); },
  // Maroc : fenêtre à grille de fer et tour blanc (le tour est retiré dans les maisons de terre) ; porte de fer peinte
  k_fen: p => { p.set(236, 'neutre').rect(84, 58, 88, 114); p.shade(84, 170, 88, 2, 0.3); p.set(150, 'bois').rect(94, 68, 68, 92); p.set(58, 'vitre').rect(99, 73, 58, 82); p.shade(94, 68, 68, 8, 0.45); p.set(30, 'neutre'); for (let x = 103; x < 156; x += 10) p.rect(x, 70, 2, 88); for (const y of [84, 113, 142]) p.rect(95, y, 66, 2); },
  k_porte: p => { p.set(232, 'neutre').rect(76, 44, 104, 212); p.set(196, 'bois').rect(86, 54, 84, 202); p.shade(127, 54, 2, 202, 0.5); for (const [y, h] of [[62, 52], [122, 60], [190, 56]]) for (const x of [93, 133]) p.shade(x, y, 30, h, 0.16).light(x + 3, y + 3, 24, h - 6, 0.12); p.set(60, 'neutre').rect(120, 158, 4, 12); p.shade(86, 54, 84, 9, 0.4); },
  grange: p => { p.set(70, 'neutre').rect(20, 26, 216, 230); p.set(178, 'bois').rect(25, 31, 206, 225); for (let x = 25; x < 231; x += 14) p.shade(x, 31, 2, 225, 0.35); p.shade(126, 31, 4, 225, 0.5); for (const y of [70, 200]) p.shade(25, y, 206, 7, 0.22); p.shade(25, 31, 206, 12, 0.4); },
};
let ARR = null;
export function batiTexture() {
  if (ARR) return ARR;
  const N = LAYERS.length, data = new Uint8Array(S * S * 4 * N);
  LAYERS.forEach((name, k) => {
    const p = new Pot(700 + k), op = !!O[name]; (M[name] || O[name])(p);
    const L = p.l.getImageData(0, 0, S, S).data, R = p.m.getImageData(0, 0, S, S).data;
    // murs et toits : clarté moyenne ramenée à 0,6, pour que la couleur donnée soit bien celle qu'on voit
    let f = 1; if (!op) { let t = 0; for (let i = 0; i < L.length; i += 4) t += (L[i] / 255) ** 2.2; f = (0.6 / (t / (S * S))) ** (1 / 2.2); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, o = (k * S * S + (S - 1 - y) * S + x) * 4;   // ligne 0 = bas de l'image
      if (op) { data[o] = L[i + 3] ? L[i] : 128; data[o + 1] = R[i + 2]; data[o + 2] = R[i]; data[o + 3] = R[i + 3]; }
      else { data[o] = Math.min(255, L[i] * f); data[o + 1] = R[i + 1]; data[o + 2] = R[i + 2]; data[o + 3] = 255; }
    }
  });
  const t = new THREE.DataArrayTexture(data, S, S, N);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (ARR = t);
}

// ---------- matériau unique ----------
// aI = (matière, jeu d'ouvertures, graine, options) ; aD = (colonne porte, colonne garage, étage du rez-de-chaussée, nombre d'étages)
// 6 maison de terre (rares petites fenêtres), 7 maison marocaine récente, 8 mur de terre sans ouverture
// jeux : 0 rien, 1 volets, 2 encadrements, 3 moderne, 4 petites ouvertures (annexe, hangar), 5 grange
// options : bits 4 à 7 = largeur de travée au-delà de 3,3 m (pas de 5 %) ; 1 boutiques au rez-de-chaussée, 2 balcons, 4 mur de côté (moins de fenêtres), 8 toit (pas d'ombre de pied de mur)
export const O_SHOP = 1, O_BALC = 2, O_SIDE = 4, O_ROOF = 8, O_PFEN = 32, O_REL = 64;   // ajoutés au jeu d'ouvertures : 32 portes-fenêtres au rez-de-chaussée ; 64 façade relevée sur photo : travées régulières
export function batiMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBati = { value: batiTexture() }; sh.uniforms.uNight = NIGHT;
    sh.vertexShader = `attribute vec2 aCell; attribute vec4 aI; attribute vec4 aD; attribute vec3 aT; attribute vec3 aV;
flat out vec4 vI; flat out vec4 vD; flat out vec3 vT; flat out vec3 vV; varying vec2 vCell; varying vec2 vMet;
` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = aI; vD = aD; vT = pow(aT, vec3(2.2)); vV = pow(aV, vec3(2.2)); vCell = aCell; vMet = uv;');
    sh.fragmentShader = `uniform highp sampler2DArray uBati; uniform float uNight;
flat in vec4 vI; flat in vec4 vD; flat in vec3 vT; flat in vec3 vV; varying vec2 vCell; varying vec2 vMet;
float bGlass; float bLit;
float bH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
` + sh.fragmentShader
      .replace('#include <map_fragment>', `{
  vec4 w = texture(uBati, vec3(vMet, vI.x));
  vec2 gx = dFdx(vCell), gy = dFdy(vCell);
  vec3 c = 1.6 * pow(w.r, 2.2) * (vec3(0.94, 0.91, 0.85) * max(0.0, 1.0 - w.g - w.b) + vT * w.g + vV * w.b);
  bGlass = 0.0; bLit = 0.0;
  int opt = int(vI.w + 0.5), set = int(vI.y + 0.5), rel = set & 96; set &= 31; bool terre = set == 6 || set == 8;
  if (terre && abs(vI.x - ${LAY.meuliere}.0) < 0.5) w.r = mix(w.r, 0.77, 0.45);   // pierres et mortier de la même terre : peu de contraste
  if (terre) c = 1.6 * pow(w.r, 2.2) * vT * mix(0.88, 1.0, w.g);   // mortier de terre : pas de joint clair
  if (set > 0 && set != 8) {
    vec2 cell = floor(vCell); float gr = vD.z;
    float hc = bH(vec2(cell.x + 3.0, vI.z + 11.0)), hr = bH(vec2(cell.x + cell.y * 17.0 + 5.0, vI.z + 47.0));
    float ly = -1.0; bool ground = abs(cell.y - gr) < 0.5;
    if (cell.y > gr - 0.5 && cell.y < vD.w - 0.5) {
      if (ground && abs(cell.x - vD.x) < 0.5) ly = set == 5 ? ${LAY.grange}.0 : set == 7 || (set == 6 && hc < 0.4) ? ${LAY.k_porte}.0 : set == 6 ? ${LAY.porte2}.0 : hc < 0.5 ? ${LAY.porte}.0 : ${LAY.porte2}.0;
      else if (ground && abs(cell.x - vD.y) < 0.5) ly = ${LAY.garage}.0;
      else if (ground && (rel & 32) != 0) ly = ${LAY.portefen}.0;
      else if (ground && (opt & 1) != 0) ly = hc < 0.55 ? ${LAY.vitrine}.0 : ${LAY.vitrine2}.0;
      else if (set == 6) ly = hc < 0.42 ? ${LAY.k_fen}.0 : -1.0;
      else if (set == 7) ly = hc < (ground ? 0.5 : 0.8) ? ${LAY.k_fen}.0 : -1.0;
      else if (set >= 4) ly = hc < (set == 5 ? 0.35 : 0.5) ? ${LAY.petite}.0 : -1.0;
      else if (set == 3) ly = (opt & 2) != 0 && !ground && hc < 0.5 ? ${LAY.m_loggia}.0 : hc < 0.72 ? ${LAY.m_fen}.0 : ${LAY.m_large}.0;
      else if ((rel & 64) == 0 && mod(cell.x + vI.z, 2.0) < 0.5 && hc < ((opt & 4) != 0 ? 0.6 : 0.1)) ly = -1.0;   // jamais deux travées aveugles de suite
      else if ((rel & 64) == 0 && hc > 0.93) ly = ${LAY.petite}.0;
      else if ((opt & 2) != 0 && !ground && hc > 0.62) ly = set == 1 ? ${LAY.v_balcon}.0 : ${LAY.c_balcon}.0;
      else ly = set == 1 ? (hr < ((rel & 64) != 0 ? 0.07 : 0.2) ? ${LAY.v_ferme}.0 : ${LAY.v_ouvert}.0) : (hr < 0.25 ? ${LAY.c_fen2}.0 : ${LAY.c_fen}.0);
    }
    if (ly >= 0.0) {
      float k = 1.0 + float((opt >> 4) & 15) * 0.05, u = (fract(vCell.x) - 0.5) * k + 0.5;   // travée large : l'ouverture garde sa taille
      vec4 o = textureGrad(uBati, vec3(clamp(u, 0.003, 0.997), vCell.y, ly), gx * vec2(k, 1.0), gy * vec2(k, 1.0));
      if (u < 0.003 || u > 0.997) o.a = 0.0;
      if (set == 6) { float v = fract(vCell.y); if (ly == ${LAY.k_fen}.0 && (u < 0.365 || u > 0.635 || v < 0.373 || v > 0.735)) o.a = 0.0; if (ly == ${LAY.k_porte}.0 && (u < 0.335 || u > 0.665 || v > 0.79)) o.a = 0.0; }
      vec3 oc = pow(o.r, 2.2) * (vec3(0.96, 0.94, 0.9) * max(0.0, 1.0 - o.g - o.b) + vV * o.g + vec3(0.62, 0.78, 0.92) * o.b);
      c = mix(c, oc, o.a); bGlass = o.b * o.a;
      bLit = bGlass * step(0.62, hr);
    }
  }
  if ((opt & 8) == 0 && set < 6) {
    c *= mix(0.6, 1.0, smoothstep(0.0, 0.16, vD.w - vCell.y + (vCell.y > vD.w ? 9.0 : 0.0)));   // ombre sous le débord du toit
  }
  diffuseColor.rgb = c;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, bGlass);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uNight > 0.02) totalEmissiveRadiance += vec3(1.0, 0.68, 0.32) * 2.2 * uNight * bLit;`);
  };
  m.customProgramCacheKey = () => 'bati3';
  return m;
}
