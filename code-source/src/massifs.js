// Arbres de montagne : où poussent sapins, épicéas et mélèzes (demande transmise par Patrick, 2026-12-30 : « ce ne sont pas des arbres des Alpes »).
// Corse, Provence, Ventoux, Corbières… : rien ne change. Ailleurs, l'épicéa remplace le pin et le feuillu à mesure que l'on monte.
const lis = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// [lat sud, lat nord, lon ouest, lon est, part de mélèzes en altitude]
const MASSIFS = [
  [44.75, 48, 5.75, 16.5, 0.6], [44, 44.75, 6.25, 8, 0.7],     // Alpes, Alpes du Sud
  [45.9, 47.6, 5.6, 7.6, 0], [47.7, 49, 6.6, 9, 0],            // Jura, Vosges, Forêt-Noire
  [44.7, 46.3, 2.3, 4.3, 0], [42.4, 43.15, -1.4, 2.5, 0],      // Massif central, Pyrénées
  [45.2, 49.8, 17, 26.6, 0.1], [48.4, 52, 9.6, 17, 0.05], [43, 46.2, 14, 20.5, 0],   // Carpates, Bohême et Harz, Dinarides
  [56.2, 71.5, 4.5, 60, 0], [56, 58.8, -6.2, -2.6, 0.2],       // Scandinavie, Écosse
  [39.8, 62, -126, -104, 0.12], [44.5, 60, -95, -56, 0.05], [55, 69, -165, -126, 0],   // Rocheuses et Colombie-Britannique, est du Canada, Alaska
  [41.5, 46, 141, 146, 0.2],                                   // Hokkaïdo
];
const F = 0.12;   // passage en douceur, en degrés
// rend null (pas de massif) ou { part, meleze, bas, haut } : altitude où les conifères commencent, limite des arbres
export function massif(lat, lon) {
  let part = 0, meleze = 0;
  for (const [s, n, w, e, m] of MASSIFS) { const p = lis(s - F, s + F, lat) * (1 - lis(n - F, n + F, lat)) * lis(w - F, w + F, lon) * (1 - lis(e - F, e + F, lon)); if (p > part) { part = p; meleze = m; } }
  if (part < 0.02) return null;
  return { part, meleze, bas: Math.max(-300, 900 - (lat - 45) * 95), haut: Math.max(300, Math.min(3300, 2300 - (lat - 45.5) * (lat > 45.5 ? 95 : 130))) };
}
// a, b, c : tirages fixes 0..1 ; bruit -1..1 (bois d'une même espèce) ; vg : végétation de la carte ; rend l'espèce (0 pin, 1 feuillu, 2 buisson, 3 épicéa, 4 mélèze) ou -1
export function essence(M, kind, h, vg, a, b, bruit) {
  if (a >= 1 - lis(M.haut - 60, M.haut + 220, h)) return -1;   // au-dessus de la limite des arbres
  const m = M.part * lis(M.bas - 350, M.bas + 350, h);
  if (kind === 2) return b < m * 0.35 ? 3 : 2;                // jeunes épicéas parmi les buissons (petits, voir taille())
  const feuillu = kind === 1 ? 1 - lis(M.bas + (vg === 1 ? 500 : 0), M.bas + (vg === 1 ? 1000 : 500), h) : 0;
  if (b >= m * (1 - feuillu)) return kind;
  const mel = M.meleze * lis(M.bas + 250, M.bas + 1000, h);
  return bruit * 0.9 + 0.5 + (a - 0.5) * 0.5 < mel ? 4 : 3;
}
// quelques arbres isolés d'une espèce coûtent autant de travail qu'un bois entier : ils rejoignent l'espèce voisine de la tuile
export function regroupe(out) {
  for (const [k, v] of [[0, 3], [4, 3], [3, 4], [0, 1], [1, 3]]) if (out[k].length && out[k].length < 60 && out[v].length > out[k].length) { out[v].push(...out[k]); out[k].length = 0; }
  return out;
}
