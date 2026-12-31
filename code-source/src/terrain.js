// Décor généré : relief autour de la route + arbres.
// Version 0 : le relief loin de la route est inventé (bruit), mais la route elle-même
// suit exactement l'altitude du GPX. Version 1 : remplacer heightFar() par le MNT IGN.
import { inCamp } from './camps.js';
import { inChurch } from './churches.js';
import { inSight, inView } from './sights.js';
import { inRue } from './rue.js';
import { inRock } from './calanques.js';
import * as THREE from 'three';
import { sideRoadClear } from './roads.js';
import { dUnBloc } from './etale.js';
import { massif, essence, regroupe } from './massifs.js';

// ---------- bruit ----------
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, z, oct = 5) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// replat autour de la route : il s'arrêtait à 4,5 m de l'axe, juste au bord de l'accotement (4,1 m) ; entre deux points du sol, tous les
// 4 m, un talus raide remontait donc à travers l'accotement, en dents de scie (Patrick, 2026-12-29, col d'Ornon : « bord enneigé anguleux »)
const BENCH = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldbank') ? 4.5 : 7.6;
// ---------- index spatial des points de route ----------
export class RouteIndex {
  constructor(r, cell, stride) {
    this.r = r; this.cell = cell; this.stride = stride; this.map = new Map();
    for (let i = 0; i < r.n; i += stride) {
      const k = this.key(Math.floor(r.x[i] / cell), Math.floor(r.z[i] / cell));
      let a = this.map.get(k); if (!a) this.map.set(k, a = []);
      a.push(i);
    }
  }
  key(i, j) { return i * 100003 + j; }
  near(x, z, rings) {
    const ci = Math.floor(x / this.cell), cj = Math.floor(z / this.cell), out = [];
    for (let i = ci - rings; i <= ci + rings; i++)
      for (let j = cj - rings; j <= cj + rings; j++) {
        const a = this.map.get(this.key(i, j)); if (a) for (const v of a) out.push(v);
      }
    return out;
  }
}

export class Terrain {
  constructor(route, real, coast) {
    this.r = route; this.real = real || null; this.coast = coast || null; this.shore = null; this.side = null; this.rivers = null; this.wet = 99; this.onBr = 0;   // coast : vrai trait de côte (coast.js)
    this.fine = new RouteIndex(route, 40, 1);    // près de la route : tous les 5 m
    this.coarse = new RouteIndex(route, 500, 20); // loin : tous les 100 m
    this.meanE = (route.minE + route.maxE) / 2;
    this.rough = Math.min(1.6, 0.5 + (route.maxE - route.minE) / 800);
  }
  // distance exacte à l'axe de la route (99 au-delà de 40 m) ; sample().d mesure jusqu'aux points espacés de 5 m : jusqu'à 0,8 m de trop
  axisDist(x, z) {
    const r = this.r; let m = 9801;
    for (const i of this.fine.near(x, z, 1)) {
      if (i + 1 >= r.n) continue;
      const vx = r.x[i + 1] - r.x[i], vz = r.z[i + 1] - r.z[i], q = Math.max(0, Math.min(1, ((x - r.x[i]) * vx + (z - r.z[i]) * vz) / (vx * vx + vz * vz || 1)));
      m = Math.min(m, (x - r.x[i] - vx * q) ** 2 + (z - r.z[i] - vz * q) ** 2);
    }
    return Math.sqrt(m);
  }
  // renvoie {h, d} : hauteur du sol et distance à la route ; side : terrassement des routes voisines raccordées (roads.js)
  sample(x, z) {
    const s = this.relief(x, z);
    this.wet = 99;   // distance à l'eau d'une rivière (rivers.js), pour la couleur des rives
    if (this.rivers) s.h = this.rivers.shape(x, z, s.h, s.d, this.onBr);
    // au pied d'un lacet serré, le terrassement d'une route voisine ne remonte pas le sol sur la chaussée (Alpe d'Huez, km 6,24)
    const pied = this.pied, h0 = s.h;
    if (this.side) s.h = this.side(x, z, s.h, s.d);
    if (pied) s.h = Math.min(s.h, h0 + 0.2);
    if (this.onBr && s.d < 6) s.h = Math.min(s.h, this.cap);   // ni berge ni route voisine à travers le tablier d'un pont
    return s;
  }
  relief(x, z) {
    const r = this.r, br = r.bridges && r.bridges.length ? r.br : null;
    let jm = -1, onB = false; this.onBr = 0; this.pied = false;
    // 1) proche : altitude de la route (pondération forte), distance mini
    let dmin2 = Infinity, sw = 0, se = 0, lo = Infinity, hi = -Infinity;
    const Nr = this.fine.near(x, z, 1);
    for (const i of Nr) {
      const dx = r.x[i] - x, dz = r.z[i] - z, d2 = dx * dx + dz * dz;
      if (d2 < dmin2) { dmin2 = d2; jm = i; }
      if (br && br[i]) onB = true;
      const w = 1 / (d2 * d2 + 1);
      sw += w; se += w * r.e[i];
      if (d2 < 400) { if (r.e[i] < lo) lo = r.e[i]; if (r.e[i] > hi) hi = r.e[i]; }
    }
    // deux lacets à quelques mètres : la route du dessus tirait vers le haut le sol au bord de celle du dessous, jusque sur le goudron.
    // Le sol reste à plat au bord de la route du dessous (9 m : une maille du sol de plus que l'accotement), puis monte d'une rampe régulière jusque sous celle du dessus,
    // dont le petit talus (road.js) ferme le côté.
    if (hi - lo > 2.5 && dmin2 < 400 && BENCH > 5) {
      const ej = r.e[jm]; let lw = Infinity, up = Infinity, w1 = 0, e1 = 0, w2 = 0, e2 = 0, w3 = 0, e3 = 0;
      for (const i of Nr) {
        const d2 = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2, w = 1 / (d2 * d2 + 1), de = r.e[i] - ej;
        if (Math.abs(i - jm) <= 10 || Math.abs(de) < 1.5) { w1 += w; e1 += w * r.e[i]; }
        else if (de < 0) { if (d2 < lw) lw = d2; w2 += w; e2 += w * r.e[i]; } else { if (d2 < up) up = d2; w3 += w; e3 += w * r.e[i]; }
      }
      const o2 = Math.min(lw, up);
      if (o2 < 900) {
        const d = Math.sqrt(dmin2), o = Math.sqrt(o2), D = d + o, bas = lw < up, own = e1 / w1, a = bas ? e2 / w2 : own, b = bas ? own : e3 / w3, m = se / sw;
        const v = a + (b - a) * Math.min(1, Math.max(0, ((bas ? o : d) - 9) / Math.max(1.5, D - 11.5)));
        se = (m + (v - m) * (1 - smooth(18, 30, D))) * sw;
        if (!bas && d < 9 && D < 24) this.pied = true;
      }
    }
    // 2) loin : moyenne pondérée des altitudes de route alentour + relief inventé
    // poids qui s'annule en douceur à 2 km : pas de marche quand le voisinage change
    let fw = 1e-7, fe = 1e-7 * this.meanE, cmin2 = 1e12;
    for (const i of this.coarse.near(x, z, 4)) {
      const dx = r.x[i] - x, dz = r.z[i] - z, d2 = dx * dx + dz * dz;
      if (d2 < cmin2) cmin2 = d2;
      if (d2 >= 4e6) continue;
      const f = 1 - Math.sqrt(d2) / 2000, w = f * f / (d2 + 400);
      fw += w; fe += w * r.e[i];
    }
    const dfar = Math.min(1200, Math.sqrt(Math.min(dmin2, cmin2)));
    if (this.real) {
      // relief réel IGN ; près de la route, raccord en douceur sur l'altitude de la chaussée
      let far = this.real.sample(x, z, this.wantCol);
      this.veg = this.real.lastVeg;
      const sh = this.shore = this.coast ? this.coast.shape(x, z, far) : null;   // près de l'eau : { h, d (m, < 0 en mer), k, w (plage) }
      if (sh) far = sh.h;
      if (this.rocks) far = this.rocks.ground(x, z, far);   // calanques de Piana : le vrai sol entre les roches
      if (far > 1.5 && !(sh && sh.w > 0)) far += fbm(x / 45, z / 45, 2) * 0.7 * smooth(15, 60, dfar);
      if (sw === 0) return { h: far, d: dfar };
      const d = Math.sqrt(dmin2), nearE = se / sw - 0.45;
      // route relevée au-dessus de la mer (liftLow) : une bande de terre de chaque côté, pas une digue étroite ; jamais au-delà du vrai rivage
      if (r.low && r.low[jm] > 0 && far < nearE && !(sh && sh.d < 0)) far += (nearE - far) * r.low[jm] * (1 - smooth(18, 40, d));
      // route en bord de mer : le raccord finit au rivage, sinon la mer reculait sous un talus inventé
      const t = smooth(BENCH, sh ? Math.min(24, Math.max(9, d + sh.d)) : 24, d);
      let h = nearE + (far - nearE) * t;
      if (onB) {
        // sous un pont (12.63) : le vrai sol, et non plus un remblai à la hauteur de la chaussée ; il passe toujours sous le tablier
        const s = jm * r.step + (x - r.x[jm]) * Math.sin(r.head[jm]) + (z - r.z[jm]) * Math.cos(r.head[jm]);
        for (const b of r.bridges) {
          if (s <= b.s0 || s >= b.s1) continue;
          const g = smooth(0, Math.min(2.5, (b.s1 - b.s0) / 3), Math.min(s - b.s0, b.s1 - s)), low = Math.min(far, se / sw - (b.low || 1.1));
          h += (low + (far - low) * smooth(6, 16, d) - h) * g; this.onBr = g; this.cap = nearE + (se / sw - (b.low || 1.1) - nearE) * g; break;
        }
      }
      return { h, d };
    }
    const base = fe / fw;
    const n = fbm(x / 900, z / 900, 5);
    const amp = Math.min(260, 35 + 0.4 * Math.max(0, base)) * this.rough * 0.8 * Math.pow(smooth(8, 450, dfar), 1.3);
    const far = base + n * amp + Math.max(0, fbm(x / 230 + 7, z / 230, 3)) * 25 * smooth(30, 300, dfar);
    if (sw === 0) return { h: far, d: dfar };
    const d = Math.sqrt(dmin2);
    const nearE = se / sw - 0.45;
    const t = smooth(5.5, 45, d);
    return { h: nearE + (far - nearE) * t, d };
  }
}

// ---------- tuiles de terrain ----------
const QS = new URLSearchParams(location.search), CLEAN = !QS.has('oldstain'), TREES_IN = QS.has('oldrooftrees');   // essais : rendu d'avant la 12.05
// corrige le voile bleuté de la photo aérienne (mêmes réglages que le shader du sol)
export function dehaze(c) {
  let r = Math.max(0, c.r - 0.012) * 1.75, g = Math.max(0, c.g - 0.013) * 1.8, b = Math.max(0, c.b - 0.024) * 1.55;
  const l = r * 0.3 + g * 0.55 + b * 0.15;
  r = Math.max(0, l + (r - l) * 1.7); g = Math.max(0, l + (g - l) * 1.7); b = Math.max(0, l + (b - l) * 1.7);
  if (CLEAN) {
    // 12.05 : les ombres bleutées de la photo devenaient des taches violettes, les zones sombres des taches jaunes (bleu tombé à zéro) ; mêmes calculs dans groundShader (main.js)
    const m = Math.max(b, 0.001), k = Math.max(smooth(0, 0.25, (b - g) / m), smooth(0, 0.25, (b - 0.75 * g) / m) * (1 - smooth(0.12, 0.32, l))), L = l * 1.15 + 0.006;
    r += (L * 1.02 - r) * k; g += (L * 1.06 - g) * k; b += (L * 0.78 - b) * k;
    g += 0.9 * Math.max(0, Math.min(r, b) - g); b = Math.max(b, 0.4 * Math.min(r, g)); r = Math.max(r, 0.6 * g);
    const s = 0.7 * (1 - smooth(0.06, 0.22, l)) * (1 - smooth(0, 0.3, (g - Math.max(r, 1.6 * b)) / Math.max(g, 0.001)));   // zones sombres : teinte neutre, sauf le vert
    r += (l * 1.02 - r) * s; g += (l * 1.06 - g) * s; b += (l * 0.78 - b) * s;
  }
  return c.setRGB(r * 1.3 / (1 + r * 1.1), g * 1.3 / (1 + g * 1.1), b * 1.3 / (1 + b * 1.1));
}
// régions sèches (climat.js) : sol nu, ocre, au lieu du voile vert mis au bord de la route ; k = sécheresse 0..1 (0 = inchangé)
const OCRE = new THREE.Color(0xa8835c);
export function dryGround(c, k, invented = false) {
  if (!(k > 0)) return c;
  const l = (c.r * 0.3 + c.g * 0.55 + c.b * 0.15) / 0.245;   // même clarté, teinte ocre (la photo satellite sombre tire sur le violet)
  const f = Math.min(1, k * (invented ? 1.2 : 0.55)), up = invented ? 0 : 0.42 * k * Math.exp(-l * 2.6);   // versants à l'ombre sur la photo satellite : presque noirs, on les éclaircit
  c.r += OCRE.r * up; c.g += OCRE.g * up; c.b += OCRE.b * up;
  return c.setRGB(c.r + (OCRE.r * l - c.r) * f, c.g + (OCRE.g * l - c.g) * f, c.b + (OCRE.b * l - c.b) * f);
}
const COL = {
  dalle: new THREE.Color(0x86827b), sand: new THREE.Color(0xd8c9a0), grass: new THREE.Color(0x6f8f3e), maquis: new THREE.Color(0x4f6b2c),
  dry: new THREE.Color(0x9a9a5a), rock: new THREE.Color(0x8d8a82), verge: new THREE.Color(0x7b8a4a), verge2: new THREE.Color(0x8a8068), cut: new THREE.Color(0x7a6f5e),
  beach: new THREE.Color(0xdcc798), pebble: new THREE.Color(0x9d978b), shore: new THREE.Color(0x6e675c),
};

export function buildTile(...a) { return dUnBloc(buildTileG(...a)); }
export function* buildTileG(terrain, ox, oz, size, seg, ortho) {
  const N = seg + 1, st = size / seg, B = N + 2;
  const H = new Float32Array(B * B), D = new Float32Array(B * B);
  const dry = terrain.r?.dry || 0, wet = dry ? Math.max(0, 1 - dry * 1.4) : 1;   // wet : part du vert gardée
  const real = !!terrain.real, RC = real ? new Float32Array(B * B * 3) : null, V = real ? new Uint8Array(B * B) : null, SH = real && terrain.coast ? new Array(B * B) : null, WT = real && terrain.rivers ? new Float32Array(B * B) : null;
  const tc = new THREE.Color();
  for (let j = 0; j < B; j++) { yield; terrain.wantCol = real ? tc : null; for (let i = 0; i < B; i++) {
    const s = terrain.sample(ox + (i - 1) * st, oz + (j - 1) * st), q = j * B + i;
    H[q] = s.h; D[q] = s.d;
    // fond marin : le relief au ras de l'eau (0 à 0,6 m) est enfoncé sous la mer, sinon au loin la mer et le sol
    // se disputent la même profondeur à l'écran et l'arrière-plan clignote (packs dont la mer est à 0 m)
    if (SH) SH[q] = terrain.shore;
    if (WT) WT[q] = terrain.wet;
    if (s.h < 0.6 && !(s.d < 12) && !(SH && SH[q])) { const k = Math.min(1, (0.6 - s.h) / 1.2); H[q] = s.h - 7 * k * k * (3 - 2 * k); }
    if (real) { RC[q * 3] = tc.r; RC[q * 3 + 1] = tc.g; RC[q * 3 + 2] = tc.b; V[q] = terrain.veg; }
  } terrain.wantCol = null; }
  const vcount = N * N + 4 * N; // grille + jupes
  const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), col = new Float32Array(vcount * 3);
  const uvs = ortho ? new Float32Array(vcount * 2) : null, ow = ortho ? new Float32Array(vcount) : null;
  const c = new THREE.Color();
  let v = 0;
  // couleur du rivage : sable ou galets sur les vraies plages (mouillés au bord de l'eau), roche sombre ailleurs
  const shoreColor = (v, s, dr, x, z) => {
    const w = Math.max(smooth(0.25, 0.75, s.w), (1 - smooth(1.5, 6, s.d + fbm(x / 9, z / 9, 2) * 2.5)) * 0.85) * smooth(4, 7, dr); if (w <= 0) return 0;
    const wet = 1 - smooth(0.3, 3.2, s.d), g = 0.94 + 0.12 * hash2(Math.round(x * 2), Math.round(z * 2));
    c.copy(COL.shore).lerp(s.k === 2 ? COL.pebble : COL.beach, smooth(0.25, 0.75, s.w)).multiplyScalar((1 - 0.4 * wet) * g);
    col[v * 3] += (c.r - col[v * 3]) * w; col[v * 3 + 1] += (c.g - col[v * 3 + 1]) * w; col[v * 3 + 2] += (c.b - col[v * 3 + 2]) * w;
    return w;
  };
  // rive d'une rivière : terre humide et cailloux sur les premiers mètres, lit sombre
  const bankColor = (v, d, dr, x, z) => {
    const w = 0.8 * (1 - smooth(0.4, 3.5, d + fbm(x / 6, z / 6, 2) * 2)) * smooth(4, 7, dr); if (w <= 0) return 0;
    c.copy(COL.shore).lerp(COL.pebble, 0.35 + 0.35 * hash2(Math.round(x * 2), Math.round(z * 2))).multiplyScalar(d < 0 ? 0.5 : 0.75);
    col[v * 3] += (c.r - col[v * 3]) * w; col[v * 3 + 1] += (c.g - col[v * 3 + 1]) * w; col[v * 3 + 2] += (c.b - col[v * 3 + 2]) * w;
    return w;
  };
  // plein centre d'une grande ville : béton et goudron entre la route et les immeubles, pas d'herbe
  const VILLE = terrain.r?.trottoirs?.coeurs?.(ox + (N - 1) * st / 2, oz + (N - 1) * st / 2, (N - 1) * st / 2) || [];
  const ville = (x, z, d) => { if (!VILLE.length || d > 30) return 0; let m = 1e9; for (const p of VILLE) m = Math.min(m, Math.hypot(p[0] - x, p[1] - z)); return (1 - smooth(90, 160, m)) * (1 - smooth(14, 30, d)); };
  const put = (i, j, drop) => {
    const h = H[(j + 1) * B + (i + 1)], d = D[(j + 1) * B + (i + 1)];
    const x = ox + i * st, z = oz + j * st;
    pos[v * 3] = x; pos[v * 3 + 1] = h - drop; pos[v * 3 + 2] = z;
    const hx = H[(j + 1) * B + i + 2] - H[(j + 1) * B + i], hz = H[(j + 2) * B + i + 1] - H[j * B + i + 1];
    const nx = -hx, ny = 2 * st, nz = -hz, l = Math.hypot(nx, ny, nz);
    nor[v * 3] = nx / l; nor[v * 3 + 1] = ny / l; nor[v * 3 + 2] = nz / l;
    const slope = 1 - ny / l;
    const q = (j + 1) * B + (i + 1);
    if (ortho) {
      uvs[v * 2] = (x - ortho.x0) / ortho.size; uvs[v * 2 + 1] = (z - ortho.z0) / ortho.size;
      // couleur de repli (talus, pentes raides, abords de la route) : la photo y serait étirée
      dehaze(c.setRGB(RC[q * 3], RC[q * 3 + 1], RC[q * 3 + 2]));
      dryGround(c, dry).lerp(COL.maquis, 0.45 * wet).lerp(COL.dry, smooth(0.0, 0.6, fbm(x / 30, z / 30, 2)) * 0.35 * wet);
      c.lerp(COL.cut, smooth(0.35, 0.75, slope) * 0.75);
      if (d < 7) c.lerp(COL.verge2, 0.6 * (1 - d / 7) * wet);
      const vi = ville(x, z, d); if (vi) c.lerp(COL.dalle, 0.9 * vi);
      const k = 0.9 + 0.2 * hash2(Math.round(x * 3), Math.round(z * 3));
      col[v * 3] = c.r * k; col[v * 3 + 1] = c.g * k; col[v * 3 + 2] = c.b * k;
      ow[v] = smooth(5, 15, d) * (1 - smooth(0.45, 0.85, slope)) * (1 - 0.85 * vi);
      if (SH && SH[q]) ow[v] *= 1 - shoreColor(v, SH[q], d, x, z);
      if (WT && WT[q] < 6) ow[v] *= 1 - bankColor(v, WT[q], d, x, z);
      v++; return;
    }
    if (real) {
      dehaze(c.setRGB(RC[q * 3], RC[q * 3 + 1], RC[q * 3 + 2]));
      dryGround(c, dry);
      if (d < 9) c.lerp(COL.verge, 0.35 * wet);
      const vi = ville(x, z, d); if (vi) c.lerp(COL.dalle, 0.9 * vi);
      const k = 0.92 + 0.16 * hash2(Math.round(x), Math.round(z));
      col[v * 3] = c.r * k; col[v * 3 + 1] = c.g * k; col[v * 3 + 2] = c.b * k;
      if (SH && SH[q]) shoreColor(v, SH[q], d, x, z);
      if (WT && WT[q] < 6) bankColor(v, WT[q], d, x, z);
      v++; return;
    }
    const m = fbm(x / 120, z / 120, 3);
    if (h < 2.2) c.copy(COL.sand);
    else c.copy(COL.grass).lerp(COL.maquis, smooth(-0.2, 0.4, m)).lerp(COL.dry, smooth(0.25, 0.7, fbm(x / 400 + 3, z / 400, 2)) * 0.7);
    if (d < 9) c.lerp(COL.verge, 0.5 * wet);
    if (h >= 2.2) dryGround(c, dry, true);
    c.lerp(COL.rock, smooth(0.25, 0.55, slope));
    const k = 0.9 + 0.2 * hash2(Math.round(x), Math.round(z));
    col[v * 3] = c.r * k; col[v * 3 + 1] = c.g * k; col[v * 3 + 2] = c.b * k;
    v++;
  };
  for (let j = 0; j < N; j++) { if (j % 4 === 0) yield; for (let i = 0; i < N; i++) put(i, j, 0); }
  yield;
  const sk = [];
  const edges = [[0, 0, 1, 0], [N - 1, 0, 0, 1], [N - 1, N - 1, -1, 0], [0, N - 1, 0, -1]];
  for (const [i0, j0, di, dj] of edges) { const start = v; for (let k = 0; k < N; k++) put(i0 + di * k, j0 + dj * k, 12); sk.push([start, i0, j0, di, dj]); }
  const idx = [];
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * N + i, b = a + 1, cc = a + N, d = cc + 1;
    idx.push(a, cc, b, b, cc, d);
  }
  for (const [start, i0, j0, di, dj] of sk) for (let k = 0; k < seg; k++) {
    const g0 = (j0 + dj * k) * N + (i0 + di * k), g1 = (j0 + dj * (k + 1)) * N + (i0 + di * (k + 1));
    const s0 = start + k, s1 = start + k + 1;
    idx.push(g0, g1, s0, s0, g1, s1, g0, s0, g1, g1, s0, s1); // deux faces
  }
  yield;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uvs) { g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); g.setAttribute('ow', new THREE.BufferAttribute(ow, 1)); }
  g.setIndex(idx);
  g.computeBoundingSphere();
  return { geo: g, H, D, B, st, RC, V, SH };
}

// ---------- arbres (pins, chênes verts, maquis) ----------
function mergeParts(parts) {
  let total = 0; for (const p of parts) total += p.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); col.set(p.attributes.color.array, o * 3);
    o += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function paint(geo, hex, jitter = 0) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  // bosselage léger pour casser l'aspect géométrique
  const p = geo.attributes.position;
  if (jitter) for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + jitter * vnoise(x * 3.1 + y * 1.7, z * 3.3 - y);
    p.setXYZ(i, x * n, y, z * n);
  }
  geo.computeVertexNormals();
  const cc = new THREE.Color(hex), n = p.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = 0.85 + 0.3 * ((i * 7919) % 13) / 13; a[i * 3] = cc.r * k; a[i * 3 + 1] = cc.g * k; a[i * 3 + 2] = cc.b * k; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
function pineGeometry() {
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 6.5, 6); trunk.translate(0, 3.25, 0);
  const parts = [paint(trunk, 0x6a4a32)];
  // pin maritime / laricio : houppier en parasol étagé
  for (const [y, r, h] of [[5.2, 2.2, 1.6], [6.3, 1.9, 1.5], [7.3, 1.3, 1.3]]) {
    const c = new THREE.SphereGeometry(r, 9, 5); c.scale(1, h / r * 0.55, 1); c.translate(0, y, 0);
    parts.push(paint(c, 0x2d4a24, 0.18));
  }
  return mergeParts(parts);
}
function broadGeometry() {
  const trunk = new THREE.CylinderGeometry(0.17, 0.3, 2.6, 6); trunk.translate(0, 1.3, 0);
  const parts = [paint(trunk, 0x5a4330)];
  for (const [x, y, z, r] of [[0, 3.6, 0, 2.1], [0.9, 3.1, 0.4, 1.4], [-0.8, 3.3, -0.5, 1.5], [0.2, 4.6, -0.2, 1.3]]) {
    const c = new THREE.IcosahedronGeometry(r, 1); c.translate(x, y, z);
    parts.push(paint(c, 0x3c5a2a, 0.15));
  }
  return mergeParts(parts);
}
function bushGeometry() {
  const parts = [];
  for (const [x, y, z, r] of [[0, 0.55, 0, 0.8], [0.6, 0.45, 0.3, 0.55], [-0.5, 0.4, -0.2, 0.6]]) {
    const c = new THREE.IcosahedronGeometry(r, 1); c.scale(1, 0.75, 1); c.translate(x, y, z);
    parts.push(paint(c, 0x4d6230, 0.2));
  }
  return mergeParts(parts);
}
// arbres « réalistes » : plans croisés portant une image de feuillage détourée
function crossQuads(w, h, planes = 3) {
  const pos = [], nor = [], uv = [];
  for (let p = 0; p < planes; p++) {
    const a = p / planes * Math.PI, cx = Math.cos(a), cz = Math.sin(a), nx = -cz, nz = cx;
    const P = [[-w / 2 * cx, 0, -w / 2 * cz, 0, 0], [w / 2 * cx, 0, w / 2 * cz, 1, 0], [w / 2 * cx, h, w / 2 * cz, 1, 1], [-w / 2 * cx, h, -w / 2 * cz, 0, 1]];
    for (const side of [1, -1]) {
      const order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      const n = new THREE.Vector3(nx * side * 0.45, 1, nz * side * 0.45).normalize();
      for (const k of order) { pos.push(P[k][0], P[k][1], P[k][2]); uv.push(P[k][3], P[k][4]); nor.push(n.x, n.y, n.z); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
export const TREE_KINDS = [crossQuads(7, 14), crossQuads(5.5, 11), crossQuads(3, 3, 2), crossQuads(5.4, 15), crossQuads(5, 14)];   // pin, feuillu, buisson, épicéa, mélèze
export const TREE_KINDS_LOWPOLY = [pineGeometry(), broadGeometry(), bushGeometry()];

// densité (arbres pour 100 m²) et répartition [pin, feuillu, buisson] selon la végétation BD TOPO
const VEGD = {
  1: [1.0, [0.1, 0.9, 0.0]], 2: [1.0, [0.9, 0.1, 0.0]], 3: [1.0, [0.5, 0.5, 0.0]], 4: [0.35, [0.3, 0.5, 0.2]],
  5: [0.9, [0.03, 0.12, 0.85]], 6: [0.25, [0.0, 1.0, 0.0]],
};

// hauteur exacte de la surface affichée (mêmes triangles que le maillage : diagonale b-c)
const onBeach = (SH, q) => !!(SH && SH[q] && SH[q].w > 0.2);
export function heightOnMesh(tile, u, w) {
  const { H, B, st } = tile, n = B - 3;
  const gu = Math.min(n - 1e-4, Math.max(0, u / st)), gw = Math.min(n - 1e-4, Math.max(0, w / st));
  const i = Math.floor(gu), j = Math.floor(gw), fx = gu - i, fz = gw - j;
  const a = H[(j + 1) * B + i + 1], b = H[(j + 1) * B + i + 2], c = H[(j + 2) * B + i + 1], d = H[(j + 2) * B + i + 2];
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

// 12.05 (Patrick : « les arbres qui dépassent du toit de la maison ») : distance d'un point à l'emprise du bâtiment le plus
// proche (0 = dedans, 99 = rien à moins de 8 m). near(ox, oz, size) prépare les bâtiments d'une tuile, rangés par cases de 32 m.
const FREE = () => 99, BG = 32, BM = 8;
export function buildingDist(terrain, ox, oz, size) {
  const real = terrain && terrain.real; if (TREES_IN || !real || !real.bcell) return FREE;
  const grid = new Map();
  for (let i = Math.floor(ox / 160) - 1; i <= Math.floor((ox + size) / 160) + 1; i++) for (let j = Math.floor(oz / 160) - 1; j <= Math.floor((oz + size) / 160) + 1; j++)
    for (const { pts } of real.buildingsIn((i + 0.5) * 160, (j + 0.5) * 160)) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      x0 = Math.max(ox, x0 - BM); x1 = Math.min(ox + size, x1 + BM); z0 = Math.max(oz, z0 - BM); z1 = Math.min(oz + size, z1 + BM);
      for (let a = Math.floor(x0 / BG); a <= x1 / BG; a++) for (let b = Math.floor(z0 / BG); b <= z1 / BG; b++) { const k = a + ',' + b; const L = grid.get(k); if (L) L.push(pts); else grid.set(k, [pts]); }
    }
  if (!grid.size) return FREE;
  return (x, z) => {
    let best = 99;
    for (const P of grid.get(Math.floor(x / BG) + ',' + Math.floor(z / BG)) || []) {
      let inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [ax, az] = P[i], [bx, bz] = P[j], ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
        best = Math.min(best, Math.hypot(x - ax - ux * t, z - az - uz * t));
        if ((az > z) !== (bz > z) && x < ux * (z - az) / uz + ax) inside = !inside;
      }
      if (inside) return 0;
    }
    return best;
  };
}
// demi-largeur du feuillage à l'échelle 1 (TREE_KINDS) ; près d'un mur, un grand arbre devient un buisson, et rien ne pousse dans la maison
const CROWN = [3.5, 2.75, 1.5, 2.7, 2.5], PIED = [0.34, 0.38, 0.55, 0.34, 0.32], EAVE = 0.6;
const besideHouse = (dist, x, z, kind, sc) => { const d = dist(x, z); if (d >= CROWN[kind] * sc + EAVE) return kind; return d >= CROWN[2] * sc + EAVE ? 2 : -1; };

// pied d'un arbre : le point le plus bas du sol tout autour du tronc, sinon il flotte côté aval (photos des 7 Majeurs, 2026-12-30)
const PLANTE = !QS.has('oldpied');
function pied(tile, u, w, r) {
  let h = Infinity; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) h = Math.min(h, heightOnMesh(tile, u + a, w + b));
  return h;
}
// massif montagneux de cette tuile (massifs.js), ou null
function massifIci(terrain, ox, oz, size) {
  const r = terrain.r; if (QS.has('nomassif') || r?.lat0 == null || r.dry > 0.2) return null;
  return massif(r.lat0 - (oz + size / 2) / 110540, r.lon0 + (ox + size / 2) / (Math.cos(r.lat0 * Math.PI / 180) * 111320));
}
export function scatterTrees(...a) { return dUnBloc(scatterTreesG(...a)); }
export function* scatterTreesG(tile, ox, oz, size, density, terrain) {
  const { H, D, B, st, RC, V, SH } = tile, out = [[], [], [], [], []], dist = buildingDist(terrain, ox, oz, size), M = massifIci(terrain, ox, oz, size);
  const tries = Math.floor(size * size / 100 * density * (V ? 1.2 : 1));
  const dry = terrain.r?.dry || 0;
  let seed = Math.floor(ox * 7.13 + oz * 3.71) | 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967295; };
  for (let k = 0; k < tries; k++) {
    if (k % 64 === 0) yield;
    const u = rnd() * size, w = rnd() * size;
    const x = ox + u, z = oz + w;
    const i = Math.min(B - 2, Math.floor(u / st) + 1), j = Math.min(B - 2, Math.floor(w / st) + 1);
    const q = j * B + i, d = D[q], h = H[q];
    if (d < 9 || h < 2 || onBeach(SH, q) || sideRoadClear(x, z) < 1.5 || inCamp(x, z) || inChurch(x, z) || inSight(x, z) || inRue(x, z, 1.5) || inRock(x, z)) continue;
    const slope = Math.abs(H[q + 1] - H[q - 1]) / (2 * st);
    if (slope > 1.1) continue;
    let kind;
    if (V) {
      let dens, mix;
      const vg = V[q];
      if (vg) [dens, mix] = VEGD[vg];
      else {
        // hors zones BD TOPO : on lit la photo aérienne (vert sombre = maquis / bois)
        const r = RC[q * 3], g = RC[q * 3 + 1], b = RC[q * 3 + 2], l = r + g + b;
        const green = g > r * 0.95 && g > b * 1.05;
        dens = !green ? (bareRock(r, g, b) ? 0 : 0.02) : l < 0.09 ? 0.75 : l < 0.16 ? 0.4 : 0.1;
        mix = l < 0.09 ? [0.15, 0.35, 0.5] : [0.05, 0.15, 0.8];
      }
      if (dry) {   // région sèche : arbres clairsemés (chênes verts, genévriers, arganiers), presque pas de pins ; vergers et fonds de vallée irrigués gardés
        const vert = !vg && RC[q * 3 + 1] > RC[q * 3] * 1.15, f = vert ? 1 - 0.3 * dry : vg && vg <= 4 ? 1 - 0.8 * dry : vg === 6 ? 1 - 0.3 * dry : Math.max(0.06, 1 - 1.2 * dry);
        dens *= f * (1 - 0.95 * smooth(2300, 2900, h)); const M = vert || vg === 6 ? [0, 0.6, 0.4] : vg && vg <= 4 ? [0.03, 0.37, 0.6] : [0, 0.12, 0.88], g = Math.min(1, dry * 1.4);
        mix = mix.map((v, m) => v + (M[m] - v) * g);
      }
      if (rnd() > dens) continue;
      const t = rnd(); kind = t < mix[0] ? 0 : t < mix[0] + mix[1] ? 1 : 2;
    } else {
      const forest = fbm(x / 260 + 11, z / 260 - 4, 3);
      if (forest < -0.05 + rnd() * 0.25 || (dry && rnd() < 1.1 * dry)) continue;
      kind = rnd() < 0.6 ? 0 : 1; if (dry) kind = rnd() < 0.2 ? 1 : 2;
    }
    if (kind !== 2 && inView(x, z)) kind = 2;
    let sc = (0.7 + rnd() * 0.7) * (dry ? 1 - dry * [0.45, 0.62, 0.4][kind] : 1); const rot = rnd() * 6.28;   // arbres bas, buissons ras
    if (M) { const k0 = kind; if ((kind = essence(M, kind, h, V ? V[q] : 0, hash2(Math.round(x * 8), Math.round(z * 8)), hash2(Math.round(z * 8), Math.round(x * 8)), fbm(x / 130, z / 130, 2))) < 0) continue; if (k0 === 2 && kind > 2) sc *= 0.3; }
    if ((kind = besideHouse(dist, x, z, kind, sc)) < 0) continue;
    out[kind].push(x, PLANTE ? pied(tile, u, w, PIED[kind] * sc) - (kind === 2 ? 0.05 : 0.15) : heightOnMesh(tile, u, w) - 0.25 - slope * 0.5, z, sc, rot);
  }
  return M ? regroupe(out) : out;
}

// photo claire et grise (éboulis, roche nue, ex. sommet du Ventoux) : pas d'arbre
export function bareRock(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return r + g + b > 0.3 && mx - mn < mx * 0.28;
}

// bosquets lointains (au-delà de la distance des arbres détaillés) : moins nombreux, plus gros
export function scatterClumps(...a) { return dUnBloc(scatterClumpsG(...a)); }
export function* scatterClumpsG(tile, ox, oz, size, step, terrain) {
  const { H, D, B, st, RC, V, SH } = tile, out = [[], [], [], [], []], M = massifIci(terrain, ox, oz, size);
  if (!RC) return out;
  const dist = buildingDist(terrain, ox, oz, size);
  const dry = terrain.r?.dry || 0;
  let seed = Math.floor(ox * 3.17 + oz * 5.29) | 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967295; };
  for (let a = 0; a < size; a += step) for (let b = 0; b < size; b += step) {
    if (b === 0) yield;
    const u = a + rnd() * step, w = b + rnd() * step;
    const i = Math.min(B - 2, Math.floor(u / st) + 1), j = Math.min(B - 2, Math.floor(w / st) + 1), q = j * B + i;
    if (D[q] < 12 || H[q] < 2 || onBeach(SH, q) || sideRoadClear(ox + u, oz + w) < 3 || inCamp(ox + u, oz + w) || inChurch(ox + u, oz + w) || inSight(ox + u, oz + w) || inRue(ox + u, oz + w, 2.5) || inRock(ox + u, oz + w)) continue;
    const r = RC[q * 3], g = RC[q * 3 + 1], bl = RC[q * 3 + 2], l = r + g + bl, vg = V[q];
    let p = vg >= 1 && vg <= 3 ? 0.9 : vg === 4 || vg === 5 ? 0.6 : (g > r * 0.95 && g > bl * 1.03) ? (l < 0.12 ? 0.7 : l < 0.2 ? 0.35 : 0.08) : bareRock(r, g, bl) ? 0 : 0.03;
    if (dry) p *= (vg && vg <= 4) || g > r * 1.15 ? 1 - 0.8 * dry : Math.max(0.06, 1 - 1.2 * dry);
    if (rnd() > p) continue;
    let kind = vg === 5 || (vg === 0 && l > 0.1) ? 2 : rnd() < 0.35 ? 0 : 1; if (dry && kind !== 2) kind = rnd() < 0.3 ? 1 : 2; if (kind !== 2 && inView(ox + u, oz + w)) kind = 2;
    let sc = ((kind === 2 ? 1.8 : 1.1) + rnd() * 0.6) * (dry ? 1 - dry * 0.5 : 1); const rot = rnd() * 6.28;
    if (M) { const x = ox + u, z = oz + w, k0 = kind; if ((kind = essence(M, kind, H[q], vg, hash2(Math.round(x * 8), Math.round(z * 8)), hash2(Math.round(z * 8), Math.round(x * 8)), fbm(x / 130, z / 130, 2))) < 0) continue; if (k0 === 2 && kind > 2) sc *= 0.25; }
    if ((kind = besideHouse(dist, ox + u, oz + w, kind, sc)) < 0) continue;
    out[kind].push(ox + u, PLANTE ? pied(tile, u, w, PIED[kind] * sc) - 0.15 : heightOnMesh(tile, u, w) - 0.4, oz + w, sc, rot);
  }
  return M ? regroupe(out) : out;
}
