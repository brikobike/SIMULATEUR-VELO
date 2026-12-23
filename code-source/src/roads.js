// Routes voisines : tronçons IGN BD TOPO (France) ou OpenStreetMap (packs) autour du parcours.
// Données : [[type, largeur (m, 0 = défaut), [[lat, lon], …]], …]
//   type 0 route à 2 chaussées, 1 route, 2 rond-point, 3 bretelle, 4 route empierrée, 5 chemin, 6 autoroute
// Elles sont dessinées en rubans posés sur le relief, raccordées au bord de la route du parcours ;
// les ronds-points reçoivent un terre-plein, et les carrefours où le parcours tourne sont annoncés.
import * as THREE from 'three';
import { asphalt, trackTex } from './textures.js';
import { ROAD_HALF } from './road.js';

const DEF_W = [7, 5.2, 6.5, 4.5, 3.6, 2.6, 9];
const CUT = 12;        // m : en deçà, le tronçon se confond avec la route du parcours
let ACTIVE = null;      // instance courante (pour écarter arbres et buissons des routes)

// format compact des données Corse : [type, largeur×10, lat0, lon0, dlat, dlon, …] en 1e-5 degré
export function decodeRoads(rows) {
  return rows.map(a => {
    const pts = []; let la = a[2], lo = a[3]; pts.push([la / 1e5, lo / 1e5]);
    for (let i = 4; i + 1 < a.length; i += 2) { la += a[i]; lo += a[i + 1]; pts.push([la / 1e5, lo / 1e5]); }
    return [a[0], a[1] / 10, pts];
  });
}

// distance (m) au bord de la route voisine la plus proche ; Infinity si aucune à moins de 30 m
const OLD_SIDE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldside');   // essais : routes voisines sans talus (avant 11.26)
let RAILS = null; export function setRailClear(f) { RAILS = f; }
export function sideRoadClear(x, z) { return Math.min(ACTIVE ? ACTIVE.clearance(x, z) : Infinity, RAILS ? RAILS(x, z) : Infinity); }

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export class SideRoads {
  constructor(scene, radius) {
    this.scene = scene; this.R = radius; this.lines = []; this.grid = new Map(); this.events = []; this.islands = [];
    this.group = null; this.cx = 1e9; this.cz = 1e9;
    this.cell = 4; this.nodes = new Map();   // maille du sol dessiné près du cycliste (m) et altitudes déjà calculées
    const marks = asphalt(), plain = asphalt(false);
    const po = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 };
    this.mats = {
      big: new THREE.MeshStandardMaterial({ map: marks, roughness: 0.9, ...po }),
      small: new THREE.MeshStandardMaterial({ map: plain, roughness: 0.9, ...po }),
      gravel: new THREE.MeshStandardMaterial({ map: trackTex(1), roughness: 1, vertexColors: true, transparent: true, depthWrite: false, ...po }),
      dirt: new THREE.MeshStandardMaterial({ map: trackTex(2), roughness: 1, vertexColors: true, transparent: true, depthWrite: false, ...po }),
      grass: new THREE.MeshStandardMaterial({ color: 0x5d7a3a, roughness: 1, ...po }),
      curb: new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.8, side: THREE.DoubleSide }),
    };
  }
  clear() {
    if (this.group) { this.scene.remove(this.group); this.group.traverse(o => o.geometry?.dispose()); this.group = null; }
    this.cx = this.cz = 1e9;
  }
  // list : données ci-dessus ; route : parcours ; terrain : pour l'altitude
  setRoute(list, route, terrain) {
    this.clear(); this.route = route; this.terrain = terrain; this.lines = []; this.grid = new Map(); this.events = []; this.islands = []; this.nodes.clear();
    route.junctions = [];
    ACTIVE = list && list.length ? this : null;
    if (!ACTIVE) return;
    const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540;
    const P = (la, lo) => [(lo - route.lon0) * kx, -(la - route.lat0) * kz];
    // index de la route du parcours (cases de 30 m)
    const RC = 30, rIdx = new Map();
    for (let i = 0; i < route.n; i++) { const k = Math.floor(route.x[i] / RC) * 100003 + Math.floor(route.z[i] / RC); let a = rIdx.get(k); if (!a) rIdx.set(k, a = []); a.push(i); }
    const near = (x, z) => {   // point de la route le plus proche : {d, i, t, px, pz}
      const ci = Math.floor(x / RC), cj = Math.floor(z / RC); let b = { d: Infinity, i: -1 };
      for (let a = ci - 1; a <= ci + 1; a++) for (let c = cj - 1; c <= cj + 1; c++) {
        const L = rIdx.get(a * 100003 + c); if (!L) continue;
        for (const i of L) {
          const j = Math.min(route.n - 1, i + 1), ax = route.x[i], az = route.z[i], bx = route.x[j] - ax, bz = route.z[j] - az;
          const ll = bx * bx + bz * bz, t = ll ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / ll)) : 0;
          const px = ax + bx * t, pz = az + bz * t, d = Math.hypot(x - px, z - pz);
          if (d < b.d) b = { d, i, t, px, pz };
        }
      }
      return b;
    };
    // 1) ronds-points (avant découpe) : groupes de tronçons « rond-point » proches
    const ringPts = [];
    for (const [k, , pts] of list) if (k === 2) ringPts.push(pts.map(p => P(p[0], p[1])));
    const used = new Array(ringPts.length).fill(false);
    for (let a = 0; a < ringPts.length; a++) {
      if (used[a]) continue; used[a] = true;
      const grp = [...ringPts[a]];
      for (let again = true; again;) {
        again = false;
        for (let b = 0; b < ringPts.length; b++) if (!used[b] && ringPts[b].some(p => grp.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3))) { used[b] = true; grp.push(...ringPts[b]); again = true; }
      }
      const cx = grp.reduce((s, p) => s + p[0], 0) / grp.length, cz = grp.reduce((s, p) => s + p[1], 0) / grp.length;
      const r = grp.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cz), 0) / grp.length;
      // le parcours passe au centre : passage dessus ou dessous (pont, tunnel), pas un vrai rond-point pour lui
      const c = near(cx, cz);
      if (r > 4 && r < 70 && !(c.d < r * 0.6)) this.islands.push({ x: cx, z: cz, r, dr: c.d, arms: [] });
    }
    // 2) découpe le long du parcours, rééchantillonnage tous les 4 m au plus
    const tmpEnds = [];
    for (const [k0, w0, pts] of list) {
      const k = k0 | 0, w = w0 > 1.5 && w0 < 25 ? w0 : DEF_W[k] || 5;
      const raw = pts.map(p => P(p[0], p[1]));
      const R = [];
      for (let i = 0; i < raw.length; i++) {
        if (i) { const [ax, az] = raw[i - 1], [bx, bz] = raw[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 4); for (let s = 1; s < n; s++) R.push([ax + (bx - ax) * s / n, az + (bz - az) * s / n]); }
        R.push(raw[i]);
      }
      if (R.length < 2) continue;
      const info = R.map((p, i) => {
        const nr = near(p[0], p[1]);
        if (nr.d >= 24) return { ...nr, cut: false };
        // tronçon parallèle à la route (même route décalée de quelques mètres) : on l'efface aussi
        const q = R[Math.min(R.length - 1, i + 1)], o = R[Math.max(0, i - 1)], dir = Math.atan2(q[0] - o[0], q[1] - o[1]);
        const par = k !== 2 && Math.abs(Math.cos(dir - route.head[nr.i])) > 0.9;
        return { ...nr, cut: nr.d < CUT || par };
      });
      // tronçons gardés, raccordés au bord de la chaussée là où ils rejoignent la route
      let run = null;
      const flush = (endInfo) => {
        if (!run) return;
        if (endInfo) run.pts.push(this.attach(endInfo, run.pts[run.pts.length - 1]));
        let L = 0; for (let i = 1; i < run.pts.length; i++) L += Math.hypot(run.pts[i][0] - run.pts[i - 1][0], run.pts[i][1] - run.pts[i - 1][1]);
        // 11.21 : tronçon qui quitte la route et la rejoint un peu plus loin sans jamais s'en écarter (même route
        // dessinée une 2e fois quand la trace GPS coupe une épingle, dernier virage du Ventoux) : on l'efface
        const e0 = run.ends[0], e1 = run.ends[run.ends.length - 1];
        if (run.ends.length >= 2 && run.maxd < 30 && Math.abs(e1.ri - e0.ri) * route.step < 2 * L + 40) { run = null; return; }
        if (run.pts.length >= 2 && L > 6) { this.lines.push(run); for (const e of run.ends) tmpEnds.push({ ...e, line: run }); }
        run = null;
      };
      for (let i = 0; i < R.length; i++) {
        const inf = info[i];
        if (inf.cut) { if (run) { run.ends.push({ ri: inf.i, at: run.pts.length, x: run.pts[run.pts.length - 1] }); flush(inf); } continue; }
        if (!run) {
          run = { k, w, pts: [], ends: [], maxd: 0 };
          if (i > 0 && info[i - 1].cut) { run.pts.push(this.attach(info[i - 1], R[i])); run.ends.push({ ri: info[i - 1].i, at: 0, x: R[i] }); }
        }
        run.maxd = Math.max(run.maxd, inf.d);
        if (inf.d < 24) { R[i][2] = inf.d; R[i][3] = route.e[inf.i] + (route.e[Math.min(route.n - 1, inf.i + 1)] - route.e[inf.i]) * inf.t; }
        run.pts.push(R[i]);
      }
      flush(null);
    }
    // 3) index des tronçons gardés (cases de 40 m) : distances pour les arbres, fenêtre d'affichage
    this.lines.forEach((l, li) => {
      for (let i = 0; i + 1 < l.pts.length; i++) {
        const [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1];
        const keys = new Set([[ax, az], [bx, bz], [(ax + bx) / 2, (az + bz) / 2]].map(([x, z]) => Math.floor(x / 40) * 100003 + Math.floor(z / 40)));
        for (const key of keys) { let a = this.grid.get(key); if (!a) this.grid.set(key, a = []); a.push(li, i); }
      }
    });
    // 4) carrefours : où le parcours tourne (ou quitte la route principale) près d'un embranchement
    const step = route.step, headAt = (s) => { const i = Math.max(0, Math.min(route.n - 1, Math.round(s / step))); return route.head[i]; };
    const meanHead = (s0, s1) => { let sx = 0, sz = 0; for (let s = s0; s <= s1; s += step) { const h = headAt(s); sx += Math.sin(h); sz += Math.cos(h); } return Math.atan2(sx, sz); };
    const js = tmpEnds.map(e => {
      const s = e.ri * step, l = e.line, pts = l.pts;
      // direction de la route voisine en partant du parcours
      const a = e.at === 0 ? pts[0] : pts[pts.length - 1], far = e.at === 0 ? pts[Math.min(pts.length - 1, 5)] : pts[Math.max(0, pts.length - 6)];
      return { s, dir: Math.atan2(far[0] - a[0], far[1] - a[1]), k: l.k, x: a[0], z: a[1] };
    }).sort((a, b) => a.s - b.s);
    route.junctions = js.map(j => j.s);
    for (let i = 0; i < js.length;) {
      let j = i; while (j + 1 < js.length && js[j + 1].s - js[i].s < 25) j++;
      const s = (js[i].s + js[j].s) / 2;
      if (s > 60 && s < route.length - 60) {
        const hin = meanHead(s - 45, s - 12), hout = meanHead(s + 12, s + 45), dh = wrap(hout - hin);
        // une route continue tout droit alors que le parcours tourne : vrai changement de direction
        // on annonce seulement si une autre route (pas un chemin) est au moins aussi « tout droit » que le parcours :
        // un simple virage avec un chemin qui part sur le côté n'est pas un changement de direction
        const rival = js.slice(i, j + 1).some(q => q.k < 4 && Math.abs(wrap(q.dir - hin)) <= Math.abs(dh) + 0.2);
        const inIsland = this.islands.some(r => Math.hypot(js[i].x - r.x, js[i].z - r.z) < r.r + 25);
        const prev = this.events[this.events.length - 1];
        if (!inIsland && rival && Math.abs(dh) > 0.35 && !(prev && s - prev.s < 60 && Math.sign(prev.dh) === Math.sign(dh))) this.events.push({ s, dh, type: 'turn' });
      }
      i = j + 1;
    }
    // 5) ronds-points traversés : sortie (1re, 2e…) et direction
    for (const r of this.islands) {
      let i0 = -1, i1 = -1;
      for (let i = 0; i < route.n; i++) { const d = Math.hypot(route.x[i] - r.x, route.z[i] - r.z); if (d < r.r + 6) { if (i0 < 0) i0 = i; i1 = i; } else if (i0 >= 0 && i - i1 > 30) break; }
      if (i0 < 0) continue;
      const ang = (x, z) => Math.atan2(x - r.x, z - r.z);
      const bi = Math.max(0, i0 - 8), ai = Math.min(route.n - 1, i1 + 8);
      const aIn = ang(route.x[bi], route.z[bi]), aOut = ang(route.x[ai], route.z[ai]);
      // bras : routes voisines dont un bout touche l'anneau
      const arms = [];
      for (const l of this.lines) if (l.k !== 2 && l.k !== 5) for (const p of [l.pts[0], l.pts[l.pts.length - 1]]) if (Math.abs(Math.hypot(p[0] - r.x, p[1] - r.z) - r.r) < 9) {
        const a = ang(p[0], p[1]); if (!arms.some(b => Math.abs(wrap(a - b)) < 0.35)) arms.push(a);   // voies d'entrée et de sortie séparées = une seule branche
      }
      // sens giratoire (à droite : anti-horaire vu du ciel = angle croissant ici)
      const rel = (a) => { let d = a - aIn; while (d <= 0.15) d += 2 * Math.PI; return d; };
      const out = rel(aOut);
      const exitN = 1 + arms.filter(a => rel(a) < out - 0.15 && Math.abs(wrap(a - aIn)) > 0.3).length;
      const dh = wrap(meanHead((i1 + 6) * step, (i1 + 14) * step) - meanHead((i0 - 14) * step, (i0 - 6) * step));
      this.events.push({ s: i0 * step, dh, type: 'ring', exitN });
    }
    this.events.sort((a, b) => a.s - b.s);
  }
  // point de raccord : sur le bord de la chaussée du parcours, en face du bout du tronçon
  attach(inf, toward) {
    const nx = toward[0] - inf.px, nz = toward[1] - inf.pz, l = Math.hypot(nx, nz);
    if (l < 0.01) { const r = this.route; return [inf.px, inf.pz, 0, r.e[inf.i]]; }
    const H = ROAD_HALF - 0.3, r = this.route, e = r.e[inf.i] + (r.e[Math.min(r.n - 1, inf.i + 1)] - r.e[inf.i]) * inf.t;
    return [inf.px + nx / l * H, inf.pz + nz / l * H, H, e];
  }
  clearance(x, z) {
    const ci = Math.floor(x / 40), cj = Math.floor(z / 40); let best = Infinity;
    for (let a = ci - 1; a <= ci + 1; a++) for (let c = cj - 1; c <= cj + 1; c++) {
      const L = this.grid.get(a * 100003 + c); if (!L) continue;
      for (let q = 0; q < L.length; q += 2) {
        const l = this.lines[L[q]], i = L[q + 1], [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1];
        const vx = bx - ax, vz = bz - az, ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / ll)) : 0;
        const d = Math.hypot(x - ax - vx * t, z - az - vz * t) - l.w / 2;
        if (d < best) best = d;
      }
    }
    for (const r of this.islands) { const d = Math.hypot(x - r.x, z - r.z); if (d < r.r + 6) best = Math.min(best, Math.abs(d - r.r) - 3.5); }
    return best;
  }
  // prochain changement de direction devant le cycliste (dans maxD mètres)
  nextEvent(s, maxD) { for (const e of this.events) if (e.s > s - 5 && e.s < s + maxD) return e; return null; }
  // maille du sol affiché (dépend de la qualité d'image) : les routes voisines sont posées dessus
  setCell(c) { if (c !== this.cell) { this.cell = c; this.nodes.clear(); this.cx = this.cz = 1e9; } }
  // altitude du sol tel qu'il est DESSINÉ (triangles de buildTile), et non du relief calculé entre deux points
  ground(x, z) {
    const c = this.cell, i = Math.floor(x / c), j = Math.floor(z / c), u = x / c - i, v = z / c - j;
    const N = (a, b) => { const k = a * 1000003 + b; let h = this.nodes.get(k); if (h === undefined) this.nodes.set(k, h = this.terrain.sample(a * c, b * c).h); return h; };
    const hb = N(i + 1, j), hc = N(i, j + 1);
    if (u + v < 1) { const ha = N(i, j); return ha + (hb - ha) * u + (hc - ha) * v; }
    const hd = N(i + 1, j + 1); return hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
  }
  update(x, z) {
    if (!ACTIVE || ACTIVE !== this) return;
    if (Math.hypot(x - this.cx, z - this.cz) < this.R * 0.25) return;
    this.clear(); this.cx = x; this.cz = z;
    if (this.nodes.size > 150000) this.nodes.clear();
    const T = this.terrain, R = this.R, R2 = (R + 60) ** 2;
    const buf = { big: [], small: [], gravel: [], dirt: [], grass: [], curb: [] };
    const y = OLD_SIDE ? (px, pz) => T.sample(px, pz).h + 0.16 : (px, pz) => this.ground(px, pz) + 0.16;
    for (const l of this.lines) {
      // partie du tronçon dans la fenêtre
      let seg = [];
      const emit = () => { if (seg.length >= 2) this.ribbon(densify(seg, OLD_SIDE ? 4 : 2), l, buf, y); seg = []; };
      for (const p of l.pts) { if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < R2) seg.push(p); else emit(); }
      emit();
    }
    for (const r of this.islands) if (Math.hypot(r.x - x, r.z - z) < R) this.island(r, buf, y);
    const g = new THREE.Group();
    for (const k in buf) {
      if (!buf[k].length) continue;
      const geo = merge(buf[k]); const m = new THREE.Mesh(geo, this.mats[k]); m.receiveShadow = true;
      if (k === 'curb') m.castShadow = true;
      g.add(m);
    }
    this.group = g; this.scene.add(g);
  }
  ribbon(pts, l, buf, y) {
    const n = pts.length, hw = l.w / 2, pos = [], uv = [], idx = [], col = [];
    const soft = l.k === 4 || l.k === 5;          // pistes et chemins : bords fondus dans le sol
    const bias = l.k === 0 || l.k === 6 ? 0.02 : l.k <= 3 ? 0.01 : 0;   // pas de scintillement entre deux routes qui se croisent
    // 11.26 (Patrick, Toulon : « route non raccordée et dans le vide ») : la chaussée voisine est posée sur le relief
    // calculé, un peu plus fin que le maillage du sol dessiné ; là où le maillage passe dessous, elle flottait comme une
    // plaque. Un talus de chaque côté (bord qui plonge de 0,7 m dans le sol) ferme ce vide.
    // 11.68 (Patrick, Alpe d'Huez : route en morceaux derrière le virage) : dans une pente, le sol dessiné traversait la
    // chaussée entre ses deux bords. Elle suit maintenant les triangles du sol, avec des points tous les 2 m et en travers.
    const across = OLD_SIDE ? (soft ? [[1.25, 0], [0.7, 1], [-0.7, 1], [-1.25, 0]] : [[1, 1], [-1, 1]])
      : soft ? [[1.25, 0], [0.7, 1], [0, 1], [-0.7, 1], [-1.25, 0]] : [[1.14, 1, -0.7], [1, 1], [0.5, 1], [0, 1], [-0.5, 1], [-1, 1], [-1.14, 1, -0.7]];
    const m = across.length;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], y(pts[i][0], pts[i][1]) - y(pts[i - 1][0], pts[i - 1][1]));   // longueur en pente : texture non étirée
      const px = -dz, pz = dx, P = pts[i], cx = P[0], cz = P[1];
      // près du parcours : la chaussée voisine rejoint le niveau de la route (au-dessus de l'accotement, sous l'enrobé)
      const dR = P[2], wR = dR === undefined ? 0 : 1 - Math.min(1, Math.max(0, (dR - 5) / 9)), yR = P[3] + 0.03;
      const v = s / (soft ? hw * 4 : 12);
      let edge = 0;
      for (const [f, al, drop] of across) {
        const fe = drop ? Math.sign(f) : f, x = cx + px * hw * fe, z = cz + pz * hw * fe;
        // chaque bord suit le relief (pente en travers comprise)
        let yy = y(x, z) + bias;
        if (wR > 0) { const g = yy; yy = yy * (1 - wR) + yR * wR; if (!OLD_SIDE) yy = Math.max(yy, g); }   // jamais sous le sol
        if (drop) {   // pied du talus : un peu plus loin que le bord, enfoncé dans le sol
          const xo = cx + px * hw * f + px * Math.sign(f) * 0.25, zo = cz + pz * hw * f + pz * Math.sign(f) * 0.25;
          pos.push(xo, yy + drop, zo); uv.push(Math.min(1, Math.max(0, (1 - f) / 2)), v); col.push(1, 1, 1, al); edge++; continue;
        }
        pos.push(x, yy, z); uv.push(Math.min(1, Math.max(0, (1 - f) / 2)), v); col.push(1, 1, 1, al);
      }
      if (i < n - 1) for (let c = 0; c < m - 1; c++) { const q = i * m + c; idx.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); }
    }
    // bouts arrondis : deux tronçons qui se suivent en tournant laissaient un coin d'herbe dans la chaussée
    if (!soft && !OLD_SIDE) for (const [e, q] of [[0, 1], [n - 1, n - 2]]) {
      const P = pts[e], Q = pts[q]; if (P[2] !== undefined && P[2] < 5) continue;   // raccord au parcours : déjà posé contre la route
      const w = P[2] === undefined ? 0 : 1 - Math.min(1, (P[2] - 5) / 9);   // même hauteur que le bout du ruban (raccord au niveau du parcours)
      const a0 = Math.atan2(P[1] - Q[1], P[0] - Q[0]), base = pos.length / 3, K = 10;
      const put = (x, z, u, v) => { const g = y(x, z) + bias; pos.push(x, (w > 0 ? Math.max(g, g * (1 - w) + (P[3] + 0.03) * w) : g) - 0.012, z); uv.push(u, v); col.push(1, 1, 1, 1); };
      put(P[0], P[1], 0.3, 0);
      for (const r of [0.5, 1]) for (let k = 0; k <= K; k++) { const a = a0 - Math.PI / 2 + Math.PI * k / K; put(P[0] + Math.cos(a) * hw * r, P[1] + Math.sin(a) * hw * r, 0.3 + 0.1 * r * Math.sin(a), r * 0.15 * Math.cos(a)); }
      const A = base + 1, B = A + K + 1;
      for (let k = 0; k < K; k++) idx.push(base, A + k + 1, A + k, A + k, A + k + 1, B + k, B + k, A + k + 1, B + k + 1);
    }
    const key = l.k === 5 ? 'dirt' : l.k === 4 ? 'gravel' : (l.k === 0 || l.k === 6 || l.w >= 5.5) ? 'big' : 'small';
    buf[key].push({ pos, uv, idx, col });
  }
  island(r, buf, y) {
    const ri = Math.min(r.r - 3.6, r.dr - ROAD_HALF - 1.5); if (ri < 1.5) return;   // le tracé GPS coupe parfois l'anneau : terre-plein réduit
    const N = 28, pos = [], uv = [], idx = [], cy = y(r.x, r.z) + 0.12;
    const cp = [], ci = [];
    pos.push(r.x, cy, r.z); uv.push(0.5, 0.5);
    for (let k = 0; k <= N; k++) {
      const a = k / N * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), x = r.x + s * ri, z = r.z + c * ri, yb = y(x, z) - 0.05;
      pos.push(x, Math.max(cy - 0.3, yb + 0.19), z); uv.push(0.5 + s / 2, 0.5 + c / 2);
      if (k) idx.push(0, k, k + 1);
      // bordure blanche : dessus (intérieur, extérieur) puis pied extérieur
      const xo = r.x + s * (ri + 0.25), zo = r.z + c * (ri + 0.25);
      cp.push(x, yb + 0.2, z, xo, yb + 0.2, zo, xo, yb - 0.1, zo);
      if (k) { const p = (k - 1) * 3, q = k * 3; ci.push(p, p + 1, q, q, p + 1, q + 1, p + 1, p + 2, q + 1, q + 1, p + 2, q + 2); }
    }
    buf.grass.push({ pos, uv, idx });
    buf.curb.push({ pos: cp, uv: new Array(cp.length / 3 * 2).fill(0), idx: ci });
  }
}

// Patrick : les chemins ne suivaient pas le relief entre deux points éloignés (rampe droite à travers la pente)
// → un point tous les ~4 m, chacun posé sur le sol
function densify(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(L / step);
    for (let j = 1; j < k; j++) {
      const t = j / k, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (a[2] !== undefined && b[2] !== undefined) { p[2] = a[2] + (b[2] - a[2]) * t; p[3] = a[3] + (b[3] - a[3]) * t; }
      else if (a[2] !== undefined || b[2] !== undefined) { const q = t < 0.5 ? a : b; if (q[2] !== undefined) { p[2] = q[2] + L * Math.min(t, 1 - t); p[3] = q[3]; } }
      out.push(p);
    }
    out.push(b);
  }
  return out;
}
function merge(parts) {
  let nv = 0, ni = 0; for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni), hasCol = parts.every(p => p.col), col = hasCol ? new Float32Array(nv * 4) : null;
  let ov = 0, oi = 0;
  for (const p of parts) { pos.set(p.pos, ov * 3); uv.set(p.uv, ov * 2); if (hasCol) col.set(p.col, ov * 4); for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov; ov += p.pos.length / 3; oi += p.idx.length; }
  const g = new THREE.BufferGeometry();
  if (hasCol) g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
