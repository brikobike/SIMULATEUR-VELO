// Parcours du Nouvel An (Patrick, 2027-01-01) : proposé sur Rouler, 20,27 km de nuit par temps clair même si la météo est mauvaise, feu
// d'artifice tiré depuis la mer, message, rien de tout cela sur les autres parcours, plus proposé en février. OUT=dossier : captures.
const { chromium } = require('playwright'); const OUT = process.env.OUT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ouvrir = async (date, q = '', vp = { width: 480, height: 300 }) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await c.route(u => !/^(localhost|127\.)/.test(u.hostname) && /^http/.test(u.protocol), r => r.abort());
    await c.addInitScript((d) => { const o = new Date(d).getTime() - Date.now(), D = Date; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + o); } static now() { return D.now() + o; } }; for (const [k, v] of Object.entries({ 'simvelo:secu': '1', 'simvelo:noacct': '1', 'simvelo:ui': '{"quality":"basse"}', 'simvelo:tod': '{"tod":"noon","wx":"rain","sea":"auto"}' })) if (!localStorage.getItem(k)) localStorage.setItem(k, v); sessionStorage.setItem('simvelo:bvFait', '1'); }, date);
    const p = await c.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
    p.on('console', m => { if (m.type() === 'error' && /shader|WebGLProgram|refusé/i.test(m.text())) ok('dessin', false, m.text().slice(0, 300)); });
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion${q}`); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden && document.querySelector('#lib .librow')); return p;
  };
  const vu = (p, s) => p.evaluate(s => !!document.querySelector(s)?.getClientRects().length, s);
  const essais = [
    async () => {
      const p = await ouvrir('2027-01-02T12:00:00Z', '', OUT ? { width: 1280, height: 720 } : undefined);
      ok('proposé sur la page Rouler', await vu(p, '#naBan')); if (OUT) await p.screenshot({ path: OUT + '/rouler.png' });
      await p.click('#naGo'); await p.waitForFunction(() => __dbg.route().name.startsWith('Nouvel An'));
      const r = await p.evaluate(() => ({ km: __dbg.route().length / 1000, feu: __dbg.feu.on, h: __dbg.heure(), cur: localStorage.getItem('simvelo:cur'), nom: document.getElementById('rname').textContent, lib: [...document.querySelectorAll('#lib .libname')].map(e => e.textContent) }));
      ok('20,27 km', Math.abs(r.km - 20.27) < 0.02, r.km); ok('choisi et nommé', r.feu && r.cur === 'nouvelan' && /Nouvel An 2027/.test(r.nom), r);
      ok('nuit et beau temps (midi et pluie réglés)', r.h.alt < -40 || !r.h.alt || new Date(r.h.sim).getUTCHours() === 22, r.h); ok('pas de pluie', !r.h.ici.rain, r.h.ici);
      ok('bandeau retiré, parcours dans la liste', !await vu(p, '#naBan') && /Nouvel An/.test(r.lib[0]) && /Cap Corse \(parcours/.test(r.lib[1]), r.lib);
      if (OUT) { await p.click('.mnav [data-tab=parcours]'); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/parcours.png' }); }
      await p.evaluate(() => { const e = document.getElementById('startkm'); e.value = 13.1; document.getElementById('go').click(); }); await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden);
      await p.evaluate(() => { const f = __dbg.feu, n = Date.now() / 1000 % 86400; f.decale = Math.ceil(n / 45) * 45 + 23 - n; f.slot = null; });
      await p.waitForFunction(() => __dbg.feu.messages > 0 && __dbg.feu.txt.pts[0].visible && __dbg.feu.obus.some(o => o.vif));
      const f = await p.evaluate(() => { const F = __dbg.feu, T = __dbg.terrain(); return { mer: F.obus.filter(o => o.vif).every(o => T.sample(o.u.uDe.value.x, o.u.uDe.value.z).h < 0), nuit: window.__night, tirs: F.tirs }; });
      ok('fusées tirées depuis la mer', f.mer && f.tirs > 0, f); ok('il fait nuit en roulant', f.nuit > 0.95, f);
      await p.evaluate(() => __stopUi?.()); await p.context().close();
    },
    async () => {
      const p = await ouvrir('2027-01-02T12:00:00Z', '&parcours=nouvelan'); await p.waitForFunction(() => __dbg.route().name.startsWith('Nouvel An')); ok('lien à partager : parcours chargé, adresse nettoyée', !/parcours=/.test(p.url()), p.url());
      await p.reload(); await p.waitForFunction(() => __dbg.route()?.name.startsWith('Nouvel An')); ok('retrouvé à la réouverture', true);
      await p.waitForFunction(() => [...document.querySelectorAll('#lib .librow')].some(e => /parcours de départ/.test(e.textContent) && e.querySelector('button')));
      await p.evaluate(() => { const r = [...document.querySelectorAll('#lib .librow')].find(e => /parcours de départ/.test(e.textContent)); r.querySelector('button').click(); }); await p.waitForTimeout(1500);
      await p.evaluate(() => __dbg.ouvrirNA()); const a = await p.evaluate(() => __dbg.feu.on); ok('feu allumé sur ce parcours', a); await p.context().close();
    },
    async () => {
      const p = await ouvrir('2027-02-03T12:00:00Z'); const r = await p.evaluate(() => ({ feu: __dbg.feu.on, lib: document.getElementById('lib').textContent, km: __dbg.route().length / 1000, pluie: __dbg.heure().ici.rain }));
      ok('en février : plus proposé', !await vu(p, '#naBan') && !/Nouvel An/.test(r.lib), r); ok('Cap Corse habituel inchangé : pas de feu, réglages respectés', !r.feu && r.km > 185 && r.pluie > 0, r);
      await p.evaluate(() => localStorage.setItem('simvelo:cur', 'nouvelan')); await p.reload(); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden); await p.waitForTimeout(1500);
      ok('en février, s\'il était choisi : retour au Cap Corse', await p.evaluate(() => __dbg.route().length > 185000 && !__dbg.feu.on)); await p.context().close();
    },
  ];
  const file = async () => { while (essais.length) await essais.shift()(); }; await Promise.all([file(), file()]);
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
