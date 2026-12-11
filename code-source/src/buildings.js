// Bâtiments réels (emprises BD TOPO) extrudés, posés sur le relief.
// Façades enduites avec fenêtres et volets (une fenêtre par travée de 3,4 m et par étage de 3 m),
// toits de tuiles à quatre pans pour les maisons, toits plats gravillonnés pour les grands bâtiments.
import * as THREE from 'three';
import { ROAD_HALF } from './road.js';
import { facades, roofTiles, flatRoof } from './textures.js';

const NF = 6; // nombre de façades différentes

export function makeBuildingMaterials() {
  const f = facades(), mats = f.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
  mats.push(new THREE.MeshStandardMaterial({ map: roofTiles(), roughness: 0.8, side: THREE.DoubleSide }));   // NF : tuiles
  mats.push(new THREE.MeshStandardMaterial({ map: flatRoof(), roughness: 0.95, side: THREE.DoubleSide }));   // NF+1 : toit plat
  return mats;
}

function hashi(n) { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return (n ^ (n >>> 16)) >>> 0; }

// emplacements des repères (tours, phares) : le bâtiment générique y est remplacé par le repère
let MASK = [];
export function setBuildingMask(m) { MASK = m || []; }
export function buildBuildings(terrain, list) {
  // un tampon par matériau
  const B = Array.from({ length: NF + 2 }, () => ({ pos: [], uv: [] }));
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
    const W = B[b.use === 4 ? 3 : hsh % NF];
    let run = (hsh % 7) * 0.37;
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length], L = Math.hypot(x2 - x1, z2 - z1);
      const u0 = run / 3.4, u1 = (run + L) / 3.4, v0 = (y0 - ymin) / 3, v1 = (top - ymin) / 3;
      W.pos.push(x1, y0, z1, x2, top, z2, x2, y0, z2, x1, y0, z1, x1, top, z1, x2, top, z2);
      W.uv.push(u0, 1 - v0, u1, 1 - v1, u1, 1 - v0, u0, 1 - v0, u0, 1 - v1, u1, 1 - v1);
      run += L;
    }
    const house = (b.use === 1 || b.use === 0 || b.use === 6 || b.use === 2) && area < 450 && hgt < 15;
    if (house) {
      const R = B[NF], rh = Math.min(3, Math.sqrt(area) * 0.22);
      for (let i = 0; i < pts.length; i++) {
        const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
        const ex = x2 - x1, ez = z2 - z1, L = Math.hypot(ex, ez) || 1;
        // coordonnées de texture : le long de la rive, et selon la pente
        const ux = ex / L, uz = ez / L, along = (cx - x1) * ux + (cz - z1) * uz;
        const dist = Math.hypot(cx - x1 - ux * along, cz - z1 - uz * along), slope = Math.hypot(dist, rh);
        R.pos.push(x1, top, z1, cx, top + rh, cz, x2, top, z2);
        R.uv.push(0, 0, along / 1.6, slope / 1.6, L / 1.6, 0);
      }
    } else {
      const F = B[NF + 1];
      const tri = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const [a, bb, cc] of tri) for (const k of [a, bb, cc]) { F.pos.push(pts[k][0], top, pts[k][1]); F.uv.push(pts[k][0] / 6, pts[k][1] / 6); }
    }
  }
  const pos = [], uv = [], g = new THREE.BufferGeometry();
  let start = 0;
  B.forEach((buf, m) => {
    if (!buf.pos.length) return;
    for (const v of buf.pos) pos.push(v); for (const v of buf.uv) uv.push(v);
    const n = buf.pos.length / 3; g.addGroup(start, n, m); start += n;
  });
  if (!pos.length) return null;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
