// Vraies façades photographiées (photos de rue libres, Panoramax), redressées et recalées toutes seules sur les murs de l'IGN par le
// convertisseur. Un mur = { a: [la, lo], b: [la, lo] (gauche et droite vus de la rue), i: image (adresse, data: ou Blob),
// m: [la, lo] centre du bâtiment, c: couleur moyenne de l'enduit, donnée aussi à ses autres murs (facades.js) }.
// Posées 6 cm devant le mur dessiné par buildings.js, chargées seulement à l'approche ; mur sans photo = façade dessinée, comme avant.
import * as THREE from 'three';

// section « facades » du pack : uint32 LE longueur, JSON [[la, lo, la, lo, la, lo du bâtiment, couleur, taille de l'image]…], puis les images WebP bout à bout
export function lireFacades(u8) {
  try {
    if (!u8?.length) return null;
    const n = new DataView(u8.buffer, u8.byteOffset, 4).getUint32(0, true), L = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n))); let o = 4 + n;
    return L.map(w => { const i = new Blob([u8.subarray(o, o += w[7])], { type: 'image/webp' }); return { a: [w[0], w[1]], b: [w[2], w[3]], m: [w[4], w[5]], c: w[6], i }; });
  } catch (e) { return null; }   // section abîmée : façades dessinées, comme avant
}

const PRES = 260, LOIN = 330;
export class FacadesPhoto {
  constructor(scene) { this.scene = scene; this.L = []; this.t = 0; }
  clear() { for (const m of this.L) this.drop(m); this.L = []; }
  drop(m) { if (m.o) { this.scene.remove(m.o); m.o.geometry.dispose(); m.o.material.map?.dispose(); m.o.material.dispose(); } m.o = null; m.att = false; }
  // haut(x, z) : { bas, haut } du bâtiment dessiné qui porte ce mur, ou null
  setRoute(list, route, haut) {
    this.clear(); this.haut = haut; const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, xz = (p) => [(p[1] - route.lon0) * kx, (route.lat0 - p[0]) * 110540];
    for (const w of Array.isArray(list) ? list : []) { if (!w?.a || !w.b || !w.i) continue; const a = xz(w.a), b = xz(w.b); this.L.push({ a, b, i: w.i, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 }); }
  }
  update(x, z, lum = 1) {
    for (const m of this.L) {
      const d = Math.hypot(m.x - x, m.z - z);
      if (d > LOIN) { if (m.o || m.att) this.drop(m); } else if (d < PRES && !m.o && !m.att) this.pose(m);
      if (m.o) m.o.material.emissiveIntensity = 0.34 * lum;
    }
  }
  pose(m) {
    m.att = true; const im = new Image(), url = typeof m.i === 'string' ? m.i : URL.createObjectURL(m.i), fini = () => { if (url !== m.i) URL.revokeObjectURL(url); };
    im.onload = () => {
      fini(); if (!m.att || m.o) return; const h = this.haut(m.x, m.z); if (!h) return;
      const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
      const { a, b } = m, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, e = 0.06, P = [];
      const A = [a[0] + nx * e, a[1] + nz * e], B = [b[0] + nx * e, b[1] + nz * e];
      P.push(A[0], h.bas, A[1], B[0], h.bas, B[1], B[0], h.haut, B[1], A[0], h.haut, A[1]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      // la photo porte déjà sa lumière : une partie est rendue telle quelle, le reste suit le soleil du simulateur
      m.o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, color: 0xcccccc, emissiveIntensity: 0.34, roughness: 0.95 })); m.o.receiveShadow = true; m.o.name = 'façade photo'; this.scene.add(m.o);
    };
    im.onerror = fini; im.src = url;
  }
}
