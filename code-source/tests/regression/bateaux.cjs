// 12.23 (Patrick, Cap Corse : « les voiles d'un bateau ont empiété sur les maisons et failli traverser la route ») :
// tour complet du Cap Corse en accéléré, aucun bateau ne doit toucher la terre. Avant : 88 bateaux sur 266.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 200, height: 120 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto('http://localhost:8765/?nocafe=1'); await p.waitForFunction('window.__dbg && __dbg.route() && __dbg.terrain()?.real', null, { timeout: 60000 }); await p.waitForTimeout(3000);
  const r = await p.evaluate(() => {
    window.requestAnimationFrame = () => 1;
    const T = __dbg.terrain(), R = __dbg.route(); let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const B = new (__dbg.boats.constructor)({ add() {}, remove() {} }); B.r = rnd;
    const vus = new Set(), terre = new Set(); let bouge = 0, n = 0;
    for (let s = 0; s < R.length; s += 0.8) {
      const i = Math.min(R.n - 1, Math.round(s / R.step)); B.update(0.1, R, T, s, { x: R.x[i], z: R.z[i] }, 10);
      if (++n % 5) continue;
      for (const o of B.list) { vus.add(o); if (o.x0 == null) { o.x0 = o.x; o.z0 = o.z; } else if (Math.hypot(o.x - o.x0, o.z - o.z0) > 50) o.loin = 1; const h = o.obj.userData.len / 2;
        for (const f of [-1, 0, 1]) if (T.sample(o.x + Math.sin(o.dir) * h * f, o.z + Math.cos(o.dir) * h * f).h > 0.2) terre.add(o); }
    }
    for (const o of vus) if (o.loin) bouge++;
    return { vus: vus.size, terre: terre.size, bouge };
  });
  dit('des bateaux sont bien là et naviguent', r.vus > 80 && r.bouge > r.vus * 0.4, JSON.stringify(r));
  dit('aucun bateau sur la terre', r.terre === 0, `${r.terre} sur ${r.vus}`);
  await b.close(); process.exit(ko ? 1 : 0);
})();
