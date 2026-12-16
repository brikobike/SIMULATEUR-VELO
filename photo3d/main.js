// BRIKO Photo 3D : une photo -> un objet 3D léger (.glb) pour BRIKO-RIDE ULTRA.
// - L'IA (TRELLIS.2) tourne chez Runware, payée à l'objet avec la clé de l'utilisateur (aucun abonnement).
// - La compression (faces, textures) et l'aperçu se font sur le PC, sans carte graphique dédiée.
'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const runware = require('./runware');

if (!app.requestSingleInstanceLock()) app.quit();

const F_REGLAGES = () => path.join(app.getPath('userData'), 'reglages.json');
const F_HISTO = () => path.join(app.getPath('userData'), 'historique.json');
const D_OBJETS = () => path.join(app.getPath('documents'), 'BRIKO-RIDE', 'Objets 3D');
const D_ORIGINAUX = () => path.join(D_OBJETS(), 'originaux');

function lireJson(f, defaut) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return defaut; } }
function ecrireJson(f, v) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); }

// Clé Runware : chiffrée par Windows (DPAPI) quand c'est possible.
function lireCle() {
  const r = lireJson(F_REGLAGES(), {});
  if (r.cleChiffree && safeStorage.isEncryptionAvailable()) {
    try { return safeStorage.decryptString(Buffer.from(r.cleChiffree, 'base64')); } catch (_) { return ''; }
  }
  return r.cle || '';
}
function ecrireCle(cle) {
  const r = lireJson(F_REGLAGES(), {});
  delete r.cle; delete r.cleChiffree;
  if (cle) {
    if (safeStorage.isEncryptionAvailable()) r.cleChiffree = safeStorage.encryptString(cle).toString('base64');
    else r.cle = cle;
  }
  ecrireJson(F_REGLAGES(), r);
}

function nomFichier(nom) {
  const n = String(nom || 'objet').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60);
  return n || 'objet';
}
function cheminLibre(dossier, base, ext) {
  let p = path.join(dossier, base + ext);
  for (let i = 2; fs.existsSync(p); i++) p = path.join(dossier, `${base}-${i}${ext}`);
  return p;
}

let fenetre = null;
function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1000, minHeight: 680,
    title: 'BRIKO Photo 3D', backgroundColor: '#15181d',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  fenetre.loadFile(path.join(__dirname, 'app', 'index.html'));
  fenetre.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

ipcMain.handle('etat', () => ({
  version: app.getVersion(),
  cleEnregistree: !!lireCle(),
  dossier: D_OBJETS(),
  qualites: runware.QUALITES,
  historique: lireJson(F_HISTO(), []).slice(-50),
}));

ipcMain.handle('cle:enregistrer', async (_e, cle) => {
  cle = String(cle || '').trim();
  if (!cle) { ecrireCle(''); return { ok: true, efface: true }; }
  try {
    const s = await runware.solde(cle);
    ecrireCle(cle);
    return { ok: true, ...s };
  } catch (e) { return { ok: false, message: e.message }; }
});

ipcMain.handle('solde', async () => {
  const cle = lireCle();
  if (!cle) return { ok: false, message: 'Pas de clé Runware.' };
  try { return { ok: true, ...(await runware.solde(cle)) }; } catch (e) { return { ok: false, message: e.message }; }
});

ipcMain.handle('generer', async (e, { image, qualite, nom }) => {
  const cle = lireCle();
  if (!cle) return { ok: false, message: 'Colle d\'abord ta clé Runware dans Réglages.' };
  const envoyer = (texte, pct) => { try { e.sender.send('progression', { texte, pct }); } catch (_) {} };
  try {
    const r = await runware.genererObjet(cle, image, qualite, envoyer);
    // On garde l'original (payé) au cas où on veuille le recompresser plus tard.
    fs.mkdirSync(D_ORIGINAUX(), { recursive: true });
    const p = cheminLibre(D_ORIGINAUX(), nomFichier(nom) + '-original', '.glb');
    fs.writeFileSync(p, r.octets);
    const h = lireJson(F_HISTO(), []);
    h.push({ date: new Date().toISOString(), nom: nom || '', qualite, cout: r.cout, secondes: r.secondes, fichier: p });
    ecrireJson(F_HISTO(), h);
    return { ok: true, octets: r.octets, cout: r.cout, secondes: r.secondes, fichier: p };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

ipcMain.handle('ouvrir', async () => {
  const r = await dialog.showOpenDialog(fenetre, {
    title: 'Ouvrir un objet 3D', defaultPath: fs.existsSync(D_OBJETS()) ? D_OBJETS() : app.getPath('documents'),
    filters: [{ name: 'Objet 3D (GLB)', extensions: ['glb'] }], properties: ['openFile'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  return { nom: path.basename(p, path.extname(p)), octets: fs.readFileSync(p), fichier: p };
});

ipcMain.handle('enregistrer', async (_e, { nom, octets }) => {
  fs.mkdirSync(D_OBJETS(), { recursive: true });
  const defaut = cheminLibre(D_OBJETS(), nomFichier(nom), '.glb');
  const r = await dialog.showSaveDialog(fenetre, {
    title: 'Exporter pour BRIKO-RIDE ULTRA', defaultPath: defaut,
    filters: [{ name: 'Objet 3D BRIKO-RIDE (GLB)', extensions: ['glb'] }],
  });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(octets));
  return { fichier: r.filePath };
});

ipcMain.handle('montrer', (_e, fichier) => {
  if (fichier && fs.existsSync(fichier)) shell.showItemInFolder(fichier);
  else { fs.mkdirSync(D_OBJETS(), { recursive: true }); shell.openPath(D_OBJETS()); }
});

ipcMain.handle('lien', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

app.on('second-instance', () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
app.whenReady().then(() => {
  creerFenetre();
  // Essai automatique (construction Windows) : BRIKO_AUTOTEST=<fichier.glb> -> ouvre, compresse, écrit le résultat.
  const essai = process.env.BRIKO_AUTOTEST;
  if (essai) {
    const erreurs = [];
    fenetre.webContents.on('console-message', (ev) => { const m = ev.message || ''; if ((ev.level === 'error' || ev.level === 3) && !/Autofill/.test(m)) erreurs.push(m); });
    fenetre.webContents.once('did-finish-load', async () => {
      let res;
      try {
        const b64 = fs.readFileSync(essai).toString('base64');
        res = await fenetre.webContents.executeJavaScript(`window.__autotest(${JSON.stringify(b64)})`);
      } catch (e) { res = { ok: false, message: String(e && e.message || e) }; }
      res.erreurs = erreurs;
      fs.writeFileSync(process.env.BRIKO_AUTOTEST_SORTIE || 'autotest.json', JSON.stringify(res, null, 2));
      app.exit(res.ok && !erreurs.length ? 0 : 1);
    });
  }
});
app.on('window-all-closed', () => app.quit());
