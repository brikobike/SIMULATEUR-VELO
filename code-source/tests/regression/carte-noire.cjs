// Grande carte et graphique noirs sur iPad, puis sortie perdue (deux utilisateurs, 2026-12-28).
// 1) mémoire graphique reprise : les toiles déjà créées ne se dessinent plus → la carte doit revenir sur des toiles neuves ;
// 2) aucune toile possible : la carte se referme, la sortie continue ; 3) nouveau départ : la sortie d'avant reste récupérable.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&sea=summer&p=250&q=basse&test=20`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, locale: 'fr-FR', userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Safari/604.1' });
  await c.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.resolve();
    // toile morte : ses dessins ne laissent aucune trace, comme sur l'iPad ; __mortes = toutes celles créées jusqu'ici, __aucune = les prochaines aussi
    const vues = new Set(), mortes = new WeakSet(), P = CanvasRenderingContext2D.prototype, gc = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (k, ...a) { const g = gc.call(this, k, ...a); if (k === '2d' && g) { vues.add(this); if (window.__aucune) mortes.add(this); } return g; };
    for (const k of ['fillRect', 'drawImage', 'fill', 'stroke', 'fillText', 'putImageData']) { const f = P[k]; P[k] = function (...a) { if (!mortes.has(this.canvas)) return f.apply(this, a); }; }
    window.__tuer = () => { for (const v of vues) if (/^rmap/.test(v.id)) { mortes.add(v); gc.call(v, '2d').clearRect(0, 0, 1e5, 1e5); } };
  });
  const p = await c.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForFunction(() => window.__ready && !document.getElementById('hud').hidden, null, { timeout: 180000 });
  const carte = () => p.evaluate(() => document.querySelector('#hud .mapbox').click());
  const ferme = () => p.evaluate(() => document.getElementById('rmapClose').click());
  // part de points dessinés (capture d'écran : la toile elle-même est protégée par les images de la carte)
  const peinte = async (id) => { const s = await p.locator('#' + id).screenshot(D ? { path: `${D}/${id}-${Date.now()}.png` } : {}); return p.evaluate(async (u) => { const im = new Image(); im.src = u; await im.decode(); const v = document.createElement('canvas'); v.width = im.width; v.height = im.height; const g = v.getContext('2d'); g.drawImage(im, 0, 0); const q = g.getImageData(0, 0, v.width, v.height).data; let n = 0; for (let i = 0; i < q.length; i += 4) if (q[i] > 150) n++; return n; }, 'data:image/png;base64,' + s.toString('base64')); };
  const vue = async () => [await peinte('rmapCv'), await peinte('rmapPcv')];
  await carte(); await p.waitForSelector('#rmapCv'); await p.waitForTimeout(1500); const a = await vue(); ok('carte et graphique dessinés', a[0] > 300 && a[1] > 300, a);
  await ferme(); await p.waitForTimeout(500); await p.evaluate(() => __tuer()); await carte(); await p.waitForTimeout(1500);
  let v = await vue(); ok('toiles perdues, carte rouverte : dessinée', v[0] > 300 && v[1] > 300, v);
  await p.evaluate(() => { __tuer(); const x = __renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 800); }); await p.waitForTimeout(6000);
  v = await vue(); ok('mémoire reprise pendant que la carte est ouverte : redessinée', v[0] > 300 && v[1] > 300, v);
  await ferme(); await p.waitForTimeout(500);
  const s0 = await p.evaluate(() => { window.__aucune = true; return __dbg.bike.s; }); await carte(); await p.waitForTimeout(4000);
  const e = await p.evaluate(() => { window.__aucune = false; return { carte: document.getElementById('rmap').hidden, s: __dbg.bike.s, hud: !document.getElementById('hud').hidden }; });
  ok('aucune toile possible : carte refermée, la sortie continue', e.carte && e.hud && e.s > s0, [s0, e]);
  // sortie de plus de 2 min, puis nouveau départ sans passer par « Reprendre »
  const lire = () => p.evaluate(() => new Promise((res) => { const r = indexedDB.open('simvelo-ride', 1); r.onsuccess = () => { const S = r.result.transaction('ride').objectStore('ride'), o = {}; S.openCursor().onsuccess = (x) => { const u = x.target.result; if (!u) { r.result.close(); return res(o); } o[u.key[0] === 'a' ? 'a' : u.key] = { n: u.value.n, t: u.value.flat[0] }; u.continue(); }; }; }));
  await p.waitForFunction(() => __dbg.rec.pts.length >= 130, null, { timeout: 400000 });
  await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); const x1 = await lire();
  const menu = async () => { await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(2000); await p.keyboard.press('Escape'); return lire(); };
  const go = () => p.evaluate(() => document.getElementById('go').click());
  // « Rouler » au même endroit : la sortie continue (utilisateur sur iPad, 26 km perdus)
  await go(); await p.waitForFunction((n) => !document.getElementById('hud').hidden && __dbg.rec.pts.length > n + 5, x1.last.n, { timeout: 60000 }).catch(() => {}); const xr = await menu();
  ok('retour au menu puis « Rouler » : la même sortie continue', xr.last.t === x1.last.t && xr.last.n > x1.last.n && !xr.a, [x1, xr]);
  Object.assign(x1, xr);
  // départ ailleurs : nouvelle sortie
  await p.evaluate(() => { document.getElementById('startkm').value = 5; }); await go(); await p.waitForFunction(() => !document.getElementById('hud').hidden && __dbg.rec.pts.length > 5 && __dbg.rec.pts.length < 60, null, { timeout: 180000 }).catch(() => {});
  const x2 = await menu();
  ok('nouveau départ : la sortie d\'avant est rangée à côté', x1.last.n >= 130 && x2.a?.n === x1.last.n && x2.a.t === x1.last.t && x2.last.t !== x1.last.t, [x1, x2]);
  await p.goto(URL0.replace('&test=20', '')); await p.waitForFunction(() => !document.getElementById('precBox').hidden, null, { timeout: 90000 }).catch(() => {}); await p.evaluate(() => { document.getElementById('precBox').open = true; });
  if (D) { await p.waitForTimeout(1500); await p.screenshot({ path: D + '/sorties-precedentes.png' }); }
  await p.evaluate(() => document.querySelector('#precList button').click()); await p.waitForTimeout(2000);
  const x3 = await lire(), txt = await p.textContent('#ridetxt'); ok('sortie précédente remise en place d\'un appui', x3.last.t === x1.last.t && x3.last.n === x1.last.n && /km/.test(txt), [x3, txt]);
  await b.close(); process.exit(ko ? 1 : 0);
})();
