// 2026-12-30 (Patrick : « un cycliste virtuel vient de traverser une vache qui traversait la route », « les animaux devaient rester sur le
// bord de route ») : sortie simulée, toutes les espèces, téléphone et ordinateur : ni la tête ni la croupe d'un animal ne vient sur la
// chaussée, ils s'écartent quand même du cycliste, et leur cri est encore demandé.
const { chromium } = require('playwright'); const path = require('path'), PORT = process.env.PORT || 8765;
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  for (const pack of process.env.LOT === 'ventoux' ? ['ventoux-patrick.simvelo'] : [null]) {
    const c = await b.newContext({ viewport: { width: 900, height: 500 }, locale: 'fr-FR' }), p = await c.newPage(); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${PORT}/?nocafe=1`); await p.waitForFunction(() => window.__dbg?.terrain()?.real && !document.getElementById('menu').hidden, null, { timeout: 90000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', path.join(__dirname, 'packs', pack)); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 90000 }); await p.waitForTimeout(1500); }
    await p.waitForFunction(() => __dbg.boars.portrait !== undefined && __dbg.sideRoads.terrain === __dbg.terrain());
    for (const portrait of [false, true]) {
      const r = await p.evaluate((portrait) => {
        window.requestAnimationFrame = () => 1;
        const B = __dbg.boars, R = __dbg.route(), T = __dbg.terrain();
        let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; B.r = rnd; Math.random = rnd; B.towns = []; B.portrait = portrait;
        const LG = { cow: 2.1, zebu: 2, buffalo: 2.2, bison: 2.4, goat: 1, sheep: 1.1, donkey: 1.35, horse: 1.8, zebra: 1.5, deer: 1.3, elk: 2.2, reindeer: 1.5, elephant: 3, dog: .9, boar: 1.3, fox: .95, squirrel: .45, weasel: .45, dromedary: 2.3, fennec: .6 }, K = Object.keys(LG);
        const o = { hardes: 0, releves: 0, surLaRoute: 0, plusPresDuMilieu: 99, bouge: 0, cris: 0 }, cri = B.onCross ? 'onCross' : 'onNear', av = B[cri]; B[cri] = () => o.cris++;
        const milieu = (x, z, i0) => { let m = 1e9; for (let i = Math.max(0, i0 - 60); i < Math.min(R.n, i0 + 60); i++) { const d = Math.hypot(R.x[i] - x, R.z[i] - z); if (d < m) m = d; } return m; };
        const pas = Math.max(700, Math.min(R.length, 60000) / 45);
        for (let s0 = 200, n = 0; s0 < Math.min(R.length, 60000) - 400; s0 += pas, n++) {
          B.force = K[n % K.length]; B.reset(0); if (!B.spawn(R, T, s0)) continue; const h = B.herds[0], dep = h.animals.map(a => [a.x, a.z]); o.hardes++;
          const v = 4 + (n % 4) * 4, lane = n % 2 ? 2.6 : -2.6;   // cycliste tout au bord, de 14 à 58 km/h, d'un côté puis de l'autre
          for (let s = s0; s < h.at + 60; s += v * .05) {
            const i = Math.round(s / R.step), hd = R.head[i]; B.nextAt = 1e9;
            B.update(.05, R, T, s, { x: R.x[i] - Math.cos(hd) * lane, z: R.z[i] + Math.sin(hd) * lane, head: hd, v });
            for (const a of h.animals) { const l = LG[h.kind] * (a.young ? .56 : 1) / 2; for (const q of [-l, 0, l]) { const d = milieu(a.x + Math.sin(a.dir) * q, a.z + Math.cos(a.dir) * q, Math.round(h.at / R.step)); o.releves++; if (d < 3.2) o.surLaRoute++; if (d < o.plusPresDuMilieu) o.plusPresDuMilieu = +d.toFixed(2); } }
          }
          if (h.animals.some((a, j) => Math.hypot(a.x - dep[j][0], a.z - dep[j][1]) > .5)) o.bouge++;
        }
        B[cri] = av; B.reset(0); return o;
      }, portrait);
      const n = `${pack || 'Cap Corse'}, ${portrait ? 'téléphone droit' : 'ordinateur'}`;
      dit(`${n} : aucun animal sur la chaussée`, r.hardes >= 12 && r.surLaRoute === 0, JSON.stringify(r));
      dit(`${n} : ils bougent encore et on les entend`, r.bouge > r.hardes / 2 && r.cris > r.hardes / 3);
    }
    await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
