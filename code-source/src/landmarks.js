// Repères remarquables posés à leur vraie place : tours génoises (et autres tours de défense), phares.
// Liste : [lat, lon, type, hauteur m, rayon m] ; type 1 tour, 2 phare, 3 chapelle (déjà dessinée par les bâtiments).
// Tout est fusionné en un seul maillage (quelques appels de dessin) et reste visible de loin, du haut des cols.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './road.js';
import { rng } from './textures.js';
import { setBuildingPlain } from './buildings.js';

const TAU = Math.PI * 2;

// pierre sèche ocre-gris en assises irrégulières
export function stoneTex() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), r = rng(77);
  g.fillStyle = '#9a8f7c'; g.fillRect(0, 0, S, S);
  let y = 0;
  while (y < S) {
    const h = 20 + r() * 20; let x = -r() * 40;
    while (x < S) {
      const w = 30 + r() * 60, l = 132 + r() * 50, tint = r();
      g.fillStyle = `rgb(${l + 18 + tint * 14 | 0},${l + 8 + tint * 6 | 0},${l - 8 | 0})`;
      g.beginPath(); g.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, 4); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(x + 2, y + h - 5, w - 4, 3);
      x += w;
    }
    y += h;
  }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,35,30' : '230,225,210'},${0.05 + r() * 0.08})`; g.fillRect(r() * S, r() * S, 2, 2); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// profil de révolution [rayon, hauteur] → géométrie ; u = tour complet (périmètre / 3 m), v = hauteur / 3 m
function lathe(profile, seg, R) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TAU * R / 3, p.getY(i) / 3);
  return g;
}
const place = (g, x, y, z, ry = 0) => { g.rotateY(ry); g.translate(x, y, z); return g; };
const nonIndexed = (g) => (g.index ? g.toNonIndexed() : g);

// une tour génoise : fût légèrement évasé à la base, cordon, mâchicoulis en encorbellement, parapet crénelé
function tower(o, r, h, parts) {
  const { x, y, z } = o, top = h, base = r * 1.12;
  parts.stone.push(place(lathe([[0, -3], [base, -3], [base, h * 0.38], [r, h * 0.42], [r, top - 1.4], [r + 0.08, top - 1.4], [r + 0.08, top - 1.2], [r, top - 1.2], [r, top], [0, top]], 28, r), x, y, z));
  // consoles des mâchicoulis
  const n = Math.max(10, Math.round(TAU * r / 1.1));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, cb = new THREE.BoxGeometry(0.5, 1.2, 0.95);
    cb.translate(0, 0, r + 0.38); parts.stone.push(place(cb, x, y + top + 0.35, z, a));
  }
  // parapet en surplomb, merlons
  const pr = r + 0.62;
  parts.stone.push(place(lathe([[pr - 0.5, 0], [pr, 0], [pr, 1.1], [pr - 0.5, 1.1]], 28, pr), x, y + top + 0.8, z));
  for (let i = 0; i < n; i += 2) {
    const a = ((i + 0.5) / n) * TAU, m = new THREE.BoxGeometry(TAU * pr / n * 0.95, 0.7, 0.5);
    m.translate(0, 0, pr - 0.25); parts.stone.push(place(m, x, y + top + 1.9 + 0.35, z, a));
  }
  parts.stone.push(place(new THREE.CylinderGeometry(pr - 0.5, pr - 0.5, 0.2, 20), x, y + top + 0.9, z));
  // porte haute (accès par échelle) et meurtrières
  const ry = o.face;
  const d = new THREE.BoxGeometry(1.1, 2.1, 0.3); d.translate(0, h * 0.55, r + 0.02); parts.dark.push(place(d, x, y, z, ry));
  for (const [a, hy] of [[1.9, 0.7], [-1.7, 0.78], [3.3, 0.62]]) {
    const w = new THREE.BoxGeometry(0.22, 0.9, 0.3); w.translate(0, h * hy, r + 0.02); parts.dark.push(place(w, x, y, z, ry + a));
  }
}

// antenne (type 5) : mât en bandes rouges et blanches (balisage aérien), posé au sol ou sur la tour du même endroit (type 4)
function mast(o, y0, h, parts) {
  const { x, z } = o, n = 7, seg = (h - y0) / n;
  if (seg <= 0.5) return;
  for (let i = 0; i < n; i++) {
    const a = y0 + i * seg, r0 = 1.6 - 1.2 * (i / n), r1 = 1.6 - 1.2 * ((i + 1) / n);
    (i % 2 ? parts.white : parts.red).push(place(new THREE.CylinderGeometry(r1, r0, seg, 10), x, o.y + a + seg / 2, z));
  }
  parts.red.push(place(new THREE.SphereGeometry(0.5, 8, 6), x, o.y + h + 0.3, z));
}

// phare : tour blanche, galerie, lanterne vitrée, coupole
function lighthouse(o, h, parts) {
  const { x, y, z } = o, r = 2.2;
  parts.white.push(place(lathe([[0, -3], [r * 1.25, -3], [r * 1.25, 2.5], [r, 2.8], [r * 0.8, h], [0, h]], 24, r), x, y, z));
  parts.dark.push(place(new THREE.CylinderGeometry(r * 0.8 + 0.5, r * 0.8 + 0.3, 0.35, 24), x, y + h + 0.15, z));
  parts.glass.push(place(new THREE.CylinderGeometry(1.0, 1.0, 1.8, 16), x, y + h + 1.25, z));
  const dome = new THREE.SphereGeometry(1.1, 16, 8, 0, TAU, 0, Math.PI / 2); parts.dark.push(place(dome, x, y + h + 2.15, z));
}

// tour de télécommunication en béton (TDF du mont Ventoux…) : fût clair, cabine plus large en haut, antenne posée dessus
function telecomTower(o, r, h, parts) {
  const { x, y, z } = o, c0 = h * 0.72, c1 = h * 0.93;
  parts.white.push(place(lathe([[0, -3], [r * 1.1, -3], [r * 1.1, 0.5], [r, 1.5], [r * 0.92, c0 - 2], [r * 1.3, c0], [r * 1.3, c1], [r * 0.9, c1 + 0.6], [r * 0.9, h], [0, h]], 28, r), x, y, z));
  parts.dark.push(place(new THREE.CylinderGeometry(r * 1.31, r * 1.31, (c1 - c0) * 0.35, 28, 1, true), x, y + c0 + (c1 - c0) * 0.45, z));   // bandeau vitré de la cabine
}

// Émetteur du mont Ventoux d'après les photos de Patrick : tour carrée blanche, évasée en bas, façades en panneaux
// avec petites fenêtres ; plateforme à garde-corps ; gros cylindre rouge à bande blanche ; mât fin blanc puis rouge.
function ventouxTower(o, h, top, parts) {
  const { x, y, z } = o, w = 9.5, R = (side) => side / Math.SQRT2;
  const sq = (r0, r1, hh, y0) => { const g = new THREE.CylinderGeometry(r1, r0, hh, 4, 1, false); g.rotateY(Math.PI / 4);
    const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r0 * 4 * Math.SQRT2 / 9, (p.getY(i) + hh / 2 + y0) / 9);
    g.translate(x, y + y0 + hh / 2, z); return g; };
  const hb = h * 0.3;
  parts.panel.push(sq(R(w * 1.45), R(w), hb + 3, -3));                     // base évasée
  parts.panel.push(sq(R(w), R(w), h - hb, hb));                            // fût carré
  parts.white.push(place(new THREE.BoxGeometry(w + 0.8, 0.5, w + 0.8), x, y + h + 0.25, z));   // plateforme
  for (const [dx, dz, lx, lz] of [[0, 1, 1, 0], [0, -1, 1, 0], [1, 0, 0, 1], [-1, 0, 0, 1]]) {   // garde-corps
    const L = w + 0.8, cx = x + dx * L / 2, cz = z + dz * L / 2;
    parts.black.push(place(new THREE.BoxGeometry(lx ? L : 0.06, 0.06, lz ? L : 0.06), cx, y + h + 1.5, cz));
    for (let k = -L / 2; k <= L / 2 + 1e-6; k += 0.6) parts.black.push(place(new THREE.BoxGeometry(0.04, 1, 0.04), cx + lx * k, y + h + 1, cz + lz * k));
  }
  const cyl0 = y + h + 0.5, ch = Math.max(6, (top - h) * 0.3), cr = 2.7;   // cylindre rouge, bande blanche en haut
  parts.red.push(place(new THREE.CylinderGeometry(cr, cr, ch * 0.68, 24), x, cyl0 + ch * 0.34, z));
  parts.white.push(place(new THREE.CylinderGeometry(cr * 0.97, cr, ch * 0.32, 24), x, cyl0 + ch * 0.84, z));
  parts.white.push(place(new THREE.CylinderGeometry(cr * 0.55, cr * 0.97, 0.6, 24), x, cyl0 + ch + 0.3, z));
  const m0 = cyl0 + ch + 0.6, mh = y + top - m0;                           // mât : blanc puis rouge au sommet
  parts.white.push(place(new THREE.CylinderGeometry(0.75, 0.9, mh * 0.62, 14), x, m0 + mh * 0.31, z));
  parts.red.push(place(new THREE.CylinderGeometry(0.6, 0.75, mh * 0.38, 14), x, m0 + mh * 0.81, z));
}
// coupole d'observatoire (cylindre cuivré et dôme) sur un petit bâtiment blanc
function observatory(o, h, parts) {
  const { x, y, z } = o, r = 3.2;
  parts.white.push(place(new THREE.BoxGeometry(r * 2.6, h * 0.55 + 3, r * 2.6), x, y + (h * 0.55 - 3) / 2, z));
  parts.copper.push(place(new THREE.CylinderGeometry(r, r, h * 0.45, 20), x, y + h * 0.55 + h * 0.225, z));
  parts.copper.push(place(new THREE.SphereGeometry(r, 20, 10, 0, TAU, 0, Math.PI / 2), x, y + h, z));
}
function panelTex() {   // façade de la tour : panneaux clairs, joints, petites fenêtres
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), r = rng(57);
  g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, S, S);
  for (const [px, py, pw, ph] of [[14, 20, 100, 70], [140, 20, 100, 70], [14, 150, 100, 70], [140, 150, 100, 70]]) {
    g.fillStyle = '#efede8'; g.fillRect(px, py, pw, ph); g.strokeStyle = 'rgba(110,105,95,0.55)'; g.lineWidth = 3; g.strokeRect(px, py, pw, ph);
    for (let k = 1; k < 4; k++) { g.fillStyle = 'rgba(120,115,105,0.25)'; g.fillRect(px, py + k * ph / 4, pw, 2); }
  }
  g.fillStyle = '#2f343a'; for (const [wx, wy] of [[40, 104], [70, 104], [170, 104], [200, 232]]) g.fillRect(wx, wy, 16, 22);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(80,75,70,${0.03 + r() * 0.05})`; g.fillRect(r() * S, r() * S, 2, 2); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Corse : seule région où une « tour » est une tour génoise (les anciens packs, avant le convertisseur 1.10,
// marquaient toutes les tours en type 1 : au mont Ventoux, une tour génoise remplaçait l'émetteur)
const CORSE = [41.3, 8.5, 43.1, 9.6];
const inCorse = (lat, lon) => lat >= CORSE[0] && lat <= CORSE[2] && lon >= CORSE[1] && lon <= CORSE[3];
// grands émetteurs connus, pour les packs qui n'ont pas l'antenne (type 5) : [lat, lon, hauteur de la tour, hauteur de l'antenne]
// 5e champ : modèle dessiné à la main (photos de Patrick) ; 'dome' = coupole de l'observatoire, sans antenne ajoutée
const KNOWN_MASTS = [[44.173758, 5.277782, 44.8, 78, 'ventoux'], [44.174601, 5.278977, 14.2, 0, 'dome']];   // mont Ventoux (BD TOPO)
const PLAIN_ZONES = [[44.17405, 5.2782, 130]];   // sommet du Ventoux : bâtiments techniques bas et blancs (rayon m)
const near = (a, b, d) => Math.abs(a[0] - b[0]) < d && Math.abs(a[1] - b[1]) < d * 1.4;
// liste corrigée : tours hors Corse en type 4, tours qui portent une antenne marquées « béton » (6e champ = 1)
export function normalizeLandmarks(list) {
  if (!list || !list.length) return list;
  const out = list.map(l => (l[2] === 1 && !inCorse(l[0], l[1]) ? [l[0], l[1], 4, l[3], l[4]] : l.slice()));
  for (const [la, lo, th, mh, model] of KNOWN_MASTS) {
    const t = out.find(l => l[2] === 4 && near(l, [la, lo], model === 'dome' ? 1e-4 : 6e-4));
    if (!t) continue;   // l'émetteur n'est pas dans ce pack (parcours ailleurs)
    t[3] = Math.max(+t[3] || 0, th); t[5] = 1; t[6] = model;
    let m5 = out.find(l => l[2] === 5 && near(l, [t[0], t[1]], 2e-4));
    if (!m5 && mh) out.push(m5 = [t[0], t[1], 5, mh, 1.5]);
    if (m5 && model === 'ventoux') { t[7] = +m5[3] || mh; m5[6] = 'skip'; }   // l'antenne fait partie du modèle
  }
  for (const l of out) if (l[2] === 4 && out.some(m => m[2] === 5 && near(m, l, 2e-5))) l[5] = 1;
  return out;
}

// ---- bâtiments connus redessinés à la main (le bâtiment générique BD TOPO ne leur ressemble pas) ----
// Chalet Reynard (Ventoux, 1 417 m, carrefour D974/D164) : d'après la photo aérienne IGN et l'emprise BD TOPO
// (« Commercial et services », 6,2 m) : bâtiment bas en pierre et bois, toit gris à faible pente, grande terrasse
// couverte côté parking, enseigne. Emprise [lon, lat].
const KNOWN_BUILDINGS = [
  { name: 'CHALET REYNARD', kind: 'chalet', h: 6.2, ring: [[5.31890652, 44.15241044], [5.31901037, 44.15256492], [5.31906458, 44.15254487], [5.31903541, 44.15250406], [5.31912777, 44.15246879], [5.31910656, 44.15243953], [5.31915949, 44.1524186], [5.31909741, 44.15233797]] },
];
// 11.31 (Patrick : « le chalet Reynard est en bord de route sur un très grand parking ») : parkings connus.
// Emprise BD TOPO « Parking touristique » dans l'épingle + parvis devant le chalet (photo aérienne).
const KNOWN_PARKINGS = [
  [[5.31852992, 44.15164041], [5.31822479, 44.151917], [5.31857811, 44.15217787], [5.31866363, 44.15215895], [5.31875692, 44.15208494], [5.31880234, 44.15203355], [5.31880408, 44.15195338], [5.31870651, 44.15179966], [5.318572, 44.15166023]],
  [[5.31880, 44.15232], [5.31892, 44.15239], [5.31911, 44.15233], [5.31908, 44.15221], [5.31892, 44.15214]],
];
function parkingTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(77);
  g.fillStyle = '#5d5d5b'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) { const v = 70 + r() * 40 | 0; g.fillStyle = `rgb(${v},${v},${v - 2})`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  g.fillStyle = 'rgba(235,235,228,0.85)'; g.fillRect(0, 0, 6, 256); g.fillRect(0, 0, 256, 5);   // places : 2,5 m × 5 m
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function woodTex() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), r = rng(31);
  for (let x = 0; x < S; x += 16) {   // bardage vertical
    const l = 70 + r() * 30; g.fillStyle = `rgb(${l + 40 | 0},${l + 14 | 0},${l - 18 | 0})`; g.fillRect(x, 0, 16, S);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 15, 0, 1.5, S);
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(30,15,5,${0.08 + r() * 0.1})`; g.fillRect(x + 2 + r() * 11, 0, 1, S); }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function signTex(text, bg = '#4a2c17', fg = '#f3e7c9') {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 256); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 236);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 120; do { g.font = `bold ${fs}px Georgia, serif`; fs -= 6; } while (g.measureText(text).width > 960 && fs > 30);
  g.fillText(text, 512, 134);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// toile du store : bandes rouges et blanches dans le sens de la pente
function awningTex() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const g = cv.getContext('2d');
  for (let x = 0; x < 512; x += 32) { g.fillStyle = (x / 32) % 2 ? '#f4efe6' : '#b3262c'; g.fillRect(x, 0, 32, 64); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// lambrequin du store : inscriptions (sans numéro de téléphone)
function bannerTex() {
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 64; const g = cv.getContext('2d');
  g.fillStyle = '#f4efe6'; g.fillRect(0, 0, 2048, 64); g.fillStyle = '#b3262c'; g.fillRect(0, 56, 2048, 8);
  g.fillStyle = '#7a1d22'; g.textBaseline = 'middle';
  g.font = 'bold 40px Arial, sans-serif'; g.textAlign = 'left'; g.fillText('HOTEL RESTAURANT', 40, 30);
  g.font = 'italic bold 40px Georgia, serif'; g.textAlign = 'center'; g.fillText('Le Chalet Reynard', 1024, 30);
  g.font = 'bold 40px Arial, sans-serif'; g.textAlign = 'right'; g.fillText('SNACK BAR', 2008, 30);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// rectangle orienté de surface minimale autour d'une emprise (points [x, z]) : centre, axes, demi-longueurs
function obb(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.5) continue;
    const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of pts) { const a = x * ux + z * uz, b = -x * uz + z * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, ux, uz, ca: (a0 + a1) / 2, cb: (b0 + b1) / 2, ha: (a1 - a0) / 2, hb: (b1 - b0) / 2 };
  }
  const { ux, uz, ca, cb } = best;
  return { ...best, cx: ca * ux - cb * uz, cz: ca * uz + cb * ux };
}
// boîte posée dans le repère du bâtiment : (a, b) dans le plan, y absolu, tailles (la, lb, h)
function obox(B, a, b, y, la, lb, h, list) {
  const g = new THREE.BoxGeometry(la, h, lb);
  g.rotateY(-Math.atan2(B.uz, B.ux));
  g.translate(B.cx + a * B.ux - b * B.uz, y + h / 2, B.cz + a * B.uz + b * B.ux);
  list.push(g);
}
// Chalet Reynard d'après les photos de Patrick : rez-de-chaussée = grande véranda vitrée sous un store rayé
// rouge et blanc (« HOTEL RESTAURANT · Le Chalet Reynard · SNACK BAR »), toit plat en balcon à garde-corps noir ;
// étage blanc en retrait (à gauche), toit rouge brun à pente unique qui monte vers la droite, enseigne au pignon ;
// terrasse en bois avec tables et chaises devant. Repère : a = longueur, b = profondeur, front = côté parcours.
function chalet(B, y0, h, front, parts) {
  const { ha, hb } = B, gf = 3.2, f = front;
  const Y = (y) => y0 + y;
  // véranda : toute la largeur, moitié avant de la profondeur ; arrière (cuisine) en dur, blanc
  const dv = hb * 1.1;                                   // profondeur de la véranda
  const bv = f * (hb - dv / 2);                           // centre de la véranda (côté façade)
  obox(B, 0, -f * (dv / 2), Y(-2), ha * 2, hb * 2 - dv, gf + 2, parts.white);           // fond du rez-de-chaussée
  obox(B, 0, bv, Y(-2), ha * 2, dv, 2.3, parts.white);                                   // socle
  obox(B, 0, bv, Y(0.3), ha * 2 - 0.4, dv - 0.4, gf - 0.5, parts.dark);                  // vitrages (reflet sombre)
  const np = Math.max(3, Math.round(ha * 2 / 3.6));
  for (let k = 0; k <= np; k++) obox(B, -ha + 0.2 + k * (ha * 2 - 0.4) / np, f * (hb - 0.2), Y(0.3), 0.45, 0.45, gf - 0.5, parts.pink);   // piliers
  obox(B, 0, bv, Y(gf - 0.2), ha * 2 + 0.2, dv + 0.2, 0.35, parts.white);                // toit plat = balcon
  // garde-corps noir du balcon (façade + côtés)
  const rb = f * (hb + 0.05), rh = 1.0;
  obox(B, 0, rb, Y(gf + 0.15 + rh - 0.05), ha * 2, 0.06, 0.06, parts.black);
  obox(B, 0, rb, Y(gf + 0.25), ha * 2, 0.05, 0.05, parts.black);
  for (let a = -ha; a <= ha + 1e-6; a += 0.35) obox(B, a, rb, Y(gf + 0.15), 0.035, 0.035, rh, parts.black);
  // store rayé : pan incliné devant la véranda, lambrequin avec l'inscription
  { const W = 2.2, drop = 0.9, ang = Math.atan2(drop, W), L = ha * 2 + 0.6;
    const g = new THREE.BoxGeometry(L, 0.05, Math.hypot(W, drop)); g.rotateX(ang * (f > 0 ? 1 : -1));
    g.translate(0, Y(gf - 0.35) - drop / 2, f * (hb + W / 2)); g.rotateY(-Math.atan2(B.uz, B.ux)); g.translate(B.cx, 0, B.cz); parts.awning.push(g);
    const v = new THREE.PlaneGeometry(L, 0.55); if (f < 0) v.rotateY(Math.PI);
    v.translate(0, Y(gf - 0.35) - drop - 0.27, f * (hb + W + 0.01)); v.rotateY(-Math.atan2(B.uz, B.ux)); v.translate(B.cx, 0, B.cz); parts.banner.push(v); }
  // étage blanc en retrait sur la gauche (vu du parcours), toit rouge brun à pente unique montant vers la droite
  const wl = ha * 2 * 0.62, side = -f, ac = side * (ha - wl / 2), de = hb * 2 - dv - 0.6;
  const e0 = Y(gf + 0.1), e1 = e0 + Math.max(2.8, h - gf - 0.5), rise = Math.min(3, wl * 0.22);
  obox(B, ac, -f * (hb - de / 2 - 0.1), e0 - 0.2, wl, de, e1 - e0 + 0.2, parts.white);
  { // pointe du mur sous le toit (côté haut) : prisme triangulaire
    const lo = ac - side * wl / 2, hi = ac + side * wl / 2;   // bas à gauche (vu du parcours), haut à droite
    const x0 = Math.min(lo, hi), x1 = Math.max(lo, hi);
    const sh = new THREE.Shape([new THREE.Vector2(x0, 0), new THREE.Vector2(x1, 0), new THREE.Vector2(hi, rise)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: de, bevelEnabled: false }); g.translate(0, e1, f > 0 ? -(hb - 0.1) : hb - 0.1 - de);
    g.rotateY(-Math.atan2(B.uz, B.ux)); g.translate(B.cx, 0, B.cz); parts.white.push(g);
    // toit : plaque inclinée avec débord
    const L = Math.hypot(wl + 1.2, rise * (wl + 1.2) / wl), r = new THREE.BoxGeometry(L, 0.25, de + 1.4);
    r.rotateZ(Math.atan2(rise, wl) * (hi > lo ? 1 : -1)); r.translate(ac, e1 + rise / 2 + 0.15, -f * (hb - 0.1 - de / 2));
    r.rotateY(-Math.atan2(B.uz, B.ux)); r.translate(B.cx, 0, B.cz); parts.roof.push(r);
    // cheminées
    obox(B, lo + side * 0.9, -f * (hb - 1.2), e1, 0.9, 0.9, rise * 0.15 + 2.2, parts.white);
  }
  // fenêtres de l'étage (cadres blancs = le mur), enseigne au pignon
  const fb = -f * (hb - de - 0.1) + f * 0.05;
  for (let k = 0; k < 3; k++) obox(B, ac - side * wl * (0.3 - k * 0.3), fb, e0 + 0.15, wl * 0.2, 0.1, 1.9, parts.dark);
  { const g = new THREE.PlaneGeometry(3.2, 1.0); if (f < 0) g.rotateY(Math.PI);
    g.translate(ac, e1 - 0.6 + rise * 0.3, fb + f * 0.08); g.rotateY(-Math.atan2(B.uz, B.ux)); g.translate(B.cx, 0, B.cz); parts.sign.push(g); }
  // terrasse en bois devant, tables et chaises marron
  const D = 4.5, tb = f * (hb + 2.2 + D / 2);
  obox(B, 0, f * (hb + (2.2 + D) / 2), Y(-1.2), ha * 2 + 1, 2.2 + D, 1.45, parts.wood);
  for (let a = -ha + 1; a <= ha - 0.8; a += 2.4) for (const db of [-1, 1]) {
    const bb = tb + db * 1.2;
    obox(B, a, bb, Y(0.25), 0.8, 0.8, 0.05, parts.dark); obox(B, a, bb, Y(0.25), 0.08, 0.08, 0.72, parts.dark);
    obox(B, a, bb, Y(0.95), 0.8, 0.8, 0.05, parts.dark);
    for (const s of [-1, 1]) { obox(B, a + s * 0.6, bb, Y(0.25), 0.42, 0.42, 0.45, parts.wood); obox(B, a + s * 0.8, bb, Y(0.7), 0.06, 0.42, 0.5, parts.wood); }
  }
}
// cabane en bois de la remontée, sur la pente derrière (« STATION CHALET REYNARD »)
function liftHut(o, ry, parts) {
  const B = { cx: o.x, cz: o.z, ux: Math.cos(ry), uz: Math.sin(ry) };
  obox(B, 0, 0, o.y - 1, 3.2, 2.8, 3.8, parts.wood);
  obox(B, 0, 0, o.y + 2.8, 3.8, 3.4, 0.2, parts.black);
  const g = new THREE.PlaneGeometry(2.6, 0.6); g.translate(0, o.y + 2.35, 1.43); g.rotateY(-ry); g.translate(o.x, 0, o.z); parts.sign2.push(g);
  obox(B, 3.5, 0.5, o.y - 1, 0.35, 0.35, 9, parts.black);   // pylône du téléski
}

export class Landmarks {
  constructor(scene) {
    this.scene = scene; this.mesh = null; this.mask = [];
    const stone = stoneTex();
    this.mats = [
      new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95 }),
      new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0x806a30, roughness: 0.15, metalness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x7a3524, roughness: 0.8, side: THREE.DoubleSide }),   // toit rouge brun
      null, null, null,   // enseigne, store, enseigne de la remontée : créés à la demande (texte)
      new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5, metalness: 0.4 }),   // garde-corps
      new THREE.MeshStandardMaterial({ color: 0xc9a99a, roughness: 0.85 }),                  // piliers rosés
      null,                                                                                  // lambrequin (texte)
      new THREE.MeshStandardMaterial({ map: panelTex(), roughness: 0.8 }),                   // tour du Ventoux
      new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.45, metalness: 0.6 }),  // coupole cuivrée
    ];
  }
  // points [x, z, rayon] où les bâtiments génériques ne doivent pas être dessinés (la tour les remplace)
  maskFor(list, route) {
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540;
    const m = (normalizeLandmarks(list) || []).filter(l => l[2] === 1 || l[2] === 2 || l[5] === 1).map(([lat, lon, , , r]) => [(lon - route.lon0) * kx, -(lat - route.lat0) * kz, (r || 4) + 3]);
    setBuildingPlain(PLAIN_ZONES.map(([la, lo, r]) => [(lo - route.lon0) * kx, -(la - route.lat0) * kz, r]));
    for (const k of KNOWN_BUILDINGS) {
      const pts = k.ring.map(([lo, la]) => [(lo - route.lon0) * kx, -(la - route.lat0) * kz]), B = obb(pts);
      m.push([B.cx, B.cz, Math.max(B.ha, B.hb) + 13]);   // + la terrasse et les annexes collées (réserve au nord-ouest)
    }
    return m;
  }
  buildParkings(route, terrain, kx, kz) {
    if (this.park) { this.scene.remove(this.park); this.park.geometry.dispose(); this.park = null; }
    const pos = [], uv = [];
    for (const ring of KNOWN_PARKINGS) {
      const pts = ring.map(([lo, la]) => new THREE.Vector2((lo - route.lon0) * kx, -(la - route.lat0) * kz));
      if (!route.n || Math.hypot(pts[0].x - route.x[0], pts[0].y - route.z[0]) > 60000) continue;
      let near = Infinity; for (let i = 0; i < route.n; i += 4) near = Math.min(near, Math.hypot(route.x[i] - pts[0].x, route.z[i] - pts[0].y));
      if (near > 400) continue;
      // triangles découpés finement (≤ ~2 m) puis posés sur le sol : le parking suit la pente sans flotter
      const tris = THREE.ShapeUtils.triangulateShape(pts, []);
      const put = (a) => { const h = terrain.sample(a.x, a.y).h; pos.push(a.x, h + 0.07, a.y); uv.push(a.x / 2.5, a.y / 5); };
      const split = (a, b, c, d) => {
        if (d > 0 && Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) > 2.5) {
          const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
          split(a, ab, ca, d - 1); split(ab, b, bc, d - 1); split(ca, bc, c, d - 1); split(ab, bc, ca, d - 1); return;
        }
        put(a); put(c); put(b);
      };
      for (const [i, j, k] of tris) split(pts[i], pts[j], pts[k], 7);
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals(); g.computeBoundingSphere();
    // vu du dessus quel que soit le sens des triangles : normales vers le haut
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    this.parkMat ||= new THREE.MeshStandardMaterial({ map: parkingTex(), roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.park = new THREE.Mesh(g, this.parkMat); this.park.receiveShadow = true; this.scene.add(this.park);
  }
  build(list, route, terrain, shadows) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
    this.count = 0;
    list = normalizeLandmarks(list) || [];
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540;
    const parts = { stone: [], dark: [], white: [], glass: [], red: [], wood: [], roof: [], sign: [], awning: [], sign2: [], black: [], pink: [], banner: [], panel: [], copper: [] };
    let sign = null;
    for (const k of KNOWN_BUILDINGS) {
      const pts = k.ring.map(([lo, la]) => [(lo - route.lon0) * kx, -(la - route.lat0) * kz]), B = obb(pts);
      let near = Infinity, nx = 0, nz = 0;
      for (let i = 0; i < route.n; i += 4) { const d = Math.hypot(route.x[i] - B.cx, route.z[i] - B.cz); if (d < near) { near = d; nx = route.x[i]; nz = route.z[i]; } }
      if (near > 3000) continue;
      // façade principale (terrasse, enseigne) tournée vers le parcours
      const front = (-(nx - B.cx) * B.uz + (nz - B.cz) * B.ux) >= 0 ? 1 : -1;
      let ymin = Infinity; for (const [x, z] of pts) ymin = Math.min(ymin, terrain.sample(x, z).h);
      chalet(B, ymin, k.h, front, parts); sign = k.name; this.count++;
      { const d = Math.max(B.ha, B.hb) + 38, hx = B.cx + front * B.uz * d, hz = B.cz - front * B.ux * d;   // 38 m derrière, sur la pente
        liftHut({ x: hx, y: terrain.sample(hx, hz).h, z: hz }, Math.atan2(B.uz, B.ux), parts); }
    }
    this.buildParkings(route, terrain, kx, kz);
    if (sign && !this.mats[7]) {
      this.mats[7] = new THREE.MeshStandardMaterial({ map: signTex(sign, '#efe3cf', '#5a3a22'), roughness: 0.8 });
      this.mats[8] = new THREE.MeshStandardMaterial({ map: awningTex(), roughness: 0.9, side: THREE.DoubleSide });
      this.mats[9] = new THREE.MeshStandardMaterial({ map: signTex('STATION ' + sign, '#2b3f8f', '#ffffff'), roughness: 0.8 });
      this.mats[12] = new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.9 });
    }
    for (const [lat, lon, kind, hgt, rad, tele, model, mastH] of list) {
      if (model === 'skip') continue;
      if (kind !== 1 && kind !== 2 && kind !== 5 && !tele) continue;   // type 4 (tour quelconque) : le bâtiment BD TOPO suffit, sauf s'il porte une antenne
      const x = (lon - route.lon0) * kx, z = -(lat - route.lat0) * kz;
      let near = false;                                              // seulement autour du parcours (6 km)
      for (let i = 0; i < route.n && !near; i += 20) near = Math.hypot(route.x[i] - x, route.z[i] - z) < 6000;
      if (!near) continue;
      const s = terrain.sample(x, z);
      const r = Math.max(2.5, Math.min(7, rad || 4));
      if (s.d < ROAD_HALF + r * 0.6 && kind !== 5) continue;                      // jamais sur la chaussée
      let ymin = s.h;
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; ymin = Math.min(ymin, terrain.sample(x + Math.cos(a) * r, z + Math.sin(a) * r).h); }
      if (s.h < 0.2 && ymin < -2) continue;                          // en mer : rien
      const face = (lat * 1e5) % TAU;
      const o = { x, y: Math.max(ymin, 0) - 0.3, z, face };
      if (kind === 5) {   // base = haut de la tour (type 4) au même endroit, s'il y en a une
        const t4 = list.find(l => l[2] === 4 && Math.abs(l[0] - lat) < 2e-5 && Math.abs(l[1] - lon) < 2e-5);
        mast(o, t4 ? Math.min(+t4[3] || 0, (hgt || 30) - 5) : 0, Math.max(10, Math.min(150, hgt || 30)), parts); this.count++; continue;
      }
      if (model === 'ventoux') { ventouxTower(o, Math.max(30, hgt) + (s.h - ymin), Math.max(hgt + 20, mastH || 78) + (s.h - ymin), parts); this.count++; continue; }
      if (model === 'dome') { observatory(o, Math.max(8, Math.min(16, hgt || 12)) + (s.h - ymin), parts); this.count++; continue; }
      if (tele) { telecomTower(o, Math.max(3, Math.min(6, (rad || 5) * 0.7)), Math.max(15, Math.min(80, hgt || 30)) + (s.h - ymin), parts); this.count++; continue; }
      if (kind === 1) tower(o, r, Math.max(7, Math.min(20, hgt || 12)) + (s.h - ymin) * 0.5, parts);
      else lighthouse(o, Math.max(9, Math.min(30, hgt || 14)), parts);
      this.count++;
    }
    const groups = ['stone', 'dark', 'white', 'glass', 'red', 'wood', 'roof', 'sign', 'awning', 'sign2', 'black', 'pink', 'banner', 'panel', 'copper'].map(k => parts[k].length ? mergeGeometries(parts[k].map(g => { const n = nonIndexed(g); for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a); return n; })) : null);
    const geos = [], mats = [];
    groups.forEach((g, i) => { if (g) { geos.push(g); mats.push(this.mats[i]); } });
    if (!geos.length) return;
    const geo = mergeGeometries(geos, true);
    this.mesh = new THREE.Mesh(geo, mats);
    this.mesh.castShadow = shadows; this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
  }
}
