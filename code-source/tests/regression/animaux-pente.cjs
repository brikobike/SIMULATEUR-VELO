// 13.12 (un utilisateur, par Patrick : « les vaches rentrent carrément à travers la colline au lieu de monter dessus »).
// Hardes de vaches qui traversent et qui s'écartent du cycliste, sur deux parcours de montagne : l'avant du corps ne passe jamais
// dans le sol dessiné, aucune ne prend une paroi, et elles s'écartent quand même de la route. ANCIEN=1 : comportement d'avant (?oldslope).
const { chromium } = require('playwright'); const path = require('path'), PORT = process.env.PORT || 8765, OLD = process.env.ANCIEN ? '&oldslope' : '';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  for (const pack of process.env.LOT === 'ventoux' ? ['ventoux-patrick.simvelo'] : [null]) {
    const c = await b.newContext({ viewport: { width: 900, height: 500 }, locale: 'fr-FR' }), p = await c.newPage(); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${PORT}/?nocafe=1${OLD}`); await p.waitForFunction(() => window.__dbg?.terrain()?.real && !document.getElementById('menu').hidden, null, { timeout: 90000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', path.join(__dirname, 'packs', pack)); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 90000 }); await p.waitForTimeout(1500); }
    await p.waitForFunction(() => __dbg.boars.portrait !== undefined && __dbg.sideRoads.terrain === __dbg.terrain());
    const r = await p.evaluate(() => {
      window.requestAnimationFrame = () => 1;
      const B = __dbg.boars, R = __dbg.route(), T = __dbg.terrain(), G = (x, z) => __dbg.sideRoads.ground(x, z), L = Math.min(R.length, 40000);
      let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; B.r = rnd; Math.random = rnd; B.force = 'cow'; B.towns = [];
      const o = { hardes: 0, traversees: 0, fuites: 0, releves: 0, dansLeSol: 0, enLair: 0, pireM: 0, paroi: 0, bloquees: 0 }, V = new __THREE.Vector3();
      const un = (at, mode) => {
        B.reset(0); if (!B.spawn(R, T, at)) return; const h = B.herds[0]; o.hardes++; h.cross = mode === 'cross';
        const i = Math.round(h.at / R.step), hd = R.head[i], fuite = mode === 'fuite'; let vu = false;
        for (let k = 0; k < (fuite ? 320 : 900); k++) {
          // traversée : cycliste au loin ; fuite : cycliste qui passe à côté de chaque animal à son tour
          const a0 = h.animals[Math.floor(k / 80) % h.animals.length], q = (k % 80) / 80;
          if (fuite && k % 80 === 0) { a0.flee = 0; o.fuites++; }
          const rider = fuite ? { x: a0.x - Math.sin(hd) * 5 - Math.cos(hd) * 6 * q, z: a0.z - Math.cos(hd) * 5 + Math.sin(hd) * 6 * q, head: hd, v: 6 } : { x: 1e6, z: 1e6, head: hd, v: 3 };
          const av = h.animals.map(a => [a.x, a.z, a.dir]);
          B.nextAt = 1e9; B.update(0.05, R, T, fuite ? h.at - 20 : h.at - Math.max(25, 105 - k * 0.15), rider);
          if (h.state === 'cross' && !vu) { vu = true; o.traversees++; }
          h.animals.forEach((a, j) => {
            a.obj.updateMatrixWorld(); const S = a.obj.scale.x;
            // avant du corps : poitrail, à hauteur du ventre
            V.set(0, .75, .95).applyMatrix4(a.obj.matrixWorld); const e = V.y - G(V.x, V.z); o.releves++;
            if (e < 0) { o.dansLeSol++; if (-e > o.pireM) { o.pireM = +(-e).toFixed(2); } }
            if (e > 1.9 * S) o.enLair++;
            const m = Math.hypot(a.x - av[j][0], a.z - av[j][1]);
            if (m > .02 && T.sample(a.x, a.z).d > 4.2) { const p = Math.abs(G(a.x, a.z) - G(av[j][0], av[j][1])) / m; if (p > 1.1) o.paroi++; }
          });
        }
        if (h.state === 'cross') o.bloquees++;
      };
      for (let s = 300, n = 0; s < L; s += 700, n++) un(s, n % 2 ? 'cross' : 'fuite');
      return o;
    });
    const n = pack || 'Cap Corse', pc = r.dansLeSol / r.releves * 100;
    dit(`${n} : les vaches montent sur le relief sans passer au travers`, pc < 0.2 && r.pireM < 0.35, `${pc.toFixed(2)} % ` + JSON.stringify(r));
    dit(`${n} : aucune ne prend une paroi`, r.paroi / r.releves < 0.002); dit(`${n} : elles traversent encore la route`, r.traversees >= 5 && r.bloquees === 0);
    await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
