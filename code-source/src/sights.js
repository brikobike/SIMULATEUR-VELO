// Lieux connus autour du parcours (11.72, Patrick : « dans le Cap Corse il y a le moulin Mattei, que beaucoup de gens vont
// visiter, et il n'apparaît pas »). Liste : region.js (ou sightsCorse.js). Ce fichier dessine les moulins à vent, forts
// et mégalithes, pose un panneau touristique brun avant chaque lieu connu (aucun message à l'écran : Patrick, 12.60).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleAt, offBridge } from './route.js';
import { ROAD_HALF } from './road.js';
import { placeAuBord, reserve } from './bord.js';
import { SIGHT_MIN } from './region.js';
import { stoneTex } from './landmarks.js';
import { inFort } from './forts.js';

const TAU = Math.PI * 2;
const COL = { white: 0xf1ebdd, tile: 0xcf7b58, slate: 0x4a4f57, wood: 0x6b4a30, dark: 0x1d1a17, stone: 0xffffff, thatch: 0x6d5b41, brick: 0x8d4f3a, sand: 0xe6dcc3 };
// ce que l'on sait de moulins précis (photo aérienne IGN) : toit de tuiles roses, terrasse ronde, ailes au sud-sud-est
const KNOWN = [{ la: 42.974575, lo: 9.364835, h: 7.5, r: 3.1, face: 152, terrace: 10, roof: 'tile', wall: 'white' }];

class Kit {
  constructor() { this.g = { map: [], flat: [] }; }
  add(c, g, map = false) {
    g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(COL[c]); for (let i = 0; i < n; i++) q.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g[map ? 'map' : 'flat'].push(g); return g;
  }
  box(c, x, y, z, w, h, d, map) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return this.add(c, g, map); }
}
// moulin-tour ; repère : ailes vers +z, y = 0 au sol
function mill(K, o) {
  const { r, h, base, nl } = o, seg = nl ? 8 : 28, tr = r * (nl ? 0.62 : 0.86);
  if (nl) { const g = new THREE.CylinderGeometry(r * 1.02, r * 1.06, h * 0.28 + base, seg); g.translate(0, (h * 0.28 - base) / 2, 0); K.add('brick', g); const t = new THREE.CylinderGeometry(tr, r * 1.05, h * 0.72, seg); t.translate(0, h * 0.64, 0); K.add('thatch', t); }
  else { const g = new THREE.CylinderGeometry(tr, r, h + base, seg); g.translate(0, (h - base) / 2, 0); K.add(o.wall, g, o.wall === 'stone'); }
  if (o.terrace) { const g = new THREE.CylinderGeometry(o.terrace, o.terrace + 0.5, base + 0.35, 40); g.translate(0, (0.35 - base) / 2, 0); K.add('sand', g);
    const w = new THREE.CylinderGeometry(o.terrace + 0.12, o.terrace + 0.12, 0.8, 40, 1, true, 0.5, TAU - 0.9), v = w.clone(); v.scale(0.97, 1, 0.97); const ix = v.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; w.translate(0, 0.7, 0); v.translate(0, 0.7, 0); K.add('white', w); K.add('white', v); }
  const ch = nl ? r * 0.7 : r * 0.95, c = new THREE.ConeGeometry(tr + 0.45, ch, seg); c.translate(0, h + ch / 2, 0); K.add(o.roof, c);
  K.box(nl ? 'dark' : 'wood', 0, 1.05, r * 0.97, 1.1, 2.1, 0.35);
  for (const [a, y] of [[1.2, 0.62], [-1.4, 0.55], [2.9, 0.66]]) { const g = new THREE.BoxGeometry(0.6, 0.8, 0.3); g.translate(0, h * y, r * 0.9); g.rotateY(a); K.add('dark', g); }
  // arbre, moyeu, quatre ailes en treillis légèrement inclinées
  const hy = h + ch * 0.22, hz = tr + 1.1, L = Math.min(h * 0.92, nl ? 13 : 7.2), W = L * 0.2;
  { const g = new THREE.CylinderGeometry(0.17, 0.17, hz + 0.5, 8); g.rotateX(Math.PI / 2); g.translate(0, hy, hz / 2 + 0.2); K.add('wood', g); }
  for (let k = 0; k < 4; k++) {
    const P = []; const bar = (x, y, w, l) => { const g = new THREE.BoxGeometry(w, l, 0.07); g.translate(x, y, 0); P.push(g); };
    bar(0, L / 2, 0.16, L); bar(W, L * 0.58, 0.07, L * 0.8); bar(W / 2, L * 0.58, 0.05, L * 0.8);
    for (let y = L * 0.18; y <= L * 0.99; y += L * 0.08) bar(W / 2, y, W, 0.06);
    for (const g of P) { g.rotateZ(k * Math.PI / 2 + 0.55); g.translate(0, hy, hz + 0.35); K.add('wood', g); }
  }
}
// fort : emprise réelle, murs de pierre, chemin de ronde crénelé
function fort(K, pts, y0, y1) {
  let A = 0; for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; A += pts[i][0] * q[1] - q[0] * pts[i][1]; }
  const p = A > 0 ? pts.slice().reverse() : pts, sh = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); K.add('stone', g, true);
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / 2.2);
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, m = new THREE.BoxGeometry(1.2, 0.9, 0.6); m.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); m.translate(a[0] + (b[0] - a[0]) * t, y1 + 0.45, a[1] + (b[1] - a[1]) * t); K.add('stone', m, true); } }
}
function megalith(K, name, seed) {
  const rock = (w, h, d, x, y, z, tilt = 0) => { const g = new THREE.IcosahedronGeometry(0.5, 1); g.scale(w, h, d); g.rotateZ(tilt); g.translate(x, y, z); K.add('stone', g, true); };
  if (/dolmen|all[ée]e|tomb|cairn/i.test(name)) { for (const x of [-1.2, 1.2]) for (const z of [-0.9, 0.9]) rock(0.7, 2.6, 1.3, x, 0.6, z); rock(4.2, 0.7, 3.2, 0, 1.95, 0, 0.04); }
  else rock(1.2, 5.2, 0.9, 0, 1.4, 0, (seed % 7 - 3) * 0.02);
}

// ---------- panneau touristique : fond brun, pictogramme, nom, flèche et distance ----------
const ICON = {
  mill: (g) => { g.beginPath(); g.moveTo(-26, 50); g.lineTo(-17, -10); g.lineTo(17, -10); g.lineTo(26, 50); g.fill(); g.lineWidth = 9; for (const a of [0.6, 0.6 + Math.PI / 2]) { g.beginPath(); g.moveTo(-Math.cos(a) * 52, -12 - Math.sin(a) * 52); g.lineTo(Math.cos(a) * 52, -12 + Math.sin(a) * 52); g.stroke(); } },
  castle: (g) => { g.fillRect(-46, -8, 92, 58); for (const x of [-46, -18, 10]) g.fillRect(x, -30, 20, 24); g.fillRect(34, -30, 12, 24); g.save(); g.fillStyle = BROWN; g.beginPath(); g.arc(0, 26, 13, Math.PI, 0); g.lineTo(13, 50); g.lineTo(-13, 50); g.fill(); g.restore(); },
  church: (g) => { g.fillRect(-44, 8, 88, 42); g.beginPath(); g.moveTo(-50, 10); g.lineTo(0, -22); g.lineTo(50, 10); g.fill(); g.fillRect(-5, -56, 10, 40); g.fillRect(-17, -46, 34, 9); },
  mosque: (g) => { g.fillRect(-50, 6, 66, 44); g.beginPath(); g.arc(-17, 8, 24, Math.PI, 0); g.fill(); g.fillRect(24, -34, 22, 84); g.fillRect(29, -48, 12, 12); g.fillRect(33, -60, 4, 12); },
  light: (g) => { g.beginPath(); g.moveTo(-20, 50); g.lineTo(-11, -24); g.lineTo(11, -24); g.lineTo(20, 50); g.fill(); g.fillRect(-14, -44, 28, 16); g.lineWidth = 7; for (const s of [-1, 1]) for (const d of [-14, 2]) { g.beginPath(); g.moveTo(s * 24, -36); g.lineTo(s * 54, -36 + d); g.stroke(); } },
  nature: (g) => { g.beginPath(); g.moveTo(-54, 46); g.lineTo(-12, -34); g.lineTo(8, 4); g.lineTo(22, -14); g.lineTo(54, 46); g.fill(); },
  star: (g) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 52; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); },
};
const BROWN = '#6b3f1d', PICT = { mill: 'mill', castle: 'castle', fort: 'castle', tower: 'castle', gate: 'castle', ruins: 'castle', church: 'church', mosque: 'mosque', abbey: 'church', light: 'light', nature: 'nature', peak: 'nature', fall: 'nature', cave: 'nature', garden: 'nature', view: 'nature' };
function signTex(b, dist) {
  const c = document.createElement('canvas'), W = c.width = 1024, H = c.height = 400, g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, W, H, 40); g.fill(); g.fillStyle = BROWN; g.beginPath(); g.roundRect(16, 16, W - 32, H - 32, 28); g.fill();
  g.fillStyle = g.strokeStyle = '#fff'; g.save(); g.translate(140, H / 2); g.scale(1.75, 1.75); (ICON[PICT[b.k]] || ICON.star)(g); g.restore();
  g.textAlign = 'left'; g.textBaseline = 'middle'; const X = 270, M = W - X - 50, F = (n) => { g.font = `bold ${n}px Arial, Helvetica, sans-serif`; };
  const cut = (n) => { F(n); const L = []; let l = ''; for (const w of b.name.split(' ')) { const q = l ? l + ' ' + w : w; if (l && g.measureText(q).width > M) { L.push(l); l = w; } else l = q; } L.push(l); return L; };
  let fs = 112, L = cut(fs); while (fs > 46 && (L.length > 2 || L.some(l => g.measureText(l).width > M))) L = cut(fs -= 6);
  L.forEach((l, i) => g.fillText(l, X, (L.length > 1 ? 92 : 130) + i * fs * 1.08));
  const y = 318; F(80); g.fillText(dist, X + 130, y + 4); g.lineWidth = 18; g.lineCap = g.lineJoin = 'round'; g.beginPath();
  if (b.side > 0) { g.moveTo(X + 90, y); g.lineTo(X + 8, y); g.moveTo(X + 40, y - 34); g.lineTo(X + 6, y); g.lineTo(X + 40, y + 34); } else { g.moveTo(X + 6, y); g.lineTo(X + 90, y); g.moveTo(X + 56, y - 34); g.lineTo(X + 92, y); g.lineTo(X + 56, y + 34); } g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const roundDist = (d) => d < 1000 ? Math.max(50, Math.round(d / 50) * 50) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km';

// moulins, forts et mégalithes : pas d'arbre dessus, et le moulin dégagé pour qu'on le voie de la route
let CLEAR = [];
export function inSight(x, z) { for (const c of CLEAR) if (Math.abs(x - c[0]) < c[2] && Math.abs(z - c[1]) < c[2] && Math.hypot(x - c[0], z - c[1]) < c[2]) return true; return inFort(x, z); }

// couloir de vue entre la route et un lieu connu proche : des buissons au lieu de grands arbres, sinon on passerait devant sans le voir
let VIEW = [];
export function inView(x, z) {
  for (const v of VIEW) {
    if (x < v.x0 || x > v.x1 || z < v.z0 || z > v.z1) continue; let a = 0, b = 0;
    for (let i = 0; i < 3; i++) { const p = v.p[i], q = v.p[(i + 1) % 3], c = (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]); if (c > 0) a++; else b++; }
    if (!a || !b) return true;
  }
  return false;
}
const SEEN = { mill: 1, light: 1, tower: 1, fort: 1, church: 1, mosque: 1, castle: 1, abbey: 1, megalith: 1 };

export class Sights {
  constructor(scene) { this.scene = scene; this.models = new THREE.Group(); this.signs = new THREE.Group(); scene.add(this.models, this.signs); this.list = []; this.pass = []; this.built = -1e9; this.tex = new Map(); this.plane = new THREE.PlaneGeometry(1, 1);
    this.post = new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.45, metalness: 0.6 }); this.postGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 8); this.postGeo.translate(0, 0.5, 0); }
  local(list, route) { const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; return (list || []).map(s => ({ ...s, x: (s.lo - route.lon0) * kx, z: -(s.la - route.lat0) * 110540, kx })); }
  // emprises [x, z, rayon] où le bâtiment ordinaire n'est pas dessiné (le moulin ou le fort le remplace)
  maskFor(list, route) { const L = this.local(list, route); CLEAR = L.filter(s => s.k === 'mill' || s.k === 'megalith' || (s.k === 'fort' && s.ring)).map(s => [s.x, s.z, s.k === 'mill' ? 30 : s.k === 'megalith' ? 6 : 4 + Math.max(...s.ring.map(q => Math.hypot((q[0] - s.lo) * s.kx, (q[1] - s.la) * 110540)))]);
    return L.filter(s => s.k === 'mill' || (s.k === 'fort' && s.ring)).map(s => [s.x, s.z, s.k === 'mill' ? 5 : 3]); }
  // lieux connus le long de la route : un passage par approche ; les plus importants d'abord, jamais serrés
  passages(list, route) {
    const out = [], stp = Math.max(1, Math.round(20 / route.step));
    for (const s of list) {
      if (!s.n || s.sc < SIGHT_MIN) continue;
      let best = Infinity; const D = []; for (let i = 0; i < route.n; i += stp) { const d = Math.hypot(route.x[i] - s.x, route.z[i] - s.z); D.push(d); if (d < best) best = d; }
      if (best > 3100) continue; const lim = Math.max(best * 1.15, best + 60); let run = null; const runs = [];
      D.forEach((d, j) => { if (d > lim) return; const i = j * stp; if (!run || i - run.last > 1500 / route.step) runs.push(run = { d: Infinity }); run.last = i; if (d < run.d) { run.d = d; run.i = i; } });
      if (best > 500 && runs.length > 1) runs.splice(0, runs.length, runs.reduce((a, r) => r.d < a.d ? r : a));   // lieu lointain : un seul panneau
      for (const r of runs) { const st = sampleAt(route, r.i * route.step), rx = -Math.cos(st.head), rz = Math.sin(st.head), dot = (s.x - st.x) * rx + (s.z - st.z) * rz; out.push({ s: r.i * route.step, d: r.d, side: dot > 0 ? -1 : 1, name: s.n, k: s.k, sc: s.sc, x: s.x, z: s.z }); }   // side : 1 à gauche, -1 à droite
    }
    out.sort((a, b) => b.sc - a.sc); const keep = [];
    for (const p of out) if (!keep.some(q => Math.abs(q.s - p.s) < (p.sc >= 60 ? 300 : 900))) keep.push(p);
    return keep.sort((a, b) => a.s - b.s);
  }
  setRoute(list, route, terrain, shadows) {
    this.route = route; this.terrain = terrain; this.list = this.local(list, route); this.pass = this.passages(this.list, route); this.poses = null; this.built = -1e9; this.signs.clear();
    for (const m of this.tex.values()) { m.map.dispose(); m.dispose(); } this.tex.clear();
    for (const m of this.models.children.slice()) { this.models.remove(m); m.geometry.dispose(); }
    VIEW = this.pass.filter(p => SEEN[p.k] && p.d > 15 && p.d < 450).map(p => { const a = sampleAt(route, Math.max(0, p.s - 240)), b = sampleAt(route, Math.min(route.length - 1, p.s + 40)), T = [[a.x, a.z], [b.x, b.z], [p.x, p.z]], X = T.map(q => q[0]), Z = T.map(q => q[1]); return { p: T, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; });
    this.mats ||= { map: new THREE.MeshStandardMaterial({ map: stoneTex(), vertexColors: true, roughness: 0.95 }), flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }) };
    let n = 0;
    for (const s of this.list) {
      if (!['mill', 'fort', 'megalith'].includes(s.k) || (s.k === 'fort' && !s.ring) || n >= 80) continue;
      const g = terrain.sample(s.x, s.z), R = s.k === 'mill' ? Math.min(6, Math.max(2.6, s.r || 3.2)) : 2; if (s.k !== 'fort' && (g.d < ROAD_HALF + R + 0.5 || g.h < 0.4)) continue;
      const K = new Kit(), lo = (r) => { let m = g.h; for (let a = 0; a < 8; a++) m = Math.min(m, terrain.sample(s.x + Math.cos(a * TAU / 8) * r, s.z + Math.sin(a * TAU / 8) * r).h); return m; };
      let y = g.h, ry = 0;
      if (s.k === 'mill') {
        const k = KNOWN.find(k => Math.hypot((k.la - s.la) * 110540, (k.lo - s.lo) * s.kx) < 60), nl = !k && s.la > 50.6 && s.la < 56 && s.lo > 2.5 && s.lo < 12;
        const o = { r: R, h: Math.min(22, Math.max(6.5, s.h || (nl ? 15 : 8))), wall: s.la > 46 && !nl ? 'stone' : 'white', roof: nl ? 'thatch' : s.la > 46 ? 'slate' : 'tile', nl, ...(k || {}) };
        o.base = y - lo(o.terrace || o.r) + 1; ry = Math.PI - (o.face ?? 225) * Math.PI / 180; mill(K, o);
      } else if (s.k === 'megalith') { ry = s.lo * 900; megalith(K, s.n, Math.round(s.la * 1e5)); y -= 0.2; }
      else {
        const p = s.ring.slice(0, -1).map(([a, b]) => [(a - route.lon0) * s.kx - s.x, -(b - route.lat0) * 110540 - s.z]), H = p.map(q => terrain.sample(q[0] + s.x, q[1] + s.z));
        if (p.length < 3 || H.some(q => q.d < ROAD_HALF + 0.8)) continue; const a = Math.min(...H.map(q => q.h)), b = Math.max(...H.map(q => q.h)); y = 0; fort(K, p, a - 1.5, Math.max(b + 2.5, a + Math.min(16, s.h || 6)));
      }
      for (const m of ['map', 'flat']) if (K.g[m].length) { const G = mergeGeometries(K.g[m]); K.g[m].forEach(q => q.dispose()); const M = new THREE.Mesh(G, this.mats[m]); M.position.set(s.x, y, s.z); M.rotation.y = ry; M.castShadow = shadows; M.receiveShadow = true; M.userData.R = s.k === 'megalith' ? 700 : 5000; this.models.add(M); }
      n++;
    }
  }
  setShadows(on) { for (const m of this.models.children) m.castShadow = on; }
  // panneaux près du cycliste, modèles proches
  update(s, x, z, visible = true) {
    if (!this.route) return;
    this.signs.visible = this.models.visible = visible;
    for (const m of this.models.children) m.visible = Math.hypot(m.position.x - x, m.position.z - z) < m.userData.R;
    if (Math.abs(s - this.built) > 500) { this.built = s; this.signs.clear(); for (const p of this.pass) { const a = this.signAt(p); if (a != null && a > s - 300 && a < s + 1600) this.signs.add(this.sign(p, a)); } }
  }
  // place du panneau, libre et toujours avant le lieu ; null : aucune (bord.js)
  place(p) {
    if (p.pl !== undefined) return p.pl; const L = this.poses ||= reserve(this.route, 'lieux'), a = Math.max(25, p.s - 160);
    const q = placeAuBord(this.route, this.terrain, offBridge(this.route, a), { off: ROAD_HALF + 1.25, demi: 0.9, loin: Math.max(24, Math.min(120, p.s - a - 20)), eviter: L.occupe }); return p.pl = q && L.prend(q);
  }
  signAt(p) { return this.place(p)?.s ?? null; }
  sign(p) {
    const pl = this.place(p), st = pl.st, g = new THREE.Group(), rx = -Math.cos(st.head), rz = Math.sin(st.head), fx = Math.sin(st.head), fz = Math.cos(st.head);
    const { x, z } = pl, t = 0.35, key = p.name + p.side + roundDist(p.d); let m = this.tex.get(key);
    if (!m) this.tex.set(key, m = new THREE.MeshStandardMaterial({ map: signTex(p, roundDist(p.d)), roughness: 0.55 }));
    g.position.set(x, Math.min(this.terrain.sample(x, z).h, st.e + 1), z); g.rotation.y = Math.atan2(-fx * Math.cos(t) - rx * Math.sin(t), -fz * Math.cos(t) - rz * Math.sin(t));
    const W = 1.9, H = W * 400 / 1024, y0 = 1.05, f = new THREE.Mesh(this.plane, m), b = new THREE.Mesh(this.plane, this.post); f.scale.set(W, H, 1); f.position.y = b.position.y = y0 + H / 2; b.scale.set(W, H, 1); b.position.z = -0.015; b.rotation.y = Math.PI; f.castShadow = true; g.add(f, b);
    for (const px of [-W * 0.32, W * 0.32]) { const q = new THREE.Mesh(this.postGeo, this.post); q.position.set(px, -0.3, -0.04); q.scale.set(1, y0 + H + 0.3, 1); g.add(q); }
    return g;
  }
}
