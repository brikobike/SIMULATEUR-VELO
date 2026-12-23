// 11.76 (Patrick) : barre fine des zones de puissance en haut de l'écran, masquable dans Réglages > Affichage, seulement avec une FTP enregistrée.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const D = process.env.CAPT, dsf = D ? 2 : 1;
  for (const [nom, viewport, mobile] of [['pc', { width: 1280, height: 720 }, false], ['telephone', { width: 390, height: 780 }, true], ['paysage', { width: 780, height: 360 }, true]]) {
    const c = await b.newContext({ viewport, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: mobile, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
    await p.goto('http://localhost:8765/?tod=noon'); await p.waitForTimeout(5000);
    await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(3000);
    const etat = () => p.evaluate(() => {
      const z = document.getElementById('zbar'), r = z.getBoundingClientRect(), W = innerWidth, cur = z.querySelector('b');
      const bas = (e) => e.getBoundingClientRect().bottom;
      return { vu: !z.hidden && r.height > 0, on: [...z.querySelectorAll('i')].findIndex(i => i.classList.contains('on')) + 1, pos: parseFloat(cur.style.left), bas: Math.max(bas(cur), r.bottom), haut: document.querySelector('#hud .meter').getBoundingClientRect().top, large: r.width / W, pastille: document.getElementById('pzone').textContent };
    });
    const puis = async (w) => { await p.evaluate((w) => { __dbg.src.power = w; }, w); await p.waitForTimeout(4500); return etat(); };
    ok(`${nom} : cachée sans FTP`, !(await etat()).vu);
    await p.evaluate(() => { const f = document.getElementById('ftp'); f.value = 200; f.dispatchEvent(new Event('change')); });
    let av = -1;
    for (const [w, z] of [[80, 1], [130, 2], [170, 3], [195, 4], [225, 5], [300, 6], [900, 6]]) {
      const e = await puis(w); ok(`${nom} : ${w} W = Z${z}`, e.vu && e.on === z && e.pos > av && e.pos <= 100 && e.large === 1 && e.pastille.startsWith('Z' + z), `curseur ${e.pos} %, bas ${e.bas} px, compteurs à ${e.haut | 0} px`); av = e.pos;
      if (D && (w === 170 || w === 225)) await p.addStyleTag({ content: '#toast{display:none!important}' }), await p.screenshot({ path: `${D}/${nom}-Z${z}.png` });
      if (nom === 'telephone' && w === 170) break;
      if (nom === 'paysage') break;
    }
    const regle = (v) => p.evaluate((v) => { const e = document.getElementById('zoneBar'); e.checked = v; e.dispatchEvent(new Event('change')); }, v);
    await regle(false); await p.waitForFunction(() => document.getElementById('zbar').hidden, null, { timeout: 15000 }).catch(() => {}); ok(`${nom} : masquée par le menu`, !(await etat()).vu);
    ok(`${nom} : choix retenu`, await p.evaluate(() => JSON.parse(localStorage.getItem('simvelo:ui')).zoneBar === false));
    if (nom === 'pc') {
      await p.reload(); await p.waitForTimeout(5000); ok('pc : toujours masquée après rechargement', !(await p.isChecked('#zoneBar')));
      if (D) { await regle(true); await p.evaluate(() => document.querySelector('.tabs button[data-tab=reglages]').click()); await p.waitForTimeout(500); await p.screenshot({ path: `${D}/reglage.png` }); }
    }
    await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
