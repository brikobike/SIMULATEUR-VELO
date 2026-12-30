// Parcours qui s'arrête au sommet (Patrick, 2026-12-30) : demi-tour proposé à l'arrivée, puis descente par la même route dans la
// même sortie (km, D+, points Strava), reprise pendant la descente, retour au parcours d'origine ensuite.
// ECRAN=pc|tel ; CAP=<dossier> pour garder des captures.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`, E = process.env.ECRAN || 'pc', CAP = process.env.CAP;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + E + ' : ' + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: E === 'pc' ? { width: 1280, height: 720 } : { width: 390, height: 780 }, isMobile: E !== 'pc', hasTouch: E !== 'pc', deviceScaleFactor: CAP ? 2 : 1, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => ok('erreur JavaScript', false, String(e.stack || e)));
  const cap = (n) => CAP ? p.screenshot({ path: `${CAP}/${E}-${n}.png` }) : 0;
  const vis = (id) => p.evaluate((id) => !document.getElementById(id).hidden, id);
  const pret = () => p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 });
  const watts = (w) => p.evaluate((w) => { const T = __dbg.trainer; window.__w = w; if (T.__mis) return; T.__mis = 1; Object.defineProperty(T, 'connected', { get: () => true, configurable: true }); for (const [k, f] of [['power', () => window.__w], ['cadence', () => window.__w ? 84 : 0], ['hr', () => 150]]) Object.defineProperty(T, k, { get: f, set() {}, configurable: true }); __dbg.useTrainer(); }, w);
  const partir = async (depuis) => { await p.evaluate((d) => { document.getElementById('startkm').value = (__dbg.route().length - d) / 1000; document.getElementById('go').click(); }, depuis); await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden, null, { timeout: 180000 }); };
  const etat = () => p.evaluate(() => { const R = __dbg.route(), q = __rec.pts; let saut = 0; const m = Math.PI / 180;
    for (let i = 1; i < q.length; i++) saut = Math.max(saut, Math.hypot((q[i][1] - q[i - 1][1]) * 110540, (q[i][2] - q[i - 1][2]) * 111320 * Math.cos(q[i][1] * m)));
    return { L: R.length, ar: !!R.ar, base: R.ar?.l, tours: R.turns.length, s: __dbg.bike.s, n: q.length, m: q.length ? q[q.length - 1][4] : 0, saut, recule: q.some((x, i) => i && x[4] < q[i - 1][4] - 1) }; });
  await p.goto(URL0); await pret(); await p.waitForTimeout(1500);
  await p.setInputFiles('#gpxfile', __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 20000, null, { timeout: 60000 }); await p.waitForTimeout(2500);
  const L0 = (await etat()).L;
  // 1) on arrive, on s'arrête de pédaler : rien ne part tout seul, « Terminer la sortie » finit comme avant
  await watts(300); await partir(60); await p.waitForFunction(() => __dbg.sommet, null, { timeout: 120000 }); await watts(0); await p.waitForTimeout(600);
  ok('arrivée au sommet : le choix s\'affiche, la sortie n\'est pas finie', await vis('somPanel') && !(await vis('finish')));
  await cap('1-sommet'); await p.waitForTimeout(11000);
  ok('sans pédaler, pas de demi-tour tout seul', await vis('somPanel') && !(await etat()).ar);
  await p.keyboard.press('Space'); ok('Espace ne lance pas la pause par-dessus', !(await vis('pause')));
  const boite = await p.evaluate(() => ['somOui', 'somNon'].every(i => { const r = document.getElementById(i).getBoundingClientRect(); return r.width > 100 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })); ok('les deux boutons entiers à l\'écran', boite);
  // rien par-dessus les deux boutons (barre du bas, SOS), quelle que soit la taille de l'écran
  const caches = []; for (const [w, h] of E === 'pc' ? [[900, 520], [1024, 560], [800, 599], [844, 390]] : [[360, 640], [375, 667]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(900);
    if (!await p.evaluate(() => ['somOui', 'somNon'].every(i => { const r = document.getElementById(i).getBoundingClientRect(); return [.05, .5, .95].every(f => [.1, .5, .9].every(g => document.elementFromPoint(r.left + r.width * f, r.top + r.height * g)?.closest('#' + i))); }))) caches.push(w + 'x' + h); }
  ok('boutons jamais cachés, toutes tailles', !caches.length, caches); await p.setViewportSize(E === 'pc' ? { width: 1280, height: 720 } : { width: 390, height: 780 }); await p.waitForTimeout(500);
  await p.click('#somNon'); await p.waitForTimeout(500); ok('« Terminer la sortie » : récapitulatif habituel', await vis('finish') && !(await vis('somPanel')) && /Bravo/.test(await p.textContent('#finBig')));
  await p.click('#again'); await p.waitForTimeout(800);
  // 2) on continue à pédaler : le demi-tour part tout seul
  await watts(300); await partir(150); await p.waitForFunction(() => __dbg.sommet, null, { timeout: 180000 });
  await p.waitForFunction(() => /demi-tour dans [1-8] s/.test(document.getElementById('somAuto').textContent), null, { timeout: 15000 }); await cap('2-compte');
  const av = await etat(), dav = await p.textContent('#somTxt');
  await p.waitForFunction(() => __dbg.route().ar && document.getElementById('loading').hidden, null, { timeout: 120000 }); await cap('3-demi-tour');
  let e = await etat(); ok('en pédalant, la route se prolonge avec un seul rond-point en haut', e.ar && e.tours === 1 && Math.abs(e.L - 2 * L0) < 250 && e.base === L0, e);
  ok('on repart juste avant le demi-tour', Math.abs(e.s - L0) < 200, [e.s, L0]);
  await p.waitForFunction((L) => __dbg.bike.s > L + 40, L0, { timeout: 180000 }); await cap('4-rond-point'); await watts(60);
  await p.waitForFunction((L) => __dbg.bike.s > L + 200, L0, { timeout: 180000 }); await p.waitForTimeout(3000); await cap('5-descente'); e = await etat();
  const st = await p.evaluate(() => ({ g: __dbg.route().grade[Math.round(__dbg.bike.s / 5)], b: document.body.innerText }));
  ok('on descend', st.g < -0.01, st.g);
  ok('une seule sortie : points gardés, km sans saut, trace continue', e.n > av.n && e.m > av.m && e.m < av.m + (e.s - L0) + 200 && !e.recule && e.saut < 90, [av, e]);
  // copain resté dans la montée qui me voit redescendre, et l'inverse : même parcours pour le groupe
  // 3) retour au menu puis reprise, puis appli rouverte
  const act = (a) => p.evaluate((a) => document.querySelector(`#ctrls [data-act=${a}]`).click(), a);
  await act('menu'); await p.waitForTimeout(2500); await p.keyboard.press('Escape'); let q = await etat();
  ok('au menu : parcours d\'origine', !q.ar && q.L === L0, q); ok('la sortie est proposée à la reprise', await vis('sessBox'));
  const reprendre = async () => { await p.waitForSelector('#sessGo', { state: 'visible', timeout: 60000 }); await p.evaluate(() => document.getElementById('sessGo').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden, null, { timeout: 180000 }); await p.waitForTimeout(3000); };
  await reprendre(); let r = await etat(); ok('reprise pendant la descente, tous les points gardés', r.ar && r.s >= e.s - 5 && r.n >= e.n && r.m >= e.m, [e, r]);
  await act('menu'); await p.waitForTimeout(1500); await p.reload(); await pret(); await p.waitForTimeout(4000); await watts(60);
  await reprendre(); r = await etat(); ok('reprise après avoir rouvert l\'appli', r.ar && r.L > L0 * 1.9 && r.s >= e.s - 5 && r.n >= e.n, [e, r]);
  // 4) bas de la descente : fin normale, sans nouveau choix
  await p.evaluate(() => { __dbg.bike.s = __dbg.route().length - 30; }); await p.waitForFunction(() => !document.getElementById('finish').hidden, null, { timeout: 120000 });
  ok('en bas : fin de sortie, pas de nouveau demi-tour', !(await vis('somPanel')) && !(await vis('memBox'))); await cap('6-fin');
  await p.click('#again'); await p.waitForTimeout(1000); q = await etat(); ok('ensuite : parcours d\'origine, rien à reprendre', !q.ar && q.L === L0 && !(await vis('sessBox')), q);
  await b.close(); process.exit(ko ? 1 : 0);
})();
