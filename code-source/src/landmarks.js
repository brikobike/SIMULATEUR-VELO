// Repères remarquables posés à leur vraie place : tours génoises (et autres tours de défense), phares.
// Liste : [lat, lon, type, hauteur m, rayon m] ; type 1 tour, 2 phare, 3 chapelle (déjà dessinée par les bâtiments).
// Tout est fusionné en un seul maillage (quelques appels de dessin) et reste visible de loin, du haut des cols.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './road.js';
import { rng } from './textures.js';

const TAU = Math.PI * 2;

// pierre sèche ocre-gris en assises irrégulières
function stoneTex() {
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

// Corse : seule région où une « tour » est une tour génoise (les anciens packs, avant le convertisseur 1.10,
// marquaient toutes les tours en type 1 : au mont Ventoux, une tour génoise remplaçait l'émetteur)
const CORSE = [41.3, 8.5, 43.1, 9.6];
const inCorse = (lat, lon) => lat >= CORSE[0] && lat <= CORSE[2] && lon >= CORSE[1] && lon <= CORSE[3];
// grands émetteurs connus, pour les packs qui n'ont pas l'antenne (type 5) : [lat, lon, hauteur de la tour, hauteur de l'antenne]
const KNOWN_MASTS = [[44.173758, 5.277782, 44.8, 78]];   // mont Ventoux (BD TOPO)
const near = (a, b, d) => Math.abs(a[0] - b[0]) < d && Math.abs(a[1] - b[1]) < d * 1.4;
// liste corrigée : tours hors Corse en type 4, tours qui portent une antenne marquées « béton » (6e champ = 1)
export function normalizeLandmarks(list) {
  if (!list || !list.length) return list;
  const out = list.map(l => (l[2] === 1 && !inCorse(l[0], l[1]) ? [l[0], l[1], 4, l[3], l[4]] : l.slice()));
  for (const [la, lo, th, mh] of KNOWN_MASTS) {
    const t = out.find(l => l[2] === 4 && near(l, [la, lo], 6e-4));
    if (!t) continue;   // l'émetteur n'est pas dans ce pack (parcours ailleurs)
    if (!out.some(l => l[2] === 5 && near(l, [la, lo], 6e-4))) { t[3] = Math.max(+t[3] || 0, th); out.push([t[0], t[1], 5, mh, 1.5]); }
  }
  for (const l of out) if (l[2] === 4 && out.some(m => m[2] === 5 && near(m, l, 2e-5))) l[5] = 1;
  return out;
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
    ];
  }
  // points [x, z, rayon] où les bâtiments génériques ne doivent pas être dessinés (la tour les remplace)
  maskFor(list, route) {
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540;
    return (normalizeLandmarks(list) || []).filter(l => l[2] === 1 || l[2] === 2 || l[5] === 1).map(([lat, lon, , , r]) => [(lon - route.lon0) * kx, -(lat - route.lat0) * kz, (r || 4) + 3]);
  }
  build(list, route, terrain, shadows) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
    this.count = 0;
    list = normalizeLandmarks(list);
    if (!list || !list.length) return;
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540;
    const parts = { stone: [], dark: [], white: [], glass: [], red: [] };
    for (const [lat, lon, kind, hgt, rad, tele] of list) {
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
      if (tele) { telecomTower(o, Math.max(3, Math.min(6, (rad || 5) * 0.7)), Math.max(15, Math.min(80, hgt || 30)) + (s.h - ymin), parts); this.count++; continue; }
      if (kind === 1) tower(o, r, Math.max(7, Math.min(20, hgt || 12)) + (s.h - ymin) * 0.5, parts);
      else lighthouse(o, Math.max(9, Math.min(30, hgt || 14)), parts);
      this.count++;
    }
    const groups = ['stone', 'dark', 'white', 'glass', 'red'].map(k => parts[k].length ? mergeGeometries(parts[k].map(g => { const n = nonIndexed(g); for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a); return n; })) : null);
    const geos = [], mats = [];
    groups.forEach((g, i) => { if (g) { geos.push(g); mats.push(this.mats[i]); } });
    if (!geos.length) return;
    const geo = mergeGeometries(geos, true);
    this.mesh = new THREE.Mesh(geo, mats);
    this.mesh.castShadow = shadows; this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
  }
}
