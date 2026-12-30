// 2026-12-30 (des utilisateurs, par Patrick : « des vaches dans la neige à plus de 2000 mètres ») : là où le sol est enneigé, plus aucun
// troupeau, mais des renards, des écureuils et des belettes ; en été, ou plus bas que la neige, les vaches restent.
const { chromium } = require('playwright'); const path = require('path'), PORT = process.env.PORT || 8765;
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const cas = async (qs) => {
    const p = await b.newPage({ viewport: { width: 640, height: 400 } }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${PORT}/?nocafe=1&q=basse&tod=noon${qs}`); await p.waitForFunction(() => window.__dbg?.terrain()?.real && !document.getElementById('menu').hidden, null, { timeout: 90000 });
    const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', path.join(__dirname, 'packs/ventoux-patrick.simvelo')); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 90000 }); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => {
      window.requestAnimationFrame = () => 1;
      const B = __dbg.boars, R = __dbg.route(), T = __dbg.terrain(), w = __dbg.heure().ligne, haut = {}, bas = {}, vus = new Set(), tr = ['cow', 'zebu', 'buffalo', 'goat', 'sheep', 'donkey', 'horse'];
      let seed = 5; B.r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      let loin = 0;
      for (let tour = 0; tour < 4; tour++) { B.reset(0); for (let s = 0; s < R.length; s += 5) { B.update(.05, R, T, s, { x: 1e6, z: 1e6, head: 0, v: 8 }); for (const h of B.herds) if (!vus.has(h)) { vus.add(h); const o = w < 8000 && h.e > w - 200 ? haut : bas; o[h.kind] = (o[h.kind] || 0) + 1; if (o === haut && h.animals.some(a => T.sample(a.x, a.z).d > 7)) loin++; } } }
      // la neige arrive pendant la sortie : le troupeau déjà là s'en va
      B.reset(0); B.force = 'cow'; let k = 0; while (!B.spawn(R, T, 3000 + k * 20) && k++ < 100); B.force = null; B.nextAt = 1e9; const h = B.herds[0], avant = B.herds.length; if (h) { h.e = 5000; B.update(.05, R, T, h.at - 50, { x: 1e6, z: 1e6, head: 0, v: 8 }); }
      const S = (o) => Object.entries(o).reduce((s, [k, n]) => s + (tr.includes(k) ? n : 0), 0), P = (o) => ['fox', 'squirrel', 'weasel'].map(k => o[k] || 0);
      return { ligne: Math.round(w), haut, bas, troupeauxHaut: S(haut), troupeauxBas: S(bas), petitsHaut: P(haut), petitsBas: P(bas).reduce((a, b) => a + b), loin, avant, apres: B.herds.length };
    });
    await p.close(); return r;
  };
  const [h, e] = await Promise.all([cas('&sea=winter'), cas('&sea=summer')]), d = JSON.stringify;
  dit('hiver, dans la neige : aucun troupeau', h.troupeauxHaut === 0 && h.petitsHaut.reduce((a, b) => a + b) > 10, d(h));
  dit('hiver, dans la neige : renards, écureuils et belettes, près du bord', h.petitsHaut.every(n => n > 0) && h.loin === 0);
  dit('hiver, sous la neige : les troupeaux restent', h.troupeauxBas > 5 && h.petitsBas === 0);
  dit('la neige arrive pendant la sortie : le troupeau s\'en va', h.avant === 1 && h.apres === 0);
  dit('été : les vaches sont là comme avant', e.troupeauxBas > 20 && e.petitsBas === 0 && e.apres === 1, d(e));
  await b.close(); process.exit(ko ? 1 : 0);
})();
