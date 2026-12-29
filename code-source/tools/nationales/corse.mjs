// Données intégrées du Cap Corse (parcours fourni, doit marcher hors ligne) : node tools/nationales/corse.mjs
import { writeFileSync } from 'node:fs';
import * as R from '../../src/defaultRoute.js';
import { fetchNationales } from '../../src/nationales.js';
const r = await fetchNationales(Object.values(R)[0].pts, { log: console.log });
if (!r?.ok) { console.error('réponse incomplète, rien écrit'); process.exit(1); }
writeFileSync(new URL('../../src/nationalesCorse.js', import.meta.url), '// routes nationales (territoriales) du Cap Corse (IGN BD TOPO, Etalab 2.0), tools/nationales/corse.mjs\nexport const CORSE_NAT = ' + JSON.stringify(r) + ';\n');
console.log(r.N.length, 'tronçons');
