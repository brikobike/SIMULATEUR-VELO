// Arbres en vrai 3D pour les abords de la route : tronc + branches en tubes, houppier fait de dizaines de petites
// « cartes » de feuillage disposées en volume. Les normales du feuillage partent du centre du houppier (éclairage
// doux, côté soleil clair et côté ombre sombre, comme un vrai arbre), occlusion d'ambiance par sommet (intérieur et
// dessous plus sombres), balancement au vent et lumière qui traverse les feuilles à contre-jour.
// Au-delà de q.tree3d, les arbres restent en plans croisés (terrain.js) : mêmes emplacements, mêmes tailles.
import * as THREE from 'three';
import { rng } from './textures.js';
import { PH } from './phtex.js';
import { LOOK_ON } from './look.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; return t;
};

// ---------- textures ----------
// carte de feuillage : une branche feuillue détourée (bords irréguliers, pas d'éclairage peint : il vient des normales)
function leafCard(kind) {
  const S = 256, c = cv(S, S), g = c.getContext('2d'), r = rng(70 + kind * 13);
  const col = (b, v) => `rgb(${Math.min(255, b[0] * v) | 0},${Math.min(255, b[1] * v) | 0},${Math.min(255, b[2] * v) | 0})`;
  if (kind === 0) {
    // pin : touffes d'aiguilles rayonnantes au bout de rameaux
    const base = [70, 98, 52];
    g.strokeStyle = '#4a3a2a'; g.lineWidth = 3;
    const tufts = [];
    for (let k = 0; k < 9; k++) {
      const a = r() * 6.283, d = 30 + r() * 70; tufts.push([128 + Math.cos(a) * d, 128 + Math.sin(a) * d * 0.8]);
      g.beginPath(); g.moveTo(128, 150); g.lineTo(tufts[k][0], tufts[k][1]); g.stroke();
    }
    tufts.push([128, 120]);
    for (const [x, y] of tufts) {
      const R = 26 + r() * 16;
      for (let n = 0; n < 170; n++) {
        const a = r() * 6.283, l = R * (0.45 + r() * 0.55);
        g.strokeStyle = col(base, 0.7 + r() * 0.6); g.lineWidth = 1.3 + r();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.85); g.stroke();
      }
    }
  } else {
    // chêne vert / maquis : petites feuilles ovales en grappe, contour irrégulier
    const base = kind === 1 ? [64, 92, 44] : [78, 96, 56];
    const blobs = [];
    for (let k = 0; k < 7; k++) { const a = r() * 6.283, d = r() * 62; blobs.push([128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 34 + r() * 26]); }
    g.strokeStyle = '#4a3a2a'; g.lineWidth = 2.5;
    for (const [x, y] of blobs) { g.beginPath(); g.moveTo(128, 210); g.quadraticCurveTo(128, y + 20, x, y); g.stroke(); }
    for (const [x, y, R] of blobs) {
      for (let n = 0; n < 150; n++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * R, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        const s = kind === 1 ? 3.2 + r() * 3 : 2.6 + r() * 2.6;
        const tint = kind === 2 && r() < 0.25 ? [112, 116, 80] : base;
        g.fillStyle = col(tint, 0.68 + r() * 0.62);
        g.beginPath(); g.ellipse(px, py, s, s * 0.5, a + r(), 0, 6.283); g.fill();
      }
    }
  }
  return tex(c);
}
function barkTex() {
  const W = 128, H = 512, c = cv(W, H), g = c.getContext('2d'), r = rng(91);
  g.fillStyle = '#8a7360'; g.fillRect(0, 0, W, H);
  // écorce en plaques (pin) / crevasses verticales : traits sombres ondulés, reflets clairs
  for (let k = 0; k < 70; k++) {
    let x = r() * W, y = r() * H; const v = 0.6 + r() * 0.5, len = 40 + r() * 140;
    g.strokeStyle = `rgba(${48 * v | 0},${36 * v | 0},${26 * v | 0},${0.45 + r() * 0.35})`; g.lineWidth = 1.5 + r() * 3.5;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < len; s += 10) { x += (r() - 0.5) * 4; y += 10; g.lineTo(((x % W) + W) % W, y % H); }
    g.stroke();
  }
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(175,155,132,${0.12 + r() * 0.18})`; g.fillRect(r() * W, r() * H, 3 + r() * 8, 2 + r() * 5); }
  return tex(c);
}

// ---------- géométrie ----------
class Builder {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.W = []; this.F = []; }
  tri(a, b, c) { for (const v of [a, b, c]) { this.P.push(v.p.x, v.p.y, v.p.z); this.N.push(v.n.x, v.n.y, v.n.z); this.U.push(v.u, v.v); this.C.push(v.c, v.c, v.c); this.W.push(v.w); this.F.push(v.f); } }
  get count() { return this.P.length / 3; }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const sway = (y, H) => Math.pow(Math.max(0, y / H), 1.6);

// tube effilé le long d'une polyligne (tronc, branches)
function tube(B, pts, radii, sides, H, aoBase) {
  const rings = [];
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], d = (i < pts.length - 1 ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])).normalize();
    if (i) len += p.distanceTo(pts[i - 1]);
    const t = Math.abs(d.y) < 0.95 ? V3(0, 1, 0).cross(d).normalize() : V3(1, 0, 0).cross(d).normalize(), b = d.clone().cross(t);
    const ring = [];
    for (let s = 0; s <= sides; s++) {
      const a = s / sides * Math.PI * 2, n = t.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      ring.push({ p: p.clone().addScaledVector(n, radii[i]), n, u: s / sides, v: len / 2.5, c: aoBase * (0.85 + 0.15 * Math.min(1, p.y / 3)), w: sway(p.y, H), f: 0 });
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) {
    const a = rings[i][s], b = rings[i][s + 1], c = rings[i + 1][s], d = rings[i + 1][s + 1];
    B.tri(a, c, b); B.tri(b, c, d);
  }
}

// houppier : cartes de feuillage dans un ellipsoïde ; normales = normale de l'ellipsoïde (un peu relevée)
function canopy(B, r, center, rad, n, size, H, opt = {}) {
  const up = V3(0, 1, 0);
  for (let k = 0; k < n; k++) {
    // direction au hasard, moins de cartes dessous (on les voit peu et elles coûtent)
    let d;
    do { d = V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); } while (d.lengthSq() > 1 || d.lengthSq() < 0.05);
    d.normalize(); if (d.y < -0.4 && r() < 0.6) d.y = -d.y * 0.5;
    const sh = (opt.shell || 0.5) + (1 - (opt.shell || 0.5)) * Math.sqrt(r());
    const p = center.clone().add(V3(d.x * rad.x, d.y * rad.y, d.z * rad.z).multiplyScalar(sh));
    const face = d.clone().multiplyScalar(0.7).add(V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).multiplyScalar(0.6)).normalize();
    const t = Math.abs(face.y) < 0.9 ? up.clone().cross(face).normalize() : V3(1, 0, 0).cross(face).normalize();
    const b = face.clone().cross(t);
    const rot = r() * 6.283, cs = Math.cos(rot), sn = Math.sin(rot);
    const tt = t.clone().multiplyScalar(cs).addScaledVector(b, sn), bb = b.clone().multiplyScalar(cs).addScaledVector(t, -sn);
    const s = size * (0.75 + r() * 0.5) / 2;
    const corner = (i, j, u, v) => {
      const q = p.clone().addScaledVector(tt, i * s).addScaledVector(bb, j * s);
      const e = q.clone().sub(center); const nrm = V3(e.x / (rad.x * rad.x), e.y / (rad.y * rad.y), e.z / (rad.z * rad.z)).normalize();
      nrm.addScaledVector(up, 0.25).normalize();
      // occlusion : intérieur et dessous du houppier plus sombres
      const ao = Math.min(1, 0.38 + 0.5 * sh + 0.28 * (nrm.y * 0.5 + 0.5));
      return { p: q, n: nrm, u, v, c: ao, w: sway(q.y, H), f: 1 };
    };
    const A = corner(-1, -1, 0, 0), Bc = corner(1, -1, 1, 0), C = corner(1, 1, 1, 1), D = corner(-1, 1, 0, 1);
    B.tri(A, Bc, C); B.tri(A, C, D);
  }
}

function finish(trunkB, leafB) {
  const g = new THREE.BufferGeometry(), n0 = trunkB.count, n1 = leafB.count;
  const cat = (k, m) => new THREE.Float32BufferAttribute([...trunkB[k], ...leafB[k]], m);
  g.setAttribute('position', cat('P', 3)); g.setAttribute('normal', cat('N', 3)); g.setAttribute('uv', cat('U', 2));
  g.setAttribute('color', cat('C', 3)); g.setAttribute('aWind', cat('W', 1)); g.setAttribute('aFlut', cat('F', 1));
  g.addGroup(0, n0, 0); g.addGroup(n0, n1, 1);
  g.computeBoundingSphere();
  return g;
}

// pin (laricio / maritime) : fût haut un peu penché, branches, houppier étagé dense (≈ 7 × 14 m comme le plan croisé)
function pine(seed) {
  const r = rng(seed), T = new Builder(), L = new Builder(), H = 14;
  const lean = V3(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.1);
  const top = V3(0, 11.5, 0).addScaledVector(lean, 11.5);
  const pts = [V3(0, -0.3, 0), V3(0, 3, 0).addScaledVector(lean, 3), V3(0, 7, 0).addScaledVector(lean, 7), top];
  tube(T, pts, [0.3, 0.22, 0.16, 0.08], 7, H, 0.9);
  const at = (y) => V3(0, y, 0).addScaledVector(lean, y);
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * 6.283 + r(), y = 7.8 + k * 0.9, d = 1.2 + r() * 1.2;
    const from = at(y - 0.6), end = at(y).add(V3(Math.cos(a) * d, 0.5, Math.sin(a) * d));
    tube(T, [from, end], [0.08, 0.035], 3, H, 0.85);
  }
  canopy(L, r, at(12.3), V3(3.1, 1.4, 3.1), 24, 2.1, H, { shell: 0.55 });
  canopy(L, r, at(10.4), V3(2.8, 1.3, 2.8), 17, 2.0, H, { shell: 0.55 });
  canopy(L, r, at(8.6), V3(2.0, 1.1, 2.0), 9, 1.8, H, { shell: 0.5 });
  return finish(T, L);
}
// chêne vert / feuillu : tronc court, branches maîtresses, couronne arrondie faite de plusieurs masses (≈ 5,5 × 11 m)
function broad(seed) {
  const r = rng(seed), T = new Builder(), L = new Builder(), H = 11;
  const pts = [V3(0, -0.3, 0), V3(0.05, 1.8, 0), V3(-0.05, 3.4, 0.05)];
  tube(T, pts, [0.32, 0.25, 0.2], 7, H, 0.85);
  const masses = [[V3(0, 7.4, 0), V3(2.4, 2.6, 2.4)]];
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * 6.283 + r() * 0.8, d = 1.3 + r() * 0.6, y = 5.6 + r() * 2.2;
    const c = V3(Math.cos(a) * d, y, Math.sin(a) * d);
    masses.push([c, V3(1.5 + r() * 0.4, 1.4 + r() * 0.4, 1.5 + r() * 0.4)]);
    tube(T, [pts[2], c.clone().multiplyScalar(0.85)], [0.14, 0.05], 4, H, 0.8);
  }
  canopy(L, r, masses[0][0], masses[0][1], 30, 2.0, H, { shell: 0.5 });
  for (let k = 1; k < masses.length; k++) canopy(L, r, masses[k][0], masses[k][1], 8, 1.8, H, { shell: 0.45 });
  return finish(T, L);
}
// buisson de maquis (≈ 3 × 3 m)
function bush(seed) {
  const r = rng(seed), T = new Builder(), L = new Builder(), H = 3;
  tube(T, [V3(0, -0.2, 0), V3(0.05, 0.6, 0)], [0.07, 0.05], 4, H, 0.7);
  canopy(L, r, V3(0, 1.05, 0), V3(1.45, 1.05, 1.45), 16, 1.25, H, { shell: 0.5 });
  canopy(L, r, V3(0.5, 0.75, -0.3), V3(0.8, 0.6, 0.8), 4, 1.0, H, { shell: 0.4 });
  return finish(T, L);
}

export const TREE3D_KINDS = [pine(3), broad(5), bush(7)];

// ---------- matériaux ----------
export const TREE3D_U = { uTime: { value: 0 }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uTrans: { value: 0.35 } };
function windy(mat, leaves) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TREE3D_U);
    sh.vertexShader = 'attribute float aWind; attribute float aFlut; uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        float ph = uTime * 1.1 + ip.x * 0.11 + ip.z * 0.07;
        transformed.x += sin(ph) * aWind * 0.10;
        transformed.z += sin(ph * 0.73 + 1.3) * aWind * 0.08;
        transformed += objectNormal * sin(uTime * 3.7 + position.x * 2.1 + position.y * 1.7 + ip.x) * aFlut * 0.035;
      }`);
    if (leaves) {
      // pas d'inversion de la normale au dos des cartes : la normale est celle du houppier, pas de la carte
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replaceAll('normal *= faceDirection;', '').replaceAll('normal = normal * faceDirection;', ''));
      // contre-jour : la lumière du soleil traverse les feuilles
      sh.fragmentShader = 'uniform vec3 uSunW; uniform float uTrans;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 sv = normalize((viewMatrix * vec4(uSunW, 0.0)).xyz);
          float back = pow(max(0.0, dot(normalize(-vViewPosition), sv)), 3.0);
          float wrap = max(0.0, dot(-normal, sv)) * 0.5;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.7) * uTrans * (back * 1.6 + wrap);
        }`);
    }
  };
  mat.customProgramCacheKey = () => leaves ? 'tree3dLeaf' : 'tree3dBark';
  return mat;
}
const BARK = LOOK_ON ? PH.bark : barkTex();
export const TREE3D_MATS = [0, 1, 2].map((kind) => {
  const bark = windy(new THREE.MeshStandardMaterial({ map: BARK, normalMap: LOOK_ON ? PH.barkN : null, vertexColors: true, roughness: 0.95, color: kind === 0 ? 0xe8cdb8 : 0xd8c4b4 }), false);
  const leaf = windy(new THREE.MeshStandardMaterial({ map: leafCard(kind), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.6 }), true);
  return [bark, leaf];
});

// images des plans croisés (arbres lointains) tirées des arbres 3D eux-mêmes : même silhouette, mêmes couleurs,
// pas de « changement d'arbre » au passage 3D ↔ plan (rendu une fois au chargement, sans lumière, occlusion comprise)
export function treeImpostors(renderer) {
  const dims = [[7, 14], [5.5, 11], [3, 3]], out = [];
  const sc = new THREE.Scene(), prevRT = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
  for (let kind = 0; kind < 3; kind++) {
    const [w, h] = dims[kind], W = kind === 2 ? 256 : 256, Hpx = kind === 2 ? 256 : 512;
    const rt = new THREE.WebGLRenderTarget(W, Hpx, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h, 0, -50, 50);
    cam.position.set(0, 0, 10); cam.lookAt(0, 0, 0);
    const [bk, lf] = TREE3D_MATS[kind];
    const mb = new THREE.MeshBasicMaterial({ map: bk.map, color: bk.color.clone().multiplyScalar(0.75), vertexColors: true });
    const ml = new THREE.MeshBasicMaterial({ map: lf.map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(0.62, 0.64, 0.6) });
    const m = new THREE.Mesh(TREE3D_KINDS[kind], [mb, ml]);
    sc.add(m);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x3c5030, 0); renderer.clear(); renderer.render(sc, cam);
    sc.remove(m); mb.dispose(); ml.dispose();
    rt.texture.colorSpace = THREE.NoColorSpace; rt.texture.anisotropy = 8;
    out.push(rt.texture);
  }
  renderer.setRenderTarget(prevRT); renderer.setClearColor(prevClear, prevA);
  return out;
}
