// Nouvel An 2027 (Patrick, 2027-01-01 : « un parcours dans le Cap Corse au bord de mer avec en arrière-plan un feu d'artifice bonne
// année 2027, que je pourrais proposer aux utilisateurs »). Parcours intégré : les 20,27 premiers km du Cap Corse, toujours de nuit
// par temps clair ; feu d'artifice tiré depuis la mer devant le cycliste, reflets sur l'eau, message écrit dans le ciel.
// Léger : points animés par la carte graphique. Le spectacle suit l'horloge : tous ceux qui roulent ensemble voient la même chose.
import * as THREE from 'three';
import { sampleAt } from './route.js';

export const NA_ID = 'nouvelan', NA_NOM = 'Nouvel An 2027 · Cap Corse', NA_M = 20340;   // 20,27 km une fois la trace lissée
export const NA_FIN = Date.UTC(2027, 1, 1);                  // proposé jusqu'au 31 janvier 2027
export const NA_MINUIT = Date.UTC(2026, 11, 31, 22, 58);     // départ à 23 h 58 (heure de Corse)
export const naOffert = () => Date.now() < NA_FIN;
const TEXTES = { fr: ['BONNE', 'ANNÉE'], en: ['HAPPY', 'NEW YEAR'], de: ['FROHES', 'NEUES JAHR'], it: ['BUON', 'ANNO'], es: ['FELIZ', 'AÑO'] };

// début du tracé du Cap Corse, coupé à la longueur voulue
export function naTrace(g) {
  const R = 6371000, rad = Math.PI / 180, pts = [g.pts[0]]; let d = 0;
  for (let i = 1; i < g.pts.length; i++) {
    const a = g.pts[i - 1], b = g.pts[i], l = 2 * R * Math.asin(Math.sqrt(Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2));
    if (d + l >= NA_M) { const f = (NA_M - d) / l; pts.push(a.map((v, k) => v + (b[k] - v) * f)); break; }
    d += l; pts.push(b);
  }
  return { name: NA_NOM, pts };
}

const LOIN = 950;   // m : distance du message
const SEA = 0.35, MONTE = 1.7, PAS = 0.45, CYCLE = 45, TXT_A = 25, TXT_D = 8.5;   // s : montée, pas de tir, durée du cycle, début et durée du message
const PALETTE = [[0xff3b2e, 0xffb04a], [0x3f8bff, 0xbfe0ff], [0x35e07a, 0xe8ffb0], [0xffc24a, 0xff7a1e], [0xd45bff, 0xff9ad8], [0xffffff, 0x9ec8ff], [0xff4f9a, 0xffe08a], [0x22dcd6, 0xffffff]];
const hasard = (k, n) => { const s = Math.sin(k * 127.1 + n * 311.7) * 43758.5453; return s - Math.floor(s); };

const TETE = /* glsl */`
uniform float uPx, uMir, uHor; varying vec3 vC; varying float vA;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
// place le point dans le ciel, ou à l'endroit exact de la mer où l'on voit son reflet (étiré par les vagues)
void poser(vec3 p, float taille, float a, float g) {
  float d = distance(p, cameraPosition), s = taille * uPx / d;
  if (uMir > 0.5) {
    float haut = cameraPosition.y - ${SEA.toFixed(2)}, f = haut / (haut + p.y - ${SEA.toFixed(2)});
    f *= 1.0 + (h1(g + floor(uHor * 9.0)) - 0.5) * 0.9 * (1.0 - f);
    p = vec3(mix(cameraPosition.xz, p.xz, f), 0.0).xzy; p.y = ${SEA.toFixed(2)};
    p.x += (h1(g * 1.7 + floor(uHor * 7.0)) - 0.5) * 0.02 * distance(p, cameraPosition);
    a *= haut > 0.3 && f > 0.0 && f < 1.0 ? 0.3 : 0.0; s *= 1.25;
  }
  vA = a * min(1.0, s / 1.5);
  gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(s, 1.5, 26.0);
}`;
const FRAG = /* glsl */`
varying vec3 vC; varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
  float c = smoothstep(1.0, 0.0, r);
  gl_FragColor = vec4(vC * (0.35 * c + 1.1 * c * c * c), vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// aD : direction + hasard ; aL : retard dans la traînée (0 à 1), rang de l'étincelle (0 à 1)
const VERT_OBUS = /* glsl */`
attribute vec4 aD; attribute vec2 aL;
uniform float uT, uR, uG, uVie, uTrain, uType, uSeed, uTaille; uniform vec3 uC, uDe, uC1, uC2;
${TETE}
void main() {
  vec3 p = uC; float a = 0.0, r = aD.w, g = aL.y * 913.0 + aL.x * 37.0 + uSeed, sz = uTaille;
  if (uT < 0.0) {                                                       // la fusée monte en laissant une traînée dorée
    if (aL.y < 0.07) {
      float k = 1.0 + (uT - aL.x * 0.32 - r * 0.05) / ${MONTE.toFixed(1)};
      if (k > 0.0) { p = mix(uDe, uC, 1.0 - (1.0 - k) * (1.0 - k)); p.xz += (vec2(h1(g), h1(g + 3.0)) - 0.5) * 3.0 * aL.x; a = (1.0 - aL.x) * 0.8; sz *= 0.75; }
      vC = vec3(2.6, 1.5, 0.6);
    }
  } else {
    float t = uT - aL.x * uTrain * min(1.0, uT * 1.5);
    vec3 dir = aD.xyz;
    if (uType > 1.5 && uType < 2.5) { float q = aL.y * 6.2832 * 3.0; dir = normalize(vec3(cos(q), 0.35 * sin(q + uSeed), sin(q))) * (aL.y < 0.5 ? 1.0 : 0.55); }   // anneaux
    else if (uType > 2.5 && uType < 3.5) { float q = floor(aL.y * 11.0); dir = normalize(vec3(h1(q + uSeed) - 0.5, h1(q + 5.0 + uSeed) * 0.9 - 0.25, h1(q + 9.0 + uSeed) - 0.5) + aD.xyz * 0.07) * (0.75 + 0.35 * r); }   // palmier
    else dir *= 0.86 + 0.2 * r;
    float vie = uVie * (0.8 + 0.3 * r), e = 1.0 - exp(-2.4 * t);
    p += dir * uR * e; p.y -= uG * t * t;
    float u = t / vie;
    a = u < 1.0 ? pow(1.0 - u, 1.3) * (1.0 - aL.x * 0.9) : 0.0;
    float sc = step(0.45, h1(g + floor(uT * 16.0)));
    a *= mix(1.0, sc, smoothstep(0.45, 0.7, u));                         // scintille avant de s'éteindre
    if (uType > 3.5) a *= mix(1.0, sc * 1.6, smoothstep(0.15, 0.3, u));  // crépitant
    vC = mix(uC1, uC2, smoothstep(0.25, 0.75, u)) * 2.4 + vec3(5.0) * exp(-t * 9.0);
    vC *= mix(0.03, 1.0, smoothstep(0.0, 0.3, t));   // à l'éclatement tous les points sont au même endroit : sans cela, halo carré blanc
  }
  poser(p, sz, a, g);
}`;
// aP : place dans le message (en largeurs de message), hasard, ligne
const VERT_TXT = /* glsl */`
attribute vec4 aP;
uniform float uT, uR, uPas; uniform vec3 uC, uDr;
${TETE}
void main() {
  float r = aP.z, g = r * 917.0, t = uT, e = 1.0 - exp(-3.2 * t), fin = max(0.0, t - 6.0 - r * 0.5);
  vec3 p = uC + (uDr * aP.x + vec3(0.0, aP.y, 0.0)) * uR * e;
  p += vec3(h1(g) - 0.5, h1(g + 2.0) - 0.5, h1(g + 4.0) - 0.5) * uR * (0.05 * exp(-2.0 * t) + 0.05 * fin); p.y -= uR * 0.035 * fin * fin;
  float a = t < 0.0 ? 0.0 : clamp(1.0 - fin / 1.8, 0.0, 1.0), sc = h1(g + floor(uHor * 10.0 + r * 10.0));
  vC = (aP.w > 0.5 ? vec3(1.0, 0.42, 0.1) : vec3(1.0, 0.6, 0.22)) * (1.9 + 1.3 * sc) + vec3(3.0, 2.4, 1.6) * exp(-t * 4.0); vC *= mix(0.03, 1.0, smoothstep(0.0, 0.3, t));
  poser(p, uR * uPas, a * (0.75 + 0.25 * sc), g);
}`;

const boite = new THREE.Sphere(new THREE.Vector3(), 1e6);
function geoObus(n, lag) {
  const g = new THREE.BufferGeometry(), D = [], L = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, q = i * 2.39996, r = Math.sqrt(1 - y * y), h = hasard(i, 3), j = () => (hasard(i, 11 + D.length % 3) - 0.5) * 0.1, d = [Math.cos(q) * r + j(), y + j(), Math.sin(q) * r + j()];
    for (let k = 0; k < lag; k++) { D.push(...d, h); L.push(k / lag, (i * 0.61803) % 1); }
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * lag * 3), 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 4)); g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 2)); g.boundingSphere = boite; return g;
}
// le message : points pris dans un texte dessiné une fois hors de l'écran
function geoTexte(lignes, max) {
  const H = 100, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), f = `900 ${H}px Arial, Helvetica, sans-serif`, esp = (s) => s.split('').join('\u200a');
  x.font = f; const W = Math.ceil(Math.max(...lignes.map(l => x.measureText(esp(l)).width))) + 20; c.width = W; c.height = Math.ceil(H * 1.16 * lignes.length);
  x.font = f; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; lignes.forEach((l, i) => x.fillText(esp(l), W / 2, H * 1.16 * (i + 0.53)));
  const d = x.getImageData(0, 0, c.width, c.height).data; let plein = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) plein++;
  const pas = Math.max(3, Math.sqrt(plein / max)), P = [];
  for (let j = 0, v = pas / 2; v < c.height; v += pas, j++) for (let u = (j % 2) * pas / 2; u < W; u += pas) if (d[((v | 0) * W + (u | 0)) * 4 + 3] > 128) P.push((u - W / 2) / W, (c.height / 2 - v) / W, hasard(P.length, 7), Math.floor(v / (H * 1.16)) === lignes.length - 1 ? 1 : 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.length / 4 * 3), 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(P, 4)); g.boundingSphere = boite; g.userData.ratio = c.height / W; g.userData.pas = 1.6 * pas / W; return g;
}

export class FeuArtifice {
  // son(force 0-1, côté -1..1) : détonation entendue
  constructor(scene, { mobile = false, langue = 'fr', son = () => {} } = {}) {
    Object.assign(this, { scene, mobile, langue, son, on: false, lueur: 0, teinte: new THREE.Color(), obus: [], decale: 0, slot: null, tirs: 0, messages: 0 });
  }
  setRoute(on, route, terrain) { this.on = on; this.route = route; this.terrain = terrain; this.slot = null; this.lueur = 0; if (on && !this.g) this.creer(); if (this.g) { this.g.visible = on; for (const o of this.obus) this.cacher(o); this.cacher(this.txt); } }
  cacher(o) { o.vif = false; for (const m of o.pts) m.visible = false; }
  paire(geo, vert, u) {   // le même dessin deux fois : dans le ciel, et son reflet sur la mer
    return [0, 1].map(mir => {
      const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: FRAG, uniforms: { ...u, uPx: this.uPx, uHor: this.uHor, uMir: { value: mir } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const p = new THREE.Points(geo, m); p.frustumCulled = false; p.renderOrder = 6; p.visible = false; this.g.add(p); return p;
    });
  }
  creer() {
    this.g = new THREE.Group(); this.scene.add(this.g); this.uPx = { value: 900 }; this.uHor = { value: 0 };
    const geo = geoObus(this.mobile ? 100 : 170, this.mobile ? 5 : 8);
    for (let i = 0; i < 16; i++) {
      const u = { uT: { value: 0 }, uR: { value: 90 }, uG: { value: 4 }, uVie: { value: 3 }, uTrain: { value: 0.3 }, uType: { value: 0 }, uSeed: { value: 0 }, uTaille: { value: 4 }, uC: { value: new THREE.Vector3() }, uDe: { value: new THREE.Vector3() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() } };
      this.obus.push({ u, pts: this.paire(geo, VERT_OBUS, u), vif: false });
    }
    const u = { uT: { value: 0 }, uR: { value: 500 }, uPas: { value: 0.01 }, uC: { value: new THREE.Vector3() }, uDr: { value: new THREE.Vector3(1, 0, 0) } };
    this.txt = { u, pts: this.paire(new THREE.BufferGeometry(), VERT_TXT, u), vif: false };
  }
  // un endroit en mer, devant le cycliste et dans son champ de vision (demi-angle dem) ; bords : de chaque côté du message
  place(s, k, dem, bords = false) {
    const R = this.route, p = sampleAt(R, Math.min(R.length, s)), q = sampleAt(R, Math.min(R.length, s + 80)), c = this.axe ? Math.atan2(this.v.x, this.v.z) : Math.atan2(Math.sin(p.head) + Math.sin(q.head), Math.cos(p.head) + Math.cos(q.head));
    for (let i = 0; i < 12; i++) {
      const u = hasard(k, 30 + i) * 2 - 1, a = c + dem * (bords ? Math.sign(u) * (0.72 + 0.25 * Math.abs(u)) : i < 6 ? u * 0.85 : u * 1.5), d = 620 + 650 * hasard(k, 50 + i), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      if (this.terrain.sample(x, z).h < -1) return { x, z };
    }
    // baie fermée devant nous : plus loin le long de la côte
    for (const av of [500, 900, 1300]) { const b = sampleAt(R, Math.min(R.length, s + av)); for (const o of [300, 700]) for (const e of [1, -1]) { const x = b.x - Math.cos(b.head) * o * e, z = b.z + Math.sin(b.head) * o * e; if (this.terrain.sample(x, z).h < -1) return { x, z }; } }
    return null;
  }
  // hauteur des collines devant le message, pour qu'il reste au-dessus
  relief(cam, sx, sz) { let m = 0; for (let d = 150; d < LOIN; d += 80) m = Math.max(m, (this.terrain.sample(cam.position.x + sx * d, cam.position.z + sz * d).h + 8 - cam.position.y) / d); return Math.min(0.17, m) * LOIN; }
  tirer(k, s, phase, cam) {
    this.cap(cam);
    const o = this.obus[k % this.obus.length], h = (n) => hasard(k, n), dem = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), pl = this.place(s, k, dem, phase === 'texte'); if (!pl) return;
    const u = o.u, type = [0, 0, 1, 1, 2, 3, 3, 4][Math.floor(h(3) * 8)], [a, b] = PALETTE[Math.floor(h(4) * PALETTE.length)], bas = phase === 'texte';
    u.uType.value = type; u.uSeed.value = h(5) * 100; u.uC.value.set(pl.x + (h(6) - 0.5) * 60, bas ? 60 + 40 * h(7) : 130 + 150 * h(7), pl.z + (h(8) - 0.5) * 60); u.uDe.value.set(pl.x, 1, pl.z);
    u.uR.value = (bas ? 40 : [95, 80, 85, 100, 90][type]) * (0.8 + 0.5 * h(9)); u.uG.value = [3, 6.5, 3, 6, 3][type]; u.uVie.value = [2.4, 3.9, 2.3, 3, 3][type]; u.uTrain.value = [0.3, 0.95, 0.16, 0.6, 0.15][type]; u.uTaille.value = type === 3 ? 5.5 : 4.2;
    if (type === 1) { u.uC1.value.set(0xffc873); u.uC2.value.set(0xff8a2a); } else { u.uC1.value.set(a); u.uC2.value.set(b); }
    o.t0 = k * PAS + MONTE + h(10) * PAS; o.vif = true; o.parti = false; this.tirs++;
  }
  message(s, t0, cam) {
    const T = this.txt, debout = cam.aspect < 1, cle = debout ? 'd' : 'l', [l1, l2] = TEXTES[this.langue] || TEXTES.fr;
    if (this.cle !== cle) { this.cle = cle; T.pts[0].geometry.dispose(); const g = geoTexte(debout ? [l1, ...l2.split(' '), '2027'] : [l1 + ' ' + l2, '2027'], this.mobile ? 1100 : 2400); for (const p of T.pts) p.geometry = g; T.u.uPas.value = g.userData.pas; }
    // taille réglée sur la largeur de l'écran ; bas du message juste au-dessus de l'horizon
    const v = this.cap(cam), dem = Math.tan(cam.fov * Math.PI / 360) * cam.aspect, h = this.terrain.sample.bind(this.terrain), cx = cam.position.x, cz = cam.position.z;
    const mer = (c) => [300, 600, 900].filter(d => h(cx - v.z * d * c, cz + v.x * d * c).h < -1).length, c = mer(1) - mer(-1);   // de quel côté est la mer
    this.cote = debout ? -0.07 : Math.sign(c) * Math.atan(dem) * 0.12; this.monte = null;   // téléphone tenu debout : à gauche de la mini-carte
    this.az = null; T.u.uR.value = LOIN * Math.min(0.56, dem * (debout ? 1.05 : 1.2)) * (this.ech || 1);
    T.t0 = t0; T.vif = true; this.messages++;
  }
  cap(cam) { const v = cam.getWorldDirection(this.v ||= new THREE.Vector3()); v.y = 0; return v.normalize(); }
  // devant nous et un peu du côté de la mer ; il glisse doucement dans le ciel pour rester lisible dans les virages
  suivre(dt, cam) {
    const T = this.txt, v = this.cap(cam), but = Math.atan2(v.x, -v.z) + this.cote, W = T.u.uR.value;
    if (this.az == null) this.az = but; else { const e = Math.atan2(Math.sin(but - this.az), Math.cos(but - this.az)); this.az += e * (1 - Math.exp(-dt * 1.3)); }
    const sx = Math.sin(this.az), sz = -Math.cos(this.az);
    const m = this.relief(cam, sx, sz) + 22; this.monte = this.monte == null ? m : this.monte + (m - this.monte) * (1 - Math.exp(-dt * 0.8));
    T.u.uC.value.set(cam.position.x + sx * LOIN, cam.position.y + Math.max(44, this.monte) + W * T.pts[0].geometry.userData.ratio / 2, cam.position.z + sz * LOIN); T.u.uDr.value.set(-sz, 0, sx);
  }
  // t : horloge (s) ; s : position sur le parcours ; haut : hauteur de l'image en points
  update(t, s, cam, haut) {
    if (!this.on) return;
    t += this.decale; this.uPx.value = haut / (2 * Math.tan(cam.fov * Math.PI / 360)); this.uHor.value = t % 1000;
    const k = Math.floor(t / PAS);
    if (this.slot == null || k - this.slot > 12 || k < this.slot) this.slot = k - 1;
    while (this.slot < k) {
      const n = ++this.slot, c = (n * PAS) % CYCLE, phase = this.force || (c < TXT_A - 2 ? 'feu' : c < TXT_A + TXT_D - 2 ? 'texte' : c < CYCLE - 5 ? 'bouquet' : 'calme');   // force, tenir, axe, ech : films de présentation seulement
      if (hasard(n, 21) < { feu: 0.66, texte: 0.22, bouquet: 0.95, calme: 0 }[phase]) this.tirer(n, s, phase, cam);
      if (c >= TXT_A && c < TXT_A + PAS) this.message(s, n * PAS, cam);
    }
    this.lueur = 0; this.teinte.setRGB(0, 0, 0);
    for (const o of this.obus) {
      if (!o.vif) continue;
      const q = t - o.t0; if (q > o.u.uVie.value * 1.1 + o.u.uTrain.value || q < -MONTE - 2) { this.cacher(o); continue; }
      o.u.uT.value = q; for (const p of o.pts) p.visible = q > -MONTE;
      if (q > 0) {
        const d = Math.hypot(o.u.uC.value.x - cam.position.x, o.u.uC.value.z - cam.position.z), f = Math.exp(-q * 2.2) * Math.min(1, 700 / d); this.lueur += f; this.teinte.r += o.u.uC1.value.r * f; this.teinte.g += o.u.uC1.value.g * f; this.teinte.b += o.u.uC1.value.b * f;
        if (!o.parti && q > d / 343) { o.parti = true; const e = cam.matrixWorld.elements, c = ((o.u.uC.value.x - cam.position.x) * e[0] + (o.u.uC.value.z - cam.position.z) * e[2]) / d; if (q < d / 343 + 0.5) this.son(Math.min(1, 600 / d), c); }   // le bruit arrive après la lumière
      }
    }
    if (this.txt.vif) { const q = t - this.txt.t0; if (!this.tenir && q > TXT_D || q < -1) this.cacher(this.txt); else { this.txt.u.uT.value = this.tenir ? Math.min(q, 5.5) : q; this.suivre(Math.min(0.1, Math.max(0, t - (this.tA ?? t))), cam); for (const p of this.txt.pts) p.visible = true; this.lueur += 0.25 * Math.min(1, Math.max(0, TXT_D - q)); this.teinte.r += 0.25; this.teinte.g += 0.18; this.teinte.b += 0.1; } }
    this.tA = t;
  }
}
