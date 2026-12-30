// Éclairage de nuit : phare et feu arrière du vélo, lampadaires dans les villages traversés,
// (fenêtres allumées des maisons : batitex.js). Les lumières existent toujours (pas de recompilation des
// matériaux) ; seule leur intensité suit la nuit.
import * as THREE from 'three';
import { sampleAt, offBridge } from './route.js';
import { ROAD_HALF } from './road.js';
import { placeAuBord } from './bord.js';
import { NIGHT } from './daylight.js';
import { townRadius } from './townsigns.js';
import { auMaroc } from './region.js';

const LAMP_COL = 0xffc27a;

// feux du vélo (sur le groupe du cycliste : avant = +z)
export function bikeLights(rider, withLights) {
  const g = new THREE.Group();
  const fl = rider.userData.frontLight;   // dessiné avec le vélo (rider.js)
  const rear = new THREE.MeshStandardMaterial({ color: 0x441111, emissive: 0xff1a10, emissiveIntensity: 0 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.06, 0.02), rear); b.position.set(0, 0.78, -0.42); g.add(b);
  let spot = null, red = null;
  if (withLights) {
    spot = new THREE.SpotLight(0xfff4e0, 0, 90, 0.36, 0.5, 1.3); spot.position.set(0, 0.95, 0.65);
    spot.target.position.set(0, -0.2, 14); g.add(spot, spot.target);
    red = new THREE.PointLight(0xff2010, 0, 5, 2); red.position.set(0, 0.78, -0.5); g.add(red);
  }
  rider.add(g);
  // lampe frontale : suit la tête (accrochée au casque)
  let head = null; const hl = rider.userData.headlamp;
  if (withLights && hl) {
    head = new THREE.SpotLight(0xf4f6ff, 0, 60, 0.3, 0.6, 1.4); head.position.set(0, 0, 0.02);
    head.target.position.set(0, -0.15, 10); hl.anchor.add(head, head.target);
  }
  // frontal, frontOn : lampe et feu avant pris dans les sacoches 🎒, visibles jour et nuit (12.75) ; yaw : tête tournée (regard.js, + = droite)
  // allume : null = feux automatiques (suivent la nuit), true / false = interrupteur du cycliste ; le feu arrière suit toujours la nuit
  return (night, t, frontal = true, frontOn = true, yaw = 0, allume = null) => {
    const on = night > 0.3 ? 1 : night / 0.3, feu = allume == null ? on : allume ? Math.max(on, 0.25) : 0, verre = allume ? 1 : feu, fo = frontOn ? feu : 0;
    if (fl) { fl.group.visible = frontOn; fl.lensM.emissiveIntensity = frontOn ? 3 * verre : 0; }
    rear.emissiveIntensity = 2 * on;
    const at = rider.userData.rearLight?.(); if (at) { b.position.copy(at); if (red) red.position.set(0, at.y, at.z - 0.08); }   // 11.67 : le feu flottait derrière la selle
    if (spot) { spot.intensity = 900 * fo; red.intensity = 1.5 * on; }
    const h = frontal ? feu : 0;
    if (hl) { hl.lensM.emissiveIntensity = frontal ? 3 * verre : 0; for (const p of hl.parts || []) p.visible = frontal; }
    if (head) { head.intensity = 500 * h; head.target.position.set(-Math.sin(yaw) * 10, -0.15, Math.cos(yaw) * 10); }
  };
}

// (Patrick, 2026-12-27) : pas de lampadaire hors agglomération, sauf 1 km avant et après ; aucun en montagne. Un lieu nommé ne
// suffit pas (lieu-dit, cap, refuge, mas isolé) : il faut un vrai bourg près de la route, d'après les bâtiments du parcours.
// Maroc (Patrick, 2026-12-28 : « y a-t-il des lampadaires dans les bleds comme ça », puis 2026-12-30 à Asni : « pas de mobilier urbain dans les
// villages marocains, pas de trottoir non plus, pas de passage clouté, pas de lampadaire ») : grandes villes seulement (importance 1, « city »
// d'OpenStreetMap : Marrakech, Agadir… ; Asni y est noté « town »), sans la marge d'1 km. bourgs : aussi les bourgs (passants sur le bas-côté).
const LAMP_MARGIN = 1000;
const OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldlamps');   // essais : lampadaires d'avant (tous les lieux nommés)
export function lampTowns(route, terrain, bourgs = false) {
  const real = terrain.real, known = !!real?.bcell?.size, out = [], maroc = auMaroc(route.lat0, route.lon0);
  for (const p of route.places || []) {
    if (p.typ !== 0 || (maroc && p.imp > (bourgs ? 2 : 1))) continue;
    if (known) {
      const i = Math.max(0, Math.min(route.n - 1, Math.round(p.s / route.step))), b = real.builtAround(route.x[i], route.z[i], 400);
      if (!(b.big >= 50 || (b.big >= 25 && b.church))) continue;   // 50 bâtiments, ou 25 autour d'une église
    } else if (p.imp > 3) continue;   // parcours sans bâtiments : villes et villages, pas les hameaux
    const r = townRadius(p.imp); out.push({ s: p.s, name: p.name, a: p.s - r, b: p.s + r });
  }
  return out;
}

// lampadaires : dans les villages (lieux du parcours, hors cols) et à 1 km au plus, tous les ~32 m, en quinconce
export class StreetLamps {
  constructor(scene, nLights) {
    this.scene = scene; this.route = null; this.lamps = []; this.built = -1e9;
    const pole = new THREE.CylinderGeometry(0.07, 0.1, 6, 6); pole.translate(0, 3, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 1.1); arm.translate(0, 5.95, 0.5);
    const head = new THREE.BoxGeometry(0.35, 0.14, 0.5); head.translate(0, 5.85, 1.05);
    const bulb = new THREE.BoxGeometry(0.28, 0.04, 0.4); bulb.translate(0, 5.77, 1.05);
    this.metal = new THREE.MeshStandardMaterial({ color: 0x2f3236, roughness: 0.6, metalness: 0.5 });
    this.glow = new THREE.MeshStandardMaterial({ color: 0x777777, emissive: LAMP_COL, emissiveIntensity: 0 });
    this.geo = { pole, arm, head, bulb };
    this.mesh = null; this.bulbs = null;
    this.lights = [];
    for (let i = 0; i < nLights; i++) { const L = new THREE.PointLight(LAMP_COL, 0, 28, 1.6); L.position.set(0, -1000, 0); scene.add(L); this.lights.push(L); }
  }
  setRoute(route, terrain) { this.route = route; this.terrain = terrain; this.built = -1e9; this.towns = lampTowns(route, terrain); this.marge = auMaroc(route.lat0, route.lon0) ? 0 : LAMP_MARGIN; this.zones = (route.places || []).filter(p => p.typ !== 1 && p.typ !== 4 && !p.auto).map(p => [p.s - 380, p.s + 380]); this.clear(); }
  clear() { if (this.mesh) { this.scene.remove(this.mesh, this.bulbs); this.mesh.dispose(); this.bulbs.dispose(); this.mesh = this.bulbs = null; } this.lamps = []; }
  inVillage(s) { return this.zones.some(([a, b]) => s > a && s < b) && (OLD || this.towns.some(t => s > t.a - this.marge && s < t.b + this.marge)); }
  build(s) {
    this.clear(); this.built = s;
    const R = this.route, T = this.terrain, pts = [];
    const s0 = Math.max(0, s - 400), s1 = Math.min(R.length, s + 2200);
    for (let at = Math.ceil(s0 / 32) * 32; at < s1; at += 32) {
      if (!this.inVillage(at) || offBridge(R, at) !== at) continue;
      const side = (at / 32) % 2 ? -1 : 1;   // toujours le même côté au même endroit
      const pl = placeAuBord(R, T, at, { off: ROAD_HALF + 1.3, cote: side, loin: 12, marge: 0.4 }); if (!pl) continue;   // jamais sur une route voisine ni dans un mur
      const { st, x, z } = pl;
      const h = T.sample(x, z).h;
      if (h < 0.5 || Math.abs(h - st.e) > 2.5) continue;
      pts.push({ x, y: Math.min(h, st.e) - 0.05, z, ry: st.head + (side > 0 ? Math.PI / 2 : -Math.PI / 2), s: at });   // bras tourné vers la chaussée
    }
    this.lamps = pts;
    if (!pts.length) return;
    const parts = [this.geo.pole, this.geo.arm, this.geo.head];
    const merged = mergeSimple(parts);
    this.mesh = new THREE.InstancedMesh(merged, this.metal, pts.length);
    this.bulbs = new THREE.InstancedMesh(this.geo.bulb, this.glow, pts.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    pts.forEach((p, i) => { q.setFromEuler(e.set(0, p.ry, 0)); m.compose(new THREE.Vector3(p.x, p.y, p.z), q, one); this.mesh.setMatrixAt(i, m); this.bulbs.setMatrixAt(i, m); p.lx = p.x + Math.sin(p.ry) * 1.05; p.lz = p.z + Math.cos(p.ry) * 1.05; });
    this.mesh.castShadow = true;
    this.scene.add(this.mesh, this.bulbs);
  }
  update(s, cam, night) {
    if (!this.route) return;
    if (Math.abs(s - this.built) > 700) this.build(s);
    this.glow.emissiveIntensity = 4 * night;
    // les vraies lumières vont aux lampadaires les plus proches devant la caméra
    const near = night > 0.05 ? this.lamps.filter(p => p.s > s - 40).sort((a, b) => Math.hypot(a.x - cam.x, a.z - cam.z) - Math.hypot(b.x - cam.x, b.z - cam.z)) : [];
    this.lights.forEach((L, i) => {
      const p = near[i];
      if (p) { L.position.set(p.lx, p.y + 5.6, p.lz); L.intensity = 260 * night; } else { L.intensity = 0; L.position.y = -1000; }
    });
  }
}
function mergeSimple(geos) {
  const pos = [], nor = [], idx = []; let off = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    const ix = g.index; for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off);
    off += p.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
