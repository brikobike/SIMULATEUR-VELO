// 13.17 : départ au tronçon 2 (ou au milieu d'un tronçon) = compteur à 0 ; seuls les km et le D+ roulés comptent, à l'écran, dans la
// sortie envoyée à Strava et au café. Reprise et enchaînement vers le tronçon suivant : ce qui a été roulé reste compté. CAPT=dossier : captures.
// LOT=depart | milieu | reprise | suite (tout si absent)
const { chromium } = require('playwright'), troncons = require('./troncons-fabriques.cjs');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&sea=summer`, D = process.env.CAPT, lot = (n) => !process.env.LOT || process.env.LOT === n;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, JSON.stringify(d)); };
(async () => {
  const T = await troncons(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR' });
  // réglages d'un utilisateur d'avant la 13.17, qui avait la position dans son bandeau
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', '{"hudStyle":"bandeau","bandeauOffice":1,"quality":"basse","bdoCases":"t,v,p,fc,cad,g,km,up"}'); });
  // décor non dessiné (sauf captures) : seuls les compteurs sont lus, et l'image logicielle bloque la page plusieurs secondes sur une machine lente
  if (!D) await c.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
  await c.route(u => u.hostname !== 'localhost', r => r.abort());   // sans réseau : les services de cartes, parfois lents, ne changent rien au compteur
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
  const lire = () => p.evaluate(() => { const n = (i) => parseFloat(document.getElementById(i).textContent.replace(/\s/g, '').replace(',', '.')), S = JSON.parse(localStorage.getItem('simvelo:sess') || 'null') || {};
    return { n: __dbg.route().serie?.n, km: n('dist'), up: n('dplus'), s: Math.round(__dbg.bike.s), bandeau: document.getElementById('bdo').textContent.replace(/\s+/g, ' '), rec: __rec.meters, md: S.md }; });
  const ouvrir = async () => { await p.goto(URL0); await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await p.waitForTimeout(2500); };
  const partir = async (sel) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden, null, { timeout: 180000 }); await p.waitForTimeout(1200); };
  const menu = async () => { await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(800); };
  const troncon = async (n) => { await p.click('.mnav [data-tab=parcours]'); if (!await p.locator('.trliste').count()) await p.click('.trtete'); await p.waitForSelector('.trliste'); await p.waitForTimeout(500);
    await p.click(`.trong[data-n="${n}"]`); await p.waitForTimeout(600); if (await p.locator('.trchoix').count()) await p.click('.trchoix button >> nth=-1');
    await p.waitForFunction((n) => __dbg.route()?.serie?.n === n && !document.querySelector('section.tab[data-tab=rouler]').hidden, n, { timeout: 60000 }); await p.waitForTimeout(600); };
  const depart = (km) => p.evaluate((k) => { document.getElementById('startkm').value = k; }, km);
  await ouvrir(); await p.setInputFiles('#gpxfile', [T[0], T[1], T[2]]);
  await p.waitForFunction(() => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes('3/4')), null, { timeout: 90000 }); await p.waitForTimeout(2500);

  let a; if (lot('depart')) {
  await troncon(2); await partir('#go'); a = await lire();
  ok('départ au tronçon 2 : compteur à 0', a.n === 2 && a.km < 0.3 && a.up < 15, a);
  ok('bandeau : « km roulés » à la place de la position', /km roulés/.test(a.bandeau) && !/51,/.test(a.bandeau), a.bandeau);
  if (D) await p.screenshot({ path: `${D}/depart-troncon-2.png` });
  await p.keyboard.press('Digit7'); await p.waitForTimeout(25000); a = await lire();
  ok('le compteur avance avec les km roulés, comme la sortie enregistrée', a.km > 0.03 && Math.abs(a.km * 1000 - a.s) < 60 && Math.abs(a.rec - a.s) < 60, a);
  await menu(); await p.keyboard.press('Escape');

  } if (lot('milieu') || lot('reprise')) {
  await troncon(2); await depart(20); await partir('#go'); a = await lire();
  ok('départ au milieu du tronçon : ni km ni D+ d\'avance', a.s > 19900 && a.km < 0.3 && a.up < 15, a);
  await p.keyboard.press('Digit7'); await p.waitForFunction(() => { const t = document.getElementById('time').textContent.split(':'); return +t[1] * 60 + +t[2] >= 34; }, null, { timeout: 90000 }); await menu();   // une sortie de moins de 30 s n'est pas proposée à la reprise
  const z = await lire();
  if (lot('reprise')) {
    await ouvrir(); await p.waitForSelector('#sessGo', { state: 'visible', timeout: 30000 }); await partir('#sessGo'); a = await lire();
    ok('« Reprendre la sortie » : km et D+ roulés gardés', z.km > 0.03 && a.km >= z.km - 0.05 && a.km < z.km + 0.4 && Math.abs(a.up - z.up) < 15, [z, a]);
  }
  if (lot('milieu')) {   // plus tard, nouvelle sortie depuis l'endroit gardé : 0 km roulé, D+ déjà grimpé sur ce parcours gardé (Patrick : « reprises comprises »)
    if (lot('reprise')) await menu();
    const g = await p.evaluate(() => { localStorage.setItem('simvelo:sess', 'null'); const k = Object.keys(localStorage).find(k => k.startsWith('simvelo:pos:')), [s, u] = localStorage.getItem(k).split(';').map(Number); localStorage.setItem(k, s + ';' + (u - 100)); return [s, u, __dbg.route().totalUp]; });   // comme si 100 m avaient été grimpés avant
    await ouvrir(); await partir('#go'); a = await lire();
    ok('nouvelle sortie à l\'endroit gardé : 0 km, D+ fait avant gardé', a.s > 19900 && a.km < 0.3 && a.up >= 90 && a.up < 130, [a, g]);
  }
  if (!process.env.LOT) { await menu(); await p.keyboard.press('Escape'); }
  } if (lot('suite')) {
  await troncon(1); await p.evaluate(() => { document.getElementById('startkm').value = (__dbg.route().length - 1150) / 1000; }); await partir('#go'); await p.keyboard.press('Digit7');
  // D+ fait : ne repart pas de 0 au changement de tronçon. Comme si 400 m avaient déjà été grimpés (endroit gardé avec son D+)
  await menu(); await p.evaluate(() => { localStorage.setItem('simvelo:sess', 'null'); const r = __dbg.route(), s = Math.round(__dbg.bike.s), k = Object.keys(localStorage).find(k => k.startsWith('simvelo:pos:') && k.endsWith(':' + Math.round(r.length))) || Object.keys(localStorage).find(k => k.startsWith('simvelo:pos:')); localStorage.setItem(k, s + ';' + Math.round(r.upCum[Math.round(s / 5)] - 400)); });
  await ouvrir(); await partir('#go'); const d0 = await lire(); await p.keyboard.press('Digit7');
  await p.waitForFunction(() => __dbg.route()?.serie?.n === 2, null, { timeout: 240000 }).catch(() => {}); await p.waitForTimeout(9000); a = await lire();
  ok('enchaînement du tronçon 1 au 2 : seule la distance roulée, sans saut', a.n === 2 && a.km > 0.1 && a.km < 3 && Math.abs(a.rec / 1000 - a.km) < 0.15, a);
  ok('D+ fait : continue au tronçon suivant', d0.n === 1 && d0.up >= 390 && a.up >= d0.up && a.up < d0.up + 80, [d0.up, a.up]);
  // choix remis à la main : respecté ensuite
  await p.evaluate(() => { const e = document.getElementById('bdoCases'); e.value = 't,v,p,fc,cad,g,km,up'; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(800); await menu(); await ouvrir();
  ok('position remise à la main : gardée', await p.inputValue('#bdoCases') === 't,v,p,fc,cad,g,km,up', await p.inputValue('#bdoCases'));
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
