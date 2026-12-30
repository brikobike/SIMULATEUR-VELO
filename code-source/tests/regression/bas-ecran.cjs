// 11.65 (Patrick : « une superposition des menus du bas ») : le graphique est collé en bas sur téléphone en portrait et ne recouvre
// jamais les boutons, même avec d'anciennes places retenues, un écran qui change de hauteur ou une fenêtre lâchée sur l'autre.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 360, height: 558 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  // places relevées sur la capture de Patrick (tout avait été figé par la 11.03)
  await c.addInitScript((s) => {
    Element.prototype.requestFullscreen = () => Promise.resolve();
    if (!localStorage.getItem('essai')) { localStorage.setItem('essai', '1'); localStorage.setItem('simvelo:panels', s); }
  }, JSON.stringify({ port: { meter: { x: .02, y: .014, w: 0 }, stats: { x: .645, y: .014, w: 0 }, map: { x: .715, y: .217, w: 0 }, btns: { x: .017, y: .675, w: 0 }, profile: { x: .043, y: .775, w: .957 } } }));
  const p = await c.newPage(); let ko = 0;
  p.on('pageerror', e => { console.log('ERR', String(e)); ko++; });
  await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(5000);
  await p.evaluate(() => document.getElementById('go').click());
  // 13.17 : les cyclistes virtuels se préparent pendant le chargement (quelques secondes sans carte graphique) : attendre le vrai départ, puis même délai qu'avant
  await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 60000 }); await p.waitForTimeout(2000);
  const check = async (nom, colle) => {
    const r = await p.evaluate(() => {
      const f = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      return { A: f('#ctrls'), B: f('#hud .bottom'), w: innerWidth, h: innerHeight };
    });
    const { A, B } = r, touche = !(A.r <= B.l || A.l >= B.r || A.b <= B.t || A.t >= B.b);
    const dehors = [A, B].some(R => R.l < -1 || R.t < -1 || R.r > r.w + 1 || R.b > r.h + 1);
    const ok = !touche && !dehors && (!colle || Math.abs(B.b - r.h) < 1);
    if (!ok) ko++;
    console.log((ok ? 'OK     ' : 'ÉCHEC  ') + nom, `boutons ${A.t | 0}-${A.b | 0}, graphique ${B.t | 0}-${B.b | 0} sur ${r.h}`);
    return r;
  };
  const size = async (width, height) => { await p.setViewportSize({ width, height }); await p.waitForTimeout(700); };
  const drag = async (sel, dy) => {
    const r = await p.locator(sel).boundingBox(), x = r.x + r.width / 2, y = r.y + (dy < 0 ? 16 : 3), s = Math.sign(dy);
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + 12 * s); await p.mouse.move(x, y + dy); await p.mouse.up(); await p.waitForTimeout(400);
  };
  await check('places de Patrick', true);
  for (const [w, h] of [[320, 568], [412, 915]]) { await size(w, h); await check(`portrait ${w}x${h}`, true); }
  for (const [w, h] of [[700, 900], [740, 340], [1280, 720]]) { await size(w, h); await check(`${w}x${h}`); }
  await size(360, 640);
  await drag('#hud .bottom', -70); const m = await check('graphique remonté sur les boutons');
  if (m.B.b > 620) { ko++; console.log('ÉCHEC  le graphique ne se déplace plus'); }
  await size(360, 558); await check('puis écran moins haut');
  await p.evaluate(() => document.getElementById('flReset').click()); await p.waitForTimeout(400); await check('fenêtres remises', true);
  await drag('#ctrls', 60); await check('boutons lâchés sur le graphique', true);
  await b.close(); process.exit(ko ? 1 : 0);
})();
