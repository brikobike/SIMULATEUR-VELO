// Parcours en tronçons : choisir dans la liste celui à rouler, reprendre ou recommencer, sans perdre l'endroit des autres ;
// l'enchaînement vers le tronçon suivant continue. CAPT=dossier : captures.
const { chromium } = require('playwright'), troncons = require('./troncons-fabriques.cjs');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&sea=summer`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const T = await troncons(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: D ? 2 : 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
  const cap = async (n) => { if (D) { await p.waitForTimeout(800); await p.screenshot({ path: `${D}/${n}.png` }); } };
  await p.goto(URL0); await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 });
  const serie = () => p.evaluate(() => ({ n: __dbg.route()?.serie?.n, km: +document.getElementById('startkm').value, txt: document.getElementById('rtronc').textContent, page: document.querySelector('section.tab:not([hidden])').dataset.tab }));
  const charge = (n) => p.waitForFunction((n) => __dbg.route()?.serie?.n === n && !document.querySelector('section.tab[data-tab=rouler]').hidden, n, { timeout: 60000 }).then(() => p.waitForTimeout(600));
  const liste = async () => { await p.click('.mnav [data-tab=parcours]'); if (!await p.locator('.trliste').count()) await p.click('.trtete'); await p.waitForSelector('.trliste'); await p.waitForTimeout(500); };
  const choix = () => p.$$eval('.trchoix button', l => l.map(e => e.textContent));
  const dist = () => p.evaluate(() => parseFloat(document.getElementById('dist').textContent.replace(/\s/g, '').replace(',', '.')));
  const rouler = async () => { await p.click('#go'); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 }); await p.waitForTimeout(1500); };
  const menu = async () => { await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(600); };
  await p.setInputFiles('#gpxfile', [T[0], T[1], T[2]]);
  await p.waitForFunction(() => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes('3/4')), null, { timeout: 90000 }); await p.waitForTimeout(2500);
  await liste();
  ok('4 lignes, celui qui manque est grisé', await p.locator('.trong').count() === 4 && await p.locator('.trong[data-n="4"]').isDisabled());
  // arrêté au milieu du tronçon 3
  await p.click('.trong[data-n="3"]'); await charge(3);
  await p.evaluate(() => { document.getElementById('startkm').value = 20; }); await rouler(); await p.keyboard.press('Digit3'); await p.waitForTimeout(7000); await menu();
  await p.keyboard.press('Escape'); await liste(); await p.waitForFunction(() => /arrêté/.test(document.querySelector('.trong[data-n="3"]')?.textContent), null, { timeout: 15000 }).catch(() => {}); await cap('1-liste');
  ok('endroit du tronçon 3 affiché', /arrêté au km 12[23]/.test(await p.locator('.trong[data-n="3"]').textContent()), await p.locator('.trong[data-n="3"]').textContent());
  // refaire le 2
  await p.click('.trong[data-n="2"]'); await charge(2); let s = await serie();
  ok('un appui charge le tronçon 2, départ à son début', s.n === 2 && s.km === 0 && s.page === 'rouler' && /2\/4.*51,2/.test(s.txt), s); await cap('2-rouler');
  await rouler(); let d = await dist(); ok('départ au km 51,2 du parcours entier', Math.abs(d - 51.2) < 0.6, d);
  await menu(); await p.keyboard.press('Escape'); await liste(); await p.click('.trong[data-n="3"]'); await p.waitForSelector('.trchoix');
  ok('tronçon 3 : reprendre ou recommencer', (await choix()).length === 2 && /12[23]/.test((await choix())[0]), await choix()); await cap('3-reprendre-ou-recommencer');
  await p.click('.trchoix button >> nth=0'); await charge(3); s = await serie(); ok('reprise du tronçon 3 au bon endroit', s.km > 19.9 && s.km < 21, s);
  // refaire le 2 jusqu'au bout : enchaînement vers le 3, dont l'endroit reste proposé
  await liste(); await p.click('.trong[data-n="2"]'); await p.waitForTimeout(1500);
  if (await p.locator('.trchoix').count()) await p.click('.trchoix button >> nth=-1'); await charge(2);
  await p.evaluate(() => { document.getElementById('startkm').value = (__dbg.route().length - 1150) / 1000; }); await rouler(); await p.keyboard.press('Digit7');
  await p.waitForFunction(() => __dbg.route()?.serie?.n === 3, null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(8000); s = await serie(); d = await dist(); ok('le tronçon 3 s\'enchaîne tout seul', s.n === 3 && d > 102 && d < 105, [s, d]);
  await menu(); await p.keyboard.press('Escape'); await liste();
  ok('tronçon 2 terminé : plus d\'endroit gardé', !/arrêté/.test(await p.locator('.trong[data-n="2"]').textContent()), await p.locator('.trong[data-n="2"]').textContent());
  await p.click('.trong[data-n="3"]'); await p.waitForSelector('.trchoix'); const l = await choix();
  ok('l\'ancien endroit du tronçon 3 est toujours proposé', /12[23]/.test(l[0]) && /début/.test(l[l.length - 1]), l); await cap('4-tronçon-3-apres-enchainement');
  // recommencer le tronçon déjà chargé
  await p.click('.trchoix button >> nth=-1'); await p.waitForTimeout(800); s = await serie(); ok('recommencer le tronçon chargé : départ à son début', s.n === 3 && s.km === 0 && s.page === 'rouler', s);
  if (D) { await liste(); await p.click('.trong[data-n="3"]').catch(() => {}); await p.setViewportSize({ width: 1366, height: 768 }); await cap('5-pc'); }
  await b.close(); process.exit(ko ? 1 : 0);
})();
