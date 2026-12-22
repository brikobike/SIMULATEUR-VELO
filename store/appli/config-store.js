// Prépare la configuration electron-builder de la version Microsoft Store de l'appli de bureau.
// Part du "build" de windows-app/package.json (même appli, mêmes fichiers) et remplace la cible Windows
// par un paquet AppX/MSIX non signé : c'est le Store qui le signe au moment de la publication.
// Usage : node config-store.js <dossier windows-app> <identite.json>
const fs = require('fs');
const path = require('path');

const [dossier, fIdentite] = process.argv.slice(2);
const pkg = JSON.parse(fs.readFileSync(path.join(dossier, 'package.json'), 'utf8'));
const id = JSON.parse(fs.readFileSync(fIdentite, 'utf8'));

const build = JSON.parse(JSON.stringify(pkg.build));
delete build.mac; delete build.dmg; delete build.nsis;
build.win = { ...build.win, target: [{ target: 'appx', arch: ['x64'] }] };
build.appx = {
  identityName: id.appli.identityName,
  applicationId: id.appli.applicationId,
  displayName: id.appli.displayName,
  publisher: id.editeur.publisher,
  publisherDisplayName: id.editeur.publisherDisplayName,
  backgroundColor: '#0c1418',
  languages: ['fr-FR', 'en-US', 'de-DE', 'it-IT', 'es-ES'],
  capabilities: ['runFullTrust', 'internetClient'],
  minVersion: '10.0.17763.0',
  artifactName: 'BRIKO-RIDE-ULTRA-Store.${ext}',
};
// Bluetooth (home-trainer, ceinture cardio, manettes) : ajouté au manifeste après sa création,
// electron-builder ne connaît pas cette capacité d'appareil.
build.appxManifestCreated = './ajout-bluetooth.js';

fs.writeFileSync(path.join(dossier, 'electron-builder-store.json'), JSON.stringify(build, null, 2));
console.log('version', pkg.version, '→ paquet', id.appli.identityName, id.editeur.publisher);
