// Prépare le dossier app/ (page de l'interface) : node build.mjs
import { build } from 'esbuild';
import { mkdirSync, copyFileSync } from 'fs';

mkdirSync('app', { recursive: true });
await build({
  entryPoints: ['src/renderer.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'chrome130',
  platform: 'browser',
  outfile: 'app/renderer.js',
  logLevel: 'warning',
  external: ['node:fs', 'node:path', 'fs', 'path'],
});
copyFileSync('src/index.html', 'app/index.html');
copyFileSync('src/style.css', 'app/style.css');
console.log('app/ prêt');
