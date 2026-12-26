// Vie autour du parcours : bateaux sur la mer et les lacs, oiseaux de temps en temps.
// Tout est tiré au hasard près du cycliste, puis retiré quand il s'éloigne.
import * as THREE from 'three';
import { sampleAt } from './route.js';

const TAU = Math.PI * 2;
const SEA_Y = 0.2;                      // niveau du plan de mer (main.js)

// ---------- plans d'eau ----------
// lacs du pack : [[altitude, [[lat, lon], …]], …] → polygones en mètres locaux
export function lakesFor(list, route) {
  if (!Array.isArray(list)) return [];
  const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540, out = [];
  for (const l of list) {
    if (!Array.isArray(l) || !Array.isArray(l[1]) || l[1].length < 3) continue;
    const pts = l[1].map(([lat, lon]) => [(lon - route.lon0) * kx, -(lat - route.lat0) * kz]);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    let near = false;
    for (let i = 0; i < route.n && !near; i += 10) { const x = route.x[i], z = route.z[i]; near = x > x0 - 4000 && x < x1 + 4000 && z > z0 - 4000 && z < z1 + 4000; }
    if (near) out.push({ h: +l[0] || 0, pts, box: [x0, x1, z0, z1], area: (x1 - x0) * (z1 - z0) });
  }
  return out;
}
function inPoly(pts, x, z) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// eau à cet endroit ? renvoie { y, lake } ou null (mer : terrain sous le niveau de la mer, avec du fond)
export function waterAt(terrain, lakes, x, z, depth = 2) {
  for (const L of lakes) {
    const [x0, x1, z0, z1] = L.box;
    if (x > x0 && x < x1 && z > z0 && z < z1 && inPoly(L.pts, x, z)) return { y: L.h + 0.15, lake: L };
  }
  const h = terrain.sample(x, z).h;
  return h < SEA_Y - depth ? { y: SEA_Y, lake: null } : null;
}
// place libre pour un bateau de longueur L : de l'eau tout autour de lui, quel que soit son cap (coque, voiles et bôme)
const BOAT_GAP = 9;                     // m entre le bout du bateau et le rivage
export function boatFits(terrain, lakes, x, z, L, lake = null) {
  const gap = lake ? 3 : BOAT_GAP, R = L / 2 + gap;   // barque de lac : elle peut s'approcher du bord
  if (!waterAt(terrain, lakes, x, z, 1.2)) return false;
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; if (!waterAt(terrain, lakes, x + Math.cos(a) * R, z + Math.sin(a) * R, 0.8)) return false; }
  return true;
}
// part d'eau autour d'un point (0 à 1), pour le son des vagues et les mouettes
export function waterNear(terrain, lakes, x, z) {
  let w = 0, n = 0;
  for (const [r, wt] of [[45, 1], [110, 0.8], [250, 0.5], [500, 0.3]])
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; n += wt; if (waterAt(terrain, lakes, x + Math.cos(a) * r, z + Math.sin(a) * r, 0.5)) w += wt; }
  return Math.min(1, 2.2 * w / n);
}
export function lakeMeshes(lakes, water) {
  const g = new THREE.Group();
  for (const L of lakes) {
    const sh = new THREE.Shape(L.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, water.material); m.onBeforeRender = water.onBeforeRender; m.position.y = L.h + 0.15; m.receiveShadow = true; g.add(m);
  }
  return g;
}

// ---------- bateaux ----------
const BM = {
  white: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.35 }),
  navy: new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.4 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.45 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.7 }),
  teak: new THREE.MeshStandardMaterial({ color: 0xb98b5a, roughness: 0.6 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2f7fc1, roughness: 0.45 }),
  green: new THREE.MeshStandardMaterial({ color: 0x2e7d4f, roughness: 0.5 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.4 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.3, metalness: 0.7 }),
  sail: new THREE.MeshStandardMaterial({ color: 0xfbfaf4, roughness: 0.8, side: THREE.DoubleSide }),
  foam: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }),
};
// coque : contour vu de dessus (proue pointue), extrudée vers le bas en se resserrant (quille)
function hullGeo(L, W, H, sternW = 0.8) {
  const s = new THREE.Shape(), h = L / 2;
  s.moveTo(-W / 2 * sternW, -h);
  s.lineTo(W / 2 * sternW, -h);
  s.bezierCurveTo(W / 2, -h * 0.2, W / 2, h * 0.3, 0, h);
  s.bezierCurveTo(-W / 2, h * 0.3, -W / 2, -h * 0.2, -W / 2 * sternW, -h);
  const g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(Math.PI / 2);                        // l'extrusion part vers le bas (y de 0 à -H), longueur sur z
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), f = 1 + y / H * 0.55; p.setX(i, p.getX(i) * f); }
  g.computeVertexNormals();
  return g;
}
let WAKE = null;
function wakeTex() {
  if (WAKE) return WAKE;
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  // v = 0 en haut (poupe) ; deux bourrelets qui s'écartent + trace centrale, le tout qui s'efface
  for (let y = 0; y < H; y++) {
    const f = y / H, fade = Math.pow(1 - f, 1.6), spread = 0.06 + f * 0.42;
    for (const sd of [-1, 1]) { const x = W / 2 + sd * spread * W; const gr = g.createRadialGradient(x, y, 0, x, y, 3 + f * 6); gr.addColorStop(0, `rgba(255,255,255,${0.55 * fade})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - 10, y, 20, 1); }
    const cw = (0.1 + f * 0.12) * W, gr = g.createLinearGradient(W / 2 - cw, 0, W / 2 + cw, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${0.7 * Math.pow(1 - f, 2.5)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(W / 2 - cw, y, cw * 2, 1);
  }
  for (let k = 0; k < 900; k++) { const y = Math.random() * H * 0.7, x = W / 2 + (Math.random() - 0.5) * W * (0.1 + y / H * 0.8); g.fillStyle = `rgba(255,255,255,${0.25 * (1 - y / H)})`; g.fillRect(x, y, 1.5, 1.5); }
  WAKE = new THREE.CanvasTexture(c); WAKE.colorSpace = THREE.SRGBColorSpace; return WAKE;
}
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
function tri(a, b, c, m) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}
// le bateau flotte : sa ligne de flottaison est à y = 0
export function makeBoat(kind, r = Math.random) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const hullCol = [BM.white, BM.white, BM.navy, BM.red, BM.blue, BM.green][Math.floor(r() * 6)];
  let len, speed;
  if (kind === 'sail') {                                    // voilier ~10 m
    len = 9 + r() * 4; const W = len * 0.33;
    const hull = new THREE.Mesh(hullGeo(len, W, 1.3), hullCol); hull.position.y = 0.6; body.add(hull);
    body.add(box(W * 0.8, 0.06, len * 0.7, BM.teak, 0, 0.62, -len * 0.08));
    body.add(box(W * 0.5, 0.55, len * 0.32, BM.white, 0, 0.9, -len * 0.05));
    const mh = len * 1.3, mz = len * 0.08;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, mh, 6), BM.metal); mast.position.set(0, 0.6 + mh / 2, mz); body.add(mast);
    const sails = new THREE.Group(); sails.position.set(0, 0.6, mz); body.add(sails);
    sails.add(tri([0, 1.4, 0], [0, mh - 0.3, 0], [0, 1.4, -len * 0.42], BM.sail));            // grand-voile
    sails.add(tri([0, 0.4, len * 0.42], [0, mh * 0.82, 0.05], [0, 1.0, 0.25], BM.sail));       // foc
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len * 0.44, 5), BM.metal); boom.rotation.x = Math.PI / 2; boom.position.set(0, 1.35, -len * 0.21); sails.add(boom);
    sails.rotation.y = (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.35); body.rotation.z = -sails.rotation.y * 0.25;
    speed = 2 + r() * 2.5;
  } else if (kind === 'motor') {                            // vedette ~8 m
    len = 6.5 + r() * 4; const W = len * 0.36;
    const hull = new THREE.Mesh(hullGeo(len, W, 1.0, 0.9), r() < 0.6 ? BM.white : hullCol); hull.position.y = 0.55; body.add(hull);
    body.add(box(W * 0.85, 0.06, len * 0.75, BM.teak, 0, 0.57, -len * 0.05));
    const cab = box(W * 0.7, 0.7, len * 0.3, BM.white, 0, 0.95, len * 0.02); body.add(cab);
    const ws = box(W * 0.66, 0.42, 0.05, BM.glass, 0, 1.25, len * 0.17); ws.rotation.x = -0.6; body.add(ws);
    body.add(box(0.5, 0.06, 0.4, BM.metal, 0, 1.33, -len * 0.05));
    body.rotation.x = -0.06;                                // nez levé au déjaugeage
    speed = 7 + r() * 7;
  } else if (kind === 'fish') {                             // pointu de pêcheur ~6 m
    len = 5 + r() * 3; const W = len * 0.36;
    const hull = new THREE.Mesh(hullGeo(len, W, 1.0, 0.25), [BM.blue, BM.wood, BM.green, BM.red][Math.floor(r() * 4)]); hull.position.y = 0.5; body.add(hull);
    body.add(box(W * 0.94, 0.12, len * 0.85, BM.white, 0, 0.5, 0));
    body.add(box(W * 0.55, 1.0, 1.1, BM.white, 0, 1.0, -len * 0.12));
    body.add(box(W * 0.58, 0.07, 1.2, hullCol === BM.white ? BM.blue : BM.white, 0, 1.53, -len * 0.12));
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 5), BM.wood); m.position.set(0, 1.8, len * 0.22); body.add(m);
    speed = r() < 0.4 ? 0 : 1.5 + r() * 2;
  } else if (kind === 'yacht') {                            // grand yacht au large ~25 m
    len = 20 + r() * 14; const W = len * 0.22;
    const hull = new THREE.Mesh(hullGeo(len, W, 2.4, 0.85), BM.white); hull.position.y = 1.6; body.add(hull);
    body.add(box(W * 0.9, 0.1, len * 0.85, BM.navy, 0, 1.0, -len * 0.04));
    body.add(box(W * 0.75, 1.9, len * 0.48, BM.white, 0, 2.55, -len * 0.06));
    body.add(box(W * 0.76, 0.5, len * 0.46, BM.glass, 0, 2.6, -len * 0.06));
    body.add(box(W * 0.55, 1.4, len * 0.26, BM.white, 0, 4.1, -len * 0.1));
    body.add(box(W * 0.56, 0.4, len * 0.24, BM.glass, 0, 4.2, -len * 0.1));
    speed = r() < 0.5 ? 0 : 4 + r() * 4;
  } else {                                                   // barque / pédalo de lac
    len = 3.5 + r() * 1.5; const W = len * 0.4;
    const hull = new THREE.Mesh(hullGeo(len, W, 0.6, 0.6), [BM.wood, BM.green, BM.yellow, BM.blue][Math.floor(r() * 4)]); hull.position.y = 0.3; body.add(hull);
    body.add(box(W * 0.8, 0.06, 0.25, BM.teak, 0, 0.25, 0.2));
    body.add(box(W * 0.8, 0.06, 0.25, BM.teak, 0, 0.25, -len * 0.3));
    speed = r() < 0.5 ? 0 : 0.8 + r();
  }
  // sillage : écume en « V » derrière la poupe, plus marqué avec la vitesse
  if (speed > 0) {
    const fast = kind === 'motor' || kind === 'yacht', W = len * (fast ? 2.2 : 1.3), L2 = len * (fast ? 4 : 2);
    const geo = new THREE.PlaneGeometry(W, L2); geo.rotateX(-Math.PI / 2); geo.translate(0, 0.05, -len * 0.45 - L2 / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: wakeTex(), transparent: true, opacity: Math.min(0.85, 0.25 + speed / 10), depthWrite: false, fog: true }));
    m.renderOrder = 1; g.add(m);
  }
  g.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });
  body.position.y = { sail: 0.45, motor: 0.35, fish: 0.3, yacht: 0.6, row: 0.12 }[kind] || 0.3;
  g.userData = { len, speed, body, ph: r() * TAU };
  return g;
}

export class Boats {
  constructor(scene) { this.scene = scene; this.list = []; this.lakes = []; this.enabled = true; this.r = Math.random; this.try = 0; }
  clear() { for (const b of this.list) { this.scene.remove(b.obj); b.obj.traverse(o => o.geometry?.dispose()); } this.list = []; }
  setLakes(lakes) { this.lakes = lakes || []; this.clear(); }
  // max : nombre de bateaux visibles à la fois (selon la qualité)
  update(dt, route, terrain, s, cam, max = 8) {
    if (!this.enabled || !route) { if (this.list.length) this.clear(); return; }
    const r = this.r;
    // nouveaux bateaux : quelques essais par image, en avant du cycliste
    for (let k = 0; k < 3 && this.list.length < max; k++) {
      const at = Math.min(route.length, s + (r() * 1.15 - 0.15) * 2500), st = sampleAt(route, at);
      const side = r() < 0.5 ? -1 : 1, off = 60 + Math.pow(r(), 2.2) * 1500;
      const x = st.x - Math.cos(st.head) * side * off, z = st.z + Math.sin(st.head) * side * off;
      const w = waterAt(terrain, this.lakes, x, z, 4);
      if (!w) continue;
      if (Math.hypot(x - cam.x, z - cam.z) < 40) continue;
      if (this.list.some(b => Math.hypot(b.x - x, b.z - z) < 120)) continue;
      let kind;
      if (w.lake) kind = w.lake.area > 4e6 && r() < 0.5 ? (r() < 0.6 ? 'sail' : 'motor') : 'row';
      else { const q = r(), far = off > 600; kind = far && q < 0.15 ? 'yacht' : q < 0.55 ? 'sail' : q < 0.8 ? 'motor' : 'fish'; }
      const obj = makeBoat(kind, r);
      const L = obj.userData.len, dir = r() * TAU;
      if (!boatFits(terrain, this.lakes, x, z, L, w.lake)) { obj.traverse(o => o.geometry?.dispose()); continue; }
      this.scene.add(obj);
      this.list.push({ obj, x, z, y: w.y, dir, speed: obj.userData.speed, lake: w.lake, t: 0, turn: 0, chk: 0, hold: false });
    }
    const tt = performance.now() / 1000;
    this.list = this.list.filter(b => {
      b.t += dt;
      // toutes les 0,4 s (moins de 6 m parcourus) : le rivage. Avant la 12.30, un bateau qui virait trop tard continuait
      // sur la terre, voiles dans les maisons et jusqu'à la route (vu par Patrick au Cap Corse)
      if ((b.chk -= dt) <= 0) {
        b.chk = 0.4; const L = b.obj.userData.len, ok = (d, dir) => boatFits(terrain, this.lakes, b.x + Math.sin(dir) * d, b.z + Math.cos(dir) * d, L, b.lake);
        if (!ok(0, 0)) { this.scene.remove(b.obj); b.obj.traverse(o => o.geometry?.dispose()); return false; }   // rivage précisé après coup : plus de place ici
        if (b.speed > 0) {
          // regarde devant : si la côte approche, vire de bord du côté dégagé ; plus de place juste devant : pivote sur place
          const look = b.speed * 6 + L, free = (dir) => { let n = 0; for (let k = 1; k <= 4 && ok(look * k / 4, dir); k++) n = k; return n; };
          b.hold = !ok(b.speed * 0.5 + 0.5, b.dir);
          if (free(b.dir) < 4) { if (!b.turn) { const p = free(b.dir + 0.9), q = free(b.dir - 0.9); b.turn = p === q ? (r() < 0.5 ? -1 : 1) : p > q ? 1 : -1; } }
          else b.turn = 0;
        }
      }
      if (b.speed > 0) {
        b.dir += b.turn * dt * 0.5;
        const step = b.hold ? 0 : b.speed * dt * (b.turn ? 0.5 : 1);
        b.x += Math.sin(b.dir) * step; b.z += Math.cos(b.dir) * step;
      }
      const u = b.obj.userData, w = b.lake ? 0.3 : 1;
      b.obj.position.set(b.x, b.y + Math.sin(tt * 1.1 + u.ph) * 0.12 * w, b.z);
      b.obj.rotation.y = b.dir;
      u.body.rotation.z = (u.body.rotation.z * 0.98) + Math.sin(tt * 0.9 + u.ph) * 0.04 * w * 0.02 + b.turn * 0.002;
      u.body.rotation.x = Math.sin(tt * 0.7 + u.ph * 2) * 0.03 * w;
      const d = Math.hypot(b.x - cam.x, b.z - cam.z);
      if (d > 4200 || (b.t > 30 && d > 2600)) { this.scene.remove(b.obj); b.obj.traverse(o => o.geometry?.dispose()); return false; }
      return true;
    });
  }
}

// ---------- oiseaux ----------
const BIRD = {
  gull: { body: new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.8 }), wing: new THREE.MeshStandardMaterial({ color: 0xb9c0c6, roughness: 0.8, side: THREE.DoubleSide }) },
  dark: { body: new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.9 }), wing: new THREE.MeshStandardMaterial({ color: 0x23211f, roughness: 0.9, side: THREE.DoubleSide }) },
  hawk: { body: new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }), wing: new THREE.MeshStandardMaterial({ color: 0x5a3e26, roughness: 0.9, side: THREE.DoubleSide }) },
};
const BODY_G = (() => { const g = new THREE.SphereGeometry(1, 8, 6); g.scale(0.09, 0.08, 0.3); return g; })();
const TAIL_G = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.2, -0.09, 0, -0.42, 0.09, 0, -0.42], 3)); g.computeVertexNormals(); return g; })();
function wingGeo(span) {     // aile droite : du corps (x = 0) vers le bout (x = span), un peu en flèche
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, span * 0.55, 0, 0.06, 0, 0, -0.12, span * 0.55, 0, 0.06, span, 0, -0.14, 0, 0, -0.12], 3));
  g.computeVertexNormals(); return g;
}
const WING = { gull: wingGeo(0.62), dark: wingGeo(0.2), hawk: wingGeo(0.65) };
function makeBird(kind) {
  const m = BIRD[kind], g = new THREE.Group();
  const s = kind === 'dark' ? 0.45 : 1;
  const body = new THREE.Mesh(BODY_G, m.body); body.scale.setScalar(s); g.add(body);
  const tail = new THREE.Mesh(TAIL_G, m.wing); tail.scale.setScalar(s); g.add(tail);
  const wl = new THREE.Group(), wr = new THREE.Group();
  const a = new THREE.Mesh(WING[kind], m.wing), b = new THREE.Mesh(WING[kind], m.wing); b.scale.x = -1;
  wr.add(a); wl.add(b); g.add(wl, wr);
  g.userData = { wl, wr, ph: Math.random() * TAU };
  return g;
}
export class Birds {
  constructor(scene) { this.scene = scene; this.flocks = []; this.next = 12; this.enabled = true; this.r = Math.random; this.cries = []; }
  clear() { for (const f of this.flocks) for (const b of f.birds) this.scene.remove(b.obj); this.flocks = []; }
  // sea : part d'eau autour (0..1)
  spawn(route, terrain, s, sea, force) {
    const r = this.r, kind = force || (sea > 0.25 && r() < 0.75 ? 'gull' : r() < 0.7 ? 'dark' : 'hawk');
    const st = sampleAt(route, Math.min(route.length, s + 50 + r() * 90));
    const rx = -Math.cos(st.head), rz = Math.sin(st.head), fx = Math.sin(st.head), fz = Math.cos(st.head);
    const side = r() < 0.5 ? -1 : 1;
    const f = { kind, birds: [], t: 0, life: 0 };
    if (kind === 'dark') {                    // vol d'étourneaux / passereaux qui traverse la route
      const lat = 70 + r() * 40, low = r() < 0.4;
      f.p = new THREE.Vector3(st.x + rx * side * lat, 0, st.z + rz * side * lat);
      f.p.y = Math.max(terrain.sample(f.p.x, f.p.z).h, st.e) + (low ? 4 + r() * 4 : 12 + r() * 18);
      const sp = 11 + r() * 5, skew = (r() - 0.5) * 0.8;
      f.v = new THREE.Vector3(-rx * side + fx * skew, 0, -rz * side + fz * skew).normalize().multiplyScalar(sp);
      f.life = 2 * lat / sp + 2;
      const n = low ? 3 + Math.floor(r() * 5) : 10 + Math.floor(r() * 14);
      for (let k = 0; k < n; k++) f.birds.push({ o: new THREE.Vector3((r() - 0.5) * 14, (r() - 0.5) * 5, (r() - 0.5) * 14), ph: r() * TAU, rate: 13 + r() * 4 });
    } else {                                  // mouettes ou buse qui tournent au-dessus
      const n = kind === 'hawk' ? 1 : 1 + Math.floor(r() * 4);
      const lat = (kind === 'hawk' ? 30 : 15) + r() * 50;
      f.c = new THREE.Vector3(st.x + rx * side * lat, 0, st.z + rz * side * lat);
      f.c.y = Math.max(terrain.sample(f.c.x, f.c.z).h, st.e, SEA_Y) + (kind === 'hawk' ? 40 + r() * 30 : 12 + r() * 18);
      f.life = 40 + r() * 30;
      for (let k = 0; k < n; k++) f.birds.push({ R: (kind === 'hawk' ? 35 : 14) + r() * 25, a: r() * TAU, w: (r() < 0.5 ? -1 : 1) * (0.18 + r() * 0.12), dy: r() * 6, ph: r() * TAU });
      f.drift = new THREE.Vector3(fx, 0, fz).multiplyScalar(kind === 'hawk' ? 0.6 : 1.5);
    }
    for (const b of f.birds) { b.obj = makeBird(kind); this.scene.add(b.obj); }
    this.flocks.push(f);
    if (kind === 'gull') this.cries.push('gull');
    else if (kind === 'hawk') this.cries.push('hawk');
  }
  update(dt, route, terrain, s, sea) {
    if (!this.enabled || !route) { if (this.flocks.length) this.clear(); return; }
    this.next -= dt;
    if (this.next < 0) { this.spawn(route, terrain, s, sea); this.next = (sea > 0.25 ? 25 : 35) + this.r() * 60; }
    const tt = performance.now() / 1000, tmp = new THREE.Vector3();
    this.flocks = this.flocks.filter(f => {
      f.t += dt;
      if (f.kind === 'dark') {
        f.p.addScaledVector(f.v, dt);
        const yaw = Math.atan2(f.v.x, f.v.z);
        for (const b of f.birds) {
          const o = b.obj; o.position.copy(f.p).add(b.o); o.position.y += Math.sin(tt * 2 + b.ph) * 0.6;
          o.rotation.set(0, yaw + Math.sin(tt * 1.3 + b.ph) * 0.15, 0);
          const flap = Math.sin(tt * b.rate + b.ph);
          const gl = (Math.sin(tt * 0.9 + b.ph) > 0.6) ? 0.15 : 1;         // petites glissades
          o.userData.wr.rotation.z = flap * 0.9 * gl; o.userData.wl.rotation.z = -flap * 0.9 * gl;
        }
      } else {
        f.c.addScaledVector(f.drift, dt);
        const leave = f.t > f.life;
        for (const b of f.birds) {
          b.a += b.w * dt;
          if (leave) b.R += dt * 9;
          tmp.set(Math.cos(b.a) * b.R, b.dy + Math.sin(tt * 0.4 + b.ph) * 2 + (leave ? (f.t - f.life) * 2 : 0), Math.sin(b.a) * b.R);
          const o = b.obj; o.position.copy(f.c).add(tmp);
          const yaw = Math.atan2(-Math.sin(b.a) * Math.sign(b.w), Math.cos(b.a) * Math.sign(b.w));
          o.rotation.set(0, yaw, -Math.sign(b.w) * 0.35);
          // planer, quelques battements de temps en temps
          const beat = f.kind === 'gull' ? Math.max(0, Math.sin(tt * 0.5 + b.ph)) > 0.7 : Math.sin(tt * 0.3 + b.ph) > 0.85;
          const flap = beat ? Math.sin(tt * (f.kind === 'gull' ? 6 : 4) + b.ph) * 0.6 : 0.08 + Math.sin(tt * 0.8 + b.ph) * 0.05;
          o.userData.wr.rotation.z = flap; o.userData.wl.rotation.z = -flap;
          // ailes en « M » de mouette
          if (f.kind === 'gull') { o.userData.wr.rotation.x = 0; }
        }
      }
      const done = f.kind === 'dark' ? f.t > f.life : f.t > f.life + 15;
      if (done) for (const b of f.birds) this.scene.remove(b.obj);
      return !done;
    });
  }
}
