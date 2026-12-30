// Arbres en volume près du cycliste (Patrick, 2026-12-30 : « pas juste un tronc et 4 faces de feuillage plat », « une image fluide, un graphisme
// léger ») ; épicéas et mélèzes en montagne, jamais en Corse ni au Ventoux ; troncs plantés dans la pente ; peu de travail en plus.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const { massif, essence } = await import('../../src/massifs.js');
  dit('Corse, Ventoux, Calanques, Camargue : arbres inchangés', [[42.9, 9.4], [42.2, 9.1], [44.17, 5.28], [43.2, 5.45], [43.5, 4.5]].every(p => !massif(...p)));
  dit("Alpe d'Huez, Lombarde, Vosges, Pyrénées, Jura : massifs", [[45.09, 6.07], [44.2, 7.15], [48, 7], [42.8, 0.2], [46.6, 6.1]].every(p => massif(...p)?.part > 0.9));
  const M = massif(45.09, 6.07), tir = (h, k) => { const n = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 2000; i++) n[essence(M, k, h, 2, (i * 0.618) % 1, (i * 0.7548) % 1, Math.sin(i)) + 1]++; return n; };
  dit('à 300 m : pins gardés ; à 1 700 m : épicéas et mélèzes', tir(300, 0)[1] === 2000 && tir(1700, 0)[4] + tir(1700, 0)[5] === 2000 && tir(1700, 0)[5] > 200); dit('plus un arbre à 2 700 m', tir(2700, 0)[0] === 2000);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const lire = async (qs) => {
    const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e))); p.on('console', m => { if (/shader|GLSL/i.test(m.text()) && m.type() === 'error') dit('matière refusée par la carte graphique', false, m.text().slice(0, 300)); });
    await p.route(u => !u.href.startsWith('http://localhost'), rt => rt.abort());
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&q=moyenne&tod=noon${qs}`); await p.waitForFunction(() => window.__dbg?.road?.() && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo'); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); await p.evaluate(() => { __dbg.bike.s = 9000; }); await p.waitForTimeout(12000);
    const v = await p.evaluate(() => {
      const o = { especes: [0, 0, 0, 0, 0], n: 0, flotte: 0 }, D = 160; o.proches = __dbg.proches ? __dbg.proches.n : 0;
      const haut = (t, c, x, z) => { const [i, j] = c.split(',').map(Number), a = t.mesh.geometry.attributes.position.array, S = t.seg, N = S + 1, st = D / S, u = (x - i * D) / st, w = (z - j * D) / st, X = Math.min(S - 1, Math.max(0, Math.floor(u))), Z = Math.min(S - 1, Math.max(0, Math.floor(w))), f = u - X, g = w - Z, h = (p, q) => a[((Z + q) * N + X + p) * 3 + 1];
        return f + g <= 1 ? h(0, 0) + (h(1, 0) - h(0, 0)) * f + (h(0, 1) - h(0, 0)) * g : h(1, 1) + (h(0, 1) - h(1, 1)) * (1 - f) + (h(1, 0) - h(1, 1)) * (1 - g); };
      for (const [c, t] of __dbg.tiles()) if (t.trees && t.treesWanted) for (const m of t.trees) { const k = m.userData.kind ?? 0; o.especes[k] += m.count; if (k === 2) continue;
        for (let q = 0; q < m.count; q++) { const A = m.instanceMatrix.array, e = q * 16, x = A[e + 12], y = A[e + 13], z = A[e + 14], r = 0.28 * Math.hypot(A[e], A[e + 2]); o.n++; if ([[r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => y > haut(t, c, x + a, z + b) + 0.02)) o.flotte++; } }
      const R = __renderer, I = R.info; I.autoReset = false; I.reset(); R.render(__scene, __cam); o.tri = I.render.triangles; o.dessins = I.render.calls; I.autoReset = true; return o; });
    await p.close(); return v; };
  const a = await lire(''), v = await lire('&vol=0&nomassif&oldpied'); await b.close();
  dit('arbres en volume autour du cycliste', a.proches > 20, JSON.stringify(a)); dit('épicéas et mélèzes présents', a.especes[3] + a.especes[4] > 100);
  dit('aucun tronc au-dessus de la pente', a.n > 200 && a.flotte < a.n / 1000, `${a.flotte} sur ${a.n}, avant ${v.flotte} sur ${v.n}`); dit("le contrôle voit bien l'ancien défaut", v.flotte > 0 && !v.especes[3]);
  dit('image légère : moins de 15 % de triangles en plus, 40 dessins au plus', a.tri < v.tri * 1.15 && a.dessins < v.dessins + 40, `${v.tri} → ${a.tri} triangles, ${v.dessins} → ${a.dessins} dessins`);
  process.exit(ko ? 1 : 0);
})();
