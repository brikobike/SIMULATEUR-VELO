// Pistes naturelles et régions sèches (Patrick, 2026-12-28 : piste trop droite et plate, « en latéral le chemin flotte dans le vide »,
// « trop de vert et des forêts de pins » au Maroc). Talus raccordé au sol, roues posées, trace déplacée de 1,3 m au plus, France inchangée.
const { chromium } = require('playwright');
const U = process.env.URL0 || `http://localhost:${process.env.PORT || 8765}`;
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const C = await import('../../src/climat.js');
  ok('climat : France, Corse, Alpes, Espagne du sud, Sicile inchangées', [[42.7, 9.4], [44.17, 5.28], [43.7, 7.2], [45.1, 6.1], [48.9, 2.3], [36.7, -4.4], [36.02, -5.6], [38, 13.3], [28.1, -15.5]].every(([a, b]) => C.aridite(a, b) === 0 && !C.goudronUse(a, b)));
  ok('climat : Haut Atlas sec, goudron usé', C.aridite(31.25, -8.31) > 0.5 && C.goudronUse(31.25, -8.31));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ouvrir = async (qs, pack) => {
    const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => ok('erreur JavaScript ' + qs, false, String(e)));
    await p.goto(U + '/?tod=noon&sea=summer&nocafe&noregion&norivers&q=basse' + qs); await p.waitForFunction(() => window.__dbg?.lamps && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', __dirname + '/packs/' + pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); }
    return p;
  };
  const trace = (p) => p.evaluate(() => { const r = __dbg.route(); return { x: [...r.x], z: [...r.z], dry: r.dry, worn: r.worn }; });
  const [A, B, D, F] = await Promise.all([ouvrir('', 'ventoux-ar.simvelo'), ouvrir('&oldtrack', 'ventoux-ar.simvelo'), ouvrir('&surf=2', 'ventoux-ar.simvelo'), ouvrir('&oldepingles', 'ventoux-ar.simvelo')]);
  const [a, o, d, f] = await Promise.all([A, B, D, F].map(trace)), ec = (p, q) => p.x.reduce((m, v, i) => Math.max(m, Math.hypot(v - q.x[i], p.z[i] - q.z[i])), 0);
  ok('goudron : trace identique à avant', ec(a, o) === 0 && !a.dry && !a.worn);
  const e = ec(d, f);   // comparée au goudron sans épingles arrondies (epingles.js, goudron seulement) : on ne mesure que le serpentement
  ok('piste : trace qui serpente, 1,3 m au plus', e > 0.4 && e < 1.4, e.toFixed(2) + ' m');
  const r = await D.evaluate(() => {
    const R = __dbg.route(), G = (x, z) => __dbg.sideRoads.ground(x, z), rd = __dbg.road(), o = { vide: 0, n: 0, pire: 0, ms: 0 };
    for (let s = 0; s < R.length; s += 1500) { const t = performance.now(); rd.update(s, 100, 100); o.ms = Math.max(o.ms, performance.now() - t);
      for (const g of rd.chunks.values()) for (const m of g.children) { const T = m.geometry.attributes.aT; if (!T) continue; const P = m.geometry.attributes.position, M = 9;
        for (let k = 0; k < P.count / M; k += 3) for (const j of [0, M - 1]) { const q = k * M + j; if (T.getW(q) === 0 || T.getZ(q) < 1) continue; const h = P.getY(q) - G(P.getX(q), P.getZ(q)); o.n++; if (h > 0.02) o.vide++; o.pire = Math.max(o.pire, h); } } }
    return o; });
  ok('piste : pied du talus toujours dans le sol, des deux côtés', r.n > 1000 && r.vide === 0, JSON.stringify(r));
  // roues : contact avant et arrière comparé à la surface dessinée
  await D.evaluate(() => document.getElementById('go').click()); await D.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('hud').hidden, null, { timeout: 200000 });
  const w = []; for (const km of [0.7, 2.31, 4.8]) { await D.evaluate(k => { __dbg.bike.s = k * 1000; __dbg.bike.v = 0; }, km); await D.waitForTimeout(2500);
    w.push(...await D.evaluate(() => { const T = __THREE, o = __dbg.rider, rc = new T.Raycaster(); o.updateMatrixWorld(true); return [-0.405, 0.635].map(z => { const p = new T.Vector3(0, 0, z).applyMatrix4(o.matrixWorld); rc.set(new T.Vector3(p.x, p.y + 1, p.z), new T.Vector3(0, -1, 0)); const M = []; for (const g of __dbg.road().chunks.values()) for (const m of g.children) if (m.geometry.attributes.aT) M.push(m); const h = rc.intersectObjects(M, false)[0]; return h ? p.y - h.point.y : 9; }); })); }
  ok('piste : roues posées (2,5 cm près)', w.every(v => Math.abs(v) < 0.025), w.map(v => (v * 100).toFixed(1) + ' cm').join(', '));
  await b.close(); process.exit(ko ? 1 : 0);
})();
