// Un utilisateur ne trouvait pas comment sortir des Sacoches : « Fermer » toujours visible, sans rien recouvrir, sur téléphone (portrait, paysage) et PC.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const D = process.env.CAPT;
  const c = await b.newContext({ viewport: { width: 390, height: 730 }, deviceScaleFactor: D ? 2 : 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
  const ouvrir = () => p.evaluate(() => document.querySelector('#ctrls [data-act=kit]').click());
  const ferme = () => p.evaluate(() => document.getElementById('kitPanel').hidden && !document.getElementById('hud').hidden && document.getElementById('menu').hidden);
  const attendre = () => p.waitForTimeout(300);
  await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__vg && !document.getElementById('menu').hidden, null, { timeout: 60000 });
  await p.evaluate(() => document.getElementById('go').click());
  await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  for (const [nom, width, height] of [['portrait', 390, 730], ['petit', 320, 568], ['paysage', 780, 360], ['pc', 1366, 768]]) {
    await p.setViewportSize({ width, height }); await attendre(); await ouvrir(); await attendre();
    const m = () => p.evaluate(() => {
      const R = (id) => document.getElementById(id).getBoundingClientRect(), l = R('kitList'), f = R('kitClose'), x = R('kitX'), s = R('kitMore'), t = document.querySelector('.kithead h1').getBoundingClientRect(), L = document.getElementById('kitList');
      const libre = (r) => { const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!e && ['kitX', 'kitClose'].includes(e.id); };
      return { visibles: libre(f) && libre(x) && f.bottom <= innerHeight && x.top >= 0, separes: l.bottom <= f.top + 1 && l.bottom <= (s.height ? s.top : f.top) + 1 && x.left >= t.right && x.bottom <= l.top + 1, suite: s.height > 0 && getComputedStyle(document.getElementById('kitMore')).visibility === 'visible', defile: L.scrollHeight > L.clientHeight + 12, liste: Math.round(l.height), textes: [...L.children].every((b) => { const B = b.getBoundingClientRect(); return [...b.querySelectorAll('b,small,em')].every((e) => { const E = e.getBoundingClientRect(); return E.top >= B.top && E.bottom <= B.bottom && E.right <= B.right; }); }), large: L.scrollWidth <= L.clientWidth };
    });
    const a = await m();
    ok(`${nom} : Fermer et ✕ visibles, rien de recouvert`, a.visibles && a.separes && a.textes && a.large && a.liste > 140, JSON.stringify(a));
    ok(`${nom} : « D’autres options plus bas » seulement s’il y en a`, a.suite === a.defile);
    if (D) await p.screenshot({ path: `${D}/${nom}.png` });
    await p.evaluate(() => { const l = document.getElementById('kitList'); l.scrollTop = 1e5; }); await attendre();
    const z = await m(); ok(`${nom} : en bas de liste`, z.visibles && z.separes && !z.suite, JSON.stringify(z));
    if (D && nom === 'portrait') await p.screenshot({ path: `${D}/${nom}-bas.png` });
    const h0 = await p.evaluate(() => document.getElementById('kitList').scrollTop); await p.evaluate(() => document.querySelector('[data-kit=camel]').click());
    const h1 = await p.evaluate(() => document.getElementById('kitList').scrollTop); ok(`${nom} : prendre un objet ne remonte pas la liste`, Math.abs(h1 - h0) < 3, h0 + ' → ' + h1);
    await p.click('#kitClose'); await attendre(); ok(`${nom} : Fermer revient à la sortie`, await ferme());
  }
  for (const [n, f] of [['✕', () => p.click('#kitX')], ['Retour du téléphone', () => p.evaluate(() => history.back())], ['Échap', () => p.keyboard.press('Escape')], ['appui à côté', () => p.mouse.click(8, 400)]]) {
    await ouvrir(); await attendre(); await f(); await attendre(); ok(`${n} ferme sans quitter la sortie`, await ferme() && await p.evaluate(() => !history.state?.kit));
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
