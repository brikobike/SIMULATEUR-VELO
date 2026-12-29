// Vrais carrefours (Patrick, 2026-12-29 : « de véritables croisements », puis « des panneaux stop avec des bandes blanches au sol
// pour les autres usagers »). Chaque route goudronnée s'ouvre sur le parcours entre deux angles arrondis ; bande et panneau STOP
// à droite de celui qui arrive, tournés vers lui ; jamais de panneau sur une chaussée ; ancien dessin intact avec ?oldcross.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const lire = async (nom, pack, qs = '') => {
    const p = await b.newPage({ viewport: { width: 320, height: 200 } });
    p.on('pageerror', e => dit('erreur JavaScript', false, String(e))); p.on('console', m => { if (m.type() === 'error' && /shader|refus/i.test(m.text())) dit('dessin', false, m.text().slice(0, 300)); });
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&norivers&q=basse&tod=noon${qs}`); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 180000 }); }
    const r = await p.evaluate(() => {
      const S = __dbg.sideRoads, R = __dbg.route(), o = { bras: 0, ouvertures: S.mouths.length, stop: 0, prio: 0, etroit: 0, cote: 0, dos: 0, dessus: 0, nan: 0, vide: 0, ms: 0 };
      for (const l of S.lines) if (l.k <= 3) o.bras += (l.a0 ? 1 : 0) + (l.a1 ? 1 : 0);
      for (const m of S.mouths) {
        const a = m.rows[0], z = m.rows[m.rows.length - 1];
        if (a.L + a.R < m.l.w + m.r || Math.abs(z.L + z.R - m.l.w) > 0.3) o.etroit++;              // angles ouverts au bord, largeur normale au bout
        for (const q of m.rows) if (!m.inside(q.p[0] + q.ux * q.L * 0.98, q.p[1] + q.uz * q.L * 0.98)) o.vide++;
      }
      for (const s of S.signs) {
        o[s.t]++; const n = S.near(s.x, s.z); if (n.d < S.half(n.i) + 0.9 || S.clearance(s.x, s.z) < 0.3) o.dessus++;
        const fx = Math.sin(s.a), fz = Math.cos(s.a);                                                    // sens du regard du panneau
        if (s.t === 'prio') { if (fx * Math.sin(R.head[s.i]) + fz * Math.cos(R.head[s.i]) > -0.9) o.dos++; continue; }
        const m = s.m;
        let c = null, e = 1e9; for (const q of m.rows) { const u = Math.hypot(q.p[0] - s.x, q.p[1] - s.z); if (u < e) { e = u; c = q; } }
        if ((s.x - m.x) * fx + (s.z - m.z) * fz < -3) o.dos++;                                           // il regarde vers l'extérieur du carrefour
        if ((s.x - c.p[0]) * fz + (s.z - c.p[1]) * -fx < 0) o.cote++;                                    // à droite de celui qui arrive (il roule vers -f)
      }
      for (let k = 1; k < 8; k++) { const i = Math.floor(R.n * k / 8), t = performance.now(); S.cx = 1e9; S.update(R.x[i], R.z[i]); o.ms = Math.max(o.ms, Math.round(performance.now() - t)); for (const g of S.group.children) for (const v of g.geometry.attributes.position.array) if (!isFinite(v)) o.nan++; __renderer.render(__scene, __cam); }
      return o; });
    await p.close(); return r;
  };
  const alpe = __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo', vx = __dirname + '/packs/ventoux-ar.simvelo';
  const [c, a, v, x] = await Promise.all([lire('Corse'), lire('Alpe', alpe, '&sea=winter&sealine=600')]).then(async (r) => [...r, ...await Promise.all([lire('Ventoux', vx), lire('avant', null, '&oldcross')])]);
  for (const [n, r] of [['Corse', c], ["Alpe d'Huez", a], ['Ventoux aller-retour', v]]) {
    dit(`${n} : presque toutes les routes ont un vrai carrefour, angles ouverts`, r.bras > 5 && r.ouvertures > 0.8 * r.bras && r.etroit <= 0.03 * r.ouvertures && !r.vide && !r.nan, JSON.stringify(r));
    dit(`${n} : STOP à droite, tournés vers les autres usagers, hors des chaussées ; priorité annoncée au cycliste`, r.stop >= 0.4 * r.ouvertures && r.prio > 0 && !r.cote && !r.dos && !r.dessus);
  }
  dit('?oldcross : dessin d’avant', x.ouvertures === 0 && x.stop === 0 && x.bras > 40);
  await b.close(); process.exit(ko ? 1 : 0);
})();
