// Routes transversales raccordées au parcours (Patrick, Alpe d'Huez km 13,47 : route « comme un mur », avant la 11.97).
// Chaque route goudronnée qui rejoint le parcours doit partir de la chaussée, à son niveau, sans pente de mur.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 }, locale: 'fr-FR' });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8765/?noregion=1'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  await p.setInputFiles('#gpxfile', __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 100000, null, { timeout: 90000 }); await p.waitForTimeout(2000);
  const r = await p.evaluate(() => {
    const S = __dbg.sideRoads, R = __dbg.route(), o = { raccords: 0, loin: 0, marche: 0, pente: 0, sol: 0 };
    for (const l of S.lines) for (const P of [l.pts, [...l.pts].reverse()]) {
      const a = P[0]; if (l.k > 3 || !(a[2] < 4)) continue;
      o.raccords++;
      let d = Infinity, k = 0; for (let i = 0; i < R.n; i++) { const q = Math.hypot(R.x[i] - a[0], R.z[i] - a[1]); if (q < d) { d = q; k = i; } }
      if (d > 4.2) o.loin++;                                   // bout hors de la chaussée
      if (!(Math.abs(a[4] - R.e[k]) < 0.8)) o.marche++;        // marche entre les deux chaussées
      let L = 0; const Q = [[0, a[4]]];
      for (let i = 1; i < P.length && L < 50 && P[i][4] !== undefined; i++) {
        L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); Q.push([L, P[i][4]]);
        // le sol dessiné suit la chaussée voisine (ni enterrée, ni dans le vide)
        if (L > 6 && P[i][5] > 0.99 && !(P[i][2] < 8)) o.sol = Math.max(o.sol, Math.abs(S.ground(P[i][0], P[i][1]) + 0.3 - P[i][4]));
      }
      for (let i = 0, j = 0; i < Q.length; i++) { while (j < Q.length && Q[j][0] - Q[i][0] < 6) j++; if (j < Q.length) o.pente = Math.max(o.pente, Math.abs(Q[j][1] - Q[i][1]) / (Q[j][0] - Q[i][0])); }
    }
    return o;
  });
  // 42 % : ruelle de 3 m entre deux lacets, km 12,4 : 38 % quand la route du parcours est dessinée étroite, 41 % à sa vraie largeur (13.53)
  const chk = [
    ['routes transversales : toutes partent de la chaussée du parcours', r.raccords > 40 && r.loin === 0 && r.marche === 0],
    ['routes transversales : aucune ne monte comme un mur (< 42 %)', r.pente < 0.42],
    ['routes transversales : le sol suit la chaussée (écart fermé par le talus)', r.sol < 1.6],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  console.log(JSON.stringify(r), errs.join(' | '));
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
