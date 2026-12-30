// Coach pendant la sortie (Patrick, 2026-12-26) : du home-trainer et de la ceinture jusqu'à la bulle à gauche.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
  const D = process.env.CAPT;
  await Promise.all([['pc', { width: 1280, height: 720 }, false], ['telephone', { width: 390, height: 780 }, true]].map(async ([nom, viewport, mobile]) => {
    const c = await b.newContext({ viewport, deviceScaleFactor: D ? 2 : 1, isMobile: mobile, hasTouch: mobile, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (!localStorage.getItem('simvelo:noacct')) localStorage.setItem('simvelo:noacct', '1'); });
    const p = await c.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', e => ok(nom + ' : erreur', false, String(e)));
    await p.goto('http://localhost:8765/?reel&tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(5000);
    await p.evaluate(() => { for (const [id, v] of [['ftp', 200], ['fcMax', 185]]) { const f = document.getElementById(id); f.value = v; f.dispatchEvent(new Event('change')); } });
    ok(`${nom} : fréquence max retenue`, await p.evaluate(() => JSON.parse(localStorage.getItem('simvelo:ui')).fcMax === '185'));
    await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.waitForTimeout(3000);
    const bulle = () => p.evaluate(() => { const e = document.querySelector('#cafeMsgs .cafemsg'); if (!e) return null; const r = e.getBoundingClientRect(); return { txt: e.textContent, x: r.right / innerWidth, dedans: r.left >= 0 && r.top >= 0 && r.bottom <= innerHeight }; });
    ok(`${nom} : clavier, aucune bulle`, !(await bulle()));
    // home-trainer branché (faux) : 10 min tranquilles puis 90 s en zone 6, passées en accéléré dans le vrai coach
    await p.evaluate(() => { const D = __dbg, T = D.trainer; Object.defineProperty(T, 'connected', { get: () => true, configurable: true }); for (const [k, v] of [['power', 262], ['cadence', 84], ['hr', 168]]) Object.defineProperty(T, k, { get: () => v, set() {}, configurable: true }); D.useTrainer();
      const m = { p: 130, reel: true, ftp: 200, fc: 140, fcMax: 185, cad: 85, g: 0 }, k = D.coachE; for (let i = 0; i < 600; i++) k.tick(1, m); for (let i = 0; i < 55; i++) k.tick(1, { ...m, p: 262, g: 0.06 }); });
    ok(`${nom} : rien avant la minute en zone 6`, !(await bulle()));
    await p.waitForFunction(() => document.querySelector('#cafeMsgs .cafemsg'), null, { timeout: 90000 }).catch(() => {});   // le reste vient de la boucle de l'appli
    const e = await bulle(); ok(`${nom} : bulle du coach`, e && /Coach/.test(e.txt) && !/[{}]/.test(e.txt) && e.dedans && e.x < 0.5, JSON.stringify(e)); console.log('       ' + e?.txt);
    ok(`${nom} : pas d'invitation à répondre au coach`, await p.evaluate(() => !document.getElementById('voixTip') && !document.getElementById('voixbtn').classList.contains('bip')));
    ok(`${nom} : pas deux bulles à la fois`, await p.evaluate(() => !__dbg.coachDire(['Pense à boire un coup ! 💧']) && document.querySelectorAll('.cafemsg').length === 1));
    if (D) { await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.waitForTimeout(700); await p.screenshot({ path: `${D}/${nom}.png` }); }
    // case décochée : le coach se tait
    ok(`${nom} : case décochée, plus de conseil`, await p.evaluate(() => { const e = document.getElementById('conseilsOn'); e.checked = false; e.dispatchEvent(new Event('change')); return !__dbg.coachE.dire(['x'], { prio: 2 }); }));
    await c.close();
  }));
  await b.close(); process.exit(ko ? 1 : 0);
})();
