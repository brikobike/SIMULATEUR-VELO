// Calanques de Piana (Patrick : « je viens de traverser les calanques de Piana, elles n'apparaissent pas sur le parcours »).
// Parcours d'essai fait avec l'axe de la D81 (IGN) : les roches sont là, à leur place, et jamais sur la chaussée.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 }, locale: 'fr-FR' });
  const errs = [], lus = []; p.on('pageerror', e => errs.push(String(e))); p.on('request', r => { if (/calanques\.bin/.test(r.url())) lus.push(r.url()); });
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?noregion=1&norivers=1`); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  const ouvrir = async (f, nom) => { await p.setInputFiles('#gpxfile', __dirname + '/packs/' + f); await p.waitForFunction((n) => __dbg.route().name === n || (!n && __dbg.route().length < 60000), nom, { timeout: 90000 }); await p.waitForTimeout(1000); };
  await ouvrir('siblas.simvelo'); const ailleurs = { on: await p.evaluate(() => __dbg.calanques.on), lus: lus.length };
  await ouvrir('calanques.simvelo', 'Calanques (essai)');
  const r = await p.evaluate(() => {
    const C = __dbg.calanques, R = __dbg.route(), T = __dbg.terrain(), o = { on: C.on, chaussee: 0, hautes: 0, max: 0, ms: 0, tri: 0, pointe: 0 };
    o.panneau = __dbg.sights.pass.filter(q => q.name === 'Calanques de Piana').length;
    for (let i = 0, n = 0; i < R.n; i += Math.round(400 / R.step)) for (n = 0; n < 60; n++) { const t0 = performance.now(), l = C.update(R.x[i], R.z[i], { far: 250, budget: 0.01 }); o.ms = Math.max(o.ms, performance.now() - t0); if (!l) break; }
    for (const m of C.group.children) {
      const P = m.geometry.attributes.position, I = m.geometry.index.array; o.tri += I.length / 3;
      // 12.70 : ni aiguille ni dalle, un sommet ne dépasse jamais beaucoup tous ses voisins (Patrick : « trop pointues »)
      // (sauf au bord d'une case, où les voisins sont dans la case d'à côté)
      const vh = new Float32Array(P.count).fill(-1e9), ar = new Map(); for (let t = 0; t < I.length; t++) { for (const k of [1, 2]) { const q = I[t - t % 3 + (t + k) % 3]; vh[I[t]] = Math.max(vh[I[t]], P.getY(q)); } const a = I[t], q = I[t % 3 === 2 ? t - 2 : t + 1], c = Math.min(a, q) * 1e6 + Math.max(a, q); ar.set(c, (ar.get(c) || 0) + 1); }
      for (const [c, n] of ar) if (n === 1) vh[Math.floor(c / 1e6)] = vh[c % 1e6] = 1e9;
      for (let k = 0; k < P.count; k++) o.pointe = Math.max(o.pointe, P.getY(k) - vh[k]);
      // sommets et milieux des arêtes, contre la chaussée
      for (let t = 0; t < I.length; t++) {
        const a = I[t], q = I[t % 3 === 2 ? t - 2 : t + 1];
        for (const k of [0, 0.5]) { const x = P.getX(a) * (1 - k) + P.getX(q) * k, y = P.getY(a) * (1 - k) + P.getY(q) * k, z = P.getZ(a) * (1 - k) + P.getZ(q) * k, d = C.road(x, z); if (d < 3.6 && y > C.re - 0.3) o.chaussee++; }
      }
      for (let k = 0; k < P.count; k += 7) { const x = P.getX(k), z = P.getZ(k), d = C.road(x, z); if (d > 60) continue; const h = P.getY(k) - T.sample(x, z).h; if (h > 8) o.hautes++; if (h > o.max) o.max = h; }
    }
    return o;
  });
  const chk = [
    ['calanques : fichier des roches lu seulement par les parcours qui y passent', !ailleurs.on && ailleurs.lus === 0 && lus.length === 1],
    ['calanques : aiguilles et parois de plus de 8 m au bord de la route', r.on && r.hautes > 200 && r.max > 15],
    ['calanques : pas d\'aiguille pointue', r.pointe < 2],
    ['calanques : aucune roche sur la chaussée', r.chaussee === 0],
    ['calanques : panneau à leur nom', r.panneau >= 1],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  console.log(JSON.stringify({ ...r, ailleurs }), errs.join(' | '));
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
