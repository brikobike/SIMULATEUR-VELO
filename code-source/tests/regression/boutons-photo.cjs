// 12.15 (Patrick) : la case « Boutons photo et vidéo » (Réglages > Affichage) masque vraiment 📷 et 🎥 pendant la sortie, et le choix est retenu.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const D = process.env.CAPT;
  const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: D ? 2 : 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
  const vus = () => p.evaluate(() => { document.getElementById('ctrls').classList.add('open'); return ['photo', 'video', 'kit'].map(a => document.querySelector(`#ctrls [data-act=${a}]`).offsetWidth > 0).join(); });
  const regle = (id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.checked = v; e.dispatchEvent(new Event('change')); }, [id, v]);
  const rouler = async () => { await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(3000); };
  const photo = async (n) => { if (!D) return; await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.screenshot({ path: `${D}/${n}.png` }); };
  await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(5000);
  await rouler();
  ok('boutons visibles par défaut', await vus() === 'true,true,true', await vus()); await photo('sortie-avec');
  await regle('capHud', false); ok('« Écrire les compteurs » décochée : boutons toujours là', await vus() === 'true,true,true');
  await regle('capBtns', false); ok('case décochée : 📷 et 🎥 masqués, les autres restent', await vus() === 'false,false,true', await vus()); await photo('sortie-sans');
  // film en cours : le bouton d'arrêt reste, puis disparaît à la fin
  await regle('capBtns', true); await p.evaluate(() => document.getElementById('vidbtn').click());
  const filme = await p.evaluate(() => !!__captures.rec);
  ok('film lancé', filme);
  await regle('capBtns', false); ok("film en cours : bouton d'arrêt gardé", await vus() === 'false,true,true', await vus());
  await p.waitForTimeout(1500); await p.evaluate(() => document.getElementById('vidbtn').click());
  await p.waitForFunction(() => document.getElementById('vidbtn').hidden, null, { timeout: 20000 }).catch(() => {});
  ok('film arrêté : bouton masqué', await vus() === 'false,false,true', await vus());
  await p.reload(); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 90000 }); await p.waitForTimeout(5000); ok('choix retenu après rechargement', !(await p.isChecked('#capBtns')) && !(await p.isChecked('#capHud')));
  await p.evaluate(() => document.querySelector('[data-aller=affichage]').click()); await p.waitForTimeout(500);
  await p.evaluate(() => document.getElementById('capBtns').scrollIntoView({ block: 'center' })); await photo('reglages');
  await rouler(); ok('nouvelle sortie : toujours masqués', await vus() === 'false,false,true', await vus());
  await b.close(); process.exit(ko ? 1 : 0);
})();
