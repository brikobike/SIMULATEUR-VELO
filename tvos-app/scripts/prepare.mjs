// Prépare les ressources de l'appli Apple TV à partir de la page web du dépôt :
//  - Resources/core.js      : route.js + sim.js (esbuild), exécutés par JavaScriptCore
//  - Resources/terrain.gz   : décor Cap Corse (window.TERRAIN_B64 de data.js, gzip)
//  - Resources/route.json   : parcours Cap Corse (DEFAULT_GPX de defaultRoute.js)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'esbuild';

const ici = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(ici, '..'), depot = path.join(app, '..');
const res = path.join(app, 'Resources');
fs.mkdirSync(res, { recursive: true });

await build({ entryPoints: [path.join(app, 'core/core-entry.js')], bundle: true, format: 'iife', target: 'es2019',
  outfile: path.join(res, 'core.js'), logLevel: 'info',
  // JavaScriptCore n'a ni URLSearchParams, ni console, ni performance (la page en utilise pour ses réglages d'essai ?xxx)
  banner: { js: `(function(g){
  if (typeof g.URLSearchParams === 'undefined') g.URLSearchParams = class { constructor() {} get() { return null; } has() { return false; } getAll() { return []; } };
  if (typeof g.console === 'undefined') g.console = { log() {}, warn() {}, error() {}, info() {}, debug() {} };
  if (typeof g.performance === 'undefined') { const t0 = Date.now(); g.performance = { now: () => Date.now() - t0 }; }
})(globalThis);` } });

// contrôle : le code doit tourner sans navigateur (comme dans JavaScriptCore), sinon l'appli n'a pas de parcours
{
  const vm = await import('vm');
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(res, 'core.js'), 'utf8'), ctx);
  globalThis.__coreCtx = ctx;
}

const data = fs.readFileSync(path.join(depot, 'data.js'), 'utf8');
const m = data.match(/TERRAIN_B64\s*=\s*"([^"]+)"/);
if (!m) throw new Error('TERRAIN_B64 introuvable dans data.js');
fs.writeFileSync(path.join(res, 'terrain.gz'), Buffer.from(m[1], 'base64'));

// photo aérienne fine du Cap Corse (window.ORTHO_B64 de data-ortho.js), facultative
const op = path.join(depot, 'data-ortho.js');
if (fs.existsSync(op)) {
  const om = fs.readFileSync(op, 'utf8').match(/ORTHO_B64\s*=\s*"([^"]+)"/);
  if (om) fs.writeFileSync(path.join(res, 'ortho.bin'), Buffer.from(om[1], 'base64'));
}

const dr = fs.readFileSync(path.join(depot, 'code-source/src/defaultRoute.js'), 'utf8');
const r = dr.match(/DEFAULT_GPX\s*=\s*(\{[\s\S]*\})\s*;?\s*$/m) || dr.match(/DEFAULT_GPX\s*=\s*(\{.*\})/);
if (!r) throw new Error('DEFAULT_GPX introuvable');
const gpx = JSON.parse(r[1]);
fs.writeFileSync(path.join(res, 'route.json'), JSON.stringify(gpx));
{
  const vm = await import('vm'), ctx = globalThis.__coreCtx;
  ctx.__s = JSON.stringify(gpx);
  const n = vm.runInContext('var r = BR.routeFromJSON(__s); BR.setMass(83); BR.step(0.1, 200); r.n', ctx);
  if (!(n > 100)) throw new Error('core.js : parcours illisible sans navigateur');
  console.log('core.js vérifié sans navigateur :', n, 'points');
}
console.log('ressources prêtes :', fs.readdirSync(res).map(f => `${f} ${(fs.statSync(path.join(res, f)).size / 1e6).toFixed(1)} Mo`).join(', '));
