// 12.79 (Patrick, sur téléphone : « je ne vois plus un seul ni vache ni cochon au bord de la route, pourtant ils sont bien cochés »).
// Sortie en accéléré : des animaux régulièrement en campagne, jamais dans une agglomération ni contre un bâtiment (règle de la 11.61).
// Avant : premier animal au km 5,6 du Ventoux et au km 7,2 du Cap Corse.
const { chromium, devices } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const cas = async (pack, hardesMin, trouMax) => {
    const c = await b.newContext({ ...devices['Galaxy S9+'], locale: 'fr-FR' }), p = await c.newPage(); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.goto('http://localhost:8765/?nocafe=1'); await p.waitForFunction(() => window.__dbg?.terrain()?.real && !document.getElementById('menu').hidden, null, { timeout: 90000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', path.join(__dirname, 'packs', pack)); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 90000 }); await p.waitForTimeout(1500); }
    const r = await p.evaluate(() => {
      window.requestAnimationFrame = () => 1;
      const B = __dbg.boars, R = __dbg.route(), T = __dbg.terrain(), tw = __dbg.towns.towns || [], L = Math.min(R.length, 60000), vus = new Set();
      let seed = 5; B.r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const at = [], real = T.real; let ville = 0, bati = 0; B.reset(0);
      for (let s = 0; s < L; s += 4) {
        B.update(0.5, R, T, s, { x: 1e6, z: 1e6, head: 0, v: 8 });
        for (const h of B.herds) if (!vus.has(h)) { vus.add(h); at.push(h.at); if (tw.some(t => h.at > t.a && h.at < t.b)) ville++; if (h.animals.some(a => real.builtAround(a.x, a.z, 100).near < 25)) bati++; }
      }
      // plus long trajet en campagne (hors panneaux et leurs marges) sans animal
      let trou = 0, max = 0; const pose = at.slice();
      for (let s = 0; s < L; s += 10) { if (pose.length && s >= pose[0]) { pose.shift(); trou = 0; } else if (!tw.some(t => s > t.a - 40 && s < t.b + 40)) max = Math.max(max, trou += 10); }
      return { hardes: at.length, premierKm: +(at[0] / 1000).toFixed(1), trouCampagneKm: max / 1000, ville, bati };
    });
    const n = pack || 'Cap Corse (60 km)';
    dit(`${n} : des animaux régulièrement`, r.hardes >= hardesMin && r.trouCampagneKm <= trouMax, JSON.stringify(r));
    dit(`${n} : aucun en agglomération ni contre un bâtiment`, r.ville === 0 && r.bati === 0);
    await c.close();
  };
  await cas(null, 40, 4); await cas('ventoux-patrick.simvelo', 30, 4);
  await b.close(); process.exit(ko ? 1 : 0);
})();
