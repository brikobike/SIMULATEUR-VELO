// Corps du cycliste : maillage MakeHuman (CC0) avec squelette, posé à chaque image sur le vélo.
// Les os n'ont pas d'orientation de repos : on calcule pour chacun une rotation « depuis le repos »
// (en coordonnées du maillage), puis on la convertit en rotation locale par rapport au parent.
import * as THREE from 'three';
import { RIDER_META, RIDER_BIN } from './riderdata.js';

let RAW = null;
function data() {
  if (RAW) return RAW;
  const bin = Uint8Array.from(atob(RIDER_BIN), c => c.charCodeAt(0)).buffer;
  const get = (k) => {
    const [off, dt, shape] = RIDER_META.layout[k], n = shape.reduce((a, b) => a * b, 1);
    const T = { '<i2': Int16Array, '<u2': Uint16Array, '|u1': Uint8Array, '<f4': Float32Array }[dt];
    return new T(bin, off, n);
  };
  RAW = {};
  for (const k of Object.keys(RIDER_META.layout)) RAW[k] = get(k);
  return RAW;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DV = V(), _m = new THREE.Matrix4(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V();
// rotation qui amène (dir0, ref0) sur (dir1, ref1)
function basisQ(dir0, ref0, dir1, ref1, out) {
  const x0 = _a.copy(dir0).normalize(), y0 = _b.copy(ref0).addScaledVector(x0, -ref0.dot(x0)).normalize(), z0 = _c.crossVectors(x0, y0);
  const x1 = _d.copy(dir1).normalize(), y1 = _e.copy(ref1).addScaledVector(x1, -ref1.dot(x1)).normalize(), z1 = _f.crossVectors(x1, y1);
  const m0 = new THREE.Matrix4().makeBasis(x0, y0, z0), m1 = _m.makeBasis(x1, y1, z1);
  return out.setFromRotationMatrix(m1.multiply(m0.transpose()));
}

// couleurs des zones : 0 peau, 1 maillot, 2 côtés, 3 bande, 4 cuissard, 5 chaussette, 6 gant, 7 chaussure, 8 semelle, 9 lèvres
const GLUTE = 0.75;
let LOGO = null;
function logoTex() {
  if (LOGO) return LOGO;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  const g = cv.getContext('2d'); g.font = 'italic 800 70px system-ui,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.fillText('briko-bike.com', 256, 50, 500);
  LOGO = new THREE.CanvasTexture(cv); LOGO.anisotropy = 4; LOGO.generateMipmaps = true;
  return LOGO;
}
export function makeBody(J, fem, skinHex = 0xc48a64) {
  const R = data(), sex = fem ? 'f' : 'm';
  const P = R['p' + sex], n = P.length / 3, pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = P[i] / 10000;
  const zone = Uint8Array.from(R.zone), col = new Float32Array(n * 3);
  // col du maillot : ligne nette et régulière (plus haute dans le dos, légèrement échancrée devant)
  // aCol = distance signée au bord, interpolée puis seuillée dans le shader
  const aColl = new Float32Array(n).fill(1);
  { const BN = RIDER_META.bones, bh = R['bh' + sex], k = BN.indexOf('neck01'), nY = bh[3 * k + 1], nZ = bh[3 * k + 2];
    for (let i = 0; i < n; i++) {
      const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2], z0 = zone[i];
      if (fem || Math.abs(x) > 0.17   // (silhouette femme : col d'origine, la retouche y découvrait l'épaule)
         || y < nY - 0.14 || y > nY + 0.06 || !(z0 <= 3)) continue;
      const front = Math.min(1, Math.max(0, (z - nZ) / 0.07));
      const yc = nY - 0.01 - 0.04 * front * front - 0.9 * x * x;
      const d = yc - y;                       // > 0 : sous le col (tissu)
      if (d <= 0 && (y < nY - 0.06 || Math.hypot(x, z - nZ) > 0.09)) continue;   // jamais de peau sur la poitrine
      zone[i] = d > 0 ? 1 : 0;
      aColl[i] = Math.max(-1, Math.min(1, d / 0.02));
    } }
  // bas du maillot : sur les côtés il s'arrête à la taille ; au milieu du dos il descendait en pointe blanche
  // entre les fesses → tout ce qui est « maillot » sous l'ourlet des côtés devient cuissard (noir)
  { let hem = Infinity;
    for (let i = 0; i < n; i++) { const z0 = zone[i]; if (z0 >= 1 && z0 <= 3 && Math.abs(pos[3 * i]) > 0.08 && Math.abs(pos[3 * i]) < 0.14 && pos[3 * i + 1] > -0.1) hem = Math.min(hem, pos[3 * i + 1]); }
    if (hem < Infinity) for (let i = 0; i < n; i++) { const z0 = zone[i]; if (z0 >= 1 && z0 <= 3 && pos[3 * i + 1] < hem - 0.004 && Math.abs(pos[3 * i]) < 0.1) zone[i] = 4; } }
  const C = (h) => new THREE.Color(h);
  const pal = [C(skinHex), C(J.main), C(J.dark), C(J.band), C(0x141518), C(0xf3f3f1), C(0x1a1b1e), C(0xf2f2f0), C(0x161616), fem ? C(skinHex).multiply(C(0xe0a8a0)) : C(skinHex).multiply(C(0xf2dcd6))];
  for (let i = 0; i < n; i++) pal[zone[i]].toArray(col, i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // entrejambe : au milieu du bassin, la peau suit le bassin et non les cuisses
  // (sinon, cuisses levées, l'entrejambe pend comme une jupe jusque sur le cadre)
  const SI = Uint16Array.from(R.si), SW = Float32Array.from(R.sw, x => x / 255);
  { const BN = RIDER_META.bones, bh = R['bh' + sex], legB = new Set(['upperleg01.L', 'upperleg01.R', 'upperleg02.L', 'upperleg02.R'].map(b => BN.indexOf(b)));
    const hl = BN.indexOf('upperleg01.L'), hipX = Math.abs(bh[3 * hl]), hipY = bh[3 * hl + 1], hipZ = bh[3 * hl + 2];
    let crY = 1e9; for (let i = 0; i < n; i++) if (Math.abs(pos[3 * i]) < 0.012 && pos[3 * i + 1] > hipY - 0.3 && pos[3 * i + 1] < hipY) crY = Math.min(crY, pos[3 * i + 1]);
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < n; i++) {
      const x = Math.abs(pos[3 * i]), y = pos[3 * i + 1];
      if (y > hipY + 0.06 || y < crY - 0.06) continue;
      const vert = ss(crY - 0.06, crY + 0.03, y);
      // fesses (derrière la hanche) : elles restent attachées au bassin, posées sur la selle
      const cut = Math.max((1 - ss(0.25, 0.9, x / hipX)) * ss(crY - 0.04, crY + 0.03, y), GLUTE * ss(0.0, 0.07, hipZ - pos[3 * i + 2]) * vert * (1 - ss(1.2, 1.7, x / hipX)));
      if (cut <= 0) continue;
      let moved = 0;
      for (let k = 0; k < 4; k++) if (legB.has(SI[4 * i + k])) { const d = SW[4 * i + k] * cut; SW[4 * i + k] -= d; moved += d; }
      if (!moved) continue;
      let slot = -1; for (let k = 0; k < 4; k++) if (SI[4 * i + k] === 0 && SW[4 * i + k] > 0) slot = k;
      if (slot < 0) { let mn = 9; for (let k = 0; k < 4; k++) if (SW[4 * i + k] < mn) { mn = SW[4 * i + k]; slot = k; } moved += SW[4 * i + slot]; SW[4 * i + slot] = 0; SI[4 * i + slot] = 0; }
      SW[4 * i + slot] += moved;
    } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  // deux matières : peau (zones 0, 9) et tissu
  const idx = R.idx, skinT = [], clothT = [];
  // triangles à cheval peau / tissu (col, manches, chaussettes) : dessinés dans les deux matières ;
  // le tissu s'arrête au milieu (seuil sur une valeur interpolée) : bord net au lieu d'un escalier de triangles
  const isSkin = (z) => z === 0 || z === 9;
  for (let t = 0; t < idx.length; t += 3) {
    const a = isSkin(zone[idx[t]]), b = isSkin(zone[idx[t + 1]]), c = isSkin(zone[idx[t + 2]]);
    if (a && b && c) skinT.push(idx[t], idx[t + 1], idx[t + 2]);
    else if (!a && !b && !c) clothT.push(idx[t], idx[t + 1], idx[t + 2]);
    else {
      skinT.push(idx[t], idx[t + 1], idx[t + 2]); clothT.push(idx[t], idx[t + 1], idx[t + 2]);
      // les sommets « peau » du triangle prennent la couleur du tissu voisin (pas de dégradé vers la peau)
      const cl = [idx[t], idx[t + 1], idx[t + 2]].find(v => !isSkin(zone[v]));
      for (const v of [idx[t], idx[t + 1], idx[t + 2]]) if (isSkin(zone[v])) col.copyWithin(v * 3, cl * 3, cl * 3 + 3);
    }
  }
  g.setAttribute('aC', new THREE.BufferAttribute(Float32Array.from(zone, (z, i) => aColl[i] < 1 ? 0.5 + aColl[i] * 0.5 : isSkin(z) ? 0 : 1), 1));
  g.setIndex([...skinT, ...clothT]); g.addGroup(0, skinT.length, 0); g.addGroup(skinT.length, clothT.length, 1);
  g.computeVertexNormals();
  const skinMat = new THREE.MeshPhysicalMaterial({ color: skinHex, roughness: 0.55, sheen: 0.4, sheenColor: 0xffc8a8, sheenRoughness: 0.6 });
  const clothMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.6, sheenRoughness: 0.45, sheenColor: 0x9ab0c8, clearcoat: 0.15, clearcoatRoughness: 0.5 });
  // bande du maillot dessinée au pixel près (hauteur au repos), filet blanc dessous
  g.setAttribute('aJ', new THREE.BufferAttribute(Float32Array.from(R.jer), 1));
  const spY = R['bh' + sex][3 * RIDER_META.bones.indexOf('spine01') + 1];
  // inscription « briko-bike.com » : dos, poitrine, côtés du cuissard (projetée depuis la pose de repos)
  g.setAttribute('aS', new THREE.BufferAttribute(Float32Array.from(zone, z => z === 4 ? 1 : 0), 1));
  const spZ = R['bh' + sex][3 * RIDER_META.bones.indexOf('spine01') + 2];
  const bh = (n, k) => R['bh' + sex][3 * RIDER_META.bones.indexOf(n) + k];
  const thigh = new THREE.Vector4(bh('upperleg01.L', 1), bh('upperleg01.L', 2), bh('lowerleg01.L', 1), bh('lowerleg01.L', 2));
  const lum = new THREE.Color(J.main); const lightJ = lum.r * 0.3 + lum.g * 0.55 + lum.b * 0.15 > 0.6;
  clothMat.onBeforeCompile = (sh) => {
    sh.uniforms.uBand = { value: new THREE.Vector3(spY - 0.095, spY - 0.04, 0.009) };
    sh.uniforms.uBandCol = { value: new THREE.Color(J.band) };
    sh.uniforms.uLogo = { value: logoTex() };
    sh.uniforms.uLogoCol = { value: new THREE.Color(lightJ ? 0x10233f : 0xffffff) };
    sh.uniforms.uSp = { value: new THREE.Vector2(spY, spZ) };
    sh.uniforms.uTh = { value: thigh };
    sh.uniforms.uShort = { value: new THREE.Color(0x141518) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aJ; attribute float aS; attribute float aC; varying float vJ; varying float vS; varying float vC; varying float vRY; varying vec3 vRP; varying vec3 vRN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJ = aJ; vS = aS; vC = aC; vRY = position.y; vRP = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uBand; uniform vec3 uBandCol; varying float vJ; varying float vS; varying float vC; varying float vRY; varying vec3 vRP; varying vec3 vRN;
uniform vec3 uShort; uniform sampler2D uLogo; uniform vec3 uLogoCol; uniform vec2 uSp; uniform vec4 uTh;
float logoA(vec2 uv) { if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0; return texture2D(uLogo, uv).a; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vC < 0.5) discard;
        // limite nette cuissard / maillot : sur les triangles à cheval, on retrouve la couleur du maillot et on coupe à mi-chemin
        if (vS > 0.001 && vS < 0.999) diffuseColor.rgb = vS > 0.5 ? uShort : max((diffuseColor.rgb - vS * uShort) / (1.0 - vS), 0.0);
        // maille du tissu : grain fin et léger relief qui accroche la lumière
        {
          vec3 q = vRP * 900.0;
          float knit = sin(q.x + sin(q.y * 0.5)) * sin(q.y * 1.3) * 0.5 + 0.5;
          diffuseColor.rgb *= 0.95 + 0.07 * knit;
        }
        // plis du tissu : maillot froissé au ventre et au bas du dos (buste penché), pli de l'aine sur le cuissard
        {
          vec3 nn = normalize(vRN);
          float yHip = uTh.x;
          float waist = smoothstep(yHip + 0.03, yHip + 0.10, vRP.y) * (1.0 - smoothstep(uSp.x - 0.10, uSp.x - 0.01, vRP.y));
          float fw = waist * (vJ > 0.5 ? 1.0 : 0.0) * (0.55 + 0.45 * abs(nn.z));
          float wv = sin(vRP.y * 210.0 + sin(vRP.x * 38.0) * 1.8 + abs(vRP.x) * 9.0);
          float fold = fw * (smoothstep(0.3, 1.0, wv) * -0.2 + smoothstep(0.5, 1.0, -wv) * 0.08);
          float groin = (1.0 - smoothstep(0.0, 0.07, abs(vRP.y - yHip + 0.02 - abs(vRP.x) * 0.35))) * step(0.15, nn.z) * (vJ > 0.5 ? 0.0 : 1.0);
          float gv = sin((vRP.y + abs(vRP.x) * 0.55) * 170.0);
          fold += groin * (smoothstep(0.4, 1.0, gv) * -0.22 + smoothstep(0.6, 1.0, -gv) * 0.08);
          diffuseColor.rgb *= 1.0 + fold;
        }
        {
          float a = 0.0;
          vec3 nn = normalize(vRN);
          if (vJ > 0.5 && nn.z < -0.35) a = logoA(vec2((0.13 - vRP.x) / 0.26, (vRP.y - (uSp.x + 0.015)) / 0.049));            // dos
          if (vJ > 0.5 && nn.z > 0.35) a = max(a, logoA(vec2((vRP.x + 0.075) / 0.15, (vRP.y - (uSp.x + 0.07)) / 0.028)));     // poitrine
          if (vS > 0.5 && nn.x * sign(vRP.x) > 0.75) {                                                                                         // cuisses
            float t = (vRP.y - uTh.z) / (uTh.x - uTh.z);
            float L = uTh.x - uTh.z, yc = uTh.z + 0.62 * L, zc = mix(uTh.w, uTh.y, 0.62);
            float u = (vRP.y - (yc - 0.10)) / 0.20; if (vRP.x < 0.0) u = 1.0 - u;
            a = max(a, logoA(vec2(u, (vRP.z - zc) / 0.036 + 0.5)));
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vS > 0.5 ? vec3(0.93) : uLogoCol, a);
        }
        if (vJ > 0.5) {
          float e = fwidth(vRY) * 1.2;
          float band = smoothstep(uBand.x - e, uBand.x + e, vRY) * (1.0 - smoothstep(uBand.y - e, uBand.y + e, vRY));
          float line = smoothstep(uBand.x - uBand.z - e, uBand.x - uBand.z + e, vRY) * (1.0 - smoothstep(uBand.x - e, uBand.x + e, vRY));
          diffuseColor.rgb = mix(diffuseColor.rgb, uBandCol, band);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), line);
        }`);
  };
  const mesh = new THREE.SkinnedMesh(g, [skinMat, clothMat]);
  mesh.castShadow = true; mesh.frustumCulled = false;

  // squelette au repos
  const names = RIDER_META.bones, par = RIDER_META.parent, H = R['bh' + sex], T = R['bt' + sex], nb = names.length;
  const head = [], tail = [], bones = [], bi = {};
  for (let i = 0; i < nb; i++) { head.push(V(H[3 * i], H[3 * i + 1], H[3 * i + 2])); tail.push(V(T[3 * i], T[3 * i + 1], T[3 * i + 2])); bi[names[i]] = i; }
  for (let i = 0; i < nb; i++) {
    const b = new THREE.Bone(); b.name = names[i];
    if (par[i] < 0) { b.position.copy(head[i]); mesh.add(b); } else { b.position.copy(head[i]).sub(head[par[i]]); bones[par[i]].add(b); }
    bones.push(b);
  }
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  const len = (a) => head[bi[a]].distanceTo(tail[bi[a]]);
  const off = head.map((h, i) => par[i] < 0 ? h.clone() : h.clone().sub(head[par[i]]));
  const restDir = head.map((h, i) => tail[i].clone().sub(h).normalize());

  // état de pose (coordonnées du maillage)
  const gP = head.map(h => h.clone()), gQ = head.map(() => new THREE.Quaternion()), tgt = new Array(nb).fill(null), refs = new Array(nb).fill(null), extra = new Array(nb).fill(null);
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
  const qi = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();
  function solveFrom(i) {   // calcule l'os i à partir de son parent (gP/gQ du parent déjà à jour)
    const p = par[i];
    if (p >= 0) gP[i].copy(off[i]).applyQuaternion(gQ[p]).add(gP[p]);
    if (tgt[i]) basisQ(restDir[i], refs[i][0], DV.copy(tgt[i]).sub(gP[i]), refs[i][1], gQ[i]);
    else gQ[i].copy(p >= 0 ? gQ[p] : qi);
    if (extra[i]) gQ[i].multiply(extra[i]);
  }
  const order = [...Array(nb).keys()];   // déjà parent avant enfant
  function apply() {
    for (let i = 0; i < nb; i++) {
      const b = bones[i], p = par[i];
      if (p < 0) { b.position.copy(gP[i]); b.quaternion.copy(gQ[i]); }
      else b.quaternion.copy(qi.copy(gQ[p]).invert().multiply(gQ[i]));
    }
    qi.identity();
  }
  // IK deux segments (comme l'ancien cycliste)
  const ik = (A, Cc, l1, l2, bend) => {
    const d = Cc.clone().sub(A), dist = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, d.length()));
    const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
    const dir = d.normalize(), pp = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
    return A.clone().addScaledVector(dir, Math.cos(a) * l1).addScaledVector(pp, Math.sin(a) * l1);
  };
  const L = {
    thigh: len('upperleg01.L') + len('upperleg02.L'), shin: len('lowerleg01.L') + len('lowerleg02.L'),
    upper: len('upperarm01.L') + len('upperarm02.L'), fore: len('lowerarm01.L') + len('lowerarm02.L'),
  };
  // courbure des doigts (poignée des cocottes)
  for (const s of ['L', 'R']) for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
    const i = bi[`finger${f}-${k}.${s}`]; if (i == null) continue;
    const ax = V().crossVectors(restDir[i], V(0, -1, 0.2)).normalize();
    extra[i] = new THREE.Quaternion().setFromAxisAngle(ax, f === 1 ? 0.35 : (k === 1 ? 0.9 : 0.75));
  }
  // repère de la tête (pour accrocher le casque) : centre et taille du crâne au repos
  const hb = bi.head; const hc = V(), cnt = [0];
  { const si = R.si, mn = V(1e9, 1e9, 1e9), mx = V(-1e9, -1e9, -1e9);
    for (let i = 0; i < n; i++) if (si[4 * i] === hb && pos[3 * i + 1] > head[hb].y + 0.02) { _a.fromArray(pos, 3 * i); mn.min(_a); mx.max(_a); }
    hc.copy(mn).add(mx).multiplyScalar(0.5); cnt[0] = mx.clone().sub(mn); }

  /* pose : { root, side, spine:[points du bassin aux épaules], neckBase, headDir, hips:[ankle L,R], toes:[...], wrists:[...], handDir:[...] } */
  function pose(o) {
    // bassin
    gP[0].copy(o.root); tgt[0] = null; gQ[0].copy(o.pelvisQ);
    // colonne : chaque vertèbre vise le point suivant de la courbe
    const spine = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head'];
    let total = 0; for (const s of spine) total += len(s);
    let acc = 0;
    for (const s of spine) {
      const i = bi[s]; acc += len(s);
      tgt[i] = o.curve.getPoint(Math.min(1, acc / total)); refs[i] = [X, o.side];
    }
    // jambes
    for (const [k, s] of [[0, 'R'], [1, 'L']]) {
      const ul1 = bi['upperleg01.' + s], ul2 = bi['upperleg02.' + s], ll1 = bi['lowerleg01.' + s], ll2 = bi['lowerleg02.' + s], ft = bi['foot.' + s];
      tgt[ul1] = tgt[ul2] = tgt[ll1] = tgt[ll2] = tgt[ft] = null;
      // on résout d'abord jusqu'à la hanche pour connaître sa position
      o._legs = o._legs || [];
      o._legs[k] = { ul1, ul2, ll1, ll2, ft, ankle: o.ankles[k], toe: o.toes[k] };
    }
    for (const [k, s] of [[0, 'R'], [1, 'L']]) {
      const ua1 = bi['upperarm01.' + s], ua2 = bi['upperarm02.' + s], la1 = bi['lowerarm01.' + s], la2 = bi['lowerarm02.' + s], wr = bi['wrist.' + s];
      o._arms = o._arms || []; o._arms[k] = { ua1, ua2, la1, la2, wr, wrist: o.wrists[k], hand: o.hands[k] };
    }
    // passe FK, en traitant les membres quand on atteint leur racine
    for (const i of order) {
      for (const lg of o._legs) if (i === lg.ul1) {
        const hip = _a.copy(off[i]).applyQuaternion(gQ[par[i]]).add(gP[par[i]]).clone();
        const knee = ik(hip, lg.ankle, L.thigh, L.shin, V(0, 0.3, 1));
        const f1 = len(names[lg.ul1]) / L.thigh, f2 = len(names[lg.ll1]) / L.shin;
        tgt[lg.ul1] = hip.clone().lerp(knee, f1); tgt[lg.ul2] = knee; tgt[lg.ll1] = knee.clone().lerp(lg.ankle, f2); tgt[lg.ll2] = lg.ankle.clone(); tgt[lg.ft] = lg.toe;
        for (const j of [lg.ul1, lg.ul2, lg.ll1, lg.ll2, lg.ft]) refs[j] = [X, o.side];
      }
      for (const am of o._arms) if (i === am.ua1) {
        const sh = _a.copy(off[i]).applyQuaternion(gQ[par[i]]).add(gP[par[i]]).clone();
        const s = Math.sign(sh.x) || 1;
        const el = ik(sh, am.wrist, L.upper, L.fore, V(s * 0.4, -0.7, -0.25));
        const f1 = len(names[am.ua1]) / L.upper, f2 = len(names[am.la1]) / L.fore;
        tgt[am.ua1] = sh.clone().lerp(el, f1); tgt[am.ua2] = el; tgt[am.la1] = el.clone().lerp(am.wrist, f2); tgt[am.la2] = am.wrist.clone(); tgt[am.wr] = am.hand;
        for (const j of [am.ua1, am.ua2, am.la1, am.la2]) refs[j] = [Z, V(-s * 0.4, 1, 0)];
        refs[am.wr] = [Z, V(0, 1, 0)];
      }
      if (i !== 0) solveFrom(i);
    }
    apply();
  }
  const hipOff = head[bi['upperleg01.L']].clone().add(head[bi['upperleg01.R']]).multiplyScalar(0.5).sub(head[0]);
  return { mesh, pose, L, hipOff, bones, bi, headCenter: hc.sub(head[hb]), headSize: cnt[0], restHead: head };
}
