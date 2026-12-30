// Petites routes de montagne (Patrick, 2026-12-30 : « en montagne, réduire la largeur des routes, retirer les marquages comme sur
// les grandes nationales, abîmer un peu plus le revêtement, faire des petites routes de montagne quoi »).
// Calculé à l'ouverture, d'après le relief du parcours : marche sur les parcours déjà convertis, partout dans le monde.
// Restent larges et peintes : les routes nationales (nationales.js), les chaussées connues de 8 m et plus, les fonds de vallée.
// r.mont[i] : 0 = route normale, sinon part de « petite route » (monte de 0 à 1 sur 40 m, le temps que la chaussée se resserre).
// r.surfW[i] y prend la largeur réduite : cycliste, copains, carrefours, trottoirs et ponts la lisent déjà.
// Ne dépend ni du moteur 3D ni de la page (essais dans node).
const PLEIN = 6.4, INCONNUE = 4.8, MIN = 4.2, MAX = 5.4, GRANDE = 8;
const FEN = 2500, RELIEF = 150, HAUT = 350, PENTE = 0.025, TROU = 1500, BOUT = 600, RAMPE = 40;

// largeur dessinée d'une petite route, d'après la largeur connue (0 = inconnue)
export const largeurMontagne = (w) => w > 2 ? Math.min(w, Math.max(MIN, Math.min(MAX, w * 0.82))) : INCONNUE;
// demi-largeur de la chaussée goudronnée à l'échantillon i
export const demiRoute = (r, i) => { const w = r.surfW ? r.surfW[i] : 0; return w > 2 && w < PLEIN ? w / 2 : PLEIN / 2; };

// zones de montagne : Uint8Array. Relief d'au moins 150 m à 2,5 km à la ronde (le long du parcours), pas au bord de la mer, et route en pente
export function zones(r) {
  const n = r.n, on = new Uint8Array(n), F = Math.round(FEN / r.step), lo = glisse(r.e, F, (a, b) => a <= b), hi = glisse(r.e, F, (a, b) => a >= b);
  const P = Math.round(400 / r.step), cum = new Float64Array(n + 1); for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + Math.abs(r.grade[i]);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - P), b = Math.min(n, i + P + 1), g = (cum[b] - cum[a]) / (b - a);
    on[i] = hi[i] >= HAUT && hi[i] - lo[i] >= RELIEF && g >= PENTE ? 1 : 0;
  }
  lisse(on, 0, TROU / r.step); lisse(on, 1, BOUT / r.step);
  return on;
}
// minimum ou maximum glissant sur ±F échantillons
function glisse(E, F, avant) {
  const n = E.length, out = new Float32Array(n), q = new Int32Array(n); let a = 0, b = 0;
  for (let j = 0, i = 0; i < n; i++) { for (; j < n && j <= i + F; j++) { while (b > a && avant(E[j], E[q[b - 1]])) b--; q[b++] = j; } while (q[a] < i - F) a++; out[i] = E[q[a]]; }
  return out;
}
// petits morceaux « v » effacés (un replat entre deux pentes garde sa route de montagne, pas la ville du départ ; une bosse isolée n'en fait pas une)
function lisse(on, v, max) {
  const n = on.length;
  for (let i = 0; i < n;) { let j = i; while (j < n && on[j] === on[i]) j++; if (on[i] === v && j - i < max && (v ? i > 0 || j < n : i > 0 && j < n)) on.fill(1 - v, i, j); i = j; }
}

// à appeler juste après buildRoute ; nat = échantillons sur une route nationale (Uint8Array) ou null si le classement est inconnu
export function petitesRoutes(r, nat = null) {
  const w0 = r.surfW0 ||= Float32Array.from(r.surfW), n = r.n; r.surfW.set(w0); r.mont = null;
  if (r.worn) return r;   // pays aux petites routes usées : déjà fait (gravel.js)
  const on = zones(r), R = Math.round(RAMPE / r.step), rond = new Uint8Array(n);
  // rond-point de demi-tour : la chaussée garde sa largeur, dessinée avec le rond-point
  if (r.clip) for (let i = 0; i < n; i++) if (!Number.isNaN(r.clip[i])) rond.fill(1, Math.max(0, i - 2), i + 3);
  let reste = 0; const D = new Float32Array(n);
  for (let i = 0; i < n; i++) if (nat?.[i] || r.surf[i] || rond[i] || w0[i] >= GRANDE) on[i] = 0;
  lisse(on, 1, 2 * R + 2);   // trop court pour se resserrer
  let d = R; for (let i = 0; i < n; i++) { d = on[i] ? Math.min(R, d + 1) : 0; D[i] = d; }
  d = R; for (let i = n - 1; i >= 0; i--) { d = on[i] ? Math.min(R, d + 1) : 0; D[i] = Math.min(d, D[i]); }
  // largeur connue lissée (la carte passe d'un coup de 5 à 4 m), puis resserrée
  const cible = new Float32Array(n), M = 4; for (let i = 0; i < n; i++) cible[i] = largeurMontagne(w0[i]);
  for (let i = 0; i < n; i++) if (on[i]) {
    let s = 0, c = 0; for (let j = Math.max(0, i - M); j <= Math.min(n - 1, i + M); j++) { s += cible[j]; c++; }
    const base = w0[i] > 2 && w0[i] < PLEIN ? w0[i] : PLEIN, u = (D[i] - 1) / (R - 1), k = u * u * (3 - 2 * u);
    D[i] = Math.max(0.001, k); r.surfW[i] = base + (Math.min(base, s / c) - base) * k; reste++;
  }
  if (reste) r.mont = D;
  return r;
}
