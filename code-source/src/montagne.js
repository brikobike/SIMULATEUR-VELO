// Petites routes de montagne (Patrick, 2026-12-30 : « en montagne, réduire la largeur des routes, retirer les marquages comme sur
// les grandes nationales, abîmer un peu plus le revêtement, faire des petites routes de montagne quoi »).
// Calculé à l'ouverture, d'après le relief du parcours : marche sur les parcours déjà convertis, partout dans le monde.
// Restent larges et peintes : les routes nationales (nationales.js), les routes à deux voies, les fonds de vallée.
// 2026-12-31 (Patrick : « certains accès aux cols possèdent des belles routes à 2 voies, comme la montée du Ventoux ») : c'est la vraie
// largeur qui décide (IGN en France, OpenStreetMap ailleurs, nationales.js) ; sinon celle du parcours converti ; le relief seul en dernier.
// r.mont[i] : 0 = route normale, sinon part de « petite route » (monte de 0 à 1 sur 40 m, le temps que la chaussée se resserre).
// r.surfW[i] y prend la largeur réduite : cycliste, copains, carrefours, trottoirs et ponts la lisent déjà.
// Ne dépend ni du moteur 3D ni de la page (essais dans node).
import { DEUX_VOIES } from './nationales.js';
const PLEIN = 6.4, INCONNUE = 4.8, MIN = 4.2, ETROITE = 3.5, MAX = 5.4;
const FEN = 2500, RELIEF = 150, HAUT = 350, PENTE = 0.025, TROU = 1500, BOUT = 600, RAMPE = 40, MEME = 1500;   // MEME : une montée ne change pas d'aspect pour un bout plus court

// largeur dessinée d'une petite route, d'après la largeur connue (0 = inconnue)
export const largeurMontagne = (w) => w > 2 ? Math.min(w, Math.max(MIN, Math.min(MAX, w * 0.82))) : INCONNUE;
// demi-largeur de la chaussée goudronnée à l'échantillon i
export const demiRoute = (r, i) => { const w = r.surfW ? r.surfW[i] : 0; return w > 2 && w < PLEIN ? w / 2 : PLEIN / 2; };

// zones de montagne : Uint8Array. Relief d'au moins 150 m à 2,5 km à la ronde (le long du parcours), pas au bord de la mer, et route en pente
// V : largeurs réelles ; une vraie petite route le reste sur le plateau au milieu du col (Marie-Blanque)
export function zones(r, V = null) {
  const n = r.n, on = new Uint8Array(n), F = Math.round(FEN / r.step), lo = glisse(r.e, F, (a, b) => a <= b), hi = glisse(r.e, F, (a, b) => a >= b);
  const P = Math.round(400 / r.step), cum = new Float64Array(n + 1); for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + Math.abs(r.grade[i]);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - P), b = Math.min(n, i + P + 1), g = (cum[b] - cum[a]) / (b - a);
    on[i] = hi[i] >= HAUT && hi[i] - lo[i] >= RELIEF && (g >= PENTE || V?.c[i] === 1) ? 1 : 0;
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
function lisse(on, v, max, bouts = false) {   // bouts : aussi au départ et à l'arrivée (rues de la station après une belle montée)
  const n = on.length;
  for (let i = 0; i < n;) { let j = i; while (j < n && on[j] === on[i]) j++; if (on[i] === v && j - i < max && (v || bouts ? i > 0 || j < n : i > 0 && j < n)) on.fill(1 - v, i, j); i = j; }
}

// belle route à deux voies ? 1 oui, 0 non ; V = largeurs réelles (largeursRoute) ou null. Sans fiche : largeur du parcours converti, sinon petite
export function belles(r, V, w0 = r.surfW0 || r.surfW) {
  const n = r.n, B = new Uint8Array(n);
  for (let i = 0; i < n; i++) B[i] = (V?.c[i] ? V.c[i] === 2 : w0[i] >= DEUX_VOIES) ? 1 : 0;
  // rond-point ou carrefour dont la largeur est inconnue : comme la route juste avant
  if (V) for (let i = 1, der = V.c[0] ? 0 : -1e9; i < n; i++) if (V.c[i]) der = i; else if ((i - der) * r.step < 300) B[i] = B[i - 1];
  // les bouts courts prennent l'aspect du reste, les plus courts d'abord
  for (const m of [100, 400, MEME]) { lisse(B, 0, m / r.step, true); lisse(B, 1, m / r.step, true); }
  return B;
}

// à appeler juste après buildRoute ; nat = échantillons sur une route nationale (Uint8Array) ou null si le classement est inconnu ; V : largeurs réelles ou null
export function petitesRoutes(r, nat = null, V = null) {
  const w0 = r.surfW0 ||= Float32Array.from(r.surfW), n = r.n; r.surfW.set(w0); r.mont = null;
  if (r.worn) return r;   // pays aux petites routes usées : déjà fait (gravel.js)
  const on = zones(r, V), R = Math.round(RAMPE / r.step), rond = new Uint8Array(n), B = belles(r, V, w0);
  // rond-point de demi-tour : la chaussée garde sa largeur, dessinée avec le rond-point
  if (r.clip) for (let i = 0; i < n; i++) if (!Number.isNaN(r.clip[i])) rond.fill(1, Math.max(0, i - 2), i + 3);
  let reste = 0; const D = new Float32Array(n);
  for (let i = 0; i < n; i++) if (nat?.[i] || B[i] || r.surf[i] || rond[i]) on[i] = 0;
  lisse(on, 1, 2 * R + 2);   // trop court pour se resserrer
  let d = R; for (let i = 0; i < n; i++) { d = on[i] ? Math.min(R, d + 1) : 0; D[i] = d; }
  d = R; for (let i = n - 1; i >= 0; i--) { d = on[i] ? Math.min(R, d + 1) : 0; D[i] = Math.min(d, D[i]); }
  // belle route dans un parcours converti avec une seule largeur, celle des petites routes : au moins deux vraies voies, d'un bout à l'autre du morceau peint
  if (V) for (let i = 0; i < n;) {
    if (on[i] || r.surf[i]) { i++; continue; } let j = i, b = 0; while (j < n && !on[j] && !r.surf[j]) b += V.c[j] === 2 ? 1 : 0, j++;
    if (b > (j - i) / 2) for (let k = i; k < j; k++) if (w0[k] > 2 && w0[k] < DEUX_VOIES) r.surfW[k] = DEUX_VOIES;
    i = j;
  }
  // largeur réelle, sinon celle du parcours resserrée ; moyenne sur 600 m, pour ne pas changer sans arrêt
  const M = Math.round(300 / r.step), cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + (V?.c[i] === 1 && V.w[i] > 2 ? Math.min(MAX, Math.max(ETROITE, V.w[i])) : largeurMontagne(w0[i]));
  const bout = (i, d) => { while (i >= 0 && i < n && on[i]) i += d; const w = i >= 0 && i < n && !r.surf[i] ? r.surfW[i] : w0[Math.max(0, Math.min(n - 1, i))]; return w > 2 && w < PLEIN ? w : PLEIN; };
  let g = PLEIN, dd = PLEIN, deb = 0, fin = 0;
  for (let i = 0; i < n; i++) if (on[i]) {
    if (!i || !on[i - 1]) { g = bout(i, -1); dd = bout(i, 1); let j = i; while (j < n && on[j]) j++; fin = j; deb = i; }
    const a = Math.max(0, i - M), b = Math.min(n, i + M + 1), moy = (cum[b] - cum[a]) / (b - a), base = i - deb < fin - i ? g : dd, u = (D[i] - 1) / (R - 1), k = u * u * (3 - 2 * u);
    D[i] = Math.max(0.001, k); r.surfW[i] = base + (Math.min(base, moy) - base) * k; reste++;
  }
  if (reste) r.mont = D;
  return r;
}
