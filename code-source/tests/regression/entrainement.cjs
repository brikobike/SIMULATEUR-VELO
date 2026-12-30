// Onglet Entraînement ouvert APRÈS le chargement : graphique de la séance dessiné, parcours d'entraînement proposés (11.48).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8765/?tab=parcours'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.evaluate(() => { document.getElementById('prog').value = 'ftp'; document.getElementById('prog').dispatchEvent(new Event('change')); });
  await p.click('.mnav [data-tab=rouler]'); await p.click('[data-aller="entrainement"]'); await p.waitForTimeout(800);
  const r = await p.evaluate(() => {
    const cv = document.getElementById('progChart'), d = cv.width ? cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data : [];
    let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) ink++;
    const box = document.getElementById('trainBox');
    return { ink, box: !!box && !box.hidden, rows: document.querySelectorAll('#trainList .librow').length, best: document.querySelector('#trainList .trainbest')?.textContent || '' };
  });
  await p.screenshot({ path: '/tmp/regression-entrainement.png' });
  const chk = [
    ['graphique du test FTP dessiné (onglet ouvert après le chargement)', r.ink > 500],
    ['bloc « Parcours d\'entraînement » affiché avec 2 parcours', r.box && r.rows === 2],
    ['Alpe d\'Huez conseillée pour le test FTP', /Alpe/.test(r.best)],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
