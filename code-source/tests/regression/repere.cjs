// Cycliste repère dans l'appli : réglage au curseur, même allure à W/kg égaux, écart affiché, bouton ↺, menu puis reprise, case décochée, réglage retenu.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
  const D = process.env.CAPT, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: D ? { width: 1280, height: 720 } : { width: 640, height: 400 }, deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); window.__W = 225; });
  const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
  const ouvrir = async () => { await p.goto(`http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&sea=summer&q=${D ? 'haute' : 'basse'}`); await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await p.waitForTimeout(3000);
    await p.evaluate(() => { const T = __dbg.trainer; Object.defineProperty(T, 'connected', { get: () => true, configurable: true }); for (const [k, v] of [['power', () => window.__W], ['cadence', () => 88], ['hr', () => 150]]) Object.defineProperty(T, k, { get: v, set() {}, configurable: true }); __dbg.useTrainer(); }); };
  const roule = () => p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 });
  const regle = (w, on = true) => p.evaluate(([w, on]) => { const r = document.getElementById('repW'), c = document.getElementById('repOn'); r.value = w; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); c.checked = on; c.dispatchEvent(new Event('change')); return document.getElementById('repVal').textContent + ' · ' + document.getElementById('repInfo').textContent; }, [w, on]);
  const etat = () => p.evaluate(() => { const m = document.getElementById('mplist'), q = m.querySelector('.rep'); return { s: __dbg.bike.s, r: __rep.r.s, w: __rep.r.w, vu: !!__rep.obj?.visible, txt: q && !m.hidden ? q.textContent : '' }; });
  const shot = async (n) => { if (D) await p.screenshot({ path: `${D}/${n}.png` }); };
  await ouvrir();
  if (D) await p.addStyleTag({ content: '#toast{display:none!important}' });
  ok('éteint d\'office', await p.evaluate(() => !document.getElementById('repOn').checked));
  await p.evaluate(() => { const m = document.getElementById('mass'); m.value = 75; m.dispatchEvent(new Event('change')); });
  let x = await regle(3); ok('curseur : W/kg et watts affichés', /3,0 W\/kg · 225 W pour vos 75 kg/.test(x), x);
  await p.evaluate(() => { document.getElementById('startkm').value = 5; document.getElementById('go').click(); }); await roule();
  await p.waitForFunction(() => __dbg.bike.s >= 5150, null, { timeout: 600000 }); await p.waitForTimeout(700);
  let e = await etat(); ok('225 W pour 75 kg : côte à côte avec le repère à 3 W/kg', Math.abs(e.r - e.s) < 2 && e.w === 225 && /3,0 W\/kg.*à côté de vous/.test(e.txt), e); await shot('cote-a-cote');
  await p.evaluate(() => { window.__W = 110; }); await p.waitForFunction(() => __rep.r.s - __dbg.bike.s > 18, null, { timeout: 600000 }); await p.waitForTimeout(700);
  e = await etat(); ok('moins fort que lui : il passe devant, toujours à 225 W', e.r > e.s + 15 && e.w === 225 && /m devant/.test(e.txt), e); ok('dessiné', e.vu, e); await shot('devant');
  if (D) for (const [n, w, h] of [['tel', 390, 780], ['paysage', 780, 360]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(2500); await shot(n); }
  if (D) await p.setViewportSize({ width: 1280, height: 720 });
  await regle(1); await p.evaluate(() => { window.__W = 400; }); await p.waitForFunction(() => __dbg.bike.s - __rep.r.s > 20, null, { timeout: 600000 }); await p.waitForTimeout(700);
  e = await etat(); ok('réglage changé en route : 75 W, il passe derrière', e.w === 75 && /1,0 W\/kg.*m derrière/.test(e.txt), e);
  await p.waitForTimeout(D ? 20000 : 20000);
  const a = await etat(); await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(1500); await ouvrir();
  ok('réglage retenu', await p.evaluate(() => document.getElementById('repOn').checked && document.getElementById('repW').value === '1'));
  await p.waitForSelector('#sessGo', { state: 'visible', timeout: 60000 }); await p.evaluate(() => document.getElementById('sessGo').click()); await roule(); await p.waitForTimeout(1000);
  e = await etat(); ok('« Reprendre » : il est resté où il était', e.s - e.r > 15 && Math.abs(e.r - a.r) < 60, [a, e]);
  await p.locator('#mplist .repR').dispatchEvent('pointerdown'); await p.waitForTimeout(300); const f = await etat(); ok('↺ le ramène à côté', f.s - f.r < (e.s - e.r) / 2, [e, f]);
  await regle(1, false); await p.waitForTimeout(1200); e = await etat(); ok('case décochée : plus rien', !e.vu && !e.txt, e);
  if (D) { await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(1500); await regle(3); await p.evaluate(() => { const r = document.getElementById('repOn'); for (let n = r; n; n = n.parentElement) { n.hidden = false; if (n.tagName === 'DETAILS') n.open = true; } r.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(800); await shot('reglage'); }
  await b.close(); process.exit(ko ? 1 : 0);
})();
