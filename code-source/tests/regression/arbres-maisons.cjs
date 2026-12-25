// 12.05 (Patrick, Cap Corse vers Rogliano : « les arbres qui dépassent du toit de la maison ») : aucun arbre dans un bâtiment,
// ni feuillage qui traverse un toit. On relit les arbres vraiment dessinés et les emprises des bâtiments autour du parcours.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  const compte = async (extra) => {
    const p = await b.newPage({ viewport: { width: 320, height: 180 }, locale: 'fr-FR' }); p.on('pageerror', e => errs.push(String(e)));
    await p.goto('http://localhost:8765/?noregion=1&q=moyenne&cam=2&p=0&test=35.97' + extra);
    await p.waitForFunction(() => window.__ready, null, { timeout: 120000 }); await p.waitForTimeout(4000);
    const r = await p.evaluate(() => {
      const real = __dbg.terrain().real, B = [], o = { cases: {}, maisons: 0, dedans: 0, touche: 0 };
      for (const k of __dbg.tiles().keys()) { const [i, j] = k.split(',').map(Number); for (const h of real.buildingsIn((i + 0.5) * 160, (j + 0.5) * 160)) B.push(h.pts); }
      o.maisons = B.length;
      const boites = B.map(P => [Math.min(...P.map(q => q[0])) - 7, Math.max(...P.map(q => q[0])) + 7, Math.min(...P.map(q => q[1])) - 7, Math.max(...P.map(q => q[1])) + 7]);
      const M = new __THREE.Matrix4(), pos = new __THREE.Vector3(), rot = new __THREE.Quaternion(), ech = new __THREE.Vector3();
      for (const [cle, t] of __dbg.tiles()) if (t.treesWanted && t.trees) { o.cases[cle] = 0; for (const im of t.trees) {
        im.geometry.computeBoundingBox(); const R = im.geometry.boundingBox.max.x;
        for (let n = 0; n < im.count; n++) {
          im.getMatrixAt(n, M); M.decompose(pos, rot, ech); o.cases[cle]++; let din = false, tou = false;
          B.forEach((P, m) => {
            const q = boites[m]; if (pos.x < q[0] || pos.x > q[1] || pos.z < q[2] || pos.z > q[3]) return;
            let c = false, d = 1e9;
            for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
              const [ax, az] = P[i], [bx, bz] = P[j]; if ((az > pos.z) !== (bz > pos.z) && pos.x < (bx - ax) * (pos.z - az) / (bz - az) + ax) c = !c;
              for (let f = 0; f <= 20; f++) d = Math.min(d, Math.hypot(ax + (bx - ax) * f / 20 - pos.x, az + (bz - az) * f / 20 - pos.z));
            }
            din = din || c; tou = tou || c || d < R * ech.x;
          });
          if (din) o.dedans++; if (tou) o.touche++;
        }
      } }
      return o;
    });
    await p.close(); return r;
  };
  const [n, a] = await Promise.all([compte(''), compte('&oldrooftrees=1')]);
  let nb = 0, nbA = 0; for (const c in n.cases) if (c in a.cases) { nb += n.cases[c]; nbA += a.cases[c]; }   // seulement les cases construites des deux côtés
  delete n.cases; delete a.cases; n.arbres = nb; a.arbres = nbA;
  const chk = [
    ['aucun arbre dans une maison, aucun feuillage dans un toit', n.dedans === 0 && n.touche === 0],
    ['le contrôle voit bien l\'ancien défaut', a.dedans > 0 && a.touche > 0],
    ['les arbres sont toujours là (moins de 10 % retirés)', nb > 500 && nb > nbA * 0.9],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [t, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + t);
  console.log(JSON.stringify({ avant: a, maintenant: n }), errs.join(' | '));
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
