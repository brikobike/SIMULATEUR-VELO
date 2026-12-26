// Chaque élément de la page utilisé par main.js ($('id')) doit exister dans index.html.
// (2026-12-23 : une fusion avait perdu le bloc « Parcours d'entraînement » ; le code échouait en silence.)
import { readFileSync } from 'fs';
const src = new URL('../../src/', import.meta.url);
const html = readFileSync(new URL('index.html', src), 'utf8'), js = readFileSync(new URL('main.js', src), 'utf8');
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
const dyn = new Set([...js.matchAll(/\.id\s*=\s*'([^']+)'/g)].map(m => m[1]));   // éléments créés par le code
const refs = new Set([...js.matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)].map(m => m[1]));
const miss = [...refs].filter(r => !ids.has(r) && !dyn.has(r)).sort();
console.log(miss.length ? 'ÉCHEC  éléments absents de index.html : ' + miss.join(', ') : `OK     ${refs.size} éléments de la page utilisés par main.js, tous présents`);
// (2026-12-26 : 12.11 à 12.14 publiées avec « var V » et les « ?v= » restés à 12.10, donc ancien app.js gardé en cache.)
const titre = html.match(/BRIKO-RIDE ULTRA · version ([\d.]+)/)?.[1];
const nums = [html.match(/var V = '([\d.]+)'/)?.[1], ...[...html.matchAll(/(?:src|href)="[^"?]+\?v=([\d.]+)"/g)].map(m => m[1])];
const verOk = !!titre && nums.length >= 5 && nums.every(n => n === titre);
console.log(verOk ? `OK     version ${titre} partout (titre, var V, ${nums.length - 1} fichiers ?v=)` : `ÉCHEC  version : titre ${titre}, var V et ?v= ${nums.join(', ')}`);
process.exit(miss.length || !verOk ? 1 : 0);
