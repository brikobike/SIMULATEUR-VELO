// Cycliste repère d'un tronçon au suivant : arrivé avant nous au bout, il attend, puis rattrape ce temps ; l'écart est gardé.
const { chromium } = require('playwright'), troncons = require('./troncons-fabriques.cjs');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, JSON.stringify(d)); };
(async () => {
  const T = await troncons(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', '{"hudStyle":"bandeau","bandeauOffice":1,"quality":"basse","repOn":true,"repW":"3","mass":"75","bmass":"8.5"}'); for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
  await c.route(u => u.hostname !== 'localhost', r => r.abort());
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&sea=summer`); await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await p.waitForTimeout(2500);
  await p.setInputFiles('#gpxfile', [T[0], T[1]]); await p.waitForFunction(() => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes('2/4')), null, { timeout: 90000 }); await p.waitForTimeout(2500);
  await p.click('.mnav [data-tab=parcours]'); if (!await p.locator('.trliste').count()) await p.click('.trtete'); await p.waitForSelector('.trliste'); await p.waitForTimeout(500);
  await p.click('.trong[data-n="1"]'); await p.waitForTimeout(600); if (await p.locator('.trchoix').count()) await p.click('.trchoix button >> nth=-1');
  await p.waitForFunction(() => __dbg.route()?.serie?.n === 1 && !document.querySelector('section.tab[data-tab=rouler]').hidden, null, { timeout: 60000 }); await p.waitForTimeout(600);
  await p.evaluate(() => { const T = __dbg.trainer; Object.defineProperty(T, 'connected', { get: () => true, configurable: true }); for (const [k, v] of [['power', 225], ['cadence', 88], ['hr', 150]]) Object.defineProperty(T, k, { get: () => v, set() {}, configurable: true }); __dbg.useTrainer(); document.getElementById('startkm').value = (__dbg.route().length - 1150) / 1000; document.getElementById('go').click(); });
  await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden && __rep.parti, null, { timeout: 180000 });
  // à 20 m du bout : il y arrive tout de suite et attend le tronçon suivant
  await p.evaluate(() => { const r = __dbg.route(); __rep.r.placer(r.length - 20, 8); window.__h = []; setInterval(() => __h.push([__dbg.route().serie?.n, Math.round(__dbg.bike.s), Math.round(__rep.r.s), Math.round(__rep.r.dette)]), 200); });
  await p.waitForFunction(() => __dbg.route()?.serie?.n === 2, null, { timeout: 200000 }); await p.waitForTimeout(4000);
  const h = await p.evaluate(() => __h), a = h.filter(x => x[0] === 1).pop(), z = h[h.length - 1];
  ok('arrivé au bout avant nous : il attend', a[3] > 3, a);
  ok('tronçon suivant : il repart et rattrape son attente, toujours devant', z[0] === 2 && z[3] === 0 && z[2] - z[1] > a[2] - a[1] + 20 && z[2] - z[1] < 3000, [a, z]);
  await b.close(); process.exit(ko ? 1 : 0);
})();
