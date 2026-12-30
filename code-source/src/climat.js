// Climat d'après la position (Patrick, BikingMan Maroc, 2026-12-28 : « trop de vert et des forêts de pins, je doute que cette
// végétation soit là-bas ») : les régions sèches ont un sol nu, peu d'arbres, une herbe rare et jaune.
// Ailleurs (toute la France, la Corse, le nord…) la valeur est 0 et l'image ne change pas.
const cl = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// [lat sud, lat nord, lon ouest, lon est, sécheresse 0..1, largeur du passage (degrés)]
const SEC = [
  [26, 32.6, -11.5, -1, 0.72, 1],      // Maroc : Marrakech, Haut Atlas, Anti-Atlas, Souss (le Rif et le Moyen Atlas sont plus verts)
  [15, 26, -16.5, 35, 1, 1], [26, 30.2, -8.5, 35, 1, 1.2],          // Sahara
  [30, 34.8, -2, 11.5, 0.8, 0.9],        // hauts plateaux d'Algérie, sud tunisien
  [22, 31.6, 11, 35, 1, 0.8], [12.5, 32.5, 34.8, 56, 1, 1], [26, 36, 44, 62, 0.8, 1.2],   // Libye, Égypte, Arabie, Iran
  [36.5, 46, 54, 74, 0.7, 1.5], [24, 32, 61, 73.5, 0.85, 1], [36, 44, 76, 108, 0.85, 1.2],   // Asie centrale, Indus et Thar, Gobi
  [31, 39.5, -118.5, -105, 0.7, 1.2], [23.5, 32, -115, -102, 0.7, 1],     // sud-ouest des États-Unis, nord du Mexique
  [-30, -5, -81, -69, 0.9, 0.8], [-49, -38, -70.5, -66, 0.5, 1],          // côte du Pérou et Atacama, Patagonie
  [-32.5, -17, 13, 22.5, 0.75, 1.2], [2, 12, 42, 51, 0.8, 1], [-31, -19, 116, 144, 0.75, 1.5],   // Namibie et Karoo, Corne de l'Afrique, Australie
  [36.7, 38.2, -2.7, -0.9, 0.4, 0.4],    // Almería, Murcie
];
export function aridite(lat, lon) {
  let m = 0;
  for (const [s, n, w, e, v, f] of SEC) m = Math.max(m, v * cl(s - f, s, lat) * (1 - cl(n, n + f, lat)) * cl(w - f, w, lon) * (1 - cl(e, e + f, lon)));
  return m < 0.05 ? 0 : m;
}
// Afrique du Nord : Maroc, Algérie, Tunisie, Libye (hors Canaries, Espagne, Sicile et Malte)
export const maghreb = (lat, lon) => lat > 20 && lon > -17.2 && lon < 25 && !(lat < 29.6 && lon < -13.2)
  && (lat < 33 || (lon < 11.6 && lat < (lon < -5 ? 35.93 : lon < -1 ? 35.5 : lon < 7 ? 37.1 : 37.4)));
// Maroc au sud de la ligne de crête du Haut Atlas (Drâa, Dadès, Tafilalet, Anti-Atlas, Sahara) : oasis, dromadaires, fennecs
const CRETE = [[-9.9, 30.6], [-9, 30.75], [-8, 31.05], [-7.3, 31.2], [-6.4, 31.6], [-5.2, 32.15], [-3.5, 32.7], [-1, 33.3]];
export function sudAtlas(lat, lon) {
  if (lon <= CRETE[0][0]) return lat < 30.2; for (let i = 1; i < CRETE.length; i++) { const [a, la] = CRETE[i - 1], [b, lb] = CRETE[i]; if (lon <= b) return lat < la + (lb - la) * (lon - a) / (b - a); } return false;
}
// routes secondaires goudronnées usées et étroites (« les routes goudronnées ne doivent pas être aussi belles, là-bas ») :
// Afrique du Nord et Afrique, hors Afrique du Sud et Namibie
export const goudronUse = (lat, lon) => maghreb(lat, lon) || (lat <= 20 && lat > -17 && lon > -18 && lon < 43);
