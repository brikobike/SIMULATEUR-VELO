// Route (ruban d'asphalte) construite par tronçons le long du parcours
import * as THREE from 'three';
import { asphalt, gravel, trackTex } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// balise de bord de route (blanche à bande noire et catadioptre orange)
function baliseGeo() {
  const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const body = paint(new THREE.CylinderGeometry(0.055, 0.07, 1.0, 8).translate(0, 0.5, 0), 0xf0efe9);
  const band = paint(new THREE.CylinderGeometry(0.058, 0.06, 0.25, 8).translate(0, 0.78, 0), 0x151515);
  const refl = paint(new THREE.BoxGeometry(0.05, 0.1, 0.13).translate(0, 0.78, 0), 0xff8a1c);
  return mergeGeometries([body, band, refl]);
}
const BALISE = baliseGeo(), BALISE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });

export const ROAD_HALF = 3.2;   // demi-largeur de chaussée (m)
const SHOULDER = 0.9;
// largeur par défaut des pistes (m) : gravier, terre, sentier, pavés
export const TRACK_W = [0, 3.0, 2.6, 0.9, 4.0];

function asphaltTexture() {
  const W = 256, H = 512, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#4a4b4d'; g.fillRect(0, 0, W, H);
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 34; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  // usure au centre des voies
  g.fillStyle = 'rgba(30,30,32,0.18)'; g.fillRect(W * 0.18, 0, W * 0.12, H); g.fillRect(W * 0.7, 0, W * 0.12, H);
  g.fillStyle = '#e9e7df';
  g.fillRect(W * 0.035, 0, 5, H); g.fillRect(W * 0.965 - 5, 0, 5, H); // lignes de rive
  g.fillRect(W / 2 - 3, 0, 6, H * 0.38);                              // axe discontinu
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Road {
  constructor(route, scene) {
    this.r = route; this.scene = scene; this.chunks = new Map(); this.chunkLen = 300; // échantillons (1,5 km)
    this.mat = new THREE.MeshStandardMaterial({ map: asphalt(), roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const gv = gravel(); gv.repeat.set(1, 0.6);
    this.matSh = new THREE.MeshStandardMaterial({ map: gv, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.trackMats = [];
  }
  trackMat(k) {
    return this.trackMats[k] ||= new THREE.MeshStandardMaterial({ map: trackTex(k), roughness: k === 4 ? 0.8 : 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  }
  buildChunk(c) {
    const r = this.r, i0 = c * this.chunkLen, i1 = Math.min(r.n - 1, i0 + this.chunkLen + 1);
    // centre de chaussée sur-échantillonné (spline de Catmull-Rom, un point tous les 1,25 m) : bords bien ronds dans les virages
    const SUB = 4, C = [];
    const at = (i) => Math.max(0, Math.min(r.n - 1, i));
    const cr = (A, i, t) => {
      const p0 = A[at(i - 1)], p1 = A[at(i)], p2 = A[at(i + 1)], p3 = A[at(i + 2)], t2 = t * t, t3 = t2 * t;
      return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    };
    const dcr = (A, i, t) => {
      const p0 = A[at(i - 1)], p1 = A[at(i)], p2 = A[at(i + 1)], p3 = A[at(i + 2)];
      return 0.5 * ((-p0 + p2) + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t * t);
    };
    for (let i = i0; i <= i1; i++) for (let k = 0; k < (i < i1 ? SUB : 1); k++) {
      const t = k / SUB, dx = dcr(r.x, i, t), dz = dcr(r.z, i, t), l = Math.hypot(dx, dz) || 1;
      C.push([cr(r.x, i, t), cr(r.z, i, t), cr(r.e, i, t), -dz / l, dx / l, (i + t) * r.step, i]);
    }
    const mk = (C, w0, w1, dy, vScale = 12) => {
      const cnt = C.length;
      const pos = new Float32Array(cnt * 2 * 3), uvs = new Float32Array(cnt * 2 * 2), idx = [];
      for (let k = 0; k < cnt; k++) {
        const [x, z, e, px, pz, s] = C[k], y = e + dy;
        pos.set([x + px * w0, y, z + pz * w0, x + px * w1, y, z + pz * w1], k * 6);
        const v = s / vScale;
        uvs.set([0, v, 1, v], k * 4);
        if (k < cnt - 1) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      return g;
    };
    const grp = new THREE.Group();
    // tronçons de même revêtement (asphalte ou piste), raccordés sur leur point commun
    const sf = r.surf, runs = [];
    for (let k = 0; k < C.length; k++) {
      const code = sf ? sf[C[k][6]] : 0, last = runs[runs.length - 1];
      if (last && last.code === code) last.C.push(C[k]);
      else { if (last) last.C.push(C[k]); runs.push({ code, w: sf ? r.surfW[C[k][6]] : 0, C: [C[k]] }); }
    }
    for (const run of runs) {
      if (run.C.length < 2) continue;
      if (run.code === 0) {
        const H = run.w > 2 && run.w < 2 * ROAD_HALF ? run.w / 2 : ROAD_HALF;   // route étroite si la largeur est connue
        const road = new THREE.Mesh(mk(run.C, -H, H, 0.06), this.mat); road.receiveShadow = true;
        const l = new THREE.Mesh(mk(run.C, -H - SHOULDER, -H, 0.0), this.matSh);
        const rr = new THREE.Mesh(mk(run.C, H, H + SHOULDER, 0.0), this.matSh);
        l.receiveShadow = rr.receiveShadow = true;
        grp.add(road, l, rr);
      } else {
        const hw = (run.w > 0.4 && run.w < 12 ? run.w : TRACK_W[run.code]) / 2;
        const tr = new THREE.Mesh(mk(run.C, -hw, hw, 0.05, run.code === 4 ? 4 : hw * 4), this.trackMat(run.code)); tr.receiveShadow = true;
        grp.add(tr);
      }
    }
    // bornes / poteaux de bord de route tous les 50 m (repère de vitesse)
    const n = Math.floor((i1 - i0 + 1) / 10);
    if (n > 0) {
      const post = new THREE.InstancedMesh(BALISE, BALISE_MAT, n * 2);
      const m = new THREE.Matrix4(); let q = 0;
      for (let k = 0; k < n; k++) {
        const i = i0 + k * 10, h = r.head[i], px = -Math.cos(h), pz = Math.sin(h);
        if ((r.surf && r.surf[i]) || (r.junctions && r.junctions.some(js => Math.abs(js - i * r.step) < 14))) { m.makeScale(0, 0, 0); post.setMatrixAt(q++, m); post.setMatrixAt(q++, m); continue; }   // pas de balises sur les pistes
        for (const s of [-1, 1]) { m.makeTranslation(r.x[i] + px * s * (ROAD_HALF + 1.4), r.e[i] - 0.05, r.z[i] + pz * s * (ROAD_HALF + 1.4)); m.multiply(new THREE.Matrix4().makeRotationY(-r.head[i] - Math.PI / 2 * s)); post.setMatrixAt(q++, m); }
      }
      post.castShadow = true; grp.add(post);
    }
    return grp;
  }
  update(s, ahead, behind) {
    const r = this.r, cl = this.chunkLen;
    const a = Math.max(0, Math.floor((s - behind) / r.step / cl)), b = Math.min(Math.floor((r.n - 1) / cl), Math.floor((s + ahead) / r.step / cl));
    for (const [c, g] of this.chunks) if (c < a - 1 || c > b + 1) {
      this.scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== BALISE) o.geometry.dispose(); }); this.chunks.delete(c);
    }
    for (let c = a; c <= b; c++) if (!this.chunks.has(c)) { const g = this.buildChunk(c); this.scene.add(g); this.chunks.set(c, g); }
  }
  // Repère simple à proximité de la route : voisinage pour la vue du dessus (non utilisé en v0)
}
