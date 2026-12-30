// Bornes kilométriques des cols (11.21, demande Patrick) : comme les bornes blanches à tête jaune des grands cols,
// une borne chaque kilomètre dans les montées d'au moins 300 m de dénivelé : distance jusqu'au sommet,
// altitude et pente moyenne du kilomètre suivant. À droite, face aux cyclistes qui montent. Construites près du cycliste.
import * as THREE from 'three';
import { sampleAt, offBridge } from './route.js';
import { ROAD_HALF } from './road.js';
import { placeAuBord, reserve } from './bord.js';

const MIN_GAIN = 300, DIP = 80, STEP = 25;

// montées : [début, sommet] d'après l'altitude de la route (une descente de plus de DIP m termine la montée)
export function findClimbs(R) {
  const L = R.length, out = [];
  let low = { s: 0, e: sampleAt(R, 0).e }, high = { ...low };
  for (let s = STEP; s <= L; s += STEP) {
    const e = sampleAt(R, Math.min(s, L)).e;
    if (e > high.e) high = { s, e };
    if (e < high.e - DIP || e < low.e) {
      if (high.e - low.e >= MIN_GAIN) out.push({ a: low.s, b: high.s, gain: high.e - low.e, top: high.e });
      low = { s, e }; high = { s, e };
    }
  }
  if (high.e - low.e >= MIN_GAIN) out.push({ a: low.s, b: high.s, gain: high.e - low.e, top: high.e });
  // début réel de la montée : on saute les kilomètres presque plats du pied ; puis au moins 3 % de moyenne
  const ok = [];
  for (const c of out) {
    while (c.b - c.a > 1000 && sampleAt(R, c.a + 1000).e - sampleAt(R, c.a).e < 20) c.a += STEP;
    const gain = c.top - sampleAt(R, c.a).e;
    if (gain >= MIN_GAIN && gain / (c.b - c.a) >= 0.03) ok.push(c);
  }
  return ok;
}

function borneTex(km, alt, pct) {
  const c = document.createElement('canvas'), W = 256, H = 384; c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f2c200'; g.fillRect(0, 0, W, 92);
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 50px Arial, Helvetica, sans-serif'; g.fillText('SOMMET', W / 2, 50);
  g.font = 'bold 112px Arial, Helvetica, sans-serif'; g.fillText(String(km), W / 2, 158);
  g.font = 'bold 44px Arial, Helvetica, sans-serif'; g.fillText('km', W / 2, 228);
  g.fillStyle = '#333'; g.fillRect(28, 262, W - 56, 4);
  g.fillStyle = '#111'; g.font = 'bold 36px Arial, Helvetica, sans-serif'; g.fillText('Alt. ' + alt + ' m', W / 2, 300);
  g.fillStyle = pct >= 9 ? '#c0161c' : pct >= 6 ? '#d26a00' : '#1d6f2c';
  g.font = 'bold 46px Arial, Helvetica, sans-serif'; g.fillText(pct.toFixed(1).replace('.', ',') + ' %', W / 2, 348);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class KmPosts {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.list = []; this.built = -1e9; this.mats = [];
    this.white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.7 });
    this.yellow = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.6 });
    this.body = new THREE.BoxGeometry(0.46, 1, 0.22); this.body.translate(0, 0.5, 0);
    this.cap = new THREE.CylinderGeometry(0.23, 0.23, 0.22, 20, 1, false, 0, Math.PI); this.cap.rotateZ(Math.PI / 2); this.cap.rotateY(Math.PI / 2);
    this.plane = new THREE.PlaneGeometry(1, 1);
  }
  setRoute(route, terrain) {
    this.route = route; this.terrain = terrain; this.clear(); this.built = -1e9;
    const out = [];
    for (const c of findClimbs(route)) {
      for (let k = 1; c.b - k * 1000 > c.a + 150; k++) {
        const s = c.b - k * 1000, e0 = sampleAt(route, s).e, e1 = sampleAt(route, s + 1000).e;
        out.push({ s: offBridge(route, s), km: k, alt: Math.round(e0), pct: Math.max(0, (e1 - e0) / 10) });
      }
    }
    const P = reserve(route, 'bornes');   // hors des carrefours : au plus 60 m plus loin, sinon pas de borne (bord.js)
    for (const b of out) if ((b.pl = placeAuBord(route, terrain, b.s, { off: ROAD_HALF + 1.0, demi: 0.23, loin: 60, eviter: P.occupe }))) { P.prend(b.pl); b.s = b.pl.s; }
    this.list = out.filter(b => b.pl).sort((a, b) => a.s - b.s); this.climbs = out.length;
  }
  clear() {
    for (const o of this.group.children.slice()) this.group.remove(o);
    for (const m of this.mats) { m.map.dispose(); m.dispose(); } this.mats = [];
  }
  build(s) {
    this.clear(); this.built = s;
    for (const b of this.list) if (b.s > s - 300 && b.s < s + 1800) this.group.add(this.borne(b));
  }
  borne(b) {
    const R = this.route, st = b.pl.st, g = new THREE.Group();
    const rx = -Math.cos(st.head), rz = Math.sin(st.head), fx = Math.sin(st.head), fz = Math.cos(st.head);
    const { x, z } = b.pl;
    const h = Math.max(Math.min(this.terrain.sample(x, z).h, st.e + 0.6), R.trottoirs?.sol(x, z) ?? -1e9) - 0.08;
    const a = 0.35, nx = -fx * Math.cos(a) - rx * Math.sin(a), nz = -fz * Math.cos(a) - rz * Math.sin(a);
    g.position.set(x, h, z); g.rotation.y = Math.atan2(nx, nz);
    const H = 0.95;
    const body = new THREE.Mesh(this.body, this.white); body.scale.y = H; body.castShadow = true; g.add(body);
    const cap = new THREE.Mesh(this.cap, this.yellow); cap.position.y = H; cap.castShadow = true; g.add(cap);
    const m = new THREE.MeshStandardMaterial({ map: borneTex(b.km, b.alt, b.pct), roughness: 0.6 }); this.mats.push(m);
    const face = new THREE.Mesh(this.plane, m); face.position.set(0, H - 0.69 / 2 + 0.02, 0.111); face.scale.set(0.46, 0.69, 1); g.add(face);
    return g;
  }
  update(s, visible = true) {
    if (!this.route) return;
    this.group.visible = visible;
    if (Math.abs(s - this.built) > 600) this.build(s);
  }
}
