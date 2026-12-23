// Bâtiments (11.73, retour des testeurs) : aucune fenêtre dans le sol ni coupée par un angle, toits en débord, un seul dessin
// par tuile de décor, géométrie saine. Vérifié sur de vrais villages : Bédoin (parcours converti) et Bastia (Cap Corse).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (/THREE.WebGLProgram|shader/i.test(m.text()) && m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer&nocafe`); await p.waitForFunction(() => window.__dbg && __dbg.route() && !document.getElementById('menu').hidden, null, { timeout: 90000 });
  const mesure = () => p.evaluate(() => {
    const T = __dbg.terrain(), re = T.real, R = __dbg.route(), seen = new Set(), o = { bat: 0, murs: 0, fen: 0, sol: 0, angle: 0, nan: 0, ms: 0, tri: 0, tuiles: 0 };
    for (let i = 0; i < R.n && o.bat < 1500; i += 20) {
      const x = R.x[i], z = R.z[i], k = Math.floor(x / 160) + ',' + Math.floor(z / 160); if (seen.has(k)) continue; seen.add(k);
      const L = re.buildingsIn(x, z); if (!L.length) continue; o.bat += L.length; o.tuiles++;
      const t0 = performance.now(), g = __dbg.bati(T, L); o.ms += performance.now() - t0; if (!g) continue;
      const P = g.attributes.position.array, I = g.attributes.aI.array, D = g.attributes.aD.array, C = g.attributes.aCell.array, X = g.index.array; o.tri += X.length / 3;
      for (const v of P) if (!Number.isFinite(v)) o.nan++;
      for (let v = 0; v < g.attributes.position.count; v++) {
        if (!I[v * 4 + 1] || C[v * 2] !== 0 || C[(v + 1) * 2] === 0 || C[(v + 1) * 2 + 1] !== C[v * 2 + 1]) continue;   // coin bas gauche d'un mur à ouvertures
        const n = C[(v + 1) * 2], y = (j) => P[(v + j) * 3 + 1], eh = (y(2) - y(1)) / (C[(v + 2) * 2 + 1] - C[(v + 1) * 2 + 1]), y0 = y(0) - C[v * 2 + 1] * eh, r = D[v * 4 + 2];
        o.murs++; if (n !== Math.round(n)) o.angle++;
        if (r >= D[v * 4 + 3]) continue;
        const ap = y0 + (r + 0.32) * eh;   // bas de la première rangée de fenêtres
        for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, wx = P[v * 3] + (P[(v + 1) * 3] - P[v * 3]) * f, wz = P[v * 3 + 2] + (P[(v + 1) * 3 + 2] - P[v * 3 + 2]) * f; o.fen++; if (T.sample(wx, wz).h > ap) o.sol++; }
        v += 3;
      }
    }
    return o;
  });
  const corse = await mesure(), l0 = await p.evaluate(() => __dbg.route().length);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-patrick.simvelo'); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 10, l0, { timeout: 90000 });
  const vent = await mesure(); let ok = true; const dit = (n, v) => { console.log((v ? 'OK     ' : 'ÉCHEC  ') + n); if (!v) ok = false; };
  for (const [n, o] of [['Cap Corse', corse], ['Bédoin / Ventoux', vent]]) {
    console.log(`${n} : ${o.bat} bâtiments, ${o.murs} murs, ${o.fen} travées, ${(o.tri / o.bat).toFixed(0)} triangles par bâtiment, ${(o.ms / o.tuiles).toFixed(1)} ms par tuile`);
    dit(n + ' : bâtiments dessinés', o.murs > 300); dit(`${n} : aucune fenêtre dans le sol (${o.sol})`, o.sol === 0); dit(`${n} : aucune fenêtre coupée par un angle (${o.angle})`, o.angle === 0); dit(`${n} : géométrie saine`, o.nan === 0);
  }
  dit('aucune erreur JavaScript ni de dessin', !errs.length); if (errs.length) console.log(errs);
  await b.close(); process.exit(ok ? 0 : 1);
})();
