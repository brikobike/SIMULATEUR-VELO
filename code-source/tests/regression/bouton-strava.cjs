// 12.82 : « ■ Strava » à la place de « ■ Terminer » dans la barre du bas quand l'envoi direct est possible ; confirmation avant
// l'envoi, fin sans envoi possible, échec d'envoi rattrapable. Serveur Strava simulé : rien ne part vers le vrai Strava.
// ECRAN=pc|tel|paysage ; CAP=<dossier> pour garder des captures.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`, E = process.env.ECRAN || 'tel', CAP = process.env.CAP;
const VUE = { pc: [1366, 768], tel: [390, 780], paysage: [844, 390] }[E];
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + E + ' : ' + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: VUE[0], height: VUE[1] }, isMobile: E !== 'pc', hasTouch: E !== 'pc', deviceScaleFactor: CAP ? 2 : 1, locale: 'fr-FR' });
  let envois = 0, panne = false;
  await c.route('**/api/sante', r => r.fulfill({ json: { strava: true }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await c.route('**/api/strava/**', r => {
    const h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (/\/upload$/.test(q.url())) { envois++; return panne ? r.fulfill({ status: 500, json: { error: 'essai de panne' }, headers: h }) : r.fulfill({ json: { id: 1, activity_id: 42 }, headers: h }); }
    return r.fulfill({ json: {}, headers: h });
  });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (sessionStorage.essai) return; sessionStorage.essai = 1; localStorage.setItem('simvelo:strava', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: 4e9 })); });
  const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
  const cap = (n) => CAP ? p.screenshot({ path: `${CAP}/${E}-${n}.png` }) : 0;
  const barre = () => p.evaluate(() => { __stopUi(); const e = document.getElementById('stopbtn'); return e.textContent + (e.classList.contains('stv') ? '*' : ''); });
  const act = (a) => p.evaluate((a) => document.querySelector(`#ctrls [data-act=${a}]`).click(), a);
  const vis = (id) => p.locator('#' + id).isVisible();
  const partir = async () => {
    await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 });
    await p.evaluate(() => { const D = __dbg, T = D.trainer; Object.defineProperty(T, 'connected', { get: () => true, configurable: true }); for (const [k, v] of [['power', 220], ['cadence', 84], ['hr', 150]]) Object.defineProperty(T, k, { get: () => v, set() {}, configurable: true }); D.useTrainer(); });
    await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 });
  };
  // 100 s déjà enregistrées, sans attendre
  const remplir = () => p.evaluate(() => { const r = __rec, q = r.pts[r.pts.length - 1]; const n = Array.from({ length: 100 }, (_, i) => { const a = q.slice(); a[0] = q[0] - (100 - i) * 1000; a[6] = 220; a[9] = 1; return a; }); r.pts.unshift(...n); });
  await p.goto(URL0); await partir(); await p.waitForFunction(() => __rec.pts.length > 1, null, { timeout: 60000 });
  ok('début de sortie : « Terminer »', await barre() === '■ Terminer', await barre());
  await act('stop'); ok('sortie trop courte : pas de choix Strava', !(await vis('stopStv')) && await p.textContent('#stopYes') === 'Terminer'); await p.click('#stopNo');
  await remplir(); ok('sortie valable : « Strava »', await barre() === '■ Strava*', await barre());
  await p.waitForTimeout(1500); if (E !== 'pc' && await p.locator('#ctrls .more').isVisible()) await p.click('#ctrls .more');
  const place = await p.evaluate(() => { const r = document.getElementById('stopbtn').getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }); ok('bouton entier à l\'écran', place); await cap('1-barre');
  await act('stop'); ok('confirmation : envoyer, finir sans envoyer, continuer', await vis('stopStv') && await p.textContent('#stopYes') === 'Terminer sans envoyer' && await vis('stopNo')); await p.waitForTimeout(400); await cap('2-confirmation');
  ok('rien envoyé sans confirmation', envois === 0); await p.click('#stopNo'); ok('« Continuer » reprend la sortie', !(await vis('stopPanel')) && !(await vis('pause')) && envois === 0);
  // panne : la sortie se renvoie depuis l'écran de fin
  panne = true; await act('stop'); await p.click('#stopStv'); await p.waitForFunction(() => /Échec/.test(document.getElementById('expmsg2').textContent), null, { timeout: 15000 });
  ok('échec dit, bouton d\'envoi encore là', await vis('stv2') && !(await p.isDisabled('#stv2')) && envois === 1, envois);
  panne = false; await p.click('#stv2'); await p.waitForFunction(() => /envoyée sur Strava/.test(document.getElementById('expmsg2').textContent), null, { timeout: 15000 });
  await p.evaluate(() => document.getElementById('expmsg2').scrollIntoView({ block: 'nearest' })); ok('nouvel essai réussi', envois === 2, envois);
  // deuxième sortie : envoi direct du premier coup
  await p.click('#again'); await partir(); await p.waitForFunction(() => __rec.pts.length > 1, null, { timeout: 60000 }); ok('sortie suivante : « Terminer » au départ', await barre() === '■ Terminer', await barre());
  await remplir(); await act('stop'); await p.click('#stopStv'); await p.waitForFunction(() => /envoyée sur Strava/.test(document.getElementById('expmsg2').textContent), null, { timeout: 15000 }); await p.waitForTimeout(500);
  const m = await p.evaluate(() => { const r = document.getElementById('expmsg2').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; }); ok('« Sortie envoyée » visible sans défiler', envois === 3 && m[0] >= 0 && m[1] <= m[2], [envois, m]); await cap('3-envoyee');
  // finir sans envoyer
  await p.click('#again'); await partir(); await p.waitForFunction(() => __rec.pts.length > 1, null, { timeout: 60000 }); await remplir(); await act('stop'); await p.click('#stopYes'); await p.waitForTimeout(1500);
  ok('« Terminer sans envoyer » : résumé, rien envoyé, envoi encore possible', envois === 3 && await vis('finish') && await vis('stv2'), envois);
  // Strava non connecté
  await p.click('#again'); await p.evaluate(() => __strava.disconnect()); await partir(); await p.waitForFunction(() => __rec.pts.length > 1, null, { timeout: 60000 }); await remplir();
  ok('Strava non connecté : « Terminer »', await barre() === '■ Terminer', await barre()); await act('stop'); ok('Strava non connecté : fenêtre habituelle', !(await vis('stopStv')) && await p.textContent('#stopYes') === 'Terminer');
  await p.click('#stopYes'); await p.waitForTimeout(1500);
  const bo = await p.evaluate(() => { const e = document.getElementById('stv2'), r = e.querySelector('svg')?.getBoundingClientRect(); e.scrollIntoView({ block: 'center' }); return [e.getAttribute('aria-label'), e.textContent.trim(), r && Math.round(r.width), r && Math.round(r.height), getComputedStyle(e).backgroundColor]; });
  ok('Strava non connecté : bouton officiel « Connect with Strava » entier (237 × 48)', await vis('stv2') && bo[0] === 'Connect with Strava' && bo[1] === '' && bo[2] === 237 && bo[3] === 48, bo); await p.waitForTimeout(400); await cap('4-connecter');
  await b.close(); process.exit(ko ? 1 : 0);
})();
