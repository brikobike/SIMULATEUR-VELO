// 12.33 (Patrick : pencher dans les virages « mais le degré doit être cohérent avec la vitesse et le virage ») :
// l'angle dessiné = l'angle d'équilibre v²/(g·R), vers l'intérieur du virage, dans les deux sens de circulation ;
// droit à l'arrêt et en ligne droite ; pneus toujours posés sur la route.
const { chromium } = require('playwright'); ;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  const url = (x = '') => `http://localhost:8765/?tod=noon&sea=summer&test=1&q=basse&p=0${x}`;
  await p.goto(url()); await p.waitForFunction(() => window.__ready, null, { timeout: 120000 }); await p.waitForTimeout(2000);
  // virages les plus serrés à droite et à gauche, et une ligne droite, sur le parcours intégré (Cap Corse)
  const v = await p.evaluate(() => {
    const r = __dbg.route(), o = { d: [0, 0], g: [0, 0], l: [0, 9] };
    const droit = (s) => { let m = 0; for (let q = -60; q <= 60; q += 10) m = Math.max(m, Math.abs(__dbg.penche(s + q, 5, 0))); return m; };
    for (let s = 2000; s < Math.min(60000, r.length - 500); s += 5) { const a = __dbg.penche(s, 5, 0); if (a > o.d[1]) o.d = [s, a]; if (a < o.g[1]) o.g = [s, a]; }
    for (let s = 2000; s < 30000; s += 100) { const m = droit(s); if (m < o.l[1]) o.l = [s, m]; }
    return o;
  });
  console.log('       virages :', JSON.stringify(v));
  // vélo maintenu au point s, à la vitesse kmh ; angle relevé une fois stabilisé
  const pose = async (s, kmh, dir = 1) => {
    await p.evaluate(([s, kmh]) => { window.__tient = [s, kmh / 3.6]; if (!window.__boucle) { window.__boucle = 1; const f = () => { requestAnimationFrame(f); if (__tient) { __dbg.bike.s = __tient[0]; __dbg.bike.v = __tient[1]; } }; f(); } __dbg.bots.enabled = false; }, [s, kmh]);
    // attend que l'angle ne bouge plus pendant une demi-seconde (et non 4 images : à images rapprochées, le mouvement de l'une à
    // l'autre est minuscule bien avant la fin, l'angle était relevé trop tôt : 5,6° au lieu de 6,3°)
    await p.evaluate(() => new Promise(ok => { const h = [], t0 = performance.now(); const f = () => { const t = performance.now(), a = __dbg.rider.userData.penche || 0; h.push([t, a]); while (h.length > 5 && t - h[1][0] >= 500) h.shift();
      h.length >= 5 && t - h[0][0] >= 500 && t - t0 > 1000 && h.every(e => Math.abs(e[1] - a) < 1e-3) || t - t0 > 30000 ? ok() : requestAnimationFrame(f); }; f(); }));
    return p.evaluate(([s, v]) => {
      const T = __THREE, R = __dbg.rider, deg = 180 / Math.PI; R.updateMatrixWorld(true);
      const up = new T.Vector3(0, 1, 0).transformDirection(R.matrixWorld), av = new T.Vector3(0, 0, 1).transformDirection(R.matrixWorld);
      const droite = new T.Vector3(-av.z, 0, av.x).normalize();
      // vrai rayon, mesuré sur les positions de la route (cercle par trois points), sans passer par penche.js
      const r = __dbg.route(), q = (z) => { const f = z / r.step, i = Math.floor(f), t = f - i; return [r.x[i] * (1 - t) + r.x[i + 1] * t, r.z[i] * (1 - t) + r.z[i + 1] * t]; };
      const [a, m, c] = [q(s - 7), q(s), q(s + 7)], la = Math.hypot(m[0] - a[0], m[1] - a[1]), lb = Math.hypot(c[0] - m[0], c[1] - m[1]), lc = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const aire = ((m[0] - a[0]) * (c[1] - a[1]) - (m[1] - a[1]) * (c[0] - a[0])) / 2, k0 = 4 * aire / (la * lb * lc);
      // rayon là où roule le cycliste : plus court à l'intérieur du virage, plus long à l'extérieur
      const voie = (R.position.x - m[0]) * droite.x + (R.position.z - m[1]) * droite.z, k = k0 / (1 - k0 * voie);
      return { angle: Math.asin(up.dot(droite)) * deg, attendu: Math.atan(v * v * k / 9.81) * deg, rayon: k ? +(1 / Math.abs(k)).toFixed(1) : 0 };
    }, [s, kmh / 3.6]);
  };
  const f = (r) => `${r.angle.toFixed(1)}° (rayon ${r.rayon} m, théorie sur sa voie ${r.attendu.toFixed(1)}°)`;
  let r = await pose(v.d[0], 0); dit('à l\'arrêt dans un virage : vélo droit', Math.abs(r.angle) < 0.3, f(r));
  r = await pose(v.l[0], 40); dit('ligne droite à 40 km/h : vélo droit', Math.abs(r.angle) < 2, f(r));
  for (const [nom, s, sg] of [['droite', v.d[0], 1], ['gauche', v.g[0], -1]]) {
    let av = 0;
    // au-delà de 35° de théorie, l'angle est volontairement plafonné (40° au plus)
    for (const kmh of [12, 20, 28, 45]) {
      r = await pose(s, kmh); const a = r.angle * sg, th = r.attendu * sg;
      dit(`virage à ${nom}, ${kmh} km/h : penché à ${nom}`, a > av && a <= 40.1 && (th > 35 ? a > 28 : Math.abs(a - th) < Math.max(2, th * 0.2)), f(r)); av = a;
    }
  }
  const e = await p.evaluate(([s]) => [__dbg.penche(s, 6, 0, 1), __dbg.penche(s, 6, 0, -1)], [v.d[0]]);
  dit('en face, même virage : penché du côté opposé (son intérieur)', e[0] > 0.05 && e[1] < -0.05, e.map(x => (x * 57.3).toFixed(1)).join(' / '));
  // pneus : le point de contact ne bouge pas quand le vélo penche ; l'ombre de contact reste à plat
  const c = await p.evaluate(() => { const R = __dbg.rider, T = __THREE; R.updateMatrixWorld(true); const o = R.children.find(x => x.name === 'contactRoues'); const n = new T.Vector3(1, 0, 0).transformDirection(o.matrixWorld); return { rac: R.userData.penche * 57.3, plat: Math.asin(n.y) * 57.3 }; });
  dit('ombre sous les pneus à plat sur la route', Math.abs(c.rac) > 20 && Math.abs(c.plat) < 1, JSON.stringify(c));
  await b.close(); process.exit(ko ? 1 : 0);
})();
