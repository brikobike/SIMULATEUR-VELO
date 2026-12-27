// 12.73 (Patrick : « bandeau à adapter à la taille de l'écran, automatique ») : téléphones étroits et texte agrandi dans les réglages d'Android.
// L'appli Android multiplie alors les tailles écrites en px : imité ici en réécrivant la feuille de style. CAPT=dossier : captures.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
  const D = process.env.CAPT, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const cas = [[360, 740, 1.3], [384, 744, 1], [320, 640, 1], [344, 800, 1.5], [412, 860, 2], [740, 360, 1.3]];
  const un = async ([width, height, z]) => {
    const nom = `${width}x${height} texte ${z * 100} %`, c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: D ? 2 : 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); });
    const p = await c.newPage(); p.setDefaultTimeout(150000); p.on('pageerror', e => ok(nom + ' : erreur', false, String(e)));
    await p.route(u => u.pathname === '/', async r => { const q = await r.fetch(), h = (await q.text()).replace(/(font-size:(?:calc\()?|font:)([\d.]+)px/g, (_, a, n) => a + n * z + 'px'); await r.fulfill({ response: q, body: h }); });
    await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden);
    await p.evaluate(() => { document.querySelector('.mnav [data-tab=rouler]').click(); document.getElementById('rname').textContent = 'Mittagsradfahrt'; });
    const menu = await p.evaluate(() => { const pb = [...document.querySelectorAll('#menu .mnav span')].filter(e => e.offsetWidth && e.scrollWidth > e.clientWidth).map(e => e.textContent), N = document.querySelector('#menu .mnav');
      if (N.scrollWidth > N.clientWidth) pb.push('déborde'); const r = document.createRange(); r.selectNodeContents(document.getElementById('rname')); if (new Set([...r.getClientRects()].map(q => Math.round(q.top))).size > 1) pb.push('nom du parcours coupé'); return pb; });
    ok(nom + ' : menu lisible en entier', !menu.length, menu);
    if (D) await p.screenshot({ path: `${D}/txt-${width}-${z}-menu.png` });
    await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden && document.querySelector('#bdo b').textContent); await p.waitForTimeout(3000);
    if (D) { await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.screenshot({ path: `${D}/txt-${width}-${z}.png` }); }
    const pb = await p.evaluate(() => {
      const B = document.getElementById('bdo'), L = [], R = (e) => e.getBoundingClientRect(), lu = (quoi) => {
        const r = R(B), d = R(B.querySelector('.bdr')), cx = d.left + d.width / 2; if (r.left < 0 || r.right > innerWidth) L.push(quoi + ' sort de l’écran');
        for (const x of B.querySelectorAll('button')) { if (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1) L.push(`${quoi} ${x.textContent} coupé ${[x.scrollWidth, x.clientWidth, x.scrollHeight, x.clientHeight]}`);
          if (x.closest('.bda')) for (const e of [x.firstChild, x.querySelector('i')]) { const q = R(e), g = q.left < cx; if (!q.width) continue; if (g ? q.right > d.left + 1 : q.left < d.right - 1) L.push(`${quoi} ${e.textContent} touche le rond`); } }
        for (const s of ['.bda:nth-of-type(1)>div', '.bda:nth-of-type(3)>div']) { const [a, c] = B.querySelector(s).children; if (R(a.firstChild).right > R(c.firstChild).left) L.push(quoi + ' petites valeurs collées'); } };
      lu('départ'); ['1:04:25', '102,4', '1250', '188', '104', '−12,5', '102,4', '1250'].forEach((v, i) => { const x = B.querySelector(`button[data-i="${i}"]`); x.firstChild.textContent = v; x.classList.toggle('long', v.length > 5); x.classList.toggle('moyen', v.length === 4 || v.length === 5); }); lu('grands nombres'); return L; });
    ok(nom + ' : bandeau entier, rien de coupé ni sur le rond', !pb.length, pb);
    const rangs = await p.evaluate(() => new Set([...document.querySelectorAll('#ctrls button')].filter(e => e.offsetWidth).map(e => Math.round(e.getBoundingClientRect().top))).size);
    ok(nom + ' : boutons sur deux rangées au plus', rangs <= 2, rangs);
    await c.close();
  };
  const file = [...cas]; await Promise.all([0, 1, 2].map(async () => { while (file.length) await un(file.shift()); }));
  await b.close(); process.exit(ko ? 1 : 0);
})();
