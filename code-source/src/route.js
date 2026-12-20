// Préparation du parcours : lecture GPX -> « pack de parcours »
// (points rééchantillonnés tous les STEP mètres, altitude lissée, pente, cap).
// Ce module ne dépend pas du moteur 3D : la même logique sera reprise dans Unity.

export const STEP = 5; // m entre deux échantillons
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
  // lissage : tracé léger (on garde les virages), altitude plus fort (bruit GPS/MNT)
  const xs = gaussSmooth(X, 2.4), zs = gaussSmooth(Z, 2.4);
  const es = gaussSmooth(E, 20 / STEP);
  const dup = snapRepeats(xs, zs, es, n);
  const turns = uTurns(xs, zs, es, dup, n);
  const clip = splitClips(xs, zs, turns, n);
  const grade = new Float32Array(n), head = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 8), b = Math.min(n - 1, i + 8); // pente sur 80 m : pas d'à-coups au home-trainer
    const dist = (b - a) * STEP || 1;
    grade[i] = Math.max(-0.2, Math.min(0.2, (es[b] - es[a]) / dist));
    const c = Math.max(0, i - 2), d = Math.min(n - 1, i + 2);
    head[i] = Math.atan2(xs[d] - xs[c], zs[d] - zs[c]);
  }
  // revêtement (packs) : [[indice du point d'origine, code, largeur m ?], …] → code et largeur par échantillon
  // 0 asphalte, 1 gravier, 2 terre / piste, 3 sentier, 4 pavés
  const surf = new Uint8Array(n), surfW = new Float32Array(n);
  if (Array.isArray(gpx.surface) && gpx.surface.length) {
    const segs = gpx.surface.map(q => { let k = 0; while (k < orig.length - 1 && orig[k] < q[0]) k++; return [cum[k], q[1] | 0, +q[2] || 0]; }).sort((a, b) => a[0] - b[0]);
    let m = 0;
    for (let i = 0; i < n; i++) { const d = i * STEP; while (m < segs.length - 1 && segs[m + 1][0] <= d) m++; if (segs[m][0] <= d || m === 0) { surf[i] = Math.min(4, segs[m][1]); surfW[i] = segs[m][2]; } }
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
    grade, head, upCum, up, down, minE, maxE, bounds: { minX, maxX, minZ, maxZ }, surf, surfW, offroad: surf.some(c => c > 0), dup, turns, clip,
  };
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
