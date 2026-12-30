// Pack exact de Patrick (Ventoux) : dernière épingle avant le sommet (km 20,60). Avant la 11.34 : bord intérieur qui montait
// sur place (lames de bitume verticales = bord en escalier), bas-côté sur la route, retour décalé dessiné par-dessus l'aller.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8765/?tod=noon&sea=summer&' + (process.env.Q || '')); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-patrick.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 100000, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  await p.click('#go'); await p.waitForTimeout(3000);
  await p.evaluate(() => { __dbg.bike.s = 20590; }); await p.waitForTimeout(5000);
  await p.evaluate(() => { __dbg.bike.s = 20590; }); await p.waitForTimeout(400);
  await p.screenshot({ path: '/tmp/regression-epingle-sommet.png' });
  const r = await p.evaluate(() => {
    const R = __dbg.route(), rd = __dbg.road(), i = Math.round(20605 / R.step), cx = R.x[i], cz = R.z[i];
    let steep = 0, asph = 0;
    for (const g of rd.chunks.values()) g.traverse(o => {
      if (!o.isMesh || !rd.mats.includes(o.material)) return;
      const P = o.geometry.attributes.position, I = o.geometry.index; if (!I) return;
      for (let t = 0; t < I.count; t += 3) {
        const a = I.getX(t), b2 = I.getX(t + 1), c = I.getX(t + 2);
        const ax = P.getX(a), ay = P.getY(a), az = P.getZ(a);
        if (Math.hypot(ax - cx, az - cz) > 30) continue;
        const ux = P.getX(b2) - ax, uy = P.getY(b2) - ay, uz = P.getZ(b2) - az, vx = P.getX(c) - ax, vy = P.getY(c) - ay, vz = P.getZ(c) - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
        if (l < 1e-6) continue; asph++; if (Math.abs(ny / l) < 0.15) steep++; // lame verticale (avant : 4 lames à ny = 0)
      }
    });
    return { steep, asph };
  });
  const chk = [
    ['épingle du sommet : aucune lame de bitume verticale', r.asph > 50 && r.steep === 0],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  console.log(JSON.stringify(r), 'capture /tmp/regression-epingle-sommet.png');
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
