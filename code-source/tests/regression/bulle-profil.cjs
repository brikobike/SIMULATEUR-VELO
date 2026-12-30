// 11.93 (Patrick : « la petite bulle jaune dans le graphique empêche de voir où l'on se situe ») : l'étiquette km · D+
// reste dans la bande au-dessus du relief ; sur le relief, il n'y a que le point jaune de la position.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const OUT = process.env.OUT; let ko = 0;
  for (const [w, h, km, dpr] of [[360, 780, 2, 3], [360, 780, 95, 3], [740, 340, 2, 2], [1280, 720, 189, 1]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? dpr : 1, isMobile: w < 1000, hasTouch: w < 1000, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
    const p = await c.newPage();
    p.on('pageerror', e => { console.log('ERR', String(e)); ko++; });
    await p.goto('http://localhost:' + (process.env.PORT || 8765) + '/?tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
    await p.evaluate((k) => { document.getElementById('startkm').value = Math.min(k, document.getElementById('startkm').max); }, km);
    await p.evaluate(() => document.getElementById('go').click());
    // graphique dessiné au moins une fois (12.14 : le départ dessine aussi les côtés, plus long sans carte graphique), puis même délai qu'avant
    await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('profile').width !== 300, null, { timeout: 60000 }); await p.waitForTimeout(3000);
    const r = await p.evaluate(() => {
      const c = document.getElementById('profile'), k = devicePixelRatio, band = Math.round(20 * k), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let haut = 0, large = 0;
      for (let y = 0; y < c.height; y++) {
        let a = c.width, z = -1;
        for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (Math.abs(d[i] - 244) < 3 && Math.abs(d[i + 1] - 211) < 3 && Math.abs(d[i + 2] - 94) < 3) { if (y < band) haut++; a = Math.min(a, x); z = x; } }
        if (y >= band && z >= 0) large = Math.max(large, (z - a + 1) / k);
      }
      return { haut: haut / k / k, large, h: c.clientHeight };
    });
    const ok = r.haut > 300 && r.large > 2 && r.large < 12; if (!ok) ko++;
    console.log((ok ? 'OK     ' : 'ÉCHEC  ') + `${w}x${h} km ${km}`, JSON.stringify(r));
    if (OUT) await p.screenshot({ path: `${OUT}/${w}-${km}.png` });
    await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
