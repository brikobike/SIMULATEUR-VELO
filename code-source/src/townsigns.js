// Panneaux d'entrée et de sortie de ville/village au bord de la route (blanc bordé de rouge ; sortie = nom barré de rouge).
// Placés d'après les lieux habités du parcours (route.places, typ 0) : entrée avant le centre, sortie après,
// distance selon l'importance du lieu. Construits seulement près du cycliste.
import * as THREE from 'three';
import { sampleAt, offBridge } from './route.js';
import { ROAD_HALF } from './road.js';
import { placeAuBord, reserve } from './bord.js';

const OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldsigns');   // essais : anciens panneaux (trop grands)
const RAD = { 1: 1100, 2: 450, 3: 280 };   // demi-longueur de l'agglomération selon l'importance (m), 200 m au-delà
export const townRadius = (imp) => RAD[imp] || 200;

function signTex(name, exit) {
  const c = document.createElement('canvas'), W = 1024, H = 400; c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#d7262e'; g.beginPath(); g.roundRect(0, 0, W, H, 46); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(26, 26, W - 52, H - 52, 26); g.fill();
  const txt = name.toUpperCase(); let fs = 150;
  g.font = `bold ${fs}px Arial, Helvetica, sans-serif`; const w = g.measureText(txt).width;
  if (w > W - 120) { fs = Math.floor(fs * (W - 120) / w); g.font = `bold ${fs}px Arial, Helvetica, sans-serif`; }
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2 + 6);
  if (exit) { g.strokeStyle = '#d7262e'; g.lineWidth = 34; g.lineCap = 'round'; g.beginPath(); g.moveTo(70, H - 60); g.lineTo(W - 70, 60); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const largeur = (name) => Math.min(1.8, Math.max(1.0, 0.7 + 0.07 * name.length));   // m

export class TownSigns {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.list = []; this.built = -1e9; this.mats = new Map();
    this.post = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.45, metalness: 0.6 });
    this.back = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.6, metalness: 0.4 });
    this.postGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 8); this.postGeo.translate(0, 0.5, 0);
    this.plane = new THREE.PlaneGeometry(1, 1);
  }
  setRoute(route, terrain) {
    this.route = route; this.terrain = terrain; this.clear(); this.built = -1e9; this.mats.forEach(m => { m.map.dispose(); m.dispose(); }); this.mats.clear();
    const L = route.length, towns = [];
    for (const p of (route.places || []).slice().sort((a, b) => a.imp - b.imp)) {
      if (p.typ !== 0) continue;
      const r = townRadius(p.imp);
      if (towns.some(t => Math.abs(t.s - p.s) < 150)) continue;   // deux noms pour le même endroit : on garde le plus important
      towns.push({ s: p.s, a: p.s - r, b: p.s + r, name: p.name, imp: p.imp });
    }
    towns.sort((a, b) => a.s - b.s);
    // agglomérations qui se touchent : la sortie de l'une et l'entrée de la suivante au même endroit, un peu décalées
    for (let i = 1; i < towns.length; i++) {
      const A = towns[i - 1], B = towns[i];
      if (B.a < A.b + 40) { const m = (A.s + B.s) / 2; A.b = m - 12; B.a = m + 12; }
    }
    const out = [];
    for (const t of towns) {
      if (t.a > 40 && t.a < L - 20) out.push({ s: t.a, name: t.name, exit: false });
      if (t.b > 40 && t.b < L - 20) out.push({ s: t.b, name: t.name, exit: true });
    }
    const P = reserve(route, 'villes');   // place libre la plus proche, jamais sur une route voisine ni dans un mur (bord.js)
    for (const o of out) { const W = OLD ? 1.6 : largeur(o.name); o.pl = placeAuBord(route, terrain, offBridge(route, o.s), { off: ROAD_HALF + (OLD ? 1.6 : 1.1), demi: OLD ? 0 : W / 2, eviter: P.occupe }); if (o.pl) { P.prend(o.pl); o.s = o.pl.s; } }
    this.list = out.filter(o => o.pl).sort((a, b) => a.s - b.s); this.towns = towns;
  }
  // lieu dans lequel on roule (entre l'entrée et la sortie), sinon null
  townAt(s) { for (const t of this.towns || []) if (s >= t.a && s <= t.b) return t; return null; }
  material(name, exit) {
    const k = (exit ? '-' : '+') + name;
    let m = this.mats.get(k);
    if (!m) { m = new THREE.MeshStandardMaterial({ map: signTex(name, exit), roughness: 0.5 }); this.mats.set(k, m); }
    return m;
  }
  clear() { for (const o of this.group.children.slice()) this.group.remove(o); }
  build(s) {
    this.clear(); this.built = s;
    for (const b of this.list) if (b.s > s - 300 && b.s < s + 1800) this.group.add(this.sign(b));
  }
  // panneau sur deux poteaux, à droite, face aux cyclistes qui arrivent (légèrement tourné vers la route)
  sign(b) {
    const R = this.route, st = b.pl.st, g = new THREE.Group();
    const rx = -Math.cos(st.head), rz = Math.sin(st.head), fx = Math.sin(st.head), fz = Math.cos(st.head);
    const { x, z } = b.pl;
    const h = Math.max(Math.min(this.terrain.sample(x, z).h, st.e + 1.0), R.trottoirs?.sol(x, z) ?? -1e9);
    const a = 0.4, nx = -fx * Math.cos(a) - rx * Math.sin(a), nz = -fz * Math.cos(a) - rz * Math.sin(a);
    g.position.set(x, h, z); g.rotation.y = Math.atan2(nx, nz);
    // taille réelle d'un panneau EB10 : environ 1,30 × 0,50 m (1,0 à 1,8 m de large selon le nom), bas du panneau à ~1 m du sol
    const W = OLD ? Math.min(3.6, Math.max(2.2, 1.4 + 0.16 * b.name.length)) : largeur(b.name),
      H = W * 400 / 1024, y0 = OLD ? 1.25 : 1.0;
    const face = new THREE.Mesh(this.plane, this.material(b.name, b.exit)); face.position.set(0, y0 + H / 2, 0); face.scale.set(W, H, 1); face.castShadow = true; g.add(face);
    const back = new THREE.Mesh(this.plane, this.back); back.position.set(0, y0 + H / 2, -0.015); back.rotation.y = Math.PI; back.scale.set(W, H, 1); g.add(back);
    for (const px of [-W * 0.3, W * 0.3]) { const p = new THREE.Mesh(this.postGeo, this.post); p.position.set(px, -0.3, -0.04); p.scale.set(1, y0 + H + 0.3, 1); g.add(p); }
    return g;
  }
  update(s, visible = true) {
    if (!this.route) return;
    this.group.visible = visible;
    if (Math.abs(s - this.built) > 600) this.build(s);
  }
}
