// Forts militaires (Patrick, 2026-12-30) : dessinés près du parcours et sur les collines, jamais sur la chaussée même si l'enceinte est
// à cheval sur la route, pas d'arbre dedans, coût borné ; Cap Corse : la citadelle de Bastia marche hors connexion.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 240 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?noregion=1&norivers=1&nocafe`); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  dit('Cap Corse : fort intégré', await p.evaluate(() => __dbg.forts.list.length) > 0);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-ar.simvelo'); await p.waitForFunction(() => __dbg.route().length < 30000, null, { timeout: 90000 }); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const R = __dbg.route(), kx = Math.cos(R.lat0 * Math.PI / 180) * 111320, ll = (x, z) => [R.lon0 + x / kx, R.lat0 - z / 110540], F = [];
    // tous les 700 m : enceinte à cheval sur la route, enceinte à côté, puis un fort connu seulement par un point
    for (let k = 0, i = 60; i < R.n - 60 && k < 24; k++, i += Math.round(700 / R.step)) { const d = [0, 70, 260][k % 3], a = Math.min(R.n - 1, i + 2), vx = R.x[a] - R.x[i], vz = R.z[a] - R.z[i], L = Math.hypot(vx, vz) || 1, x = R.x[i] + vz / L * d, z = R.z[i] - vx / L * d, c = ll(x, z), o = { la: c[1], lo: c[0], n: 'Fort ' + k, t: ['fort', 'citadelle', 'batterie'][k >> 1 & 1], S: k % 3 === 2 ? 0 : 4800, imp: 4, dr: d };
      if (k % 3 < 2) o.ring = [[-40, -30], [40, -30], [40, 30], [-40, 30], [-40, -30]].map(q => ll(x + q[0], z + q[1])); F.push(o); }
    __dbg.fortsData({ v: 1, ok: true, F });
    const T = __dbg.terrain(), A = __dbg.forts, o = { n: A.list.length, sur: 0, pire: 99, ms: 0, tri: 0, vide: 0 };
    for (const f of A.list) { const t = performance.now(), M = A.batir(f); o.ms = Math.max(o.ms, performance.now() - t); let tri = 0; for (const m of ['s', 'f']) { const q = M[m].p; tri += q.length / 9; for (let i = 0; i < q.length; i += 9) for (const [u, v] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.33, 0.33], [0.5, 0], [0, 0.5]]) { const w = 1 - u - v, x = f.x + q[i] * w + q[i + 3] * u + q[i + 6] * v, z = f.z + q[i + 2] * w + q[i + 5] * u + q[i + 8] * v, d = T.axisDist(x, z); if (d < o.pire) o.pire = d; if (d < 3.4) o.sur++; } } o.tri = Math.max(o.tri, tri); if (!tri) o.vide++; }
    A.update(R.x[60], R.z[60], 5000); o.obj = A.list.filter(f => f.obj).length; for (let i = 0; i < 40; i++) A.update(R.x[60], R.z[60], 5000); o.fin = A.list.filter(f => f.obj).length; o.meshes = A.group.children.length; o.pass = __dbg.sights.pass.filter(q => /^Fort \d/.test(q.name)).length; o.cour = A.list.every(f => f.obj === null || f.obj.length <= 2);
    __dbg.fortsData(null); o.apres = A.group.children.length; return o;
  });
  console.log(JSON.stringify(r));
  dit('forts posés le long du parcours', r.n >= 10 && r.vide === 0, r.n);
  dit('rien sur la chaussée, même quand la route traverse le fort', r.sur === 0, r.pire.toFixed(1) + ' m de l\'axe au plus près');
  dit('un seul fort fabriqué par image, deux dessins par fort', r.obj === 1 && r.fin > 1 && r.cour, `${r.fin} forts, ${r.meshes} dessins`);
  dit('forts légers', r.tri < 6000 && r.ms < 250, `${Math.round(r.tri)} triangles, ${Math.round(r.ms)} ms au pire`);
  dit('panneaux au bord de la route', r.pass > 0, r.pass);
  dit('tout retiré en changeant de parcours', r.apres === 0);
  await b.close(); process.exit(ko ? 1 : 0);
})();
