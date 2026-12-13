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
const ROOF0 = 6 + FAC_STYLES.reduce((a, k) => a + (NV[k] || 4), 0), FLAT = ROOF0 + ROOF_NAMES.length, NMAT = FLAT + 1;
let MATS = null;
const PLACE = new THREE.DataTexture(new Uint8Array([200, 190, 180, 255]), 1, 1); PLACE.needsUpdate = true;
export function makeBuildingMaterials() {
  const f = facades(), mats = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.MeshStandardMaterial({ map: f[i], roughness: 0.9 }); m.userData.facade = true; mats.push(m); }
  for (const st of FAC_STYLES) for (let n = 0; n < (NV[st] || 4); n++) { const m = new THREE.MeshStandardMaterial({ map: PLACE, roughness: 0.9 }); m.userData = { facade: true, lazy: () => paint(facadePainter(st, n), 300 + FAC0[st] + n) }; mats.push(m); }
  ROOF_NAMES.forEach((rn, i) => { const m = new THREE.MeshStandardMaterial({ map: i === 0 ? roofTiles() : PLACE, roughness: rn === 'metal' ? 0.45 : 0.85, metalness: rn === 'metal' ? 0.4 : 0, side: THREE.DoubleSide }); if (i) m.userData.lazy = () => paint(roofPainter(rn), 500 + i); mats.push(m); });
  mats.push(new THREE.MeshStandardMaterial({ map: flatRoof(), roughness: 0.95, side: THREE.DoubleSide }));
  MATS = mats;
  return mats;
}
// peint la texture d'un matériau la première fois qu'il sert
function ensure(i) { const m = MATS && MATS[i]; if (m && m.userData.lazy) { m.map = m.userData.lazy(); m.userData.lazy = null; } }

function hashi(n) { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return (n ^ (n >>> 16)) >>> 0; }

// emplacements des repères (tours, phares) : le bâtiment générique y est remplacé par le repère
let MASK = [];
export function setBuildingMask(m) { MASK = m || []; }
export function buildBuildings(terrain, list) {
  // un tampon par matériau
  const B = Array.from({ length: NMAT }, () => ({ pos: [], uv: [] }));
  for (const b of list) {
    let pts = b.pts;
    if (pts.length < 3) continue;
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; area += x1 * z2 - x2 * z1; }
    if (area < 0) pts = pts.slice().reverse();   // même sens pour tous : murs tournés vers l'extérieur
    area = Math.abs(area) / 2;
    if (area < 6) continue;
    if (MASK.length) { let mx = 0, mz = 0; for (const [x, z] of pts) { mx += x; mz += z; } mx /= pts.length; mz /= pts.length; if (MASK.some(([x, z, r]) => Math.hypot(x - mx, z - mz) < r)) continue; }
    let ymin = Infinity, ymax = -Infinity, tooClose = false, cx = 0, cz = 0;
    for (const [x, z] of pts) {
      const s = terrain.sample(x, z);
      if (s.d < ROAD_HALF + 1.2) { tooClose = true; break; }
      ymin = Math.min(ymin, s.h); ymax = Math.max(ymax, s.h); cx += x; cz += z;
    }
    if (tooClose || ymin < 0.3) continue;
    cx /= pts.length; cz /= pts.length;
    const hsh = hashi(b.id + 1);
    const hgt = Math.max(3, Math.min(45, b.h || 6));
    const y0 = ymin - 0.8, top = Math.max(ymin + hgt, ymax + 2.6);
    // style : région du bâtiment ; en ville (haut ou très grand) : immeuble
    let style = regionXZ(cx, cz, ymin);
    const big = hgt >= 12 || area > 450;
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
    const W = B[wi];
    let run = (hsh % 7) * 0.37;
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length], L = Math.hypot(x2 - x1, z2 - z1);
      const u0 = run / 3.4, u1 = (run + L) / 3.4, v0 = (y0 - ymin) / 3, v1 = (top - ymin) / 3;
      W.pos.push(x1, y0, z1, x2, top, z2, x2, y0, z2, x1, y0, z1, x1, top, z1, x2, top, z2);
      W.uv.push(u0, 1 - v0, u1, 1 - v1, u1, 1 - v0, u0, 1 - v0, u0, 1 - v1, u1, 1 - v1);
      run += L;
    }
    const ST = STYLES[style] || STYLES.med;
    const house = (b.use === 1 || b.use === 0 || b.use === 6 || b.use === 2) && area < 450 && hgt < 15 && ((hsh >>> 5) % 100) / 100 >= ST.flat;
    const pitched = house || (oldTown && area < 1200 && (hsh >>> 7) % 10 !== 0);   // immeubles anciens : toit à pans, quelques terrasses
    if (pitched) {
      // lauze (schiste) : petites maisons des villages de montagne corses seulement ; tuiles ailleurs en Corse
      const rname = !house ? (style === 'nord' ? 'slate' : 'tile') : ST.roof2 && (hsh >>> 9) % 3 === 0 ? ST.roof2 : (style === 'corse' && ymin > 400 && area < 250 ? 'lauze' : ST.roof);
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
      for (const [a, bb, cc] of tri) for (const k of [a, bb, cc]) { F.pos.push(pts[k][0], top, pts[k][1]); F.uv.push(pts[k][0] / 6, pts[k][1] / 6); }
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
