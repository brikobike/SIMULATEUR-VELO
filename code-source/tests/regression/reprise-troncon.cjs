// Sortie qui a changé de tronçon, retour au menu puis « Reprendre » (iPad, 2026-12-28 : une heure de sortie effacée, 6 points
// au lieu de tout, « Strava impossible ») : tous les points restent, dans la page et après un redémarrage de l'appli.
// VIEUX=1 : la sortie gardée vient d'une version sans identifiant (12.79 et avant).
const { chromium } = require('playwright'), troncons = require('./troncons-fabriques.cjs');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const T = await troncons(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
  const pret = () => p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 });
  const trainer = () => p.evaluate(() => { const D = __dbg, T = D.trainer; Object.defineProperty(T, 'connected', { get: () => true, configurable: true }); for (const [k, v] of [['power', 420], ['cadence', 84], ['hr', 150]]) Object.defineProperty(T, k, { get: () => v, set() {}, configurable: true }); D.useTrainer(); });
  const roule = async () => { await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 }); };
  const act = (a) => p.evaluate((a) => document.querySelector(`#ctrls [data-act=${a}]`).click(), a);
  const gardee = () => p.evaluate(() => new Promise((res) => { const r = indexedDB.open('simvelo-ride', 1); r.onsuccess = () => { const q = r.result.transaction('ride').objectStore('ride').get('last'); q.onsuccess = () => { const o = q.result; r.result.close(); res({ n: o.n, m: o.flat[(o.n - 1) * 10 + 4], t0: o.flat[0], recule: o.flat.some((v, i) => i % 10 === 4 && i > 10 && v < o.flat[i - 10] - 1) }); }; }; }));
  const reprendre = async () => { await p.waitForSelector('#sessGo', { state: 'visible', timeout: 60000 }); await p.evaluate(() => document.getElementById('sessGo').click()); await roule(); await p.waitForTimeout(5000); };
  await p.goto(URL0); await pret();
  await p.setInputFiles('#gpxfile', [T[0], T[1], T[2]]);
  await p.waitForFunction(() => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes('3/4')), null, { timeout: 90000 }); await p.waitForTimeout(2500);
  await p.click('.mnav [data-tab=parcours]'); if (!await p.locator('.trliste').count()) await p.click('.trtete'); await p.waitForSelector('.trliste'); await p.click('.trong[data-n="2"]');
  await p.waitForFunction(() => __dbg.route()?.serie?.n === 2 && !document.querySelector('section.tab[data-tab=rouler]').hidden, null, { timeout: 60000 }); await p.waitForTimeout(600);
  await trainer(); const km0 = await p.evaluate(() => document.getElementById('startkm').value = (__dbg.route().length - 1900) / 1000);
  await p.click('#go'); await roule();
  await p.waitForFunction(() => __dbg.route()?.serie?.n === 3, null, { timeout: 400000 }); await p.waitForTimeout(8000);
  await act('menu'); await p.waitForTimeout(1500);
  const a = await gardee(); ok('avant la reprise : plus d\'une minute enregistrée, sur deux tronçons', a.n > 60 && a.m > 700, a);
  await p.keyboard.press('Escape'); await reprendre(); await act('menu'); await p.waitForTimeout(1500);
  const d = await gardee(); ok('« Reprendre » garde toute la sortie', d.t0 === a.t0 && d.n > a.n && d.m > a.m && d.m < a.m + 400 && !d.recule, [a, d]);
  // appli fermée puis rouverte
  if (process.env.VIEUX) await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('simvelo:sess')); delete o.rid; localStorage.setItem('simvelo:sess', JSON.stringify(o)); });
  await p.reload(); await pret(); await p.waitForTimeout(3000); await trainer(); await reprendre();
  await act('stop'); await p.evaluate(() => document.getElementById('stopYes').click()); await p.waitForTimeout(1500);
  let f = await gardee(); ok('reprise après redémarrage : toute la sortie est là', f.t0 === a.t0 && f.n > d.n && f.m > d.m && !f.recule, [d, f]);
  const fin = await p.evaluate(() => ({ vu: !document.getElementById('finish').hidden, txt: document.getElementById('fintxt').textContent, exp: document.getElementById('exp2').disabled || document.getElementById('exp').disabled, j: (JSON.parse(localStorage.getItem('simvelo:journal') || '[]')).filter(l => / SORTIE /.test(l)).slice(-2) }));
  ok('fin : Strava possible, distance de toute la sortie', fin.vu && !fin.exp && /Strava possible/.test(fin.j[1]) && Math.abs(parseFloat(fin.txt.replace(',', '.')) - f.m / 1000) < 0.3, [fin, f]);
  await b.close(); process.exit(ko ? 1 : 0);
})();
