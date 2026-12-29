// Routes voisines arrondies (Patrick, 2026-12-29, Maroc : « corriger les routes anguleuses »). Les virages sont en courbe, les
// routes passent toujours par les points de la carte, les carrefours restent joints, et la neige les recouvre comme le sol.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const { roundLines } = await import('../../src/roadshape.js');
  const pli = (P) => { let m = 0; for (let i = 1; i < P.length - 1; i++) { const a = Math.atan2(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), b = Math.atan2(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); let d = Math.abs(a - b); if (d > Math.PI) d = 2 * Math.PI - d; m = Math.max(m, d * 57.3); } return m; };
  const ecart = (P, Q) => Math.max(...Q.map(p => Math.min(...P.slice(1).map((b, i) => { const a = P[i], x = b[0] - a[0], z = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z))); return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - z * t); }))));
  const coude = [[0, 0], [100, 0], [100, 100]], Q = roundLines([coude])[0];
  dit('coude à 90° : courbe, à 3 m au plus de la carte', pli(Q) < 20 && ecart(coude, Q) < 3 && Q.some(p => p[0] === 100 && p[1] === 0), `${pli(Q).toFixed(0)}°, ${ecart(coude, Q).toFixed(1)} m`);
  const A = [0, 0], N = [50, 0], B = [50, 50], bouts = [];
  for (const a of [[A, N], [N, A]]) for (const b of [[N, B], [B, N]]) { const [x, y] = roundLines([a, b]); bouts.push(pli([...(a[0] === N ? [...x].reverse() : x), ...(b[0] === N ? y : [...y].reverse()).slice(1)])); }
  dit('virage à la coupure entre deux tronçons, dans les quatre sens', bouts.every(v => v < 20), bouts.map(v => v.toFixed(0)).join(' '));
  const T = roundLines([[[0, 0], [50, 3], [100, 0]], [[50, 3], [50, 60]]]);
  dit('carrefour en T toujours joint', T[0].some(p => p[0] === 50 && p[1] === 3) && T[1][0][0] === 50 && T[1][0][1] === 3);

  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const lire = async (qs, pack) => {
    const p = await b.newPage({ viewport: { width: 320, height: 200 } });
    p.on('pageerror', e => dit('erreur JavaScript', false, String(e))); p.on('console', m => { if (m.type() === 'error' && /shader|WebGLProgram/i.test(m.text())) dit('dessin', false, m.text().slice(0, 300)); });
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&norivers&q=basse&tod=noon&sea=winter&sealine=600${qs}`); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden, null, { timeout: 90000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 90000 }); }
    const r = await p.evaluate(() => {
      const S = __dbg.sideRoads, R = __dbg.route(), o = { n: S.lines.length, pts: 0, plis: 0, nan: 0, sol: 0, tri: 0, ms: 0 };
      for (const l of S.lines) { o.pts += l.pts.length; for (let i = 1; i < l.pts.length - 1; i++) { const [a, m, c] = [l.pts[i - 1], l.pts[i], l.pts[i + 1]]; let d = Math.abs(Math.atan2(m[0] - a[0], m[1] - a[1]) - Math.atan2(c[0] - m[0], c[1] - m[1])); if (d > Math.PI) d = 2 * Math.PI - d; if (d > 0.5) o.plis++; } }
      for (let k = 1; k < 6; k++) { const i = Math.floor(R.n * k / 6), t = performance.now(); S.cx = 1e9; S.update(R.x[i], R.z[i]); o.ms = Math.max(o.ms, Math.round(performance.now() - t)); for (const m of S.group.children) { o.tri += m.geometry.index.count / 3; for (const v of m.geometry.attributes.position.array) if (!isFinite(v)) o.nan++; __renderer.render(__scene, __cam); } }
      return o; });
    await p.close(); return r;
  };
  const alpe = __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo';
  const [c0, c1, a0, a1] = await Promise.all([lire('&oldangles'), lire(''), lire('&oldangles', alpe), lire('', alpe)]);
  for (const [n, o, r] of [['Corse', c0, c1], ['Alpe d\'Huez', a0, a1]]) dit(`${n} : au moins 80 % des angles vifs en moins, aucune route perdue`, r.plis < 0.2 * o.plis && Math.abs(r.n - o.n) <= 0.02 * o.n && !r.nan, JSON.stringify({ avant: o, apres: r }));
  await b.close(); process.exit(ko ? 1 : 0);
})();
