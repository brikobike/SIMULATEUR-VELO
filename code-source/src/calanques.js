// Calanques de Piana (12.65, Patrick : « connues et même répertoriées à l'Unesco, elles n'apparaissent pas sur le parcours »).
// Aiguilles et parois de granit rouge au bord de la D81, entre Porto et Piana, avec leur forme réelle : relevé laser IGN
// préparé par tools/calanques/build.py (calanques.bin). Placées par leurs coordonnées : visibles sur tout parcours qui passe
// là, même converti avant. Le fichier n'est chargé que dans ce cas.
import * as THREE from 'three';
import { ROAD_HALF } from './road.js';
import { SEA_GLSL, SEASON_U } from './season.js';

const KZ = 110540, C = { la: 42.2480, lo: 8.6560 }, CELL = 192, OFF = new URLSearchParams(location.search).has('nocalanques');   // essai : sans les roches
export const PIANA_SIGHT = { la: 42.24815, lo: 8.6552, k: 'nature', n: 'Calanques de Piana', sc: 100 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- lecture ----------
let DATA = null, PROMISE = null;
export function parseCalanques(buf) {
  const L = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L))), D = { la0: H.la0, lo0: H.lo0 }; let o = 4 + L;
  for (const g of H.g) {
    const n = g.nx * g.nz, lo = new Uint8Array(buf, o, n), hi = new Uint8Array(buf, o + n, n), r = new Uint8Array(buf, o + 2 * n, n), h = new Float32Array(n); o += 3 * n;
    for (let j = 0, q = 0; j < g.nz; j++) { let v = 0; for (let i = 0; i < g.nx; i++, q++) { v += ((lo[q] | (hi[q] << 8)) << 16) >> 16; h[q] = v / 10; } }
    D[g.n] = { ...g, h, r };
  }
  return D;
}
export const nearPiana = (pts) => pts.some(p => Math.abs(p[0] - C.la) < 0.03 && Math.abs(p[1] - C.lo) < 0.04);
export function loadCalanques(pts) {   // avant de construire le décor ; un échec (hors ligne) laisse le relief ordinaire
  if (OFF || DATA || !nearPiana(pts)) return Promise.resolve(DATA);
  return PROMISE ||= (async () => {
    const r = await fetch('calanques.bin?v=12.70'); if (!r.ok) throw new Error('HTTP ' + r.status);
    return DATA = parseCalanques(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  })().catch(e => { console.warn('calanques', e); PROMISE = null; return null; });
}

// ---------- matière : granit rouge, veines et creux ----------
function rockMaterial(tex, avg) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, envMapIntensity: 0.3 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uR: { value: tex }, uRa: { value: new THREE.Vector3(...avg) } }, SEASON_U);
    sh.vertexShader = 'varying vec3 vWp; varying vec3 vWn3;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn3 = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);');
    sh.fragmentShader = 'varying vec3 vWp; varying vec3 vWn3; uniform sampler2D uR; uniform vec3 uRa;\n' + SEA_GLSL + `
      vec3 rkTri(vec3 p, vec3 w) { return (texture2D(uR, p.zy).rgb * w.x + texture2D(uR, p.xz).rgb * w.y + texture2D(uR, p.xy).rgb * w.z) / uRa; }
      float rkB(vec3 p, vec3 w) { return dot(texture2D(uR, p.zy, 3.5).rgb * w.x + texture2D(uR, p.xz, 3.5).rgb * w.y + texture2D(uR, p.xy, 3.5).rgb * w.z, vec3(0.333)); }   // image adoucie : bosses larges, pas de grain
      vec3 rkN = vec3(0.0);
    ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 w = pow(abs(normalize(vWn3)), vec3(4.0)); w /= w.x + w.y + w.z;
        float fd = 1.0 - smoothstep(25.0, 160.0, distance(vWp, cameraPosition));
        vec3 a = rkTri(vWp / vec3(3.1, 4.3, 3.1), w), b = rkTri(vWp / vec3(17.0, 27.0, 17.0) + 0.37, w), c = rkTri(vWp / 61.0 + 0.11, w);
        float da = dot(a, vec3(0.333)), db = dot(b, vec3(0.333)), dc = dot(c, vec3(0.333));
        // relief fin : la même image lue un peu à côté (dérivée d'écran directe = gros grains carrés)
        vec3 q = vWp / vec3(9.0, 13.0, 9.0) + 0.37, qx = dFdx(q), qy = dFdy(q); float h0 = rkB(q, w);
        rkN = vec3(rkB(q + qx, w) - h0, rkB(q + qy, w) - h0, 0.0) / dot(uRa, vec3(0.333)) * 0.22 * (1.0 - smoothstep(25.0, 110.0, distance(vWp, cameraPosition))); rkN.z = fd;
        diffuseColor.rgb *= mix(1.0, 0.4 + 0.6 * h0 / dot(uRa, vec3(0.333)), fd);
        diffuseColor.rgb *= mix(1.0, 0.45 + 0.55 * da, fd) * (0.35 + 0.65 * db);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.35, 0.5, 0.15))) * vec3(1.12, 0.98, 0.86), smoothstep(1.02, 1.3, dc * 0.6 + db * 0.4) * 0.45);
        float sn = seaSnow(vWp, 1.0 - vWn3.y); diffuseColor.rgb = mix(diffuseColor.rgb, SEA_SNOW, sn); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1);
        vec3 fl = normalize(cross(sx, sy)); fl *= sign(dot(fl, normal)); normal = normalize(mix(normal, fl, 0.1 * rkN.z));   // arêtes vives de près
        vec3 gr = sign(dt) * (rkN.x * r1 + rkN.y * r2); normal = normalize(abs(dt) * normal - gr); }`)
      // paroi rasée par le soleil : l'ombre portée y fait des taches carrées ; la lumière directe s'y éteint en douceur
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$& directLight.color *= smoothstep(0.05, 0.38, dot(normalize(vNormal), directLight.direction));'));
  };
  m.customProgramCacheKey = () => 'calanques3';
  return m;
}

const h3 = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
function n3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t, q = (dy, dz) => L(h3(i, j + dy, k + dz), h3(i + 1, j + dy, k + dz), u);
  return L(L(q(0, 0), q(1, 0), v), L(q(0, 1), q(1, 1), v), w) * 2 - 1;
}

let CUR = null;
// roche nue sous ce point : ni arbre, ni buisson, ni herbe
export function inRock(x, z) { return CUR ? CUR.rockAt(x, z) > 0.3 : false; }

export class Calanques {
  constructor(scene, splat) { this.group = new THREE.Group(); scene.add(this.group); this.splat = splat; this.cells = new Map(); this.on = false; this.fine = true; }
  // avant toute construction du décor : le relief et les arbres en dépendent
  setRoute(route, terrain) {
    this.clear(); this.on = false; CUR = null; if (terrain) terrain.rocks = null;
    if (!DATA || !terrain || !terrain.real) return;
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; this.ax = Math.cos(DATA.la0 * Math.PI / 180) * 111320 / kx;
    this.ox = (DATA.lo0 - route.lon0) * kx; this.oz = -(DATA.la0 - route.lat0) * KZ;
    const S = DATA.sol, [x0, z0] = this.toR(S.x0, S.z0), [x1, z1] = this.toR(S.x0 + S.nx * S.st, S.z0 + S.nz * S.st); let near = false;
    for (let i = 0; i < route.n && !near; i += 10) near = route.x[i] > x0 - 3000 && route.x[i] < x1 + 3000 && route.z[i] > z0 - 3000 && route.z[i] < z1 + 3000;
    if (!near) return;
    this.route = route; this.terrain = terrain; terrain.rocks = this; CUR = this; this.on = true;
  }
  toR(x, z) { return [x * this.ax + this.ox, z + this.oz]; }
  toD(x, z) { return [(x - this.ox) / this.ax, z - this.oz]; }
  read(g, a, x, z) {   // interpolation dans une grille ; x, z dans le repère des données
    const u = (x - g.x0) / g.st, v = (z - g.z0) / g.st, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) return null;
    const p = j * g.nx + i, fx = u - i, fz = v - j; return (a[p] * (1 - fx) + a[p + 1] * fx) * (1 - fz) + (a[p + g.nx] * (1 - fx) + a[p + g.nx + 1] * fx) * fz;
  }
  // relief du parcours remplacé par le vrai sol, sans les roches (elles sont dessinées par-dessus)
  ground(x, z, far) {
    const [a, b] = this.toD(x, z), S = DATA.sol, w = this.read(S, S.r, a, b); if (!w) return far;
    // hors zone, la hauteur gardée n'a pas de sens : le poids y est nul
    const k = smooth(0.02, 0.9, w / 255), h = this.read(S, S.h, a, b); return far + (h - far) * k;
  }
  rockAt(x, z) { const [a, b] = this.toD(x, z), P = DATA.pres; return Math.max(this.read(P, P.r, a, b) || 0, this.read(DATA.loin, DATA.loin.r, a, b) || 0) / 255; }
  // distance à la route et altitude de la chaussée au point le plus proche
  road(x, z) {
    const r = this.route; let best = 1e9, e = 0;
    for (const i of this.terrain.fine.near(x, z, 1)) {
      if (i >= r.n - 1) continue; const vx = r.x[i + 1] - r.x[i], vz = r.z[i + 1] - r.z[i], t = Math.max(0, Math.min(1, ((x - r.x[i]) * vx + (z - r.z[i]) * vz) / (vx * vx + vz * vz || 1))), d = Math.hypot(x - r.x[i] - vx * t, z - r.z[i] - vz * t);
      if (d < best) { best = d; e = r.e[i] + (r.e[i + 1] - r.e[i]) * t; }
    }
    this.re = e; return best;
  }
  // une case de 192 m ; g : grille (près de la route : 1,5 m ; plus loin : 4 m)
  build(g, ci, cj, skipNear) {
    const n = CELL / g.st, i0 = Math.round((ci * CELL - g.x0) / g.st), j0 = Math.round((cj * CELL - g.z0) / g.st), W = n + 1, id = new Int32Array(W * W).fill(-1), pos = [], col = [], idx = [];
    const at = (i, j) => i < 0 || j < 0 || i >= g.nx || j >= g.nz ? 0 : g.r[j * g.nx + i], P = DATA.pres, lim = ROAD_HALF + 1.1, big = g.st > 2;
    const L = (i, j) => g.h[Math.min(g.nz - 1, Math.max(0, j)) * g.nx + Math.min(g.nx - 1, Math.max(0, i))], V = W + 2, H = new Float32Array(V * V).fill(NaN);
    // granit érodé : grosses bosses rondes séparées par des creux
    const bosse = (x, y, z) => 1 - 2 * Math.abs(n3(x / 9, y / 7, z / 9));
    const top = (a, b) => {   // hauteur dessinée d'un sommet (a, b de -1 à n + 1)
      const k = (b + 1) * V + a + 1; if (H[k] === H[k]) return H[k];
      const i = i0 + a, j = j0 + b, [x, z] = this.toR(g.x0 + i * g.st, g.z0 + j * g.st), R = at(i, j) / 255, d = this.road(x, z), e = this.re; let h = L(i, j);
      h += (0.55 * bosse(x, h, z) + 0.3 * n3(x / 4, z / 4, 3)) * R * smooth(5, 9, d);
      // jamais sur la chaussée ni l'accotement : paroi taillée le long de la route
      const lm = big ? lim + 3 : lim; h = d < lm ? Math.min(h, e - 3.2) : Math.min(h, e + 0.3 + (d - lm - 1.4 - 1.4 * n3(x / 6, h / 8, z / 6)) * (3.2 + 1.4 * n3(x / 13, 5, z / 13)));
      // le bord de la roche rejoint toujours le sol dessiné, sinon il restait en surplomb
      if (R < 0.7) { const q = smooth(0.05, 0.7, R), s = this.terrain.sample(x, z).h - 1.2; if (h > s) h = s + (h - s) * q; }
      return H[k] = h;
    };
    const vert = (a, b) => {
      const k = b * W + a; if (id[k] >= 0) return id[k];
      const i = i0 + a, j = j0 + b, [x, z] = this.toR(g.x0 + i * g.st, g.z0 + j * g.st), R = at(i, j) / 255, h0 = L(i, j), d = this.road(x, z); let h = top(a, b), m = -1e9;
      // pas de pointe : un sommet ne dépasse presque pas le plus haut de ses voisins
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) if (!u !== !v) m = Math.max(m, top(a + u, b + v)); h = Math.min(h, m + 0.5);
      // relief que le laser, vu d'en haut, ne peut pas voir : creux et bosses des parois
      const sx = (L(i + 1, j) - L(i - 1, j)) / (2 * g.st), sz = (L(i, j + 1) - L(i, j - 1)) / (2 * g.st), sl = Math.hypot(sx, sz), am = Math.min(1, sl / 1.2) * R * smooth(5, 9, d) * (big ? 1.2 : 1.5), nz = 0.6 * bosse(x, h0, z) + 0.55 * n3(x / 4.6 + 9, h0 / 3.6, z / 4.6);
      let px = x, pz = z; if (sl > 0.01) { px -= sx / sl * nz * am; pz -= sz / sl * nz * am; }
      // granit rouge-orangé, plus clair sur les dessus, sombre et rouille dans les creux
      let av = 0; for (const [u, v] of [[2, 0], [-2, 0], [0, 2], [0, -2], [4, 1], [-4, -1], [1, -4], [-1, 4]]) av += L(i + u, j + v); const cav = Math.max(-1, Math.min(1, (g.h[j * g.nx + i] - av / 8) / (g.st * 2.2)));
      const t = 0.5 + 0.5 * n3(x / 38, h / 24, z / 38), s = (0.84 + 0.30 * cav) * (0.92 + 0.12 * n3(x / 9, h / 7, z / 9));
      const cl = smooth(0.9, 0.2, sl) * 0.4;
      col.push((0.66 + 0.06 * t) * s + cl * 0.06, (0.285 + 0.065 * t) * s + cl * 0.09, (0.165 + 0.055 * t) * s + cl * 0.09);
      pos.push(px, h, pz); return id[k] = pos.length / 3 - 1;
    };
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const i = i0 + a, j = j0 + b, m = Math.max(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)); if (m < 14) continue;
      if (skipNear) {   // déjà dessiné en détail au bord de la route
        const X = g.x0 + (i + 0.5) * g.st, Z = g.z0 + (j + 0.5) * g.st, p = Math.round((Z - P.z0) / P.st) * P.nx + Math.round((X - P.x0) / P.st), q = 3 * P.nx;
        if (P.r[p + 3 + q] && P.r[p - 3 + q] && P.r[p + 3 - q] && P.r[p - 3 - q]) continue;
      }
      const A = vert(a, b), B = vert(a + 1, b), D = vert(a, b + 1), E = vert(a + 1, b + 1);
      if (Math.abs(pos[A * 3 + 1] - pos[E * 3 + 1]) < Math.abs(pos[B * 3 + 1] - pos[D * 3 + 1])) idx.push(A, D, E, A, E, B); else idx.push(A, D, B, B, D, E);
    }
    if (!idx.length) return null;
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setIndex(idx); G.computeVertexNormals(); G.computeBoundingSphere();
    this.mat ||= rockMaterial(this.splat.rock, this.splat.avg[1]);
    const M = new THREE.Mesh(G, this.mat); M.receiveShadow = true; this.group.add(M); return M;
  }
  // fine : roche détaillée au bord de la route (sinon la grille large partout) ; far : distance d'affichage
  update(x, z, { fine = true, far = 2600, shadows = true, budget = 8, visible = true } = {}) {
    this.group.visible = visible; if (!this.on) return 0;
    if (fine !== this.fine) { this.fine = fine; this.clear(); }
    const S = DATA.loin, t0 = performance.now(), want = [];
    for (let i = Math.floor(S.x0 / CELL); i * CELL < S.x0 + S.nx * S.st; i++) for (let j = Math.floor(S.z0 / CELL); j * CELL < S.z0 + S.nz * S.st; j++) {
      const [cx, cz] = this.toR((i + 0.5) * CELL, (j + 0.5) * CELL), d = Math.hypot(cx - x, cz - z), k = i + ',' + j, c = this.cells.get(k);
      if (c) { for (const m of c) { m.visible = d < far; m.castShadow = shadows && d < 420; } } else if (d < far + 300) want.push([d, i, j, k]);
    }
    want.sort((a, b) => a[0] - b[0]); let left = want.length;
    for (const [, i, j, k] of want) { if (performance.now() - t0 > budget) break; this.cells.set(k, [this.build(S, i, j, fine), fine && this.build(DATA.pres, i, j, false)].filter(Boolean)); left--; }
    return left;
  }
  clear() { for (const m of this.group.children.slice()) { this.group.remove(m); m.geometry.dispose(); } this.cells.clear(); }
}
