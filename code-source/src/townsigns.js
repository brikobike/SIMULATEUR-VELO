// Panneaux d'entrée et de sortie de ville/village au bord de la route (blanc bordé de rouge ; sortie = nom barré de rouge).
// Placés d'après les lieux habités du parcours (route.places, typ 0) : entrée avant le centre, sortie après,
// distance selon l'importance du lieu. Construits seulement près du cycliste.
import * as THREE from 'three';
import { sampleAt, offBridge } from './route.js';
import { ROAD_HALF } from './road.js';
import { placeAuBord, reserve } from './bord.js';
import { auMaroc } from './region.js';
import { rng } from './textures.js';

const OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldsigns');   // essais : anciens panneaux (trop grands)
const RAD = { 1: 1100, 2: 450, 3: 280 };   // demi-longueur de l'agglomération selon l'importance (m), 200 m au-delà
export const townRadius = (imp) => RAD[imp] || 200;

function signTex(name, exit) {
  const c = document.createElement('canvas'), W = 1024, H = 400; c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#d7262e'; g.beginPath(); g.roundRect(0, 0, W, H, 46); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(26, 26, W - 52, H - 52, 26); g.fill();
  const nm = nomsMaroc(name), deux = nm.ar && nm.la, txt = (deux ? nm.la : name).toUpperCase(); let fs = deux ? 120 : 150;
  g.font = `bold ${fs}px Arial, Helvetica, sans-serif`; const w = g.measureText(txt).width;
  if (w > W - 120) { fs = Math.floor(fs * (W - 120) / w); g.font = `bold ${fs}px Arial, Helvetica, sans-serif`; }
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, deux ? H * 0.71 : H / 2 + 6);
  if (deux) { let f = 130; g.font = `bold ${f}px Tahoma, Arial, sans-serif`; const q = g.measureText(nm.ar).width; if (q > W - 120) g.font = `bold ${Math.floor(f * (W - 120) / q)}px Tahoma, Arial, sans-serif`; g.fillText(nm.ar, W / 2, H * 0.32); }
  if (exit) { g.strokeStyle = '#d7262e'; g.lineWidth = 34; g.lineCap = 'round'; g.beginPath(); g.moveTo(70, H - 60); g.lineTo(W - 70, 60); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Villages du Maroc (Patrick, 2026-12-30 : « dans un bled il y avait un panneau… je ne pense pas que les panneaux soient comme ça là-bas,
// voir si tu peux pas faire un vieux panneau en bois ») : planches grises et fendues, nom peint à la main, poteaux tordus, rien à la sortie.
// Le nom arabe est écrit seulement quand la carte le donne (OpenStreetMap : « Tizguine ⵜⵉⵣⴳⵉⵏ تيزڭين »), jamais inventé.
export function nomsMaroc(name) {
  const ar = (name.match(/[\u0600-\u06ff\u0750-\u077f]+(?:[\s\u200c]+[\u0600-\u06ff\u0750-\u077f]+)*/g) || []).join(' ').trim();
  const la = name.replace(/[\u0600-\u06ff\u0750-\u077f\u200c\u2d30-\u2d7f]+/g, ' ').replace(/[\s/|()-]+$|^[\s/|()-]+/g, '').replace(/\s+/g, ' '); return { la, ar };
}
const graine = (s) => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return Math.abs(h) + 1; };
const BW = 1024, BH = 480;
function boisTex(name) {
  const { la, ar } = nomsMaroc(name), r = rng(graine(name)), c = document.createElement('canvas'), n = ar && la ? 3 : 2; c.width = BW; c.height = BH; const g = c.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < n; k++) {   // une planche : veines, nœuds, fentes, bords usés
    const y0 = k * BH / n, h = BH / n, v = 0.86 + r() * 0.26; g.save(); g.beginPath(); g.rect(0, y0, BW, h); g.clip(); g.fillStyle = `rgb(${158 * v | 0},${139 * v | 0},${114 * v | 0})`; g.fillRect(0, y0, BW, h);
    const no = [[r() * BW, y0 + h * (0.25 + r() * 0.5), 9 + r() * 10], [r() * BW, y0 + h * (0.2 + r() * 0.6), 6 + r() * 7]];
    for (let i = 0; i < 90; i++) { const y = y0 + r() * h, f = r() < 0.6; g.strokeStyle = f ? `rgba(62,48,34,${0.08 + r() * 0.26})` : `rgba(205,192,168,${0.06 + r() * 0.2})`; g.lineWidth = 0.8 + r() * 2.6; g.beginPath(); for (let x = 0; x <= BW; x += 16) { let q = y + Math.sin(x / 170 + i) * 3; for (const [a, b, z] of no) { const d = (x - a) / (z * 3.2); q += Math.sign(q - b || 1) * z * Math.exp(-d * d) * Math.exp(-Math.abs(q - b) / 26); } x ? g.lineTo(x, q) : g.moveTo(x, q); } g.stroke(); }
    for (const [a, b, z] of no) { const q = g.createRadialGradient(a, b, 1, a, b, z); q.addColorStop(0, 'rgba(38,26,17,.9)'); q.addColorStop(0.7, 'rgba(70,50,33,.65)'); q.addColorStop(1, 'rgba(70,50,33,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(a, b, z * 1.5, z, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 3; i++) { const bout = r() < 0.5, x0 = bout ? 0 : BW, l = (60 + r() * 240) * (bout ? 1 : -1), y = y0 + h * (0.15 + r() * 0.7); g.strokeStyle = 'rgba(25,18,12,.85)'; g.lineWidth = 1.5 + r() * 2.5; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(x0 + l / 2, y + (r() - 0.5) * 9, x0 + l, y + (r() - 0.5) * 8); g.stroke(); }
    const o = g.createLinearGradient(0, y0, 0, y0 + h); o.addColorStop(0, 'rgba(30,20,12,.7)'); o.addColorStop(0.07, 'rgba(30,20,12,0)'); o.addColorStop(0.92, 'rgba(30,20,12,0)'); o.addColorStop(1, 'rgba(20,14,9,.95)'); g.fillStyle = o; g.fillRect(0, y0, BW, h);
    for (const x of [BW * 0.2, BW * 0.8]) { g.fillStyle = 'rgba(92,48,24,.55)'; g.fillRect(x - 3, y0 + h * 0.5, 6, h * 0.42); g.fillStyle = '#2c2320'; g.beginPath(); g.arc(x, y0 + h * 0.5, 7, 0, 7); g.fill(); } g.restore();
  }
  // lettres peintes à la main, écaillées : le bois reparaît
  const T = document.createElement('canvas'); T.width = BW; T.height = BH; const p = T.getContext('2d'); p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillStyle = '#241c17';
  const ligne = (txt, y, fs, police) => { let q = fs; p.font = `bold ${q}px ${police}`; const w = p.measureText(txt).width; if (w > BW - 130) { q = Math.floor(q * (BW - 130) / w); p.font = `bold ${q}px ${police}`; } p.save(); p.translate(BW / 2, y); p.rotate((r() - 0.5) * 0.03); p.fillText(txt, 0, 0); p.restore(); }, LA = '"Comic Sans MS", "Chalkboard SE", "Trebuchet MS", "DejaVu Sans", sans-serif', AR = 'Tahoma, "Geeza Pro", "Noto Naskh Arabic", "Segoe UI", sans-serif';
  if (ar && la) { ligne(ar, BH * 0.30, 170, AR); ligne(la, BH * 0.73, 135, LA); } else ligne(la || ar, BH * 0.51, 165, la ? LA : AR);
  p.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { p.globalAlpha = 0.35 + r() * 0.65; p.beginPath(); p.ellipse(r() * BW, r() * BH, 2 + r() * r() * 26, 0.8 + r() * 2.6, 0, 0, 7); p.fill(); }
  g.globalAlpha = 0.86; g.drawImage(T, 0, 0); g.globalAlpha = 1; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const largeur = (name) => Math.min(1.8, Math.max(1.0, 0.7 + 0.07 * name.length));   // m

const PL = {}, planche = (k, n) => PL[k + '/' + n] ||= (() => { const g = new THREE.BoxGeometry(1, 1, 1), u = g.attributes.uv; for (let i = 16; i < 20; i++) u.setY(i, 1 - (k + 1 - u.getY(i)) / n); return g; })();   // chaque planche porte sa bande de l'image
let POT = null; const poteau = () => POT ||= (() => { const g = new THREE.CylinderGeometry(0.036, 0.05, 1, 7, 5); g.translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 5) * 0.012); p.setZ(i, p.getZ(i) + Math.cos(y * 7) * 0.01); } g.computeVertexNormals(); return g; })();
const largeurBois = (name) => Math.min(1.7, Math.max(1.05, 0.6 + 0.075 * nomsMaroc(name).la.length));

export class TownSigns {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.list = []; this.built = -1e9; this.mats = new Map();
    this.post = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.45, metalness: 0.6 });
    this.back = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.6, metalness: 0.4 });
    this.postGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 8); this.postGeo.translate(0, 0.5, 0);
    this.plane = new THREE.PlaneGeometry(1, 1); this.bois = new THREE.MeshStandardMaterial({ color: 0x857361, roughness: 1 });
  }
  setRoute(route, terrain) {
    this.route = route; this.terrain = terrain; this.clear(); this.built = -1e9; this.mats.forEach(m => { m.map.dispose(); m.dispose(); }); this.mats.clear();
    const L = route.length, towns = [], kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, i0 = (s) => Math.max(0, Math.min(route.n - 1, Math.round(s / route.step))), maroc = (s) => auMaroc(route.lat0 - route.z[i0(s)] / 110540, route.lon0 + route.x[i0(s)] / kx);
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
      const bois = !OLD && t.imp >= 3 && maroc(t.s); if (t.a > 40 && t.a < L - 20) out.push({ s: t.a, name: t.name, exit: false, bois });
      if (!bois && t.b > 40 && t.b < L - 20) out.push({ s: t.b, name: t.name, exit: true });
    }
    const P = reserve(route, 'villes');   // place libre la plus proche, jamais sur une route voisine ni dans un mur (bord.js)
    for (const o of out) { const W = OLD ? 1.6 : o.bois ? largeurBois(o.name) : largeur(o.name); o.pl = placeAuBord(route, terrain, offBridge(route, o.s), { off: ROAD_HALF + (OLD ? 1.6 : 1.1), demi: OLD ? 0 : W / 2, eviter: P.occupe }); if (o.pl) { P.prend(o.pl); o.s = o.pl.s; } }
    this.list = out.filter(o => o.pl).sort((a, b) => a.s - b.s); this.towns = towns;
  }
  // lieu dans lequel on roule (entre l'entrée et la sortie), sinon null
  townAt(s) { for (const t of this.towns || []) if (s >= t.a && s <= t.b) return t; return null; }
  material(name, exit, bois) {
    const k = (bois ? '=' : exit ? '-' : '+') + name;
    let m = this.mats.get(k);
    if (!m) { m = new THREE.MeshStandardMaterial({ map: bois ? boisTex(name) : signTex(name, exit), roughness: bois ? 1 : 0.5 }); this.mats.set(k, m); }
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
    if (b.bois) {   // planches clouées sur deux poteaux de bois brut, un peu de travers ; les planches ne sont pas alignées
      const r = rng(graine(b.name) + Math.round(b.s)), W = largeurBois(b.name), H = W * BH / BW, m = this.material(b.name, false, true), { la, ar } = nomsMaroc(b.name), n = la && ar ? 3 : 2, y0 = 0.95 + r() * 0.2; g.rotation.z = (r() < 0.5 ? -1 : 1) * (0.03 + r() * 0.05); g.rotation.x = (r() - 0.5) * 0.08;
      for (let k = 0; k < n; k++) {
        const o = new THREE.Mesh(planche(k, n), [this.bois, this.bois, this.bois, this.bois, m, this.bois]); o.position.set((r() - 0.5) * 0.05, y0 + H * (1 - (k + 0.5) / n), 0.05); o.scale.set(W * (0.97 + r() * 0.07), H / n * 0.97, 0.028); o.rotation.z = (r() - 0.5) * 0.03; o.castShadow = o.receiveShadow = true; g.add(o);
      }
      for (const px of [-W * 0.3, W * 0.3]) { const p = new THREE.Mesh(poteau(), this.bois), h = y0 + H + 0.05 + r() * 0.16; p.position.set(px, -0.4, -0.015); p.scale.set(1, h + 0.4, 1); p.rotation.y = r() * 6; p.castShadow = true; g.add(p); }
      return g;
    }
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
