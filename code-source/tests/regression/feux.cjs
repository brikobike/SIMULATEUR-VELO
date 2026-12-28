// 12.75 (Patrick) : lampe frontale et feu avant visibles jour et nuit dès qu'ils sont pris ; « Feux automatiques » oui d'office ;
// sur non, message à la tombée de la nuit, allumage par le message, les Sacoches ou la touche L ; sans lampe, le message propose de les prendre.
// CAPT=dossier : captures en qualité Ultra (téléphone).
const { chromium } = require('playwright');
(async () => {
  const D = process.env.CAPT, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: D ? 2 : 1, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await c.addInitScript((q) => { window.__gpuWarn = 1; Element.prototype.requestFullscreen = () => Promise.resolve(); const L = (k, v) => { if (localStorage.getItem('simvelo:' + k) == null) localStorage.setItem('simvelo:' + k, v); };
    L('noacct', '1'); L('secu', '1'); L('bvFait', '1'); L('regardAide2', '3'); L('tod', JSON.stringify({ tod: 'noon', time: '12:00', wx: 'sun', sea: 'auto' })); L('ui', JSON.stringify({ quality: q, botsN: '0', boarsOn: false, bandeauOffice: 1, hudStyle: 'bandeau', conseilsOn: false })); }, D ? 'ultra' : 'basse');
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
  await p.route(u => !/^(localhost|127\.)/.test(u.hostname) && /^http/.test(u.protocol), r => r.abort());
  const menu = () => p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 90000 });
  const rouler = async () => { await p.evaluate(() => { document.getElementById('bienvenue').hidden = true; document.getElementById('startkm').value = 64.9; document.getElementById('go').click(); }); await p.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('hud').hidden, null, { timeout: 90000 }); await p.waitForTimeout(500); };
  const set = (id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  const heure = async (h) => { await set('tod', h); await p.waitForFunction((n) => n ? window.__night > 0.6 : window.__night < 0.05, h === 'night', { timeout: 60000 }); };
  const etat = () => p.evaluate(() => { let l = null, f = null; __scene.traverse(o => { if (o.userData.headlamp && o.userData.setKit) { const H = o.userData.headlamp; let s = 0; H.anchor.traverse(x => { if (x.isSpotLight) s = x.intensity; }); if (s || H.anchor.children.some(x => x.isSpotLight)) { l = { vu: H.parts.every(x => x.visible), verre: H.lensM.emissiveIntensity, faisceau: s }; o.traverse(x => { if (x.isMesh && x.geometry.type === 'CylinderGeometry' && x.material.emissive?.getHex() === 0xfff6e0) f = { vu: x.visible, verre: x.material.emissiveIntensity }; }); } } }); return { l, f, msg: !document.getElementById('feuxMsg').hidden, txt: document.getElementById('feuxTxt').textContent, go: document.getElementById('feuxGo').textContent }; });
  const jusqua = async (f, ms = 30000) => { const t = Date.now(); let e; do { e = await etat(); if (f(e)) return [true, e]; await p.waitForTimeout(300); } while (Date.now() - t < ms); return [false, e]; };
  const J = JSON.stringify, voir = async (n, f) => { const [v, e] = await jusqua(f); ok(n, v, J(e)); };
  const allume = (e) => e.l.vu && e.f.vu && e.l.verre > 2 && e.f.verre > 2 && e.l.faisceau > 300, eteint = (e) => e.l.vu && e.f.vu && !e.l.verre && !e.f.verre && !e.l.faisceau;
  await p.goto('http://localhost:8765/?lang=fr'); await menu();
  ok('« Feux automatiques » : oui d\'office', await p.evaluate(() => document.getElementById('feuxAuto').value === 'oui'));
  await rouler();
  await voir('auto, jour : lampe et feu visibles, éteints', eteint);
  await heure('night'); await voir('auto, nuit : allumés tout seuls, sans message', e => allume(e) && !e.msg);
  await heure('noon'); await voir('auto, jour revenu : éteints', eteint);
  await p.evaluate(() => { document.querySelector('#ctrls [data-act=kit]').click(); });
  ok('auto : pas de ligne « Allumer mes feux »', await p.evaluate(() => !document.querySelector('[data-kit=feux]')));
  await p.evaluate(() => { for (const k of ['lamp', 'light']) document.querySelector(`[data-kit=${k}]`).click(); document.getElementById('kitClose').click(); });
  await voir('rangés : ni lampe ni feu', e => !e.l.vu && !e.f.vu);
  await heure('night'); await voir('sans lampe : le message propose de les prendre', e => e.msg && /pas de lampe/.test(e.txt) && e.go === 'Prendre et allumer');
  await p.waitForTimeout(200); await p.click('#feuxGo'); await voir('« Prendre et allumer »', e => allume(e) && !e.msg);
  await heure('noon'); await set('feuxAuto', 'non'); await voir('non : le jour, visibles et éteints (interrupteur coupé)', e => (e.l.vu && e.f.vu));
  await p.evaluate(() => { document.querySelector('#ctrls [data-act=kit]').click(); document.querySelector('[data-kit=feux]').click(); });
  ok('Sacoches : ligne « Allumer mes feux »', await p.evaluate(() => /Éteints/.test(document.querySelector('[data-kit=feux]').textContent)));
  await p.evaluate(() => document.getElementById('kitClose').click()); await voir('éteints par les Sacoches', eteint);
  await heure('night'); await voir('non, nuit : éteints et message', e => eteint(e) && e.msg && /lampe frontale et votre feu avant/.test(e.txt) && e.go === 'Allumer');
  for (const [n, w, h] of [['portrait', 390, 780], ['petit', 320, 568], ['paysage', 780, 360], ['pc', 1366, 768]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
    const m = await p.evaluate(() => { const r = document.getElementById('feuxMsg').getBoundingClientRect(), g = document.getElementById('feuxGo').getBoundingClientRect(), e = document.elementFromPoint(g.x + g.width / 2, g.y + g.height / 2), B = document.getElementById('bdo').getBoundingClientRect(); return { x: r.left | 0, y: r.top | 0, d: r.right | 0, b: r.bottom | 0, touche: e?.id === 'feuxGo', bandeau: B.bottom | 0 }; });
    ok(`message ${n} : entier et touchable`, m.x >= 0 && m.d <= w && m.b <= h && m.touche && m.y >= m.bandeau - 2, J(m));
  }
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(300);
  await p.click('#feuxGo'); await voir('« Allumer »', e => allume(e) && !e.msg);
  await p.keyboard.press('l'); await voir('touche L : éteints', eteint); await p.keyboard.press('l'); await voir('touche L : allumés', allume);
  await p.reload(); await menu(); ok('le choix « non » est gardé', await p.evaluate(() => document.getElementById('feuxAuto').value === 'non'));
  await rouler(); await heure('night'); await voir('nouvelle sortie de nuit : message tout de suite', e => e.msg && eteint(e));
  await p.click('#feuxNo'); await voir('« Plus tard » ferme le message', e => !e.msg);
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC ', e.message); process.exit(1); });
