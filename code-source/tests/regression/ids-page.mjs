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
// 12.17 : le même numéro partout (la 12.14 gardait « 12.10 » à deux endroits : page rechargée à chaque ouverture, ancien app.js en cache)
const v = /ULTRA · version ([\d.]+)</.exec(html)?.[1], autres = [...html.matchAll(/var V = '([\d.]+)'|\?v=(\d[\d.]*)"/g)].map(m => m[1] || m[2]).filter(x => x !== v);
console.log(autres.length ? `ÉCHEC  numéro de version ${v}, mais encore ${autres.join(', ')} ailleurs dans index.html` : `OK     version ${v} partout dans index.html`);
process.exit(miss.length || autres.length ? 1 : 0);
