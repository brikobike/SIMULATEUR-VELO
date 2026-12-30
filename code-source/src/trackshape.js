// Forme des pistes (sans moteur 3D, utilisable par les contrôles en ligne de commande) : tracé qui serpente, profil, relief. Voir gravel.js.
const QS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const OLD_TRACK = QS.has('oldtrack');
export const TEST_SURF = Math.min(4, parseInt(QS.get('surf'), 10) || 0);
export const natural = (c) => !OLD_TRACK && c >= 1 && c <= 3;

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// bruit doux -1..1
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

// part de « naturel » par échantillon : 0 sur l'asphalte, les ponts, les demi-tours et au raccord, 1 au milieu d'une piste
export function wildness(surf, br, clip, n, step) {
  const W = new Float32Array(n), R = 25 / step;
  let d = 1e9;
  const bad = (i) => !natural(surf[i]) || (br && br[i]) || (clip && !Number.isNaN(clip[i]));
  for (let i = 0; i < n; i++) { d = bad(i) ? 0 : d + 1; W[i] = d; }
  d = 1e9;
  for (let i = n - 1; i >= 0; i--) { d = bad(i) ? 0 : d + 1; W[i] = smooth(0, R, Math.min(d, W[i])); }
  return W;
}
// décale l'axe (sur place) : grandes courbes molles + petites hésitations, 1,2 m au plus
export function wander(xs, zs, surf, W, n) {
  const X = Float64Array.from(xs), Z = Float64Array.from(zs);
  for (let i = 0; i < n; i++) {
    if (!W[i]) continue;
    const x = X[i], z = Z[i], k = W[i] * (surf[i] === 3 ? 0.7 : 1);
    xs[i] += k * (noise(x / 38 + 3.1, z / 38) * 0.95 + noise(x / 15, z / 15 + 8.7) * 0.25);
    zs[i] += k * (noise(x / 38 - 21.4, z / 38 + 5.5) * 0.95 + noise(x / 15 + 40.2, z / 15) * 0.25);
  }
}

// ---------- profil en travers ----------
export const MONT = 6;   // petite route de montagne (montagne.js) : même forme que le goudron usé, autre matière
export const WORN = 5, WORN_W = 5.2;   // goudron usé : matière et largeur par défaut (m)
export const rutPos = (c) => c === 3 ? 0 : c >= WORN ? 1.2 : 0.72;   // écart des ornières à l'axe (m) ; le cycliste roule dans celle de droite
//            ornière  milieu  bord (m, par rapport au plan de la route)
const PROF = [null, [-0.02, 0.025, 0.02], [-0.055, 0.05, 0.03], [-0.035, -0.035, 0.03], null, [0, 0, 0], [0, 0, 0]];
export const BANK = 1.7;                                   // largeur du talus (m)
// hauteur de la piste à l'écart lat, sans les bosses (demi-largeur hw)
export function profile(c, lat, hw) {
  const [r, m, b] = PROF[c], a = Math.abs(lat), p = rutPos(c);
  if (p && a < p) return m + (r - m) * a / p;
  return r + (b - r) * Math.min(1, (a - p) / Math.max(0.1, hw - p));
}
export const bump = (x, z) => noise(x / 3.4, z / 3.4) * 0.014;
// relief sous une roue : même forme que la surface dessinée
export function reliefAt(route, s, lat, x, z) {
  const i = Math.max(0, Math.min(route.n - 1, Math.round(s / route.step))), c = route.surf[i];
  if (!natural(c) || !route.wild) return 0;
  const f = Math.max(0, Math.min(route.n - 1.001, s / route.step)), k = Math.floor(f), w = route.wild[k] + (route.wild[k + 1] - route.wild[k]) * (f - k);
  return w ? w * (profile(c, lat, Math.max(1.2, route.surfW[i] / 2 || 0, c === 3 ? 0.8 : 1.7)) + bump(x, z)) - 0.01 : -0.01;
}
export const BASE = 0.05;   // hauteur du plan de la piste au-dessus de l'altitude de la route (comme avant)

export const HALF = [0, 1.9, 1.7, 0.8, 2.0];
export const trackHalf = (r, i) => { const c = r.surf[i], w = r.surfW[i]; return Math.max(w > 0.4 && w < 12 ? w / 2 : 0, HALF[c]); };
