// Épingles arrondies (Patrick, 2026-12-30, descente de la Lombarde sur le parcours des 7 Majeurs : « les épingles à cheveux sont mal
// représentées »). Sans three : testable sous node. Un GPX tracé sur une carte n'a que quelques points par épingle et le lissage du
// tracé raccourcit encore la boucle : l'axe tournait sur 2 à 5 m de rayon, moins que la demi-chaussée (rive en angle vif, lignes
// pliées). Une vraie épingle de col tourne sur 8 à 12 m à l'axe. Là où le rayon est trop court, les points sont écartés jusqu'à
// RMIN en gardant leur espacement : la longueur du parcours, les km et les altitudes ne changent pas.
export const OLD_HAIRPINS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldepingles');   // essais : épingles d'avant
export const RMIN = 8.5;          // m, à l'axe
const RCONTRE = 24;               // m : contre-courbe avant et après (la route s'écarte un peu pour prendre le virage), bien plus douce
const MARGE = 18;                 // échantillons libres de part et d'autre (90 m)
const DMAX = 9;                   // m : on ne s'éloigne jamais plus du tracé

const rayon = (X, Z, i) => {
  const ax = X[i] - X[i - 1], az = Z[i] - Z[i - 1], bx = X[i + 1] - X[i], bz = Z[i + 1] - Z[i], l = (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2;
  const t = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)); return t < 1e-6 ? 1e9 : l / t;
};
const virage = (X, Z, a, b) => { let t = 0; for (let i = a; i <= b; i++) { const ax = X[i] - X[i - 1], az = Z[i] - Z[i - 1], bx = X[i + 1] - X[i], bz = Z[i + 1] - Z[i]; t += Math.atan2(ax * bz - az * bx, ax * bx + az * bz); } return t; };

// corrige X, Z sur place ; keep(i) : point à ne pas déplacer (piste, pont). Rend la liste des épingles refaites [début, fin].
export function roundHairpins(X, Z, E, n, step, keep = () => false) {
  const out = [];
  for (let i = 2; i < n - 2; i++) {
    if (rayon(X, Z, i) >= RMIN) continue;
    let b = i; for (let k = i + 1; k < Math.min(n - 2, b + 5); k++) if (rayon(X, Z, k) < RMIN) b = k;
    const i0 = i, a = Math.max(1, i0 - MARGE), c = Math.min(n - 2, b + MARGE); i = b;
    if (c - b < 5 || i0 - a < 5) continue;
    if (Math.abs(virage(X, Z, Math.max(2, i0 - 4), Math.min(n - 3, b + 4))) < 1.75) continue;   // moins de 100° : simple virage de ville
    let non = false; for (let k = a; k <= c && !non; k++) non = keep(k); if (non) continue;
    const m = (i0 + b) >> 1, p = Math.max(0, m - 6), q = Math.min(n - 1, m + 6);
    if (Math.hypot(X[p] - X[q], Z[p] - Z[q]) < 8 && Math.abs(E[p] - E[q]) < 2.5) continue;   // demi-tour sur place : rond-point (uTurns, route.js)
    const sens = Math.sign(virage(X, Z, Math.max(2, i0 - 4), Math.min(n - 3, b + 4)));
    if (arrondir(X, Z, a, c, step, sens)) out.push([a, c]);
  }
  return out;
}

function arrondir(X, Z, a, c, step, sens) {
  const n = c - a + 1, x = new Float64Array(n), z = new Float64Array(n), ox = new Float64Array(n), oz = new Float64Array(n);
  for (let i = 0; i < n; i++) { x[i] = ox[i] = X[a + i]; z[i] = oz[i] = Z[a + i]; }
  const corde = (R, k) => 2 * R * Math.sin(k * step / (2 * R));   // corde de k pas sur un cercle de rayon R
  const S = [2, 3, 4, 6].map(k => [k, k < 5 ? corde(RMIN * 1.04, k) : 0, corde(RCONTRE, k)]);
  const mv = (i, dx, dz) => { if (i > 1 && i < n - 2) { x[i] += dx; z[i] += dz; } };
  for (let it = 0; it < 900; it++) {
    for (const [k, c1, c2] of S) for (let i = 0; i + k < n; i++) {   // les points d'une boucle trop serrée se repoussent
      const dx = x[i + k] - x[i], dz = z[i + k] - z[i], d = Math.hypot(dx, dz) || 1e-6, m = i + (k >> 1), t = dx * (z[m] - z[i]) - dz * (x[m] - x[i]);
      const c0 = t * sens > 0 ? c2 : c1; if (d >= c0) continue;
      const f = (c0 - d) / d * 0.25; mv(i, -dx * f, -dz * f); mv(i + k, dx * f, dz * f);
    }
    for (let i = 0; i + 1 < n; i++) {   // espacement gardé
      const dx = x[i + 1] - x[i], dz = z[i + 1] - z[i], d = Math.hypot(dx, dz) || 1e-6, t = d > step ? step : Math.max(d, step * 0.97), f = (d - t) / d * 0.5; mv(i, dx * f, dz * f); mv(i + 1, -dx * f, -dz * f);
    }
    if (it < 800) for (let i = 2; i < n - 2; i++) { const g = 0.03; mv(i, ((x[i - 1] + x[i + 1]) / 2 - x[i]) * g, ((z[i - 1] + z[i + 1]) / 2 - z[i]) * g); }   // pas de zigzag
    for (let i = 2; i < n - 2; i++) { const dx = x[i] - ox[i], dz = z[i] - oz[i], d = Math.hypot(dx, dz), e = Math.min(i, n - 1 - i) / 8, m = DMAX * Math.min(1, e * e); if (d > m) { x[i] = ox[i] + dx * m / d; z[i] = oz[i] + dz * m / d; } }
  }
  let r0 = 1e9, r1 = 1e9; for (let i = 1; i < n - 1; i++) { r0 = Math.min(r0, rayon(ox, oz, i)); r1 = Math.min(r1, rayon(x, z, i)); }
  if (!(r1 > r0 * 1.15)) return false;
  for (let i = 0; i < n; i++) { X[a + i] = x[i]; Z[a + i] = z[i]; }
  return true;
}
export const _rayon = rayon;
