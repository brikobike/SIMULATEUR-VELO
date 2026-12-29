// Patrick, 29/12 : « il ne manque plus que la fumée dans les cheminées en hiver ». La fumée sort de vraies cheminées, seulement en
// hiver, sur une partie des maisons, et ne coûte qu'un dessin par image quel que soit le nombre de maisons.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  p.on('console', m => /shader error|not compiled/i.test(m.text()) && dit('dessin de la fumée', false, m.text().slice(0, 300)));
  await p.goto('http://localhost:8765/?test=83&q=moyenne&p=0&nocafe&noregion&tod=noon&wx=sun&sea=winter&reel'); await p.waitForFunction(() => window.__ready && !document.getElementById('hud').hidden, null, { timeout: 180000 });
  const mets = (v) => p.evaluate((v) => { const s = document.getElementById('sea'); s.value = v; s.dispatchEvent(new Event('change')); __dbg.fumee.att = 0; }, v);
  await mets('winter'); await p.waitForFunction(() => __dbg.fumee.n > 0, null, { timeout: 60000 }).catch(() => {});
  const h = await p.evaluate(() => {
    const F = __dbg.fumee, T = __dbg.tiles(), tout = [], r = { n: F.n, vis: F.mesh.visible, max: F.max, dessins: 0, hors: 0, nan: 0 };
    for (const t of T.values()) { const c = t.blds?.geometry.userData.chem; if (c) for (let i = 0; i < c.length; i += 3) tout.push([c[i], c[i + 1], c[i + 2], t]); }
    r.cheminees = tout.length;
    for (const f of F.liste) { const c = tout.find(q => q[0] === f[1] && q[2] === f[3]); if (!isFinite(f[2])) r.nan++; if (!c) { r.hors++; continue; }
      const P = c[3].blds.geometry.attributes.position; let y = -1e9; for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i) - f[1], P.getZ(i) - f[3]) < 0.7) y = Math.max(y, P.getY(i)); if (Math.abs(y - f[2]) > 0.2) r.hors++; }
    F.mesh.onBeforeRender = () => { r.dessins++; }; const R = __renderer; R.render(__scene, __cam); F.mesh.onBeforeRender = () => {};
    const o = { x: __dbg.bike.s, t0: performance.now() }; const a = F.liste[0]; for (let i = 0; i < 50; i++) F.choisir(T, a[1], a[3], 1, 600); r.choixMs = +((performance.now() - o.t0) / 50).toFixed(3);
    // à portée égale, une partie seulement des cheminées fume, et ce sont toujours les mêmes
    const d = (c) => Math.hypot(c[0] - a[1], c[2] - a[3]) < 600, L1 = F.liste.map(q => q[1]).join(); F.choisir(T, a[1], a[3], 1, 600); r.memes = L1 === F.liste.map(q => q[1]).join(); r.part = +(F.liste.length / tout.filter(d).length).toFixed(2); return r;
  });
  dit('hiver : de la fumée, au plus ' + h.max + ' cheminées', h.n > 0 && h.vis && h.n <= h.max, JSON.stringify(h));
  dit('elle sort du haut d\'une vraie cheminée', !h.hors && !h.nan);
  dit('une partie seulement des maisons, toujours les mêmes', h.part > 0.05 && h.part < 0.6 && h.memes);
  dit('un seul dessin par image', h.dessins === 1);
  for (const s of ['summer', 'spring', 'autumn']) { await mets(s); await p.waitForTimeout(1500); const v = await p.evaluate(() => [__dbg.fumee.n, __dbg.fumee.mesh.visible]); dit('pas de fumée hors de l\'hiver (' + s + ')', v[0] === 0 && !v[1]); }
  await b.close(); process.exit(ko ? 1 : 0);
})();
