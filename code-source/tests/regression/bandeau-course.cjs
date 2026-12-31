// Annonce de course (Patrick, 2026-12-31) : bandeau vif dès l'ouverture (page des appareils) puis sur Rouler ; « Voir » ouvre les courses
// (il ne faisait rien jusqu'à la 13.52). Course inventée, aucun appel au vrai serveur. LOT=pc,tel,petit,sans. OUT=dossier : captures.
const { chromium } = require('playwright');
const T = { pc: { viewport: { width: 1280, height: 720 } }, tel: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, petit: { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }, sans: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };
const OUT = process.env.OUT; let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
const vu = (p, s) => p.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, s);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all((process.env.LOT || 'pc,tel,petit,sans').split(',').map(async (m) => {
    const now = Date.now() / 1000, course = { id: 'exemple', titre: 'Grand Prix du Cap Corse (exemple)', depart: now + 3 * 86400, limite_min: 240, distance: 25000, d0: 0, d1: 25000, denivele: 320, parcours: 'Cap Corse', pack: 'corse', etat: 'prevue', inscrits: 12, texte: '' };
    const c = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: OUT ? 2 : 1, ...T[m] });
    await c.addInitScript(() => { Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => { throw new Error('x'); } }, configurable: true }); for (const [k, v] of Object.entries({ 'simvelo:secu': '1', 'simvelo:noacct': '1', 'simvelo:ui': '{"quality":"basse"}' })) localStorage.setItem(k, v); });
    let lu = false;
    await c.route(/convertir\.briko-bike\.com/, r => {
      const u = new URL(r.request().url()).pathname, j = o => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: o });
      if (u === '/api/sante') return j({ ok: true, version: '1.20.1' });
      if (u === '/api/courses') { lu = true; return j({ maintenant: now, courses: m === 'sans' ? [] : [course], finies: [], mes_inscriptions: [] }); }
      if (u === '/api/raids') return j({ maintenant: now, raids: [], miens: {} });
      return r.abort();
    });
    const p = await c.newPage(); p.on('pageerror', e => ok(m + ' : erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/`); await p.waitForFunction(() => window.__bienvenue?.etape === 2, null, { timeout: 120000 });
    if (m === 'sans') { for (let i = 0; i < 60 && !lu; i++) await p.waitForTimeout(500); await p.waitForTimeout(800); ok('sans course : aucun bandeau', lu && !await vu(p, '#bvBan')); }
    else {
      await p.waitForFunction(() => !document.getElementById('crsBan').hidden, null, { timeout: 60000 });
      ok(m + ' : annonce visible dès l\'ouverture', await vu(p, '#bvBan'));
      ok(m + ' : page des appareils sans défilement', await p.evaluate(() => { const e = document.getElementById('bienvenue'); return e.scrollHeight - e.clientHeight <= 1; }));
      if (OUT) await p.screenshot({ path: `${OUT}/${m}-ouverture.png` });
    }
    if (m === 'pc') { await p.click('#bvBan [data-ban]'); ok('« Voir » à l\'ouverture : liste des courses', await p.evaluate(() => document.getElementById('menu').dataset.page === 'courses' && !window.__bienvenue.ouvert)); await p.click('.mnav [data-tab=rouler]'); }
    else await p.click('#bvPasser');
    if (m === 'sans') ok('sans course : rien sur Rouler', !await vu(p, '#crsBan'));
    else { ok(m + ' : annonce sur Rouler', await vu(p, '#crsBan')); if (OUT) await p.screenshot({ path: `${OUT}/${m}-rouler.png` }); await p.click('#crsBan [data-ban]'); ok(m + ' : « Voir » sur Rouler', await p.evaluate(() => document.getElementById('menu').dataset.page === 'courses')); }
    await c.close();
  }));
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
