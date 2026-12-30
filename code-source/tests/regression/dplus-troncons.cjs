// Patrick (2026-12-30) : sur le graphique du bas, le D+ repartait de 0 à chaque tronçon alors que les km continuaient.
// L'étiquette (position et curseur glissé) donne le D+ depuis le début du parcours entier ; un tronçon d'avant manque : « (tronçon n) ».
const { chromium } = require('playwright'), troncons = require('./troncons-fabriques.cjs');
const D = process.env.CAPT; let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, JSON.stringify(d)); };
(async () => {
  const T = await troncons(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = async () => {
    const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve();
      const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (x, ...a) { if (/^km .*D\+/.test(x)) window.__etiq = x; return f.call(this, x, ...a); }; });
    await c.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
    await c.route(u => u.hostname !== 'localhost', r => r.abort());
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&sea=summer`); await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await p.waitForTimeout(2500); return p;
  };
  const importer = async (p, L) => { await p.setInputFiles('#gpxfile', L); await p.waitForFunction((n) => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes(n + '/4')), L.length, { timeout: 90000 }); await p.waitForTimeout(2500); };
  const rouler = async (p, n, km) => {
    if (await p.evaluate(() => document.getElementById('menu').hidden)) { await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(800); }
    await p.click('.mnav [data-tab=parcours]'); if (!await p.locator('.trliste').count()) await p.click('.trtete'); await p.waitForSelector('.trliste'); await p.waitForTimeout(500);
    await p.click(`.trong[data-n="${n}"]`); await p.waitForTimeout(600); if (await p.locator('.trchoix').count()) await p.click('.trchoix button >> nth=-1');
    await p.waitForFunction((n) => __dbg.route()?.serie?.n === n && !document.querySelector('section.tab[data-tab=rouler]').hidden, n, { timeout: 60000 }); await p.waitForTimeout(600);
    await p.evaluate((k) => { document.getElementById('startkm').value = k; window.__etiq = null; }, km); await p.evaluate(() => document.getElementById('go').click());
    await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden && window.__etiq, null, { timeout: 180000 }); await p.waitForTimeout(1200);
    return lire(p); };
  const lire = (p) => p.evaluate(() => { const x = window.__etiq, m = /^km ([\d\s,.]+) · D\+ ([\d\s]+) m(.*)$/.exec(x.replace(/[\u202f\u00a0]/g, ' ')); return { x, km: parseFloat(m[1].replace(/\s/g, '').replace(',', '.')), up: +m[2].replace(/\s/g, ''), s: __dbg.bike.s, fin: m[3], pas: __dbg.route().length }; });
  // vérité : D+ de l'ancien calcul sur chaque tronçon, jusqu'au début du suivant
  let p = await page(); await importer(p, T);
  const total = await p.evaluate(() => [...document.querySelectorAll('#lib .libname')].map(e => e.textContent.replace(/[\u202f\u00a0]/g, ' ')).find(x => /4\/4/.test(x))), tot = +/([\d ]+) m D\+/.exec(total)[1].replace(/ /g, '');
  const fins = []; let av = 0;
  for (let n = 1; n <= 4; n++) {
    const a = await rouler(p, n, 0.5), up = await p.evaluate(() => { const r = __dbg.route(); return { cum: Array.from(r.upCum), km0: r.serie.km0, L: r.length }; });
    const i = Math.round(a.s / 5); ok(`tronçon ${n} : D+ depuis le début du parcours`, Math.abs(a.up - av - up.cum[i]) <= 12 && a.fin === '', [a.x, 'attendu ' + Math.round(av + up.cum[i])]);
    if (n > 1) ok(`tronçon ${n} : le D+ ne redescend pas`, a.up >= fins[n - 2] - 12, [a.up, fins[n - 2]]);
    if (D && n === 3) await p.locator('#profile').screenshot({ path: `${D}/troncon-3.png` });
    if (n === 3) {   // curseur glissé
      const q = await p.locator('#profile').boundingBox(); await p.mouse.move(q.x + q.width * 0.3, q.y + q.height * 0.6); await p.mouse.down(); await p.mouse.move(q.x + q.width * 0.6, q.y + q.height * 0.6, { steps: 4 }); await p.waitForTimeout(700);
      const g = await lire(p), k = Math.round((g.km - up.km0) * 200); ok('curseur glissé : même D+ cumulé', g.km > a.km + 5 && Math.abs(g.up - av - up.cum[k]) <= 12, [g.x, 'attendu ' + Math.round(av + up.cum[k])]);
      if (D) await p.locator('#profile').screenshot({ path: `${D}/curseur-glisse.png` });
      await p.mouse.move(q.x + q.width * 0.6, q.y - 300); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(1500);
    }
    const suiv = n < 4 ? await p.evaluate(async (n) => { const db = await new Promise(r => { const o = indexedDB.open('simvelo'); o.onsuccess = () => r(o.result); }); const st = db.objectStoreNames[0]; const l = await new Promise(r => { const g = db.transaction(st).objectStore(st).get('libindex'); g.onsuccess = () => r(g.result); }); return l?.find(e => e.serie?.n === n + 1)?.serie.km0; }, n) : null;
    av += up.cum[suiv ? Math.min(up.cum.length - 1, Math.round((suiv - up.km0) * 200)) : up.cum.length - 1]; fins.push(av);
  }
  ok('total de Mes parcours = fin du graphique', Math.abs(tot - av) <= 12, [tot, Math.round(av)]);
  // fiches d'avant cette version (sans dfin) : complétées toutes seules au menu
  await p.evaluate(async () => { const db = await new Promise(r => { const o = indexedDB.open('simvelo'); o.onsuccess = () => r(o.result); }), st = db.objectStoreNames[0], t = db.transaction(st, 'readwrite').objectStore(st), l = await new Promise(r => { const g = t.get('libindex'); g.onsuccess = () => r(g.result); }); for (const e of l) delete e.dfin; await new Promise(r => { t.put(l, 'libindex').onsuccess = r; }); });
  await p.reload(); await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await p.waitForTimeout(9000);
  let a = await rouler(p, 3, 0.5); ok('parcours déjà sur l\'appareil : D+ cumulé aussi', a.fin === '' && a.up >= fins[1] - 12, a.x);
  await p.context().close();
  p = await page(); await importer(p, [T[1], T[2]]); a = await rouler(p, 3, 0.5);
  ok('tronçon 1 absent : l\'étiquette dit que c\'est le D+ du tronçon', a.fin === ' (tronçon 3)' && a.up < 100, a.x);
  await b.close(); process.exit(ko ? 1 : 0);
})();
