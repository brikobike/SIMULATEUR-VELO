// Rivières, ruisseaux et canaux dans le décor (12.63). Données : waterdata.js.
// Le niveau de l'eau est tiré du relief du parcours le long de chaque cours d'eau (il ne remonte jamais vers l'aval) ;
// le sol est creusé en conséquence (Terrain.sample → shape) et l'eau dessinée dedans :
//  - ruisseau étroit : ruban posé au fond du lit, près du cycliste seulement ;
//  - rivière large (rives connues, ou plus de 5 m) : nappe à mailles de 10 m, coupée par les berges.
import * as THREE from 'three';
import { Trace } from './region.js';
import { dec } from './waterdata.js';
import { roadClear, setRiverClear } from './roads.js';
import { railClear } from './rails.js';
import { ROAD_HALF } from './road.js';

const CELL = 40, BAND = 60, CH = 320, Q = 10, STREAM = 6;   // STREAM : largeur en dessous de laquelle un cours d'eau est un ruban
const SEA = 0.3;       // sous ce niveau, c'est la nappe de la mer qui fait l'eau
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const key = (i, j) => i * 100003 + j;
const add = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };

// niveau de l'eau d'amont en aval : médiane (le relief a un point tous les 20 m), puis jamais de remontée, puis lissage
export function levels(raw) {
  const n = raw.length, med = raw.map((_, i) => { const w = raw.slice(Math.max(0, i - 3), i + 4).sort((a, b) => a - b); return w[w.length >> 1]; });
  const f = med.slice(), b = med.slice();
  for (let i = 1; i < n; i++) f[i] = Math.min(f[i], f[i - 1]);
  for (let i = n - 2; i >= 0; i--) b[i] = Math.max(b[i], b[i + 1]);
  const y = med.map((m, i) => Math.min(0.7 * f[i] + 0.3 * b[i], m + 0.4));
  for (let i = 1; i < n; i++) y[i] = Math.min(y[i], y[i - 1]);
  return y.map((_, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { s += y[j]; k++; } return s / k; });
}

export class Rivers {
  constructor(scene, mat, waves, radius) {
    this.scene = scene; this.mat = mat; this.waves = waves; this.SR = radius; this.chunks = new Map(); this.rib = null; this.on = false; this.cx = this.cz = 1e9;
    setRiverClear((x, z) => this.on ? this.near(x, z)?.d ?? Infinity : Infinity);
  }
  clear() {
    for (const m of this.chunks.values()) if (m) { this.scene.remove(m); m.geometry.dispose(); } this.chunks.clear();
    if (this.rib) { this.scene.remove(this.rib); this.rib.geometry.dispose(); this.rib = null; } this.cx = this.cz = 1e9;
  }
  setRoute(data, route, terrain, sideRoads) {
    this.clear(); this.on = false; this.route = route; this.terrain = terrain; terrain.rivers = null; this.side = sideRoads; this.map = [];
    if (!data || !terrain.real) return;
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kD = Math.cos(data.la0 * Math.PI / 180) * 111320, ox = (data.lo0 - route.lon0) * kx, oz = -(data.la0 - route.lat0) * 110540;
    const P = (a) => dec(a).map(([x, z]) => [x / kD * kx + ox, z + oz]);
    const H = (x, z) => terrain.real.sample(x, z, false);
    this.grid = new Map(); this.S = []; this.deep = new Set(); this.lev = new Map(); this.verts = new Map(); this.memo = { x: NaN, z: NaN, r: null };
    // 1) rives des larges cours d'eau : distance signée (< 0 dans l'eau, qui est à gauche de la rive)
    const shores = (data.P || []).map(P);
    for (const p of shores) {
      const n = p.length - 1, N = []; for (let i = 0; i < n; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], L = Math.hypot(dx, dz) || 1; N.push([dz / L, -dx / L]); }
      const ring = n > 2 && Math.hypot(p[0][0] - p[n][0], p[0][1] - p[n][1]) < 0.5;
      for (let i = 0; i < n; i++) { const a = N[i > 0 ? i - 1 : ring ? n - 1 : 0], b = N[i < n - 1 ? i + 1 : ring ? 0 : n - 1], c = N[i]; this.put(p[i], p[i + 1], [...p[i], ...p[i + 1], ...c, c[0] + a[0], c[1] + a[1], c[0] + b[0], c[1] + b[1]]); }
    }
    this.flood(route);
    // 2) axes : tronçons mis bout à bout dans le sens du courant
    const parts = (data.L || []).map(l => ({ w: l[0], name: l[1], p: P(l.slice(2)) })).filter(l => l.p.length > 1);
    const K = (p) => Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2), from = new Map(), into = new Set();
    for (const l of parts) { add(from, K(l.p[0]), l); into.add(K(l.p[l.p.length - 1])); }
    const chains = [], walk = (l) => { const c = { X: [], Z: [], W: [], Y: null, name: l.name }; while (l && !l.used) { l.used = true; this.dense(c, l.p, l.w); if (!c.name) c.name = l.name; const nx = (from.get(K(l.p[l.p.length - 1])) || []).filter(q => !q.used); l = nx.sort((a, b) => b.w - a.w)[0]; } if (c.X.length > 1) chains.push(c); };
    for (const l of parts) if (!into.has(K(l.p[0]))) walk(l);
    for (const l of parts) walk(l);
    // 3) niveaux
    const wide = [];
    for (const c of chains) {
      const n = c.X.length; c.in = new Uint8Array(n);
      const raw = c.X.map((x, i) => {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = c.X[b] - c.X[a], dz = c.Z[b] - c.Z[a], L = Math.hypot(dx, dz) || 1, o = Math.max(3, c.W[i] * 0.35);
        const e = this.edge(x, c.Z[i]); c.in[i] = e !== null && e < 0 ? 1 : 0;
        return Math.min(H(x, c.Z[i]), H(x - dz / L * o, c.Z[i] + dx / L * o), H(x + dz / L * o, c.Z[i] - dx / L * o));
      });
      if (raw[n - 1] > raw[0] + 3) { for (const k of ['X', 'Z', 'W', 'in']) c[k].reverse(); raw.reverse(); }   // sens du courant mal renseigné
      c.Y = levels(raw).map(y => Math.max(0.2, y - 0.1));
      for (let i = 0; i < n; i++) if (c.in[i]) wide.push([c.X[i], c.Z[i], c.Y[i]]);
    }
    for (const q of wide) add(this.lev, key(Math.floor(q[0] / 200), Math.floor(q[1] / 200)), q);
    // rives sans axe connu : relief au bord de l'eau
    for (const p of shores) for (let i = 0; i < p.length; i += 3) { const [x, z] = p[i]; if (!this.level(x, z, true)) { const y = Math.max(0.2, H(x, z) - 0.2); add(this.lev, key(Math.floor(x / 200), Math.floor(z / 200)), [x, z, y, 1]); } }
    // 4) axes hors des rives connues : eau de largeur W
    this.chains = chains; this.lines = new Map(); this.water = new Set();
    chains.forEach((c, ci) => { for (let i = 0; i + 1 < c.X.length; i++) {
      if (c.in[i] && c.in[i + 1]) continue;
      const a = [c.X[i], c.Z[i]], b = [c.X[i + 1], c.Z[i + 1]], w = (c.W[i] + c.W[i + 1]) / 2;
      this.cells(a, b, BAND + w / 2, (k) => add(this.lines, k, [a[0], a[1], b[0], b[1], w / 2, c.Y[i], c.Y[i + 1]]));
      if (w > STREAM) this.cells(a, b, w / 2 + 10, (_, i, j) => this.water.add(key(Math.floor(i * CELL / CH), Math.floor(j * CELL / CH))));
    } });
    for (const s of this.S) this.cells([s[0], s[1]], [s[2], s[3]], 10, (_, i, j) => this.water.add(key(Math.floor(i * CELL / CH), Math.floor(j * CELL / CH))));
    for (const k of this.deep) { const j = ((k % 100003) + 150004) % 100003 - 50001, i = Math.round((k - j) / 100003); this.water.add(key(Math.floor(i * CELL / CH), Math.floor(j * CELL / CH))); }
    if (!chains.length && !shores.length) return;
    this.on = true; terrain.rivers = this;
    // pour les cartes
    this.map = { lines: chains.map(c => ({ p: c.X.map((x, i) => [x, c.Z[i]]), w: Math.max(...c.W), name: c.name })), shores };
  }
  dense(c, p, w) {   // un point tous les 10 m au plus
    for (let i = c.X.length ? 1 : 0; i < p.length; i++) {
      if (i) { const [ax, az] = p[i - 1], [bx, bz] = p[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 10); for (let k = 1; k < n; k++) { c.X.push(ax + (bx - ax) * k / n); c.Z.push(az + (bz - az) * k / n); c.W.push(w); } }
      c.X.push(p[i][0]); c.Z.push(p[i][1]); c.W.push(w);
    }
  }
  cells(a, b, m, f) { for (let i = Math.floor((Math.min(a[0], b[0]) - m) / CELL); i <= Math.floor((Math.max(a[0], b[0]) + m) / CELL); i++) for (let j = Math.floor((Math.min(a[1], b[1]) - m) / CELL); j <= Math.floor((Math.max(a[1], b[1]) + m) / CELL); j++) f(key(i, j), i, j); }
  put(a, b, s) { const n = this.S.push(s) - 1; this.cells(a, b, BAND, (k) => add(this.grid, k, n)); }
  // distance signée à la rive la plus proche ; null si aucune à portée
  edge(x, z) {
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL)), g = this.grid.get(k); if (!g) return this.deep.has(k) ? -BAND : null;
    let best = Infinity, s = null, bt = 0;
    for (const n of g) {
      const S = this.S[n], vx = S[2] - S[0], vz = S[3] - S[1], ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - S[0]) * vx + (z - S[1]) * vz) / ll)) : 0, dx = x - S[0] - vx * t, dz = z - S[1] - vz * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; s = S; bt = t; }
    }
    const o = bt <= 0 ? 6 : bt >= 1 ? 8 : 4, ex = s[0] + (s[2] - s[0]) * bt, ez = s[1] + (s[3] - s[1]) * bt;
    return ((x - ex) * s[o] + (z - ez) * s[o + 1] >= 0 ? 1 : -1) * Math.sqrt(best);
  }
  // cases entièrement dans l'eau, loin des rives : de proche en proche depuis les rives
  flood(route) {
    if (!this.grid.size) return;
    const pts = []; for (let i = 0; i < route.n; i += 10) pts.push([route.lat0 - route.z[i] / 110540, route.lon0 + route.x[i] / (Math.cos(route.lat0 * Math.PI / 180) * 111320)]);
    const T = new Trace(pts), ok = (i, j) => T.dist(T.la0 - (j + 0.5) * CELL / 110540, T.lo0 + (i + 0.5) * CELL / T.kx, 1700) < 1700, seen = new Set();
    const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]], sign = (i, j, a, b) => this.edge((i + 0.5 + a * 0.49) * CELL, (j + 0.5 + b * 0.49) * CELL) < 0;
    for (const k of [...this.grid.keys()]) {
      const j = ((k % 100003) + 150004) % 100003 - 50001, i = Math.round((k - j) / 100003);
      for (const [a, b] of sides) {
        if (this.grid.has(key(i + a, j + b)) || seen.has(key(i + a, j + b)) || !sign(i, j, a, b)) continue;
        // toute la poche, avec l'avis de chaque rive qui la borde : une seule rive mal tournée ne doit pas inonder la campagne
        const todo = [[i + a, j + b]], cells = []; let vote = 0; seen.add(key(i + a, j + b));
        while (todo.length && vote < 12) {
          const [u, v] = todo.pop(); if (!ok(u, v)) continue; cells.push(key(u, v));
          for (const [c, d] of sides) { const q = key(u + c, v + d); if (this.grid.has(q)) vote += sign(u + c, v + d, -c, -d) ? -1 : 1; else if (!seen.has(q)) { seen.add(q); todo.push([u + c, v + d]); } }
        }
        if (vote < 0) for (const q of cells) this.deep.add(q);
      }
    }
  }
  // niveau d'une large rivière : moyenne des niveaux relevés autour
  level(x, z, test = false) {
    const ci = Math.floor(x / 200), cj = Math.floor(z / 200); let sw = 0, sy = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const q of this.lev.get(key(i, j)) || []) { const d = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d > 40000) continue; if (test) return true; const w = (1 - d / 40000) ** 2 / (d + 300); sw += w; sy += w * q[2]; }
    return test ? false : sw ? sy / sw : null;
  }
  // eau la plus proche : { d : distance au bord (< 0 dans l'eau), y : niveau, big } ou null
  near(x, z) {
    const M = this.memo; if (M.x === x && M.z === z) return M.r;
    M.x = x; M.z = z; let r = null; const L = this.lines.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (L) for (const s of L) {
      const vx = s[2] - s[0], vz = s[3] - s[1], ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - s[0]) * vx + (z - s[1]) * vz) / ll)) : 0, d = Math.hypot(x - s[0] - vx * t, z - s[1] - vz * t) - s[4];
      if (d < BAND && (!r || d < r.d)) r = { d, y: s[5] + (s[6] - s[5]) * t, big: s[4] * 2 > STREAM };
    }
    const e = this.edge(x, z); if (e !== null && e < BAND && (!r || e < r.d)) { const y = this.level(x, z); if (y !== null) r = { d: e, y, big: true }; }
    return (M.r = r);
  }
  // sol creusé : h relief, dr distance au parcours, g sous un pont (1) ou non (0)
  shape(x, z, h, dr, g) {
    const r = this.near(x, z); if (!r) return h;
    const T = this.terrain, sh = T.shore; if (sh && sh.d < 0) return h;   // déjà la mer
    const d = r.d, y = r.y, pente = r.big ? 0.45 : 0.3;
    let b;
    if (d < 0) b = y - Math.min(r.big ? 3 : 0.5, -d * pente);
    else {
      const land = h + Math.max(0, y + Math.min(1, d * 0.3) - h) * (1 - smooth(22, 45, d));
      b = y + d * pente + (land - y - d * pente) * smooth(1.5, r.big ? 16 : 9, d);
    }
    if (!r.big) b = Math.max(b, Math.min(h, 0.65));   // au ras de la mer : pas de fossé sous son niveau
    // la chaussée du parcours et les routes voisines gardent leur plate-forme (ruisseau busé), sauf sur un pont
    let k = Math.max(smooth(ROAD_HALF + 0.6, 7, dr), g);
    if (k > 0 && d < 20) k *= smooth(0.4, 3, Math.min(roadClear(x, z), railClear(x, z, true)));
    T.wet = k > 0.5 ? d : 99;
    return h + (b - h) * k;
  }
  vert(i, j) {
    const k = key(i, j); let v = this.verts.get(k); if (v) return v;
    const x = i * Q, z = j * Q, r = this.near(x, z); v = r && r.big ? { d: r.d, y: r.y } : { d: 99, y: r ? r.y : null };
    this.verts.set(k, v); return v;
  }
  chunk(ci, cj) {
    // embouchure (m) : la couleur rejoint celle de la mer
    const n = CH / Q, pos = [], col = [], idx = [], id = new Map();
    const V = (i, j, y) => { const k = key(i, j); let q = id.get(k); if (q === undefined) { const v = this.vert(i, j), c = smooth(-7, 1, v.d); id.set(k, q = pos.length / 3); pos.push(i * Q, v.y ?? y, j * Q); const m = 1 - smooth(SEA + 0.25, 1.1, v.y ?? y); col.push((0.75 + 0.55 * c) * (1 - m) + 0.44 * m, (0.85 + 0.3 * c) * (1 - m) + 0.81 * m, (1 - 0.2 * c) * (1 - m) + 1.75 * m); } return q; };
    for (let i = ci * n; i < (ci + 1) * n; i++) for (let j = cj * n; j < (cj + 1) * n; j++) {
      const c = [this.vert(i, j), this.vert(i + 1, j), this.vert(i, j + 1), this.vert(i + 1, j + 1)], m = c.reduce((a, b) => a.d < b.d ? a : b);
      if (!(m.d < 8) || m.y === null || m.y < SEA) continue;
      // jamais d'eau sur la chaussée : une route au ras de l'eau, hors pont, garde sa case au sec
      if (this.flooded((i + 0.5) * Q, (j + 0.5) * Q, m.y)) continue;
      const a = V(i, j, m.y), b = V(i + 1, j, m.y), e = V(i, j + 1, m.y), f = V(i + 1, j + 1, m.y); idx.push(a, e, b, b, e, f);
    }
    return idx.length ? this.mesh(pos, col, idx) : null;
  }
  flooded(x, z, y) {
    const r = this.route; for (const i of this.terrain.fine.near(x, z, 0)) if (!(r.br && r.br[i]) && r.e[i] - 0.4 < y && Math.hypot(r.x[i] - x, r.z[i] - z) < Q) return true;
    return false;
  }
  mesh(pos, col, idx) {
    const g = new THREE.BufferGeometry(), nor = new Float32Array(pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.onBeforeRender = this.waves; m.receiveShadow = true; this.scene.add(m); return m;
  }
  // une nappe par passage au plus : pas d'à-coup en roulant. Rend le nombre de nappes encore à faire
  update(x, z, radius, all = false) {
    if (!this.on) return 0;
    const keep = new Set(), want = [], ci = Math.floor(x / CH), cj = Math.floor(z / CH), r = Math.ceil(radius / CH);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const k = key(i, j); if (!this.water.has(k)) continue;
      const d = Math.hypot((i + 0.5) * CH - x, (j + 0.5) * CH - z) - CH * 0.71; if (d > radius) continue;
      keep.add(k); if (!this.chunks.has(k)) want.push([d, i, j, k]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j, k] of all ? want : want.slice(0, 1)) this.chunks.set(k, this.chunk(i, j));
    for (const [k, m] of this.chunks) if (!keep.has(k)) { if (m) { this.scene.remove(m); m.geometry.dispose(); } this.chunks.delete(k); }
    if (this.verts.size > 200000) this.verts.clear();
    if (Math.hypot(x - this.cx, z - this.cz) > this.SR * 0.25) this.ribbons(x, z);
    return all ? 0 : Math.max(0, want.length - 1);
  }
  // ruisseaux étroits, posés sur le sol dessiné
  ribbons(x, z) {
    this.cx = x; this.cz = z; if (this.rib) { this.scene.remove(this.rib); this.rib.geometry.dispose(); this.rib = null; }
    const R2 = (this.SR + 40) ** 2, pos = [], col = [], idx = [], T = this.terrain, G = (a, b) => this.side.ground(a, b), OFF = [-1, -0.5, 0, 0.5, 1];
    for (const c of this.chains) {
      let last = -1;
      for (let i = 0; i + 1 < c.X.length; i++) {
        if (c.W[i] > STREAM || (c.in[i] && c.in[i + 1]) || (c.X[i] - x) ** 2 + (c.Z[i] - z) ** 2 > R2) { last = -1; continue; }
        const dx = c.X[i + 1] - c.X[i], dz = c.Z[i + 1] - c.Z[i], L = Math.hypot(dx, dz) || 1, n = Math.ceil(L / 1.5), pente = (c.Y[i] - c.Y[i + 1]) / L;
        // direction moyennée aux raccords : pas de pli dans les coudes
        const a = Math.max(0, i - 1), b = Math.min(c.X.length - 1, i + 2), n0 = nrm(c.X[i + 1] - c.X[a], c.Z[i + 1] - c.Z[a]), n1 = nrm(c.X[b] - c.X[i], c.Z[b] - c.Z[i]);
        for (let k = last < 0 ? 0 : 1; k <= n; k++) {
          const t = k / n, px = c.X[i] + dx * t, pz = c.Z[i] + dz * t, s = T.sample(px, pz), wet = T.wet, u = nrm(n0[0] + (n1[0] - n0[0]) * t, n0[1] + (n1[1] - n0[1]) * t);
          if (wet > 0.5 || s.h < 0.25) { last = -1; continue; }   // busé sous une route
          const q = pos.length / 3, hw = Math.min(c.W[i] / 2, 1.6) * (0.85 + 0.3 * Math.sin(px * 0.31 + pz * 0.23)), yc = G(px, pz), foam = smooth(0.05, 0.3, pente);
          for (const f of OFF) { const X = px - u[1] * hw * f, Z = pz + u[0] * hw * f; pos.push(X, Math.max(G(X, Z), yc) + (Math.abs(f) === 1 ? 0.08 : 0.15), Z); const m = foam * (0.5 + 0.5 * Math.sin(X * 2.1 + Z * 1.7)); col.push(1.2 + 5 * m, 1.1 + 4 * m, 0.85 + 3.5 * m); }
          if (last >= 0) for (let e = 0; e < 4; e++) idx.push(last + e, last + e + 1, q + e, last + e + 1, q + e + 1, q + e);
          last = q;
        }
      }
    }
    if (idx.length) this.rib = this.mesh(pos, col, idx);
  }
}
const nrm = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
