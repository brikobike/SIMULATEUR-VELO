// Ponts empruntés par le parcours (12.63) : tablier, trottoirs, parapets, piles ou arches. Positions : route.bridges (route.js).
// Petit pont assez haut au-dessus de l'eau : pierre, à arches ; pont bas ou long : dalle de béton, garde-corps en métal, piles.
import * as THREE from 'three';
import { sampleAt } from './route.js';
import { ROAD_HALF, TRACK_W } from './road.js';
import { rng } from './textures.js';
import { roadClear } from './roads.js';

const canvasTex = (W, H, f) => { const c = document.createElement('canvas'); c.width = W; c.height = H; f(c.getContext('2d'), W, H); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// moellons : 4 m × 2 m
const stoneTex = () => canvasTex(512, 256, (g, W, H) => {
  const r = rng(77); g.fillStyle = '#7d766a'; g.fillRect(0, 0, W, H);
  for (let y = 0, k = 0; y < H; y += 32, k++) for (let x = -(k % 2) * 28; x < W;) {
    const w = 40 + r() * 38, v = 128 + r() * 52; g.fillStyle = `rgb(${v + 12},${v + 4},${v - 14})`; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, 28, 5); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 5, y + 4, w - 10, 3); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + 4, y + 25, w - 8, 4); x += w;
  }
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,38,30' : '215,210,190'},${r() * 0.18})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
});
const concreteTex = () => canvasTex(256, 256, (g, W, H) => {
  const r = rng(5); g.fillStyle = '#b1aea6'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,68,62' : '235,232,224'},${r() * 0.12})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(70,66,56,${0.05 + r() * 0.07})`; g.fillRect(r() * W, 0, 2 + r() * 8, H); }   // coulures
});

class Part {   // faces planes, texture en mètres
  constructor() { this.pos = []; this.nor = []; this.uv = []; }
  face(a, b, c, d, su, sv, u0 = 0, v0 = null, du) { this.quad(b, a, d, c, su, sv, u0, v0, du); }   // même face, vue de l'autre côté
  quad(a, b, c, d, su, sv, u0 = 0, v0 = null, du) {   // v0 : dessous de voûte, texture déroulée le long de l'arc
      // a b en bas, d c en haut, vus de l'extérieur dans le sens inverse des aiguilles
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return;
    nx /= l; ny /= l; nz /= l; const flat = Math.abs(ny) > 0.7, L = Math.hypot(b[0] - a[0], b[2] - a[2]), W = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), T = (p, u) => v0 !== null ? [u / su, (v0 + (p === c || p === d ? W : 0)) / sv] : flat ? [u / su, (p === c || p === d ? W : 0) / sv] : [u / su, p[1] / sv];
    const e = du ?? L, U = [u0, u0 + e, u0 + e, u0], P = [a, b, c, d]; for (const i of [0, 1, 2, 0, 2, 3]) { this.pos.push(...P[i]); this.nor.push(nx, ny, nz); this.uv.push(...T(P[i], U[i])); }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeBoundingSphere(); return g; }
}

export class Bridges {
  constructor(scene) { this.scene = scene; this.list = []; this.live = new Map(); }
  // pour les cartes : ponts du parcours avec le nom du cours d'eau traversé
  carte(lines) {
    const r = this.route, la = (z) => r.lat0 - z / 110540, lo = (x) => r.lon0 + x / (Math.cos(r.lat0 * Math.PI / 180) * 111320);
    return this.list.map(b => {
      let best = 1e9, name = ''; const R = (b.s1 - b.s0) / 2 + 12;
      for (const l of lines) if (l.name) for (const [x, z] of l.p) { const d = Math.hypot(x - b.x, z - b.z); if (d < R && d < best) { best = d; name = l.name; } }
      const a = sampleAt(r, b.s0), c = sampleAt(r, b.s1); return { la: la(b.z), lo: lo(b.x), L: b.s1 - b.s0, name, a: [la(a.z), lo(a.x)], b: [la(c.z), lo(c.x)] };
    });
  }
  clear() { for (const g of this.live.values()) { this.scene.remove(g); g.traverse(o => o.geometry?.dispose()); } this.live.clear(); }
  mats() {
    return this.M ||= { stone: new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.95 }), beton: new THREE.MeshStandardMaterial({ map: concreteTex(), color: 0xb9b7b0, roughness: 0.9 }), metal: new THREE.MeshStandardMaterial({ color: 0x5d7468, roughness: 0.5, metalness: 0.35 }) };
  }
  // à appeler avant que le sol soit dessiné : épaisseur du tablier (le sol passe dessous)
  setRoute(route, terrain) {
    this.clear(); this.route = route; this.terrain = terrain; this.list = [];
    if (!terrain.real) return;
    for (const b of route.bridges || []) {
      const m = sampleAt(route, (b.s0 + b.s1) / 2), L = b.s1 - b.s0; b.x = m.x; b.z = m.z; b.low = 0.75;
      // garde sous le tablier : du dessus de la chaussée au point le plus bas
      let deep = 0; for (let s = b.s0 + 1; s < b.s1; s += Math.max(1, L / 40)) { const p = sampleAt(route, s); deep = Math.max(deep, p.e - terrain.sample(p.x, p.z).h); }
      b.deep = deep; b.stone = L <= 60 && deep > 2.6 && !(deep > 16);
      b.big = !b.stone && deep > 14 && L > 90;   // grand viaduc : caisson sous le tablier, longues travées, hautes piles effilées
      b.th = b.stone ? 0.8 : b.big ? Math.min(4.2, 1.6 + Math.min(90, deep) * 0.03) : Math.max(0.4, Math.min(1.6, L / 22, deep * 0.4)); b.low = Math.max(0.75, b.th + 0.25);
      // retour par le même pont : déjà dessiné
      if (!this.list.some(o => Math.hypot(o.x - b.x, o.z - b.z) < 6 && Math.abs(m.e - o.e) < 2)) { b.e = m.e; this.list.push(b); }
    }
  }
  half(s) {   // demi-largeur de chaussée, comme road.js
    const r = this.route, i = Math.max(0, Math.min(r.n - 1, Math.round(s / r.step))), c = r.surf[i], w = r.surfW[i];
    return c ? Math.max(w > 0.4 && w < 12 ? w : 0, TRACK_W[c]) / 2 : w > 2 && w < 2 * ROAD_HALF ? w / 2 : ROAD_HALF;
  }
  build(b) {
    const M = this.mats(), r = this.route, T = this.terrain, L = b.s1 - b.s0, main = new Part(), rail = new Part(), A = Math.max(0, b.s0 - 2.5), B = Math.min(r.length, b.s1 + 2.5);
    const H = Math.max(this.half(b.s0), this.half((b.s0 + b.s1) / 2), this.half(b.s1)), track = r.surf[Math.round((b.s0 + b.s1) / 2 / r.step)] > 0;
    const I = H + 0.06, C = H + (track ? 0.35 : 0.85), O = C + (b.stone ? 0.45 : 0.3), top = b.stone ? 0.95 : 0.32, su = b.stone ? 4 : 3, sv = b.stone ? 2 : 3;
    // repère de la chaussée à l'abscisse s : direction prise sur le tracé, comme le ruban de la route
    const F = (s) => { const p = sampleAt(r, s), a = sampleAt(r, Math.max(0, s - 2.5)), c = sampleAt(r, Math.min(r.length, s + 2.5)), dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: p.x, z: p.z, e: p.e, nx: -dz / l, nz: dx / l }; };
    const ground = (s) => { const f = F(s); return Math.min(...[-O, 0, O].map(o => T.sample(f.x + f.nx * o, f.z + f.nz * o).h)) - 1; };
    // carrefour au bout du pont : pas de parapet en travers de la route voisine
    const libre = (s, q) => { if (Math.min(s - A, B - s) > 16) return true; const f = F(s); return roadClear(f.x + f.nx * C * q, f.z + f.nz * C * q) > 3.2 || f.e - T.real.sample(f.x + f.nx * 7 * q, f.z + f.nz * 7 * q, false) > 3; };   // une route en dessous ne compte pas
    // dessous du pont : [s, y] ; deux points à la même abscisse = face verticale (culée, pile)
    const S = [], n0 = L > 600 ? 6 : L > 200 ? 4 : 2, eAt = (s) => sampleAt(r, s).e;
    S.push([A, ground(A)], [b.s0, ground(b.s0)]);
    if (b.stone) {
      let eau = -1e9; for (let s = b.s0; s <= b.s1; s += 2) { const f = F(s), q = T.rivers?.near(f.x, f.z); if (q && q.d < 0) eau = Math.max(eau, q.y); }   // les voûtes partent au-dessus de l'eau : piles droites dedans
      const k = Math.max(1, Math.round(L / 11)), pile = k > 1 ? 1.5 : 0, a = (L - pile * (k - 1)) / k;
      for (let q = 0; q < k; q++) {
        const s0 = b.s0 + q * (a + pile), m = s0 + a / 2, key = eAt(m) - b.th, up = Math.min(a / 2, Math.max(0.9, Math.min(b.deep - b.th - 0.6, key - eau - 0.5))), sp = key - up;
        const N = 14; for (let i = 0; i <= N; i++) { const u = -Math.cos(Math.PI * i / N), y = sp + up * Math.sqrt(Math.max(0, 1 - u * u)); if (i === 0 || i === N) { const g = ground(m + u * a / 2); i ? S.push([m + u * a / 2, y], [m + u * a / 2, Math.min(g, y)]) : S.push([m + u * a / 2, Math.min(g, y)], [m + u * a / 2, y]); } else S.push([m + u * a / 2, Math.min(y, eAt(m + u * a / 2) - 0.6)]); }
      }
    } else for (let i = 0, n = Math.max(2, Math.ceil(L / n0)); i <= n; i++) { const s = b.s0 + L * i / n; S.push([s, eAt(s) - (b.big ? 0.55 : b.th)]); }
    S.push([b.s1, ground(b.s1)], [B, ground(B)]);
    // sections
    let prev = null, u = 0, arc = 0;
    for (const [s, y] of S) {
      const f = F(s), P = (o, h) => [f.x + f.nx * o, h, f.z + f.nz * o], e = f.e, c = { s, y, P: [-1, 1].map(q => { const k = libre(s, q), t = k ? top : -0.06; return { i0: P(I * q, e - 0.1), i1: P(I * q, e + (k ? 0.19 : -0.07)), c0: P(C * q, e + (k ? 0.21 : -0.065)), c1: P(C * q, e + t), o1: P(O * q, e + t), o0: P(O * q, y) }; }) };
      if (prev) {
        const l = Math.hypot(f.x - prev.f.x, f.z - prev.f.z), F0 = [f.x - prev.f.x, f.z - prev.f.z];
        [0, 1].forEach(q => {
          const a = prev.P[q], d = c.P[q], m = (x, y) => (x[0] - y[0]) * F0[0] + (x[2] - y[2]) * F0[1] > 0, Z = (p, a0, d0, d1, a1) => { const av = m(d0, a0), fw = av ? u : u + l, e = av ? l : -l; q ? p.quad(a0, d0, d1, a1, su, sv, fw, null, e) : p.quad(d0, a0, a1, d1, su, sv, av ? u + l : u, null, -e); };   // sens retourné d'un côté à l'autre
          if (s > prev.s) { Z(main, d.i0, a.i0, a.i1, d.i1); Z(main, d.i1, a.i1, a.c0, d.c0); Z(main, d.c0, a.c0, a.c1, d.c1); Z(main, d.c1, a.c1, a.o1, d.o1); Z(main, a.o0, d.o0, d.o1, a.o1); }
        });
        // dessous (voûte, dalle, côtés des piles)
        main.face(prev.P[0].o0, prev.P[1].o0, c.P[1].o0, c.P[0].o0, su, sv, 0, b.stone ? arc : null);
        u += l; arc += Math.hypot(l, y - prev.y);
      } else main.face(c.P[1].o0, c.P[0].o0, P(-O, e - 0.12), P(O, e - 0.12), su, sv, 0);   // culées : fermées sous la chaussée, jamais en travers
      prev = { ...c, f };
    }
    { const q = prev.P, f = prev.f, P = (o) => [f.x + f.nx * o, f.e - 0.12, f.z + f.nz * o]; main.quad(q[1].o0, q[0].o0, P(-O), P(O), su, sv, 0); }
    // bouts des parapets
    for (const [s, w] of [[A, 0], [B, 1]]) { const f = F(s), P = (o, h) => [f.x + f.nx * o, f.e + h, f.z + f.nz * o]; for (const q of [-1, 1]) { if (!libre(s, q)) continue; const a = P(I * q, -0.1), c = P(O * q, -0.1), d = P(O * q, top), e = P(C * q, top), g = P(C * q, 0.2), h = P(I * q, 0.2); const fl = (q > 0) === (w > 0); const Z = (a, b, c, d) => fl ? main.face(a, b, c, d, su, sv) : main.quad(a, b, c, d, su, sv); Z(a, c, P(O * q, 0.2), h); Z(g, P(O * q, 0.2), d, e); } }
    const box = (part, p0, p1, w, h) => {   // barre horizontale p0 → p1
      const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz) || 1, x = -dz / l * w / 2, z = dx / l * w / 2, q = (p, a, b) => [p[0] + x * a, p[1] + h / 2 * b, p[2] + z * a];
      part.quad(q(p0, 1, -1), q(p1, 1, -1), q(p1, 1, 1), q(p0, 1, 1), 1, 1); part.quad(q(p1, -1, -1), q(p0, -1, -1), q(p0, -1, 1), q(p1, -1, 1), 1, 1); part.quad(q(p0, 1, 1), q(p1, 1, 1), q(p1, -1, 1), q(p0, -1, 1), 1, 1); part.quad(q(p0, -1, -1), q(p1, -1, -1), q(p1, 1, -1), q(p0, 1, -1), 1, 1);
    };
    const post = (part, x, y0, y1, z, f, w, t) => {   // poteau ou pile : w le long du pont, t en travers
      const D = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [x + f.nz * a * w / 2 + f.nx * b * t / 2, z - f.nx * a * w / 2 + f.nz * b * t / 2]);
      for (let i = 0; i < 4; i++) { const a = D[i], c = D[(i + 1) % 4]; part.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], 3, 3); }
      part.quad([D[0][0], y1, D[0][1]], [D[1][0], y1, D[1][1]], [D[2][0], y1, D[2][1]], [D[3][0], y1, D[3][1]], 3, 3);
    };
    const pile = (f, y0, y1, w0, t0, w1, t1) => {   // pile effilée : w le long du pont, t en travers, au pied (0) et en tête (1)
      const D = (w, t, y) => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [f.x + f.nz * a * w / 2 + f.nx * b * t / 2, y, f.z - f.nx * a * w / 2 + f.nz * b * t / 2]), a = D(w0, t0, y0), c = D(w1, t1, y1);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; main.quad(a[i], a[j], c[j], c[i], 3, 3); } main.quad(c[0], c[1], c[2], c[3], 3, 3);
    };
    // dés de pierre aux quatre coins : le mur finit dans le sol, pas en lame
    if (b.stone) for (const s of [A + 0.3, B - 0.3]) for (const q of [-1, 1]) if (libre(s, q)) { const f = F(s), o = (C + O) / 2 * q; post(main, f.x + f.nx * o, ground(s), f.e + top + 0.14, f.z + f.nz * o, f, 0.75, O - C + 0.16); }
    if (!b.stone) {
      const n = Math.max(2, Math.round((B - A) / 2)), R = (C + O) / 2; let p = null;
      for (let i = 0; i <= n; i++) {
        const s = A + (B - A) * i / n, f = F(s), q = [-1, 1].map(k => libre(s, k) ? [f.x + f.nx * R * k, f.e, f.z + f.nz * R * k] : null);
        for (const a of q) if (a) post(rail, a[0], a[1] + top, a[1] + 1.08, a[2], f, 0.07, 0.07);
        if (p) [0, 1].forEach(k => { if (p[k] && q[k]) for (const [h, w] of [[1.08, 0.09], [0.82, 0.035], [0.58, 0.035]]) box(rail, [p[k][0], p[k][1] + h, p[k][2]], [q[k][0], q[k][1] + h, q[k][2]], w, w * 0.8); });
        p = q;
      }
      if (b.big) {
        // caisson : âmes inclinées et dessous plat
        let q = null; const n1 = Math.max(4, Math.ceil(L / n0)), I0 = O * 0.6, I1 = O * 0.42;
        for (let i = 0; i <= n1; i++) {
          const s = b.s0 + L * i / n1, f = F(s), P = (o, h) => [f.x + f.nx * o, f.e - h, f.z + f.nz * o], c = [P(-I0, 0.5), P(-I1, b.th), P(I1, b.th), P(I0, 0.5)];
          if (q) { main.face(q[1], c[1], c[0], q[0], 3, 3); main.face(q[2], c[2], c[1], q[1], 3, 3); main.face(c[2], q[2], q[3], c[3], 3, 3); }
          q = c;
        }
        // piles : plus larges au pied, sur un socle ; travées d'autant plus longues que le viaduc est haut
        const k = Math.max(2, Math.round(L / Math.max(42, Math.min(110, b.deep * 0.85))));
        for (let i = 1; i < k; i++) {
          const f = F(b.s0 + L * i / k), y0 = ground(b.s0 + L * i / k), y1 = f.e - b.th + 0.05, h = y1 - y0, w1 = Math.min(5, 1.8 + b.deep * 0.025), t1 = 2 * I1; if (h < 2) continue;
          pile(f, y0, y1, w1 * (1 + Math.min(0.8, h / 140)), t1 * (1 + Math.min(0.9, h / 110)), w1, t1);
          if (h > 12) pile(f, y0 - 2, y0 + 2.2, w1 * 2.2, t1 * 2.3, w1 * 2.1, t1 * 2.2);
        }
      }
      const k = b.big ? 0 : L > 34 ? Math.max(2, Math.round(L / 28)) : 1;
      for (let i = 1; i < k; i++) { const s = b.s0 + L * i / k, f = F(s); post(main, f.x, ground(s), f.e - b.th + 0.05, f.z, f, Math.min(2.2, 0.9 + b.deep * 0.04), 2 * O * 0.72); }
    }
    const g = new THREE.Group(); g.add(new THREE.Mesh(main.geo(), b.stone ? M.stone : M.beton)); if (rail.pos.length) g.add(new THREE.Mesh(rail.geo(), M.metal));
    for (const m of g.children) m.castShadow = m.receiveShadow = true;
    return g;
  }
  update(x, z, radius) {
    let done = false;
    for (const b of this.list) {
      const d = Math.hypot(b.x - x, b.z - z) - (b.s1 - b.s0) / 2, g = this.live.get(b);
      if (g && d > radius + 200) { this.scene.remove(g); g.traverse(o => o.geometry?.dispose()); this.live.delete(b); }
      else if (!g && d < radius && !done) { const m = this.build(b); this.live.set(b, m); this.scene.add(m); done = d > 300; }   // un par image, sauf tout près
    }
  }
}
