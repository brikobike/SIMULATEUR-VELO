// BRIKO-RIDE ULTRA pour Windows et Mac (version de test). Même programme pour les deux systèmes.
// - Le simulateur (page web du dépôt) tourne en local depuis le disque : rien n'est chargé depuis GitHub Pages
//   pendant la sortie.
// - Au démarrage, si Internet répond, l'appli récupère la dernière version web publiée sur la branche main
//   du dépôt (fichiers à la racine : index.html, app.js, data.js…) et la garde sur le disque. Sinon elle
//   reprend la dernière copie gardée, ou celle livrée avec l'installeur.
// - Mode test (menu) : ne pas compter les sorties sur le serveur briko-bike (/api/presence), ou couper
//   complètement tout échange avec le serveur.
// - Bluetooth (home-trainer FTMS, ceinture cardio, manettes) : Web Bluetooth de Chromium, avec une petite
//   fenêtre de choix de l'appareil. Les appareils choisis sont retenus pour la reconnexion automatique
//   (voir preload.js et « Appareils mémorisés » plus bas).
const { app, BrowserWindow, Menu, protocol, net, session, shell, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { pathToFileURL } = require('url');

const MAC = process.platform === 'darwin';
const SYSTEME = MAC ? 'Mac' : 'Windows';
const DEPOT = 'brikobike/SIMULATEUR-VELO';
const BRANCHE = 'main';
const SERVEUR = 'convertir.briko-bike.com';
const SCHEMA = 'briko';
const ORIGINE = `${SCHEMA}://app`;
const IGNORER = /\.(txt|md)$|^\.|^LICENSE/i; // fichiers de la racine qui ne font pas partie de la page

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEMA,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

// Web Bluetooth : actif d'office sous Windows et Mac ; ce réglage l'active aussi ailleurs (essais sous Linux)
// et donne les fonctions Bluetooth récentes.
app.commandLine.appendSwitch('enable-experimental-web-platform-features');
if (!app.requestSingleInstanceLock()) app.quit();

const DOSSIER = () => app.getPath('userData');
const F_REGLAGES = () => path.join(DOSSIER(), 'reglages.json');
const F_JOURNAL = () => path.join(DOSSIER(), 'journal.txt');
const D_CACHE = () => path.join(DOSSIER(), 'web');
const D_LIVRE = () => (app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, 'web'));

function journal(...m) {
  const l = `[${new Date().toISOString()}] ${m.join(' ')}\n`;
  try { fs.appendFileSync(F_JOURNAL(), l); } catch (e) {}
  if (!app.isPackaged) process.stdout.write(l);
}

// ---------- réglages ----------
// 1.5 (Patrick : « mon ami roule avec un Mac et il n'apparaît pas dans le compteur ») : « Ne pas compter mes sorties »
// était coché d'office, donc tous les cyclistes sur Mac/Windows étaient invisibles. Décoché par défaut désormais.
const DEFAUT = { neCompterPas: false, horsLigne: false, majAuto: true, pleinEcran: true, menuPleinePage: true, rv: 4 };
let reglages = { ...DEFAUT };
function lireReglages() {
  try { reglages = { ...DEFAUT, ...JSON.parse(fs.readFileSync(F_REGLAGES(), 'utf8')) }; } catch (e) {}
  // 1.2 : ouverture en plein écran avec le menu en pleine page (demande de Patrick), même pour qui avait
  // déjà l'appli 1.0/1.1 (où « pleinEcran: false » était gardé par défaut).
  // 1.3 : « pleinEcran » = ouvrir en plein écran (case du menu Fichier), plus modifié par F11 ; remis à oui une fois.
  if (!(reglages.rv >= 3)) { reglages.pleinEcran = true; reglages.menuPleinePage = true; reglages.rv = 3; ecrireReglages(); }
  // 1.5 : décoche une fois « Ne pas compter mes sorties » chez qui avait l'appli 1.0 à 1.4 (Patrick la recoche sur ses appareils)
  if (!(reglages.rv >= 4)) { reglages.neCompterPas = false; reglages.rv = 4; ecrireReglages(); }
}
function ecrireReglages() {
  try { fs.writeFileSync(F_REGLAGES(), JSON.stringify(reglages, null, 2)); } catch (e) {}
}

// ---------- version web ----------
function lireVersion(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'version-web.json'), 'utf8')); } catch (e) { return null; }
}
function dossierWeb() {
  const c = D_CACHE();
  if (lireVersion(c) && fs.existsSync(path.join(c, 'index.html'))) return c;
  return D_LIVRE();
}
let webDir = null;
function versionWebTexte() {
  const v = lireVersion(webDir) || {};
  const sim = v.simulateur ? `simulateur ${v.simulateur}` : 'simulateur';
  const d = v.date ? ` du ${new Date(v.date).toLocaleString('fr-FR')}` : '';
  return `${sim}${d}${v.sha ? ` (${v.sha.slice(0, 7)})` : ''}${webDir === D_LIVRE() ? ' — copie livrée avec l’installeur' : ''}`;
}

async function getJSON(url, ms = 10000) {
  const r = await net.fetch(url, { headers: { 'User-Agent': `briko-ride-${MAC ? 'mac' : 'windows'}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(ms), cache: 'no-store' });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

// Télécharge la dernière version de la page si elle a changé. etat(txt, part) affiche la progression.
async function mettreAJour(etat, force = false) {
  const actuelle = lireVersion(D_CACHE()) || lireVersion(D_LIVRE()) || {};
  etat('Recherche de la dernière version…', 0);
  const c = await getJSON(`https://api.github.com/repos/${DEPOT}/commits/${BRANCHE}`, 8000);
  const sha = c.sha;
  if (!force && sha === actuelle.sha) { journal('version web à jour', sha.slice(0, 7)); return false; }
  const arbre = await getJSON(`https://api.github.com/repos/${DEPOT}/git/trees/${sha}`);
  const fichiers = arbre.tree.filter(t => t.type === 'blob' && !IGNORER.test(t.path));
  if (!fichiers.some(f => f.path === 'index.html')) throw new Error('index.html absent du dépôt');
  const total = fichiers.reduce((s, f) => s + (f.size || 0), 0) || 1;
  const tmp = D_CACHE() + '-nouveau';
  await fsp.rm(tmp, { recursive: true, force: true });
  await fsp.mkdir(tmp, { recursive: true });
  let fait = 0;
  for (const f of fichiers) {
    etat(`Téléchargement de la nouvelle version… ${Math.round(fait / total * 100)} %`, fait / total);
    const r = await net.fetch(`https://raw.githubusercontent.com/${DEPOT}/${sha}/${encodeURI(f.path)}`, { signal: AbortSignal.timeout(180000), cache: 'no-store' });
    if (!r.ok) throw new Error(`${f.path} -> ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    if (f.size && b.length !== f.size) throw new Error(`${f.path} : taille ${b.length} au lieu de ${f.size}`);
    await fsp.writeFile(path.join(tmp, f.path), b);
    fait += f.size || 0;
  }
  let simulateur = '';
  try { simulateur = (fs.readFileSync(path.join(tmp, 'index.html'), 'utf8').match(/app\.js\?v=([\w.]+)/) || [])[1] || ''; } catch (e) {}
  await fsp.writeFile(path.join(tmp, 'version-web.json'), JSON.stringify({ sha, date: c.commit?.committer?.date, simulateur, message: (c.commit?.message || '').split('\n')[0] }, null, 2));
  const vieux = D_CACHE() + '-ancien';
  await fsp.rm(vieux, { recursive: true, force: true });
  if (fs.existsSync(D_CACHE())) await fsp.rename(D_CACHE(), vieux);
  await fsp.rename(tmp, D_CACHE());
  await fsp.rm(vieux, { recursive: true, force: true });
  journal('nouvelle version web', sha.slice(0, 7), simulateur);
  return true;
}

// ---------- fichiers servis en local ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.bin': 'application/octet-stream',
};
function servir() {
  protocol.handle(SCHEMA, async (req) => {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const f = path.normalize(path.join(webDir, p));
    if (!f.startsWith(path.normalize(webDir))) return new Response('interdit', { status: 403 });
    try {
      const st = await fsp.stat(f);
      if (!st.isFile()) throw new Error('pas un fichier');
      const r = await net.fetch(pathToFileURL(f).toString());
      return new Response(r.body, { status: 200, headers: { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' } });
    } catch (e) {
      return new Response('introuvable', { status: 404 });
    }
  });
}

// ---------- mode test : filtre des appels au serveur ----------
function filtreServeur(ses) {
  ses.webRequest.onBeforeRequest({ urls: [`*://${SERVEUR}/*`] }, (d, cb) => {
    const u = new URL(d.url);
    const bloque = reglages.horsLigne || (reglages.neCompterPas && u.pathname.startsWith('/api/presence'));
    if (bloque) journal('mode test : appel bloqué', d.method, u.pathname);
    cb({ cancel: bloque });
  });
  // Le serveur n'accepte que les pages venant de brikobike.github.io : la page de l'appli (briko://app) était
  // refusée (comptes, synchro, groupe, courses, conversion en ligne). On ajoute l'autorisation à ses réponses,
  // comme il le fait pour la page en ligne.
  ses.webRequest.onHeadersReceived({ urls: [`*://${SERVEUR}/*`] }, (d, cb) => {
    const h = d.responseHeaders || {};
    if (Object.keys(h).some(k => k.toLowerCase() === 'access-control-allow-origin')) return cb({});
    cb({ responseHeaders: { ...h,
      'Access-Control-Allow-Origin': [ORIGINE], Vary: ['Origin'],
      'Access-Control-Allow-Methods': ['GET, POST, OPTIONS'],
      'Access-Control-Allow-Headers': ['Content-Type, X-Nom-Fichier, Authorization'],
      'Access-Control-Max-Age': ['86400'] } });
  });
}

// ---------- Bluetooth ----------
let choixBT = null; // { fen, cb, liste }
let btDernier = ''; // adresse du dernier appareil choisi dans la fenêtre de choix
function fermerChoix(id) {
  if (!choixBT) return;
  const { fen, cb } = choixBT;
  choixBT = null;
  if (id) btDernier = id;
  try { cb(id || ''); } catch (e) {}
  if (fen && !fen.isDestroyed()) fen.close();
}
function bluetooth(win) {
  win.webContents.on('select-bluetooth-device', (e, liste, cb) => {
    e.preventDefault();
    if (btAuto) { btAutoListe(btAuto, liste, cb); return; }
    if (choixBT) {
      choixBT.cb = cb; choixBT.liste = liste;
      if (!choixBT.fen.isDestroyed()) choixBT.fen.webContents.send('bt-liste', liste);
      return;
    }
    const fen = new BrowserWindow({
      parent: win, modal: true, width: 460, height: 520, resizable: false, minimizable: false, maximizable: false,
      title: 'Choisir l’appareil Bluetooth', backgroundColor: '#0c1418', autoHideMenuBar: true, show: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
    });
    choixBT = { fen, cb, liste };
    fen.setMenu(null);
    fen.loadFile(path.join(__dirname, 'choix-bluetooth.html'));
    fen.once('ready-to-show', () => fen.show());
    fen.webContents.on('did-finish-load', () => { if (choixBT && choixBT.fen === fen) fen.webContents.send('bt-liste', choixBT.liste); });
    fen.on('closed', () => { if (choixBT && choixBT.fen === fen) fermerChoix(''); });
  });
  ipcMain.on('bt-choix', (_e, id) => fermerChoix(id));
  const FERMER = {
    fr: ['Fermer', 'Annuler', 'Fermer BRIKO-RIDE ULTRA ?', 'Une sortie en cours est sauvegardée régulièrement : vous pourrez la reprendre à la prochaine ouverture.'],
    en: ['Close', 'Cancel', 'Close BRIKO-RIDE ULTRA?', 'A ride in progress is saved regularly: you can resume it next time.'],
    de: ['Schließen', 'Abbrechen', 'BRIKO-RIDE ULTRA schließen?', 'Eine laufende Fahrt wird regelmäßig gespeichert: Sie können sie beim nächsten Start fortsetzen.'],
    it: ['Chiudi', 'Annulla', 'Chiudere BRIKO-RIDE ULTRA?', 'Un’uscita in corso viene salvata regolarmente: potrai riprenderla alla prossima apertura.'],
    es: ['Cerrar', 'Cancelar', '¿Cerrar BRIKO-RIDE ULTRA?', 'Una salida en curso se guarda con regularidad: podrás retomarla la próxima vez.'],
  };
  ipcMain.on('fermer-appli', async (_e, lang) => {
    const t = FERMER[lang] || FERMER.fr;
    const r = await dialog.showMessageBox(win, { type: 'question', buttons: [t[0], t[1]], defaultId: 0, cancelId: 1, message: t[2], detail: t[3] });
    if (r.response === 0) app.quit();
  });
  ipcMain.handle('bt-dernier', () => { const a = btDernier; btDernier = ''; return a; });
  ipcMain.handle('bt-annuler', () => btArreter());
  ipcMain.handle('bt-retrouver', (e, adrs) => btRetrouver(e.sender, Array.isArray(adrs) ? adrs.filter(a => typeof a === 'string').slice(0, 5) : []));
  // Appairage Windows (rare pour un home-trainer) : on accepte.
  win.webContents.session.setBluetoothPairingHandler((d, cb) => {
    journal('appairage bluetooth', d.pairingKind);
    if (d.pairingKind === 'providePin') cb({ confirmed: true, pin: d.pin || '0000' });
    else cb({ confirmed: true });
  });
}

// ---------- Appareils mémorisés : recherche automatique sans fenêtre de choix ----------
// 1) une recherche de 6 s au plus (tous appareils) pour voir lesquels des appareils retenus sont là ;
// 2) pour chacun de ceux-là, la demande d'origine est rejouée et l'appareil choisi d'office.
// La page déclenche ces demandes avec un geste simulé (executeJavaScript(…, true)) ; si la personne ouvre
// elle-même la fenêtre de choix pendant ce temps, la recherche automatique s'arrête (btArreter).
let btAuto = null;   // { mode: 'presence' | 'cible', adrs, vus, cb, fini }
let btEnCours = null; // promesse de la recherche en cours
let btStop = false;
function btAutoListe(a, liste, cb) {
  a.cb = cb;
  if (a.fini || btStop) return btAutoFin(a);
  if (a.mode === 'presence') {
    for (const d of liste) if (a.adrs.includes(d.deviceId)) a.vus.add(d.deviceId);
    if (a.vus.size >= a.adrs.length) btAutoFin(a);
  } else if (liste.some(d => d.deviceId === a.adrs[0])) {
    a.cb = null; a.fini = true;
    cb(a.adrs[0]);
  }
}
function btAutoFin(a) {
  a.fini = true;
  const cb = a.cb; a.cb = null;
  if (cb) { try { cb(''); } catch (e) {} }
}
async function btEssai(wc, a, code, ms) {
  btAuto = a;
  const t = setTimeout(() => btAutoFin(a), ms);
  try { return await wc.executeJavaScript(code, true); } catch (e) { return false; } finally { clearTimeout(t); btAutoFin(a); if (btAuto === a) btAuto = null; }
}
function btRetrouver(wc, adrs) {
  if (btEnCours || !adrs.length || !win || wc !== win.webContents) return [];
  btStop = false;
  btEnCours = (async () => {
    const p = { mode: 'presence', adrs, vus: new Set(), cb: null, fini: false };
    await btEssai(wc, p, 'window.__brikoBT && window.__brikoBT.presence()', 6000);
    const trouves = [];
    for (const adr of adrs) {
      if (btStop || !p.vus.has(adr)) continue;
      const ok = await btEssai(wc, { mode: 'cible', adrs: [adr], cb: null, fini: false }, `window.__brikoBT && window.__brikoBT.cible(${JSON.stringify(adr)})`, 8000);
      if (ok) trouves.push(adr);
    }
    if (adrs.length) journal('bluetooth : appareils retenus retrouvés', `${trouves.length}/${adrs.length}`);
    return trouves;
  })();
  return btEnCours.finally(() => { btEnCours = null; });
}
async function btArreter() {
  if (!btEnCours) return;
  btStop = true;
  if (btAuto) btAutoFin(btAuto);
  try { await btEnCours; } catch (e) {}
}

// ---------- menu d'accueil en pleine page ----------
// La page du simulateur montre son menu dans un panneau de 700 px au milieu de l'écran (pensé pour téléphone).
// Dans l'appli PC/Mac, on l'étale sur toute la fenêtre (contenu centré, 1200 px au plus, textes plus grands).
const CSS_MENU_PLEINE_PAGE = `#menu{padding:0!important;place-items:stretch!important}
#menu .card{width:100%!important;max-width:none!important;height:100%!important;max-height:none!important;border-radius:0!important;border:0!important;background:rgba(10,16,20,.86)!important;padding:34px 56px 26px!important;font-size:17px}
#menu h1{font-size:42px!important;margin:4px 0 6px}
#menu .route{margin:18px 0!important;font-size:19px}
#menu .tabs{margin:16px 0 8px!important;gap:6px!important;overflow:visible!important}
#menu .tabs button{flex:1 1 0!important;padding:14px 6px!important;font-size:17px!important}
#menu .tabs button i{font-size:30px!important}
#menu .mbody{padding-bottom:24px!important;font-size:17px}
#menu #go{padding:20px!important;font-size:24px!important}`;
let cleCssMenu = null;
async function appliquerMenuPleinePage() {
  if (!win || win.isDestroyed()) return;
  const wc = win.webContents;
  if (cleCssMenu) { try { await wc.removeInsertedCSS(cleCssMenu); } catch (e) {} cleCssMenu = null; }
  if (reglages.menuPleinePage) { try { cleCssMenu = await wc.insertCSS(CSS_MENU_PLEINE_PAGE); } catch (e) {} }
}

// ---------- fenêtre principale ----------
let win = null;
function creerFenetre() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 800, minHeight: 500, backgroundColor: '#0c1418', show: false,
    title: 'BRIKO-RIDE ULTRA', icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true,
      backgroundThrottling: false, spellcheck: false,
    },
  });
  win.maximize();
  bluetooth(win);
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^mailto:|^tel:|^sms:/i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (url.startsWith(ORIGINE)) return;
    e.preventDefault();
    if (/^https?:|^mailto:|^tel:|^sms:/i.test(url)) shell.openExternal(url).catch(() => {});
  });
  wc.on('dom-ready', () => { cleCssMenu = null; appliquerMenuPleinePage(); });
  wc.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle(titre()); });
  wc.on('render-process-gone', (_e, d) => journal('page arrêtée', d.reason));
  wc.on('console-message', (e) => { if (e.level === 'error') journal('console', e.message); });
  // Plein écran appliqué une fois la fenêtre affichée (sur une fenêtre encore cachée, Windows peut l'ignorer).
  win.once('ready-to-show', () => { win.show(); if (reglages.pleinEcran) setTimeout(() => win.setFullScreen(true), 50); });
  win.loadURL(`${ORIGINE}/index.html`);
}
function titre() {
  const t = [];
  if (reglages.horsLigne) t.push('HORS LIGNE');
  else if (reglages.neCompterPas) t.push('MODE TEST');
  return `BRIKO-RIDE ULTRA${t.length ? ' — ' + t.join(', ') : ''}`;
}

// ---------- menu ----------
async function verifierMaintenant(force = false) {
  try {
    const nv = await mettreAJour(() => {}, force);
    if (nv) {
      webDir = dossierWeb();
      const r = await dialog.showMessageBox(win, { type: 'info', buttons: ['Recharger maintenant', 'Plus tard'], message: 'Nouvelle version téléchargée', detail: versionWebTexte() });
      if (r.response === 0) win.webContents.reloadIgnoringCache();
    } else dialog.showMessageBox(win, { type: 'info', message: 'Vous avez déjà la dernière version.', detail: versionWebTexte() });
  } catch (e) {
    journal('mise à jour impossible', e.message);
    dialog.showMessageBox(win, { type: 'warning', message: 'Mise à jour impossible', detail: `Internet ne répond pas ou GitHub refuse pour le moment.\n${e.message}` });
  }
  menu();
}
function aPropos() {
  dialog.showMessageBox(win, { type: 'info', message: `BRIKO-RIDE ULTRA pour ${SYSTEME} ${app.getVersion()}`, detail: `Page : ${versionWebTexte()}\nMoteur : Chromium ${process.versions.chrome}, Electron ${process.versions.electron}` });
}
function menu() {
  const m = Menu.buildFromTemplate([
    ...(MAC ? [{ label: 'BRIKO-RIDE ULTRA', submenu: [
      { label: 'À propos de BRIKO-RIDE ULTRA', click: aPropos },
      { type: 'separator' },
      { label: 'Masquer BRIKO-RIDE ULTRA', role: 'hide' },
      { label: 'Masquer les autres', role: 'hideOthers' },
      { label: 'Tout afficher', role: 'unhide' },
      { type: 'separator' },
      { label: 'Quitter BRIKO-RIDE ULTRA', role: 'quit' },
    ] }] : []),
    { label: 'Fichier', submenu: [
      { label: 'Plein écran', accelerator: MAC ? 'Ctrl+Cmd+F' : 'F11', click: () => win.setFullScreen(!win.isFullScreen()) },
      { label: 'Ouvrir en plein écran', type: 'checkbox', checked: reglages.pleinEcran,
        click: (i) => { reglages.pleinEcran = i.checked; ecrireReglages(); } },
      { label: 'Menu d’accueil en pleine page', type: 'checkbox', checked: reglages.menuPleinePage,
        click: (i) => { reglages.menuPleinePage = i.checked; ecrireReglages(); appliquerMenuPleinePage(); } },
      { label: 'Recharger la page', accelerator: 'CmdOrCtrl+R', click: () => win.webContents.reload() },
      ...(MAC ? [] : [{ type: 'separator' }, { label: 'Quitter', accelerator: 'Alt+F4', role: 'quit' }]),
    ] },
    // Sur Mac, sans ce menu, Cmd+C / Cmd+V ne marchent pas dans les champs de texte.
    ...(MAC ? [{ label: 'Édition', submenu: [
      { label: 'Annuler', role: 'undo' }, { label: 'Rétablir', role: 'redo' }, { type: 'separator' },
      { label: 'Couper', role: 'cut' }, { label: 'Copier', role: 'copy' }, { label: 'Coller', role: 'paste' },
      { label: 'Tout sélectionner', role: 'selectAll' },
    ] }] : []),
    { label: 'Mode test', submenu: [
      { label: 'Ne pas compter mes sorties sur le serveur', type: 'checkbox', checked: reglages.neCompterPas,
        click: (i) => { reglages.neCompterPas = i.checked; ecrireReglages(); win.setTitle(titre()); } },
      { label: 'Hors ligne : aucun échange avec le serveur briko-bike', type: 'checkbox', checked: reglages.horsLigne,
        sublabel: 'coupe aussi « Convertir en ligne » et le groupe par le serveur',
        click: (i) => { reglages.horsLigne = i.checked; ecrireReglages(); win.setTitle(titre()); } },
    ] },
    { label: 'Mise à jour', submenu: [
      { label: `Version : ${versionWebTexte()}`, enabled: false },
      { label: 'Chercher la dernière version maintenant', click: () => verifierMaintenant(false) },
      { label: 'Mettre à jour automatiquement au démarrage', type: 'checkbox', checked: reglages.majAuto,
        click: (i) => { reglages.majAuto = i.checked; ecrireReglages(); } },
      { label: 'Retélécharger toute la page', click: () => verifierMaintenant(true) },
    ] },
    { label: 'Aide', submenu: [
      { label: 'Outils de développement', accelerator: MAC ? 'Alt+Cmd+I' : 'F12', click: () => win.webContents.toggleDevTools() },
      { label: 'Ouvrir le dossier de l’appli (journal, réglages)', click: () => shell.openPath(DOSSIER()) },
      { type: 'separator' },
      ...(MAC ? [] : [{ label: 'À propos', click: aPropos }]),
    ] },
  ]);
  Menu.setApplicationMenu(m);
}

// ---------- écran de chargement + mise à jour au démarrage ----------
async function demarrage() {
  if (!reglages.majAuto) return;
  const ecran = new BrowserWindow({ width: 460, height: 220, frame: false, resizable: false, backgroundColor: '#0c1418', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  ecran.loadFile(path.join(__dirname, 'chargement.html'));
  ecran.once('ready-to-show', () => ecran.show());
  const etat = (txt, part) => { if (!ecran.isDestroyed()) ecran.webContents.send('etat', { txt, part }); };
  try { await mettreAJour(etat); } catch (e) { journal('mise à jour impossible (on garde la version actuelle)', e.message); }
  if (!ecran.isDestroyed()) ecran.close();
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

app.whenReady().then(async () => {
  lireReglages();
  journal('démarrage', SYSTEME, app.getVersion(), process.versions.electron, process.arch);
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(true));
  ses.setPermissionCheckHandler(() => true);
  ses.setDevicePermissionHandler(() => true);
  filtreServeur(ses);
  servir();
  await demarrage();
  webDir = dossierWeb();
  journal('page :', webDir, versionWebTexte());
  menu();
  creerFenetre();
});
