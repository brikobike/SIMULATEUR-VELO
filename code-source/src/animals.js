// Animaux du bord de route : 14 espèces sculptées (tools/animaux : anatomie de profil → maillage d'un seul tenant,
// squelette, ombrage de contact). Fichier assets/animaux.bin compressé, demi-corps mis en miroir au chargement.
// Chaque animal = 1 seul maillage articulé (avant : 35 pièces), version légère au loin.
// Le pelage (taches, zébrures, laine, poil) est calculé dans le shader à partir de la pose de repos.
import * as THREE from 'three';
import BIN from './assets/animaux.bin';
import MONTAGNE from './assets/montagne.bin';   // renard, écureuil, belette (tools/animaux/montagne.py)
import MAROC from './assets/maroc.bin';   // dromadaire, fennec (tools/animaux/maroc.py)
import CHIEN from './assets/chien.bin';   // chien en laisse des passants (tools/passants/chien.py)

const NB = 24;
// l'étalonnage de l'image renforce les bruns (ils viraient à l'orange) : robes un peu plus sombres et moins vives à la source
const hex = (h) => { const c = new THREE.Color(h), q = c.getHSL({}); return c.setHSL(q.h, q.s * .86, q.l * (1 - .55 * q.s)); };
// speed : m/s en traversée ; herd : taille du troupeau ; L : longueur ; pat : 0 uni, 1 taches, 2 zébrures, 3 marcassin, 4 laine, 5 peau ridée
// robes : [couleur, 2e couleur, motif, part de taches]
const SP = {
  cow:      { L: 2.1, speed: 1.3, herd: [2, 5], coats: [['#a5673a'], ['#b98a56'], ['#1d1a19', '#ece7dd', 1, .5], ['#7d4326', '#ebe4d6', 1, .5], ['#d9cbb2'], ['#7a5236']] },
  zebu:     { L: 2.0, speed: 1.2, herd: [1, 4], coats: [['#c9c2b6'], ['#ddd5c8'], ['#96897a']] },
  buffalo:  { L: 2.2, speed: 1.1, herd: [1, 3], coats: [['#3a3838'], ['#2f2b2a']] },
  bison:    { L: 2.4, speed: 1.4, herd: [2, 5], coats: [['#5d3f28']] },
  goat:     { L: 1.0, speed: 2.4, herd: [3, 8], coats: [['#ded6c7'], ['#7c5534'], ['#2b2522'], ['#96653c', '#eee7da', 1, .5], ['#6d655e']] },
  sheep:    { L: 1.1, speed: 1.8, herd: [5, 12], coats: [['#d9cfbb', 0, 4], ['#cdc2ac', 0, 4]] },
  donkey:   { L: 1.35, speed: 1.5, herd: [1, 2], coats: [['#8a8178'], ['#5f4b3b']] },
  horse:    { L: 1.8, speed: 2.8, herd: [2, 4], coats: [['#7c421f'], ['#9a5c2c'], ['#b9b3aa'], ['#2b221d']] },
  zebra:    { L: 1.5, speed: 3.2, herd: [3, 8], coats: [['#eeeae0', '#1b1716', 2]] },
  deer:     { L: 1.3, speed: 4, herd: [1, 3], coats: [['#8f6240'], ['#7f573a']] },
  elk:      { L: 2.2, speed: 2.2, herd: [1, 1], coats: [['#463223']] },
  reindeer: { L: 1.5, speed: 2.5, herd: [3, 7], coats: [['#7d6a58'], ['#8f7f6d']] },
  elephant: { L: 3.0, speed: 1.6, herd: [2, 5], coats: [['#85807a', 0, 5], ['#8d8175', 0, 5]] },
  dog:      { L: 0.9, speed: 1.4, herd: [1, 1], coats: [['#c9a878'], ['#2a2524'], ['#7a4a2c'], ['#e4ddd0', '#7a4a30', 1, .5], ['#8d8780']] },
  // petite faune des hauteurs enneigées : petit = près du bord, craintif, saute au lieu de trotter (bond)
  fox:      { L: 0.95, speed: 3.4, herd: [1, 1], petit: true, pas: 1.0, coats: [['#b8622c'], ['#a9562a'], ['#bd7038']] },
  squirrel: { L: 0.45, speed: 2.4, herd: [1, 2], petit: true, bond: true, pas: 1.1, coats: [['#8a4322'], ['#6f3a22'], ['#4a2c1e']] },
  weasel:   { L: 0.45, speed: 2.6, herd: [1, 1], petit: true, bond: true, pas: 1.2, coats: [['#8a5a34'], ['#7a4c2b']] },
  // Maroc (Patrick, 2026-12-30) : dromadaire et fennec
  dromedary: { L: 2.3, speed: 1.6, herd: [2, 5], coats: [['#c3a27c'], ['#a98660'], ['#d8c6a8'], ['#7d5f45']] },
  fennec:   { L: 0.6, speed: 3.0, herd: [1, 2], petit: true, pas: 0.9, coats: [['#dcc198'], ['#d3b487'], ['#e2cba6']] },
  boar:     { L: 1.3, speed: 4.2, herd: [1, 3], coats: [['#54453a'], ['#625144']] },
};
export const SPECIES = SP;

// ---------- lecture ----------
let DATA = null;
export const animalsReady = () => !!DATA;
export const animalsLoading = (async () => {
  const lire = async (bin) => {
    const b = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); for (const k in meta) Object.assign(meta[k], { b, o: 4 + n, r: SP[k]?.L * .9 }); return meta;
  };
  DATA = { meta: { ...await lire(BIN), ...await lire(CHIEN), ...await lire(MONTAGNE), ...await lire(MAROC) } };
})().catch(e => console.warn('animaux indisponibles', e));

// demi-corps + pièces centrales → géométrie complète ; les bois des mâles sont en fin d'index
const FLIP = Array.from({ length: NB }, (_, i) => i < 6 ? i : i < 9 ? i + 3 : i < 12 ? i - 3 : i < 15 ? i + 3 : i < 18 ? i - 3 : i === 18 ? 19 : i === 19 ? 18 : i);
function buildGeo(m, lod) {
  const { b, o } = m, [half, mid] = m.l[lod], P = [[half, 1], [half, -1]]; if (mid) P.push([mid, 1]);
  let nv = 0, nt = 0; for (const [p] of P) { nv += p[0]; nt += p[1]; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), ex = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(nt * 3) : new Uint16Array(nt * 3);
  let v0 = 0, w0 = 0, w1 = 0; for (const [p] of P) w1 += p[2] * 3;       // corps d'abord, bois ensuite
  const body = w1;
  for (const [p, s] of P) {
    const [n, t, tb, op, on, oc, ob, ow, oa, oi] = p;
    const pp = new Int16Array(b, o + op, n * 4), nn = new Int8Array(b, o + on, n * 3), cc = new Uint8Array(b, o + oc, n * 4), bb = new Uint8Array(b, o + ob, n * 4), ww = new Uint8Array(b, o + ow, n * 4), aa = new Uint8Array(b, o + oa, n), ii = new Int16Array(b, o + oi, t * 3);
    let x = 0, y = 0, z = 0, h = 0;
    for (let i = 0; i < n; i++) {
      const v = v0 + i; x = (x + pp[i]) << 16 >> 16; y = (y + pp[n + i]) << 16 >> 16; z = (z + pp[2 * n + i]) << 16 >> 16; h = (h + pp[3 * n + i]) << 16 >> 16;
      pos[v * 3] = s * x * m.q; pos[v * 3 + 1] = y * m.q; pos[v * 3 + 2] = z * m.q;
      nor[v * 4] = s * nn[i]; nor[v * 4 + 1] = nn[n + i]; nor[v * 4 + 2] = nn[2 * n + i];
      for (let k = 0; k < 4; k++) { col[v * 4 + k] = cc[k * n + i]; si[v * 4 + k] = s < 0 ? FLIP[bb[k * n + i]] : bb[k * n + i]; sw[v * 4 + k] = ww[k * n + i]; }
      ex[v * 2] = aa[i] / 255; ex[v * 2 + 1] = h / 400;
    }
    let q = 0; const tri = new Array(3);
    for (let i = 0; i < t; i++) {
      for (let k = 0; k < 3; k++) { q = (q + ii[i * 3 + k]) & 65535; tri[k] = v0 + q; }
      const w = i < tb ? w0 : w1; idx[w] = tri[0]; idx[w + 1] = tri[s < 0 ? 2 : 1]; idx[w + 2] = tri[s < 0 ? 1 : 2];
      if (i < tb) w0 += 3; else w1 += 3;
    }
    v0 += n;
  }
  const mk = (n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', A.position); g.setAttribute('normal', A.normal); g.setAttribute('aCol', A.aCol); g.setAttribute('aEx', A.aEx); g.setAttribute('skinIndex', A.skinIndex); g.setAttribute('skinWeight', A.skinWeight);
    g.setIndex(n === idx.length ? A.index : new THREE.BufferAttribute(idx.slice(0, n), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, m.h * 0.5, 0), Math.max(m.h * 1.6, m.r || 0)); return g;
  };
  const A = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), aCol: new THREE.BufferAttribute(col, 4, true), aEx: new THREE.BufferAttribute(ex, 2), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true), index: new THREE.BufferAttribute(idx, 1) };
  const female = mk(body); return { female, male: body < idx.length ? mk(idx.length) : female };
}
const GEO = new Map();
function geos(kind, lod) { const k = kind + lod; let g = GEO.get(k); if (!g) GEO.set(k, g = buildGeo(DATA.meta[kind], lod)); return g; }

// ---------- pelage ----------
let NOISE = null;
function furNoise() {      // r : poils (stries le long de v), g : mèches, b : nuages doux
  if (NOISE) return NOISE;
  const S = 256, d = new Uint8Array(S * S * 4); let s = 7; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const lat = (nx, ny) => { const g = new Float32Array(nx * ny); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => { const u = x * nx, v = y * ny, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = a * a * (3 - 2 * a), h = b * b * (3 - 2 * b), q = (i, j) => g[(j % ny) * nx + (i % nx)]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - h) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * h; }; };
  const a1 = lat(128, 20), a2 = lat(90, 12), b1 = lat(36, 10), b2 = lat(18, 7), c1 = lat(5, 5), c2 = lat(11, 11), c3 = lat(24, 24);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, o = (y * S + x) * 4; d[o] = 255 * (a1(u, v) * .55 + a2(u, v) * .45); d[o + 1] = 255 * (b1(u, v) * .6 + b2(u, v) * .4); d[o + 2] = 255 * (c1(u, v) * .55 + c2(u, v) * .3 + c3(u, v) * .15); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return NOISE = t;
}
const VERT = `
attribute vec4 aCol; attribute vec2 aEx; varying vec4 vACol; varying vec2 vAEx; varying vec3 vRest; varying vec3 vRestN;`;
const FRAG = `
varying vec4 vACol; varying vec2 vAEx; varying vec3 vRest; varying vec3 vRestN;
uniform sampler2D uFur; uniform vec3 uBase; uniform vec3 uTwo; uniform vec4 uPat; uniform vec3 uGeo;
float gHair; float gCoat; float gEye;
vec3 tri(vec3 p, float s, float st) {        // stries : vers l'arrière sur le corps, vers le bas sur les pattes
  vec3 w = pow(abs(vRestN), vec3(3.)); w /= w.x + w.y + w.z; float low = smoothstep(uGeo.x * .55, uGeo.x * .40, p.y);
  vec2 side = mix(vec2(p.y + p.z * .25, p.z), vec2(p.z, p.y), low);
  vec2 k = vec2(s, s * st);
  return texture2D(uFur, side * k).rgb * w.x + texture2D(uFur, p.xz * k).rgb * w.y + texture2D(uFur, vec2(p.x, p.y) * k).rgb * w.z;
}`;
const COLOR = `
{
  vec3 P = vRest; float sz = 1. / uGeo.y;
  vec3 hair = tri(P, 2.6 * sz, .55), big = tri(P + 3.7, .9 * sz, .9), cloud = tri(P + uPat.z, .42 * sz, 1.);
  float pat = uPat.x; vec3 c = uBase; float d = 0.;
  if (pat > .5 && pat < 1.5) {               // grandes taches à bord net, ventre et bas des pattes clairs
    vec2 q = vec2(P.z * .55, P.y * .5 + P.x * .35) * sz + uPat.z;
    float n = texture2D(uFur, q * .33 + vec2(0., .13)).b * .75 + texture2D(uFur, q * 1.1).b * .25 + (hair.r - .5) * .05;
    n += smoothstep(.62, .40, P.y / uGeo.x) * .16 - .06;
    c = mix(uBase, uTwo, smoothstep(-.012, .012, n - uPat.y));
  } else if (pat > 1.5 && pat < 2.5) {        // zébrures
    float a = sin(vAEx.y * 3.1416 + (cloud.b - .5) * 2.2), w = fwidth(a) + .10;
    c = mix(uBase, uTwo, smoothstep(-w, w, a - .02 + smoothstep(.0, -.75, vRestN.y) * .9));
  } else if (pat > 2.5 && pat < 3.5) {        // marcassin : rayures claires en long
    float a = atan(P.y - uGeo.x * .60, abs(P.x) + .02) + (cloud.b - .5) * .25;
    float s = smoothstep(.10, .45, sin(a * 7.5 + .6)) * smoothstep(-.35, .1, a) * smoothstep(1.55, 1.25, a) * smoothstep(.62, .45, P.z);
    c = mix(uBase * 1.25, uTwo, s * .8);
  }
  c *= 1. + (cloud.b - .5) * .45;
  float furK = pat > 3.5 ? .45 : 1.;
  c *= 1. + ((hair.r - .5) * .55 + (big.g - .5) * .38) * furK;
  c *= mix(.86, 1.05, smoothstep(-.6, .7, vRestN.y));
  if (pat > 4.5) { float wr = abs(tri(P, 2.4, 1.6).g - .5) * 2.; c *= .86 + .18 * smoothstep(.0, .25, wr); }
  if (pat > 3.5 && pat < 4.5) { float w = tri(P * 1.7, 5.5, 1.).b; c *= .86 + .26 * smoothstep(.25, .7, w); }
  gCoat = vACol.a; gEye = step(vACol.a, .01) * step(vACol.r + vACol.g + vACol.b, .055);
  vec3 own = pow(vACol.rgb, vec3(2.2)) * mix(1. + (hair.r - .5) * .4 + (big.g - .5) * .2, 1., gEye);
  c = mix(own, c, vACol.a);
  float ao = vAEx.x; c *= mix(vec3(ao * .82, ao * .80, ao * .80), vec3(1.), smoothstep(.0, 1., ao));
  gHair = mix(hair.r + big.g * .8, big.g * 2.4, step(3.5, pat));
  diffuseColor.rgb = c;
}`;
const MATS = new Map();
function material(kind, coat, young) {
  const key = kind + coat + (kind === 'boar' && young); let m = MATS.get(key); if (m) return m;
  let [c0, c1, pat = 0, cut = .5] = SP[kind].coats[coat]; if (kind === 'boar' && young) { c0 = '#6d4c30'; c1 = '#c79a60'; pat = 3; }
  const H = DATA.meta[kind].h, U = { uFur: { value: furNoise() }, uBase: { value: hex(c0) }, uTwo: { value: hex(c1 || c0) }, uPat: { value: new THREE.Vector4(pat, cut, 0, 0) }, uGeo: { value: new THREE.Vector3(H, Math.sqrt(H / 1.5), pat > 3.5 && pat < 4.5 ? .9 : pat > 4.5 ? .8 : .28) } };
  m = new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide, shadowSide: THREE.FrontSide }); m.userData.U = U;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\n vACol = aCol; vAEx = aEx; vRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FRAG).replace('#include <color_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .12, gEye);')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))      // mèches et oreilles : même éclairage des deux côtés
      .replace('#include <normal_fragment_maps>', `{ // relief du poil
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float far = smoothstep(26., 8., length(vViewPosition));
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); float hh = gHair * .0045 * uGeo.y * uGeo.z * far * (1. - gEye);
        vec3 g = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2); normal = normalize(max(abs(det), 1e-9) * normal - g); }`)
      .replace('#include <opaque_fragment>', `{ // poil éclairé à contre-jour sur le contour
        float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); outgoingLight *= 1. + rim * .55 * gCoat; }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'animal1';
  MATS.set(key, m); return m;
}

// ---------- squelette et allures ----------
const PARENT = [-1, 0, 1, 2, 0, 4, 0, 6, 7, 0, 9, 10, 0, 12, 13, 0, 15, 16, 3, 3, 3, 20, 21, 22];
const LODFAR = 32;          // m : au-delà, version légère
const GRAZE = new Map();    // angles d'encolure pour poser le museau au sol, par espèce
function grazePose(kind, J) {
  let g = GRAZE.get(kind); if (g) return g;
  // l'encolure s'abaisse en deux fois, la tête garde environ 65° vers le bas ; on cherche l'angle qui amène le museau à 4 cm du sol
  const ang = { boar: .42, elephant: .95, elk: .72, deer: .75, reindeer: .70, cow: .92, zebu: .92, buffalo: .62, bison: 1.0, goat: .72, sheep: .78, fox: .22, squirrel: .42, weasel: .20, dromedary: .16, fennec: .24 }[kind] || .93;
  const len = { boar: .5, cow: .5, zebu: .56, buffalo: .5, bison: .57, horse: .6, donkey: .54, zebra: .58, elk: .74, dog: .19, deer: .38, reindeer: .4, goat: .275, sheep: .275, fox: .24, squirrel: .085, weasel: .07, dromedary: .45, fennec: .13 }[kind] || .5;
  const rot = (p, c, a) => { const y = p[1] - c[1], z = p[2] - c[2], cs = Math.cos(a), sn = Math.sin(a); return [0, c[1] + y * cs - z * sn, c[2] + y * sn + z * cs]; };
  const want = kind === 'boar' || SP[kind].petit ? .75 : 1.15;
  let best = 1e9;
  for (let a = 0; a < 2.3; a += .01) {
    const a1 = a * .55, a2 = a * .45, j2 = rot(J[2], J[1], a1), j3 = rot(rot(J[3], J[2], a2), J[2], 0), q = rot([0, J[2][1] + (j3[1] - J[2][1]), J[2][2] + (j3[2] - J[2][2])], J[1], a1);
    const y = q[1] - Math.sin(want) * len, e = Math.abs(y - .03); if (e < best) { best = e; g = [a1, a2, want - ang - a]; }
  }
  GRAZE.set(kind, g); return g;
}
// male : bois / défenses ; seed : robe
export function makeAnimal(kind, young = false, male = false, seed = 1) {
  if (!SP[kind]) kind = 'cow';
  const meta = DATA.meta[kind], J = meta.J, root = new THREE.Group(), coat = seed % SP[kind].coats.length;
  const always = ['reindeer', 'goat', 'cow', 'zebu', 'buffalo', 'bison'].includes(kind), horned = (male || always) && !young;
  const pick = (l) => geos(kind, l)[horned ? 'male' : 'female'];
  const mat = material(kind, coat, young);
  const bones = J.map(() => new THREE.Bone());
  bones.forEach((b, i) => { const p = PARENT[i], j = J[i]; if (p < 0) b.position.set(0, 0, 0); else { b.position.set(j[0] - J[p][0], j[1] - J[p][1], j[2] - J[p][2]); bones[p].add(b); } });
  const inv = J.map((j, i) => new THREE.Matrix4().makeTranslation(i ? -j[0] : 0, i ? -j[1] : 0, i ? -j[2] : 0));
  const sk = new THREE.Skeleton(bones, inv), mesh = new THREE.SkinnedMesh(pick(0), mat);
  root.add(bones[0], mesh); mesh.bind(sk, new THREE.Matrix4()); mesh.castShadow = true; mesh.receiveShadow = false;
  mesh.boundingSphere = mesh.geometry.boundingSphere; mesh.name = 'animal';
  // taches différentes pour chaque animal
  const off = (seed * 0.37) % 7; mesh.onBeforeRender = () => { const u = mat.userData.U.uPat.value; if (u.z !== off) { u.z = off; mat.uniformsNeedUpdate = true; } };
  let s = 1;
  if (young) { s = kind === 'boar' ? .40 : .56; const k = kind === 'elephant' ? 1.05 : 1.16; bones[3].scale.setScalar(k); }
  else s = (male && kind !== 'horse' ? 1.06 : 1) * (.95 + (seed * .618 % 1) * .1);
  root.scale.setScalar(s);
  const legs = [6, 9, 12, 15], leg = J[6][1], [g1, g2, g3] = grazePose(kind, J);
  const el = kind === 'elephant', boar = kind === 'boar', bond = !!SP[kind].bond, guet = kind === 'fox' || kind === 'fennec';
  let phase = Math.random(), t = Math.random() * 60, down = 0, look = 0, nextLook = 2 + Math.random() * 6, lookT = 0, v = 0, lod = 0;
  root.userData.setLod = (d) => { const l = d > LODFAR * (lod ? .9 : 1) ? 1 : 0; if (l !== lod) { lod = l; mesh.geometry = pick(l); } };
  root.userData.dispose = () => sk.dispose();
  root.userData.mesh = mesh;
  root.userData.animate = (dt, speed, grazing) => {
    t += dt; v += (speed / s - v) * Math.min(1, dt * 6);
    const move = Math.min(1, v / (leg * .5)), trot = Math.max(0, Math.min(1, (v - leg * 1.7) / (leg * .9))), duty = .64 - trot * .16;
    const amp = move * Math.min(.52, .22 + v / leg * .13), stride = 2 * leg * Math.sin(Math.max(amp, .05)) / duty;
    phase = (phase + dt * v / stride) % 1;
    for (let k = 0; k < 4; k++) {
      const hindL = k > 1, walk = bond ? [.5, .56, 0, .06][k] : [.25, .75, 0, .5][k], tr = bond ? walk : [.5, 0, 0, .5][k];
      let ph = phase + walk + (tr + (k === 1 && !bond ? 1 : 0) - walk) * trot; ph -= Math.floor(ph);
      let a, lift = 0;
      if (ph < duty) a = 1 - 2 * ph / duty;                                     // appui : le sabot recule avec le sol
      else { const u = (ph - duty) / (1 - duty); a = -1 + 2 * (u * u * (3 - 2 * u)); lift = Math.sin(Math.PI * Math.min(1, u * 1.08)); }
      const A = bones[legs[k]], B = bones[legs[k] + 1], C = bones[legs[k] + 2], ang = Math.asin(Math.sin(amp) * a), f = lift * move * (el ? .55 : 1);
      A.rotation.x = -ang - f * (hindL ? .32 : .22);
      if (hindL) { B.rotation.x = f * .75; C.rotation.x = f * .35; }             // le jarret plie, le canon part vers l'arrière
      else { B.rotation.x = f * (.95 + trot * .35); C.rotation.x = f * .75; }    // le genou plie
    }
    const bob = Math.sin(phase * Math.PI * 4) * move;
    bones[0].position.y = -leg * (1 - Math.cos(amp * .6)) * .6 + bob * leg * (.008 + trot * .02);
    bones[0].rotation.z = Math.sin(phase * Math.PI * 2) * move * .018 * (1 - trot);
    if (bond) {      // écureuil, belette : petits bonds, le dos se cambre puis s'allonge
      const u = Math.sin(phase * Math.PI * 2); bones[0].position.y += Math.max(0, u) * leg * .9 * move; bones[0].rotation.x = -Math.cos(phase * Math.PI * 2) * .20 * move;
    }
    // tête : broute, relève la tête de temps en temps
    nextLook -= dt; if (nextLook < 0) { look = look ? 0 : 1; nextLook = look ? (guet ? 5 : 2) + Math.random() * 4 : guet || bond ? 2 + Math.random() * 3 : 6 + Math.random() * 12;   // le renard guette plus qu'il ne flaire
      lookT = (Math.random() - .5) * 1.1; }
    const goal = el ? 0 : grazing && !look ? 1 : 0; down += (goal - down) * Math.min(1, dt * 1.6);
    const chew = down * Math.sin(t * 2.3) * .03, sway = Math.sin(phase * Math.PI * 4 + .6) * move * .035, d = down * down * (3 - 2 * down);
    bones[1].rotation.x = g1 * d + sway + (boar ? 0 : .03 * Math.sin(t * .7)); bones[2].rotation.x = g2 * d - sway * .5;
    bones[3].rotation.x = g3 * d + chew;
    const yaw = (look && grazing ? lookT : Math.sin(t * .4) * .12) * (1 - d) + Math.sin(t * .5) * .16 * d;
    bones[1].rotation.y += (yaw * .45 - bones[1].rotation.y) * Math.min(1, dt * 2.5); bones[2].rotation.y = bones[1].rotation.y * .8; bones[3].rotation.y = bones[1].rotation.y * .6;
    // queue, oreilles, trompe
    const sw = Math.sin(t * 1.9) * (.5 + .5 * Math.sin(t * .37)); bones[4].rotation.z = sw * .28; bones[5].rotation.z = Math.sin(t * 1.9 - .8) * .3 * (.5 + .5 * Math.sin(t * .37)); bones[4].rotation.x = move * trot * .5;
    if (el) { const fl = Math.sin(t * 1.3) * .16 + .1; bones[18].rotation.y = -fl; bones[19].rotation.y = fl; for (let k = 0; k < 4; k++) { bones[20 + k].rotation.x = Math.sin(t * .8 - k * .6) * .09 + (k - 1.5) * .02; bones[20 + k].rotation.z = Math.sin(t * .55 - k * .5) * .06; } }
    else { const fk = Math.pow(Math.max(0, Math.sin(t * .9)), 18), f2 = Math.pow(Math.max(0, Math.sin(t * 1.17 + 2)), 18); bones[18].rotation.z = fk * .35 * Math.sin(t * 22); bones[19].rotation.z = f2 * .35 * Math.sin(t * 22); }
  };
  return root;
}
