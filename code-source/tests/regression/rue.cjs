// Commerces, terrasses, cimetières et points d'eau réels (12.76). Patrick : « aux endroits réels ». Rien ne doit déborder sur la
// chaussée ni entrer dans une maison, et le décor doit rester léger. Cap Corse, données intégrées (hors ligne).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const p = await b.newPage({ viewport: { width: 400, height: 240 }, locale: 'fr-FR' }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?test=5&q=basse&p=0&nocafe&corse0&tod=noon&wx=sun`); await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  const r = await p.evaluate(() => {
    const R = __dbg.rue, rt = __dbg.route(), T = __dbg.terrain(), M = new __THREE.Matrix4(), o = { poses: 0, route: 0, maison: 0, tables: 0, tombes: 0, hors: 0, dessins: 0, ms: [], nan: 0, vol: 0, eauRoute: 0 };
    const dans = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    for (const k of R.grid.keys()) {
      const t0 = performance.now(), g = R.build(k); o.ms.push(performance.now() - t0); let n = 0;
      g.traverse(m => {
        if (!m.geometry) return; n++; const P = m.geometry.attributes.position;
        for (let i = 0; i < P.array.length; i += 40) if (!isFinite(P.array[i])) o.nan++;
        if (m.isInstancedMesh) { const tb = R.geo.tb.includes(m.geometry), meuble = m.geometry === R.geo.table || m.geometry === R.geo.parasol; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); const x = M.elements[12], y = M.elements[13], z = M.elements[14], s = T.sample(x, z); if (tb) o.tombes++; if (meuble) o.tables++; if (s.d < 3.7) o.route++; if (Math.abs(s.h - y) > 1) o.vol++; if (meuble && R.voisins(x, z).some(q => dans(q.pts, x, z))) o.maison++; if (tb && !R.cems.some(c => dans(c.P, x, z))) o.hors++; } }
        else if (P) for (let i = 0; i < P.count; i += 3) if (T.sample(P.getX(i), P.getZ(i)).d < 3.2) o.route++;
      });
      o.dessins = Math.max(o.dessins, n); R.drop(g);
    }
    // commerces à côté du parcours : combien ont trouvé leur façade
    const pres = R.shops.filter(s => T.sample(s.x, s.z).d < 60); o.pres = pres.length; o.poses = pres.filter(s => s.pl).length; o.cimetieres = R.cems.length;
    o.eau = R.eaux.length; o.panneaux = R.pass.length; o.potable = R.pass.filter(q => q.k === 2).length; o.serres = R.pass.some((q, i) => i && q.s - R.pass[i - 1].s < 400); o.avant = R.pass.every(q => q.at <= q.s && q.s - q.at < 260);
    // aucun arbre dans un cimetière
    o.arbres = 0; for (const t of __dbg.tiles().values()) for (const im of t.trees || []) for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M); const x = M.elements[12], z = M.elements[14]; if (R.cems.some(c => dans(c.P, x, z))) o.arbres++; }
    o.ms.sort((a, b) => a - b); o.p90 = Math.round(o.ms[o.ms.length * 0.9 | 0]); o.max = Math.round(o.ms[o.ms.length - 1]); delete o.ms; return o;
  });
  console.log(JSON.stringify(r));
  dit('commerces posés sur leur façade', r.pres > 150 && r.poses > r.pres * 0.85, `${r.poses} sur ${r.pres}`);
  dit('rien sur la chaussée', !r.route); dit('aucune table dans une maison', !r.maison && r.tables > 100, `${r.tables} tables et parasols`);
  dit('tombes dans leur cimetière, posées au sol, sans arbre', r.tombes > 2000 && !r.hors && !r.vol && !r.arbres, `${r.tombes} tombes, ${r.cimetieres} cimetières`);
  dit('panneaux d\'eau avant le point d\'eau, jamais serrés', r.potable > 8 && !r.serres && r.avant, `${r.panneaux} panneaux, dont ${r.potable} eau potable`);
  dit('géométrie saine et légère', !r.nan && r.dessins <= 14, `${r.dessins} dessins au plus par case`);
  await b.close(); process.exit(ko ? 1 : 0);
})();
