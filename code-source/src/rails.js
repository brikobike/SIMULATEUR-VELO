// Voies ferrées autour du parcours, et un train qui passe de temps en temps (idée de Patrick).
// Données : [[pos, service, [[lat, lon], …]], …]   pos -1 tunnel, 0 au sol, 1 pont ; service 1 = voie de service
// (Cap Corse : railsCorse.js, BD TOPO ; packs : champ "rails" de l'en-tête).
import * as THREE from 'three';

const STEP = 4;           // m entre deux points de la voie
const DRAW_R = 320;       // m : voies dessinées autour du cycliste
const KEEP_R = 2500;      // m : voies gardées autour du parcours
const GAUGE = 1.0;        // m : écartement des rails (voie métrique en Corse)
let ACTIVE = null;
export function railClear(x, z, ground) { return ACTIVE ? ACTIVE.clearance(x, z, ground) : Infinity; }

// texture du ballast : graviers + traverses + rails (vue de dessus), v = le long de la voie
function ballastTex() {
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#7d766c'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { const v = 90 + r() * 80 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(r() * W, r() * H, 2, 2); }
  for (let y = 8; y < H; y += 32) { g.fillStyle = '#5a4634'; g.fillRect(14, y, W - 28, 12); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(14, y + 10, W - 28, 2); }
  for (const x of [38, W - 42]) { g.fillStyle = '#3b3632'; g.fillRect(x, 0, 5, H); g.fillStyle = '#b9b6b0'; g.fillRect(x + 1, 0, 2, H); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// voiture (design original) : caisse blanche, bandeau vitré sombre, filet rouge et vert
function carTex(front) {
  const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#eceae4'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1d2a33'; for (let x = 24; x < W - 40; x += 56) g.fillRect(x, 30, 40, 34);
  g.fillStyle = '#c8202a'; g.fillRect(0, 76, W, 8); g.fillStyle = '#2e7d4f'; g.fillRect(0, 86, W, 6);
  g.fillStyle = '#5b5f63'; g.fillRect(0, H - 14, W, 14);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Rails {
  constructor(scene) {
    this.scene = scene; this.chains = []; this.group = null; this.cx = this.cz = 1e9; this.grid = new Map();
    this.mat = new THREE.MeshStandardMaterial({ map: ballastTex(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
    this.deck = new THREE.MeshStandardMaterial({ color: 0x8d877d, roughness: 0.9 });
    this.train = null; this.wait = 40 + Math.random() * 60;
  }
  clear() {
    if (this.group) { this.scene.remove(this.group); this.group.traverse(o => o.geometry?.dispose()); this.group = null; }
    this.cx = this.cz = 1e9;
  }
  setRoute(list, route, terrain) {
    this.clear(); this.stopTrain(); this.chains = []; this.grid = new Map(); this.route = route; this.terrain = terrain;
    ACTIVE = null;
    if (!list || !list.length || !route) return;
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540;
    const P = (la, lo) => [(lo - route.lon0) * kx, -(la - route.lat0) * kz];
    // proximité du parcours (cases de 500 m)
    const RC = 500, near = new Set();
    for (let i = 0; i < route.n; i += 5) { const a = Math.floor(route.x[i] / RC), b = Math.floor(route.z[i] / RC); for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) near.add((a + u) * 100003 + b + v); }
    const isNear = (p) => near.has(Math.floor(p[0] / RC) * 100003 + Math.floor(p[1] / RC));
    // tronçons → chaînes continues (bouts raccordés à moins de 3 m) : un train peut rouler longtemps
    let segs = list.filter(l => l && l[2] && l[2].length > 1).map(l => ({ pos: l[0] | 0, svc: l[1] > 0 ? 1 : 0, pts: l[2].map(q => P(q[0], q[1])) }));
    segs = segs.filter(s => s.pts.some(isNear));
    const key = (p) => Math.round(p[0] / 3) * 100003 + Math.round(p[1] / 3);
    const ends = new Map(); const add = (k, v) => { let a = ends.get(k); if (!a) ends.set(k, a = []); a.push(v); };
    segs.forEach((s, i) => { add(key(s.pts[0]), [i, 0]); add(key(s.pts[s.pts.length - 1]), [i, 1]); });
    const used = new Set();
    const nextFrom = (p, svc) => { for (const [j, e] of ends.get(key(p)) || []) if (!used.has(j) && segs[j].svc === svc) return [j, e]; return null; };
    for (let i = 0; i < segs.length; i++) {
      if (used.has(i)) continue; used.add(i);
      let parts = [{ s: segs[i], rev: false }];
      // vers l'avant puis vers l'arrière
      for (let dir = 0; dir < 2; dir++) {
        for (;;) {
          const last = dir === 0 ? parts[parts.length - 1] : parts[0];
          const sp = last.s.pts, tip = dir === 0 ? (last.rev ? sp[0] : sp[sp.length - 1]) : (last.rev ? sp[sp.length - 1] : sp[0]);
          const n = nextFrom(tip, segs[i].svc); if (!n) break;
          used.add(n[0]);
          const rev = dir === 0 ? n[1] === 1 : n[1] === 0;
          if (dir === 0) parts.push({ s: segs[n[0]], rev }); else parts.unshift({ s: segs[n[0]], rev });
        }
      }
      // points densifiés : x, z, y, caché (tunnel)
      const X = [], Z = [], Y = [], H = [], S = [];
      let sAcc = 0;
      for (const { s, rev } of parts) {
        const pts = rev ? s.pts.slice().reverse() : s.pts;
        const y0 = terrain.sample(pts[0][0], pts[0][1]).h, y1 = terrain.sample(pts[pts.length - 1][0], pts[pts.length - 1][1]).h;
        let L = 0; for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        let l = 0;
        for (let k = 0; k < pts.length - 1; k++) {
          const a = pts[k], b = pts[k + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / STEP));
          for (let q = 0; q < n; q++) {
            const t = q / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, f = L ? (l + d * t) / L : 0;
            // pont et tunnel : pente régulière d'un bout à l'autre ; au sol : le relief
            const y = s.pos === 0 ? terrain.sample(x, z).h + 0.18 : y0 + (y1 - y0) * f + 0.18;
            if (X.length) sAcc += Math.hypot(x - X[X.length - 1], z - Z[Z.length - 1]);
            X.push(x); Z.push(z); Y.push(y); H.push(s.pos < 0 ? 1 : s.pos > 0 ? 2 : 0); S.push(sAcc);
          }
          l += d;
        }
      }
      if (X.length < 2) continue;
      const c = { X, Z, Y, H, S, len: sAcc, svc: segs[i].svc };
      // lissage des hauteurs au sol (le relief à 10 m fait des marches)
      for (let pass = 0; pass < 3; pass++) for (let k = 1; k < Y.length - 1; k++) if (!H[k]) Y[k] = (Y[k - 1] + 2 * Y[k] + Y[k + 1]) / 4;
      this.chains.push(c);
    }
    // index pour écarter arbres et buissons (cases de 40 m)
    this.chains.forEach((c, ci) => { for (let k = 0; k < c.X.length; k += 2) { if (c.H[k] === 1) continue; const g = Math.floor(c.X[k] / 40) * 100003 + Math.floor(c.Z[k] / 40); let a = this.grid.get(g); if (!a) this.grid.set(g, a = []); a.push(ci, k); } });
    if (this.chains.length) ACTIVE = this;
  }
  clearance(x, z, ground = false) {   // ground : sans les ponts (la rivière passe dessous)
    const ci = Math.floor(x / 40), cj = Math.floor(z / 40); let best = Infinity;
    for (let a = ci - 1; a <= ci + 1; a++) for (let c = cj - 1; c <= cj + 1; c++) {
      const L = this.grid.get(a * 100003 + c); if (!L) continue;
      for (let q = 0; q < L.length; q += 2) { const ch = this.chains[L[q]], k = L[q + 1]; if (ground && ch.H[k] === 2) continue; best = Math.min(best, Math.hypot(ch.X[k] - x, ch.Z[k] - z) - 2.2); }
    }
    return best;
  }
  update(x, z) {
    if (ACTIVE !== this) return;
    if (Math.hypot(x - this.cx, z - this.cz) < DRAW_R * 0.25) return;
    this.clear(); this.cx = x; this.cz = z;
    const R2 = (DRAW_R + 60) ** 2, bal = [], deck = [];
    for (const c of this.chains) {
      let a = -1;
      const emit = (b) => { if (a >= 0 && b - a >= 2) this.ribbon(c, a, b, bal, deck); a = -1; };
      for (let k = 0; k < c.X.length; k++) {
        const ok = c.H[k] !== 1 && (c.X[k] - x) ** 2 + (c.Z[k] - z) ** 2 < R2;
        if (ok && a < 0) a = k; else if (!ok && a >= 0) emit(k);
      }
      emit(c.X.length);
    }
    const g = new THREE.Group();
    if (bal.length) { const m = new THREE.Mesh(build(bal), this.mat); m.receiveShadow = true; g.add(m); }
    if (deck.length) { const m = new THREE.Mesh(build(deck), this.deck); m.receiveShadow = m.castShadow = true; g.add(m); }
    this.group = g; this.scene.add(g);
  }
  ribbon(c, a, b, bal, deck) {
    const hw = 1.5, pos = [], uv = [], idx = [], dp = [], di = [], T = this.terrain;
    for (let k = a; k < b; k++) {
      const i0 = Math.max(a, k - 1), i1 = Math.min(b - 1, k + 1);
      let dx = c.X[i1] - c.X[i0], dz = c.Z[i1] - c.Z[i0]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const px = -dz, pz = dx, y = c.Y[k], v = c.S[k] / 8;
      for (const f of [1, -1]) {
        const xx = c.X[k] + px * hw * f, zz = c.Z[k] + pz * hw * f;
        const yy = c.H[k] ? y : Math.max(y, T.sample(xx, zz).h + 0.12);
        pos.push(xx, yy, zz); uv.push(f > 0 ? 0 : 1, v);
      }
      if (k < b - 1) { const q = (k - a) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      if (c.H[k] === 2) {   // pont : tablier sous la voie
        const q = dp.length / 3;
        for (const f of [1.25, -1.25]) for (const dy of [-0.05, -1.1]) dp.push(c.X[k] + px * hw * f, y + dy, c.Z[k] + pz * hw * f);
        if (k < b - 1 && c.H[k + 1] === 2) di.push(q, q + 4, q + 1, q + 1, q + 4, q + 5, q + 2, q + 3, q + 6, q + 3, q + 7, q + 6, q + 1, q + 5, q + 3, q + 3, q + 5, q + 7, q, q + 2, q + 4, q + 2, q + 6, q + 4);
      }
    }
    bal.push({ pos, uv, idx });
    if (di.length) deck.push({ pos: dp, uv: new Array(dp.length / 3 * 2).fill(0), idx: di });
  }

  // ---------- le train ----------
  stopTrain() { if (this.train) { this.scene.remove(this.train.g); this.train.g.traverse(o => o.geometry?.dispose()); this.train = null; } }
  makeTrain() {
    const g = new THREE.Group(), cars = [];
    const body = new THREE.MeshStandardMaterial({ map: carTex(), roughness: 0.5, metalness: 0.1 });
    const plain = new THREE.MeshStandardMaterial({ color: 0xeceae4, roughness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.2, metalness: 0.3 });
    const N = 2 + (Math.random() < 0.5 ? 1 : 0), LEN = 17;
    for (let i = 0; i < N; i++) {
      const c = new THREE.Group();
      // caisse : côtés texturés, toit et bouts unis
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, LEN - 0.6), [body, body, plain, dark, plain, plain]);
      box.position.y = 1.95; c.add(box);
      for (const z of [-LEN / 2 + 3, LEN / 2 - 3]) { const bo = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 2.6), dark); bo.position.set(0, 0.5, z); c.add(bo); }
      const ends = i === 0 ? [1] : i === N - 1 ? [-1] : [];
      for (const e of ends) {   // cabine : nez incliné avec pare-brise
        const nose = new THREE.Mesh(new THREE.BoxGeometry(2.56, 1.3, 1.2), glass); nose.position.set(0, 2.55, e * (LEN / 2 - 0.5)); nose.rotation.x = e * 0.35; c.add(nose);
        for (const sx of [-0.8, 0.8]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff6d8 })); l.position.set(sx, 1.0, e * (LEN / 2 - 0.25)); c.add(l); }
      }
      c.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(c); cars.push(c);
    }
    return { g, cars, LEN };
  }
  // point de la chaîne à l'abscisse s
  at(c, s) {
    const S = c.S; let lo = 0, hi = S.length - 1;
    s = Math.max(0, Math.min(c.len, s));
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const t = S[hi] > S[lo] ? (s - S[lo]) / (S[hi] - S[lo]) : 0;
    return { x: c.X[lo] + (c.X[hi] - c.X[lo]) * t, y: c.Y[lo] + (c.Y[hi] - c.Y[lo]) * t, z: c.Z[lo] + (c.Z[hi] - c.Z[lo]) * t, hid: c.H[lo] === 1 && c.H[hi] === 1 };
  }
  // dt en s ; x, z : cycliste ; on : animaux/vie activée
  tick(dt, x, z, on = true) {
    if (ACTIVE !== this) return null;
    const T = this.train;
    if (!T) {
      if (!on || (this.wait -= dt) > 0) return null;
      this.wait = 8;   // on réessaie bientôt si aucune voie n'est assez proche
      // voie principale assez longue qui passe à moins de 700 m
      let best = null;
      for (const c of this.chains) {
        if (c.svc || c.len < 1200) continue;
        for (let k = 0; k < c.X.length; k += 5) {
          const d = Math.hypot(c.X[k] - x, c.Z[k] - z);
          if (d < 700 && (!best || d < best.d)) best = { c, k, d };
        }
      }
      if (!best) return null;
      const c = best.c, s0 = c.S[best.k], dir = Math.random() < 0.5 ? 1 : -1;
      const tr = this.makeTrain(); this.scene.add(tr.g);
      this.train = { ...tr, c, dir, s: s0 - dir * Math.min(900, dir > 0 ? s0 : c.len - s0), v: 16 + Math.random() * 8, sEnd: dir > 0 ? Math.min(c.len, s0 + 900) : Math.max(0, s0 - 900), horn: false };
      this.wait = 150 + Math.random() * 180;
      return 'depart';
    }
    T.s += T.dir * T.v * dt;
    let ev = null;
    const a = this.at(T.c, T.s);
    if (!T.horn && Math.hypot(a.x - x, a.z - z) < 260) { T.horn = true; ev = 'klaxon'; }
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    T.cars.forEach((car, i) => {
      const sf = T.s - T.dir * i * T.LEN, sb = sf - T.dir * (T.LEN - 2);
      const f = this.at(T.c, sf), b = this.at(T.c, sb);
      v.set(f.x, f.y, f.z); w.set(b.x, b.y, b.z);
      car.position.copy(v).add(w).multiplyScalar(0.5);
      car.lookAt(v); car.visible = !(f.hid && b.hid);
    });
    if ((T.dir > 0 ? T.s - T.cars.length * T.LEN > T.sEnd : T.s + T.cars.length * T.LEN < T.sEnd)) this.stopTrain();
    return ev;
  }
}

function build(parts) {
  let nv = 0, ni = 0; for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const p of parts) { pos.set(p.pos, ov * 3); uv.set(p.uv, ov * 2); for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov; ov += p.pos.length / 3; oi += p.idx.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
