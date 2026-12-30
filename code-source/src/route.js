// Préparation du parcours : lecture GPX -> « pack de parcours »
// (points rééchantillonnés tous les STEP mètres, altitude lissée, pente, cap).
// Ce module ne dépend pas du moteur 3D : la même logique sera reprise dans Unity.
import { wildness, wander, TEST_SURF, WORN_W, OLD_TRACK } from './trackshape.js';
import { aridite, goudronUse } from './climat.js';
import { flattenBumps, liftLow, OLD_BUMPS } from './relief-route.js';
import { recaler } from './passages.js';
import { roundHairpins, OLD_HAIRPINS } from './epingles.js';

const orig2ll = (pts) => pts[pts.length >> 1];   // milieu du parcours : sert à connaître le climat
export const STEP = 5; // m entre deux échantillons
const OLD_REPEATS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldpassages');   // essais : recalage des passages répétés d'avant
const OLD_TURNS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldturns');   // essais : détection des demi-tours d'avant la 11.30

export function parseGPX(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  let nodes = [...doc.getElementsByTagName('trkpt')];
  if (!nodes.length) nodes = [...doc.getElementsByTagName('rtept')];
  const pts = [];
  for (const n of nodes) {
    const lat = parseFloat(n.getAttribute('lat'));
    const lon = parseFloat(n.getAttribute('lon'));
    const e = n.getElementsByTagName('ele')[0];
    const ele = e ? parseFloat(e.textContent) : NaN;
    if (isFinite(lat) && isFinite(lon)) pts.push([lat, lon, ele]);
  }
  const nameEl = doc.getElementsByTagName('name')[0];
  return { name: nameEl ? nameEl.textContent.trim() : 'Parcours', pts };
}

function gaussSmooth(arr, sigmaSamples) {
  if (sigmaSamples <= 0) return Float64Array.from(arr);
  const r = Math.ceil(sigmaSamples * 3), n = arr.length;
  const k = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * sigmaSamples * sigmaSamples)));
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, w = 0;
    for (let j = -r; j <= r; j++) {
      const idx = i + j;
      if (idx < 0 || idx >= n) continue;
      s += arr[idx] * k[j + r]; w += k[j + r];
    }
    out[i] = s / w;
  }
  return out;
}

export function buildRoute(gpx) {
  const orig = [];
  let pts = gpx.pts.filter((p, i, a) => { const k = i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]; if (k) orig.push(i); return k; });
  if (pts.length < 2) throw new Error('Le fichier GPX ne contient pas assez de points.');
  // altitudes manquantes : interpolation simple
  if (pts.some(p => !isFinite(p[2]))) {
    const known = pts.map((p, i) => [i, p[2]]).filter(q => isFinite(q[1]));
    pts = pts.map((p, i) => {
      if (isFinite(p[2])) return p;
      if (!known.length) return [p[0], p[1], 0];
      let a = known[0], b = known[known.length - 1];
      for (const q of known) { if (q[0] <= i) a = q; if (q[0] >= i) { b = q; break; } }
      const t = b[0] === a[0] ? 0 : (i - a[0]) / (b[0] - a[0]);
      return [p[0], p[1], a[1] + (b[1] - a[1]) * t];
    });
  }
  const lat0 = pts[0][0], lon0 = pts[0][1];
  const kx = Math.cos(lat0 * Math.PI / 180) * 111320, kz = 110540;
  // coordonnées locales en mètres : x = est, z = -nord (repère three.js)
  const raw = pts.map(p => [(p[1] - lon0) * kx, -(p[0] - lat0) * kz, p[2]]);
  const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = cum[cum.length - 1];
  const n = Math.floor(total / STEP) + 1;
  const X = new Float64Array(n), Z = new Float64Array(n), E = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const d = i * STEP;
    while (j < raw.length - 2 && cum[j + 1] < d) j++;
    const seg = cum[j + 1] - cum[j] || 1, t = Math.min(1, Math.max(0, (d - cum[j]) / seg));
    X[i] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * t;
    Z[i] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * t;
    E[i] = raw[j][2] + (raw[j + 1][2] - raw[j][2]) * t;
  }
  const bridges = findBridges(X, Z, E, n, gpx.ponts, lat0, lon0, kx, kz), br = new Uint16Array(n);   // br[i] = 1 + n° du pont sous l'échantillon i
  bridges.forEach((b, k) => { for (let i = Math.ceil(b.s0 / STEP); i <= b.s1 / STEP; i++) br[i] = k + 1; });
  // lissage : tracé léger (on garde les virages), altitude plus fort (bruit GPS/MNT)
  const xs = gaussSmooth(X, 2.4), zs = gaussSmooth(Z, 2.4);
  const es = gaussSmooth(E, 20 / STEP);
  // revêtement (packs) : [[indice du point d'origine, code, largeur m ?], …] → code et largeur par échantillon
  // 0 asphalte, 1 gravier, 2 terre / piste, 3 sentier, 4 pavés
  const surf = new Uint8Array(n), surfW = new Float32Array(n);
  if (Array.isArray(gpx.surface) && gpx.surface.length) {
    const segs = gpx.surface.map(q => { let k = 0; while (k < orig.length - 1 && orig[k] < q[0]) k++; return [cum[k], q[1] | 0, +q[2] || 0]; }).sort((a, b) => a[0] - b[0]);
    let m = 0;
    for (let i = 0; i < n; i++) { const d = i * STEP; while (m < segs.length - 1 && segs[m + 1][0] <= d) m++; if (segs[m][0] <= d || m === 0) { surf[i] = Math.min(4, segs[m][1]); surfW[i] = segs[m][2]; } }
  }
  if (TEST_SURF) surf.fill(TEST_SURF);   // essais : ?surf=
  const fix = OLD_BUMPS ? null : flattenBumps(es, STEP, (i) => surf[i] > 0 || br[i] > 0);   // fausses bosses du modèle de terrain
  const low = liftLow(es);   // jamais sous le niveau de la mer
  if (!OLD_HAIRPINS) roundHairpins(xs, zs, es, n, STEP, (i) => surf[i] > 0 || br[i] > 0);   // épingles trop pointues : rayon d'une vraie route
  const dup = OLD_REPEATS ? snapRepeats(xs, zs, es, n) : recaler(xs, zs, es, n, (i, j) => { surf[i] = surf[j]; surfW[i] = surfW[j]; });   // même route : même revêtement
  const turns = uTurns(xs, zs, es, dup, n);
  const clip = splitClips(xs, zs, turns, n);
  const mi = gpx.climat || orig2ll(pts), dry = OLD_TRACK ? 0 : aridite(mi[0], mi[1]), worn = !OLD_TRACK && goudronUse(mi[0], mi[1]);
  if (worn) for (let i = 0; i < n; i++) if (!surf[i] && !(surfW[i] > 2)) surfW[i] = WORN_W;   // largeur inconnue : petite route
  const wild = wildness(surf, br, clip, n, STEP); wander(xs, zs, surf, wild, n);   // pistes : l'axe serpente un peu (gravel.js)
  const grade = new Float32Array(n), head = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 8), b = Math.min(n - 1, i + 8); // pente sur 80 m : pas d'à-coups au home-trainer
    const dist = (b - a) * STEP || 1;
    grade[i] = Math.max(-0.2, Math.min(0.2, (es[b] - es[a]) / dist));
    const c = Math.max(0, i - 2), d = Math.min(n - 1, i + 2);
    head[i] = Math.atan2(xs[d] - xs[c], zs[d] - zs[c]);
  }
  let up = 0, down = 0;
  for (let i = 1; i < n; i++) { const dz = es[i] - es[i - 1]; if (dz > 0) up += dz; else down -= dz; }
  const upCum = new Float32Array(n);
  for (let i = 1; i < n; i++) upCum[i] = upCum[i - 1] + Math.max(0, es[i] - es[i - 1]);
  let minE = Infinity, maxE = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    minE = Math.min(minE, es[i]); maxE = Math.max(maxE, es[i]);
    minX = Math.min(minX, xs[i]); maxX = Math.max(maxX, xs[i]);
    minZ = Math.min(minZ, zs[i]); maxZ = Math.max(maxZ, zs[i]);
  }
  return {
    name: gpx.name, lat0, lon0, n, step: STEP, length: (n - 1) * STEP,
    x: Float32Array.from(xs), z: Float32Array.from(zs), e: Float32Array.from(es),
    grade, head, upCum, up, down, minE, maxE, bounds: { minX, maxX, minZ, maxZ }, surf, surfW, wild, dry, worn, offroad: surf.some(c => c > 0), dup, turns, clip, bridges, br, fix, low,
  };
}

// Ponts empruntés par le parcours (12.63). Le relief IGN est celui du sol : au milieu d'un pont, l'altitude du parcours
// plongeait dans la rivière. Les ponts connus (waterdata.js) sont retrouvés sur le tracé, et la chaussée y passe droit
// d'une rive à l'autre (E corrigé sur place). list = { la0, lo0, B: [[largeur, z début, z fin, q…]…] }
function findBridges(X, Z, E, n, list, lat0, lon0, kx, kz) {
  if (!list || !list.B || !list.B.length) return [];
  const C = 50, G = new Map(), key = (a, b) => a * 100003 + b, ox = (list.lo0 - lon0) * kx, oz = -(list.la0 - lat0) * kz, hits = [], fx = kx / (Math.cos(list.la0 * Math.PI / 180) * 111320);   // fx : les mètres est-ouest de la liste sont mesurés à sa propre latitude
  for (let i = 0; i < n; i++) { const k = key(Math.floor(X[i] / C), Math.floor(Z[i] / C)), a = G.get(k); a ? a.push(i) : G.set(k, [i]); }
  const TOL = 9;
  // point du parcours le plus proche de (x, z) parmi i0..i1, en mètres depuis le départ
  const foot = (x, z, i0, i1) => {
    let best = Infinity, s = 0;
    for (let i = Math.max(0, i0); i < Math.min(n - 1, i1); i++) {
      const vx = X[i + 1] - X[i], vz = Z[i + 1] - Z[i], ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - X[i]) * vx + (z - Z[i]) * vz) / ll)) : 0, d = Math.hypot(x - X[i] - vx * t, z - Z[i] - vz * t);
      if (d < best) { best = d; s = (i + t) * STEP; }
    }
    return [s, best];
  };
  for (const b of list.B) {
    const P = []; let x = 0, z = 0; for (let i = 3; i + 1 < b.length; i += 2) { x += b[i]; z += b[i + 1]; P.push([x / 4 * fx + ox, z / 4 + oz]); }
    if (P.length < 2) continue;
    let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (L < 3 || L > 4000) continue;
    const A = P[0], Q = P[P.length - 1], near = [];
    for (let a = Math.floor(A[0] / C) - 1; a <= Math.floor(A[0] / C) + 1; a++) for (let c = Math.floor(A[1] / C) - 1; c <= Math.floor(A[1] / C) + 1; c++) for (const i of G.get(key(a, c)) || []) if (Math.hypot(X[i] - A[0], Z[i] - A[1]) < TOL + STEP) near.push(i);
    near.sort((a, c) => a - c);
    // chaque passage du parcours à l'entrée du pont (aller-retour : deux), puis l'autre bout, à la bonne distance
    for (let k = 0; k < near.length;) {
      let m = k; while (m + 1 < near.length && near[m + 1] - near[m] < 4) m++;
      const [sa, da] = foot(A[0], A[1], near[k] - 1, near[m] + 2); k = m + 1; if (da > TOL) continue;
      for (const dir of [1, -1]) {
        const i = Math.round((sa + dir * L) / STEP), w = 2 + Math.ceil(L * 0.06 / STEP), [sb, db] = foot(Q[0], Q[1], i - w, i + w + 1);
        if (db > TOL || Math.abs(Math.abs(sb - sa) - L) > 4 + L * 0.12) continue;
        const mid = P[P.length >> 1]; if (P.length > 2 && foot(mid[0], mid[1], Math.floor(Math.min(sa, sb) / STEP) - 1, Math.ceil(Math.max(sa, sb) / STEP) + 1)[1] > TOL + 3) continue;
        hits.push(sb > sa ? { s0: sa, s1: sb, w: b[0], z0: b[1], z1: b[2], d: da + db } : { s0: sb, s1: sa, w: b[0], z0: b[2], z1: b[1], d: da + db }); break;
      }
    }
  }
  // deux chaussées côte à côte, pont en plusieurs morceaux : un seul pont
  const at = (s) => { const f = Math.max(0, Math.min(n - 1.001, s / STEP)), i = Math.floor(f); return E[i] + (E[i + 1] - E[i]) * (f - i); };
  // un pont qui passe au-dessus du parcours et le longe n'est pas le sien : son tablier est bien plus haut que la route aux deux bouts
  const ok = hits.filter(h => !(h.z0 != null && h.z1 != null && Math.min(h.z0 - at(h.s0 - 8), h.z1 - at(h.s1 + 8)) > 5)).sort((a, b) => a.s0 - b.s0), out = [];
  for (const h of ok) {
    const p = out[out.length - 1];
    if (p && h.s0 < p.s1 + 8) { if (h.s1 > p.s1) { p.s1 = h.s1; p.z1 = h.z1; } p.w = Math.max(p.w, h.w); } else out.push({ ...h });
  }
  for (const h of out) {
    h.s0 = Math.max(0, h.s0); h.s1 = Math.min((n - 1) * STEP, h.s1);
    // altitude du tablier aux deux rives : mesure de l'IGN si elle concorde avec le parcours, sinon le parcours juste avant et juste après
    const end = (s, dir, z) => { const e = Math.max(at(s), at(s + dir * 8)); return z != null && z > e - 1.5 && z < e + 8 ? z : e; };
    const e0 = end(h.s0, -1, h.z0), e1 = end(h.s1, 1, h.z1), d0 = Math.max(0, e0 - at(h.s0)), d1 = Math.max(0, e1 - at(h.s1)), R = 60;
    const i0 = Math.ceil(h.s0 / STEP), i1 = Math.floor(h.s1 / STEP), r0 = Math.max(10, Math.min(R, d0 * 15)), r1 = Math.max(10, Math.min(R, d1 * 15));
    for (let i = Math.max(0, Math.floor((h.s0 - r0) / STEP)); i < i0; i++) E[i] += d0 * Math.max(0, 1 - (h.s0 - i * STEP) / r0);   // rampes d'accès
    for (let i = i1 + 1; i < Math.min(n, (h.s1 + r1) / STEP); i++) E[i] += d1 * Math.max(0, 1 - (i * STEP - h.s1) / r1);
    for (let i = i0; i <= i1; i++) E[i] = Math.max(E[i], e0 + (e1 - e0) * (i * STEP - h.s0) / (h.s1 - h.s0 || 1));
  }
  return out;
}

// endroit le plus proche (vers l'arrière) où l'on peut planter un panneau : pas sur un pont
export function offBridge(r, s) {
  for (const b of r.bridges || []) if (s > b.s0 - 4 && s < b.s1 + 4) return Math.max(0, b.s0 - 6);
  return s;
}

// État interpolé à une distance s (m) du départ
export function sampleAt(r, s) {
  const f = Math.max(0, Math.min(r.n - 1.0001, s / r.step));
  const i = Math.floor(f), t = f - i;
  const lerp = (A) => A[i] + (A[i + 1] - A[i]) * t;
  let h0 = r.head[i], h1 = r.head[i + 1];
  let dh = h1 - h0; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI;
  return { x: lerp(r.x), z: lerp(r.z), e: lerp(r.e), grade: lerp(r.grade), head: h0 + dh * t, up: lerp(r.upCum), surf: r.surf ? r.surf[t < 0.5 ? i : i + 1] : 0 };
}

// Passages répétés sur la même route (aller-retour sur un col, boucle refaite) : le 2e passage du GPS est décalé
// de quelques mètres, ce qui dessinait deux routes superposées. On recale le 2e passage sur le 1er (même chaussée,
// même altitude), avec un fondu de 40 m à l'entrée et à la sortie. dup[i] = 1 : échantillon posé sur un passage antérieur.
function snapRepeats(X, Z, E, n) {
  const dup = new Uint8Array(n), CELL = 20, R = 10, grid = new Map();
  const key = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  const dirOf = (i) => { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  const tx = new Float64Array(n), tz = new Float64Array(n), te = new Float64Array(n), hit = new Uint8Array(n);
  const ins = []; // indices insérés dans la grille avec un retard (on ne se recale que sur un passage déjà fait)
  for (let i = 0; i < n; i++) {
    // le point i - 8 devient disponible (au moins 40 m derrière)
    const k0 = i - 8; if (k0 >= 0) { const kk = key(X[k0], Z[k0]); let c = grid.get(kk); if (!c) grid.set(kk, c = []); c.push(k0); }
    const [dx, dz] = dirOf(i), cx = Math.floor(X[i] / CELL), cz = Math.floor(Z[i] / CELL);
    let best = -1, bd = R * R;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = grid.get((cx + a) + ',' + (cz + b)); if (!c) continue;
      for (const j of c) {
        const d2 = (X[j] - X[i]) ** 2 + (Z[j] - Z[i]) ** 2; if (d2 >= bd) continue;
        const [ex, ez] = dirOf(j), cos = dx * ex + dz * ez;
        // même route : parallèle (même sens et au moins 300 m plus tôt, ou sens inverse : demi-tour)
        if (Math.abs(cos) < 0.8 || (cos > 0 && i - j < 60)) continue;
        if (Math.abs(E[j] - E[i]) > 4) continue;   // pont, lacet voisin plus haut ou plus bas : pas la même route
        best = j; bd = d2;
      }
    }
    if (best < 0) continue;
    // projection sur le segment [best-1, best+1] du 1er passage
    const j0 = Math.max(0, best - 1), j1 = Math.min(n - 1, best + 1), sx = X[j1] - X[j0], sz = Z[j1] - Z[j0], L2 = sx * sx + sz * sz || 1;
    const t = Math.max(0, Math.min(1, ((X[i] - X[j0]) * sx + (Z[i] - Z[j0]) * sz) / L2));
    tx[i] = X[j0] + sx * t; tz[i] = Z[j0] + sz * t; te[i] = E[j0] + (E[j1] - E[j0]) * t; hit[i] = 1;
  }
  // morceaux trop courts (< 100 m) ignorés : croisements, épingles
  for (let i = 0; i < n;) {
    if (!hit[i]) { i++; continue; }
    let j = i; while (j < n && hit[j]) j++;
    if (j - i < 20) for (let k = i; k < j; k++) hit[k] = 0;
    i = j;
  }
  // poids avec fondu (8 échantillons = 40 m) puis recalage
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) if (hit[i]) {
    let a = 0; while (a < 8 && i - a - 1 >= 0 && hit[i - a - 1]) a++;
    let b = 0; while (b < 8 && i + b + 1 < n && hit[i + b + 1]) b++;
    w[i] = Math.min(1, (Math.min(a, b) + 1) / 8);
  }
  for (let i = 0; i < n; i++) if (w[i] > 0) {
    const f = w[i] * w[i] * (3 - 2 * w[i]);
    X[i] += (tx[i] - X[i]) * f; Z[i] += (tz[i] - Z[i]) * f; E[i] += (te[i] - E[i]) * f;
    if (w[i] >= 1) dup[i] = 1;
  }
  return dup;
}

// demi-tour sur place (aller-retour, sommet d'un col) : le tracé fait un petit rond-point (sens inverse des aiguilles
// d'une montre, terre-plein à gauche) au lieu d'un virage en épingle de 180° sur lui-même. Renvoie les terre-pleins.
export const TURN_R = 9;
function uTurns(xs, zs, es, dup, n) {
  const out = [], K = 6, R = TURN_R, T = 7;
  let last = -1e9;
  for (let i = K; i < n - K; i++) {
    if (i - last < 60) continue;
    const ax = xs[i] - xs[i - K], az = zs[i] - zs[i - K], bx = xs[i + K] - xs[i], bz = zs[i + K] - zs[i];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la < K * STEP * 0.6 || lb < K * STEP * 0.6) continue;
    if ((ax * bx + az * bz) / (la * lb) > -0.9) continue;
    // sommet : le point le plus avancé dans le sens de l'aller
    const ux = ax / la, uz = az / la, wx = uz, wz = -ux;   // u : sens de l'aller, w : à gauche
    let A = i, bv = -1e9;
    for (let k = i - K; k <= i + K; k++) { const v = (xs[k] - xs[i - K]) * ux + (zs[k] - zs[i - K]) * uz; if (v > bv) { bv = v; A = k; } }
    // 11.30 (Patrick, dernier virage du Ventoux) : une épingle très serrée (180° en 60 m) passait pour un demi-tour et
    // devenait un petit rond-point coupé en deux (rampe de demi-chaussée dans le vide). Vrai demi-tour = l'aller et le
    // retour repassent au même endroit : à 30 m du sommet de part et d'autre, même point et même altitude. Épingle :
    // les deux branches sont écartées (≥ 10 m) et décalées en hauteur (la route monte).
    if (!OLD_TURNS && A - K >= 0 && A + K < n && (Math.hypot(xs[A - K] - xs[A + K], zs[A - K] - zs[A + K]) > 8 || Math.abs(es[A - K] - es[A + K]) > 2.5)) continue;
    const na = Math.max(4, Math.round(Math.PI * R / STEP)), a0 = A - Math.floor(na / 2), a1 = a0 + na;
    if (a0 - T < 1 || a1 + T > n - 2) continue;
    const cx = xs[A] - ux * R * 0.35, cz = zs[A] - uz * R * 0.35;
    const Q = (th) => [cx + R * (Math.cos(th) * ux + Math.sin(th) * wx), cz + R * (Math.cos(th) * uz + Math.sin(th) * wz)];
    const q0 = Q(-Math.PI / 2), q1 = Q(Math.PI / 2);
    const d0 = [q0[0] - xs[a0], q0[1] - zs[a0]], d1 = [q1[0] - xs[a1], q1[1] - zs[a1]];
    for (let t = 1; t <= T; t++) {   // raccords : la route s'écarte peu à peu vers le rond-point
      const f = 1 - t / T, g = f * f * (3 - 2 * f);
      xs[a0 - t] += d0[0] * g; zs[a0 - t] += d0[1] * g;
      xs[a1 + t] += d1[0] * g; zs[a1 + t] += d1[1] * g;
    }
    for (let k = a0; k <= a1; k++) { const q = Q(-Math.PI / 2 + Math.PI * (k - a0) / na); xs[k] = q[0]; zs[k] = q[1]; }
    for (let k = a0 - T - 4; k <= a1 + T + 4; k++) if (k >= 0 && k < n) dup[k] = 0;
    out.push({ x: cx, z: cz, e: es[A], r: R - 3.2 - 0.5, s: a0 * STEP, s1: a1 * STEP });
    last = i = a1 + T;
  }
  return out;
}

// Entrée du rond-point de demi-tour : l'aller et le retour se séparent en Y. Dessinés en entier, les deux rubans se
// chevauchaient (lignes de rive qui se croisent en X, scintillement). clip[i] = décalage latéral (m, < 0 = à gauche)
// au-delà duquel la chaussée de l'échantillon i n'est pas dessinée : la ligne médiane entre les deux branches.
// NaN = pas de coupe. Chaque branche a l'autre à sa gauche (rond-point dans le sens inverse des aiguilles d'une montre).
function splitClips(xs, zs, turns, n) {
  const clip = new Float32Array(n).fill(NaN), Z = 14, MAXC = 5;   // Z échantillons (70 m) de chaque côté
  const dirAt = (i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  for (const u of turns) {
    const a0 = Math.round(u.s / STEP), a1 = Math.round(u.s1 / STEP);
    const A = [Math.max(1, a0 - Z), a0], B = [a1, Math.min(n - 2, a1 + Z)];
    for (const [[i0, i1], [j0, j1]] of [[A, B], [B, A]]) {
      for (let i = i0; i <= i1; i++) {
        // point le plus proche sur l'autre branche (segments)
        let bd = Infinity, bx = 0, bz = 0;
        for (let j = j0; j < j1; j++) {
          const sx = xs[j + 1] - xs[j], sz = zs[j + 1] - zs[j], L2 = sx * sx + sz * sz || 1;
          const t = Math.max(0, Math.min(1, ((xs[i] - xs[j]) * sx + (zs[i] - zs[j]) * sz) / L2));
          const px = xs[j] + sx * t, pz = zs[j] + sz * t, d = (px - xs[i]) ** 2 + (pz - zs[i]) ** 2;
          if (d < bd) { bd = d; bx = px; bz = pz; }
        }
        const [dx, dz] = dirAt(i), px = -dz, pz = dx;   // p = droite de la chaussée (comme road.js)
        const off = (bx - xs[i]) * px + (bz - zs[i]) * pz, fw = (bx - xs[i]) * dx + (bz - zs[i]) * dz;
        if (Math.abs(fw) > 6 || Math.abs(off) / 2 > MAXC) continue;   // l'autre branche est loin : pas de coupe
        clip[i] = -Math.abs(off) / 2;
      }
    }
  }
  // 11.34 (Patrick, dernière épingle du Ventoux : bord qui casse en escalier) : la coupe passait d'un coup de la chaussée
  // entière à la demi-chaussée ; elle se resserre maintenant progressivement sur 40 m à chaque bout de la zone
  if (!OLD_TURNS) for (let i = 0; i < n;) {
    if (Number.isNaN(clip[i])) { i++; continue; }
    let j = i; while (j < n && !Number.isNaN(clip[j])) j++;
    const F = 8;
    for (let k = i; k < j; k++) { const d = Math.min(k - i, j - 1 - k); if (d < F) { const t = (d + 1) / (F + 1), f = t * t * (3 - 2 * t); clip[k] = -3.4 + (clip[k] + 3.4) * f; } }
    i = j;
  }
  return clip;
}
