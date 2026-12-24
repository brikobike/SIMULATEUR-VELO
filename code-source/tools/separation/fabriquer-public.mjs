// Fabrique le dossier PUBLIC de l'appli : uniquement ce que le navigateur charge, sans code de travail, commentaires ni essais.
// Usage : node tools/separation/fabriquer-public.mjs <dossier de sortie, absent ou vide>
// Ne publie rien. Liste blanche : un fichier de la racine qui n'est ni ici ni dans IGNORES arrête la fabrication.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PAGES = ['index.html', 'cafe.html', 'piste.html'];
const FICHIERS = ['app.js', 'cafe.js', 'piste.js', 'data.js', 'data-ortho.js', 'rider2.bin', 'rider2f.bin',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', '.nojekyll'];
const DOSSIERS = { 'parcours-entrainement': /\.simvelo$/ };
const IGNORES = new Set(['.git', '.github', '.gitignore', 'README.md', 'LISEZ-MOI.txt', 'README-EN.txt', 'LIESMICH-DE.txt',
  'LEGGIMI-IT.txt', 'LEEME-ES.txt', 'android-app', 'code-source', 'convertisseur', 'serveur', 'store', 'windows-app',
  'tvos-app', 'ios-app', 'photo3d', 'essai-google-3d', 'essai-graphismes', 'essai-maillot']);
const README = `# BRIKO-RIDE ULTRA

Simulateur de vélo : https://briko-ride-ultra.com

© 2026 BRIKO-RIDE ULTRA. Tous droits réservés. Ce dépôt ne contient que l'appli prête à l'emploi.

Données : IGN Géoplateforme (RGE ALTI, BD ORTHO, BD TOPO), licence ouverte Etalab 2.0 ; © les contributeurs OpenStreetMap.
`;

// Espaces et commentaires seulement : ni noms ni règles ne changent (les applis de bureau ajoutent leur propre CSS).
const alleger = (code, loader) => transformSync(code, { loader, minifyWhitespace: true, legalComments: 'none', charset: 'utf8' }).code.trim();
export function allegerPage(html) {
  const blocs = [];
  const garder = b => `\u0000${blocs.push(b) - 1}\u0000`;
  return html
    .replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (_, a, c) => garder(`<style${a}>${alleger(c, 'css')}</style>`))
    .replace(/<script([^>]*)>([\s\S]*?)<\/script>/g, (tout, a, c) => garder(c.trim() ? `<script${a}>${alleger(c, 'js')}</script>` : tout))
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => blocs[i]);
}

const sortie = process.argv[2] && path.resolve(process.argv[2]);
if (!sortie) { console.error('Dossier de sortie manquant'); process.exit(1); }
if (fs.existsSync(sortie) && fs.readdirSync(sortie).length) { console.error('Le dossier de sortie doit être vide'); process.exit(1); }
const connus = new Set([...PAGES, ...FICHIERS, ...Object.keys(DOSSIERS), ...IGNORES]);
const inconnus = fs.readdirSync(RACINE).filter(f => !connus.has(f));
if (inconnus.length) { console.error('À classer (public ou privé) avant de publier :', inconnus.join(', ')); process.exit(1); }

fs.mkdirSync(sortie, { recursive: true });
for (const f of PAGES) fs.writeFileSync(path.join(sortie, f), allegerPage(fs.readFileSync(path.join(RACINE, f), 'utf8')));
for (const f of FICHIERS) fs.copyFileSync(path.join(RACINE, f), path.join(sortie, f));
for (const [d, garde] of Object.entries(DOSSIERS)) {
  fs.mkdirSync(path.join(sortie, d));
  for (const f of fs.readdirSync(path.join(RACINE, d))) {
    if (!garde.test(f)) { console.error(`${d}/${f} : non prévu`); process.exit(1); }
    fs.copyFileSync(path.join(RACINE, d, f), path.join(sortie, d, f));
  }
}
fs.writeFileSync(path.join(sortie, 'README.md'), README);
console.log('Dossier public prêt :', sortie);
