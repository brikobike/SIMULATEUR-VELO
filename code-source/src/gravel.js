// Pistes naturelles (Patrick, 2026-12-28 : « la piste est trop rectiligne et régulière, le relief du revêtement est plat et
// toujours identique », puis « en latéral le chemin flotte dans le vide »). Gravier (1), terre (2) et sentier (3) ; les pavés (4)
// et l'asphalte ne passent pas ici.
//  - trace : l'axe serpente d'un mètre au plus autour du GPS (wander, appliqué par buildRoute) ; tout le reste (cycliste,
//    caméra, sol, routes voisines) suit, puisque c'est la route elle-même qui bouge. Le décalage ne dépend que de l'endroit :
//    un aller-retour repasse exactement au même endroit.
//  - forme : ornières et bourrelet central en relief, largeur variable, talus qui descend jusqu'au sol dessiné.
//  - matière : une seule petite image de relief (512 px) pour les trois revêtements, lue à plusieurs échelles, donc jamais deux
//    endroits pareils.  Essai : ?oldtrack = pistes d'avant ; ?surf=1..3 = tout le parcours sur ce revêtement.
import * as THREE from 'three';
import { SEA_GLSL, SEASON_U } from './season.js';
import { dehaze, dryGround } from './terrain.js';

import { natural, OLD_TRACK, noise, smooth, hash, profile, bump, rutPos, trackHalf, BASE, BANK, WORN } from './trackshape.js';
export { natural, reliefAt, rutPos, BASE, WORN } from './trackshape.js';

// lignes : points d'axe de road.js [x, z, e, px, pz, s, i, coupe] ; H = demi-largeur ; env = { terrain, ground }
// rend { geo, rows } ; smoothHeld = remise à niveau des bords d'épingle (road.js)
// ext = [points avant, points après] : bouts posés sur le goudron voisin, où le gravier s'éparpille ; C les contient déjà
export function trackGeometry(C, code, H0, route, env, lower, held0, ext = [0, 0]) {
  const worn = code === WORN, H = H0;
  const n = C.length, p = rutPos(code), inner = p ? [p] : [H * 0.5], half = [0, ...inner, H, H + BANK * 0.4, H + BANK], M = half.length * 2 - 1, mid = half.length - 1;
  const pos = new Float32Array(n * M * 3), aT = new Float32Array(n * M * 4), aG = new Float32Array(n * M * 4), aS = new Float32Array(n * M), idx = [], brk = new Uint8Array(n);
  const tc = new THREE.Color(), side = [new THREE.Color(), new THREE.Color()], ex = new Float64Array(M).fill(NaN), ez = new Float64Array(M).fill(NaN), held = [];
  for (let j = 0; j < M; j++) held.push(new Uint8Array(n));
  const T = env?.terrain, colAt = (x, z, out) => {
    if (T?.real) { T.wantCol = tc; T.sample(x, z); T.wantCol = null; dryGround(out.copy(dehaze(tc)), route.dry).lerp(VERGE, 0.35 * (1 - (route.dry > 0 ? 1 : 0))); } else dryGround(out.copy(VERGE).lerp(GREEN, 0.35), route.dry, true);
  };
  for (let k = 0; k < n; k++) {
    const [x, z, e, px, pz, s, i, clip] = C[k], W = worn ? 0.5 : route.wild ? route.wild[i] + ((route.wild[Math.min(route.n - 1, i + 1)] - route.wild[i]) * (s / route.step - i)) : 0;
    brk[k] = route.br && (route.br[i] || route.br[Math.min(route.n - 1, i + 1)]) ? 1 : 0;
    // raccord : la piste s'élargit jusqu'au goudron, et déborde un peu dessus
    const eb = ext[0] && k <= ext[0] ? ext[0] - k : ext[1] && k >= n - 1 - ext[1] ? k - (n - 1 - ext[1]) : -1, fade = eb < 0 ? 1 : 1 - eb / Math.max(ext[0], ext[1]);
    const [Ha, dA] = worn ? [0, 99] : tarmac(route, s, i), wide = dA < 10 && Ha > H ? H + (Ha - H) * (eb >= 0 ? 1 : 1 - smooth(0, 10, dA)) : H, bank = brk[k] ? 0.04 / BANK : 1;
    if (k % 4 === 0 || k === n - 1) for (const q of [0, 1]) { const f = (q ? 1 : -1) * (H + BANK + 0.6); colAt(x + px * f, z + pz * f, side[q]); }
    for (let j = 0; j < M; j++) {
      const sg = Math.sign(j - mid), a = half[Math.abs(j - mid)], q = sg < 0 ? 0 : 1, ring = Math.abs(j - mid) - (half.length - 3);   // ring 0 = bord, 1 et 2 = talus
      // largeur : chaque bord avance et recule à sa façon
      const bx = x + px * sg * H, bz = z + pz * sg * H, hw = wide * (1 + (brk[k] ? 0 : W) * (worn ? 0.1 : 1) * (0.17 * noise(bx / 13, bz / 13) + 0.07 * noise(bx / 4.1, bz / 4.1)));
      let lat = sg * (ring < 0 ? a : hw + (a - H) * bank);
      if (!Number.isNaN(clip) && lat < clip) lat = Math.min(H, clip);
      let X = x + px * lat, Z = z + pz * lat;
      if (k > 0 && !Number.isNaN(ex[j])) {   // épingle : le bord intérieur ne repart pas en arrière (voir road.js)
        const A = C[k - 1], B = C[Math.min(n - 1, k + 1)];
        if ((X - ex[j]) * (B[0] - A[0]) + (Z - ez[j]) * (B[1] - A[1]) <= 0) { X = ex[j]; Z = ez[j]; held[j][k] = 1; }
      }
      ex[j] = X; ez[j] = Z;
      const o = (k * M + j), y = e + (worn ? 0.06 : BASE) + (eb >= 0 ? 0.03 : 0) - lower + (worn ? 0 : W * (profile(code, sg * Math.min(a, H), H) + bump(X, Z)));
      pos[o * 3] = X; pos[o * 3 + 1] = y; pos[o * 3 + 2] = Z;
      aT[o * 4] = lat; aT[o * 4 + 1] = hw; aT[o * 4 + 2] = fade; aT[o * 4 + 3] = brk[k] ? 0 : Math.max(W, 0.4); aS[o] = s;
      const c = side[q]; aG[o * 4] = c.r; aG[o * 4 + 1] = c.g; aG[o * 4 + 2] = c.b;
    }
  }
  held0(pos, held, n, M);
  // talus : le pied rejoint le sol tel qu'il est dessiné, 12 cm dedans ; rien ne reste en l'air
  for (let k = 0; k < n; k++) for (const j of [0, M - 1]) {
    const q = j ? -1 : 1, o = k * M + j, edge = pos[(o + 2 * q) * 3 + 1], X = pos[o * 3], Z = pos[o * 3 + 2];
    let g = brk[k] ? edge - 0.25 : (env?.ground ? env.ground(X, Z) : edge - 0.5) - 0.12;
    g = Math.min(edge + 0.6, Math.max(edge - 6, g));
    const drop = edge - g;
    pos[o * 3 + 1] = g; pos[(o + q) * 3 + 1] = edge - drop * (drop > 0 ? 0.34 : 0.2);
    const op = brk[k] ? 1 : smooth(0.55, 1.1, drop);   // grand vide : talus plein ; sinon il se fond dans l'herbe
    for (let m = 0; m < 3; m++) aG[(o + m * q) * 4 + 3] = op;
  }
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < M - 1; j++) { const a = k * M + j; idx.push(a, a + 1, a + M, a + 1, a + M + 1, a + M); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(aT, 4)); g.setAttribute('aG', new THREE.BufferAttribute(aG, 4)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
// demi-largeur du goudron (ou des pavés) le plus proche sur le parcours, et distance (m) jusqu'à lui
function tarmac(r, s, i) {
  let best = 99, h = 0; const f = s / r.step;
  for (let j = Math.max(0, i - 3); j <= Math.min(r.n - 1, i + 3); j++) if (!natural(r.surf[j])) {
    const d = Math.max(0, f < j ? j - f : f - j - 1) * r.step; if (d < best) { best = d; const w = r.surfW[j]; h = r.surf[j] === 4 ? Math.max(2, w / 2 || 0) : w > 2 && w < 6.4 ? w / 2 : 3.2; }
  }
  return [h, best];
}
const VERGE = new THREE.Color(0x7b8a4a), GREEN = new THREE.Color(0x6f8f3e);

// ---------- matière ----------
// image 512 px qui se répète sans raccord : R, G = pente du relief (cailloux, grain), B = clair / foncé, A = grandes taches
let TEX = null;
function pebbles() {
  if (TEX) return TEX;
  const N = 512, h = new Float32Array(N * N), tone = new Float32Array(N * N).fill(0.5);
  let sd = 4242; const r = () => { sd = (Math.imul(sd, 1664525) + 1013904223) | 0; return (sd >>> 0) / 4294967296; };
  const per = (x, y, f, o) => {   // bruit périodique (f mailles sur l'image)
    const a = x / N * f, b = y / N * f, i = Math.floor(a), j = Math.floor(b); let u = a - i, v = b - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const H = (p, q) => hash((p % f) + o * 977, (q % f) + o * 131); return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, g = r(); h[i] = per(x, y, 24, 1) * 2.2 + per(x, y, 90, 2) * 1.6 + g * 0.8; tone[i] = 0.36 + 0.16 * per(x, y, 40, 3) + 0.1 * g; }
  // cailloux : dômes aplatis, orientés, beaucoup de petits et peu de gros
  for (let k = 0; k < 3400; k++) {
    const cx = r() * N, cy = r() * N, R = 1.3 + Math.pow(r(), 7) * 9, q = 0.6 + r() * 0.4, a = r() * 3.14, ca = Math.cos(a), sa = Math.sin(a), t = 0.42 + r() * 0.5, top = R * (0.4 + r() * 0.3), R1 = Math.ceil(R);
    for (let dy = -R1; dy <= R1; dy++) for (let dx = -R1; dx <= R1; dx++) {
      const u = (ca * dx + sa * dy) / R, v = (-sa * dx + ca * dy) / (R * q), d = Math.pow(Math.abs(u), 2.6) + Math.pow(Math.abs(v), 2.6); if (d >= 1) continue;
      const i = ((Math.floor(cy) + dy + N) % N) * N + ((Math.floor(cx) + dx + N) % N), z = 1.5 + top * Math.sqrt(1 - d);
      if (z > h[i]) { h[i] = z; tone[i] = t * (0.72 + 0.28 * (1 - d)) + (r() - 0.5) * 0.05; }
    }
  }
  const px = new Uint8Array(N * N * 4), b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, gx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], gy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    px[i * 4] = b8(0.5 - gx * 0.11); px[i * 4 + 1] = b8(0.5 - gy * 0.11); px[i * 4 + 2] = b8(tone[i]);
    px[i * 4 + 3] = b8(per(x, y, 7, 4) * 0.55 + per(x, y, 17, 5) * 0.3 + per(x, y, 41, 6) * 0.15);
  }
  TEX = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  TEX.wrapS = TEX.wrapT = THREE.RepeatWrapping; TEX.magFilter = THREE.LinearFilter; TEX.minFilter = THREE.LinearMipmapLinearFilter;
  TEX.generateMipmaps = true; TEX.anisotropy = 8; TEX.needsUpdate = true;
  return TEX;
}
//               clair     foncé     humide    force des cailloux, herbe au milieu
const LOOK = [null,
  [0xb7aa8e, 0x93866c, 0x6e614b, 1.0, 0.35],
  [0xa07f59, 0x7d6042, 0x584129, 0.8, 1.0],
  [0x8d6f4d, 0x6a5138, 0x4a3725, 0.65, 0.0]];
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const READS = `vec2 tP = vWp.xz; float tA = abs(vT.x), tW = vT.w;
      // deux lectures tournées des cailloux, trois échelles de taches : aucune répétition visible
      vec4 tC1 = texture2D(uPeb, vec2(0.857 * tP.x - 0.515 * tP.y, 0.515 * tP.x + 0.857 * tP.y) / 2.3);
      vec4 tC2 = texture2D(uPeb, vec2(0.454 * tP.x + 0.891 * tP.y, -0.891 * tP.x + 0.454 * tP.y) / 3.7 + 0.31);
      float tL1 = texture2D(uPeb, tP / 61.0).a, tL2 = texture2D(uPeb, tP.yx / 23.0 + 0.4).a, tL3 = texture2D(uPeb, tP / 7.3 + 0.7).a;
      vec2 tN1 = tC1.rg - 0.5, tN2 = tC2.rg - 0.5;
      tN1 = vec2(0.857 * tN1.x + 0.515 * tN1.y, -0.515 * tN1.x + 0.857 * tN1.y); tN2 = vec2(0.454 * tN2.x - 0.891 * tN2.y, 0.891 * tN2.x + 0.454 * tN2.y);
      float tK = smoothstep(0.4, 0.6, tL3);
      vec2 tN = mix(tN1, tN2, tK); float tTone = mix(tC1.b, tC2.b, tK);
`;
export function trackMaterial(code) {
  if (code === WORN) return wornMaterial();
  const [A, B, D, stone, grass] = LOOK[code], m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.25, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SEASON_U, { uPeb: { value: pebbles() } });
    sh.vertexShader = 'attribute vec4 aT; attribute vec4 aG; attribute float aS; varying float vS; varying vec4 vT; varying vec4 vG; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vG = aG; vS = aS; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying float vS; varying vec4 vT; varying vec4 vG; varying vec3 vWp; uniform sampler2D uPeb;\n' + SEA_GLSL + sh.fragmentShader
      .replace('#include <color_fragment>', `
${READS}      vec4 tF = texture2D(uPeb, vec2(0.6 * tP.x - 0.8 * tP.y, 0.8 * tP.x + 0.6 * tP.y) / 0.71);   // grain fin
      // ornières : tassées, plus fines et plus sombres, plus ou moins marquées, jamais tout à fait droites
      float tR = ${code === 3 ? 'tA / 0.34' : `(tA - ${rutPos(code).toFixed(2)} - (tL3 - 0.5) * 0.3) / (0.15 + 0.12 * tL2)`};
      float tRut = exp(-tR * tR) * mix(0.5, 1.0, smoothstep(0.35, 0.6, tL2)) * mix(0.6, 1.0, tW);
      vec3 tCol = mix(${lin(B)}, ${lin(A)}, smoothstep(0.34, 0.64, tL1 * 0.6 + tL3 * 0.4));
      float tDamp = smoothstep(0.55, 0.7, tL2 * 0.75 + tL1 * 0.25);
      tCol = mix(tCol, ${lin(D)}, 0.5 * tDamp + 0.62 * tRut * (1.0 - 0.5 * tDamp));
      // la terre du pays : la piste prend un peu la teinte du sol réel quand il est ocre ou rouge
      { float l = dot(vG.rgb, vec3(0.3, 0.55, 0.15)) + 0.001; tCol = mix(tCol, vG.rgb / l * mix(dot(tCol, vec3(0.3, 0.55, 0.15)), l * 1.6, 0.3), 0.72 * smoothstep(0.1, 0.4, (vG.r - vG.g) / l)); }
      { float l = dot(tCol, vec3(0.3, 0.55, 0.15)); tCol = mix(tCol, (tCol * 0.6 + vec3(l * 0.4)) * 1.75, uDry); }   // terre sèche tassée : plus claire que le sol, la piste se lit de loin
      float tSt = ${stone.toFixed(2)} * mix(0.35, 1.25, smoothstep(0.4, 0.62, tL3 * 0.6 + tL2 * 0.4)) * (1.0 - 0.75 * tRut);   // cailloux : par plages, rares dans les ornières
      tCol *= mix(1.0, 0.1 + 1.75 * tTone, clamp(tSt, 0.0, 1.0)) * (0.66 + 0.68 * tF.b);
      // sol du bas-côté, à la couleur du terrain
      vec3 tG = seaGround(vG.rgb, vWp) * (0.55 + 0.85 * tTone);
      // touffes au milieu
      float tMid = ${grass.toFixed(2)} * (1.0 - 0.75 * uDry) * tW * (1.0 - smoothstep(0.12, 0.42, tA + (tL3 - 0.5) * 0.5)) * smoothstep(0.42, 0.58, tL2 * 0.5 + tL3 * 0.5);
      tCol = mix(tCol, tG * vec3(0.8, 0.9, 0.7), 0.8 * tMid * smoothstep(0.25, 0.55, tTone + 0.15));
      tN = mix(tN, tF.rg - 0.5, 0.35 + 0.3 * tRut);
      // bord : dentelé, herbe et terre mêlées, puis fondu dans le sol
      float tO = tA - vT.y;   // > 0 : hors de la piste
      float tE = -tO + tW * ((tL3 - 0.5) * 1.5 + (tL2 - 0.5) * 0.7 + (tTone - 0.5) * 0.35);
      float tIn = mix(1.0, smoothstep(-0.16, 0.26, tE), step(0.01, tW));
      float tOut = 1.0 - smoothstep(0.25, 1.35, tO + (tL3 - 0.5) * 1.1 + (tTone - 0.5) * 0.5);
      tG = mix(tG, tCol, 0.45 * smoothstep(-0.9, 0.0, tE));
      float tSn = seaSnow(vWp, 0.0) * (1.0 - 0.8 * tRut) * mix(1.0, 0.55, tIn);
      diffuseColor.rgb = mix(mix(tG, tCol, tIn), SEA_SNOW, tSn);
      diffuseColor.a = max(tIn, max(tOut, vG.a));
      if (vT.z < 0.999) diffuseColor.a = tIn * smoothstep(0.0, 0.25, vT.z * 1.15 - 0.55 * tL3 - 0.55 * tTone);   // gravier éparpillé sur le goudron`)
      .replace('#include <normal_fragment_maps>', `
      normal = normalize(normal + (viewMatrix * vec4(tN.x, 0.0, tN.y, 0.0)).xyz * 1.5 * clamp(tSt + 0.2, 0.0, 1.2));`);
  };
  m.customProgramCacheKey = () => 'piste' + code;
  return m;
}

// Goudron usé et étroit (Maghreb, Afrique) : enrobé blanchi par le soleil, reprises plus sombres, bords rongés, terre et sable
// qui avancent sur la chaussée, marquage presque effacé seulement sur les routes larges. Les taches viennent du même bruit
// que les pistes, à plusieurs échelles : aucune fissure ni aucun motif qui se répète.
function wornMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SEASON_U, { uPeb: { value: pebbles() } });
    sh.vertexShader = 'attribute vec4 aT; attribute vec4 aG; attribute float aS; varying float vS; varying vec4 vT; varying vec4 vG; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vG = aG; vS = aS; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying float vS; varying vec4 vT; varying vec4 vG; varying vec3 vWp; uniform sampler2D uPeb;\n' + SEA_GLSL + sh.fragmentShader
      .replace('#include <color_fragment>', `
      ${READS}
      vec4 tF = texture2D(uPeb, vec2(0.6 * tP.x - 0.8 * tP.y, 0.8 * tP.x + 0.6 * tP.y) / 0.83);   // grain fin de l'enrobé
      vec3 tCol = mix(${lin(0x6b6863)}, ${lin(0x8b867d)}, smoothstep(0.34, 0.64, tL1 * 0.7 + tL3 * 0.3)) * (0.72 + 0.55 * tF.b);
      // traces de roues un peu polies
      float tR = (tA - 1.15 - (tL2 - 0.5) * 0.3) / 0.42; tCol *= 1.0 - 0.1 * exp(-tR * tR);
      // reprises de bitume : plaques nettes, plus sombres
      float tCe = floor(vS / 11.0), tH1 = seaH(vec2(tCe, 3.7)), tH2 = seaH(vec2(tCe, 9.1)), tH3 = seaH(vec2(tCe, 5.3));
      vec2 tRe = abs(vec2(mod(vS, 11.0) - 3.5 - 4.0 * tH2, vT.x - (tH3 - 0.5) * 3.4)) - vec2(0.5 + 2.6 * tH3, 0.35 + 0.75 * tH2) + (tTone - 0.5) * 0.12 + (tL3 - 0.5) * 0.25;
      float tPa = step(tH1, 0.34) * (1.0 - smoothstep(-0.03, 0.03, max(tRe.x, tRe.y))); tCol = mix(tCol, ${lin(0x5a5856)} * (0.72 + 0.55 * tF.b), 0.75 * tPa);
      // axe presque effacé, seulement si la route est assez large pour deux voies
      float tMk = step(3.0, vT.y) * (1.0 - smoothstep(0.05, 0.065, tA)) * step(mod(vS, 13.0), 3.0) * smoothstep(0.42, 0.62, tF.b * 0.4 + tL3 * 0.6);
      tCol = mix(tCol, vec3(0.55, 0.54, 0.5), 0.6 * tMk);
      vec3 tG = seaGround(vG.rgb, vWp), tDu = mix(tG, ${lin(0xa58d6c)}, 0.35);   // terre du pays, poussière
      float tO = tA - vT.y, tE = -tO + tW * ((tL3 - 0.5) * 2.2 + (tL2 - 0.5) * 1.1 + (tTone - 0.5) * 0.25) - 0.12 * tW;
      float tIn = mix(1.0, smoothstep(-0.03, 0.05, tE), step(0.01, tW));
      // nids-de-poule rares, près du bord
      float tHo = smoothstep(0.735, 0.75, tL3 * 0.8 + tL1 * 0.2) * (1.0 - smoothstep(0.5, 1.3, tE)) * tW; tIn *= 1.0 - tHo;
      // sable et terre qui avancent sur le goudron
      tCol = mix(tCol, tDu * (0.6 + 0.8 * tF.b), (0.08 + 0.6 * (1.0 - smoothstep(0.0, 0.55, tE)) * smoothstep(0.35, 0.65, tL2 * 0.5 + tL3 * 0.5) + 0.12 * smoothstep(0.5, 0.7, tL2)) * mix(0.4, 1.1, tTone));
      tCol *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.12, tE)) * tW;   // cassure de l'enrobé
      vec3 tSo = tDu * (0.5 + 0.95 * tTone) * mix(0.85, 1.1, tL3);
      float tOut = 1.0 - smoothstep(0.7, 1.6, tO + (tL3 - 0.5) * 1.0 + (tTone - 0.5) * 0.4);
      float tSt = 1.0 - tIn;
      diffuseColor.rgb = mix(mix(tSo, tCol, tIn), SEA_SNOW, seaSnow(vWp, 0.0) * (1.0 - 0.85 * tIn)) * diffuse;
      diffuseColor.a = max(tIn, max(tOut, vG.a)); if (tO < 0.0) diffuseColor.a = 1.0;
      tN = mix(tN, tF.rg - 0.5, tIn);`)
      .replace('#include <normal_fragment_maps>', `
      normal = normalize(normal + (viewMatrix * vec4(tN.x, 0.0, tN.y, 0.0)).xyz * mix(1.4, 0.55, tIn));`);
  };
  m.customProgramCacheKey = () => 'goudronuse';
  return m;
}

// ---------- herbes et cailloux du bord ----------
// points à garnir dans une case du couvert végétal : put(kind, x, y, z, taille, rotation) ; kind 0 = herbe, 2 = caillou
export function edgeCover(route, near, x0, z0, cell, density, rnd, put) {
  if (OLD_TRACK || !route.wild) return;
  for (const i of near) {
    if (i >= route.n - 1 || !natural(route.surf[i]) || route.wild[i] < 0.5) continue;
    if (route.x[i] < x0 || route.x[i] >= x0 + cell || route.z[i] < z0 || route.z[i] >= z0 + cell) continue;
    const c = route.surf[i], H = trackHalf(route, i), dx = route.x[i + 1] - route.x[i], dz = route.z[i + 1] - route.z[i], l = Math.hypot(dx, dz) || 1;
    const lush = 0.5 + 0.5 * noise(route.x[i] / 19 + 5, route.z[i] / 19), m = Math.round(route.step * density * (0.5 + 1.6 * lush));
    for (let k = 0; k < m; k++) {
      const t = rnd(), mid = c === 2 && rnd() < 0.16, sg = rnd() < 0.5 ? -1 : 1, u = rnd(), lat = mid ? (rnd() - 0.5) * 0.4 : sg * (H + 0.12 + u * u * 1.5), rock = !mid && rnd() < 0.2 + 0.5 * (route.dry || 0);
      if (route.dry && !rock && rnd() < route.dry * 0.75) continue;
      const x = route.x[i] + dx * t - dz / l * lat, z = route.z[i] + dz * t + dx / l * lat, e = route.e[i] + (route.e[i + 1] - route.e[i]) * t;
      put(rock ? 2 : 0, x, e, z, rock ? 0.12 + rnd() * rnd() * 0.45 : mid ? 0.16 + rnd() * 0.14 : 0.25 + rnd() * 0.4, rnd() * 6.28, mid ? 0 : Math.max(0, Math.abs(lat) - H) / BANK);
    }
  }
}
