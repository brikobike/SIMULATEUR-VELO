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
// logo du club (tenue personnalisée) : demi-largeur et demi-hauteur (m) qui tiennent dans maxW × maxH sans le déformer
const clubHalf = (asp, maxW, maxH) => { let w = maxW, h = w / asp; if (h > maxH) { h = maxH; w = h * asp; } return new THREE.Vector2(w / 2, h / 2); };
const BLANK = new THREE.DataTexture(new Uint8Array(4), 1, 1); BLANK.needsUpdate = true;
// texture du logo (une par image) : copiée dans un canevas, comme les autres inscriptions
const CLUBT = new WeakMap();
function clubTex(img) {
  if (CLUBT.has(img)) return CLUBT.get(img);
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  cv.getContext('2d').drawImage(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; CLUBT.set(img, t); return t;
}
function clubUniforms(sh, club, J) {
  sh.uniforms.uMain = { value: new THREE.Color(J ? J.main : 0xffffff) };

  const img = club && club.img, asp = img ? img.width / img.height : 1;
  let t = BLANK;
  if (img) t = clubTex(img);
  sh.uniforms.uClub = { value: t };
  sh.uniforms.uClubOn = { value: new THREE.Vector2(img && (club.sur & 1) ? 1 : 0, img && (club.sur & 2) ? 1 : 0) };   // maillot, cuissard
  sh.uniforms.uClubBack = { value: clubHalf(asp, 0.2, 0.12) };
  sh.uniforms.uClubChest = { value: clubHalf(asp, 0.1, 0.045) };
  sh.uniforms.uClubThigh = { value: clubHalf(asp, 0.18, 0.085) };
}
const CLUB_GLSL = `uniform vec3 uMain; uniform sampler2D uClub; uniform vec2 uClubOn; uniform vec2 uClubBack; uniform vec2 uClubChest; uniform vec2 uClubThigh;
vec4 clubC(vec2 uv) { if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0); vec4 c = texture2D(uClub, uv); return vec4(pow(c.rgb, vec3(2.2)), c.a); }`;
// p : position au repos ; nn : normale au repos ; top : maillot ; sh : cuissard ; ys : hauteur de référence du dos ; th : cuisse
// Patrick : avec le logo du club sur le maillot, plus de « briko-bike.com » dans le dos ; cover = bande du dos repeinte
// de la couleur du maillot (inscription peinte dans la texture du cycliste détaillé)
const clubCode = (backY, chestY, cover = null, coverC = 'uMain * 0.93') => `
          if (uClubOn.x > 0.5 && top && nn.z < -0.35) {
            a = 0.0;
            ${cover ? `{ float e = 0.012; float m = smoothstep(uSp.x + ${cover[0]} - e, uSp.x + ${cover[0]}, vRP.y) * (1.0 - smoothstep(uSp.x + ${cover[1]}, uSp.x + ${cover[1]} + e, vRP.y)) * (1.0 - smoothstep(0.16, 0.19, abs(vRP.x)));
              diffuseColor.rgb = mix(diffuseColor.rgb, ${coverC}, m); }` : ''}
            vec4 c = clubC(vec2((uClubBack.x - vRP.x) / (2.0 * uClubBack.x), (vRP.y - (uSp.x + ${backY} - uClubBack.y)) / (2.0 * uClubBack.y))); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb, c.a); }
          if (uClubOn.x > 0.5 && top && nn.z > 0.35) { a = 0.0; vec4 c = clubC(vec2((vRP.x + uClubChest.x) / (2.0 * uClubChest.x), (vRP.y - (uSp.x + ${chestY} - uClubChest.y)) / (2.0 * uClubChest.y))); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb, c.a); }
          if (uClubOn.y > 0.5 && shorts && nn.x * sign(vRP.x) > 0.7) {
            a = 0.0;
            float L = uTh.x - uTh.z, yc = uTh.z + 0.62 * L, zc = mix(uTh.w, uTh.y, 0.62);
            float u = (vRP.y - yc) / (2.0 * uClubThigh.x) + 0.5; if (vRP.x < 0.0) u = 1.0 - u;
            vec4 c = clubC(vec2(u, (vRP.z - zc) / (2.0 * uClubThigh.y) + 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb, c.a);
          }`;
function mhMesh(J, fem, skinHex, club) {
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
  const pal = [C(skinHex), C(J.main), C(J.dark), C(J.band), C(J.shorts || 0x141518), C(0xf3f3f1), C(0x1a1b1e), C(0xf2f2f0), C(0x161616), fem ? C(skinHex).multiply(C(0xe0a8a0)) : C(skinHex).multiply(C(0xf2dcd6))];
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
    sh.uniforms.uShort = { value: new THREE.Color(J.shorts || 0x141518) };
    clubUniforms(sh, club, J);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aJ; attribute float aS; attribute float aC; varying float vJ; varying float vS; varying float vC; varying float vRY; varying vec3 vRP; varying vec3 vRN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJ = aJ; vS = aS; vC = aC; vRY = position.y; vRP = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uBand; uniform vec3 uBandCol; varying float vJ; varying float vS; varying float vC; varying float vRY; varying vec3 vRP; varying vec3 vRN;
uniform vec3 uShort; uniform sampler2D uLogo; uniform vec3 uLogoCol; uniform vec2 uSp; uniform vec4 uTh;
${CLUB_GLSL}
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
          bool top = vJ > 0.5, shorts = vS > 0.5;${clubCode('-0.18', '0.084')}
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
  return { mesh, H: R['bh' + sex], T: R['bt' + sex], pos, si: R.si, n };
}

// ---- cycliste détaillé (rider2.bin) : maillage texturé, mêmes os que MakeHuman ----
const TEXC = new Map(), TEXS = new Map(), IDS = new WeakMap(); let idN = 0;
const imgId = (im) => { if (!IDS.has(im)) IDS.set(im, ++idN); return IDS.get(im); };   // une image = un numéro (l'homme et la femme ont leurs propres images)
const NOSHARE = new URLSearchParams(location.search).has('noshare');   // ?noshare = ancien comportement (mesures)
function hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx]; }
function peindre(cv, img, J, V0) {
  const c = cv.getContext('2d', { willReadFrequently: true }); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, cv.width, cv.height), a = d.data;
  const M = new THREE.Color(J.main), Bd = new THREE.Color(J.band);
  const m = [M.r * 255, M.g * 255, M.b * 255], b = [Bd.r * 255, Bd.g * 255, Bd.b * 255];
  const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  // (même calcul que hsv() mais sans créer de tableau par pixel : 4 millions de pixels par tenue, sans à-coup du ramasse-miettes)
  const m0 = m[0], m1 = m[1], m2 = m[2], b0 = b[0], b1 = b[1], b2 = b[2];
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], gg = a[i + 1], bb = a[i + 2];
    const mx = r > gg ? (r > bb ? r : bb) : (gg > bb ? gg : bb), mn = r < gg ? (r < bb ? r : bb) : (gg < bb ? gg : bb), dd = mx - mn;
    if (!dd || !mx) continue;   // gris : teinte 0 → ni bleu ni orange, inchangé
    let h = mx === r ? ((gg - bb) / dd) % 6 : mx === gg ? (bb - r) / dd + 2 : (r - gg) / dd + 4;
    h = (h * 60 + 360) % 360;
    const sat = dd / mx, v = mx;
    let w = 0, t0, t1, t2, f = 1;
    if (h > 190 && h < 255) { w = sm(0.25, 0.45, sat); t0 = m0; t1 = m1; t2 = m2; f = Math.min(1.6, v / V0); }
    else if (h > 8 && h < 48) { w = sm(0.68, 0.8, sat) * sm(150, 190, v); t0 = b0; t1 = b1; t2 = b2; f = Math.min(1.2, v / 250); }
    if (w > 0) { const q = 1 - w; a[i] = r * q + Math.min(255, t0 * f) * w; a[i + 1] = gg * q + Math.min(255, t1 * f) * w; a[i + 2] = bb * q + Math.min(255, t2 * f) * w; }
  }
  c.putImageData(d, 0, 0);
}
// couleurs du maillot : le bleu marine d'origine prend la couleur principale, l'orange celle de la bande
function recolor(img, J, key, V0 = 102) {   // V0 : clarté du bleu d'origine
  const k = key + '|' + J.main + J.band;
  if (TEXC.has(k)) return TEXC.get(k);
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  peindre(cv, img, J, V0);
  const t = new THREE.CanvasTexture(cv); t.userData.source = { id: imgId(img), J, V0 }; TEXC.set(k, t); return t;
}
// images du cycliste décodées à nouveau (riderglb.js, rechargerRider2) : remises dans les textures déjà en service, sans refaire les cyclistes
export function renouvelerImages(neuves) {
  const parId = new Map();
  for (const [vieille, neuve] of neuves) { const id = imgId(vieille); IDS.set(neuve, id); parId.set(id, neuve); }
  // dispose() : la place réservée sur la puce pour l'image vide n'a pas forcément la bonne taille
  for (const [k, t] of TEXS) { const im = parId.get(parseInt(k, 10)); if (im) { t.dispose(); t.image = im; t.needsUpdate = true; } }
  for (const t of TEXC.values()) { const { id, J, V0 } = t.userData.source, im = parId.get(id); if (im) { t.dispose(); peindre(t.image, im, J, V0); t.needsUpdate = true; } }
  for (const im of neuves.keys()) im.close?.();
}
// « briko-bike.com » dans le dos, sur la poitrine et sur les côtés du cuissard (projection depuis la pose de repos)
// backOnly : tenue d'origine de l'artiste, seulement l'inscription du dos.
// Patrick : inscription plus bas, au creux du dos ; plus haut, le dos est presque à l'horizontale et on ne la lit pas en suivant le cycliste.
const DOS_Y = { m: '-0.07', f: '-0.083' }, DOS_L = { m: '0.21', f: '0.2' };   // hauteur par rapport à uSp.x et largeur (m, au repos)
function logoOn(mat, bh, J, backOnly = false, club = null, fem = false) {
  const BN = RIDER_META.bones, b = (n, k) => bh[3 * BN.indexOf(n) + k];
  const spY = b('spine03', 1) - 0.12, spZ = b('spine03', 2);   // milieu du dos (colonne du rig de l'artiste)
  const lum = new THREE.Color(J.main), lightJ = lum.r * 0.3 + lum.g * 0.55 + lum.b * 0.15 > 0.6;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uLogo = { value: logoTex() };
    sh.uniforms.uLogoCol = { value: new THREE.Color(lightJ ? 0x10233f : 0xffffff) };
    sh.uniforms.uSp = { value: new THREE.Vector2(spY, spZ) };
    sh.uniforms.uTh = { value: new THREE.Vector4(b('upperleg01.L', 1), b('upperleg01.L', 2), b('lowerleg01.L', 1), b('lowerleg01.L', 2)) };
    sh.uniforms.uShort = { value: new THREE.Color(J.shorts || 0x141518) };
    clubUniforms(sh, club, J);
    if (fem && club && club.img) sh.uniforms.uClubBack.value = clubHalf(club.img.width / club.img.height, 0.16, 0.1);   // panneau blanc du dos, plus étroit
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSh; varying float vSh; varying vec3 vRP; varying vec3 vRN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = position; vRN = normal; vSh = aSh;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#define BACKONLY ${backOnly ? 'true' : 'false'}
varying float vSh; varying vec3 vRP; varying vec3 vRN; uniform sampler2D uLogo; uniform vec3 uLogoCol; uniform vec2 uSp; uniform vec4 uTh; uniform vec3 uShort;
${CLUB_GLSL}
float logoA(vec2 uv) { if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0; return texture2D(uLogo, uv).a; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 nn = normalize(vRN); float a = 0.0;
          bool top = vSh < 0.5;
          // cuissard tout noir (on garde le relief de la texture)
          if (!top && !BACKONLY) diffuseColor.rgb = uShort * clamp(0.75 + 6.0 * dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)), 0.75, 1.25);
          if (top && nn.z < -0.35) a = logoA(vec2(0.5 - vRP.x / ${DOS_L[fem ? 'f' : 'm']}, 0.5 + (vRP.y - uSp.x - (${DOS_Y[fem ? 'f' : 'm']})) / (${DOS_L[fem ? 'f' : 'm']} * 0.19)));
          if (!BACKONLY && top && nn.z > 0.35) a = max(a, logoA(vec2((vRP.x + 0.07) / 0.14, (vRP.y - (uSp.x + ${fem ? '0.15' : '0.06'})) / 0.026)));
          if (!BACKONLY && !top && nn.x * sign(vRP.x) > 0.7) {
            float L = uTh.x - uTh.z, yc = uTh.z + 0.62 * L, zc = mix(uTh.w, uTh.y, 0.62);
            float u = (vRP.y - (yc - 0.10)) / 0.20; if (vRP.x < 0.0) u = 1.0 - u;
            a = max(a, logoA(vec2(u, (vRP.z - zc) / 0.036 + 0.5)));
          }
          bool shorts = !top && !BACKONLY;${fem ? clubCode('-0.03', '0.163') : clubCode('-0.07', '0.073')}
          diffuseColor.rgb = mix(diffuseColor.rgb, top ? uLogoCol : vec3(0.93), a);
        }`);
  };
}
// 🎒 vestes (imperméable, doudoune) : haut du corps et bras (sauf les mains) recolorés, gonflés pour la doudoune, matelassage
export const COAT = { uCoat: { value: new THREE.Vector4(0, 0, 0, 0) }, uPuff: { value: 0 }, uQuilt: { value: 0 }, uGlove: { value: 0 } };
function coatOn(mat, arm, bh, fem = false) {
  const BN = RIDER_META.bones, wr = Math.abs(bh[3 * BN.indexOf('wrist.L')]) - 0.03;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, COAT); sh.uniforms.uWr = { value: wr };
    const decl = sh.vertexShader.includes('attribute float aSh') ? '' : 'attribute float aSh; ';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + decl + 'uniform vec4 uCoat; uniform float uPuff; uniform float uGlove; uniform float uWr; varying vec3 vCP; varying float vCSh;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vCP = position; vCSh = aSh;
if (uCoat.w > 0.5 && ${arm ? 'abs(position.x) < uWr' : 'aSh < 0.5'}) transformed += normal * uPuff;
${arm ? 'if (uGlove > 0.5 && abs(position.x) > uWr - 0.01) transformed += normal * ' + (fem ? '0.0' : '0.004') + ';' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uCoat; uniform float uQuilt; uniform float uGlove; uniform float uWr; varying vec3 vCP; varying float vCSh;')
      .replace('#include <map_fragment>', `#include <map_fragment>
if (uCoat.w > 0.5 && ${arm ? 'abs(vCP.x) < uWr' : 'vCSh < 0.5'}) {
  float l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  vec3 c = uCoat.rgb * clamp(0.75 + 0.9 * l, 0.75, 1.2);
  if (uQuilt > 0.5) c *= 0.55 + 0.45 * smoothstep(0.08, 0.42, abs(fract(vCP.y / 0.075) - 0.5));
  diffuseColor.rgb = c;
}
${arm ? `if (uGlove > 0.5 && abs(vCP.x) > uWr - 0.01) {   // gants d'hiver : main entière + manchette
  float cuff = 1.0 - smoothstep(0.0, 0.03, abs(vCP.x) - uWr + 0.01);
  diffuseColor.rgb = mix(vec3(0.07, 0.075, 0.085), vec3(0.75, 0.12, 0.1), cuff * 0.85);
}` : ''}`);
  };
  const pk = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (pk ? pk() : '') + 'coat' + (arm ? 'a' : 'c') + (fem ? 'f' : '');
}
const ARTIST_LOOK = !new URLSearchParams(location.search).has('glbcolors');   // Patrick : garder le visuel de l'artiste sans rien changer
function glbMesh(J, G, club) {
  const { meta, A, imgs } = G, n = A.pos.length / 3;
  const pos = Float32Array.from(A.pos, v => v / 10000);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(A.nrm, v => v / 127), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(A.uv, v => v / 65535), 2));
  const SI = Uint16Array.from(A.si), SW = Float32Array.from(A.sw, x => x / 255);
  // Patrick : le bassin « roulait » trop en pédalant → les fesses suivent le bassin (posées sur la selle), pas les cuisses
  { const BN = meta.bones, bh = A.bh, legB = new Set(['upperleg01.L', 'upperleg01.R', 'upperleg02.L', 'upperleg02.R'].map(b => BN.indexOf(b)));
    const hl = BN.indexOf('upperleg01.L'), hipX = Math.abs(bh[3 * hl]), hipY = bh[3 * hl + 1], hipZ = bh[3 * hl + 2];
    const QG = new URLSearchParams(location.search), GL = +(QG.get('gl') ?? 0), TOPA = +(QG.get('gt') ?? -0.04), GLO = +(QG.get('go') ?? 0.1);
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    if (QG.has('gdbg')) console.error('glute', hl, hipX, hipY, hipZ, BN.length);
    for (let i = 0; i < n; i++) {
      const x = Math.abs(pos[3 * i]), y = pos[3 * i + 1], z = pos[3 * i + 2];
      if (y > hipY + 0.08 || y < hipY - GLO - 0.1) continue;
      const cut = GL * ss(-0.08, 0.02, hipZ - z) * ss(hipY - GLO - 0.1, hipY - GLO, y) * (1 - ss(hipY + TOPA, hipY + TOPA + 0.06, y)) * (1 - ss(1.3, 1.8, x / hipX));
      if (cut <= 0) continue;
      let moved = 0;
      for (let k = 0; k < 4; k++) if (legB.has(SI[4 * i + k])) { const d = SW[4 * i + k] * cut; SW[4 * i + k] -= d; moved += d; }
      if (!moved) continue;
      let slot = -1; for (let k = 0; k < 4; k++) if (SI[4 * i + k] === 0 && SW[4 * i + k] > 0) slot = k;
      if (slot < 0) { let mn = 9; for (let k = 0; k < 4; k++) if (SW[4 * i + k] < mn) { mn = SW[4 * i + k]; slot = k; } moved += SW[4 * i + slot]; SW[4 * i + slot] = 0; SI[4 * i + slot] = 0; }
      SW[4 * i + slot] += moved;
    } }
  // Patrick (11.04) : vu de dos, le bas du maillot partait à droite et à gauche à chaque coup de pédale
  // (l'ourlet était accroché à plus de 50 % aux cuisses, chacune tirant de son côté). Chaque poids « cuisse gauche »
  // est partagé à parts égales avec la cuisse droite (et inversement) : les deux cuisses montent et descendent en
  // opposition, leur moyenne bouge à peine → le tissu garde sa place et sa forme, l'ourlet reste une coupe droite
  { const BN = meta.bones, bh = A.bh, idx = A.idx, cloth = new Uint8Array(n);
    const hipY = bh[3 * BN.indexOf('upperleg01.L') + 1], ci = meta.mats.findIndex(e => e.name === 'CLOTHING');
    for (const [start, count, mi] of meta.groups) if (mi === ci) for (let k = start; k < start + count; k++) cloth[idx[k]] = 1;
    const QH = new URLSearchParams(location.search), Y0 = hipY + +(QH.get('hy0') ?? 0.04), Y1 = hipY + +(QH.get('hy1') ?? 0.13), ROOT = QH.get('hem') === 'root';
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const BELLY = +(QH.get('belly') ?? 1), BZ0 = +(QH.get('bz0') ?? -0.05), BZ1 = +(QH.get('bz1') ?? 0.05), hipZ = bh[3 * BN.indexOf('upperleg01.L') + 2];
    const pairs = [['upperleg01.L', 'upperleg01.R'], ['upperleg02.L', 'upperleg02.R']].map(([l, r]) => [BN.indexOf(l), BN.indexOf(r)]);
    // coupe droite : à une même hauteur (au repos), tout le tour de taille prend la même part de cuisses que la moyenne
    // de cette hauteur → au lieu d'un chevron (côtés tirés vers le bas), l'ourlet reste une ligne horizontale
    const BIN = 0.01, legSum = new Map(), legCnt = new Map(), legOf = (i) => { let t = 0; for (let k = 0; k < 4; k++) if (pairs.some(p => p.includes(SI[4 * i + k]))) t += SW[4 * i + k]; return t; };
    for (let i = 0; i < n; i++) if (cloth[i] && pos[3 * i + 1] > Y0) { const b = Math.round(pos[3 * i + 1] / BIN); legSum.set(b, (legSum.get(b) || 0) + legOf(i)); legCnt.set(b, (legCnt.get(b) || 0) + 1); }
    const FLAT = !QH.has('hemv');
    if (!QH.has('oldhem')) for (let i = 0; i < n; i++) {
      if (!cloth[i]) continue;
      const cut = ss(Y0, Y1, pos[3 * i + 1]);
      if (cut <= 0) continue;
      const w = new Map();
      for (let k = 0; k < 4; k++) if (SW[4 * i + k] > 0) w.set(SI[4 * i + k], (w.get(SI[4 * i + k]) || 0) + SW[4 * i + k]);
      let toRoot = 0;
      for (const [l, r] of pairs) {
        const wl = w.get(l) || 0, wr = w.get(r) || 0, m = (wl + wr) / 2;
        if (ROOT) { toRoot += (wl + wr) * cut; w.set(l, wl * (1 - cut)); w.set(r, wr * (1 - cut)); }
        else { w.set(l, wl + (m - wl) * cut); w.set(r, wr + (m - wr) * cut); }
      }
      if (toRoot) w.set(0, (w.get(0) || 0) + toRoot);
      if (FLAT && !ROOT) {   // part des cuisses ramenée à la moyenne de la hauteur (le reste va aux os du buste déjà présents, sinon au bassin)
        const b = Math.round(pos[3 * i + 1] / BIN), tgt = legSum.get(b) / legCnt.get(b);
        let lg = 0, ot = 0; for (const [bn, v] of w) { if (pairs.some(p => p.includes(bn))) lg += v; else ot += v; }
        const want = lg + (tgt - lg) * cut;
        if (lg > 1e-4) for (const [bn, v] of w) if (pairs.some(p => p.includes(bn))) w.set(bn, v * want / lg);
        if (lg <= 1e-4 && want > 1e-4) for (const [l, r] of pairs.slice(1)) { w.set(l, want / 2); w.set(r, want / 2); }
        if (ot > 1e-4) { for (const [bn, v] of w) if (!pairs.some(p => p.includes(bn))) w.set(bn, v * (1 - want) / ot); }
        else w.set(0, 1 - want);
      }
      // 11.68 (Patrick : « de profil, presque pas de ventre, les jambes séparées du tronc ») : devant, le bas du maillot suivait
      // les cuisses qui montent et le ventre se creusait. Il tient maintenant au bassin ; derrière, rien ne change (ourlet, fesses).
      const front = BELLY * cut * ss(BZ0, BZ1, pos[3 * i + 2] - hipZ);
      if (front > 0) { let mv = 0; for (const [bn, v] of w) if (pairs.some(p => p.includes(bn))) { mv += v * front; w.set(bn, v * (1 - front)); } if (mv) w.set(0, (w.get(0) || 0) + mv); }
      const top = [...w].filter(e => e[1] > 1e-4).sort((x, y) => y[1] - x[1]).slice(0, 4), tot = top.reduce((t, e) => t + e[1], 0);
      for (let k = 0; k < 4; k++) { SI[4 * i + k] = top[k] ? top[k][0] : 0; SW[4 * i + k] = top[k] ? top[k][1] / tot : 0; }
    } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(A.idx), 1));
  g.setAttribute('aSh', new THREE.BufferAttribute(Float32Array.from(A.tag), 1));
  const used = [...new Set(meta.groups.map(q => q[2]))];
  for (const [start, count, mi] of meta.groups) g.addGroup(start, count, used.indexOf(mi));
  // textures identiques partagées par tous les cyclistes (le nôtre, les copains, les cyclistes virtuels) :
  // une seule copie en mémoire graphique au lieu d'une par cycliste et par réglage (rugosité = métal = même image)
  const tex = (i, srgb, key) => {
    if (!key && !NOSHARE) { const c = TEXS.get(imgId(imgs[i]) + (srgb ? 's' : 'l')); if (c) return c; }
    const t = key ? recolor(imgs[i], J, key + imgId(imgs[i]), meta.blueV) : new THREE.Texture(imgs[i]);
    t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    if (!key && !NOSHARE) TEXS.set(imgId(imgs[i]) + (srgb ? 's' : 'l'), t);
    return t;
  };
  const mats = used.map(mi => {
    const e = meta.mats[mi], skin = e.name === 'HEAD.001' || e.name === 'ARM';
    const cloth = e.name === 'CLOTHING' && (!ARTIST_LOOK || !!club);   // tenue personnalisée : couleurs et logo choisis par le cycliste
    const o = { map: tex(e.map, true, cloth ? 'c' : null),
      metalness: e.metal, roughness: 1, side: THREE.DoubleSide };
    if (e.nrm >= 0) o.normalMap = tex(e.nrm);
    if (e.mr >= 0) o.roughnessMap = o.metalnessMap = tex(e.mr); else o.roughness = e.name === 'HEAD' ? 0.6 : 0.8;   // la femme n'a pas de relief pour la tenue ni de rugosité pour la tête
    if (e.blend && e.alpha < 0.99) Object.assign(o, { transparent: true, opacity: e.alpha, depthWrite: false });
    else if (e.blend) o.alphaTest = 0.5;
    const m = skin ? new THREE.MeshPhysicalMaterial({ ...o, sheen: 0.3, sheenColor: 0xffc8a8, sheenRoughness: 0.6 })
      : cloth ? new THREE.MeshPhysicalMaterial({ ...o, sheen: 0.5, sheenRoughness: 0.5, sheenColor: 0x9ab0c8 }) : new THREE.MeshStandardMaterial(o);
    m.name = e.name;
    if (e.name === 'CLOTHING') logoOn(m, A.bh, cloth ? J : { main: 0x1d2f6f }, !cloth, cloth ? club : null, meta.sex === 'f');   // le texte n'est plus peint dans les textures
    if (e.name === 'CLOTHING' || e.name === 'ARM') coatOn(m, e.name === 'ARM', A.bh, meta.sex === 'f');
    if (e.name === 'CLOTHING') { const k0 = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => k0() + (cloth ? '|club' : '|artiste') + (meta.sex || ''); }   // un programme par sorte de tenue et par cycliste
    return m;
  });
  const mesh = new THREE.SkinnedMesh(g, mats);
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.userData.glb = true;
  return { mesh, H: A.bh, T: A.bt, pos, si: A.si, n, glb: true };
}
const HTW = +(new URLSearchParams(location.search).get('htw') || 0);
export function makeBody(J, fem, skinHex = 0xc48a64, G = null, club = null) {
  const MM = G ? glbMesh(J, G, club) : mhMesh(J, fem, skinHex, club), mesh = MM.mesh, pos = MM.pos, n = MM.n;

  // squelette au repos
  const names = RIDER_META.bones, par = RIDER_META.parent, H = MM.H, T = MM.T, nb = names.length;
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
    extra[i] = new THREE.Quaternion().setFromAxisAngle(ax, (f === 1 ? 0.35 : (k === 1 ? 0.9 : 0.75)));
  }
  // repère de la tête (pour accrocher le casque) : centre et taille du crâne au repos
  const hb = bi.head; const hc = V(), cnt = [0];
  { const si = MM.si, mn = V(1e9, 1e9, 1e9), mx = V(-1e9, -1e9, -1e9);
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
        refs[am.wr] = [Z, MM.glb ? V(s * HTW, 1, 0) : V(0, 1, 0)];
      }
      if (i !== 0) solveFrom(i);
    }
    apply();
  }
  const hipOff = head[bi['upperleg01.L']].clone().add(head[bi['upperleg01.R']]).multiplyScalar(0.5).sub(head[0]);
  return { glb: !!MM.glb, mesh, pose, L, hipOff, bones, bi, headCenter: hc.sub(head[hb]), headSize: cnt[0], restHead: head };
}
