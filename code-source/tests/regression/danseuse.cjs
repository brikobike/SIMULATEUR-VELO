// 2026-12-30 (Patrick) : en danseuse, les jambes passaient de l'autre côté du tube horizontal, et le bassin se dandinait trop. SEXE=m|f
const { chromium } = require('playwright');
(async () => {
  const sexe = process.env.SEXE || 'm', nom = sexe === 'f' ? 'femme' : 'homme', nb = sexe === 'f' ? 17438 : 21877;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n + ', ' + nom, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.addInitScript((s) => { localStorage.setItem('simvelo:sex', s); localStorage.setItem('simvelo:noacct', '1'); }, sexe);
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`);
  await p.waitForFunction((n) => { let r = false; window.__scene?.traverse(o => { if (o.isSkinnedMesh && o.userData.glb && o.geometry.attributes.position.count === n) { let q = o; while (q && !q.userData.animate) q = q.parent; if (q) { window.__R = q; window.__B = o; r = true; } } }); return r; }, nb, { timeout: 60000, polling: 500 });
  // mm : de combien la cuisse ou le mollet entre dans le tube (négatif = marge) ; mesuré tout au long du tour de pédale, et pendant le passage assis → debout
  const mesure = (pente, watts, mise) => p.evaluate(([pente, watts, mise]) => {
    const R = __R, m = __B, anime = R.userData.vraiAnimate ||= R.userData.animate; R.userData.animate = () => {};
    const P = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, os = m.skeleton.bones, J = [[], []];
    for (let i = 0; i < P.count; i++) { const w = [0, 0]; for (let k = 0; k < 4; k++) { const n = os[si.getComponent(i, k)].name; if (/leg/.test(n)) w[/R$/.test(n) ? 0 : 1] += sw.getComponent(i, k); } for (const k of [0, 1]) if (w[k] > 0.85) J[k].push(i); }
    for (let i = 0; i < 100; i++) anime(0.05, 5, 75, mise ? pente : 0, mise ? watts : 120);
    const v = m.position.clone(), inv = m.matrixWorld.clone(), c = R.userData.cadre; let mm = -1, penche = 0, bassin = 0, vus = 0;
    for (let q = 0; q < 24; q++) {
      anime(mise ? 1 / 24 / 1.25 : 0.07, 5, 75, pente, watts); R.updateWorldMatrix(true, true); m.skeleton.update();
      const V = R.userData.veloG; penche = Math.max(penche, Math.abs(V.rotation.z)); inv.copy(V.matrixWorld).invert();
      bassin = Math.max(bassin, Math.abs(os[0].getWorldPosition(v.clone()).applyMatrix4(R.matrixWorld.clone().invert()).x));
      for (const k of [0, 1]) for (const i of J[k]) {
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.z < -0.08 || v.z > 0.4) continue;
        if (Math.abs(v.y - (c.cintre - 0.049 + Math.tan(c.tube) * (0.405 - v.z))) > 0.022) continue;
        vus++; mm = Math.max(mm, (k ? -1 : 1) * v.x + 0.018);
      }
    }
    return { mm: Math.round(mm * 1000), penche: +(penche * 57.3).toFixed(1), bassin: Math.round(bassin * 1000), vus };
  }, [pente, watts, mise]);
  for (const [n, ...a] of [['montée à 12 %', 0.12, 260, true], ['sprint', 0.02, 400, true], ['en se levant de la selle', 0.12, 260, false]]) {
    const r = await mesure(...a);
    dit('jambes de leur côté du tube, ' + n, r.vus > 50 && r.mm < 0, JSON.stringify(r));
    dit('déhanchement au juste milieu, ' + n, r.penche > 3 && r.penche < 5.5 && r.bassin > 15 && r.bassin < 28);
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
