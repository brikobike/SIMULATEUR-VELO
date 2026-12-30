// Région du monde d'après la position (et l'altitude) : choisit le style des maisons et les animaux.
import { maghreb, aridite, sudAtlas } from './climat.js';
import { auMaroc } from './region.js';
// Repère commun : origine du parcours (lat0, lon0), x vers l'est, z vers le sud, en mètres.
let O = { lat0: 42.7, lon0: 9.4 };
export function setOrigin(lat0, lon0) { O = { lat0, lon0 }; }
export function toLatLon(x, z) { const kx = Math.cos(O.lat0 * Math.PI / 180) * 111320; return [O.lat0 - z / 110540, O.lon0 + x / kx]; }

// renvoie un des styles : corse, alpes, med, nord, scandi, chine, afrique, inde, usa, austral
const FORCE = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('region') : null;
export function regionAt(lat, lon, alt = 0) {
  if (FORCE) return FORCE;
  if (lat > 41.3 && lat < 43.1 && lon > 8.5 && lon < 9.65) return 'corse';
  if (lat > 43.8 && lat < 48.3 && lon > 5.4 && lon < 16.8 && alt > 650) return 'alpes';
  if (lat > 42.3 && lat < 43.4 && lon > -2.2 && lon < 3.2 && alt > 750) return 'alpes';           // Pyrénées
  if (lat > 54.5 && lon > 4 && lon < 32) return 'scandi';
  if (lat > 34 && lat < 72 && lon > -11 && lon < 40) {                                                  // Europe
    if (lat > 49.3 || (lat > 47 && lon < -0.5) || (lat > 50.5)) return 'nord';
    if (lat > 47.3 && lon > 6) return 'nord';
    return 'med';
  }
  if (lat > -36 && lat < 33 && lon > -18 && lon < 52) return 'afrique';
  if (lat > 5 && lat < 35 && lon > 60 && lon < 98) return 'inde';
  if (lat > 0 && lat < 50 && lon >= 98 && lon < 146) return 'chine';
  if (lat > 15 && lat < 72 && lon > -170 && lon < -50) return 'usa';
  if (lat < -10 && lat > -48 && lon > 110 && lon < 180) return 'austral';
  if (lat < 15 && lon > -120 && lon < -30) return 'med';                                                 // Amérique latine : enduits colorés
  return 'med';
}
export function regionXZ(x, z, alt) { const [lat, lon] = toLatLon(x, z); return regionAt(lat, lon, alt); }

// région pour les animaux : ni éléphant ni zèbre au nord du Sahara
export function fauneXZ(x, z, alt) { const [lat, lon] = toLatLon(x, z), r = regionAt(lat, lon, alt); if (!FORCE && auMaroc(lat, lon)) return alt > 1900 ? 'marochaut' : sudAtlas(lat, lon) ? 'marocsud' : aridite(lat, lon) > 0.35 ? 'maroc' : 'marocnord'; return maghreb(lat, lon) && !FORCE ? 'maghreb' : r; }

// animaux typiques (poids relatifs)
export const FAUNA = {
  corse: [['boar', 4], ['cow', 3], ['goat', 3], ['donkey', 1]],
  alpes: [['cow', 5], ['goat', 2], ['sheep', 2], ['deer', 1]],
  med: [['goat', 3], ['sheep', 3], ['donkey', 2], ['boar', 2], ['cow', 1]],
  nord: [['cow', 5], ['sheep', 3], ['horse', 2], ['deer', 1]],
  scandi: [['elk', 3], ['reindeer', 3], ['sheep', 2], ['cow', 1]],
  maghreb: [['goat', 5], ['sheep', 4], ['donkey', 3], ['cow', 1]],
  // Maroc (Patrick, 2026-12-30 : « des animaux locaux, chameau, dromadaires, renard, fennec, etc. ») : le fennec vit surtout au sud de l'Atlas
  maroc: [['dromedary', 5], ['goat', 4], ['donkey', 3], ['sheep', 2], ['fox', 2], ['fennec', 1]],
  marocsud: [['dromedary', 6], ['goat', 3], ['fennec', 3], ['donkey', 2], ['sheep', 1], ['fox', 1]],
  marocnord: [['sheep', 4], ['goat', 3], ['donkey', 3], ['cow', 2], ['dromedary', 1], ['fox', 1]],
  marochaut: [['goat', 4], ['sheep', 4], ['donkey', 3], ['fox', 2]],
  afrique: [['elephant', 3], ['zebra', 3], ['zebu', 2], ['goat', 2]],
  inde: [['zebu', 4], ['elephant', 2], ['buffalo', 2], ['goat', 2]],
  chine: [['buffalo', 4], ['goat', 2], ['sheep', 2], ['cow', 1]],
  usa: [['deer', 3], ['cow', 3], ['horse', 2], ['bison', 1]],
  austral: [['sheep', 4], ['cow', 3], ['horse', 1]],
};
export function pickAnimal(region, r) {
  const L = FAUNA[region] || FAUNA.med; let t = 0; for (const [, w] of L) t += w;
  let x = r() * t; for (const [k, w] of L) { x -= w; if (x < 0) return k; } return L[0][0];
}

// Sol enneigé (Patrick, 2026-12-30 : « des vaches dans la neige à plus de 2000 mètres ») : les troupeaux sont redescendus, on croise
// le renard, l'écureuil et la belette ; élans et rennes restent dans leur pays. Pas d'écureuil très au-dessus des derniers arbres.
const NEIGE = [['fox', 3], ['squirrel', 3], ['weasel', 2]];
export const FAUNE_NEIGE = { scandi: [['reindeer', 3], ['elk', 2], ['fox', 3], ['squirrel', 2], ['weasel', 1]], afrique: [['fox', 1]], maghreb: [['fox', 3], ['weasel', 1]], maroc: [['fox', 3], ['weasel', 1]], marocsud: [['fox', 1]], marocnord: [['fox', 3], ['weasel', 1]], marochaut: [['fox', 3], ['weasel', 1]], inde: [['fox', 3], ['weasel', 2]] };
export const ECUREUIL_MAX = 2400;
export function pickNeige(region, alt, r) {
  const L = (FAUNE_NEIGE[region] || NEIGE).filter(([k]) => k !== 'squirrel' || alt < ECUREUIL_MAX); let t = 0; for (const [, w] of L) t += w;
  let x = r() * t; for (const [k, w] of L) { x -= w; if (x < 0) return k; } return L[0][0];
}
// espèces qui ne vont jamais dans la neige
export const TROUPEAU = new Set(['cow', 'zebu', 'buffalo', 'goat', 'sheep', 'donkey', 'horse', 'zebra', 'elephant', 'dromedary']);
