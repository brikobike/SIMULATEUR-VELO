// Arbres nus en hiver (Patrick, 25/12, San Bernardino : « remettre du feuillage sur les arbres nus ») :
// la saison ne doit effacer aucune partie des arbres, quelle que soit l'essence.
import { seasonize, seasonFromDate, setSeason, SEASON_U } from '../../src/season.js';
let ko = 0;
const dit = (n, ok) => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n); };
setSeason(seasonFromDate(new Date(2026, 11, 25), 43));
dit('le 25 décembre, la saison automatique est bien l\'hiver', SEASON_U.uSea.value.z > 0.9);
for (const kind of ['pine', 'broad', 'bush']) {
  const m = seasonize({}, kind), sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <color_fragment>' };
  m.onBeforeCompile(sh);
  dit(`${kind} : le feuillage n'est jamais effacé`, sh.fragmentShader.includes('uSea.z') && !/\bdiscard\b/.test(sh.fragmentShader));
}
process.exit(ko ? 1 : 0);
