// Ventoux aller-retour (Chalet Reynard - sommet) : lieux annoncés à chaque passage, sommet annoncé, un seul demi-tour,
// Chalet Reynard présent. Sortie : OK / ÉCHEC par vérification.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8765/?tod=noon&sea=summer'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-ar.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 30000, null, { timeout: 60000 }); await p.waitForTimeout(3000);
  const r = await p.evaluate(() => ({ turns: __dbg.route().turns.length, places: (__dbg.route().places || []).map(q => q.name) }));
  await p.evaluate(() => document.getElementById('go').click());
  // 13.17 : les cyclistes virtuels se préparent pendant le chargement (quelques secondes sans carte graphique) : attendre le vrai départ, puis même délai qu'avant
  await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 60000 }); await p.waitForTimeout(3000);
  const ann = {};
  for (const s of [300, 6800]) { await p.evaluate(s => { __dbg.bike.s = s; }, s); await p.waitForTimeout(3000);
    // l'affichage peut tarder sur une machine chargée : attend l'annonce voulue 20 s au plus (sinon ÉCHEC plus bas)
    await p.waitForFunction(re => new RegExp(re).test(document.body.innerText), s === 300 ? 'Chalet Reynard dans 0,9 km' : 'Sommet \\(1890 m\\)', { timeout: 20000 }).catch(() => {}); ann[s] = await p.evaluate(() => document.body.innerText.match(/Prochain km[^\n]*/)?.[0] || ''); }
  const chk = [
    ['un seul demi-tour (sommet)', r.turns === 1],
    ['Chalet Reynard annoncé à la montée', /Chalet Reynard dans 0,9 km/.test(ann[300])],
    ['sommet annoncé avant le sommet', /Sommet \(1890 m\)/.test(ann[6800])],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  console.log(JSON.stringify(ann), errs);
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
