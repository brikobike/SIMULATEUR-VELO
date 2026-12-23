// Public et sièges du vélodrome (demande de Patrick, 2026-12-23 : « améliore un peu le visuel de la salle, du public et des sièges »).
// Tout est dessiné en quelques lots par secteur de tribune : un secteur hors de l'écran ne coûte rien. Le mouvement est calculé par la carte graphique.
import * as THREE from 'three';

const T3 = THREE;
// parties d'une personne : 0 haut, 1 peau, 2 cheveux, 3 pantalon, 4 manche (bouge), 5 main (bouge), 6 chaussures
function assembler(l) {
  const pos = [], nor = [], part = [];
  for (const [g0, k] of l) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) part.push(k); }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new T3.Float32BufferAttribute(part, 1)); return g;
}
const membre = (a, b, r0, r1, n) => { const A = new T3.Vector3(...a), v = new T3.Vector3(...b).sub(A), l = v.length(); return new T3.CylinderGeometry(r1, r0, l, n, 1, true).applyQuaternion(new T3.Quaternion().setFromUnitVectors(new T3.Vector3(0, 1, 0), v.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
function personne(debout, simple, longs) {
  const n = simple ? 4 : 6, y = debout ? 0.36 : 0, l = [];   // assis : bassin à 0,48 m ; debout : à 0,84 m
  l.push([new T3.CylinderGeometry(0.185, 0.145, 0.46, simple ? 6 : 9).scale(1, 1, 0.62).translate(0, 0.74 + y, -0.04), 0], [new T3.SphereGeometry(0.185, simple ? 6 : 9, simple ? 2 : 3, 0, 6.2832, 0, 1.5708).scale(1, 0.42, 0.62).translate(0, 0.97 + y, -0.04), 0]);
  l.push([new T3.CylinderGeometry(0.045, 0.055, 0.12, n, 1, true).translate(0, 1.07 + y, -0.03), 1], [new T3.SphereGeometry(0.098, simple ? 7 : 11, simple ? 5 : 8).scale(0.92, 1.18, 1.02).translate(0, 1.21 + y, -0.01), 1]);
  l.push([new T3.SphereGeometry(0.112, simple ? 7 : 11, simple ? 3 : 5, 0, 6.2832, 0, longs ? 1.9 : 1.45).scale(0.94, 1.14, 1.04).rotateX(-0.38).translate(0, 1.222 + y, -0.025), 2]);
  if (longs) l.push([new T3.BoxGeometry(0.19, 0.2, 0.06).translate(0, 1.1 + y, -0.095), 2]);
  for (const x of [-1, 1]) {
    if (debout) { l.push([membre([x * 0.185, 0.93 + y, -0.04], [x * 0.235, 0.68 + y, -0.02], 0.055, 0.045, n), 4], [membre([x * 0.235, 0.68 + y, -0.02], [x * 0.2, 0.47 + y, 0.08], 0.045, 0.035, n), 4], [new T3.BoxGeometry(0.06, 0.09, 0.06).translate(x * 0.2, 0.43 + y, 0.1), 5]);
      l.push([membre([x * 0.08, 0.54 + y, -0.04], [x * 0.1, 0.05, -0.02], 0.09, 0.055, n), 3], [new T3.BoxGeometry(0.09, 0.07, 0.25).translate(x * 0.1, 0.035, 0.04), 6]); }
    else { l.push([membre([x * 0.185, 0.93, -0.04], [x * 0.235, 0.7, 0.06], 0.055, 0.045, n), 4], [membre([x * 0.235, 0.7, 0.06], [x * 0.09, 0.62, 0.27], 0.045, 0.035, n), 4], [new T3.BoxGeometry(0.07, 0.06, 0.09).translate(x * 0.07, 0.61, 0.3), 5]);
      l.push([membre([x * 0.09, 0.52, -0.06], [x * 0.11, 0.5, 0.36], 0.085, 0.065, n), 3], [membre([x * 0.11, 0.52, 0.36], [x * 0.11, 0.07, 0.34], 0.06, 0.045, n), 3]); if (!simple) l.push([new T3.BoxGeometry(0.09, 0.07, 0.24).translate(x * 0.11, 0.04, 0.4), 6]); }
  }
  return assembler(l);
}
// siège coque : assise creusée, dossier arrondi, pied métallique
function siege(simple) {
  const prof = simple ? [[0.22, 0.4], [-0.15, 0.42], [-0.25, 0.82]] : [[0.235, 0.385], [0.2, 0.425], [0, 0.415], [-0.15, 0.435], [-0.205, 0.53], [-0.245, 0.74], [-0.25, 0.82]], nx = simple ? 2 : 5, pos = [], idx = [];
  prof.forEach(([z, y], j) => { for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, haut = j === prof.length - 1; pos.push(u * (haut ? 0.17 : 0.225), y + (j < prof.length / 2 ? 0.035 * u * u : 0) - (haut ? 0.03 * u * u : 0), z + (j >= prof.length / 2 ? 0.05 * u * u : 0)); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return assembler([[g, 0], [new T3.BoxGeometry(0.05, 0.4, 0.05).translate(0, 0.2, -0.08), 7]]);
}

const HAUTS = [0x1f2a44, 0x2c2f33, 0x17191c, 0x3b4048, 0x7a8794, 0xe8e6e0, 0x24466e, 0x9c2430, 0x56606a, 0x3a7ca5, 0xc9a14a, 0x4a5a44, 0x8a5a78, 0xd9d2c4, 0x2f6b5e], BAS = [0x1f2a3c, 0x2a3f5f, 0x17181a, 0x4b4f55, 0x6d6353, 0x34383d], PEAU = [0xe0ac84, 0xc68e63, 0x8d5a3a, 0xf0c7a4, 0x5d3b28, 0xd9a07a], CHEV = [0x1a1411, 0x2f2018, 0x5a3b22, 0x8a6239, 0xb9965a, 0x8f8c88, 0x111112, 0x6b2f1a];

export function construirePublic(racine, rnd, { sieges, gens, debout, simple, secteurs = 12 }) {
  const u = { uT: { value: 0 }, uVu: { value: new T3.Vector3(0, -99, 0) }, uJoie: { value: 0 } };
  const o = new T3.Object3D(), c = new T3.Color(), hasard = (l, k0 = 0.85, k1 = 0.3) => c.set(l[Math.floor(rnd() * l.length)]).multiplyScalar(k0 + rnd() * k1).clone();
  const etoffe = new T3.MeshStandardMaterial({ roughness: 0.85 });
  etoffe.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; attribute vec3 iPeau; attribute vec3 iChev; attribute vec3 iBas; attribute float iPh; uniform float uT; uniform float uJoie; uniform vec3 uVu;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n if (part > 5.5) vColor = vec3(0.05); else if (part > 4.5 || (part > 0.5 && part < 1.5)) vColor = iPeau; else if (part > 1.5 && part < 2.5) vColor = iChev; else if (part > 2.5 && part < 3.5) vColor = iBas;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ou = instanceMatrix[3].xyz; float pres = 1.0 - smoothstep(7.0, 20.0, distance(ou.xz, uVu.xz)); float e = clamp(max(pres, uJoie) * 1.4 - iPh * 0.9, 0.0, 1.0), haut = max(0.0, position.y - 0.45);
          transformed.x += sin(uT * (0.7 + iPh) + iPh * 40.0) * 0.022 * haut; transformed.z += sin(uT * 0.9 + iPh * 71.0) * 0.015 * haut;
          transformed.y += e * abs(sin(uT * 7.0 + iPh * 30.0)) * 0.04;
          if (part > 3.5 && part < 5.5) { float g = clamp((0.95 - position.y) * 2.4, 0.0, 1.0); transformed.y += e * g * (0.62 + 0.08 * sin(uT * 11.0 + iPh * 50.0)); transformed.x += e * g * sign(position.x) * (0.10 + 0.06 * sin(uT * 11.0 + iPh * 50.0)); transformed.z -= e * g * 0.12; } }`); };
  const plastique = new T3.MeshStandardMaterial({ roughness: 0.42, side: T3.DoubleSide });
  plastique.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part;').replace('#include <color_vertex>', '#include <color_vertex>\n if (part > 6.5) vColor = vec3(0.12);'); };
  const secteur = (e) => Math.floor((Math.atan2(e[2] / 1.4, e[0]) / (Math.PI * 2) + 0.5) * secteurs) % secteurs;
  function lots(geo, mat, liste, placer, gensOn, nom) {
    const S = Array.from({ length: secteurs }, () => []); for (const e of liste) S[secteur(e)].push(e);
    for (const l of S) { if (!l.length) continue; const g = gensOn ? geo.clone() : geo, m = new T3.InstancedMesh(g, mat, l.length), A = gensOn ? { iPeau: new Float32Array(l.length * 3), iChev: new Float32Array(l.length * 3), iBas: new Float32Array(l.length * 3), iPh: new Float32Array(l.length) } : null;
      l.forEach((e, k) => { o.rotation.set(0, e[3], 0); o.position.set(e[0], e[1], e[2]); o.scale.setScalar(1); m.setColorAt(k, placer(o)); o.updateMatrix(); m.setMatrixAt(k, o.matrix); if (A) { hasard(PEAU, 0.92, 0.16).toArray(A.iPeau, k * 3); hasard(CHEV).toArray(A.iChev, k * 3); hasard(BAS).toArray(A.iBas, k * 3); A.iPh[k] = rnd(); } });
      if (A) for (const [n, a] of Object.entries(A)) g.setAttribute(n, new T3.InstancedBufferAttribute(a, n === 'iPh' ? 1 : 3));
      m.computeBoundingSphere(); m.boundingSphere.radius += 1; m.name = nom; m.receiveShadow = false; racine.add(m); }
  }
  const vetu = (o) => { o.rotation.y += (rnd() - 0.5) * 0.6; const k = 0.93 + rnd() * 0.14; o.scale.set(k * (0.94 + rnd() * 0.16), k, k); return hasard(HAUTS); };
  lots(siege(simple), plastique, sieges, () => c.set(0xb81426).multiplyScalar(0.86 + rnd() * 0.22), false, 'sieges');
  const deux = (l, d, nom) => { const L = [[], []]; for (const e of l) L[rnd() < 0.42 ? 1 : 0].push(e); L.forEach((q, i) => lots(personne(d, simple, i === 1), etoffe, q, vetu, true, nom)); };
  deux(gens, false, 'public'); deux(debout, true, 'debout');
  const fixe = matchMedia('(prefers-reduced-motion:reduce)').matches;
  return { animer(dt, p, joie) { if (fixe) return; u.uT.value = (u.uT.value + dt) % 3600; u.uVu.value.copy(p); u.uJoie.value += ((joie || 0) - u.uJoie.value) * Math.min(1, dt * 2); } };
}
