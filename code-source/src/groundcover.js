// Couvert végétal au sol autour du cycliste : touffes d'herbe sèche, cistes en fleurs, cailloux.
// Généré par cases de 32 m, seulement près de la caméra (la quantité dépend du réglage de qualité).
import * as THREE from 'three';
import { dUnBloc, avance } from './etale.js';
import { inRock } from './calanques.js';
import { inRue } from './rue.js';
import { ROAD_HALF } from './road.js';
import { inCamp } from './camps.js';
import { edgeCover } from './gravel.js';
import { sideRoadClear } from './roads.js';
import { bareRock, buildingDist } from './terrain.js';
import { grassTuft, flowerTuft } from './textures.js';
import { seasonize } from './season.js';
import { leafLight } from './leaflight.js';
import { VOLUME, geometrie, matiereVolume, enVolume, ombre } from './arbres.js';

const CELL = 32;
function quads(w, h, planes, round = false) {
  const pos = [], uv = [], nor = [];
  for (let p = 0; p < planes; p++) {
    const a = p / planes * Math.PI, cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2;
    const P = [[-cx, 0, -cz, 0, 0], [cx, 0, cz, 1, 0], [cx, h, cz, 1, 1], [-cx, h, -cz, 0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { pos.push(P[k][0], P[k][1], P[k][2]); uv.push(P[k][3], P[k][4]);
      if (round) { const nx = P[k][0], ny = P[k][1] - h * 0.35, nz = P[k][2], l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l * 0.8, ny / l * 0.8 + 0.45, nz / l * 0.8); }   // buisson : normales en boule (côté ombre plus sombre, plus de relief)
      else nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
function rockGeo() {
  const g = new THREE.DodecahedronGeometry(0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.75 + 0.5 * Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7)); p.setXYZ(i, x * k, y * k * 0.6, z * k); }
  g.computeVertexNormals(); return g;
}

export class GroundCover {
  constructor(scene, shrubTex) {
    this.scene = scene; this.cells = new Map();
    this.geos = [quads(1.2, 0.6, 2), quads(1.5, 0.75, 2), rockGeo(), quads(2.2, 2.2, 3, true)];
    this.mats = [
      new THREE.MeshStandardMaterial({ map: grassTuft(), alphaTest: 0.4, roughness: 1 }),
      new THREE.MeshStandardMaterial({ map: flowerTuft(), alphaTest: 0.4, roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95 }),
      VOLUME ? matiereVolume() : new THREE.MeshStandardMaterial({ map: shrubTex, alphaTest: 0.45, roughness: 0.95 }),
    ];
    ['grass', 'flower', 'rock', 'bush'].forEach((k, i) => { seasonize(this.mats[i], k, VOLUME && k === 'bush' ? 2.2 : 0); if (k !== 'rock') leafLight(this.mats[i]); });
    if (VOLUME) { const g = this.geos[3] = geometrie(2), a = g.attributes.aP, f = 0.73; g.scale(f, f, f); for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) * f); enVolume(this.mats[3], false); this.prof = enVolume(ombre(), false); }   // buissons en volume, eux aussi
  }
  setAA(aa) { for (const m of [this.mats[0], this.mats[1], this.mats[3]]) { m.alphaToCoverage = aa; m.needsUpdate = true; } }
  clear() { this.job = null; for (const c of this.cells.values()) this.drop(c); this.cells.clear(); }
  drop(c) { for (const m of c) { this.scene.remove(m); m.dispose(); } }
  build(...a) { return dUnBloc(this.buildG(...a)); }
  *buildG(terrain, ci, cj, density) {
    const out = [[], [], [], []], col = new THREE.Color();
    let seed = (ci * 73856093) ^ (cj * 19349663);
    const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967295; };
    const tries = Math.floor(CELL * CELL / 3 * density), dist = buildingDist(terrain, ci * CELL, cj * CELL, CELL);
    // points de la route sur un pont, dans cette case : rien ne pousse sur le trottoir ni dans le parapet
    const R = terrain.r, sur = []; for (const b of R?.bridges || []) for (let i = Math.max(0, Math.floor((b.s0 - 3) / R.step)); i <= Math.min(R.n - 1, Math.ceil((b.s1 + 3) / R.step)); i++) if (Math.abs(R.x[i] - (ci + 0.5) * CELL) < CELL / 2 + 8 && Math.abs(R.z[i] - (cj + 0.5) * CELL) < CELL / 2 + 8) sur.push(R.x[i], R.z[i]);
    const V = R?.trottoirs?.coeurs?.((ci + 0.5) * CELL, (cj + 0.5) * CELL, CELL / 2) || [];   // plein centre d'une grande ville : ni herbes ni cailloux au pied des immeubles
    const surPont = (x, z) => { for (let i = 0; i < sur.length; i += 2) if (Math.hypot(sur[i] - x, sur[i + 1] - z) < ROAD_HALF + 3.4) return true; return false; };
    for (let k = 0; k < tries; k++) {
      if (k % 32 === 0) yield;
      const x = (ci + rnd()) * CELL, z = (cj + rnd()) * CELL;
      terrain.wantCol = terrain.real ? col : null;
      const s = terrain.sample(x, z); terrain.wantCol = null; if (inRock(x, z) || inRue(x, z) || inCamp(x, z)) continue;
      if (s.d < ROAD_HALF + 1.0 || (s.d < ROAD_HALF + 4 && R?.trottoirs?.sol(x, z, 0.3) != null) || s.h < 1.2 || (terrain.shore && terrain.shore.w > 0.2) || sideRoadClear(x, z) < 0.6 || (s.d < ROAD_HALF + 3 && surPont(x, z))) continue;
      const vi = V.length && R.trottoirs.mineral(V, x, z); if (vi && s.d < 24) continue;
      let green = 0.5, lum = 0.2;
      if (terrain.real) { green = col.g - Math.max(col.r, col.b); lum = col.r + col.g + col.b; }
      const veg = terrain.veg || 0;
      const t = rnd();
      let kind = -1;
      if (veg >= 1 && veg <= 3) { if (t < 0.3) kind = 0; else if (t < 0.36) kind = 3; else if (t < 0.4) kind = 2; }   // sous-bois
      else if (veg === 5) { if (t < 0.22) kind = 3; else if (t < 0.6) kind = 0; else if (t < 0.66) kind = 1; else if (t < 0.7) kind = 2; } // maquis
      else if (veg === 0 && terrain.real && bareRock(col.r, col.g, col.b)) { if (t < 0.28) kind = 2; }   // roche nue : cailloux seulement
      else if (lum > 0.32) { if (t < 0.2) kind = 2; else if (t < 0.5) kind = 0; else if (t < 0.53) kind = 3; }         // zones claires : rocaille
      else { if (t < 0.7) kind = 0; else if (t < 0.77) kind = green > 0 ? 1 : 0; else if (t < 0.85) kind = 3; else if (t < 0.89) kind = 2; }
      const dry = R?.dry || 0;   // région sèche : herbe rare, cailloux
      if (dry && kind >= 0 && kind !== 2 && rnd() < dry * (kind === 3 ? 0.9 : 0.8)) kind = rnd() < 0.3 ? 2 : -1;
      if (kind < 0 || (vi && kind === 2)) continue;
      const sc = kind === 2 ? 0.25 + rnd() * rnd() * 1.4 : kind === 3 ? 0.45 + rnd() * 0.7 : 0.45 + rnd() * 0.7;
      const rot = rnd() * 6.28; if (dist(x, z) < (kind === 3 ? 1.1 * sc + 0.5 : 0.3)) continue;   // rien dans les maisons
      out[kind].push(x, s.h - (kind === 2 ? sc * 0.15 : 0.08), z, sc, rot);
    }
    yield;
    // pistes : herbes et cailloux jusqu'au bord, posés sur le talus (y = de l'altitude de la route au sol)
    if (R?.offroad || R?.mont) edgeCover(R, terrain.fine.near((ci + 0.5) * CELL, (cj + 0.5) * CELL, 1), ci * CELL, cj * CELL, CELL, density, rnd, (kind, x, e, z, sc, rot, down) => {
      if (inRock(x, z) || inRue(x, z) || sideRoadClear(x, z) < 0.6 || dist(x, z) < 0.3) return;
      const s = terrain.sample(x, z); if (s.h < 0.6) return;
      const y = e + 0.05 + (Math.min(e + 0.6, s.h) - e - 0.05) * Math.min(1, down * 0.95); out[kind].push(x, y - (kind === 2 ? sc * 0.15 : 0.05), z, sc, rot);
    });
    yield;
    const meshes = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    out.forEach((L, kind) => {
      const n = L.length / 5; if (!n) return;
      const im = new THREE.InstancedMesh(this.geos[kind], this.mats[kind], n);
      for (let k = 0; k < n; k++) {
        v.set(L[k * 5], L[k * 5 + 1], L[k * 5 + 2]); const s = L[k * 5 + 3]; S.set(s, s * (kind === 2 ? 1 : 0.8 + (k % 4) * 0.12), s);
        q.setFromAxisAngle(up, L[k * 5 + 4]); im.setMatrixAt(k, m.compose(v, q, S));
        const b = (kind === 0 ? 0.5 : kind === 3 ? 0.55 : 0.7) + (k % 7) * 0.05;
        if (kind === 3) im.setColorAt(k, c.setRGB(b * (0.82 + (k % 3) * 0.06), b, b * 0.78));   // maquis : vert plus profond, teintes variées
        else im.setColorAt(k, c.setRGB(b * (kind === 0 ? 0.92 : 1), b, b * 0.9));
      }
      im.receiveShadow = true; im.castShadow = kind >= 2; if (kind === 3 && this.prof) im.customDepthMaterial = this.prof; im.computeBoundingSphere();
      this.scene.add(im); meshes.push(im);
    });
    return meshes;
  }
  update(terrain, x, z, radius, density, budget = 2, fin = 0) {   // fin : heure limite, travail étalé sur plusieurs images ; sinon « budget » cases d'un bloc
    if (radius <= 0) { if (this.cells.size) this.clear(); return; }
    const keep = new Set(), want = [];
    const r = Math.ceil(radius / CELL);
    const ci0 = Math.floor(x / CELL), cj0 = Math.floor(z / CELL);
    for (let i = ci0 - r; i <= ci0 + r; i++) for (let j = cj0 - r; j <= cj0 + r; j++) {
      const d = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z);
      if (d > radius) continue;
      const k = i + ',' + j; keep.add(k);
      if (!this.cells.has(k)) want.push([d, i, j, k]);
    }
    want.sort((a, b) => a[0] - b[0]);
    if (fin) {
      budget = 0;
      if (this.job && !keep.has(this.job.k)) this.job = null;
      while (this.job || want.length) {
        if (!this.job) { const w = want.find(w => !this.cells.has(w[3])); if (!w) break; this.job = { k: w[3], g: this.buildG(terrain, w[1], w[2], density) }; }
        const r = avance(this.job.g, fin); if (!r) break;
        if (this.cells.has(this.job.k)) this.drop(this.cells.get(this.job.k));
        this.cells.set(this.job.k, r.v); this.job = null; budget++; if (performance.now() >= fin) break;
      }
    } else for (const [, i, j, k] of want.slice(0, budget)) this.cells.set(k, this.build(terrain, i, j, density));
    for (const [k, c] of this.cells) if (!keep.has(k)) { this.drop(c); this.cells.delete(k); }
    return want.length - Math.min(budget, want.length);
  }
}
