// Mini-carte sur un écran à densité non entière (Samsung 2,8125, PC à 125 %) : le fond doit être la même image que sur un
// écran à densité entière (avant : rayé, gris, décalé). Sortie : OK / ÉCHEC.
// CAP=dossier : garde aussi une capture de la mini-carte. PORT : serveur à tester (8765 par défaut).
const { chromium } = require('playwright');
const PACK = process.env.PACK || __dirname + '/packs/ventoux-ar.simvelo';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const imgs = {}, errs = [];
  for (const dpr of [3, 2.8125, 1.25]) {
    const cx = await b.newContext({ viewport: { width: 384, height: 700 }, deviceScaleFactor: dpr, locale: 'fr-FR' });
    const p = await cx.newPage(); p.on('pageerror', e => errs.push(String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(3000);
    if (PACK !== 'non') {
      const L = await p.evaluate(() => __dbg.route().length);
      await p.setInputFiles('#gpxfile', PACK);
      await p.waitForFunction(l => __dbg.route().length !== l, L, { timeout: 60000 }); await p.waitForTimeout(3000);
    }
    await p.click('#go'); await p.waitForFunction(() => { const m = document.getElementById('map'), d = m.width && m.getContext('2d').getImageData(m.width >> 1, m.height >> 1, 1, 1).data; return document.getElementById('loading').hidden && d && d[3] > 0; }, null, { timeout: 90000 }); await p.waitForTimeout(3000);   // carte dessinée (machine lente : pas encore 3 s après l'appui)
    if (process.env.CAP) await p.locator('#map').screenshot({ path: `${process.env.CAP}/map-${dpr}.png`, timeout: 60000 });
    // image réduite à 24 × 24 pour comparer les fonds entre eux
    imgs[dpr] = await p.evaluate(() => {
      const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(document.getElementById('map'), 0, 0, 24, 24); return [...g.getImageData(0, 0, 24, 24).data];
    });
    await cx.close();
  }
  let bad = 0;
  for (const dpr of [2.8125, 1.25]) {
    const e = imgs[3].reduce((a, v, i) => a + Math.abs(v - imgs[dpr][i]), 0) / imgs[3].length, ok = e < 8;
    if (!ok) bad++; console.log(`${ok ? 'OK     ' : 'ÉCHEC  '}mini-carte identique à la densité ${dpr} (écart ${e.toFixed(1)})`);
  }
  if (errs.length) { bad++; console.log('ÉCHEC  erreurs JavaScript', errs); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
