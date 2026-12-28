// Données intégrées du Cap Corse (parcours fourni, doit marcher hors ligne) : node tools/rue/corse.mjs
import { writeFileSync } from 'node:fs';
import * as R from '../../src/defaultRoute.js';
import { fetchRue } from '../../src/ruedata.js';
const F = globalThis.fetch; globalThis.fetch = (u, o = {}) => F(u, { ...o, headers: { ...o.headers, 'User-Agent': 'cycling-simulator-prep/1.0' } });   // demandé par les serveurs publics
const gpx = Object.values(R)[0], r = await fetchRue(gpx.pts, { log: console.log });
if (!r?.ok) { console.error('réponse incomplète, rien écrit'); process.exit(1); }
writeFileSync(new URL('../../src/rueCorse.js', import.meta.url), '// Commerces, cimetières et points d\'eau du Cap Corse : © les contributeurs d\'OpenStreetMap (ODbL), IGN BD TOPO (tools/rue/corse.mjs)\nexport const CORSE_RUE = ' + JSON.stringify(r) + ';\n');
const k = {}; for (const s of r.S) k[s[2]] = (k[s[2]] || 0) + 1; console.log(r.S.length, 'commerces', k, r.C.length, 'cimetières', r.W.length, 'points d\'eau dont potables', r.W.filter(w => w[2] === 2).length);
