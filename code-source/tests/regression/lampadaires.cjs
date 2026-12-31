// 12.71 (Patrick) : pas de lampadaire hors agglomération, sauf 1 km avant et après ; aucun en montagne. Les villages gardent les leurs.
// Chaque parcours est balayé en entier ; ceux qui restent sont comparés aux bâtiments réels autour de la route.
const { chromium } = require('playwright');
const U = process.env.URL0 || 'http://localhost:8765', R = __dirname + '/../../../';
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // sans / avec : km où il ne doit plus y en avoir, km où il doit en rester
  const essais = [
    ['Cap Corse', null, [23.98, 51.88, 61.96, 69.98, 107.12, 121.04, 130.14, 151.04], [4.98, 31.92, 83.28, 102.26, 163.42]],
    ['Ventoux', __dirname + '/packs/ventoux-patrick-strava.simvelo', [8.1, 14.38, 26.84, 33.12], [0.2, 3.26, 42]],
    ["Alpe d'Huez", R + 'parcours-entrainement/montee-alpe-huez.simvelo', [], [0.3, 4.22, 10.44, 13.9]],
    ['Camargue', R + 'parcours-entrainement/plat-camargue-1.simvelo', [4.26, 7.02, 16.88, 21.78], [32.8]],
    ['Calanques de Piana', __dirname + '/packs/calanques.simvelo', [1.4], []],
  ];
  await Promise.all(essais.map(async ([nom, pack, sans, avec]) => {
    const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => ok(nom + ' : erreur JavaScript', false, String(e)));
    await p.goto(U + '/?tod=noon&sea=summer&nocafe&noregion&q=basse'); await p.waitForFunction(() => window.__dbg?.lamps && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); await p.waitForTimeout(1500); }
    await p.waitForFunction(() => __dbg.terrain()?.real?.bcell, null, { timeout: 180000 }).catch(() => ok(nom + ' : décor réel chargé', false));
    const r = await p.evaluate(({ piana }) => {
      const W = __dbg.lamps, rt = __dbg.route(), T = __dbg.terrain();
      if (piana) { rt.places = [{ s: 1400, name: 'lieu-dit', imp: 4, typ: 0 }, { s: 1500, name: 'capu', imp: 3, typ: 2 }]; W.setRoute(rt, T); }   // le pack d'essai n'a pas de noms de lieux
      const scan = () => { const t = new Set(); for (let s = 0; s < rt.length; s += 1500) { W.build(s); for (const l of W.lamps) t.add(l.s); } return [...t]; };
      const neufs = scan(), G = W.towns; W.towns = [{ a: -1e9, b: 1e9 }]; const vieux = scan(); W.towns = G; W.build(0);
      const loin = neufs.filter(s => !G.some(t => s >= t.a - 1000 && s <= t.b + 1000)).length;
      // loin de tout : aucun bourg de 25 bâtiments à moins de 2,3 km sur la route (1 km + demi-longueur d'une ville)
      const bati = []; for (let s = 0; s < rt.length; s += 200) { const i = Math.round(s / rt.step); if (T.real.builtAround(rt.x[i], rt.z[i], 400).big >= 25) bati.push(s); }
      return { neufs, vieux: vieux.length, ajoutes: neufs.filter(s => !vieux.includes(s)).length, loin, isoles: neufs.filter(s => !bati.some(q => Math.abs(q - s) < 2300)).length, bourgs: G.length };
    }, { piana: nom.startsWith('Calanques') });
    const a = (km) => r.neufs.filter(s => Math.abs(s - km * 1000) < 300).length;
    ok(nom + ' : aucun à plus de 1 km d\'une agglomération, aucun ajouté', !r.loin && !r.isoles && !r.ajoutes, `${r.vieux} lampadaires avant, ${r.neufs.length} après, ${r.bourgs} bourgs`);
    if (sans.length) ok(nom + ' : plus de lampadaire hors agglomération', sans.every(k => !a(k)), sans.map(k => `km ${k} : ${a(k)}`).join(', '));
    if (avec.length) ok(nom + ' : lampadaires gardés dans les villages', avec.every(k => a(k) > 0), avec.map(k => `km ${k} : ${a(k)}`).join(', '));
    await p.close();
  }));
  await b.close(); process.exit(ko ? 1 : 0);
})();
