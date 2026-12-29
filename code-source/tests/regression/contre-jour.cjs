// 12.36 (Patrick, « image détériorée », Cap Corse près de Rogliano) : soleil bas de face, des pans entiers de feuillage
// viraient au beige à côté d'autres presque noirs. On compte les points beiges au-dessus de la route, avec et sans la correction.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const beige = async (x) => {
    const p = await b.newPage({ viewport: { width: 480, height: 270 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.clock.install({ time: new Date('2026-12-26T14:00:00+01:00') }); await p.clock.resume();
    await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { document.getElementById('botsN').value = '0'; }));   // sans cyclistes virtuels (tenue beige possible)
    await p.goto(`http://localhost:8765/?test=37.3&q=haute&p=0&cam=0&nocafe&tod=real&wx=sun&sea=auto${x}`);
    await p.waitForFunction(() => window.__ready, null, { timeout: 180000 }); await p.waitForTimeout(8000);
    // versant lointain (herbe sèche, beige lui aussi) caché : il n'était pas encore là quand ce seuil a été mesuré, et ce n'est pas du feuillage
    await p.evaluate(() => { const c = __cam.position, loin = (m) => { m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); const s = m.boundingSphere || m.geometry.boundingSphere; return Math.hypot(s.center.x - c.x, s.center.z - c.z) > 500; };
      const cacher = () => { for (const t of __dbg.farTiles().values()) { t.mesh.visible = false; for (const m of t.trees || []) m.visible = false; } for (const t of __dbg.tiles().values()) if (loin(t.mesh)) t.mesh.visible = false; requestAnimationFrame(cacher); }; cacher(); });
    // décor complet : tant qu'il arrive en fondu, le sol nu se voit entre les arbres et compte comme beige
    await p.waitForFunction(() => window.__tp && __tp.pending === 0, null, { timeout: 150000 }).catch(() => {}); await p.waitForTimeout(4000);
    await p.addStyleTag({ content: 'body>*:not(#view){visibility:hidden!important}' });
    const img = 'data:image/png;base64,' + (await p.screenshot()).toString('base64');
    const r = await p.evaluate(async (u) => {
      const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 480; c.height = 270;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, 480, 120).data; let n = 0, decor = 0;
      for (let i = 0; i < d.length; i += 4) { const [r, v, b] = [d[i], d[i + 1], d[i + 2]]; if (Math.max(r, v) >= b) { decor++; if (r > 85 && r > v * 0.97 && b < r * 0.93) n++; } }   // ciel (bleu) écarté
      return { n, decor };
    }, img);
    await p.close(); return r;
  };
  const [avant, apres] = await Promise.all([beige('&oldleaf'), beige('')]);
  const det = JSON.stringify({ avant, apres });
  dit('le défaut se voit bien sans la correction (essai valable)', avant.n > 150, det);
  dit('plus de feuillage beige face au soleil', apres.decor > 2000 && apres.n < avant.n * 0.3);
  await b.close(); process.exit(ko ? 1 : 0);
})();
