// Fantôme du meilleur chrono (12.84), dans l'appli : 1re sortie gardée, 2e avec le fantôme et l'écart, menu puis reprise, saut, case décochée.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
  const D = process.env.CAPT, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: D ? { width: 1280, height: 720 } : { width: 640, height: 400 }, deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); window.__W = 600; });
  const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
  const ouvrir = async () => { await p.goto(`http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&sea=summer&q=${D ? 'haute' : 'basse'}`); await p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await p.waitForTimeout(3000);
    await p.evaluate(() => { const T = __dbg.trainer; Object.defineProperty(T, 'connected', { get: () => true, configurable: true }); for (const [k, v] of [['power', () => window.__W], ['cadence', () => 88], ['hr', () => 150]]) Object.defineProperty(T, k, { get: v, set() {}, configurable: true }); __dbg.useTrainer(); }); };
  const roule = () => p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 });
  const partir = async (km) => { await p.evaluate((km) => { document.getElementById('startkm').value = km; document.getElementById('go').click(); }, km); await roule(); };
  const jusque = (m) => p.waitForFunction((m) => __dbg.bike.s >= m, m, { timeout: 900000 });
  const finir = async () => { await p.evaluate(() => { document.querySelector('#ctrls [data-act=stop]').click(); document.getElementById('stopYes').click(); }); await p.waitForTimeout(800); return p.evaluate(() => { const e = document.getElementById('finFan'); return e.hidden ? '' : e.textContent; }); };
  const menu = () => p.evaluate(() => document.getElementById('again').click());
  const etat = () => p.evaluate(() => { const f = __fan, m = document.getElementById('mplist'); return { s: __dbg.bike.s, ici: f.ici, ecart: f.ecart, vu: !!f.obj?.visible, txt: m.hidden ? '' : m.textContent }; });
  const shot = async (n) => { if (D) await p.screenshot({ path: `${D}/${n}.png` }); };
  await ouvrir(); await partir(5); await jusque(5060);
  let e = await etat(); ok('première fois : pas de fantôme', e.ici == null && !e.txt, e);
  await jusque(6080); let f = await finir(); ok('première fois : chrono enregistré', /Chrono enregistré/.test(f), f); await shot('fin-1'); await menu();
  // 2e fois, moins fort : le fantôme passe devant
  await p.evaluate(() => { window.__W = 380; }); await partir(5); await jusque(5150); await p.waitForTimeout(800);
  e = await etat(); ok('deuxième fois, moins fort : fantôme devant, retard affiché', e.ici > e.s && e.ecart < 0 && /de retard/.test(e.txt), e); if (D) { await shot('retard'); } else ok('fantôme dessiné', e.vu, e);
  // menu puis « Reprendre » après fermeture : même fantôme, même écart
  await p.waitForFunction(() => __fan.tr.pt > 35, null, { timeout: 600000 });   // moins de 30 s : pas de « Reprendre »
  const a = await etat(); await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(1500); await ouvrir(); await p.waitForSelector('#sessGo', { state: 'visible', timeout: 60000 }); await p.evaluate(() => { window.__W = 1300; document.getElementById('sessGo').click(); }); await roule(); await p.waitForTimeout(1500);
  e = await etat(); ok('après fermeture et « Reprendre » : écart gardé', e.ecart != null && Math.abs(e.ecart - a.ecart) < 3, [a, e]);
  await p.waitForFunction(() => __fan.ecart > 1, null, { timeout: 600000 }); await p.waitForTimeout(2500); e = await etat(); ok('plus fort : avance affichée', e.ici < e.s && /d'avance/.test(e.txt), e); await shot('avance');
  if (D) for (const [n, w, h] of [['tel', 390, 780], ['paysage', 780, 360]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(2500); await shot(n); }
  if (D) await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate(() => { const g = document.getElementById('ghostOn'); g.checked = false; }); await p.waitForTimeout(2500); e = await etat(); ok('case décochée : plus rien', !e.vu && !e.txt, e); await p.evaluate(() => { document.getElementById('ghostOn').checked = true; });
  await jusque(6080); f = await finir(); ok('record battu : annoncé à la fin', /Nouveau meilleur chrono/.test(f), f); await shot('fin-2');
  const l = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('simvelo:fan:')).map(k => JSON.parse(localStorage[k]).length)); ok('un seul chrono gardé pour cette portion', l.length === 1 && l[0] === 1, l);
  await b.close(); process.exit(ko ? 1 : 0);
})();
