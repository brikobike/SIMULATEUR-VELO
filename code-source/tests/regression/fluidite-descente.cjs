// Saccades en descente (Patrick, 2026-12-29) : le décor se fabrique par petits morceaux et les cyclistes virtuels sont prêts
// avant le départ. 20 s à 60 km/h, dessin coupé (pas de carte graphique ici) : on mesure le calcul de chaque image.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 200 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&norivers&norue&test=11&q=moyenne&p=0&tod=noon`);
  await p.waitForFunction(() => window.__ready, null, { timeout: 150000 });
  const r = await p.evaluate(async () => {
    let Q = []; window.requestAnimationFrame = f => { Q.push(f); return 1; }; await new Promise(r => setTimeout(r, 1500));
    __renderer.render = () => {}; const D = __dbg, n0 = __bots.list.length, F = [], vues = new Set(D.tiles().values()); let now = performance.now() + 100, neuves = 0, manque = 0;
    for (let k = 0; k < 1200; k++) {
      const q = Q; Q = []; now += 1000 / 60; D.bike.v = 60 / 3.6; const t = performance.now(); for (const f of q) f(now); F.push(performance.now() - t);
      if (k > 300 && k % 10 === 0) { const o = D.rider.position; manque = Math.max(manque, D.wanted(o.x, o.z).filter(w => Math.hypot((w.i + 0.5) * 160 - o.x, (w.j + 0.5) * 160 - o.z) < 450 && !D.tiles().has(w.key)).length); } if (k % 30 === 0) for (const x of D.tiles().values()) if (!vues.has(x)) { vues.add(x); neuves++; }
      if (k % 4 === 0) await new Promise(r => setTimeout(r, 0));
    }
    return { n0, n1: __bots.list.length, longues: F.filter(v => v > 33).length, max: Math.round(Math.max(...F)), neuves, manque };
  });
  dit('cyclistes virtuels tous prêts avant le départ', r.n0 > 5 && r.n1 === r.n0, `${r.n0} puis ${r.n1}`);
  dit('descente à 60 km/h : pas d\'image arrêtée par le décor', r.longues <= 4 && r.max < 150, `${r.longues} image(s) de plus de 33 ms, la pire ${r.max} ms`);
  dit('le décor continue d\'arriver, jamais de trou près du cycliste', r.neuves > 10 && r.manque === 0, `${r.neuves} tuiles nouvelles, ${r.manque} trou`);
  dit('aucune erreur JavaScript', !errs.length, errs.join(' | '));
  await b.close(); process.exit(ko ? 1 : 0);
})();
