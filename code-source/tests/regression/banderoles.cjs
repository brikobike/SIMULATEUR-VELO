// Encouragements écrits sur les banderoles (demande de Patrick, 2026-12-26) : reçus sur une banderole et non en bulle, les autres messages
// restent en bulles ; envoi depuis la sortie et depuis le café. Serveur simulé. CAPT=dossier : captures.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko = 1; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const seance = { en_cours: true, plateforme: 'pc', parcours: 'Cap Corse', km: 12.4, km_total: 200, watts: 182, kmh: 27.3, fc: 141, depuis_min: 34, il_y_a_s: 4, debut: 5, dplus: 210, pente: 3.2 };
  const nouveau = async (o) => {
    const c = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: D ? 2 : 1, ...o }), S = { posts: [], messages: [], copains: [{ pseudo: 'Thierry', seance }] };
    await c.route(/^https:\/\//, (r) => {
      const q = r.request(), p = decodeURIComponent(new URL(q.url()).pathname), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (!q.url().includes('convertir.briko-bike.com')) return r.abort();
      const J = (x, s = 200) => r.fulfill({ status: s, headers: H, contentType: 'application/json', body: JSON.stringify(x) });
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
      if (p === '/api/cafe/direct') return J({ pseudo: 'Patrick', copains: S.copains, demandes: [], envoyees: [], bloques: [], mes_sorties: [], comptoir: 0, ma_seance: null });
      if (p === '/api/cafe/statut') { const d = S.depuis = JSON.parse(q.postData()).depuis; return J({ messages: S.messages.filter(m => m.id > d), trace_ok: true }); }
      if (p.startsWith('/api/cafe/fil/')) { if (q.method() !== 'GET') { S.posts.push([p.slice(14), JSON.parse(q.postData()).texte]); return J({ ok: true }); } return J({ seance, messages: [] }); }
      return J({ erreur: 'introuvable' }, 404);
    });
    await c.addInitScript(() => { try { localStorage.setItem('simvelo:jeton', 'J1'); localStorage.setItem('simvelo:voixAstuce', '3'); sessionStorage.setItem('simvelo:bvFait', '1'); } catch (e) {} Element.prototype.requestFullscreen = async () => {}; });
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); return { c, p, S };
  };
  const photo = async (p, n) => { if (D) await p.screenshot({ path: `${D}/${n}.png` }); };
  { // réception pendant une sortie
    const { c, p, S } = await nouveau({ viewport: { width: 1280, height: 720 } });
    S.messages.push({ id: 1, de: 'Thierry', texte: '📣 Vieux message', moi: false });
    await p.goto(URL0 + '?reel&tod=noon&nocafe=1'); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 });
    await p.evaluate(() => { document.getElementById('startkm').value = '3'; document.getElementById('go').click(); });
    await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 });
    await p.waitForTimeout(2500);
    for (let k = 0; k < 120 && !S.depuis; k++) await p.waitForTimeout(500);   // machine lente : premier échange avec le serveur terminé
    const mots = () => p.evaluate(() => ({ s: __dbg.bike.s, L: __dbg.banners.list.filter(o => o.mot).map(o => ({ s: o.s, txt: o.mot.txt, de: o.mot.de, dessine: !!o.mot.mat })), autres: __dbg.banners.list.filter(o => !o.mot).length, dessinees: __dbg.banners.group.children.length, bulles: [...document.querySelectorAll('.cafemsg')].map(e => e.textContent) }));
    let e = await mots(); ok('décor naturel : aucune banderole au départ ni sur le parcours (13.07)', !e.autres && !e.dessinees, e); ok('message d\'avant le départ : pas remis sur une banderole', !e.L.length && !e.bulles.length, e);
    S.messages.push({ id: 2, de: 'Thierry', texte: '📣 Allez Patrick, encore un effort !', moi: false }, { id: 3, de: 'Thierry', texte: 'On se retrouve en haut ?', moi: false }, { id: 4, de: 'Marie', texte: '📣 Quelle forme !', moi: false });
    await p.waitForFunction(() => __dbg.banners.list.filter(o => o.mot?.mat).length === 2, null, { timeout: 60000 }).catch(() => {});
    e = await mots(); const [x, y] = e.L;
    ok('deux encouragements sur deux banderoles, dans l\'ordre', e.L.length === 2 && x.txt === 'Allez Patrick, encore un effort !' && x.de === 'Thierry' && y.txt === 'Quelle forme !' && y.de === 'Marie' && x.dessine && y.dessine, e);
    ok('devant le cycliste, à moins de 450 m', x && x.s > e.s + 30 && x.s < e.s + 450 && y.s >= x.s + 60, e);
    ok('la conversation reste en bulle, l\'encouragement non', e.bulles.length === 1 && /en haut/.test(e.bulles[0]), e);
    await p.evaluate(() => { window.__cible = __dbg.banners.list.find(o => o.mot).s; __dbg.bike.s = window.__cible - 26; });
    await p.waitForTimeout(D ? 9000 : 1500); await p.evaluate(() => { __dbg.bike.s = window.__cible - 22; }); await p.waitForTimeout(700); await photo(p, '1-arche');
    await p.evaluate(() => { __dbg.bike.s = Math.max(...__dbg.banners.list.filter(o => o.mot).map(o => o.s), window.__cible) + 130; }); await p.waitForTimeout(1500);
    e = await mots(); ok('après le passage : plus aucune banderole', !e.L.length && !e.autres && !e.dessinees, e);
    await p.evaluate(() => { const s = __dbg.bike.s; __dbg.banners.setRace(s + 60, s + 900); }); await p.waitForTimeout(D ? 6000 : 1500); await photo(p, '2-course');
    e = await mots(); ok('course : seulement DÉPART et ARRIVÉE', e.autres === 2 && e.dessinees === 2, e); await p.evaluate(() => __dbg.banners.setRace(null)); await p.waitForTimeout(1500);
    e = await mots(); ok('après la course : arches retirées', !e.autres && !e.dessinees, e);
    // fin du parcours : plus de place, le mot n'est pas perdu
    await p.evaluate(() => { __dbg.bike.s = __dbg.route().length - 100; __dbg.banners.encourage('Presque fini', 'Marie'); }); await p.waitForFunction(() => [...document.querySelectorAll('.cafemsg')].some(e => /Presque fini/.test(e.textContent)), null, { timeout: 5000 }).then(() => ok('tout près de l\'arrivée : affiché en bulle', true), () => ok('tout près de l\'arrivée : affiché en bulle', false));
    await c.close();
  }
  for (const [nom, o] of [['ordinateur', { viewport: { width: 1280, height: 720 } }], ['telephone', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }]]) { // envoi depuis la sortie
    const { c, p, S } = await nouveau(o);
    await p.goto(URL0 + '?reel&tod=noon&nocafe=1'); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 });
    await p.evaluate(() => { sessionStorage.setItem('simvelo:resterIci', '1'); document.getElementById('go').click(); }); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 });
    await p.evaluate(() => { document.querySelector('#ctrls .more').click(); document.getElementById('banbtn').click(); });
    await p.waitForSelector('#voixBox input'); await p.waitForTimeout(300); await photo(p, '3-envoi-sortie-' + nom);
    const r = await p.evaluate(() => { const b = document.getElementById('voixBox').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, innerWidth, innerHeight]; });
    ok(nom + ' : cadre d\'envoi entier à l\'écran', r[0] >= 0 && r[1] >= 0 && r[2] <= r[4] && r[3] <= r[5], r);
    await p.fill('#voixBox input', 'x'.repeat(60)); ok(nom + ' : 40 caractères au plus', (await p.inputValue('#voixBox input')).length === 40);
    await p.fill('#voixBox input', 'Belle montée !'); await p.click('#voixBtns .ok'); await p.waitForFunction(() => document.getElementById('voixBox').hidden);
    ok(nom + ' : envoyé au copain, avec la marque des banderoles', JSON.stringify(S.posts.slice(-1)) === '[["Thierry","📣 Belle montée !"]]', S.posts);
    S.copains = []; await p.evaluate(() => document.getElementById('banbtn').click()); await p.waitForFunction(() => /ne roule en ce moment/.test(document.getElementById('voixTxt').textContent)).then(() => ok(nom + ' : personne ne roule, c\'est dit', true));
    await c.close();
  }
  { // café du téléphone
    const { c, p, S } = await nouveau({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    await p.goto(URL0 + 'cafe.html'); await p.getByText('📍 Suivre').click(); await p.waitForTimeout(800); await p.locator('button.ban').first().click(); await p.waitForTimeout(500);
    await p.locator('.bans button').nth(1).click(); await photo(p, '4-cafe');
    ok('café : aperçu dessiné', await p.evaluate(() => { const g = document.querySelector('.banvue').getContext('2d').getImageData(0, 40, 1024, 200).data; let n = 0; for (let i = 0; i < g.length; i += 4) if (g[i] < 60) n++; return n > 3000; }));
    await p.locator('#sheetIn button.main.ride').click(); await p.waitForTimeout(500);
    ok('café : envoyé', JSON.stringify(S.posts) === '[["Thierry","📣 Courage, tu y es presque !"]]', S.posts); await c.close();
  }
  await b.close(); process.exit(ko);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
