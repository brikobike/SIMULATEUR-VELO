// Copie la page du simulateur (fichiers à la racine du dépôt, branche main) dans web/ pour l'installeur.
// Usage : node preparer-web.js <dossier du dépôt main> [sha] [date]
const fs = require('fs'), path = require('path');
const [src, sha = '', date = ''] = process.argv.slice(2);
if (!src) throw new Error('dossier source manquant');
const IGNORER = /\.(txt|md)$|^\.|^LICENSE/i;
const dst = path.join(__dirname, 'web');
fs.rmSync(dst, { recursive: true, force: true });
fs.mkdirSync(dst, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(src, { withFileTypes: true })) {
  if (!f.isFile() || IGNORER.test(f.name)) continue;
  fs.copyFileSync(path.join(src, f.name), path.join(dst, f.name)); n++;
}
if (!fs.existsSync(path.join(dst, 'index.html'))) throw new Error('index.html introuvable dans ' + src);
const simulateur = (fs.readFileSync(path.join(dst, 'index.html'), 'utf8').match(/app\.js\?v=([\w.]+)/) || [])[1] || '';
fs.writeFileSync(path.join(dst, 'version-web.json'), JSON.stringify({ sha, date, simulateur, livree: true }, null, 2));
console.log(`${n} fichiers copiés, simulateur ${simulateur}, ${sha.slice(0, 7)}`);
