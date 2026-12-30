// Route noyée au départ de Hilo, Hawaï (Patrick, 2026-12-30) : un parcours au relief faux ne passe plus sous l'eau,
// et les parcours de bord de mer sans ce défaut restent strictement identiques. Images : IMG=dossier.
const { chromium } = require('playwright');
const U = process.env.URL0 || `http://localhost:${process.env.PORT || 8765}`, IMG = process.env.IMG;
(async () => {
  const min = (a) => a.reduce((m, v) => Math.min(m, v), Infinity);
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ouvrir = async (qs, pack, roule) => {
    const p = await b.newPage({ locale: 'fr-FR', viewport: roule && IMG ? { width: 412, height: 892 } : { width: 320, height: 200 }, deviceScaleFactor: roule && IMG ? 2 : 1 }); p.on('pageerror', e => ok('erreur JavaScript ' + qs, false, String(e)));
    await p.goto(U + '/?tod=noon&sea=summer&nocafe&noregion&norivers&q=basse' + qs); await p.waitForFunction(() => window.__dbg?.lamps && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack.includes('/') ? pack : __dirname + '/packs/' + pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); }
    const r = await p.evaluate(() => { const r = __dbg.route(), G = []; for (let i = 0; i < r.n; i += 4) for (const o of [-30, -5, 0, 5, 30]) G.push(__dbg.sideRoads.ground(r.x[i] + Math.cos(r.head[i]) * o, r.z[i] - Math.sin(r.head[i]) * o)); return { e: [...r.e], up: r.up, low: !!r.low, G }; });
    if (roule) {
      await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('hud').hidden, null, { timeout: 200000 });
      await p.evaluate(() => { __dbg.bike.s = 25; __dbg.bike.v = 0; }); await p.waitForTimeout(4000);
      if (IMG) { await p.addStyleTag({ content: '#toast,.toast{display:none!important}' }); await p.evaluate(() => { __dbg.bike.s = 25; }); await p.waitForTimeout(1500); }
      r.roues = await p.evaluate(() => __dbg.rider.position.y);
      if (IMG) await p.screenshot({ path: IMG + '/' + roule + '.png' });
    }
    await p.close(); return r;
  };
  const H = 'hilo-ancien.simvelo';
  if (!process.env.SANS_HILO) {
  const [av, ap] = await Promise.all([ouvrir('&oldlow', H, 'avant'), ouvrir('', H, 'apres')]);
  const mer = 0.2, axe = (r) => r.G.filter((v, i) => i % 5 === 1 || i % 5 === 2 || i % 5 === 3);
  ok('le défaut existait bien', min(av.e) < mer, min(av.e).toFixed(2) + ' m');
  ok('Hilo : toute la route au-dessus de l\'eau', min(ap.e) >= 0.99, min(ap.e).toFixed(2) + ' m');
  ok('Hilo : sol de la chaussée et des accotements au-dessus de l\'eau', min(axe(ap)) > mer + 0.2, min(axe(ap)).toFixed(2) + ' m');
  ok('Hilo : cycliste au-dessus de l\'eau', ap.roues > 0.9, `${av.roues?.toFixed(2)} -> ${ap.roues?.toFixed(2)} m`);
  ok('Hilo : le reste du parcours ne bouge pas', av.e.every((v, i) => v < 1.5 || Math.abs(v - ap.e[i]) < 1e-6));
  if (process.env.PLUS) await ouvrir('', process.env.PLUS, 'reconverti');
  }
  if (!process.env.HILO_SEUL)
  for (const [nom, pack] of [['Cap Corse', null], ['Siblas', 'siblas.simvelo'], ['calanques', 'calanques.simvelo'], ...(process.env.AUTRES || '').split(',').filter(Boolean).map(f => [f.split('/').pop(), f])]) {
    const [a, c] = await Promise.all([ouvrir('&oldlow', pack), ouvrir('', pack)]);
    ok(nom + ' : route et sol strictement identiques', !c.low && JSON.stringify(a) === JSON.stringify(c), 'point le plus bas ' + min(c.e).toFixed(1) + ' m');
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
