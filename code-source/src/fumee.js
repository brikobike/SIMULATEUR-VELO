// Fumée des cheminées en hiver (Patrick, 29/12 : « il ne manque plus que la fumée dans les cheminées en hiver »).
// Légère à dessiner : UN seul dessin pour toutes les cheminées, bouffées animées par la carte graphique, sans ombre ni image.
// Seulement une partie des maisons (toujours les mêmes), les plus proches de nous ; buildings.js donne le haut des vraies cheminées.
import * as THREE from 'three';

const N = 15;                       // bouffées par cheminée
const PART = 0.4;                   // part des cheminées allumées au cœur de l'hiver
const SEUIL = 0.3;                  // en dessous, ce n'est plus l'hiver (même règle que le nom de la saison)

// tirage fixe d'une cheminée, d'après sa place : la même maison fume à chaque passage
export function tirage(x, z) { const s = Math.sin(Math.round(x * 2) * 12.9898 + Math.round(z * 2) * 78.233) * 43758.5453; return s - Math.floor(s); }
export const part = (hiver) => hiver < SEUIL ? 0 : PART * Math.min(1, 0.4 + 0.6 * (hiver - SEUIL) / 0.4);

const VERT = /* glsl */`
attribute vec2 aQ; attribute float aK; attribute vec4 aC;
uniform float uT, uLoin, uForce; uniform vec2 uVent;
varying vec2 vQ; varying float vA; varying float vS;
#include <common>
#include <fog_pars_vertex>
void main() {
  float r = fract(aC.w * 91.7), dur = 8.0 + 4.0 * r;                    // chaque cheminée a son rythme
  float n = uT / dur + aK + r, g = fract(n), k = floor(n);
  float h1 = fract(sin(k * 17.3 + aK * 311.7 + r * 71.0) * 4375.85), h2 = fract(h1 * 57.31);
  float age = g * dur, haut = (5.0 + 4.0 * r) * (1.0 - exp(-age * 0.24)) / (1.0 + 0.12 * length(uVent));
  vec3 p = aC.xyz; p.y += haut;
  p.xz += uVent * (age - 1.8 * (1.0 - exp(-age / 1.8)));                // le vent la prend peu à peu
  p.xz += vec2(sin(age * 0.8 + r * 40.0), cos(age * 0.63 + r * 23.0)) * 0.07 * age + (vec2(h1, h2) - 0.5) * 0.09 * age;
  float taille = 0.42 + 0.19 * age;
  float d = distance(aC.xz, cameraPosition.xz);
  vA = uForce * smoothstep(0.0, 0.07, g) * pow(1.0 - g, 1.35) * (0.8 + 0.4 * h2) * (1.0 - smoothstep(uLoin * 0.75, uLoin, d));
  vS = h1 * 50.0;
  float a = h2 * 6.28 + age * 0.12, c = cos(a), s = sin(a);
  vQ = aQ;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  mvPosition.xy += mat2(c, s, -s, c) * aQ * taille;
  gl_Position = vA < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform vec3 uCol;
varying vec2 vQ; varying float vA; varying float vS;
#include <common>
#include <fog_pars_fragment>
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float b(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float r = dot(vQ, vQ); if (r > 1.0) discard;
  float n = b(vQ * 1.7 + vS) * 0.65 + b(vQ * 4.0 + vS) * 0.35;
  float a = vA * smoothstep(0.95, 0.05, r + (n - 0.5) * 0.9);
  gl_FragColor = vec4(uCol * (0.86 + 0.28 * n), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Fumee {
  constructor(scene, max = 80) {
    this.max = max; this.n = 0; this.t = 0; this.loin = 1; this.cible = 1; this.liste = [];
    const g = this.geo = new THREE.InstancedBufferGeometry(), q = [], k = [], x = [];
    for (let i = 0; i < N; i++) { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.push(u, v); k.push(i / N); } const o = i * 4; x.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
    g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(x);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.pos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aC', this.pos);
    g.instanceCount = 0;
    this.u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uLoin: { value: 1 }, uForce: { value: 0 }, uVent: { value: new THREE.Vector2(0.7, 0.3) }, uCol: { value: new THREE.Color(1, 1, 1) } }]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false, fog: true }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'fumee'; scene.add(this.mesh);
  }
  // les cheminées allumées les plus proches ; tiles = tuiles du décor en place
  choisir(tiles, x, z, hiver, portee) {
    const p = part(hiver), L = [];
    if (p > 0) for (const t of tiles.values()) {
      const c = t.blds?.geometry.userData.chem; if (!c) continue;
      for (let i = 0; i < c.length; i += 3) { const w = tirage(c[i], c[i + 2]); if (w >= p) continue; const d = Math.hypot(c[i] - x, c[i + 2] - z); if (d < portee) L.push([d, c[i], c[i + 1], c[i + 2], w]); }
    }
    L.sort((a, b) => a[0] - b[0]);
    // au-delà du nombre permis, la fumée s'efface avec la distance : aucune n'apparaît ni ne disparaît d'un coup
    this.cible = L.length > this.max ? L[this.max][0] - 6 : portee; if (!this.n) this.loin = this.cible;
    this.liste = L.slice(0, this.max); this.n = this.liste.length;
    this.liste.forEach((c, i) => this.pos.setXYZW(i, c[1], c[2], c[3], c[4])); this.pos.needsUpdate = true;
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
  }
  // o : tiles, x, z, hiver (0..1), portee (m), vent [x, z] en m/s, ciel et soleil (couleurs), soleil (force), nuit (0..1), pluie
  update(dt, o) {
    this.t += dt;
    if ((this.att = (this.att || 0) - dt) <= 0) { this.att = 0.5; this.choisir(o.tiles, o.x, o.z, o.hiver, o.portee); }
    if (!this.mesh.visible) return;
    const u = this.u; u.uT.value = this.t;
    this.loin = this.cible < this.loin ? this.cible : Math.min(this.cible, this.loin + dt * 60); u.uLoin.value = this.loin;
    u.uVent.value.lerp(V.set(o.vent[0], o.vent[1]).clampLength(0.3, 4), Math.min(1, dt * 0.5));
    u.uForce.value = 0.85 * (o.pluie > 0 ? 0.6 : 1) * (1 - 0.4 * o.nuit);
    u.uCol.value.copy(o.ciel).multiplyScalar(0.7).add(S.copy(o.soleil).multiplyScalar(o.force * 0.2));
    const c = u.uCol.value, g = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp(S.setRGB(g, g, g), 0.6);   // presque grise, même la nuit
  }
}
const V = new THREE.Vector2(), S = new THREE.Color();
