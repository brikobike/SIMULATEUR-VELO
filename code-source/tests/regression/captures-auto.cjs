// 13.58 (Patrick) : photos et vidéos enregistrées toutes seules dès la prise, sans cliquer sur « Enregistrer ».
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const D = process.env.CAPT;
  const ouvrir = async (nom, opt = {}, avant = null) => {
    const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: D ? 2 : 1, hasTouch: true, locale: 'fr-FR', acceptDownloads: true, ...opt });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
    if (avant) await c.addInitScript(avant);
    const p = await c.newPage(), dl = []; p.on('pageerror', e => ok(nom + ' : erreur', false, String(e))); p.on('download', d => dl.push(d));
    await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__dbg && window.__captures, null, { timeout: 120000 }); await p.waitForTimeout(4000);
    return { c, p, dl, nom };
  };
  const rouler = async ({ p }) => { await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(3000); };
  const nb = (p) => p.evaluate(() => __captures.list(0, Date.now() + 1e6).then(l => l.length));
  const attendre = async (f, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise(r => setTimeout(r, 300)); } return false; };
  const photo = async ({ p }) => { const n = await nb(p); await p.evaluate(() => document.querySelector('#ctrls [data-act=photo]').click()); return attendre(async () => await nb(p) > n); };
  const film = async ({ p }) => { const n = await nb(p); await p.evaluate(() => document.getElementById('vidbtn').click()); await p.waitForTimeout(2500); await p.evaluate(() => document.getElementById('vidbtn').click()); return attendre(async () => await nb(p) > n); };
  const finir = async ({ p }) => { await p.evaluate(() => { document.querySelector('#ctrls [data-act=stop]').click(); document.getElementById('stopYes').click(); }); await p.waitForFunction(() => !document.getElementById('finish').hidden, null, { timeout: 30000 }); await p.waitForTimeout(1500); };
  const fin = ({ p }) => p.evaluate(() => { const B = document.getElementById('capBox2'), a = B.querySelector('.capauto'); return { vu: !B.hidden, note: a.hidden ? '' : a.textContent, tout: !B.querySelector('.capall').hidden, n: B.querySelectorAll('.capit').length }; });

  // 1) navigateur (PC, Chrome Android) : téléchargement direct
  let X = await ouvrir('navigateur'); await rouler(X);
  ok('navigateur : photo prise', await photo(X)); ok('photo téléchargée sans autre clic', await attendre(() => X.dl.length === 1), X.dl.map(d => d.suggestedFilename()).join());
  if (X.dl[0]) { const f = await X.dl[0].path(); ok('fichier JPEG complet', fs.readFileSync(f).subarray(0, 2).toString('hex') === 'ffd8', fs.statSync(f).size + ' octets'); }
  ok('message clair', await attendre(async () => /enregistrée dans les téléchargements/.test(await X.p.textContent('#toast')), 4000), await X.p.textContent('#toast'));
  if (D) await X.p.screenshot({ path: D + '/photo-pendant-la-sortie.png' });
  ok('film pris', await film(X)); ok('film téléchargé sans autre clic', await attendre(() => X.dl.length === 2), X.dl.map(d => d.suggestedFilename()).join());
  // case décochée : comme avant
  await X.p.evaluate(() => { const e = document.getElementById('capAuto'); e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await photo(X); await X.p.waitForTimeout(2500); ok('case décochée : rien de téléchargé', X.dl.length === 2);
  await finir(X); let F = await fin(X); ok('fin : 2 déjà enregistrées, le reste proposé', F.vu && F.n === 3 && /\(2\)/.test(F.note) && F.tout, JSON.stringify(F));
  await X.p.evaluate(() => document.querySelector('#capBox2 .capall').click()); ok('« Tout enregistrer » ne prend que le reste', await attendre(() => X.dl.length === 3, 8000) && (await X.p.waitForTimeout(1500), X.dl.length === 3));
  await X.p.reload(); await X.p.waitForFunction(() => window.__dbg, null, { timeout: 120000 }); await X.p.waitForTimeout(3000); ok('choix retenu', !(await X.p.isChecked('#capAuto')));
  await X.c.close();

  // 2) appli Android 1.4+ : galerie, une capture à la fois
  const faux = (refus) => `window.__sauves = []; window.__enCours = 0; window.__max = 0; window.SIMVELO_APP = 'android'; window.Capacitor = { isNativePlatform: () => true, Plugins: {
    Share: { share: () => { window.__partage = 1; return Promise.resolve({}); } }, Filesystem: { writeFile: async (o) => ({ uri: 'file:///' + o.path }), appendFile: async () => ({}) },
    SimVelo: { saveMedia: async (o) => { __max = Math.max(__max, ++__enCours); await new Promise(r => setTimeout(r, 300)); __enCours--; if (${refus}) throw new Error('Autorisation de stockage refusée'); __sauves.push(o.name + ' ' + o.mime); return {}; } } } };`;
  X = await ouvrir('Android', {}, faux(false)); await rouler(X);
  await photo(X); await photo(X); await film(X);
  ok('Android : 3 captures dans la galerie', await attendre(() => X.p.evaluate(() => __sauves.length === 3)), (await X.p.evaluate(() => __sauves.join(' | '))));
  ok('une à la fois, sans menu Partager ni téléchargement', await X.p.evaluate(() => __max === 1 && !window.__partage) && !X.dl.length);
  await finir(X); F = await fin(X); ok('fin : toutes enregistrées, plus de « Tout enregistrer »', /galerie.*\(3\)/.test(F.note) && !F.tout && F.n === 3, JSON.stringify(F));
  if (D) { await X.p.evaluate(() => document.getElementById('capBox2').scrollIntoView({ block: 'center' })); await X.p.waitForTimeout(500); await X.p.screenshot({ path: D + '/fin-de-sortie.png' }); }
  await X.c.close();

  // 3) galerie refusée : la capture n'est pas perdue et reste proposée
  X = await ouvrir('refus', {}, faux(true)); await rouler(X); await photo(X);
  ok('refus : message « gardée pour la fin »', await attendre(async () => /gardée pour la fin/.test(await X.p.textContent('#toast')), 5000));
  await finir(X); F = await fin(X); ok('refus : proposée à la fin', F.n === 1 && !F.note && F.tout, JSON.stringify(F)); await X.c.close();

  // 4) iPhone : aucune question pendant la sortie, comme avant
  X = await ouvrir('iPhone', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  ok('iPhone : rien d\'automatique, case masquée', await X.p.evaluate(() => __captures.autoMode === '' && document.getElementById('capAuto').closest('label').hidden)); await X.c.close();
  await b.close(); process.exit(ko ? 1 : 0);
})();
