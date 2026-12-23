// Bâtiments réels (emprises BD TOPO / OSM) extrudés, posés sur le relief.
// Style selon la région (regions.js) : pierre corse, chalets, briques et ardoises du Nord, bois scandinave,
// maisons chinoises, etc. ; immeubles en ville (bâtiments hauts ou très grands).
// Une fenêtre par travée de 3,4 m et par étage de 3 m ; toits à quatre pans (pente et débord selon la région) ou plats.
import * as THREE from 'three';
import { ROAD_HALF } from './road.js';
import { facades, roofTiles, flatRoof } from './textures.js';
import { regionXZ } from './regions.js';
import { STYLES, facadePainter, roofPainter, paint } from './housetex.js';

// emplacement des matériaux : façades méditerranéennes d'origine (6), puis 4 façades par style, puis les toits, puis le toit plat
const FAC_STYLES = ['corse', 'alpes', 'nord', 'scandi', 'chine', 'afrique', 'inde', 'usa', 'austral', 'ville', 'vieux'];
const ROOF_NAMES = ['tile', 'slate', 'lauze', 'shingle', 'chinatile', 'metal', 'thatch', 'asphalt'];
const NV = { vieux: 6 }, FAC0 = {}; { let o = 6; for (const k of FAC_STYLES) { FAC0[k] = o; o += NV[k] || 4; } }
const ROOF0 = 6 + FAC_STYLES.reduce((a, k) => a + (NV[k] || 4), 0), FLAT = ROOF0 + ROOF_NAMES.length, PLAIN = FLAT + 1, NMAT = FLAT + 2;
let MATS = null;
const PLACE = new THREE.DataTexture(new Uint8Array([200, 190, 180, 255]), 1, 1); PLACE.needsUpdate = true;
export function makeBuildingMaterials() {
  const f = facades(), mats = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.MeshStandardMaterial({ map: f[i], roughness: 0.9 }); m.userData.facade = true; mats.push(m); }
  for (const st of FAC_STYLES) for (let n = 0; n < (NV[st] || 4); n++) { const m = new THREE.MeshStandardMaterial({ map: PLACE, roughness: 0.9 }); m.userData = { facade: true, lazy: () => paint(facadePainter(st, n), 300 + FAC0[st] + n) }; mats.push(m); }
  ROOF_NAMES.forEach((rn, i) => { const m = new THREE.MeshStandardMaterial({ map: i === 0 ? roofTiles() : PLACE, roughness: rn === 'metal' ? 0.45 : 0.85, metalness: rn === 'metal' ? 0.4 : 0, side: THREE.DoubleSide }); if (i) m.userData.lazy = () => paint(roofPainter(rn), 500 + i); mats.push(m); });
  mats.push(new THREE.MeshStandardMaterial({ map: flatRoof(), roughness: 0.95, side: THREE.DoubleSide }));
  mats.push(new THREE.MeshStandardMaterial({ map: plainFacade(), roughness: 0.85 }));
  MATS = mats;
  return mats;
}
// peint la texture d'un matériau la première fois qu'il sert
function ensure(i) { const m = MATS && MATS[i]; if (m && m.userData.lazy) { m.map = m.userData.lazy(); m.userData.lazy = null; } }

function hashi(n) { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return (n ^ (n >>> 16)) >>> 0; }

// emplacements des repères (tours, phares) : le bâtiment générique y est remplacé par le repère
let MASK = [];
export function setBuildingMask(m) { MASK = m || []; }
// zones « techniques » (sommet du Ventoux : station météo, bâtiments de l'émetteur) : bâtiments bas en béton blanc,
// toit plat, petites fenêtres, au lieu des immeubles d'habitation génériques. [[x, z, rayon], …]
let PLAINZ = [];
export function setBuildingPlain(z) { PLAINZ = z || []; }
function plainFacade() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,85,80' : '255,255,255'},${0.04 + Math.random() * 0.06})`; g.fillRect(Math.random() * S, Math.random() * S, 3, 3); }
  g.fillStyle = 'rgba(120,115,105,0.35)'; g.fillRect(0, S - 6, S, 6); g.fillRect(S - 3, 0, 3, S);   // joints des panneaux
  g.fillStyle = '#3a3f44'; g.fillRect(100, 80, 56, 56); g.strokeStyle = '#cfcac0'; g.lineWidth = 5; g.strokeRect(100, 80, 56, 56);
  const gr = g.createLinearGradient(0, S * 0.8, 0, S); gr.addColorStop(0, 'rgba(70,60,50,0)'); gr.addColorStop(1, 'rgba(70,60,50,.18)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// Patrick (10.75) : sur les parcours convertis, pas de longues barres d'immeubles mais des maisons individuelles
// et des petits bâtiments de 2-3 étages, de styles et couleurs variés (Cap Corse intégré : hauteurs IGN réelles)
let SMALL = false;
export function setBuildingSmall(v) { SMALL = !!v && !new URLSearchParams(location.search).has('realh'); }
// nettoie une emprise : points en double (arrondis du pack, point de fermeture) et pointes aller-retour
function cleanRing(pts) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.35) out.push(p); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.35) out.pop();
  for (let k = 0; k < out.length && out.length > 3; ) {   // a-b-a : pointe de largeur nulle
    const a = out[(k + out.length - 1) % out.length], c = out[(k + 1) % out.length];
    if (Math.hypot(a[0] - c[0], a[1] - c[1]) < 0.35) { out.splice(k, 1); } else k++;
  }
  return out;
}
const OLD_WALLS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldwalls');   // essais : façades d'avant la 11.26
const WALL_V = 1 - 40 / 256;   // hauteur de la texture de façade où il n'y a que l'enduit (sous la fenêtre)
export function buildBuildings(terrain, list) {
  // un tampon par matériau
  const B = Array.from({ length: NMAT }, () => ({ pos: [], uv: [] }));
  for (const b of list) {
    let pts = cleanRing(b.pts);
    if (pts.length < 3) continue;
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; area += x1 * z2 - x2 * z1; }
    if (area < 0) pts = pts.slice().reverse();   // même sens pour tous : murs tournés vers l'extérieur
    area = Math.abs(area) / 2;
    if (area < 6) continue;
    if (MASK.length) { let mx = 0, mz = 0; for (const [x, z] of pts) { mx += x; mz += z; } mx /= pts.length; mz /= pts.length; if (MASK.some(([x, z, r, a, L, W]) => { const u = mx - x, v = mz - z; return Math.hypot(u, v) < r || (L && Math.abs(u * Math.cos(a) + v * Math.sin(a)) < L * 0.45 && Math.abs(v * Math.cos(a) - u * Math.sin(a)) < W * 0.45); })) continue; }
    let ymin = Infinity, ymax = -Infinity, tooClose = false, cx = 0, cz = 0;
    for (const [x, z] of pts) {
      const s = terrain.sample(x, z);
      if (s.d < ROAD_HALF + 1.2) { tooClose = true; break; }
      ymin = Math.min(ymin, s.h); ymax = Math.max(ymax, s.h); cx += x; cz += z;
    }
    if (!tooClose && !OLD_WALLS) for (let i = 0; i < pts.length; i++) {   // milieux des murs : le sol monte parfois entre deux coins
      const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
      if (Math.hypot(x2 - x1, z2 - z1) > 6) { const h = terrain.sample((x1 + x2) / 2, (z1 + z2) / 2).h; ymin = Math.min(ymin, h); ymax = Math.max(ymax, h); }
    }
    if (tooClose || ymin < 0.3) continue;
    cx /= pts.length; cz /= pts.length;
    const hsh = hashi(b.id + 1);
    let hgt = Math.max(3, Math.min(45, b.h || 6));
    const plain = PLAINZ.some(([x, z, r]) => Math.hypot(x - cx, z - cz) < r);
    if (plain) hgt = Math.min(hgt, 6.5);
    const smallOn = !plain && SMALL && b.use !== 4 && b.use !== 3;
    let villa = false;
    if (smallOn) {
      villa = area < 220;                                                        // maison individuelle : 1 ou 2 niveaux
      hgt = villa ? (b.h > 0 && b.h < 4.6 ? 3.4 : (hsh >>> 11) % 3 ? 6.2 : 3.4) : Math.min(hgt, (hsh >>> 11) % 3 ? 9.4 : 6.4);   // sinon 2 ou 3 étages au plus ; hauteur IGN < 4,6 m = un seul niveau (cabanes, abris)
    }
    // 11.30 (Patrick, Ventoux km 16 : la cabane de 3,9 m paraissait une grande maison à étage) : un bâtiment d'un seul
    // niveau sur une pente s'encastre dans le talus (comme en vrai) au lieu de dépasser de 2,6 m le point le plus haut.
    const low = !OLD_WALLS && villa && hgt <= 3.4;
    const y0 = ymin - 0.8, top = plain ? Math.max(ymin + hgt, (ymin + ymax) / 2 + 3.5) : low ? Math.max(ymin + hgt, ymax + 0.9, (ymin + ymax) / 2 + 3) : Math.max(ymin + hgt, ymax + 2.6);   // zone technique : à mi-pente (le haut s'enfonce dans le talus)
    // style : région du bâtiment ; en ville (haut ou très grand) : immeuble
    let style = regionXZ(cx, cz, ymin);
    const big = !villa && (hgt >= 12 || area > 450 || (smallOn && hgt > 7));
    // vieux centres (Corse, Méditerranée) : immeubles anciens de 3 à 8 étages, pas des tours modernes.
    // La hauteur vient de l'IGN (BD TOPO) ; seuls les très hauts ou très grands bâtiments gardent l'allure moderne.
    const euro = style === 'corse' || style === 'med' || style === 'nord' || style === 'alpes';
    const oldTown = big && euro && b.use !== 4 && hgt < 30 && area < 1600;
    let wi;
    if (oldTown && (style === 'corse' || style === 'med')) wi = (hsh >>> 4) % 10 < 7 ? FAC0.vieux + (hsh % 6) : hsh % 6;
    else if (oldTown) wi = FAC0[style] + (hsh % 4);
    else if (big && b.use !== 4) wi = FAC0.ville + (hsh % 4);
    else if (style === 'med' || (style === 'corse' && (hsh >>> 3) % 2)) wi = b.use === 4 ? 3 : hsh % 6;
    else wi = FAC0[style] + (hsh % 4);
    // 11.31 (Patrick, Ventoux km 16 : « maison crépie à tuiles rouges », fausse) : petite construction d'un seul niveau
    // en montagne (> 1 000 m) = cabane en pierres sèches, toit de lauzes
    const hut = low && ymin > 1000;
    if (hut) wi = FAC0.corse + 1;
    // façades possibles pour découper une longue barre en « maisons » mitoyennes de couleurs différentes
    const mixF = style === 'med' || style === 'corse' ? [0, 1, 2, 4, 5, FAC0.vieux, FAC0.vieux + 1, FAC0.vieux + 2, FAC0.vieux + 3, FAC0.vieux + 4, FAC0.vieux + 5]
      : [0, 1, 2, 4, 5, FAC0[style], FAC0[style] + 1, FAC0[style] + 2, FAC0[style] + 3];
    let run = (hsh % 7) * 0.37, seg = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length], L = Math.hypot(x2 - x1, z2 - z1);
      const n = smallOn && !villa && L > 14 ? Math.round(L / 10) : 1;
      for (let j = 0; j < n; j++) {
        const fa = j / n, fb = (j + 1) / n, ax = x1 + (x2 - x1) * fa, az = z1 + (z2 - z1) * fa, bx = x1 + (x2 - x1) * fb, bz = z1 + (z2 - z1) * fb, l = L / n;
        const W = B[plain ? PLAIN : n > 1 ? mixF[hashi(b.id * 131 + seg) % mixF.length] : wi]; seg++;
        const u0 = run / 3.4, u1 = (run + l) / 3.4;
        if (plain || OLD_WALLS) {
          const v0 = (y0 - ymin) / 3, v1 = (top - ymin) / 3;
          W.pos.push(ax, y0, az, bx, top, bz, bx, y0, bz, ax, y0, az, ax, top, az, bx, top, bz);
          W.uv.push(u0, 1 - v0, u1, 1 - v1, u1, 1 - v0, u0, 1 - v0, u0, 1 - v1, u1, 1 - v1);
        } else {
          // 11.26 (Patrick : « les maisons ont les fenêtres dans la terre ») : les étages partaient du point le plus bas
          // du bâtiment ; sur un terrain en pente, le rez-de-chaussée du côté haut était enterré. Maintenant chaque mur
          // regarde le sol à ses pieds : sous la première rangée de fenêtres hors de terre, un soubassement uni
          // (même enduit, sans fenêtre). Les étages restent alignés d'un mur à l'autre (pas de 3 m depuis le haut du terrain).
          const gw = Math.max(terrain.sample(ax, az).h, terrain.sample(bx, bz).h, terrain.sample((ax + bx) / 2, (az + bz) / 2).h);
          let oW = Math.min(top - 2.4, ymax - 3 * Math.floor(Math.max(0, ymax - gw + 0.75) / 3));
          if (low) oW = top - gw < 2.3 ? top : Math.max(gw - 0.15, top - 2.6);   // un seul niveau : fenêtres au ras du sol, mur plein côté talus
          const ref = low ? oW : ymax, v1 = (top - ref) / 3, vo = (oW - ref) / 3;
          if (oW > y0 + 0.05) {
            W.pos.push(ax, y0, az, bx, oW, bz, bx, y0, bz, ax, y0, az, ax, oW, az, bx, oW, bz);
            W.uv.push(u0, WALL_V, u1, WALL_V, u1, WALL_V, u0, WALL_V, u0, WALL_V, u1, WALL_V);
          }
          const yb = Math.max(y0, oW);
          if (top > yb + 0.05) W.pos.push(ax, yb, az, bx, top, bz, bx, yb, bz, ax, yb, az, ax, top, az, bx, top, bz);
          if (top > yb + 0.05) W.uv.push(u0, 1 - vo, u1, 1 - v1, u1, 1 - vo, u0, 1 - vo, u0, 1 - v1, u1, 1 - v1);
        }
        run += l;
      }
    }
    const ST = STYLES[style] || STYLES.med;
    const house = villa || (b.use === 1 || b.use === 0 || b.use === 6 || b.use === 2) && area < 450 && hgt < 15 && ((hsh >>> 5) % 100) / 100 >= ST.flat;
    const pitched = !plain && (house || ((oldTown || (smallOn && big)) && area < 1200 && (hsh >>> 7) % 10 !== 0));   // immeubles anciens : toit à pans, quelques terrasses
    if (pitched) {
      // lauze (schiste) : petites maisons des villages de montagne corses seulement ; tuiles ailleurs en Corse
      const rname = hut ? 'lauze' : !house ? (style === 'nord' ? 'slate' : 'tile') : ST.roof2 && (hsh >>> 9) % 3 === 0 ? ST.roof2 : (style === 'corse' && ymin > 400 && area < 250 ? 'lauze' : ST.roof);
      const R = B[ROOF0 + ROOF_NAMES.indexOf(rname)], rh = house ? Math.min(style === 'nord' || style === 'scandi' ? 5 : 3.2, Math.sqrt(area) * ST.pitch) : Math.min(style === 'nord' ? 4 : 2.4, Math.sqrt(area) * (style === 'nord' ? 0.2 : 0.11));
      // débord du toit : rives repoussées vers l'extérieur et un peu plus bas
      const rp = pts.map(([x, z]) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1; return [x + dx / d * ST.over, z + dz / d * ST.over]; });
      const ey = top - ST.over * rh / Math.max(2, Math.sqrt(area) * 0.5);
      for (let i = 0; i < rp.length; i++) {
        const [x1, z1] = rp[i], [x2, z2] = rp[(i + 1) % rp.length];
        const ex = x2 - x1, ez = z2 - z1, L = Math.hypot(ex, ez) || 1;
        // coordonnées de texture : le long de la rive, et selon la pente
        const ux = ex / L, uz = ez / L, along = (cx - x1) * ux + (cz - z1) * uz;
        const dist = Math.hypot(cx - x1 - ux * along, cz - z1 - uz * along), slope = Math.hypot(dist, rh);
        R.pos.push(x1, ey, z1, cx, top + rh, cz, x2, ey, z2);
        R.uv.push(0, 0, along / 1.6, slope / 1.6, L / 1.6, 0);
      }
    } else {
      const F = B[FLAT];
      const tri = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
      if (tri.length) for (const [a, bb, cc] of tri) for (const k of [a, bb, cc]) { F.pos.push(pts[k][0], top, pts[k][1]); F.uv.push(pts[k][0] / 6, pts[k][1] / 6); }
      else for (let i = 0; i < pts.length; i++) { const p1 = pts[i], p2 = pts[(i + 1) % pts.length]; F.pos.push(cx, top, cz, p2[0], top, p2[1], p1[0], top, p1[1]); F.uv.push(cx / 6, cz / 6, p2[0] / 6, p2[1] / 6, p1[0] / 6, p1[1] / 6); }   // emprise tordue : toit en éventail
    }
  }
  const pos = [], uv = [], g = new THREE.BufferGeometry();
  let start = 0;
  B.forEach((buf, m) => {
    if (!buf.pos.length) return;
    ensure(m);
    for (const v of buf.pos) pos.push(v); for (const v of buf.uv) uv.push(v);
    const n = buf.pos.length / 3; g.addGroup(start, n, m); start += n;
  });
  if (!pos.length) return null;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
