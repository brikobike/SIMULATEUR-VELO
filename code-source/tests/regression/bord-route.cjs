// Fausses bosses et bord de route (Patrick, 2026-12-29, col d'Ornon km 6,4 : « route en l'air et bord enneigé anguleux »).
// Le modèle de terrain se trompe de plusieurs mètres sous les bois : la pente faisait des à-coups impossibles. Et le sol, à
// mailles de 4 m, coupait l'accotement en dents de scie au pied des talus. Une vraie montée régulière ne doit pas changer.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const { flattenBumps } = await import('../../src/relief-route.js');
  const pente = (e) => { let m = -99, k = 99; for (let i = 60; i < e.length - 60; i++) { const g = (e[i + 8] - e[i - 8]) / 80 * 100; m = Math.max(m, g); k = Math.min(k, g); } return [k, m]; };
  const reg = Array.from({ length: 800 }, (_, i) => i * 5 * 0.07), bos = reg.map((v, i) => v + 6 * Math.sin(i * 5 / 200 * 2 * Math.PI)), e1 = [...reg], e2 = [...bos], e3 = [...bos];
  dit('montée régulière à 7 % : inchangée', flattenBumps(e1, 5) === null);
  flattenBumps(e2, 5); const [a, b] = pente(e2); dit('fausses bosses sur une montée à 7 % : effacées', a > 5 && b < 9, `${pente(bos).map(v => v.toFixed(0)).join(' à ')} % → ${a.toFixed(1)} à ${b.toFixed(1)} %`);
  dit('pistes, pavés et ponts : jamais touchés', flattenBumps(e3, 5, () => true) === null && e3.every((v, i) => v === bos[i]));
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const lire = async (qs, pack) => {
    const p = await br.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&q=basse&tod=noon${qs}`); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 180000 }); await p.waitForTimeout(1000);
    const r = await p.evaluate(() => {
      const S = __dbg.sideRoads, R = __dbg.route(); let coupe = 0, max = 0, vide = 0;
      for (let i = 2; i < R.n - 2; i++) { max = Math.max(max, Math.abs(R.grade[i]) * 100); if (R.surf[i] || R.br[i]) continue; const dx = R.x[i + 1] - R.x[i - 1], dz = R.z[i + 1] - R.z[i - 1], l = Math.hypot(dx, dz) || 1;
        for (const q of [-1, 1]) { let m = -9; for (const o of [3.3, 3.7, 4.05]) m = Math.max(m, S.ground(R.x[i] - dz / l * o * q, R.z[i] + dx / l * o * q) - R.e[i]); if (m > 0) coupe++; } }
      return { coupe, max, up: R.up }; });
    await p.close(); return r;
  };
  const alpe = __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo', vx = __dirname + '/packs/ventoux-ar.simvelo';
  const A0 = await lire('&oldbumps&oldbank', alpe), A = await lire('', alpe), V0 = await lire('&oldbumps&oldbank', vx), V = await lire('', vx);
  dit("Alpe d'Huez : le sol ne coupe presque plus l'accotement", A.coupe < A0.coupe * 0.5, `${A0.coupe} → ${A.coupe}`);
  dit("Alpe d'Huez : plus de fausses pentes", A0.max >= 19 && A.max < 18, `${A0.max.toFixed(1)} → ${A.max.toFixed(1)} %`);
  dit('Ventoux : dénivelé et pente inchangés', Math.abs(V.up - V0.up) < 4 && Math.abs(V.max - V0.max) < 0.6, `${V0.up.toFixed(0)} → ${V.up.toFixed(0)} m, ${V0.max.toFixed(1)} → ${V.max.toFixed(1)} %`);
  await br.close(); process.exit(ko ? 1 : 0);
})();
