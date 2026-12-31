// (pack refait d'après sa trace Strava) Trace réelle de Patrick (Bédoin - sommet - Bédoin, sortie Strava du 12/05/2026) : Chalet Reynard (véranda) et son parking,
// cabane du km 16 en pierre (pas une maison crépie), aucun faux demi-tour avant le sommet, pas d'erreur.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });  p.setDefaultTimeout(120000);   // l'appui sur Rouler prend près de 30 s sans vraie carte graphique
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8765/?tod=noon&sea=summer'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-patrick-strava.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 100000, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  await p.click('#go'); await p.waitForTimeout(3000);
  const r = await p.evaluate(() => { const L = __dbg.landmarks, R = __dbg.route(); return { chalet: L.count >= 1 && !!L.mats[8], parking: !!(L.park && L.park.geometry.attributes.position.count > 100), turns: R.turns.map(t => Math.round(t.s)) }; });
  for (const s of [14420, 16000, 20570]) { await p.evaluate(s => { __dbg.bike.s = s; }, s); await p.waitForTimeout(4000); await p.evaluate(s => { __dbg.bike.s = s; }, s); await p.waitForTimeout(400); await p.screenshot({ path: `/tmp/regression-ventoux-patrick-${s}.png` }); }
  const chk = [
    ['Chalet Reynard dessiné (véranda)', r.chalet],
    ['parking du Chalet Reynard', r.parking],
    ['demi-tour seulement au sommet (km 20,5-21,5)', r.turns.every(s => s > 20500 && s < 21500)],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  console.log('demi-tours', r.turns, 'captures /tmp/regression-ventoux-patrick-*.png (km 14,4 chalet, km 16 cabane, km 20,57 sommet) : à regarder');
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
