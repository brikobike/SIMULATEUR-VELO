// Trottoirs des villes et villages traversés (13.17, Patrick : « des passants sur les trottoirs », puis « du mobilier urbain »).
// Il n'y en avait pas : bordure et dalles posées contre la chaussée, seulement dans un vrai bourg (même règle que les lampadaires)
// et seulement là où il y a la place : jamais sur une route voisine, un autre passage du parcours, un pont, ni dans une maison.
// Construits par morceaux de 150 m : trois dessins au plus par morceau (dalles, mobilier, vitres), rien au loin.
import * as THREE from 'three';
import { axe, ROAD_HALF } from './road.js';
import { sideRoadClear, snowy } from './roads.js';
import { lampTowns } from './nightlights.js';
import { auMaroc } from './region.js';
import { inChurch } from './churches.js';
import { inSight } from './sights.js';
import { rng } from './textures.js';
import { meubler, vitres } from './mobilier.js';
import { dUnBloc, avance } from './etale.js';

export const HAUT = 0.16;                       // m au-dessus de l'axe (la chaussée est à 0,06)
const LARGE = 2.6, FACADE = 6.5, MINI = 1.1, N = 30;          // largeur voulue, largeur mini, points par morceau (150 m)
const VIEUX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldtrottoirs');   // essai : comme avant
const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

function dalles() {   // 2 m × 2 m : dalles de béton gris clair, joints, taches
  const c = document.createElement('canvas'), S = c.width = c.height = 512, g = c.getContext('2d'), r = rng(31);
  g.fillStyle = '#6f6c66'; g.fillRect(0, 0, S, S);
  for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { const v = 146 + r() * 22; g.fillStyle = `rgb(${v + 3},${v},${v - 7})`; g.fillRect(i * 128 + (j % 2) * 64 + 1.5, j * 128 + 1.5, 125, 125); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,38,34' : '225,222,214'},${r() * 0.16})`; g.fillRect(r() * S, r() * S, 1 + r() * 2.5, 1 + r() * 2.5); }
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(60,56,50,${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * S, r() * S, 10 + r() * 50, 8 + r() * 30, r() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Trottoirs {
  constructor(scene) { this.scene = scene; this.live = new Map(); this.meubles = new Map(); this.route = null; }
  mats() {
    if (this.M) return this.M;
    const sol = new THREE.MeshStandardMaterial({ map: dalles(), vertexColors: true, roughness: 0.92 }); snowy(sol, 'grass');
    return this.M = { sol, meuble: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), vitre: vitres(), blanc: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }) };
  }
  clear() { this.encours = null; this.pcs = new Map(); for (const g of this.live.values()) this.drop(g); this.live.clear(); this.meubles.clear(); }
  drop(g) { if (!g) return; this.scene.remove(g); g.traverse(o => o.geometry?.dispose()); }
  // towns : villes et villages (panneaux) pour l'importance ; à appeler avant de dessiner la route et le sol (bornes, herbes, vitrines)
  setRoute(route, terrain, on = true, road = null) {
    this.road = road; this.ov = null;
    this.clear(); this.route = route; this.terrain = terrain; this.brut = new Map(); this.fin = new Map(); this.bat = new Map(); this.nb = new Map(); route.trottoirs = null;
    this.coeur = []; this.zones = on && terrain.real?.bcell ? lampTowns(route, terrain, true) : []; this.maroc = auMaroc(route.lat0, route.lon0); if (on && terrain.real?.bcell && !this.maroc && !VIEUX) this.zones.push(...this.villes()); if (!this.zones.length) return;
    const L = this.zones; this.imp = new Map(); for (const p of route.places || []) if (p.typ === 0) this.imp.set(p.s, p.imp); for (const z of L) { z.imp = this.imp.get(z.s) || 3; z.nu = this.maroc && z.imp > 1; } L.sort((a, b) => a.nu - b.nu);
    // abribus : grandes villes seulement (Patrick, 2026-12-30). La note de la carte ne suffit pas (Saint-Florent, 1 600 habitants, a la même que Bastia) :
    // on compte les bâtiments à 1 200 m à la ronde (Bastia 1 000 à 1 700 ; Bourg-d'Oisans, Saint-Florent, l'Alpe d'Huez 300 à 850)
    for (const z of L) { const i = Math.max(0, Math.min(route.n - 1, Math.round(z.s / route.step))); z.grande = terrain.real.builtAround(route.x[i], route.z[i], 1200).big >= 1000; }
    route.trottoirs = this;
  }
  // plein centre des grandes villes : les noms de la carte sont ceux des quartiers, et le cœur de la ville peut tomber entre deux (Toulon,
  // 2,7 km sans un seul trottoir entre « la Rode » et « Saint-Roch »). Tissu serré = au moins 400 bâtiments à 400 m à la ronde.
  villes() {
    const r = this.route, L = r.n * r.step, P = 100, out = []; let c = null;
    for (let s = 0; s <= L; s += P) {
      const i = Math.min(r.n - 1, Math.round(s / r.step)); if (this.terrain.real.builtAround(r.x[i], r.z[i], 400).big >= 400) { this.coeur.push([r.x[i], r.z[i]]); if (c) c.b = s + P / 2; else out.push(c = { s, name: '', a: s - P / 2, b: s + P / 2, ville: true }); } else c = null;
    }
    return out;
  }
  // sol minéral au pied des immeubles (terrain.js, groundcover.js) : points du plein centre proches de la case
  coeurs(x, z, m) { return this.coeur.filter(p => Math.abs(p[0] - x) < m + 160 && Math.abs(p[1] - z) < m + 160); }
  mineral(P, x, z) { return P.some(p => Math.hypot(p[0] - x, p[1] - z) < 120); }
  dense(s) { for (const z of this.zones) if (z.ville && s > z.a && s < z.b) return true; return false; }
  // aller-retour : le retour, posé sur l'aller, n'est pas dessiné (Road.overlap) ; ses trottoirs sont ceux de l'aller
  double(i) { this.ov ||= this.road?.overlap() || []; return this.ov[i] || 0; }
  zone(s) { for (const z of this.zones) if (s > z.a && s < z.b) return z; return null; }
  // bourg du Maroc (Patrick, 2026-12-30) : pas de trottoir, de mobilier ni de passage clouté ; seulement un bas-côté en terre où marchent les passants
  nu(s) { return !!this.maroc && !!this.zone(s)?.nu; }
  demi(i) { const r = this.route, w = r.surf ? r.surfW[i] : 0; return w > 2 && w < 2 * ROAD_HALF ? w / 2 : ROAD_HALF; }   // demi-chaussée (road.js)
  maisons(x, z, m = 4) {
    const out = []; for (let i = Math.floor((x - 60) / 160); i <= Math.floor((x + 60) / 160); i++) for (let j = Math.floor((z - 60) / 160); j <= Math.floor((z + 60) / 160); j++) {
      const k = i + ',' + j; let B = this.bat.get(k);
      if (!B) this.bat.set(k, B = this.terrain.real.buildingsIn((i + 0.5) * 160, (j + 0.5) * 160).map(b => { const X = b.pts.map(p => p[0]), Z = b.pts.map(p => p[1]); return { P: b.pts, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; }));
      for (const b of B) if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) out.push(b.P);
    } return out;
  }
  // entouré de maisons ? (au moins 6 à moins de 90 m, par tranches de 50 m) : pas de trottoir dans les bois entre deux hameaux
  bati(i) {
    const k = Math.floor(i / 10), un = (k) => { let n = this.nb.get(k); if (n !== undefined) return n; n = 0; const r = this.route, j = Math.max(0, Math.min(r.n - 1, k * 10 + 5)), x = r.x[j], z = r.z[j];
      for (let a = Math.floor((x - 95) / 160); a <= Math.floor((x + 95) / 160); a++) for (let b = Math.floor((z - 95) / 160); b <= Math.floor((z + 95) / 160); b++) for (const o of this.terrain.real.buildingsIn((a + 0.5) * 160, (b + 0.5) * 160)) { const p = o.pts[0]; if (Math.hypot(p[0] - x, p[1] - z) < 90) n++; }
      this.nb.set(k, n); return n; };
    return un(k) >= 6 || (Math.max(un(k - 1), un(k - 2)) >= 6 && Math.max(un(k + 1), un(k + 2)) >= 6);
  }
  dansMaison(x, z) { return this.maisons(x, z).some(P => inPoly(P, x, z)); }
  // largeur possible au point i du côté sd (1 = droite) ; -1 : coupé par une rue voisine (les passants la traversent), 0 : pas la place
  possible(i, sd) {
    const r = this.route; if (i < 2 || i > r.n - 3 || this.double(i) || !this.zone(i * r.step) || !this.bati(i) || (r.surf && r.surf[i]) || (r.clip && !Number.isNaN(r.clip[i]))) return 0;   // demi-tour : rond-point
    for (let k = -2; k <= 2; k++) if (r.br && r.br[i + k]) return 0;
    let v = r.head[i + 2] - r.head[i - 2]; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; if (Math.abs(v) > 1.5) return 0;   // épingle
    const H = this.demi(i), px = -Math.cos(r.head[i]) * sd, pz = Math.sin(r.head[i]) * sd, x0 = r.x[i], z0 = r.z[i];
    // autre passage du parcours (aller-retour décalé, lacet, carrefour)
    const near = this.terrain.fine.near(x0, z0, 1).filter(j => Math.abs(j - i) > 3 && j < r.n - 1 && !(this.double(j) && Math.abs(this.double(j) - 1 - i) < 6));
    const autre = (x, z) => { for (const j of near) { const ax = r.x[j], az = r.z[j], ux = r.x[j + 1] - ax, uz = r.z[j + 1] - az, k = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(x - ax - ux * k, z - az - uz * k) < ROAD_HALF + 0.05) return true; } return false; };
    const nu = this.nu(i * r.step), dense = this.dense(i * r.step), M = this.maisons(x0, z0, dense ? H + FACADE + 0.5 : 4); let w = 0, rue = false;
    const max = dense ? FACADE : LARGE; let mur = false;   // en pleine ville, le trottoir va jusqu'aux façades proches
    for (let q = 0.1; q <= max + 0.01; q += 0.25) {
      const x = x0 + px * (H + q), z = z0 + pz * (H + q);
      if (M.some(P => inPoly(P, x, z))) { mur = true; break; }
      if ( autre(x, z) || inChurch(x, z) || inSight(x, z)) break; if (nu && Math.abs(this.terrain.sample(x, z).h - r.e[i]) > 0.9) break;   // bas-côté praticable
      if (sideRoadClear(x, z, H + q) < 0.25) { rue = true; break; }
      w = q;
    }
    if (!mur && w > LARGE) w = LARGE;
    // angle de maison entre deux points du parcours
    for (const P of M) for (const [x, z] of P) { const dx = x - x0, dz = z - z0, av = dx * -pz * sd + dz * px * sd; if (Math.abs(av) > 5.2) continue; const lat = dx * px + dz * pz - H; if (lat > 0 && lat - 0.05 < w) w = lat - 0.05; }
    return w < MINI ? (rue ? -1 : 0) : w;
  }
  brute(i, sd) { const k = i * 2 + (sd > 0); let w = this.brut.get(k); if (w === undefined) this.brut.set(k, w = this.possible(i, sd)); return w; }
  // largeur dessinée (0 = pas de trottoir) : la plus petite des voisines, et jamais un bout de moins de 25 m
  largeur(i, sd) {
    if (i < 0 || i >= this.route.n) return 0; const k = i * 2 + (sd > 0); let w = this.fin.get(k); if (w !== undefined) return w;
    w = Math.min(this.brute(i - 1, sd), this.brute(i, sd), this.brute(i + 1, sd));
    if (w > 0) { let a = 0, b = 0; while (a < 6 && Math.min(this.brute(i - a - 1, sd), this.brute(i - a - 2, sd)) > 0) a++; while (b < 6 && Math.min(this.brute(i + b + 1, sd), this.brute(i + b + 2, sd)) > 0) b++; if (a + b < 5) w = 0; }
    this.fin.set(k, w = Math.max(0, w)); return w;
  }
  large(s, sd) { const f = s / this.route.step, i = Math.floor(f), a = this.largeur(i, sd), b = this.largeur(i + 1, sd); return a && b ? a + (b - a) * (f - i) : 0; }
  // la coupure entre s et s2 n'est-elle qu'une rue à traverser ?
  rueSeule(s, s2, sd) { const p = this.route.step; for (let i = Math.floor(Math.min(s, s2) / p); i <= Math.ceil(Math.max(s, s2) / p); i++) if (this.brute(i, sd) === 0) return false; return true; }
  // hauteur du trottoir en (x, z), ou null ; marge : m de chaque côté
  sol(x, z, marge = 0) {
    const r = this.route; let b = 100, bi = -1; for (const i of this.terrain.fine.near(x, z, 1)) { if (this.double(i)) continue; const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < b) { b = d; bi = i; } } if (bi < 0) return null;
    const h = r.head[bi], dx = x - r.x[bi], dz = z - r.z[bi], av = dx * Math.sin(h) + dz * Math.cos(h), lat = -dx * Math.cos(h) + dz * Math.sin(h), s = bi * r.step + av, w = this.large(s, lat > 0 ? 1 : -1);
    if (!w || this.nu(s) || Math.abs(lat) < this.demi(bi) - marge || Math.abs(lat) > this.demi(bi) + w + marge) return null;
    const j = Math.max(0, Math.min(r.n - 2, Math.floor(s / r.step))), t = s / r.step - j; return r.e[j] + (r.e[j + 1] - r.e[j]) * t + HAUT;
  }
  // ---------- passages cloutés (13.18, Patrick : « des passages cloutés dans les centres-villes ») ----------
  // un au plus par morceau de 150 m, en ligne droite, là où il y a un trottoir des deux côtés ; toujours au même endroit
  passage(c) {
    let P = this.pcs.get(c); if (P !== undefined) return P; const r = this.route, L = N * r.step, z = this.zone((c + 0.5) * L), H = (k) => { const v = Math.sin((c + 1) * 12.9898 + k * 78.233 + r.lat0 * 1000) * 43758.5453; return v - Math.floor(v); }; P = null;
    if (z && !z.nu && H(0) < ({ 1: 0.8, 2: 0.55, 3: 0.3 }[z.imp] || 0)) for (let k = 1; k < 9 && !P; k++) {
      const s = c * L + 14 + H(k) * (L - 28), i = Math.floor(s / r.step); if (i < 4 || i > r.n - 6) continue;
      let v = r.head[i + 3] - r.head[i - 2]; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; if (Math.abs(v) > 0.22) continue;
      if (Math.abs(s / 32 - Math.round(s / 32)) * 32 < 3.2 || (this.obstacles || []).some(q => Math.abs(q - s) < 5) || (this.carrefours || []).some(q => Math.abs(q.s - s) < q.d + 3)) continue;
      let ok = true; for (const d of [-7.5, -2.5, 0, 2.5, 7.5]) if (!(this.large(s + d, 1) > 1.3 && this.large(s + d, -1) > 1.3)) ok = false; if (ok) P = { s };
    }
    this.pcs.set(c, P); return P;
  }
  pcPres(s, d) { const c = Math.floor(s / (N * this.route.step)); for (const k of [c, c - 1, c + 1]) { const p = this.passage(k); if (p && Math.abs(p.s - s) < d) return p; } return null; }
  // trottoir abaissé devant le passage : m à retirer, à l'écart l du bord de la chaussée
  creux(s, l, w) { const p = this.pcs.get(Math.floor(s / (N * this.route.step))); if (!p) return 0; const d = Math.abs(p.s - s); return d > 2.8 ? 0 : 0.075 * Math.min(1, (2.8 - d) / 0.7) * Math.max(0, Math.min(1, 1 - (l - 0.16) / Math.max(0.5, w - 0.16))); }
  *meublesPeu(c) { let L = this.meubles.get(c); if (!L) { L = yield* meubler(this, c, N); this.meubles.set(c, L); } return L; }
  faits(c) { return this.meubles.get(c) || []; }
  meublesDe(c) { return this.meubles.get(c) || dUnBloc(this.meublesPeu(c)); }

  morceau(c) { return dUnBloc(this.fabrique(c)); }
  // par petites étapes (yield), étalées sur plusieurs images : jamais d'à-coup en roulant
  *fabrique(c) {
    const r = this.route, i0 = c * N, i1 = Math.min(r.n - 1, i0 + N); let any = false; for (let i = i0; i <= i1 && !any; i++) { yield; const t = !this.nu(i * r.step); any = this.largeur(i, 1) > 0 && t; yield; any = (this.largeur(i, -1) > 0 && t) || any; }
    if (!any) { if (this.maroc) for (let i = i0; i <= i1; i++) if (this.largeur(i, 1) || this.largeur(i, -1)) { this.meubles.set(c, []); break; } return null; } for (let i = i0; i <= i1; i++) { this.largeur(i, 1); yield; this.largeur(i, -1); yield; }
    const pc = this.passage(c), C = axe(r, i0, i1); if (pc) this.noeuds(C, pc.s); const pos = [], nor = [], uv = [], col = [];
    const quad = (a, b, c, d, n, U, k) => { for (const [p, u] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) { pos.push(...p); nor.push(...n); uv.push(...U[u]); col.push(k, k, k * 0.98); } };
    for (const sd of [1, -1]) for (let k = 0; k < C.length - 1; k++) {
      if (k % 8 === 7) yield;
      const A = C[k], B = C[k + 1], f = (q) => { if (this.nu(q[5])) return 0; const i = Math.floor(q[5] / r.step + 1e-6), t = q[5] / r.step - i, a = this.largeur(i, sd), b = t > 1e-4 ? this.largeur(i + 1, sd) : a; return a && b ? a + (b - a) * t : 0; };
      const wa = f(A), wb = f(B); if (!wa || !wb) continue;
      const ha = this.demi(A[6]), hb = this.demi(B[6]), P = (q, l, y) => [q[0] + q[3] * sd * l, q[2] + y, q[1] + q[4] * sd * l], bout = (n) => { const q = C[n]; return !q || !f(q); };
      // abaissé à chaque bout (passage de rue)
      const ya = bout(k - 1) && k > 0 ? 0.075 : HAUT, yb = bout(k + 2) && k + 2 < C.length ? 0.075 : HAUT, da = this.creux(A[5], 0, wa), db = this.creux(B[5], 0, wb), nx = -A[3] * sd, nz = -A[4] * sd, up = [0, 1, 0], cr = 0.16, s0 = A[5], s1 = B[5];
      const F = (a, b, c, d, n, U, v) => sd < 0 ? quad(a, d, c, b, n, [U[0], U[3], U[2], U[1]], v) : quad(a, b, c, d, n, U, v);
      const bande = (l0a, l0b, l1a, l1b, v, c0a, c0b, c1a, c1b) => F(P(A, l0a, ya - c0a), P(A, l1a, ya - c1a), P(B, l1b, yb - c1b), P(B, l0b, yb - c0b), up, [[l0a / 2, s0 / 2], [l1a / 2, s0 / 2], [l1b / 2, s1 / 2], [l0b / 2, s1 / 2]], v);
      bande(ha, hb, ha + cr, hb + cr, 1.22, da, db, da, db); bande(ha + cr, hb + cr, ha + wa, hb + wb, 1, da, db, 0, 0);
      F(P(A, ha, -0.1), P(A, ha, ya - da), P(B, hb, yb - db), P(B, hb, -0.1), [nx, 0, nz], [[0, s0 / 2], [0.1, s0 / 2], [0.1, s1 / 2], [0, s1 / 2]], 1.1);
      F(P(A, ha + wa, ya), P(A, ha + wa, -0.8), P(B, hb + wb, -0.8), P(B, hb + wb, yb), [-nx, 0, -nz], [[0, s0 / 2], [0.4, s0 / 2], [0.4, s1 / 2], [0, s1 / 2]], 0.85);
      for (const [q, y, sens, w, h] of [[A, ya, -1, wa, ha], [B, yb, 1, wb, hb]]) if ((sens < 0 ? k > 0 && bout(k - 1) : k + 2 < C.length && bout(k + 2))) { const n = [q[4] * sens, 0, -q[3] * sens], a = P(q, h, -0.8), b = P(q, h + w, -0.8), c1 = P(q, h + w, y), d = P(q, h, y), T = [[0, 0], [w / 2, 0], [w / 2, 0.4], [0, 0.4]]; (sens * sd < 0) ? quad(a, b, c1, d, n, T, 0.9) : quad(a, d, c1, b, n, [T[0], T[3], T[2], T[1]], 0.9); }
    }
    const G = new THREE.Group(), M = this.mats(), geo = (p, n, u, c) => { const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), k); g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); if (u) g.setAttribute('uv', f(u, 2)); if (c) g.setAttribute('color', f(c, 3)); return g; };
    if (pos.length) { const m = new THREE.Mesh(geo(pos, nor, uv, col), M.sol); m.receiveShadow = true; m.name = 'trottoir'; G.add(m); }
    if (pc) { const m = new THREE.Mesh(this.zebre(C, pc.s), M.blanc); m.receiveShadow = true; m.name = 'passage clouté'; G.add(m); }
    yield; const L = yield* this.meublesPeu(c), tas = () => ({ p: null, n: null, c: null, k: 0 }), V = tas(), W = tas();
    for (const [k, D] of [['geo', V], ['verre', W]]) { let n = 0; for (const o of L) if (o[k]) n += o[k].attributes.position.count * 3; if (n) { D.p = new Float32Array(n); D.n = new Float32Array(n); D.c = new Float32Array(n); } }
    for (const o of L) {
      const cs = Math.cos(o.ry), sn = Math.sin(o.ry);
      for (const [g, D] of [[o.geo, V], [o.verre, W]]) if (g) {
        const P = g.attributes.position.array, Q = g.attributes.normal.array, K = g.attributes.color.array, k = D.k; D.c.set(K, k); D.k += P.length;
        for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2], a = Q[i], b = Q[i + 2]; D.p[k + i] = o.x + x * cs + z * sn; D.p[k + i + 1] = o.y + P[i + 1]; D.p[k + i + 2] = o.z - x * sn + z * cs; D.n[k + i] = a * cs + b * sn; D.n[k + i + 1] = Q[i + 1]; D.n[k + i + 2] = -a * sn + b * cs; }
      }
      yield;
    }
    if (V.k) { const m = new THREE.Mesh(geo(V.p, V.n, null, V.c), M.meuble); m.castShadow = true; m.receiveShadow = true; m.name = 'mobilier'; G.add(m); }
    if (W.k) { const m = new THREE.Mesh(geo(W.p, W.n, null, W.c), M.vitre); m.name = 'vitres'; m.renderOrder = 3; G.add(m); }
    this.scene.add(G); return G;
  }
  // points ajoutés à l'axe autour du passage, sur la même ligne : la route n'en a pas besoin, elle est droite entre deux points
  noeuds(C, s) {
    for (const d of [-2.8, -2.1, -2, 2, 2.1, 2.8]) { const x = s + d, k = C.findIndex(q => q[5] > x); if (k < 1) continue; const A = C[k - 1], B = C[k], t = (x - A[5]) / (B[5] - A[5]); if (t < 0.002 || t > 0.998) continue;
      const v = (j) => A[j] + (B[j] - A[j]) * t, n = Math.hypot(v(3), v(4)) || 1; C.splice(k, 0, [v(0), v(1), v(2), v(3) / n, v(4) / n, x, A[6], A[7]]); }
  }
  // bandes blanches de 50 cm dans le sens de la route, 4 m de long ; dalles claires à relief sur le trottoir, au bord
  zebre(C, s) {
    const p = [], c = [], q = C.filter(k => Math.abs(k[5] - s) < 2.001), H = this.demi(q[0][6]), e = H / 3.2;
    const bande = (l0, l1, y, v) => { for (let k = 0; k < q.length - 1; k++) { const A = q[k], B = q[k + 1], P = (a, l) => [a[0] + a[3] * l, a[2] + y(a, Math.abs(l) - H), a[1] + a[4] * l], T = [P(A, l0), P(A, l1), P(B, l1), P(B, l0)]; for (const j of [0, 1, 2, 0, 2, 3]) { p.push(...T[j]); c.push(v, v, v * 0.98); } } };
    for (const l of [-2.9, -1.95, -0.98, 0, 0.98, 1.95, 2.9]) bande(l * e - 0.25, l * e + 0.25, () => 0.066, 0.74);
    for (const sd of [1, -1]) { const w = Math.min(...q.map(a => this.large(a[5], sd))), a = sd * (H + 0.22), b = sd * (H + 0.62); bande(Math.min(a, b), Math.max(a, b), (k, l) => HAUT + 0.006 - this.creux(k[5], l, w), 0.5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
  }
  // le plus proche d'abord, « ms » millisecondes au plus par image ; rend le nombre de morceaux encore à construire
  // s ramené à la route dessinée : { s, sens } (sens = -1 : on la remonte à l'envers)
  canon(s) {
    const r = this.route, i = Math.max(0, Math.min(r.n - 1, Math.floor(s / r.step))); let o = this.double(i), d = 0; for (let k = 1; !o && this.surDouble && k < 13; k++) { if ((o = this.double(i + k))) d = k; else if ((o = this.double(i - k))) d = -k; }
    this.surDouble = !!o; if (!o) return { s, sens: 1 }; const sens = Math.cos(r.head[i + d] - r.head[o - 1]) >= 0 ? 1 : -1; return { s: (o - 1 - d * sens) * r.step + sens * (s - i * r.step), sens };
  }
  canon2(s) { const r = this.route, o = this.double(Math.max(0, Math.min(r.n - 1, Math.floor(s / r.step)))); return o ? (o - 1) * r.step : s; }   // autres cyclistes : place sur la route dessinée
  update(s0, rayon = 700, ms = 1.5) {
    const r = this.route; if (!r?.trottoirs) return 0; const q = this.canon(s0), s = q.s; const l = N * r.step, av = Math.min(700, rayon), a = Math.max(0, Math.floor((s - (q.sens > 0 ? 160 : av)) / l)), b = Math.min(Math.floor((r.n - 1) / N), Math.floor((s + (q.sens > 0 ? av : 160)) / l)); let reste = 0;
    for (const [c, g] of this.live) if (c < a - 1 || c > b + 1) { this.drop(g); this.live.delete(c); }
    const fin = performance.now() + ms; if (this.encours && (this.encours.c < a || this.encours.c > b)) this.encours = null;
    for (let k = 0; k <= b - a; k++) {
      const c = q.sens > 0 ? a + k : b - k; if (this.live.has(c)) continue; if (performance.now() >= fin || (this.encours && this.encours.c !== c && reste)) { reste++; continue; }
      if (this.encours?.c !== c) this.encours = { c, g: this.fabrique(c) }; const v = avance(this.encours.g, fin); if (v) { this.live.set(c, v.v); this.encours = null; } else reste++;
    }
    return reste;
  }
}
