// Cours d'eau et ponts (12.63) : ponts retrouvés, route jamais sous l'eau, sol jamais au-dessus du tablier, D+ inchangé ou presque,
// et parcours toujours ouvert quand les serveurs de cartes ne répondent pas. LOT = corse | alpe
const { chromium } = require('playwright'); const path = require('path');
const URL = process.env.URL || 'http://localhost:8765/', LOT = process.env.LOT || 'corse';
let bad = 0; const ok = (c, m) => { console.log((c ? 'OK     ' : 'ÉCHEC  ') + m); if (!c) bad = 1; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // dessin logiciel + plusieurs contrôles à la fois : la page répond lentement, d'où la petite fenêtre et les délais longs
  const open = async (extra, coupe) => {
    const c = await b.newContext({ viewport: { width: 480, height: 270 }, locale: 'fr-FR', ignoreHTTPSErrors: true }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
    if (coupe) await c.route(/geopf|overpass|wikidata/, r => r.abort());
    await p.goto(URL + '?tod=noon&q=basse' + extra); await p.waitForFunction(() => window.__dbg && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    if (LOT === 'alpe') { await p.setInputFiles('#gpxfile', path.join(__dirname, '../../../parcours-entrainement/montee-alpe-huez.simvelo'), { timeout: 180000 }); await p.waitForFunction(() => !document.getElementById('packRow').hidden, null, { timeout: 240000 }); }
    return { p, errs, c };
  };
  const mesure = () => {
    const d = __dbg, r = d.route(), T = d.terrain(), R = d.rivers; let noye = 0, haut = 0, pire = 0;
    for (let i = 0; i < r.n; i += 1) {
      const s = T.sample(r.x[i], r.z[i]), w = R.on ? R.near(r.x[i], r.z[i]) : null, pont = r.br[i];
      if (s.h > r.e[i] - 0.05) { haut++; pire = Math.max(pire, s.h - r.e[i]); }
      if (w && w.d < 0 && w.big && w.y > r.e[i] - 0.3 && !R.flooded(r.x[i], r.z[i], w.y)) noye++;
    }
    return { on: R.on, ponts: r.bridges.length, faits: d.bridges.list.length, noye, haut, pire, up: r.up, len: r.length };
  };
  const A = await open('', LOT === 'alpe'&& process.env.COUPE), B = await open('&norivers', true);
  if (LOT === 'alpe') await A.p.waitForFunction(() => __dbg.eau(), null, { timeout: 60000 }).catch(() => {});
  const a = await A.p.evaluate(mesure), n = await B.p.evaluate(mesure); console.log(JSON.stringify(a), JSON.stringify(n));
  ok(n.ponts === 0 && !n.on, `${LOT} sans réseau ni cours d'eau : le parcours s'ouvre quand même`);
  if (LOT === 'alpe' && !a.on) console.log('SAUTÉ  serveur IGN injoignable : ponts de l\'Alpe non vérifiés');
  else {
    ok(a.on && a.ponts >= (LOT === 'corse' ? 70 : 5), `${a.ponts} ponts retrouvés sur le parcours`);
    ok(a.noye === 0, `route jamais sous l'eau (${a.noye} points)`);
    ok(a.haut <= n.haut, `sol sous la chaussée (${a.haut} points au-dessus, ${n.haut} sans cours d'eau)`);
    ok(Math.abs(a.len - n.len) < 1 && Math.abs(a.up - n.up) < n.up * 0.02, `D+ ${Math.round(a.up)} m, ${Math.round(n.up)} m avant`);
    // ponts pleins (12.67) : murs visibles des deux côtés, dessus visible, rien en travers de la chaussée
    const m = await A.p.evaluate(() => {
      const d = __dbg, r = d.route(); let nus = 0, travers = 0, vus = 0;
      for (const b of d.bridges.list.slice(0, 60)) {
        const g = d.bridges.build(b).children[0].geometry, P = g.attributes.position.array, N = g.attributes.normal.array; let dehors = 0, dedans = 0, dessus = 0;
        const i0 = Math.max(0, Math.floor(b.s0 / r.step) - 2), i1 = Math.min(r.n - 1, Math.ceil(b.s1 / r.step) + 2);
        for (let k = 0; k < P.length; k += 9) {
          const x = (P[k] + P[k + 3] + P[k + 6]) / 3, y = (P[k + 1] + P[k + 4] + P[k + 7]) / 3, z = (P[k + 2] + P[k + 5] + P[k + 8]) / 3;
          let q = i0, D = 1e9, X = 0, Z = 0, E = 0; for (let i = i0; i < i1; i++) { const dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], t = Math.max(0, Math.min(1, ((x - r.x[i]) * dx + (z - r.z[i]) * dz) / (dx * dx + dz * dz))), px = r.x[i] + dx * t, pz = r.z[i] + dz * t, l = Math.hypot(x - px, z - pz); if (l < D) { D = l; X = px; Z = pz; E = r.e[i] + (r.e[i + 1] - r.e[i]) * t; } }
          const ux = P[k + 3] - P[k], uy = P[k + 4] - P[k + 1], uz = P[k + 5] - P[k + 2], vx = P[k + 6] - P[k], vy = P[k + 7] - P[k + 1], vz = P[k + 8] - P[k + 2], S = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
          if (y > E + 0.02 && D < 2) travers++;
          if (N[k + 1] > 0.9 && D > 3) dessus += S; else if (Math.abs(N[k + 1]) < 0.2) { const c = (N[k] * (x - X) + N[k + 2] * (z - Z)) / (D || 1); if (c > 0.7) dehors += S; else if (c < -0.7) dedans += S; }
        }
        vus++; if (!(dehors > 2 && dessus > 2 && dehors > dedans * 0.5)) nus++; g.dispose();
      }
      return { vus, nus, travers };
    });
    ok(m.vus > 0 && !m.nus && !m.travers, `ponts pleins : ${m.vus} regardés, ${m.nus} sans face extérieure, ${m.travers} morceaux en travers de la route`);
    // rouler jusqu'au premier pont : construit, et rien ne casse
    await A.p.evaluate(() => { const e = document.getElementById('startkm'), b = __dbg.bridges.list[1]; e.max = 1e4; e.step = 'any'; e.value = Math.max(0, b.s0 - 60) / 1000; document.getElementById('go').click(); });
    await A.p.waitForFunction(() => !document.getElementById('hud').hidden && __dbg.bridges.live.size > 0, null, { timeout: 120000 }).catch(() => {});
    ok(await A.p.evaluate(() => __dbg.bridges.live.size > 0), 'pont construit à l\'approche');
  }
  ok(!A.errs.length && !B.errs.length, 'aucune erreur de page ' + [...A.errs, ...B.errs].slice(0, 2).join(' | '));
  await b.close(); process.exit(bad);
})();
