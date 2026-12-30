// Palmiers en bord de mer (Patrick, 2026-12-30) : près du vrai rivage et sous un climat doux seulement, jamais sur une chaussée, dans
// l'eau, dans un mur ni sur un trottoir, toujours aux mêmes places, et presque rien à calculer en roulant. Cap Corse, hors ligne.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const ouvrir = async (qs, pack) => {
    const p = await b.newPage({ viewport: { width: 320, height: 200 }, locale: 'fr-FR' }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?q=basse&nocafe&noregion&tod=noon&wx=sun` + qs); await p.waitForFunction(() => window.__dbg?.lamps && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', __dirname + '/packs/' + pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); }
    return p;
  };
  const [p, sans, vent] = await Promise.all([ouvrir(''), ouvrir('&nopalmiers'), ouvrir('', 'ventoux-patrick.simvelo')]);
  const r = await p.evaluate(() => {
    const P = __dbg.palmiers, T = P.T, r = P.route, tr = P.trottoirs, A = P.tout(), o = { n: A.length, km: 0, chaussee: 0, voisine: 0, mer: 0, loin: 0, haut: 0, mur: 0, trottoir: 0, serre: 0, pres: 99 };
    const dans = (Q, x, z) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
    for (const a of A) {
      let d = 99; for (const i of T.fine.near(a.x, a.z, 1)) { if (i >= r.n - 1) continue; const ux = r.x[i + 1] - r.x[i], uz = r.z[i + 1] - r.z[i], q = Math.max(0, Math.min(1, ((a.x - r.x[i]) * ux + (a.z - r.z[i]) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(a.x - r.x[i] - ux * q, a.z - r.z[i] - uz * q) - Math.min(tr.demi(i), tr.demi(i + 1))); }
      o.pres = Math.min(o.pres, +d.toFixed(2)); if (d < 1) o.chaussee++; if (__dbg.sideRoads.clearance(a.x, a.z) < 0.5) o.voisine++;
      const c = T.coast.dist(a.x, a.z); if (c !== null && c < 1) o.mer++; const i = Math.round(a.s / r.step); if (![-3, 0, 3].some(k => P.mer(r.x[i + k], r.z[i + k]))) o.loin++; if (r.e[i] > 15) o.haut++;   // ± 15 m : un groupe est décidé à son premier palmier
      if (tr.maisons(a.x, a.z).some(Q => dans(Q, a.x, a.z))) o.mur++; if (tr.sol(a.x, a.z) != null) o.trottoir++; if (A.some(q => q !== a && Math.hypot(q.x - a.x, q.z - a.z) < 4)) o.serre++;
    }
    o.km = new Set(A.map(a => Math.floor(a.s / 1000))).size; const cle = (L) => L.map(a => a.x.toFixed(2) + a.z.toFixed(2)).sort().join();
    const un = cle(A); P.clear(); o.meme = cle(P.tout()) === un;
    // 6 km du bord de mer à 40 km/h, tout étant à fabriquer
    P.clear(); const D = []; let des = 0, tri = 0; for (let s = 18000; s < 24000; s += 0.2 * 11) { const i = Math.round(s / r.step), t = performance.now(); P.update(r.x[i], r.z[i], 1200, true); D.push(performance.now() - t); const V = P.M.filter(m => m.visible); des = Math.max(des, V.length); tri = Math.max(tri, V.reduce((a, m) => a + m.count * m.geometry.index.count / 3, 0)); }
    D.shift(); D.sort((a, b) => a - b); o.moy = +(D.reduce((a, b) => a + b, 0) / D.length).toFixed(3); o.p99 = +D[D.length * 0.99 | 0].toFixed(1); o.des = des; o.tri = Math.round(tri); return o;
  });
  console.log(JSON.stringify(r));
  dit('des palmiers au bord de la mer', r.n > 300 && r.km >= 15, `${r.n} palmiers sur ${r.km} km différents`);
  dit('jamais sur une chaussée ni sur une route voisine', !r.chaussee && !r.voisine, `au plus près ${r.pres} m du goudron`);
  dit('jamais dans l\'eau, dans un mur, ni au milieu d\'un trottoir', !r.mer && !r.mur && !r.trottoir);
  dit('seulement près du rivage et en bas', !r.loin && !r.haut); dit('pas l\'un dans l\'autre', !r.serre); dit('toujours aux mêmes places', r.meme);
  dit('presque rien à calculer ni à dessiner', r.moy < 0.6 && r.p99 < 6 && r.des <= 4 && r.tri < 90000, `${r.moy} ms par image, 99 % sous ${r.p99} ms, ${r.des} dessins, ${r.tri} triangles au plus`);
  const c = await p.evaluate(() => { const d = __dbg.palmiers.douceur; return { oui: { Toulon: d(43.1, 5.93), Nice: d(43.69, 7.27), Bastia: d(42.7, 9.45), Barcelone: d(41.38, 2.19), Tenerife: d(28.1, -16.7), Hilo: d(19.73, -155.08), Guadeloupe: d(16.2, -61.5), Naples: d(40.8, 14.25), Agadir: d(30.4, -9.6), Dakhla: d(23.7, -15.9), Miami: d(25.8, -80.2), Sydney: d(-33.9, 151.2) }, non: { Brest: d(48.4, -4.5), 'Le Touquet': d(50.5, 1.6), Biarritz: d(43.48, -1.56), 'La Rochelle': d(46.16, -1.15), Anchorage: d(61.2, -149.9), Oslo: d(59.9, 10.7), 'New York': d(40.7, -74) } }; });
  dit('climat doux : oui', Object.values(c.oui).every(v => v > 0), JSON.stringify(c.oui)); dit('climat froid ou océanique : non', Object.values(c.non).every(v => !v), JSON.stringify(c.non));
  dit('aucun palmier en montagne', await vent.evaluate(() => !__dbg.palmiers.on && !__dbg.palmiers.tout().length));
  dit('?nopalmiers : décor d\'avant', await sans.evaluate(() => !__dbg.palmiers.on && !__dbg.palmiers.tout().length));
  await b.close(); process.exit(ko ? 1 : 0);
})();
