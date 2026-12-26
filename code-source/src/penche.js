// 12.33 (Patrick : « le cycliste peut-il pencher dans les virages comme dans la réalité, mais le degré doit être cohérent
// avec la vitesse et le virage ») : angle d'équilibre d'un vélo, tan(angle) = v² / (g × R), R = rayon du virage à l'endroit
// de la chaussée où l'on roule. Ligne droite ou à l'arrêt : vélo droit. Au-delà de ce que les pneus tiennent, l'angle plafonne.
const G = 9.81, RAD = Math.PI / 180;
const MAXI = [40, 27, 24, 22, 30].map(a => a * RAD);   // par revêtement : asphalte, gravier, terre, sentier, pavés
const LIBRE = 0.7;   // jusqu'à 70 % du plafond : angle exact, ensuite il s'en approche sans à-coup

const tour = (d) => d - 2 * Math.PI * Math.round(d / (2 * Math.PI));

// cap de la route au point s, d'après les positions elles-mêmes (route.head est moyenné sur 20 m : une épingle de 10 m de
// rayon y paraît une fois et demie plus large) ; direction de chaque segment, prise en son milieu, interpolée entre deux
function cap(r, s) {
  const f = Math.max(0, Math.min(r.n - 2.0001, s / r.step - 0.5)), i = Math.floor(f);
  const dir = (j) => Math.atan2(r.x[j + 1] - r.x[j], r.z[j + 1] - r.z[j]), h = dir(i);
  return h + tour(dir(i + 1) - h) * (f - i);
}

// longueur dessinée pour 1 m de parcours : le lissage du tracé raccourcit la corde dans les épingles (3,6 m au lieu de 5)
function pas(r, s) { const i = Math.max(0, Math.min(r.n - 2, Math.floor(s / r.step))); return Math.hypot(r.x[i + 1] - r.x[i], r.z[i + 1] - r.z[i]) / r.step; }

// courbure (1/m) de la route autour de s, + = virage à droite dans le sens du parcours ; demi = demi-longueur moyennée (m)
export function courbure(route, s, demi) {
  const a = Math.max(0, s - demi), b = Math.min(route.length, s + demi);
  if (route.n < 4 || b - a < 1) return 0;
  // par petits pas : dans une épingle la route tourne de plus d'un demi-tour, les deux bouts seuls ne suffisent pas
  const n = Math.max(1, Math.ceil((b - a) / route.step)), h = (b - a) / n;
  let h0 = cap(route, a), d = 0, m = 0;
  for (let i = 1; i <= n; i++) { const h1 = cap(route, a + i * h); d += tour(h1 - h0); h0 = h1; m += pas(route, a + (i - 0.5) * h) * h; }
  return m > 0.5 ? -d / m : 0;
}

// angle (rad) pour une courbure et une vitesse données, + = penché à droite
export function angle(k, v, surf = 0) {
  const a = Math.atan(v * v * k / G), m = MAXI[surf] || MAXI[0], x = Math.abs(a), l = LIBRE * m;
  return x <= l ? a : Math.sign(a) * (l + (m - l) * Math.tanh((x - l) / (m - l)));
}

// angle visé par un cycliste : dir = 1 dans le sens du parcours, -1 en face ; voie > 0 = à droite dans le sens du parcours
export function anglePour(route, s, v, voie, dir, sampleAt) {
  if (!(v > 0.5)) return 0;
  const c = Math.max(0, Math.min(route.length, s + dir * v * 0.2));   // on penche en entrant dans le virage, pas après
  const k = courbure(route, c, Math.max(4, v * 0.3));
  const kv = k / Math.max(0.3, 1 - k * (voie || 0));   // à l'intérieur du virage le rayon est plus court
  return dir * angle(kv, v, sampleAt(route, c).surf);
}

// passage progressif d'un angle à l'autre (environ un tiers de seconde)
export const vers = (a, cible, dt) => a + (cible - a) * (1 - Math.exp(-dt / 0.3));
