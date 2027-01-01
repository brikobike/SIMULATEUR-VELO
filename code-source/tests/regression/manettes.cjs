// 12.86 (Patrick) : Matériel > Boutons des manettes : fonction de la croix et des boutons de couleur du Zwift Ride au choix, dessin des manettes.
// Appuis simulés par de vrais messages du protocole (0x23, masque : bit à 0 = appuyé). CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
const BTN = { left: 1, up: 2, right: 4, down: 8, a: 0x10, b: 0x20, y: 0x40, z: 0x80, shiftUpR: 0x1000, powerR: 0x4000 };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
  const D = process.env.CAPT, URL0 = `http://localhost:${process.env.PORT || 8765}/`;
  const page = async (o, url = URL0) => { const c = await b.newContext({ deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR', ...o }); await c.addInitScript(() => { localStorage.setItem('simvelo:secu', '1'); localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); });
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); await p.goto(url); await prete(p); return p; };
  const prete = async (p) => { await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 }); };
  const msg = (p, m) => p.evaluate((m) => { let v = (0xffffffff & ~m) >>> 0; const o = [0x23, 8]; while (v > 127) { o.push(v % 128 | 128); v = Math.floor(v / 128); } o.push(v); __zr.feed(new Uint8Array(o)); }, m);
  const tient = (p, k) => msg(p, BTN[k]), lache = (p) => msg(p, 0), appuie = async (p, k) => { await tient(p, k); await lache(p); };
  const regle = (p, k, a) => p.selectOption(`[data-mns=${k}]`, a);
  const ouvre = async (p) => { await p.evaluate(() => { document.querySelector('.mnav [data-tab=appareils]').click(); document.querySelector('[data-aller=manettes]').click(); }); await p.waitForTimeout(400); };
  const val = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-mns]')].map(e => [e.dataset.mns, e.value])));
  const USINE = JSON.stringify({ up: 'plus', left: 'camPrev', right: 'cam', down: 'moins', y: 'cam', z: 'etape', a: 'pause', b: 'menu', shiftUpL: 'auto', shiftDnL: 'auto', shiftUpR: 'auto', shiftDnR: 'auto' });   // boutons de vitesses : « auto » = comme avant

  for (const [nom, o] of [['telephone', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }], ['paysage', { viewport: { width: 780, height: 360 }, isMobile: true, hasTouch: true }], ['petit', { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ['pc', { viewport: { width: 1366, height: 768 } }]].filter(([n]) => !process.env.LOT || process.env.LOT === n)) {
    const p = await page(o); await ouvre(p);
    ok(nom + ' : réglages d\'usine = comportement d\'avant', JSON.stringify(await val(p)) === USINE, await val(p));
    const m = await p.evaluate(() => { const q = document.querySelector('.mbody'), r = [...document.querySelectorAll('[data-mns]')].map(e => e.getBoundingClientRect()), s = document.querySelector('.mndes svg').getBoundingClientRect(); return { deb: q.scrollWidth - q.clientWidth, min: Math.min(...r.map(x => x.width)), h: Math.min(...r.map(x => x.height)), svg: s.width, hors: r.some(x => x.right > innerWidth) }; });
    ok(nom + ' : rien ne déborde', m.deb <= 0 && m.min > 170 && m.h >= 44 && m.svg > 220 && !m.hors, m);
    await tient(p, 'z'); await p.waitForTimeout(500);
    ok(nom + ' : le bouton appuyé s\'éclaire, la sortie ne part pas', await p.evaluate(() => document.querySelector('[data-mn=z]').classList.contains('vu') && document.querySelectorAll('.mnl.vu').length === 1 && document.getElementById('hud').hidden)); await lache(p);
    await appuie(p, 'a'); ok(nom + ' : A sur cette page ne lance pas la sortie', await p.evaluate(() => !document.getElementById('menu').hidden && document.querySelector('[data-mn=a]').classList.contains('vu')));
    await p.click('[data-mn=y]'); ok(nom + ' : toucher le dessin mène à son réglage', await p.evaluate(() => document.activeElement.dataset.mns === 'y')); await p.keyboard.press('Escape');
    if (!await p.evaluate(() => document.querySelector('[data-tab=manettes]').hidden === false)) await ouvre(p);
    if (D) { await p.evaluate(() => { document.activeElement.blur(); document.querySelector('.mbody').scrollTop = 0; }); await p.waitForTimeout(300); await p.screenshot({ path: `${D}/${nom}.png` }); }
    await p.context().close();
  }
  if (!process.env.LOT || process.env.LOT === 'sortie') {
    const p = await page({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 }, URL0 + '?tod=noon');
    await p.evaluate(() => { const e = document.getElementById('quality'); e.value = 'basse'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await ouvre(p);
    await regle(p, 'left', 'regG'); await regle(p, 'right', 'regD'); await regle(p, 'y', 'photo'); await regle(p, 'z', 'carte'); await regle(p, 'down', 'frein'); await regle(p, 'up', 'sacoches'); await regle(p, 'b', 'rien'); await regle(p, 'a', 'menu');
    const choisi = JSON.stringify(await val(p)); await p.reload(); await prete(p); await ouvre(p); ok('choix gardés au rechargement', JSON.stringify(await val(p)) === choisi);
    await p.evaluate(() => document.querySelector('.mnav [data-tab=rouler]').click()); await appuie(p, 'a'); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); ok('dans le menu, A lance toujours la sortie', true);
    const R = () => p.evaluate(() => ({ l: __dbg.regard.left, r: __dbg.regard.right, yaw: __dbg.regard.yaw }));
    await tient(p, 'left'); const t1 = await p.waitForFunction(() => __dbg.regard.yaw < -0.5, null, { timeout: 60000 }).then(() => true, () => false); ok('◀ tenu : la tête tourne à gauche', t1, await R());
    await lache(p); ok('◀ relâché : retour vers la route', !(await R()).l && await p.waitForFunction(() => Math.abs(__dbg.regard.yaw) < 0.1, null, { timeout: 60000 }).then(() => true, () => false), await R());
    await tient(p, 'right'); const d1 = (await R()).r; await p.evaluate(() => __zr.lacher(__zr._t)); ok('liaison coupée bouton tenu : la tête revient', d1 && !(await R()).r);
    await lache(p); 
    await appuie(p, 'y'); ok('Y : photo', await p.waitForFunction(() => /📷 (Photo|Vos)/.test(document.getElementById('toast').textContent), null, { timeout: 30000 }).then(() => true, () => false));
    const vis = (id) => p.evaluate(i => !document.getElementById(i).hidden, id);
    await appuie(p, 'up'); const k1 = await vis('kitPanel'); await p.waitForTimeout(300); await appuie(p, 'up'); await p.waitForTimeout(300); ok('▲ : Sacoches s\'ouvrent puis se ferment', k1 && !await vis('kitPanel') && await vis('hud'));
    const carte = () => p.evaluate(() => !document.getElementById('rmap')?.hidden && !!document.getElementById('rmap'));
    await appuie(p, 'z'); await p.waitForTimeout(1500); const c1 = await carte(); if (D) await p.screenshot({ path: `${D}/carte.png` }); await appuie(p, 'z'); await p.waitForTimeout(500); ok('Z : grande carte ouverte puis fermée', c1 && !await carte(), c1);
    await appuie(p, 'powerR'); const p1 = await vis('pause'); await appuie(p, 'powerR'); ok('power-up : toujours pause', p1 && !await vis('pause'));
    await appuie(p, 'b'); await appuie(p, 'b'); ok('B « ne rien faire »', await vis('hud') && !await vis('pause') && !await vis('menu'));
    await p.evaluate(() => { const v = document.getElementById('vgMode'); v.value = 'cog'; v.dispatchEvent(new Event('change')); });
    await appuie(p, 'a'); ok('menu : le message nomme le bouton choisi', await p.evaluate(() => /sur A /.test(document.getElementById('toast').textContent)) && !await vis('menu'));
    await appuie(p, 'a'); await p.waitForTimeout(500); ok('2e appui : retour au menu', await vis('menu'));
    await ouvre(p); await p.click('[data-mnusine]'); ok('remise d\'usine', JSON.stringify(await val(p)) === USINE && await p.evaluate(() => localStorage.getItem('simvelo:zrBtn')) === '{}');
    await p.context().close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
