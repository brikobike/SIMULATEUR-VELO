// 12.60 (Patrick) : plus de message à l'écran (« Chalet Reynard à gauche », « Tour génoise à droite ») au passage d'un lieu connu,
// mais les panneaux bruns du bord de route et la ligne du bas (« … dans 0,9 km ») restent. CAPT=dossier : enregistre des captures.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); }, D = process.env.CAPT, U = process.env.URL0 || 'http://localhost:8765';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' }); p.on('pageerror', e => ok('erreur', false, String(e)));
  // tous les messages affichés pendant l'essai
  await p.addInitScript(() => { window.__msgs = []; addEventListener('DOMContentLoaded', () => { const t = document.getElementById('toast'); new MutationObserver(() => { if (!t.hidden && t.textContent) window.__msgs.push(t.textContent); }).observe(t, { childList: true, attributes: true, characterData: true, subtree: true }); }); });
  await p.goto(U + '/?tod=noon&q=basse&p=250&test=1'); await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  const L = await p.evaluate(() => __dbg.sights.pass.map(q => ({ s: q.s, name: q.name })).filter(q => q.s > 200));
  const vus = ['Moulin Mattei', 'Tour'].map(n => L.find(q => q.name.startsWith(n))).filter(Boolean); ok('lieux connus sur le parcours', L.length > 5 && vus.length === 2, `${L.length} lieux, essai : ${vus.map(q => q.name).join(', ')}`);
  for (const [i, q] of vus.entries()) {
    await p.evaluate(s => { __dbg.bike.s = s; }, q.s - 175);   // panneau 160 m avant le lieu
    await p.waitForTimeout(6000); const n = await p.evaluate(() => __dbg.sights.signs.children.length); ok(`${q.name} : panneau du bord de route`, n > 0, `${n} panneau(x)`);
    await p.evaluate(s => { __dbg.bike.s = s; }, q.s - 110); await p.waitForTimeout(4000); if (D) await p.screenshot({ path: `${D}/${i + 1}.png` });
  }
  const m = await p.evaluate(() => window.__msgs); ok('aucun message au passage d\'un lieu', !m.some(x => vus.some(q => x.includes(q.name))), JSON.stringify([...new Set(m)]));
  const bas = await p.evaluate(() => document.getElementById('next').textContent); ok('ligne du bas gardée', /dans [\d,]+ km/.test(bas), bas);
  await b.close(); process.exit(ko ? 1 : 0);
})();
