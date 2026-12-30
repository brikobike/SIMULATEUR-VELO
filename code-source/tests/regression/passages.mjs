// Une route parcourue plusieurs fois = une seule chaussée (Patrick, 2026-12-30, Toulon, aller-retour du Mourillon au Cap Brun : la même
// route dessinée deux fois côte à côte, à deux hauteurs, là où le GPS du retour s'écartait de plus de 10 m de celui de l'aller).
// Sans navigateur : tracés inventés, dérive du GPS simulée. Et jamais deux vraies routes réunies : lacets, bifurcation, pont.
import { recaler } from '../../src/passages.js';
let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const PAS = 5;
// tracé : liste de [longueur (m), virage total (rad)] ; pente en %
const trace = (seg, pente = 3) => { const P = []; let x = 0, z = 0, h = 0, e = 100; for (const [L, a] of seg) { const n = Math.round(L / PAS); for (let i = 0; i < n; i++) { P.push([x, z, e]); h += a / n; x += Math.sin(h) * PAS; z += Math.cos(h) * PAS; e += PAS * pente / 100; } } return P; };
const derive = (P, s, graine) => { let k = graine, tx = 0, tz = 0, nx = 0, nz = 0; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647 - 0.5; }; return P.map(([x, z, e]) => { tx = tx * 0.96 + r() * 0.97 * s; tz = tz * 0.96 + r() * 0.97 * s; nx += (tx - nx) * 0.15; nz += (tz - nz) * 0.15; return [x + nx, z + nz, e + nx * 0.12]; }); };
const mesure = (P) => {
  const n = P.length, X = Float64Array.from(P, p => p[0]), Z = Float64Array.from(P, p => p[1]), E = Float64Array.from(P, p => p[2]), dup = recaler(X, Z, E, n);
  let marche = 0, pas = [9, 0], bouge = 0; for (let i = 0; i < n; i++) { bouge = Math.max(bouge, Math.hypot(X[i] - P[i][0], Z[i] - P[i][1])); if (i) { marche = Math.max(marche, Math.abs(E[i] - E[i - 1])); const d = Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); pas = [Math.min(pas[0], d), Math.max(pas[1], d)]; } }
  const ecart = (i, a, b) => { let m = 1e9; for (let j = a; j < b; j++) { const vx = X[j + 1] - X[j], vz = Z[j + 1] - Z[j], t = Math.max(0, Math.min(1, ((X[i] - X[j]) * vx + (Z[i] - Z[j]) * vz) / (vx * vx + vz * vz || 1))); m = Math.min(m, Math.hypot(X[i] - X[j] - vx * t, Z[i] - Z[j] - vz * t)); } return m; };
  return { dup, marche, pas, bouge, ecart, n };
};
const route = trace([[400, 0], [200, 1.2], [500, -0.8], [120, 1.5], [700, 0.4], [300, -2], [600, 0.6], [900, -0.5]]);
for (const s of [3, 5, 7]) {
  let pire = 0, loin = 0, marche = 0, p0 = 9, p1 = 0;
  for (let g = 1; g <= 12; g++) {
    const m = route.length, R = mesure([...derive(route, s, g * 77), ...derive([...route].reverse(), s, g * 991)]);
    for (let i = m + 25; i < R.n - 12; i++) { const d = R.ecart(i, 0, m - 1); pire = Math.max(pire, d); if (d > 1) loin++; } marche = Math.max(marche, R.marche); p0 = Math.min(p0, R.pas[0]); p1 = Math.max(p1, R.pas[1]);
  }
  const part = loin * PAS / (12 * route.length * PAS);
  dit(`aller-retour, GPS imprécis de ${s} m : une seule chaussée`, part < (s > 6 ? 0.03 : 0.005) && marche < 2.5, `${(part * 100).toFixed(1)} % en double, marche ${marche.toFixed(2)} m, points tous les ${p0.toFixed(1)} à ${p1.toFixed(1)} m`);
}
{ // trois tours d'un circuit
  const T = trace([[500, 1.571], [300, 1.571], [500, 1.571], [300, 1.571]], 0), m = T.length, R = mesure([1, 2, 3].flatMap(g => derive(T, 4, g * 313))); let k = 0; for (let i = m + 12; i < R.n - 12; i++) if (R.ecart(i, 0, m - 1) > 1) k++;
  dit('trois tours du même circuit : une seule chaussée', k < R.n * 0.02, `${k * PAS} m en double`); }
{ // lacets d'un col : branches à 17 m l'une de l'autre, 7 % : jamais réunies
  const L = []; for (let k = 0; k < 8; k++) L.push([180, 0], [27, k % 2 ? 3.14 : -3.14]); const R = mesure(trace(L, 7)); dit('lacets d’un col : jamais réunis', !R.dup.some(Boolean) && R.bouge < 0.01); }
{ // deux routes parallèles à 80 m
  const A = trace([[800, 0], [126, 3.14], [800, 0]], 0), R = mesure(A); dit('deux routes parallèles à 80 m : jamais réunies', !R.dup.some(Boolean)); }
{ // bifurcation : même route 600 m, puis chacun la sienne
  const a = trace([[600, 0], [100, 0.5], [600, 0]], 0), b = trace([[600, 0], [100, -0.5], [600, 0]], 0), R = mesure([...a, ...trace([[500, 0]], 0).map(p => [p[0] + 900, p[1], p[2]]), ...b]), k = a.length + 100; let s = 0; for (let i = k; i < k + 100; i++) s += R.dup[i]; let f = 0; for (let i = k + 150; i < R.n; i++) f += R.dup[i];
  dit('bifurcation : réunis sur le tronc commun, séparés ensuite', s > 80 && f === 0, `${s * PAS} m communs`); }
{ // pont : la même ligne 8 m plus haut
  const a = trace([[600, 0]], 0), R = mesure([...a, ...trace([[500, 0]], 0).map(p => [p[0] + 900, p[1], p[2]]), ...a.map(p => [p[0] + 3, p[1], p[2] + 8])]); dit('route 8 m au-dessus : jamais réunie', !R.dup.some(Boolean)); }
process.exit(ko ? 1 : 0);
