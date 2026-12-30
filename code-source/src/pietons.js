// Silhouettes des passants (tools/passants : corps MakeHuman CC0 habillés) : 7 modèles, deux niveaux de détail.
// Tout le monde est dessiné en « exemplaires » : un seul dessin par modèle, quel que soit le nombre de passants.
// Les poses (marche, poussette, laisse, arrêt, discussion, assis) sont calculées une fois au chargement et rangées dans une image ;
// c'est la carte graphique qui plie les jambes : presque rien à calculer à chaque image.
import * as THREE from 'three';
import BIN from './assets/passants.bin';
import NOMADES from './assets/nomades.bin';   // nomades du Maroc (nomades.js)

const NB = 19, NF = 24, PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 13, 0, 15, 16, 17];
export const CLIPS = ['walk', 'push', 'leash', 'stand', 'talk', 'sit', 'phone'], CLIP = Object.fromEntries(CLIPS.map((c, i) => [c, i]));
const D = Math.PI / 180;
let DATA = null;
export const pietonsLoading = (async () => {
  const lire = async (bin) => {
    const b = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); for (const k in meta) Object.assign(meta[k], { b, o: 4 + n }); return meta;
  };
  DATA = { meta: { ...await lire(BIN), ...await lire(NOMADES) } };
})().catch(e => console.warn('passants indisponibles', e));
export const pietonsPrets = () => !!DATA;
export const MODELES = ['homme', 'femme', 'robe', 'papi', 'mamie', 'garcon', 'fille'];

// ---------- poses ----------
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const cyc = (K, p) => {   // courbe fermée passant par [phase, valeur], raccords doux
  p -= Math.floor(p); let i = 0; while (i < K.length - 1 && K[i + 1][0] <= p) i++;
  const a = K[i], b = K[i + 1] || [K[0][0] + 1, K[0][1]], z = K[i - 1] || [K[K.length - 1][0] - 1, K[K.length - 1][1]], c = K[i + 2] || (K[i + 1] ? [K[0][0] + 1, K[0][1]] : [K[1][0] + 1, K[1][1]]);
  const h = b[0] - a[0], t = (p - a[0]) / h, m0 = (b[1] - z[1]) / (b[0] - z[0]) * h, m1 = (c[1] - a[1]) / (c[0] - a[0]) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * m1;
};
// marche (Patrick, 2026-12-30 : « revoir la démarche des piétons » : jambes croisées sur une ligne, pieds qui glissent, bras raides) :
// on place les pieds (talon posé, pied à plat, déroulé sur la pointe, puis passage devant), le pied d'appui ne bouge pas par rapport au sol
// et la jambe se plie pour l'atteindre. Phase 0 = talon gauche posé.
const APPUI = 0.62;   // part du pas où le pied touche le sol
const PIED = [[0, 17], [0.05, 8], [0.1, 0], [0.33, 0], [0.45, -13], [0.54, -34], [0.62, -60], [0.69, -55], [0.8, -14], [0.89, 10], [0.95, 17]];   // inclinaison du pied (degrés, > 0 : pointe levée)
// foulée (en longueurs de jambe), écart entre les chevilles (m), balancement des bras (degrés), pointe des pieds vers l'extérieur (degrés)
const ALLURE = { homme: [1.50, 0.18, 23, 7], femme: [1.46, 0.155, 22, 5], robe: [1.38, 0.145, 19, 4], papi: [1.14, 0.19, 13, 10], mamie: [1.06, 0.17, 11, 8], garcon: [1.52, 0.135, 27, 5], fille: [1.46, 0.125, 25, 4], berger: [1.22, 0.17, 15, 8], nomade: [1.14, 0.15, 12, 5], mhomme: [1.26, 0.17, 19, 7], mpapi: [1.0, 0.18, 11, 10], mfille: [1.22, 0.12, 20, 4] };
const VOUTE = { papi: 9, mamie: 11, mpapi: 9 };
function pose(clip, p, nom) {
  const R = Array.from({ length: NB }, () => [0, 0, 0]), s = Math.sin(p * 2 * Math.PI), c = Math.cos(p * 2 * Math.PI), v = VOUTE[nom] || 0;
  const arm = (cote, flex, coude, ecart = -0.14, tourne = 0) => { const b = cote > 0 ? 5 : 8; R[b] = [-flex * D, tourne * cote * D, cote * ecart]; R[b + 1] = [-coude * D, 0, 0]; R[b + 2] = [0, 0, 0]; }, paume = (b, q) => {   // tourne la paume vers la cuisse, autour de l'avant-bras
    const o = b === 5 ? 1 : -1, ax = new THREE.Vector3(-o * 0.09, 0.97, -0.22).normalize(), t = (d) => new THREE.Quaternion().setFromAxisAngle(ax, -o * d * D); R[b + 1] = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), R[b + 1][0]).multiply(t(q * 0.45)); R[b + 2] = t(q * 0.55); };
  R[1][0] = v * 0.5 * D; R[2][0] = v * 0.7 * D; R[4][0] = -v * 0.9 * D;
  if (clip === 'walk' || clip === 'push' || clip === 'leash') {
    // bassin et buste tournent en sens contraire, le regard reste devant ; les jambes sont pliées ensuite (marcher)
    const a = ALLURE[nom][2], e = a / 22, bas = (q) => { const x = Math.cos((q - 0.03) * 2 * Math.PI); return [1 - x * a * (x > 0 ? 0.85 : 1), 16 - x * 8 * e + 3 * Math.sin(q * 2 * Math.PI)]; };
    R[0][1] = -c * 5 * e * D; R[0][2] = Math.sin((p - 0.03) * 2 * Math.PI) * 2.6 * D; R[1][2] = -R[0][2] * 0.7; R[2][2] = -R[0][2] * 0.5; R[1][1] = c * 5 * e * D; R[2][1] = c * 6 * e * D; R[4][1] = -c * 6 * e * D; R[1][0] += 2.5 * D; R[2][0] += Math.cos(p * 4 * Math.PI) * 0.8 * D; R[4][0] -= 2 * D;
    const g = bas(p), d = bas(p + 0.5), ec = nom === 'homme' || nom === 'papi' ? -0.09 : -0.12; arm(1, g[0], g[1], ec, -6); arm(-1, d[0], d[1], ec, -6); if (clip !== 'push') { paume(5, 55); paume(8, 55); }
    if (clip === 'push') { R[2][1] = -R[1][1] - R[0][1]; R[4][1] = 0; arm(1, 31, 52, -0.24, 0); arm(-1, 31, 52, -0.24, 0); R[2][0] += 4 * D; }
    if (clip === 'leash') { arm(-1, 12 + s * 2, 34, -0.16); paume(8, 55); }
  } else if (clip === 'sit') {
    for (const [b, d] of [[11, 1], [15, -1]]) { R[b] = [-86 * D, d * 0.07, 0]; R[b + 1][0] = 84 * D; R[b + 2][0] = 2 * D; }
    R[1][0] += (3 + s * 0.8) * D; R[4][1] = Math.sin(p * 2 * Math.PI) * 0.45; R[4][0] += 4 * D; arm(1, 22, 38, -0.2); arm(-1, 22, 38, -0.2);   // mains sur les cuisses
  } else {
    // debout : appui qui passe d'une jambe à l'autre
    const w = s * 0.5 + 0.5; R[0][2] = (w - 0.5) * 5 * D; R[11][2] = -R[0][2] + 0.03; R[15][2] = -R[0][2] - 0.03; R[1][2] = -R[0][2]; R[11][0] = -6 * (1 - w) * D; R[12][0] = 11 * (1 - w) * D; R[13][0] = -5 * (1 - w) * D; R[15][0] = -6 * w * D; R[16][0] = 11 * w * D; R[17][0] = -5 * w * D;
    R[4][1] = Math.sin(p * 2 * Math.PI + 1) * (clip === 'phone' ? 0.08 : 0.32); arm(1, 2 + s, 3, -0.13); arm(-1, 2 - s, 5, -0.13);
    if (clip === 'talk') { arm(-1, 22 + 9 * Math.sin(p * 4 * Math.PI), 70 + 16 * Math.sin(p * 6 * Math.PI + 1), -0.1, 14); R[4][0] += 4 * Math.sin(p * 6 * Math.PI) * D; }
    if (clip === 'phone') { arm(-1, 34, 92, -0.2, 26); R[4][0] += 20 * D; R[3][0] = 6 * D; }
  }
  return R;
}
// jambes de la marche : place le bassin et les pieds, puis plie hanches et genoux ; R est complété avec des quaternions
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), base = (t, x) => { const a = t.clone().normalize(), b = x.clone().addScaledVector(a, -x.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b)); };
function pied(J, b, p, S, larg, ouvre) {   // cheville (repère du sol, bassin en z = 0) et inclinaison
  p -= Math.floor(p); const cote = b === 11 ? 1 : -1, A = J[b + 2], T = J[b + 3], w = cyc(PIED, p) * D, z0 = S * 0.238; let z, haut = 0;
  if (p < APPUI) z = z0 - S * p; else { const t = (p - APPUI) / (1 - APPUI), a = z0 - S * APPUI, m = -S * (1 - APPUI), t2 = t * t, t3 = t2 * t; z = (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * z0 + (t3 - t2) * m; haut = S * 0.05 * Math.sin(Math.PI * t ** 0.62) ** 2; }
  // tourne autour du talon (pointe levée) ou de l'avant du pied (talon levé)
  const pv = w > 0 ? -0.045 : T[2] - A[2], cw = Math.cos(w), sw = Math.sin(w), py = w > 0 ? 0 : T[1], y = py + cw * (A[1] - py) - sw * pv, dz = pv - sw * (A[1] - py) - cw * pv, o = ouvre * cote * D;
  return { a: V3(cote * larg / 2 + Math.sin(o) * dz, y + haut, z + Math.cos(o) * dz), w, o, t: p < APPUI && w < 0 ? 0 : w < 0 ? w * Math.min(1, (p - APPUI) / 0.12) : w };
}
export function marcher(J, R, p, nom) {
  const [f, larg, , ouvre] = ALLURE[nom], v = (i, j) => V3(J[j][0] - J[i][0], J[j][1] - J[i][1], J[j][2] - J[i][2]), l1 = v(11, 12).length(), l2 = v(12, 13).length(), L = l1 + l2, S = f * L, X = V3(1, 0, 0);
  const bassin = (q) => { const e = ALLURE[nom][2] / 22; return new THREE.Quaternion().setFromEuler(_e.set(0, -Math.cos(q * 2 * Math.PI) * 5 * e * D, Math.sin((q - 0.03) * 2 * Math.PI) * 2.6 * D)); };
  const lat = (q) => Math.sin((q - 0.05) * 2 * Math.PI) * larg * 0.2, vague = (q) => -Math.cos((q - 0.03) * 4 * Math.PI) * 0.013 * L / 0.85, zh = J[11][2] - J[0][2], hanche = (q, b) => v(0, b).applyQuaternion(bassin(q)).add(V3(lat(q), 0, -zh));
  // hauteur du bassin : la plus haute où les deux jambes atteignent toujours leur pied
  const H = marcher.H ||= {}; if (H[nom] === undefined) { let h = 9; for (let i = 0; i < 48; i++) for (const [b, d] of [[11, 0], [15, 0.5]]) { const q = i / 48, F = pied(J, b, q + d, S, larg, ouvre), h0 = hanche(q, b), dx = F.a.x - h0.x, dz = F.a.z - h0.z; h = Math.min(h, F.a.y + Math.sqrt((L * 0.997) ** 2 - dx * dx - dz * dz) - h0.y - vague(q)); } H[nom] = h; }
  const Q0 = bassin(p), y0 = H[nom] + vague(p); R.pos = V3(lat(p), y0, J[0][2]);
  for (const [b, d] of [[11, 0], [15, 0.5]]) {
    const F = pied(J, b, p + d, S, larg, ouvre), h = hanche(p, b); h.y += y0; const u = F.a.clone().sub(h), n = Math.min(u.length(), L * 0.9995); u.normalize();
    const av = V3(Math.sin(F.o * 0.6), 0, Math.cos(F.o * 0.6)); av.addScaledVector(u, -av.dot(u)).normalize(); const ca = (l1 * l1 + n * n - l2 * l2) / (2 * l1 * n), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), cu = u.clone().multiplyScalar(ca).addScaledVector(av, sa), ti = h.clone().addScaledVector(u, n).sub(h.clone().addScaledVector(cu, l1)), cx = av.clone().cross(u);
    const G = (t0, t) => new THREE.Quaternion().setFromRotationMatrix(base(t, cx).multiply(base(t0, X).transpose())), g1 = G(v(b, b + 1), cu), g2 = G(v(b + 1, b + 2), ti), y = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), F.o), g3 = y.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, -F.w)), g4 = y.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, -F.t));
    R[b] = Q0.clone().invert().multiply(g1); R[b + 1] = g1.clone().invert().multiply(g2); R[b + 2] = g2.clone().invert().multiply(g3); R[b + 3] = g3.clone().invert().multiply(g4);
  }
  return { R, S };
}
// matrices d'une pose (repère du modèle, pieds posés à y = 0) + position des mains et des chevilles
function matrices(J, R, sol) {
  const M = [], P = [];
  for (let i = 0; i < NB; i++) {
    const p = PAR[i], l = new THREE.Matrix4(); if (R[i].isQuaternion) l.makeRotationFromQuaternion(R[i]); else l.makeRotationFromEuler(_e.set(R[i][0], R[i][1], R[i][2]));
    l.setPosition(p < 0 ? R.pos || new THREE.Vector3(...J[0]) : new THREE.Vector3(J[i][0] - J[p][0], J[i][1] - J[p][1], J[i][2] - J[p][2])); M.push(p < 0 ? l : M[p].clone().multiply(l));
  }
  const at = (b, x, y, z) => new THREE.Vector3(x - J[b][0], y - J[b][1], z - J[b][2]).applyMatrix4(M[b]);
  let lo = 1e9; for (const [f, t] of [[13, 14], [17, 18]]) { const x = J[f][0]; lo = Math.min(lo, at(f, x, 0.004, J[f][2] - 0.045).y, at(t, J[t][0], 0.004, J[t][2]).y, at(t, J[t][0], 0.008, J[t][2] + 0.05).y); }
  const mg = new THREE.Vector3().setFromMatrixPosition(M[7]), md = new THREE.Vector3().setFromMatrixPosition(M[10]), main = mg.add(md).multiplyScalar(0.5), hd = at(10, J[10][0] - 0.02, J[10][1] - 0.07, J[10][2] + 0.01), ch = new THREE.Vector3().setFromMatrixPosition(M[13]);
  if (R.pos) lo = 0;   // marche : pieds déjà posés
  main.y -= lo; hd.y -= lo;
  for (let i = 0; i < NB; i++) { const m = M[i]; m.multiply(new THREE.Matrix4().makeTranslation(-J[i][0], -J[i][1], -J[i][2])); m.elements[13] -= sol ? lo : 0; }
  return { M, main, hd, ch };
}

// ---------- matière ----------
const ZONES = `
  attribute float aZone, aAo; attribute vec3 iTop, iBot, iSkin, iHair; attribute vec4 iAnim; uniform highp sampler2D uPose; varying vec3 vCol, vP, vR; varying vec3 vFab; varying vec3 vBis;
  attribute vec4 skinIndex, skinWeight;
  mat4 os(float i, float r) { int x = int(i + 0.5) * 3, y = int(r); vec4 a = texelFetch(uPose, ivec2(x, y), 0), b = texelFetch(uPose, ivec2(x + 1, y), 0), c = texelFetch(uPose, ivec2(x + 2, y), 0); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
  mat4 corps() {
    float f = floor(iAnim.y), k = iAnim.y - f, r0 = iAnim.x * ${NF}. + mod(f, ${NF}.), r1 = iAnim.x * ${NF}. + mod(f + 1., ${NF}.); vec4 i = skinIndex, w = skinWeight;
    mat4 a = os(i.x, r0) * w.x + os(i.y, r0) * w.y, b = os(i.x, r1) * w.x + os(i.y, r1) * w.y;
    if (w.z > 0.004) { a += os(i.z, r0) * w.z + os(i.w, r0) * w.w; b += os(i.z, r1) * w.z + os(i.w, r1) * w.w; }
    return a * (1. - k) + b * k;
  }`;
function matiere(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85 }), U = { uPose: { value: tex } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + ZONES)
      .replace('#include <beginnormal_vertex>', 'mat4 cM = corps(); vec3 objectNormal = mat3(cM) * normal;')
      .replace('#include <begin_vertex>', `vec3 transformed = (cM * vec4(position, 1.)).xyz; vP = position + iAnim.z * 7.; vR = position; vBis = iBot; int z = int(aZone + 0.5); float tissu = 0.;
        vCol = z == 0 ? iSkin : z == 1 ? iTop : z == 2 ? iBot : z == 3 ? iHair : z == 4 ? mix(vec3(.05, .045, .04), vec3(.62, .60, .57), step(.62, iAnim.z)) : z == 5 ? iBot * .55 + .02 : z == 6 ? vec3(.018, .014, .012) : z == 7 ? vec3(.40, .38, .36) : iTop.zxy * .5;
        if (iAnim.w > .5 && z == 0 && skinWeight.x > .3) { int o = int(skinIndex.x + .5); if (o >= 11) vCol = vec3(.022, .021, .024); else if (o == 5 || o == 6 || o == 8 || o == 9) vCol = iTop; }   // hiver : collants, manches longues
        if (z == 1 || z == 2) tissu = 1.; if (z == 3) tissu = 2.; if (z == 0) { tissu = 3.; }
        vFab = vec3(tissu, aAo, z == 1 ? iAnim.z : -1.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCol, vP, vR; varying vec3 vFab; varying vec3 vBis; float bosse;
      float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `{ float pres = smoothstep(22., 9., length(vViewPosition)); vec3 c = vCol; bosse = 0.; float q = vFab.x;
        if (vFab.z >= 0.) { float g = fract(vFab.z * 7.3); float a = abs(vR.x), w = fwidth(vR.x) + .0015;                                                      // haut : uni, marinière, veste ouverte ou fermée
          if (g < .16) { float y = vR.y * 32., f = fwidth(y) + .04; c = mix(c, vec3(.60, .58, .54), smoothstep(-f, f, sin(y * 6.283) + .25) * smoothstep(1.2, .5, f)); }
          else if (g > .52 && vR.z > .02) { float o = g > .76 ? .012 + max(0., vR.y - .9) * .07 : .003; float d = smoothstep(o - w, o + w, a); c = mix(g > .76 ? vec3(.50, .49, .47) : c * .35, c, d) * (1. - .35 * exp(-pow((a - o) / .006, 2.))); } }
        if (q > .5 && q < 1.5) { vec3 p = vP * vec3(9., 5.5, 9.); float n = n3(p + n3(p * 1.7) * 1.4); bosse = n * .011 * pres; c *= .86 + .28 * n; }          // plis du tissu
        else if (q > 1.5 && q < 2.5) { float n = n3(vP * vec3(70., 9., 70.)); bosse = n * .004 * pres; c *= .7 + .6 * n; }                                      // mèches
        else if (q > 2.5) c *= .94 + .12 * n3(vP * 14.);
        c *= mix(vec3(.42, .36, .34), vec3(1.), vFab.y); diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFab.x > 2.5 ? .58 : roughness;')
      .replace('#include <normal_fragment_maps>', `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 g = sign(det) * (dFdx(bosse) * r1 + dFdy(bosse) * r2); normal = normalize(max(abs(det), 1e-9) * normal - g); }`);
  };
  m.customProgramCacheKey = () => 'pieton1';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + ZONES).replace('#include <begin_vertex>', 'vec3 transformed = (corps() * vec4(position, 1.)).xyz;'); };
  d.customProgramCacheKey = () => 'pietonOmbre1';
  return [m, d];
}

// ---------- foule : un InstancedMesh par modèle et par niveau de détail ----------
export class Foule {
  constructor(scene, max, modeles = MODELES) {
    this.max = max; this.group = new THREE.Group(); this.group.name = 'passants'; scene.add(this.group); this.M = {};
    const { meta } = DATA;
    for (const nom of modeles) {
      const m = meta[nom], { b, o } = m, J = m.J, img = new Float32Array(NB * 3 * 4 * NF * CLIPS.length), I = { h: m.h, J, img, main: [], hd: [], lods: [] };
      CLIPS.forEach((cl, ci) => { for (let f = 0; f < NF; f++) {
        const po = pose(cl, f / NF, nom); if (ci < 3) I.pas = marcher(J, po, f / NF, nom).S; const r = matrices(J, po, true), y = ci * NF + f; r.M.forEach((mm, i) => { const e = mm.elements, q = (y * NB * 3 + i * 3) * 4; img.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], q); });
        if (f === 0) { I.main[ci] = r.main; I.hd[ci] = r.hd; }
      } });
      const tex = new THREE.DataTexture(img, NB * 3, NF * CLIPS.length, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; I.tex = tex;
      const [mat, dep] = matiere(tex), inst = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
      m.l.forEach(([nv, nt, p, n, z, ao, bi, bw, t], l) => {
        const g = new THREE.BufferGeometry(), pp = new Int16Array(b, o + p, nv * 3), P = new Float32Array(nv * 3), N = new Int8Array(b, o + n, nv * 3), N4 = new Int8Array(nv * 4); for (let i = 0; i < nv * 3; i++) P[i] = pp[i] / 10000; for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) N4[i * 4 + k] = N[i * 3 + k];
        g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N4, 4, true));
        const za4 = (off, norm) => { const s = new Uint8Array(b, o + off, nv), a = new Float32Array(nv); for (let i = 0; i < nv; i++) a[i] = norm ? s[i] / 255 : s[i]; return new THREE.BufferAttribute(a, 1); };
        g.setAttribute('aZone', za4(z)); g.setAttribute('aAo', za4(ao, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b, o + bi, nv * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b, o + bw, nv * 4), 4, true));
        // bas du pull : quelques points suivaient la main (pointe de tissu quand le bras se lève), ils suivent la taille
        const ix = g.attributes.skinIndex.array, zo = g.attributes.aZone.array, tr = new Uint16Array(b, o + t, nt * 3), bas = (i) => zo[i] === 1 && P[i * 3 + 1] < J[1][1] + 0.05, tour = new Uint8Array(nv);
        for (let i = 0; i < nv; i++) if (bas(i) && Math.abs(P[i * 3]) < 0.06) tour[i] = 1;
        for (let k = 0, ch = true; ch && k < 60; k++) { ch = false; for (let i = 0; i < nt * 3; i += 3) { const a = tr[i], c = tr[i + 1], d = tr[i + 2]; if (bas(a) && bas(c) && bas(d) && (tour[a] || tour[c] || tour[d]) && !(tour[a] && tour[c] && tour[d])) { tour[a] = tour[c] = tour[d] = 1; ch = true; } } }
        for (let i = 0; i < nv; i++) if (tour[i]) for (let k = 0; k < 4; k++) if (ix[i * 4 + k] >= 5 && ix[i * 4 + k] <= 10) ix[i * 4 + k] = 1;
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + t, nt * 3), 1));
        const A = { iTop: inst(3), iBot: inst(3), iSkin: inst(3), iHair: inst(3), iAnim: inst(4) }; for (const k in A) g.setAttribute(k, A[k]);
        const me = new THREE.InstancedMesh(g, mat, max); me.instanceMatrix.setUsage(THREE.DynamicDrawUsage); me.customDepthMaterial = dep; me.count = 0; me.visible = false; me.frustumCulled = false; me.castShadow = l === 0; me.name = 'passant ' + nom; this.group.add(me); I.lods.push({ me, A, n: 0 });
      });
      this.M[nom] = I;
    }
  }
  libere() { this.group.parent?.remove(this.group); this.group.traverse(o => { if (o.isInstancedMesh) { o.geometry.dispose(); o.material.dispose(); o.customDepthMaterial?.dispose(); o.dispose(); } }); for (const k in this.M) this.M[k].tex.dispose(); }
  debut() { for (const k in this.M) for (const l of this.M[k].lods) l.n = 0; }
  // p : { nom, mat (Matrix4), clip, frame, seed, top, bot, skin, hair } ; loin : version légère
  pose(p, mat, loin) {
    const l = this.M[p.nom].lods[loin ? 1 : 0], i = l.n; if (i >= this.max) return; l.n++; l.me.setMatrixAt(i, mat); const A = l.A;
    A.iTop.setXYZ(i, p.top.r, p.top.g, p.top.b); A.iBot.setXYZ(i, p.bot.r, p.bot.g, p.bot.b); A.iSkin.setXYZ(i, p.skin.r, p.skin.g, p.skin.b); A.iHair.setXYZ(i, p.hair.r, p.hair.g, p.hair.b); A.iAnim.setXYZW(i, CLIP[p.clip], p.frame, p.seed, p.hiver ? 1 : 0);
  }
  fin() { for (const k in this.M) for (const l of this.M[k].lods) { l.me.count = l.n; l.me.visible = l.n > 0; if (!l.n) continue; for (const a of [l.me.instanceMatrix, ...Object.values(l.A)]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * a.itemSize); a.needsUpdate = true; } } }
}
