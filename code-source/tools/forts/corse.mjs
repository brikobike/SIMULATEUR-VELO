// Données intégrées du Cap Corse (parcours fourni, doit marcher hors ligne) : node tools/forts/corse.mjs
import { writeFileSync } from 'node:fs';
import * as R from '../../src/defaultRoute.js';
import { fetchForts } from '../../src/fortsdata.js';
const F = globalThis.fetch; globalThis.fetch = (u, o = {}) => F(u, { ...o, headers: { ...o.headers, 'User-Agent': 'cycling-simulator-prep/1.0' } });   // demandé par les serveurs publics
const gpx = Object.values(R)[0], r = await fetchForts(gpx.pts, { log: console.log });
if (!r?.F.length || !r.F.some(f => !f.o)) { console.error('réponse incomplète, rien écrit'); process.exit(1); }
writeFileSync(new URL('../../src/fortsCorse.js', import.meta.url), '// Forts du Cap Corse : IGN BD TOPO, © les contributeurs d\'OpenStreetMap (ODbL) (tools/forts/corse.mjs)\nexport const CORSE_FORTS = ' + JSON.stringify(r) + ';\n');
for (const f of r.F) console.log(f.dr, f.n, f.t, f.S, f.b ? 'bat' : '', f.o ? 'osm' : '');
