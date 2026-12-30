// Vue hélicoptère (demande de Patrick, 2026-12-29) : à 300 m (choix du 2026-12-30), parcours tracé par-dessus le décor, cycliste repéré ; en la quittant,
// tout redevient comme avant (brume, arbres, plan proche de la caméra).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto('http://localhost:8765/?tod=noon&sea=summer&wx=fog'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-ar.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 30000, null, { timeout: 60000 }); await p.waitForTimeout(2000);
  await p.selectOption('#quality', 'basse', { force: true }).catch(() => {});
  await p.click('#go'); await p.waitForFunction(() => window.__riding && document.getElementById('loading').hidden, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  const etat = () => p.evaluate(() => { const h = __dbg.helico, s = __dbg.bike.s, st = __dbg.route(), i = Math.round(s / st.step); let arbres = 0; for (const t of __dbg.tiles().values()) for (const m of t.trees || []) if (m.visible) arbres++;
    const v = h.pt ? h.pt.position.clone().project(__cam) : null;
    return { nom: document.getElementById('cam').textContent, haut: Math.round(__cam.position.y - st.e[i]), trace: h.g.visible, pt: v && [v.x, v.y], arbres, brume: Math.round(__scene.fog.far), pres: __cam.near, fait: h.fait, loin: __dbg.farTiles().size, cap: h.cap }; });
  const cam = () => p.evaluate(() => document.getElementById('cam').click());
  const av = await etat(); for (let i = 0; i < 5; i++) await cam(); await p.waitForTimeout(2500); const h = await etat();
  dit('bouton « Hélicoptère » après la vue maillot', h.nom === 'Hélicoptère', h.nom);
  dit('caméra à 300 m au moins au-dessus du cycliste, parcours tracé', h.haut >= 298 && h.haut < 900 && h.trace, JSON.stringify(h));
  dit('le cycliste est au milieu de l\'image', Math.abs(h.pt[0]) < 0.1 && h.pt[1] < 0.1 && h.pt[1] > -0.3, h.pt.join());
  dit('arbres dessinés aussi vus d\'en haut', av.arbres > 0 && h.arbres > 0, `${av.arbres} puis ${h.arbres}`);
  dit('brouillard : le paysage reste visible', av.brume < 1000 && h.brume >= 2600, `${av.brume} puis ${h.brume} m`);
  await p.waitForFunction(() => !__tp.pending, null, { timeout: 60000 }); dit('paysage fabriqué bien plus loin', (await etat()).loin > 1.7 * av.loin, `${av.loin} puis ${(await etat()).loin}`);
  await p.evaluate(() => { __dbg.bike.s += 2000; }); await p.waitForTimeout(1500);
  const c = await p.evaluate(() => { const h = __dbg.helico, a = h.col.array; return { fait: h.fait, avant: a[(h.fait - 1) * 6 + 2], apres: a[h.fait * 6 + 2] }; });
  dit('partie déjà passée en blanc, reste en orange', c.fait >= h.fait + 75 && c.avant === 1 && c.apres < 0.2, JSON.stringify(c));
  await cam(); await p.waitForTimeout(2500); const ap = await etat();
  dit('retour en poursuite : tout comme avant', ap.haut < 20 && !ap.trace && ap.arbres > 0 && ap.brume === av.brume && ap.pres === av.pres && ap.loin < 1.3 * av.loin, JSON.stringify(ap));
  await b.close(); process.exit(ko ? 1 : 0);
})();
