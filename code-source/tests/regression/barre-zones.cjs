// 11.83 (Patrick) : encart des zones de puissance en haut au centre, sans recouvrir les compteurs, le virage ni la séance, masquable dans Réglages > Affichage, seulement avec une FTP enregistrée.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const D = process.env.CAPT, dsf = D ? 2 : 1;
  for (const [nom, viewport, mobile] of [['pc', { width: 1280, height: 720 }, false], ['telephone', { width: 390, height: 780 }, true], ['paysage', { width: 780, height: 360 }, true]]) {
    const c = await b.newContext({ viewport, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: mobile, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', '{"hudStyle":"classique","bandeauOffice":1}'); });
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
    await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(5000);
    await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(3000);
    const etat = () => p.evaluate(() => {
      const z = document.getElementById('zbar'), r = z.getBoundingClientRect(), W = innerWidth, cur = z.querySelector('b');
      return { vu: !z.hidden && r.height > 0, on: [...z.querySelectorAll('i')].findIndex(i => i.classList.contains('on')) + 1, pos: parseFloat(cur.style.left), dedans: r.left >= 0 && r.right <= W, centre: (r.left + r.right) / 2 / W, x: r.left, y: r.top, touche: ['#hud .meter', '#hud .stats', '#hud .mapbox', '#turn', '#wk', '#mplist'].filter(q => { const e = document.querySelector(q), a = e.getBoundingClientRect(); return a.width && !(a.right <= r.left || a.left >= r.right || a.bottom <= r.top || a.top >= r.bottom); }).join(' '), pastille: document.getElementById('pzone').textContent };
    });
    // puissance lissée : sur une machine lente 4,5 s fixes ne suffisaient pas ; on attend que le curseur ne bouge plus (20 s au plus), puis on juge
    const puis = async (w) => { await p.evaluate((w) => { __dbg.src.power = w; }, w); await p.waitForTimeout(4500); let e = await etat(); for (let i = 0; i < 10; i++) { await p.waitForTimeout(1500); const f = await etat(); if (f.pos === e.pos && f.on === e.on) return f; e = f; } return e; };
    ok(`${nom} : cachée sans FTP`, !(await etat()).vu);
    await p.evaluate(() => { const f = document.getElementById('ftp'); f.value = 200; f.dispatchEvent(new Event('change')); });
    let av = -1;
    for (const [w, z] of [[80, 1], [130, 2], [170, 3], [195, 4], [225, 5], [300, 6], [900, 6]]) {
      const e = await puis(w); ok(`${nom} : ${w} W = Z${z}`, e.vu && e.on === z && e.pos > av && e.pos <= 100 && e.dedans && !e.touche && e.pastille.startsWith('Z' + z), `curseur ${e.pos} %, centre ${Math.round(e.centre * 100)} %, haut ${e.y | 0} px ${e.touche && 'TOUCHE ' + e.touche}`); av = e.pos;
      if (D && (w === 170 || w === 225)) await p.addStyleTag({ content: '#toast{display:none!important}' }), await p.screenshot({ path: `${D}/${nom}-Z${z}.png` });
      if (nom === 'telephone' && w === 170) break;
      if (nom === 'paysage') break;
    }
    // virage, séance et groupe affichés en même temps : rien ne se recouvre
    await p.evaluate(() => { const st = document.createElement('style'); st.id = 'force'; st.textContent = '#turn[hidden]{display:flex!important}#mplist[hidden]{display:block!important}'; document.head.append(st); document.getElementById('turnTxt').textContent = 'Virage à gauche'; document.getElementById('turnDist').textContent = '120 m'; document.getElementById('mplist').innerHTML = '<div><span>Patrick</span><span>km 1</span></div>'; });
    let e = await etat(); ok(`${nom} : virage et groupe dégagés`, !e.touche, e.touche);
    if (D) { await p.waitForTimeout(500); await p.screenshot({ path: `${D}/${nom}-virage.png` }); }
    await p.evaluate(() => { document.getElementById('force').textContent = '#wk[hidden]{display:block!important}'; });
    e = await etat(); ok(`${nom} : séance dégagée`, !e.touche, e.touche);
    await p.evaluate(() => document.getElementById('force').remove());
    if (nom === 'pc') {   // se déplace comme les autres fenêtres
      const r = await p.locator('#zbar').boundingBox(), x = r.x + 30, y = r.y + 12;
      await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + 15); await p.mouse.move(x, y + 200); await p.mouse.up(); await p.waitForTimeout(400);
      e = await etat(); ok('pc : encart déplaçable', Math.abs(e.y - r.y - 200) < 3, `${r.y} → ${e.y}`);
      await p.evaluate(() => document.getElementById('flReset').click()); await p.waitForTimeout(400); ok('pc : remis en place', Math.abs((await etat()).y - r.y) < 2);
    }
    const regle = (v) => p.evaluate((v) => { const e = document.getElementById('zoneBar'); e.checked = v; e.dispatchEvent(new Event('change')); }, v);
    await regle(false); await p.waitForFunction(() => document.getElementById('zbar').hidden, null, { timeout: 15000 }).catch(() => {}); ok(`${nom} : masquée par le menu`, !(await etat()).vu);
    ok(`${nom} : choix retenu`, await p.evaluate(() => JSON.parse(localStorage.getItem('simvelo:ui')).zoneBar === false));
    if (nom === 'pc') {
      await p.reload(); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 90000 }); await p.waitForTimeout(5000); ok('pc : toujours masquée après rechargement', !(await p.isChecked('#zoneBar')));
      if (D) { await regle(true); await p.evaluate(() => document.querySelector('[data-aller=affichage]').click()); await p.waitForTimeout(500); await p.screenshot({ path: `${D}/reglage.png` }); }
    }
    await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
