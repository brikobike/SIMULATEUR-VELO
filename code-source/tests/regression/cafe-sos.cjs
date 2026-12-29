// Café (Patrick : « le bouton urgence reste au milieu, on ne peut plus le déplacer ») : SOS déplaçable au doigt, place retenue,
// un appui ouvre toujours l'alerte, glisser le bouton ne change pas d'onglet ; titre du café entier sur téléphone.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, OUT = process.env.OUT || '/tmp';
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko = 1; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch();
  const ctx = async (w, h, dsf = 1) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: dsf, locale: 'fr-FR', userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36' });
    await c.addInitScript(() => localStorage.setItem('simvelo:jeton', 'J1'));
    await c.route('https://convertir.briko-bike.com/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json',
      body: JSON.stringify(/cafe\/direct/.test(r.request().url()) ? { pseudo: 'Essai', copains: [], demandes: [], envoyees: [], bloques: [], comptoir: 0, ma_seance: { en_cours: true, ici: false, plateforme: 'pc', parcours: 'BikingMan 555 Maroc 2027 - tronçon 3/11', km: 24.7, km_total: 47, watts: 150, vitesse: 4.1, messages: [] } } : {}) }));
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e)));
    await p.goto(URL0 + 'cafe.html'); await p.waitForSelector('#csos', { state: 'visible' }); await p.waitForTimeout(800); return p;
  };
  const r = (p) => p.evaluate(() => { const q = (s) => { const x = document.querySelector(s).getBoundingClientRect(); return { x: x.left, y: x.top, r: x.right, b: x.bottom }; }; return { s: q('#csos'), nav: q('#nav'), h: q('header'), onglet: document.querySelector('#nav .on')?.dataset.v, alerte: !document.getElementById('csosP').hidden }; });
  const glisse = async (p, x, y) => {   // vrai doigt (événements tactiles du navigateur)
    const cdp = await p.context().newCDPSession(p), a = (await r(p)).s, X = (a.x + a.r) / 2, Y = (a.y + a.b) / 2, T = (type, u, v) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: u, y: v }] });
    await T('touchStart', X, Y); for (let i = 1; i <= 10; i++) await T('touchMove', X + (x - X) * i / 10, Y + (y - Y) * i / 10); await T('touchEnd'); await p.waitForTimeout(300);
  };
  const p = await ctx(411, 800, 2); let e = await r(p);
  ok('au départ : en bas à droite, au-dessus des onglets', e.s.b <= e.nav.y && e.s.b > e.nav.y - 40 && e.s.r > 380, e);
  await p.screenshot({ path: `${OUT}/cafe-sos-1.png` });
  const o = e.onglet; await glisse(p, 60, 300); e = await r(p);
  ok('glissé au doigt : le bouton suit', Math.abs((e.s.x + e.s.r) / 2 - 60) < 3 && Math.abs((e.s.y + e.s.b) / 2 - 300) < 3, e);
  ok('glissé : ni alerte ouverte, ni changement d\'onglet', !e.alerte && e.onglet === o, e);
  await p.screenshot({ path: `${OUT}/cafe-sos-2.png` });
  await p.waitForTimeout(6000); let f = await r(p); ok('place gardée après les mises à jour', f.s.x === e.s.x && f.s.y === e.s.y, f);
  await p.reload(); await p.waitForSelector('#csos', { state: 'visible' }); await p.waitForTimeout(800); f = await r(p);
  ok('place retenue à la réouverture', Math.abs(f.s.x - e.s.x) < 2 && Math.abs(f.s.y - e.s.y) < 2, f);
  await p.tap('#csos'); ok('un appui ouvre l\'alerte', (await r(p)).alerte); await p.tap('#csosNon');
  await glisse(p, 405, 795); f = await r(p); ok('jamais sur les onglets du bas ni hors de l\'écran', f.s.b <= f.nav.y && f.s.r <= 411, f);
  await glisse(p, 5, 5); f = await r(p); ok('jamais sur le bouton « ← Menu »', f.s.y >= f.h.b && f.s.x >= 0, f);
  ok('aucune erreur JavaScript', !p.errs.length, p.errs); await p.context().close();
  for (const w of [320, 360, 381, 393, 411, 430, 480, 560]) {
    const q = await ctx(w, 800); await q.evaluate(() => document.fonts.ready);
    const t = await q.evaluate(() => { const g = document.createRange(); g.selectNodeContents(document.querySelector('header h1').lastChild); return g.getBoundingClientRect().right; });
    ok(`titre entier, écran de ${w}`, t <= w - 4, t); await q.context().close();
  }
  await b.close(); process.exit(ko);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
