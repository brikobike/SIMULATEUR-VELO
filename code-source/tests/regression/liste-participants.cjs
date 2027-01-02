// Liste des participants à droite (Patrick, 2027-01-02) : nom, W/kg et écart de chacun, sa propre ligne en clair, rien de recouvert (bandeau, carte, SOS, boutons),
// W/kg reçus des autres, watts seuls pour une ancienne version. LOT=pc|telephone|paysage ; CAPT=dossier : captures. Serveur simulé.
const { chromium } = require('playwright');
const D = process.env.CAPT, LOT = process.env.LOT; let ko = 0;
const ok = (n, v, d = '') => { if (!v) ko = 1; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const P = [['Marco', 'it', 140, 231, 2, 3.1], ['Emma', 'be', 90, 187, 3, 3.4], ['Luc', 'fr', -18, 204, 4, null], ['Sofia', 'es', -240, 150, 1, 2.6], ['Jonas de la Montagne', 'de', 700, 262, 5, 3.7], ['Chloé', 'fr', -1400, 171, 6, 2.9], ['Tim', 'ch', 1900, 248, 2, 3.3]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([['pc', 1280, 720, false], ['telephone', 390, 780, true], ['paysage', 780, 360, true]].filter(f => !LOT || f[0] === LOT).map(async ([nom, width, height, mob]) => {
    const envois = []; let s0 = 0, n = 7;
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: D ? 2 : 1, isMobile: mob, hasTouch: mob, locale: 'fr-FR' });
    await c.route('https://convertir.briko-bike.com/**', (route) => {
      const r = route.request(), p = new URL(r.url()).pathname, J = (o, st = 200) => route.fulfill({ status: st, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(o) });
      if (p === '/api/sante') return J({ ok: true, version: '1.24.0' });
      if (p.startsWith('/api/groupe/')) { const q = JSON.parse(r.postData()); if (q.m) { envois.push(q.m); s0 = q.m.s; } return J({ intervalle: 1000, pairs: Object.fromEntries(P.slice(0, n).map(([nm, y, d, w, j, g], i) => ['aaaa' + i, { age: 0, m: { s: s0 + d, v: 7, p: w, c: 88, h: 0, j, x: i % 2 ? 'f' : 'm', z: 0, n: nm, y, ...(g ? { g } : {}) } }])) }); }
      return J({ erreur: 'introuvable' }, 404);
    });
    // ancienne place choisie à gauche : oubliée une fois
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (sessionStorage.getItem('pret')) return; sessionStorage.setItem('pret', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); for (const [k, v] of Object.entries({ 'simvelo:noacct': '1', 'simvelo:secu': '1', 'simvelo:name': 'Patrick', 'simvelo:pays': 'fr', 'simvelo:ftp': '250', 'simvelo:panels': JSON.stringify({ v: 2, port: { group: { x: .05, y: .5, w: 0 } }, land: { group: { x: .05, y: .5, w: 0 } } }) })) localStorage.setItem(k, v); });
    const p = await c.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => ok(nom + ' : erreur', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon`); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden);
    await p.evaluate(() => { const m = document.getElementById('mass'); m.value = '70'; m.dispatchEvent(new Event('change')); document.getElementById('mpGroup').value = 'essai'; document.getElementById('mpJoin').click(); });
    for (let i = 0; i < 100 && !envois.length; i++) await p.waitForTimeout(300);
    await p.evaluate(() => { document.getElementById('startkm').value = '3'; document.getElementById('go').click(); document.getElementById('grpStart').hidden || document.querySelector('#grpStartBtns .sessno').click(); });
    await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.evaluate(() => { __dbg.src.power = 210; }); await p.addStyleTag({ content: '#toast{display:none!important}' });
    await p.waitForFunction(() => document.querySelectorAll('#mplist .mpb>div').length >= 3); await p.waitForTimeout(7000);
    const lire = () => p.evaluate(() => { const g = document.getElementById('mplist'), G = g.getBoundingClientRect(), vu = (e) => e && e.getClientRects().length > 0 ? e.innerText.replace(/\s+/g, ' ').trim() : '';
      const pb = ['#bdo', '.meter', '.stats', '.mapbox', '#sos', '#ctrls', '#hud .bottom', '#wk'].filter(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return r.width && r.left < G.right - 1 && r.right > G.left + 1 && r.top < G.bottom - 1 && r.bottom > G.top + 1; });
      if (G.right > innerWidth || G.left < innerWidth / 2 - 50 || G.top < 0 || G.bottom > innerHeight) pb.push('place ' + JSON.stringify(G));
      const m = g.querySelector('.mpb'), me = g.querySelector('.me');
      return { pb, h: m.scrollHeight - m.clientHeight, sc: m.scrollTop, moi: !!me && getComputedStyle(me).backgroundColor, L: [...m.children].map(d => [d.firstChild.textContent, vu(d.querySelector('.mpk')), vu(d.querySelector('.mpw')), vu(d.querySelector('.mpd')), d.lastChild.getBoundingClientRect().right <= G.right + 1]) }; });
    const cap = async (x) => { if (D) await p.screenshot({ path: `${D}/${nom}-${x}.png` }); };
    let e = await lire(); const de = (q) => e.L.find(l => l[0] === q) || [];
    ok(nom + ' : à droite, rien de recouvert', !e.pb.length, e.pb); ok(nom + ' : repliée, soi et les plus proches, sans défiler', e.L.length >= 3 && e.L.length <= 5 && de('Patrick').length && e.h <= 1, e);
    ok(nom + ' : W/kg envoyés aux autres, sans le poids', envois.at(-1).g === Math.round(envois.at(-1).p / 70 * 10) / 10 && !JSON.stringify(envois.at(-1)).includes('kg'), envois.at(-1));
    ok(nom + ' : W/kg de chacun', /^3,1 ?W\/kg$/.test(de('Marco')[1] || de('Emma')[1]?.replace('3,4', '3,1')) && /W\/kg$/.test(de('Patrick')[1]), e.L);
    ok(nom + ' : ancienne version, watts seuls', !de('Luc').length || de('Luc')[1] === '' && de('Luc')[2] === '204 W', de('Luc'));
    ok(nom + ' : sa ligne en clair, rien ne dépasse', e.moi === 'rgba(255, 255, 255, 0.93)' && e.L.every(l => l[4]), e); await cap('participants');
    await p.evaluate(() => document.querySelector('#mplist .mph').click()); await p.waitForTimeout(2500); e = await lire();
    ok(nom + ' : un appui déroule tout le monde, toujours rien de recouvert', e.L.length === 8 && !e.pb.length, e); await cap('tous');
    ok(nom + ' : classés par position', e.L.map(l => l[0]).join() === 'Tim,Jonas de la Montagne,Marco,Emma,Patrick,Luc,Sofia,Chloé', e.L);
    if (e.h > 5) { await p.evaluate(() => { document.querySelector('#mplist .mpb').scrollTop = 30; }); await p.waitForTimeout(2500); ok(nom + ' : défilement gardé', (await lire()).sc >= Math.min(30, e.h) - 2); }
    await p.evaluate(() => document.querySelector('#mplist .mph').click()); n = 2; await p.waitForFunction(() => document.querySelectorAll('#mplist .mpb>div').length === 3).catch(() => {}); await p.waitForTimeout(1200); e = await lire();
    ok(nom + ' : à trois', e.L.length === 3 && !e.pb.length, e); await cap('trois');
    await p.evaluate(() => { const s = document.getElementById('hudStyle'); s.value = 'classique'; s.dispatchEvent(new Event('change')); }); n = 7; await p.waitForTimeout(4000); e = await lire();
    ok(nom + ' : avec les compteurs habituels', !e.pb.length, e); await cap('classique'); await c.close();
  }));
  await b.close(); process.exit(ko);
})();
