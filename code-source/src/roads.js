// Routes voisines : tronçons IGN BD TOPO (France) ou OpenStreetMap (packs) autour du parcours.
// Données : [[type, largeur (m, 0 = défaut), [[lat, lon], …]], …]
//   type 0 route à 2 chaussées, 1 route, 2 rond-point, 3 bretelle, 4 route empierrée, 5 chemin, 6 autoroute
// Elles sont dessinées en rubans posés sur le relief, raccordées au bord de la route du parcours ;
// les ronds-points reçoivent un terre-plein, et les carrefours où le parcours tourne sont annoncés.
import * as THREE from 'three';
import { DEUX_VOIES } from './nationales.js';
import { dUnBloc, avance } from './etale.js';
import { asphalt, trackTex } from './textures.js';
import { ROAD_HALF, TRACK_W } from './road.js';
import { roundLines, nodeKey, joinCurve } from './roadshape.js';
import { mouth, trimmed, pairs, verge, drawMouth, placeSigns, drawSigns } from './carrefours.js';
import { SEA_GLSL, SEASON_U } from './season.js';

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
const OLD_ANGLES = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldangles');   // essais : routes voisines en lignes droites et sans neige (avant 13.08)
const OLD_CROSS = OLD_SIDE || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldcross'));   // essais : carrefours d'avant (sans angles, marquages ni panneaux)
let RAILS = null; export function setRailClear(f) { RAILS = f; }
let RIVERS = null; export function setRiverClear(f) { RIVERS = f; }   // rivières : ni arbre ni herbe dans l'eau
export function roadClear(x, z, axe) { return ACTIVE ? ACTIVE.clearance(x, z, axe) : Infinity; }
export function sideRoadClear(x, z, axe) { return Math.min(ACTIVE ? ACTIVE.clearance(x, z, axe) : Infinity, RAILS ? RAILS(x, z) : Infinity, RIVERS ? RIVERS(x, z) : Infinity); }

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 11.97 (Patrick, Alpe d'Huez km 13,47 : route transversale « comme un mur ») : raccord des routes voisines au parcours.
// À partir du carrefour, leur altitude s'écarte de celle du parcours d'au plus rise(distance) : à plat au départ, 10 %
// ensuite, puis de plus en plus libre pour rattraper le vrai relief. Le sol est creusé ou remblayé en conséquence.
const REACH = 90;       // m : longueur du raccord le long de la route voisine
const BED = 0.3;        // m : sol sous la chaussée voisine
const rise = (d, k) => { const u = Math.max(0, d - 2); return (0.1 * u + 0.0015 * u * u) * (k === 4 || k === 5 ? 2.2 : 1); };   // pistes et chemins : pentes plus fortes admises

const OLD_NOEUDS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldnoeuds');   // essais : croisements entre routes voisines d'avant
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// petites routes de montagne : même gris délavé que la chaussée du parcours (gravel.js)
export function grisMontagne(col) { for (let i = 0; i < col.length; i += 4) { col[i] *= 1.75; col[i + 1] *= 1.68; col[i + 2] *= 1.55; } }
// neige sur les routes voisines : elles restaient brunes au milieu d'un sol tout blanc. Même limite que le sol, bords blancs,
// traces de roues à demi dégagées. Sans neige, image inchangée.
export function snowy(mat, kind) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SEASON_U);
    sh.vertexShader = 'varying vec3 vSnW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vSnW;\n' + SEA_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float sn = seaSnow(vSnW, 0.0);
      if (sn > 0.0) { ${kind === 'grass' ? '' : `float a = abs(vMapUv.x - 0.5) * 2.0, n = seaN(vSnW.xz / 1.7) * 0.6 + seaN(vSnW.xz / 0.45) * 0.4;
        float rut = exp(-pow((a - 0.5 + (n - 0.5) * 0.16) / 0.2, 2.0));
        sn *= mix(0.7 + 0.3 * smoothstep(0.62, 0.95, a + (n - 0.5) * 0.4), 0.06 + 0.3 * n, rut);`}
        diffuseColor.rgb = mix(diffuseColor.rgb, SEA_SNOW, sn); } }`);
  };
  mat.customProgramCacheKey = () => 'neige' + (kind === 'grass' ? 1 : 0);
}

export class SideRoads {
  constructor(scene, radius) {
    this.scene = scene; this.R = radius; this.lines = []; this.grid = new Map(); this.events = []; this.islands = [];
    this.group = null; this.cx = 1e9; this.cz = 1e9;
    this.cell = 4; this.nodes = new Map();   // maille du sol dessiné près du cycliste (m) et altitudes déjà calculées
    const marks = asphalt(), plain = asphalt(false);
    const po = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 };
    this.mats = {
      big: new THREE.MeshStandardMaterial({ map: marks, roughness: 0.9, ...po }),
      small: new THREE.MeshStandardMaterial({ map: plain, roughness: 0.9, vertexColors: true, ...po }),
      gravel: new THREE.MeshStandardMaterial({ map: trackTex(1), roughness: 1, vertexColors: true, transparent: true, depthWrite: false, ...po }),
      dirt: new THREE.MeshStandardMaterial({ map: trackTex(2), roughness: 1, vertexColors: true, transparent: true, depthWrite: false, ...po }),
      grass: new THREE.MeshStandardMaterial({ color: 0x5d7a3a, roughness: 1, ...po }),
      curb: new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.8, side: THREE.DoubleSide }),
      paint: new THREE.MeshStandardMaterial({ color: 0xe4e2d9, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    };
    this.mouths = []; this.mouthAt = new Map(); this.signs = [];   // carrefours (carrefours.js), rangés par cases de 40 m
    if (!OLD_ANGLES) for (const k of ['big', 'small', 'gravel', 'dirt', 'grass', 'paint']) snowy(this.mats[k], k === 'paint' ? 'grass' : k);
  }
  clear() {
    this.job = null;
    if (this.group) { this.scene.remove(this.group); this.group.traverse(o => { if (!o.userData.keep) o.geometry?.dispose(); else o.dispose(); }); this.group = null; }
    this.cx = this.cz = 1e9;
  }
  // list : données ci-dessus ; route : parcours ; terrain : pour l'altitude
  setRoute(list, route, terrain) {
    this.clear(); this.route = route; this.terrain = terrain; this.lines = []; this.grid = new Map(); this.events = []; this.islands = []; this.mouths = []; this.mouthAt = new Map(); this.signs = []; this.nodes.clear();
    this.bed = new Map(); terrain.side = null;
    route.junctions = [];
    for (const k of ['big', 'small']) this.mats[k].color.setRGB(...(route.worn ? [1.5, 1.38, 1.2] : [1, 1, 1]));   // pays aux routes usées : goudron blanchi, poussiéreux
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
    this.near = near;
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
    const tmpEnds = [], parts = [], cutNodes = new Set(), nEnds = new Map();
    const shapes = list.map(l => l[2].map(p => P(p[0], p[1]))), curved = OLD_ANGLES ? shapes : roundLines(shapes);
    for (let li = 0; li < list.length; li++) {
      const [k0, w0] = list[li], raw = curved[li];
      const k = k0 | 0, w = w0 > 1.5 && w0 < 25 ? w0 : DEF_W[k] || 5;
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
        // route qui passe SOUS un pont du parcours : ni coupée, ni raccordée (elle remontait jusqu'au tablier sur un énorme talus)
        if (route.br && route.br[nr.i] && !(par && nr.d < 6) && terrain.real && route.e[nr.i] - terrain.real.sample(p[0], p[1], false) > 3) return { ...nr, d: 99, cut: false };
        return { ...nr, cut: nr.d < CUT || par };
      });
      R.forEach((p, i) => { if (info[i].cut) cutNodes.add(nodeKey(p)); });
      for (const p of [R[0], R[R.length - 1]]) { const c = nodeKey(p); nEnds.set(c, (nEnds.get(c) || 0) + 1); }
      parts.push({ k, w, R, info });
    }
    this.nEnds = nEnds;   // bouts de tronçon par nœud de la carte (contrôle : tests/regression/routes-fiables.cjs)
    for (const { k, w, R, info } of parts) {
      // bout de tronçon à 12-24 m du parcours, à raccorder aussi : son carrefour a été effacé avec la route doublée,
      // ou il s'arrête seul en pointant vers le parcours
      const loose = (i, back) => {
        const p = R[i], q = R[back], f = info[i]; if (f.cut || f.d >= 24) return false;
        // jamais à travers le terre-plein d'un rond-point
        if (!OLD_CROSS && this.islands.some(o => [0.25, 0.5, 0.75, 1].some(t => Math.hypot(p[0] + (f.px - p[0]) * t - o.x, p[1] + (f.pz - p[1]) * t - o.z) < o.r * 0.75))) return false;
        const key = nodeKey(p); if (cutNodes.has(key)) return true;
        return nEnds.get(key) === 1 && ((f.px - p[0]) * (p[0] - q[0]) + (f.pz - p[1]) * (p[1] - q[1])) > 0.7 * f.d * Math.hypot(p[0] - q[0], p[1] - q[1]);
      };
      // du bout gardé i vers la route (sens dir) : le vrai tracé s'il rejoint la chaussée assez de travers, sinon tout droit
      const join = (i, dir) => {
        const way = [];
        for (let j = i + dir, d = info[i].d; j >= 0 && j < R.length && info[j].cut && info[j].d < d; j += dir) {
          const f = info[j]; d = f.d;
          if (d > this.half(f.i) + 0.5) { way.push(j); continue; }
          const dx = R[j][0] - R[i][0], dz = R[j][1] - R[i][1], h = route.head[f.i];
          if (Math.abs(dx * Math.sin(h) + dz * Math.cos(h)) > 0.8 * Math.hypot(dx, dz)) break;
          for (const q of way) this.level(R[q], info[q]);
          return [...way.map(q => R[q]), this.attach(f, R[way.length ? way[way.length - 1] : i], k)];
        }
        const e = this.attach(info[i + dir] || info[i], R[i], k), o = R[i - dir];
        if (OLD_ANGLES || !o) return [e];
        // raccord tout droit : la route tournait d'un coup vers le parcours ; elle y arrive maintenant en courbe
        const c = joinCurve(R[i], [R[i][0] - o[0], R[i][1] - o[1]], e).map(p => { const f = near(p[0], p[1]); if (f.d < 24) this.level(p, f); return p; });
        return c.some(p => p[2] <= e[2]) ? [e] : [...c, e];
      };
      // tronçons gardés, raccordés au bord de la chaussée là où ils rejoignent la route
      let run = null;
      const flush = (i) => {   // i : dernier point gardé si le tronçon rejoint la route
        if (!run) return;
        if (i >= 0) { run.ends.push({ ri: (info[i + 1] || info[i]).i, at: run.pts.length }); run.pts.push(...join(i, 1)); run.a1 = true; }
        let L = 0; for (let i = 1; i < run.pts.length; i++) L += Math.hypot(run.pts[i][0] - run.pts[i - 1][0], run.pts[i][1] - run.pts[i - 1][1]);
        // 11.21 : tronçon qui quitte la route et la rejoint un peu plus loin sans jamais s'en écarter (même route
        // dessinée une 2e fois quand la trace GPS coupe une épingle, dernier virage du Ventoux) : on l'efface
        const e0 = run.ends[0], e1 = run.ends[run.ends.length - 1];
        if (run.ends.length >= 2 && run.maxd < 30 && Math.abs(e1.ri - e0.ri) * route.step < 2 * L + 40) { run = null; return; }
        if (!OLD_NOEUDS) run.pts = this.resserre(run.pts, near);
        if (run.pts.length >= 2 && L > 6) { this.lines.push(run); for (const e of run.ends) tmpEnds.push({ ...e, line: run }); }
        run = null;
      };
      for (let i = 0; i < R.length; i++) {
        const inf = info[i];
        if (inf.cut) { flush(i - 1); continue; }
        if (!run) {
          run = { k, w, pts: [], ends: [], maxd: 0 };
          if (i > 0 ? info[i - 1].cut : loose(0, Math.min(2, R.length - 1))) { run.pts.push(...join(i, -1).reverse()); run.ends.push({ ri: (info[i - 1] || inf).i, at: 0 }); run.a0 = true; }
        }
        run.maxd = Math.max(run.maxd, inf.d);
        if (inf.d < 24) this.level(R[i], inf);
        run.pts.push(R[i]);
      }
      const e = R.length - 1;
      flush(run && loose(e, Math.max(0, e - 2)) ? e : -1);
    }
    if (!OLD_SIDE) this.grade(terrain);
    // 3) index des tronçons gardés (cases de 40 m) : distances pour les arbres, fenêtre d'affichage
    this.lines.forEach((l, li) => {
      for (let i = 0; i + 1 < l.pts.length; i++) {
        const [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1];
        const keys = new Set([[ax, az], [bx, bz], [(ax + bx) / 2, (az + bz) / 2]].map(([x, z]) => Math.floor(x / 40) * 100003 + Math.floor(z / 40)));
        for (const key of keys) { let a = this.grid.get(key); if (!a) this.grid.set(key, a = []); a.push(li, i); }
      }
    });
    if (!OLD_CROSS) {   // ouvertures de carrefour (carrefours.js)
      for (const l of this.lines) if (l.k <= 3) {
        l.m = [l.a0 ? mouth(this, l, 0) : null, l.a1 ? mouth(this, l, 1) : null];
        for (const m of l.m) if (m) this.mouths.push(m);
        l.rib = l.m[0] || l.m[1] ? trimmed(l) : null;
      }
      for (const m of this.mouths) for (const k of new Set([-16, 16].flatMap(u => [-16, 16].map(v => Math.floor((m.x + u) / 40) * 100003 + Math.floor((m.z + v) / 40))))) { let a = this.mouthAt.get(k); if (!a) this.mouthAt.set(k, a = []); a.push(m); }
      pairs(this.mouths); this.signs = placeSigns(this);
    }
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
  // route voisine d'une petite route de montagne (montagne.js) : sans marquage non plus
  gris(col) { grisMontagne(col); }
  petite(l, pts) {
    const M = this.route.mont; if (!M || l.w >= DEUX_VOIES) return false;   // une route voisine à deux voies garde ses lignes
    return l.mt ??= pts.some(p => this.terrain.fine.near(p[0], p[1], 1).some(i => M[i] > 0));
  }
  // demi-largeur de la chaussée (ou de la piste) du parcours au point i
  half(i) {
    const r = this.route, c = r.surf ? r.surf[i] : 0, w = r.surfW ? r.surfW[i] : 0;
    return c ? Math.max(w > 0.4 && w < 12 ? w : 0, TRACK_W[c] || 3) / 2 : w > 2 && w < 2 * ROAD_HALF ? w / 2 : ROAD_HALF;
  }
  // bout de la route voisine : un peu sur la chaussée du parcours (ligne de rive coupée) ; au bord pour un chemin
  mouth(i, k) { return this.half(i) - (k === 4 || k === 5 ? 0.05 : 0.4); }
  routeE(inf) { const r = this.route; return r.e[inf.i] + (r.e[Math.min(r.n - 1, inf.i + 1)] - r.e[inf.i]) * inf.t; }
  // entre le bord du parcours et le premier point gardé, il restait un seul trait de 12 à 24 m, qui passait au-dessus ou au-dessous du
  // sol et des autres routes : un point tous les 4 m au plus, comme ailleurs
  resserre(P, near) {
    const out = [P[0]];
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4.5);
      for (let q = 1; q < n; q++) { const p = [a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n], f = near(p[0], p[1]); if (f.d < 24) this.level(p, f); out.push(p); }
      out.push(b);
    }
    return out;
  }
  level(p, inf) { p[2] = inf.d; p[3] = this.routeE(inf); }   // distance au parcours et altitude de la chaussée en face
  // profil en long des routes voisines sur REACH m depuis chaque carrefour, en passant d'un tronçon au suivant :
  // point[4] = altitude de la chaussée, point[5] = poids (1 près du carrefour, 0 = posée sur le relief comme avant)
  grade(terrain) {
    const at = new Map();   // sommets partagés entre tronçons
    this.lines.forEach((l, li) => { l.lim = []; for (const i of [0, l.pts.length - 1]) { const k = nodeKey(l.pts[i]); let a = at.get(k); if (!a) at.set(k, a = []); a.push([li, i]); } });
    const queue = [];
    this.lines.forEach((l, li) => { if (l.a0) queue.push([li, 0, 0, l.pts[0][3] + 0.03]); if (l.a1) queue.push([li, l.pts.length - 1, 0, l.pts[l.pts.length - 1][3] + 0.03]); });
    // limites haute et basse imposées par chaque carrefour, avec le carrefour qui les impose
    for (let q = 0; q < queue.length; q++) {
      const [li, i0, d0, y] = queue[q], l = this.lines[li], P = l.pts;
      for (const dir of [1, -1]) {
        let d = d0;
        for (let i = i0; i >= 0 && i < P.length; i += dir) {
          if (i !== i0) d += Math.hypot(P[i][0] - P[i - dir][0], P[i][1] - P[i - dir][1]);
          else if (dir < 0) continue;
          if (d > REACH) break;
          const c = rise(d, l.k), m = l.lim[i] || (l.lim[i] = { d: Infinity, hi: Infinity, lo: -Infinity });
          let better = false;
          if (y + c < m.hi - 1e-3) { m.hi = y + c; m.hy = y; m.hd = d; better = true; }
          if (y - c > m.lo + 1e-3) { m.lo = y - c; m.ly = y; m.ld = d; better = true; }
          if (d < m.d) { m.d = d; better = true; }
          if (!better) break;
          if (i !== i0 && (i === 0 || i === P.length - 1)) for (const [lj, j] of at.get(nodeKey(P[i])) || []) if (lj !== li) queue.push([lj, j, d, y]);
        }
      }
    }
    for (const l of this.lines) {
      const P = l.pts, n = P.length; if (!l.lim.length) { delete l.lim; continue; }
      const Y = new Array(n);
      for (let i = 0; i < n; i++) {
        const m = l.lim[i]; if (!m) continue;
        const g = terrain.sample(P[i][0], P[i][1]).h + 0.16;
        // deux carrefours trop proches pour leur différence d'altitude : pente régulière de l'un à l'autre
        Y[i] = m.lo > m.hi ? (m.hy * m.ld + m.ly * m.hd) / (m.hd + m.ld || 1) : Math.min(m.hi, Math.max(m.lo, g));
      }
      for (let pass = 0; pass < 6; pass++) { const O = Y.slice(); for (let i = 1; i < n - 1; i++) if (O[i - 1] !== undefined && O[i] !== undefined && O[i + 1] !== undefined) Y[i] = (O[i - 1] + 2 * O[i] + O[i + 1]) / 4; }
      l.Y = Y;
    }
    if (!OLD_NOEUDS) this.accorde();
    for (const l of this.lines) {
      const P = l.pts, n = P.length, Y = l.Y; if (!Y) continue; delete l.Y;
      for (let i = 0; i < n; i++) if (Y[i] !== undefined) { P[i][4] = Y[i]; P[i][5] = 1 - smooth(REACH * 0.6, REACH * 0.95, l.lim[i].d); }
      delete l.lim;
      // cases de 20 m pour le terrassement (Terrain.sample)
      for (let i = 0; i + 1 < n; i++) {
        const a = P[i], b = P[i + 1]; if (!(a[5] > 0 || b[5] > 0) || a[4] === undefined || b[4] === undefined) continue;
        const M = l.w / 2 + 2.5 + 14, s = { a, b, hw: l.w / 2, part: !OLD_NOEUDS && (l.k === 4 || l.k === 5) ? 0.04 : 1 };   // part : un chemin ne creuse pas le sol sous la route goudronnée d'à côté
        for (let u = Math.floor((Math.min(a[0], b[0]) - M) / 20); u <= Math.floor((Math.max(a[0], b[0]) + M) / 20); u++)
          for (let v = Math.floor((Math.min(a[1], b[1]) - M) / 20); v <= Math.floor((Math.max(a[1], b[1]) + M) / 20); v++) { const k = u * 100003 + v; let c = this.bed.get(k); if (!c) this.bed.set(k, c = []); c.push(s); }
      }
    }
    this.nodes.clear();
    terrain.side = (x, z, h, d) => this.earthwork(x, z, h, d);
  }
  // deux routes voisines qui se croisent, se rejoignent ou se touchent avaient chacune leur hauteur : marches de 0,5 à 1,4 m entre deux
  // chaussées collées. Là où leurs bords se touchent, elles prennent la même ; l'écart est rattrapé en douceur de part et d'autre.
  // Plus de 2,5 m d'écart : pont ou route en contrebas, rien ne bouge. Un bout posé contre le parcours ne bouge pas non plus.
  accorde() {
    const C = 12, G = new Map(), key = (a, b) => a * 100003 + b, LL = this.lines.filter(l => l.Y && l.k <= 4);
    LL.forEach((l, li) => { for (let i = 0; i + 1 < l.pts.length; i++) {
      if (l.Y[i] === undefined || l.Y[i + 1] === undefined) continue;
      const a = l.pts[i], b = l.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / C)), vu = new Set();
      for (let q = 0; q <= n; q++) { const k = key(Math.floor((a[0] + (b[0] - a[0]) * q / n) / C), Math.floor((a[1] + (b[1] - a[1]) * q / n) / C)); if (!vu.has(k)) { vu.add(k); const c = G.get(k); c ? c.push(li, i) : G.set(k, [li, i]); } }
    } });
    // voisins de chaque point : [ligne, segment, t] des autres chaussées qui le touchent
    const V = LL.map((l, li) => l.pts.map((p, i) => {
      if (l.Y[i] === undefined) return null; const best = new Map(), ci = Math.floor(p[0] / C), cj = Math.floor(p[1] / C);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = G.get(key(ci + a, cj + b)); if (c) for (let q = 0; q < c.length; q += 2) {
        const lj = c[q], j = c[q + 1]; if (lj === li) continue; const o = LL[lj], A = o.pts[j], B = o.pts[j + 1], vx = B[0] - A[0], vz = B[1] - A[1], ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((p[0] - A[0]) * vx + (p[1] - A[1]) * vz) / ll)) : 0;
        const d = Math.hypot(p[0] - A[0] - vx * t, p[1] - A[1] - vz * t); if (d > (l.w + o.w) / 2 + 1) continue; const e = best.get(lj); if (!e || d < e[3]) best.set(lj, [lj, j, t, d]);
      } }
      return best.size ? [...best.values()] : null;
    }));
    for (let tour = 0; tour < 8; tour++) {
      const D = LL.map((l, li) => V[li].map((v, i) => {
        if (!v || l.pts[i][2] < 5) return 0; let s = 0, n = 0;
        for (const [lj, j, t] of v) { const Q = LL[lj].Y, y = Q[j] + (Q[j + 1] - Q[j]) * t; if (Math.abs(y - l.Y[i]) < 2.5) { s += y - l.Y[i]; n++; } }
        return n ? s / (n + 1) : 0;
      }));
      LL.forEach((l, li) => { const d = D[li]; for (let i = 0; i < d.length; i++) if (d[i]) l.Y[i] += d[i]; });
    }
    // raccord en long, lissé de part et d'autre des endroits accordés
    LL.forEach((l, li) => { const P = l.pts, fixe = V[li].map((v, i) => !!v || P[i][2] < 5); for (let p = 0; p < 12; p++) { const O = l.Y.slice(); for (let i = 1; i + 1 < P.length; i++) if (!fixe[i] && O[i - 1] !== undefined && O[i] !== undefined && O[i + 1] !== undefined) l.Y[i] = (O[i - 1] + 2 * O[i] + O[i + 1]) / 4; } });
  }
  // sol creusé ou remblayé autour des routes voisines raccordées ; h : relief, d : distance au parcours (qui garde sa plate-forme)
  earthwork(x, z, h, d) {
    const L = this.bed.get(Math.floor(x / 20) * 100003 + Math.floor(z / 20)); if (!L) return h;
    let sw = 0, sy = 0, top = 0;
    for (const { a, b, hw, part } of L) {
      const vx = b[0] - a[0], vz = b[1] - a[1], ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / ll)) : 0;
      const q = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t) - hw - 2.5; if (q > 14) continue;
      const y = a[4] + (b[4] - a[4]) * t - BED, w = (a[5] + (b[5] - a[5]) * t) * (1 - smooth(0, Math.min(14, Math.max(3, 2 * Math.abs(y - h))), q));
      if (w <= 0) continue;
      const k = part * w / (1 + Math.max(0, q + hw + 2.5) ** 2); sw += k; sy += k * y; if (w > top) top = w;
    }
    return sw ? h + (sy / sw - h) * top * smooth(3.6, 7, d) : h;
  }
  // hauteur de la chaussée voisine en (x, z) près d'un carrefour ; P : point de l'axe, nr : point du parcours en face
  lift(x, z, P, k, bias, y, nr) {
    const g = y(x, z) + bias, h0 = this.half(nr.i), yn = this.routeE(nr);
    if (!(P[5] > 0)) return nr.d < h0 + 1 ? yn + 0.09 : g;
    let yq = P[4] + bias; const dy = yn - P[3], yr = yn + 0.04 + bias;
    if (Math.abs(dy) < 2) yq += dy * (1 - smooth(h0, h0 + 8, nr.d));
    if (Math.abs(yq - yr) < 2) yq += (yr - yq) * (1 - smooth(h0 + 1.2, h0 + 4.5, nr.d));
    yq += 0.045 * (1 - smooth(h0, h0 + 2, nr.d));
    return Math.max(g + (yq - g) * P[5], nr.d > h0 ? g - 0.14 : -1e9);
  }
  // point de raccord : sur le bord de la chaussée du parcours, en face du bout du tronçon
  attach(inf, toward, k) {
    const nx = toward[0] - inf.px, nz = toward[1] - inf.pz, l = Math.hypot(nx, nz);
    const H = this.mouth(inf.i, k), e = this.routeE(inf);
    if (l < 0.01) return [inf.px, inf.pz, 0, e];
    return [inf.px + nx / l * H, inf.pz + nz / l * H, H, e];
  }
  // axe : distance du point à l'axe du parcours, donnée si l'on veut aussi compter l'évasement des raccords simples (sans
  // ouverture de carrefour) et les bords fondus des pistes, tels que ribbon les dessine
  clearance(x, z, axe) {
    const tout = axe !== undefined && !OLD_SIDE, ev = tout && axe < 14 ? 2.2 * (1 - Math.min(1, Math.max(0, axe - ROAD_HALF) / 5)) ** 2 : 0;
    const ci = Math.floor(x / 40), cj = Math.floor(z / 40); let best = Infinity;
    for (let a = ci - 1; a <= ci + 1; a++) for (let c = cj - 1; c <= cj + 1; c++) {
      const L = this.grid.get(a * 100003 + c); if (!L) continue;
      for (let q = 0; q < L.length; q += 2) {
        const l = this.lines[L[q]], i = L[q + 1], [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1];
        const vx = bx - ax, vz = bz - az, ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / ll)) : 0;
        const d = Math.hypot(x - ax - vx * t, z - az - vz * t) - l.w / 2 - (!tout ? 0 : l.k === 4 || l.k === 5 ? l.w * 0.125 : l.m && (l.m[0] || l.m[1]) ? 0 : ev);
        if (d < best) best = d;
      }
    }
    const near = this.mouthAt.get(ci * 100003 + cj); if (near) for (const m of near) if (Math.abs(x - m.x) < 16 && Math.abs(z - m.z) < 16) {   // angles arrondis des carrefours
      const v = m.near(x, z).d - m.H; if (v < 0 || v >= m.r + 3) continue;
      let u = Infinity; for (const q of m.rows) u = Math.min(u, Math.hypot(x - q.p[0], z - q.p[1])); u -= m.hw;
      if (u < m.r) best = Math.min(best, m.r - Math.hypot(Math.max(0, m.r - u), m.r - v));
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
  // fin : heure limite ; les anciennes routes restent affichées pendant que les nouvelles se préparent sur plusieurs images
  update(x, z, fin = 0) {
    if (!ACTIVE || ACTIVE !== this) return;
    const d = Math.hypot(x - this.cx, z - this.cz);
    if (d >= this.R * 0.25 && (!this.job || d > this.R * 0.5)) {
      const loin = d > this.R * 0.5; this.cx = x; this.cz = z; this.job = this.tracer(x, z);
      if (!fin || !this.group || loin) { dUnBloc(this.job); this.job = null; return; }
    }
    if (this.job && avance(this.job, fin || Infinity)) this.job = null;
  }
  *tracer(x, z) {
    if (this.nodes.size > 150000) this.nodes.clear();
    const T = this.terrain, R = this.R, R2 = (R + 60) ** 2;
    const buf = { big: [], small: [], gravel: [], dirt: [], grass: [], curb: [], verge: [], paint: [] };
    const y = OLD_SIDE ? (px, pz) => T.sample(px, pz).h + 0.16 : (px, pz) => this.ground(px, pz) + 0.16;
    for (const l of this.lines) {
      // partie du tronçon dans la fenêtre
      let seg = []; const todo = [];
      const emit = () => { if (seg.length >= 2) todo.push([densify(seg, OLD_SIDE ? 4 : 2), l]); seg = []; };
      for (const p of l.rib || l.pts) { if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < R2) seg.push(p); else emit(); }
      emit();
      for (const [p, l] of todo) yield* this.ribbon(p, l, buf, y);
    }
    for (const m of this.mouths) if ((m.x - x) ** 2 + (m.z - z) ** 2 < R2) { yield; drawMouth(this, m, buf, y); }
    yield;
    for (const r of this.islands) if (Math.hypot(r.x - x, r.z - z) < R) this.island(r, buf, y);
    const g = new THREE.Group();
    for (const k in buf) {
      if (!buf[k].length) continue;
      yield; const geo = yield* merge(buf[k]); const m = new THREE.Mesh(geo, k === 'verge' ? this.groundMat : this.mats[k]); m.receiveShadow = true;
      if (k === 'curb') m.castShadow = true;
      g.add(m);
    }
    yield; if (this.signs.length) drawSigns(this, x, z, g, y);
    if (this.group) { this.scene.remove(this.group); this.group.traverse(o => { if (!o.userData.keep) o.geometry?.dispose(); else o.dispose(); }); }
    this.group = g; this.scene.add(g);
  }
  *ribbon(pts, l, buf, y) {
    const n = pts.length, hw = l.w / 2, pos = [], uv = [], idx = [], col = [];
    const soft = l.k === 4 || l.k === 5;          // pistes et chemins : bords fondus dans le sol
    const bias = l.k === 0 || l.k === 6 ? 0.02 : l.k <= 3 ? 0.01 : 0;   // pas de scintillement entre deux routes qui se croisent
    // 11.26 (Patrick, Toulon : « route non raccordée et dans le vide ») : la chaussée voisine est posée sur le relief
    // calculé, un peu plus fin que le maillage du sol dessiné ; là où le maillage passe dessous, elle flottait comme une
    // plaque. Un talus de chaque côté (bord qui plonge de 0,7 m dans le sol) ferme ce vide.
    // 11.68 (Patrick, Alpe d'Huez : route en morceaux derrière le virage) : dans une pente, le sol dessiné traversait la
    // chaussée entre ses deux bords. Elle suit maintenant les triangles du sol, avec des points tous les 2 m et en travers.
    const across = OLD_SIDE ? (soft ? [[1.25, 0], [0.7, 1], [-0.7, 1], [-1.25, 0]] : [[1, 1], [-1, 1]])
      : soft ? [[1.25, 0], [0.7, 1], [0, 1], [-0.7, 1], [-1.25, 0]] : OLD_CROSS || !this.colAt ? [[1.14, 1, -0.7], [1, 1], [0.5, 1], [0, 1], [-0.5, 1], [-1, 1], [-1.14, 1, -0.7]] : [[1, 1], [0.5, 1], [0, 1], [-0.5, 1], [-1, 1]];
    const banks = !soft && !OLD_CROSS && this.colAt ? [[], []] : null;   // bas-côtés en herbe ou en terre (carrefours.js)
    const m = across.length;
    let s = 0;
    for (let i = 0; i < n; i++) {
      if (i % 12 === 0) yield;
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], y(pts[i][0], pts[i][1]) - y(pts[i - 1][0], pts[i - 1][1]));   // longueur en pente : texture non étirée
      const px = -dz, pz = dx, P = pts[i], cx = P[0], cz = P[1];
      // près du parcours : la chaussée voisine rejoint le niveau de la route (au-dessus de l'accotement, sous l'enrobé)
      const dR = P[2], wR = dR === undefined ? 0 : 1 - Math.min(1, Math.max(0, (dR - 5) / 9)), yR = P[3] + 0.03;
      const v = s / (soft ? hw * 4 : 12);
      // évasement au carrefour, comme les rayons de bordure d'un vrai croisement
      const flare = (d) => OLD_SIDE || soft || !(d < 14) ? hw : hw + 2.2 * (1 - Math.min(1, Math.max(0, d - ROAD_HALF) / 5)) ** 2, hc = flare(dR);
      let edge = 0;
      // dans une épingle, la chaussée du parcours s'éloigne vite d'un côté : ce bord s'évase moins (pas d'aileron)
      const side = (g) => hc > hw ? Math.min(hc, flare(this.near(cx + px * hc * g, cz + pz * hc * g).d)) : hc, hL = side(1), hR = side(-1);
      for (const [f, al, drop] of across) {
        const hq = f > 0 ? hL : hR;
        const fe = drop ? Math.sign(f) : f; let x = cx + px * hq * fe, z = cz + pz * hq * fe, nr = null;
        if (!OLD_SIDE && P[5] > 0 && dR < 14) {   // la bouche du carrefour épouse le bord du parcours, même quand la route arrive en biais
          nr = this.near(x, z);
          const c0 = this.near(cx, cz), nx = (cx - c0.px) / (c0.d || 1), nz = (cz - c0.pz) / (c0.d || 1), H = this.mouth(nr.i, l.k), sd = (x - nr.px) * nx + (z - nr.pz) * nz;
          if (c0.d > 0.5 && Math.abs(nr.i - c0.i) < 6 && (sd < H || (dR < ROAD_HALF && (i === 0 || i === n - 1)))) { x = nr.px + nx * H; z = nr.pz + nz * H; nr.d = H; }
        }
        // chaque bord suit le relief (pente en travers comprise)
        let yy = y(x, z) + bias;
        if (OLD_SIDE) { if (wR > 0) yy = yy * (1 - wR) + yR * wR; }
        else if (P[5] > 0) {
          let yq = P[4] + bias;
          if (nr) {   // au carrefour, chaque bord est à la hauteur de la chaussée juste en face (parcours en pente)
            const dy = this.routeE(nr) - P[3], h0 = this.half(nr.i);
            if (Math.abs(dy) < 2) yq += dy * (1 - smooth(h0, h0 + 8, nr.d));
            const yr = this.routeE(nr) + 0.04 + bias;   // par-dessus l'accotement
            if (Math.abs(yq - yr) < 2) yq += (yr - yq) * (1 - smooth(h0 + 1.2, h0 + 4.5, nr.d));
            if (!soft) yq += 0.045 * (1 - smooth(h0, h0 + 2, nr.d));   // par-dessus la ligne de rive, interrompue au carrefour
          }
          yy = Math.max(yy + (yq - yy) * P[5], yy - 0.14);   // jamais sous le sol
        }
        if (drop) {   // pied du talus : un peu plus loin que le bord, enfoncé dans le sol
          const out = OLD_SIDE ? hw * f + Math.sign(f) * 0.25 - hq * fe : (hw * 0.14 + 0.25) * Math.sign(f), xo = x + px * out, zo = z + pz * out;
          pos.push(xo, yy + (P[5] > 0 ? 2 * drop : drop), zo); uv.push(Math.min(1, Math.max(0, (1 - f) / 2)), v); col.push(1, 1, 1, al); edge++; continue;
        }
        pos.push(x, yy, z); uv.push(Math.min(1, Math.max(0, (1 - f) / 2)), v); col.push(1, 1, 1, al);
        if (banks && (f === 1 || f === -1)) banks[f > 0 ? 0 : 1].push([x, yy, z]);
      }
      if (i < n - 1) for (let c = 0; c < m - 1; c++) { const q = i * m + c; idx.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); }
    }
    if (banks) { verge(banks[0], 1, this, y, buf); verge(banks[1], -1, this, y, buf); }
    // bouts arrondis : deux tronçons qui se suivent en tournant laissaient un coin d'herbe dans la chaussée
    if (!soft && !OLD_SIDE) for (const [e, q] of [[0, 1], [n - 1, n - 2]]) {
      const P = pts[e], Q = pts[q]; if ((P[2] !== undefined && P[2] < 5) || (l.rib && ((l.m[0] && P === l.rib[0]) || (l.m[1] && P === l.rib[l.rib.length - 1])))) continue;   // raccord au parcours : déjà posé contre la route
      const a0 = Math.atan2(P[1] - Q[1], P[0] - Q[0]), base = pos.length / 3, K = 10;
      const put = (x, z, u, v) => { const g = y(x, z) + bias; pos.push(x, (P[5] > 0 ? Math.max(g + (P[4] + bias - g) * P[5], g - 0.14) : g) - 0.012, z); uv.push(u, v); col.push(1, 1, 1, 1); };
      put(P[0], P[1], 0.3, 0);
      for (const r of [0.5, 1]) for (let k = 0; k <= K; k++) { const a = a0 - Math.PI / 2 + Math.PI * k / K; put(P[0] + Math.cos(a) * hw * r, P[1] + Math.sin(a) * hw * r, 0.3 + 0.1 * r * Math.sin(a), r * 0.15 * Math.cos(a)); }
      const A = base + 1, B = A + K + 1;
      for (let k = 0; k < K; k++) idx.push(base, A + k + 1, A + k, A + k, A + k + 1, B + k, B + k, A + k + 1, B + k + 1);
    }
    const key = l.k === 5 ? 'dirt' : l.k === 4 ? 'gravel' : !this.route.worn && (l.k === 0 || l.k === 6 || l.w >= 5.5) && !this.petite(l, pts) ? 'big' : 'small';
    if (key === 'small' && this.petite(l, pts)) grisMontagne(col);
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
      if (a[4] !== undefined && b[4] !== undefined) { p[4] = a[4] + (b[4] - a[4]) * t; p[5] = a[5] + (b[5] - a[5]) * t; }
      out.push(p);
    }
    out.push(b);
  }
  return out;
}
function* merge(parts) {
  let nv = 0, ni = 0; for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni), hasCol = parts.every(p => p.col), col = hasCol ? new Float32Array(nv * 4) : null;
  let ov = 0, oi = 0;
  for (const p of parts) { pos.set(p.pos, ov * 3); uv.set(p.uv, ov * 2); if (hasCol) col.set(p.col, ov * 4); for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov; ov += p.pos.length / 3; oi += p.idx.length; }
  const g = new THREE.BufferGeometry();
  if (hasCol) g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  yield; g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
