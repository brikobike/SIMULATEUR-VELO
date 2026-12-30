// Message peint sur la route (demande de Patrick, 2026-12-29) : reçu, posé sur le goudron devant le cycliste, jamais sous ses yeux (pixels du mot comptés dans l'image), effacé après le passage,
// sur une banderole s'il n'y a que du gravier ; envoi depuis la sortie et depuis le café. Serveur simulé. CAPT=dossier : captures. LOT=route|bilan|decouvre|gravier|ordinateur|telephone|cafe : une partie seulement ; KM=3,30 : ces endroits seulement (lot decouvre).
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, D = process.env.CAPT;
const lot = (n) => !process.env.LOT || process.env.LOT === n;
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
      if (p === '/api/cafe/statut') { const d = S.depuis = JSON.parse(q.postData()).depuis; S.n = (S.n || 0) + 1; return J({ messages: S.messages.filter(m => m.id > d), trace_ok: true }); }
      if (p.startsWith('/api/cafe/fil/')) { if (q.method() !== 'GET') { S.posts.push([p.slice(14), JSON.parse(q.postData()).texte]); return J({ ok: true }); } return J({ seance, messages: [] }); }
      return J({ erreur: 'introuvable' }, 404);
    });
    await c.addInitScript(() => { try { localStorage.setItem('simvelo:jeton', 'J1'); localStorage.setItem('simvelo:voixAstuce', '3'); sessionStorage.setItem('simvelo:bvFait', '1'); } catch (e) {} Element.prototype.requestFullscreen = async () => {}; });
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); return { c, p, S };
  };
  const photo = async (p, n) => { if (D) await p.screenshot({ path: `${D}/${n}.png` }); };
  const partir = async (p, km, q = '') => {
    await p.goto(URL0 + '?reel&tod=noon&nocafe=1' + q); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 });
    await p.evaluate((km) => { sessionStorage.setItem('simvelo:resterIci', '1'); if (km) document.getElementById('startkm').value = km; document.getElementById('go').click(); }, km);
    await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 }); await p.waitForTimeout(2500);
  };
  const etat = (p) => p.evaluate(() => { const P = __dbg.peinture; return { s: __dbg.bike.s, attente: P.attente.length, L: P.posees.map(o => ({ s: o.s, L: o.L, half: o.half, txt: o.mot.txt, de: o.mot.de, peint: !!o.mesh })), ban: __dbg.banners.list.filter(o => o.mot).map(o => o.mot.txt), bulles: [...document.querySelectorAll('.cafemsg')].map(e => e.textContent) }; });
  // on avance de 15 m en 15 m jusqu'à ce que n mots soient peints
  const peints = (p, n) => p.evaluate(async (n) => { const P = __dbg.peinture; for (let k = 0; k < 160 && P.posees.filter(o => o.mesh).length < n; k++) { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); if (k > 10) __dbg.bike.s += 15; } }, n);
  // à chaque mot peint ou effacé : pixels de l'image qui changent selon qu'il est là ou non
  const surveille = (p) => p.evaluate(() => { const P = __dbg.peinture, R = __renderer, g = R.getContext(), note = window.__note = [];
    const lu = () => { R.render(__scene, __cam); const W = g.drawingBufferWidth, H = g.drawingBufferHeight, a = new Uint8Array(W * H * 4); g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, a); return a; };
    // la mer bouge entre deux images : on repeint le mot entier en rose vif et on compte les pixels roses
    const rose = new __THREE.MeshBasicMaterial({ color: 0xff00ff, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const compare = (o, quoi) => { const m = o.mesh, v = m.visible, M = m.material; m.visible = true; m.material = rose; const a = lu(); m.material = M; m.visible = v; let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] > 150 && a[i + 2] > 150 && a[i + 1] < 90) n++; note.push({ quoi, n, loin: Math.round(o.s - __dbg.bike.s) }); }; window.__compte = () => { const o = P.posees.find(o => o.mesh); if (!o) return -1; compare(o, 'x'); return note.pop().n; };
    const peint = P.peint.bind(P), efface = P.efface.bind(P);
    P.peint = (o, road) => { const ok = peint(o, road); if (ok) compare(o, 'peint'); return ok; }; P.efface = (o) => { if (o.mesh) compare(o, 'effacé'); efface(o); }; });
  if (lot('route')) { // réception pendant une sortie
    const { c, p, S } = await nouveau({ viewport: { width: 1280, height: 720 } });
    S.messages.push({ id: 1, de: 'Thierry', texte: '🖌️ Vieux message', moi: false });
    await partir(p, '3');
    for (let k = 0; k < 120 && !S.depuis; k++) await p.waitForTimeout(500);   // machine lente : premier échange avec le serveur terminé
    let e = await etat(p); ok('message d\'avant le départ : pas repeint', !e.L.length && !e.bulles.length, e);
    S.messages.push({ id: 2, de: 'Thierry', texte: '🖌️ Allez Patrick, encore un effort !', moi: false }, { id: 3, de: 'Marie', texte: 'On se retrouve en haut ?', moi: false }, { id: 4, de: 'Marie', texte: '🖌️ Quelle forme !', moi: false }, { id: 5, de: 'Marie', texte: '📣 Bravo', moi: false });
    await peints(p, 2); e = await etat(p); const [x, y] = e.L;
    ok('deux mots peints, dans l\'ordre, 30 caractères au plus', e.L.length === 2 && x.txt === 'Allez Patrick, encore un effor' && x.de === 'Thierry' && y.txt === 'Quelle forme !' && y.de === 'Marie' && x.peint && y.peint, e);
    ok('devant le cycliste, l\'un après l\'autre', x && x.s > e.s + 60 && x.s < e.s + 3000 && y.s >= x.s + x.L + 60, e);
    ok('la conversation reste en bulle, la banderole sur une banderole', e.bulles.length === 1 && /en haut/.test(e.bulles[0]) && e.ban.join() === 'Bravo', e);
    // la peinture touche la route : 6 mm au-dessus de la chaussée dessinée, sur toute sa surface, à l'endroit prévu
    const d = await p.evaluate(() => { const T = __THREE, R = __dbg.road(), out = []; for (const o of __dbg.peinture.posees) { const A = o.mesh.geometry.attributes.position, meshes = [...R.chunks.values()].flatMap(g => g.children.filter(m => R.mats.includes(m.material))), rc = new T.Raycaster(); let max = 0, n = 0;
      for (let i = 0; i + 2 < A.count; i += 3) { const v = new T.Vector3(); for (let k = 0; k < 3; k++) v.add(new T.Vector3().fromBufferAttribute(A, i + k)); v.divideScalar(3); rc.set(new T.Vector3(v.x, v.y + 1, v.z), new T.Vector3(0, -1, 0)); const h = rc.intersectObjects(meshes)[0]; n++; max = Math.max(max, h ? Math.abs(v.y - h.point.y - 0.006) : 9); } out.push({ n, max }); } return out; });
    ok('la peinture épouse la chaussée', d.length === 2 && d.every(q => q.n > 10 && q.max < 0.003), d);
    if (D) { // cycliste tenu à une distance donnée du mot
      await p.evaluate(() => { window.__mots = __dbg.peinture.posees.map(o => o.s); window.__tenu = setInterval(() => { if (window.__cible) __dbg.bike.s = window.__cible; }, 5); });
      for (const [i, r, n] of [[0, 9, '1-mot-long'], [1, 10, '2-mot-court']]) { await p.evaluate(([i, r]) => { window.__cible = __mots[i] - r; }, [i, r]); await p.waitForTimeout(8000); await photo(p, n); }
      await p.evaluate(() => clearInterval(window.__tenu));
    }
    await p.evaluate(() => { const o = __dbg.peinture.posees.at(-1); __dbg.bike.s = o.s + o.L + 400; }); await p.waitForTimeout(3000);
    e = await etat(p); ok('après le passage : effacé', !e.L.length, e);
    await p.evaluate(() => { __dbg.bike.s = __dbg.route().length - 100; __dbg.peinture.ecrit('Presque fini', 'Marie'); }); await p.waitForFunction(() => [...document.querySelectorAll('.cafemsg')].some(e => /Presque fini/.test(e.textContent)), null, { timeout: 8000 }).then(() => ok('tout près de l\'arrivée : affiché en bulle', true), () => ok('tout près de l\'arrivée : affiché en bulle', false));
    await c.close();
  }
  if (lot('bilan')) for (const [nom, o] of [['ordinateur', { viewport: { width: 1280, height: 720 } }], ['telephone', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }]]) {
    // 2026-12-30 (Patrick : « ne marquer que le message […] et à la fin de son parcours un récapitulatif avec le nom de celui qui a envoyé »)
    const { c, p, S } = await nouveau(o); await p.addInitScript(() => { if (!sessionStorage.getItem('fait')) { sessionStorage.setItem('fait', '1'); localStorage.removeItem('simvelo:sess'); } });
    const bilan = () => p.evaluate(() => { const f = document.getElementById('finMots'), r = f.getBoundingClientRect(); return { vu: !document.getElementById('finish').hidden && r.height > 0, large: f.scrollWidth <= f.clientWidth && r.left >= 0 && r.right <= innerWidth, L: [...f.querySelectorAll('li')].map(l => [...l.children].map(x => x.textContent).join(' | ')), html: f.querySelectorAll('img').length }; });
    const finir = () => p.evaluate(() => document.getElementById('stopYes').click());
    await partir(p, '3');
    for (let k = 0; k < 120 && !(S.n > 1); k++) await p.waitForTimeout(500);   // machine lente : premier échange avec le serveur terminé
    S.messages.push({ id: 2, de: 'Patrick', texte: '🖌️ Allez courage !', moi: false }, { id: 3, de: 'Marie', texte: 'On se retrouve en haut ?', moi: false }, { id: 4, de: 'Didier', texte: '📣 Mon propre mot', moi: true });
    await p.waitForFunction(() => [...document.querySelectorAll('.cafemsg')].some(e => /en haut/.test(e.textContent)), null, { timeout: 60000 });
    S.messages.push({ id: 5, de: 'Marie', texte: '📣 <img src=x> Quelle forme !', moi: false });
    await p.waitForFunction(() => __dbg.banners.list.filter(o => o.mot?.mat).length === 2, null, { timeout: 60000 }).catch(() => {});
    const rouge = await p.evaluate(() => { const o = __dbg.banners.list.find(o => o.mot?.mat && /forme/.test(o.mot.txt)); if (!o) return -1; const a = o.mot.mat.map.image.getContext('2d').getImageData(0, 26, 1024, 236).data; let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] > 150 && a[i + 1] < 90) n++; return n; });
    ok(nom + ' : sur la banderole, le message seul, pas de signature', rouge === 0, rouge);
    const attendu = ['Patrick | « Allez courage ! »', 'Marie | « <img src=x> Quelle forme ! »'];
    // sortie coupée puis reprise : la liste est gardée
    const sess = nom !== 'ordinateur' ? null : await p.evaluate(async () => { for (let k = 0, o; k < 160; k++) { dispatchEvent(new Event('pagehide')); o = JSON.parse(localStorage.getItem('simvelo:sess') || 'null'); if (o?.el > 31 || k === 159) return o; await new Promise(r => setTimeout(r, 500)); } });   // reprise proposée après 30 s de roulage
    if (nom === 'ordinateur') { ok('sortie en cours : encouragements gardés avec elle', sess?.mots?.length === 2, sess); S.messages.length = 0;
      await p.reload(); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden && !document.getElementById('sessBox').hidden, null, { timeout: 120000 }); await p.evaluate(() => document.getElementById('sessGo').click());
      await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 }); await p.waitForTimeout(1500); }
    await finir(); await p.waitForTimeout(600); let e = await bilan();
    ok(nom + ' : à la fin, chaque encouragement avec son auteur, dans l\'ordre (ni la conversation, ni les siens)', e.vu && e.large && !e.html && JSON.stringify(e.L) === JSON.stringify(attendu), e); await photo(p, '6-bilan-' + nom);
    if (nom === 'ordinateur') { S.messages.length = 0; await p.evaluate(() => { document.getElementById('again').click(); document.getElementById('go').click(); }); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 }); await p.waitForTimeout(1500);
      await finir(); await p.waitForTimeout(600); e = await bilan(); ok('sortie suivante sans encouragement : pas de récapitulatif', !e.vu && !e.L.length, e); }
    await c.close();
  }
  if (lot('decouvre')) { // le mot n'apparaît ni ne disparaît jamais sous les yeux : lacets, bord de mer, montée ; toutes les vues
    const { c, p } = await nouveau({ viewport: { width: 960, height: 540 } }); await partir(p, '3'); await surveille(p);
    for (const [km, vue] of [[3, 0], [30, 0], [120, 0], [170, 0], [178, 1], [60, 2], [172, 2], [90, 3]]) {
      if (process.env.KM && !process.env.KM.split(',').includes(String(km))) continue;
      const r = await p.evaluate(async ([km, vue]) => {
        const image = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), P = __dbg.peinture;
        for (let k = 0; k < 7 && document.getElementById('cam').textContent !== ['Poursuite', 'Vue cycliste', 'Drone', 'Vue de côté'][vue]; k++) document.querySelector('[data-act=cam]').click();
        __dbg.bike.s = km * 1000; for (let k = 0; k < 12; k++) await image(); __note.length = 0; P.ecrit('Allez Patrick !', 'Marie');
        let s0 = __dbg.bike.s, k = 0; for (; k < 200 && !P.posees.some(o => o.mesh); k++) { await image(); __dbg.bike.s += 6; }
        const o = P.posees[0]; if (!o) return { km, vue, rien: 1, s: __dbg.bike.s - s0 };
        const attendu = Math.round(o.s - s0); for (let i = 0; i < 6; i++) { __dbg.bike.s = o.s - 6; await image(); } const vu = __compte(); __dbg.bike.s = o.s + o.L + 40; for (let i = 0; i < 40 && P.posees.length; i++) { await image(); __dbg.bike.s += 20; }
        return { km, vue, attendu, vu, note: __note.slice(), reste: P.posees.length };
      }, [km, vue]);
      ok(`km ${km}, vue ${vue} : mot peint et effacé sans que l'image change`, !r.rien && (r.vu > 500 || vue > 2) && r.note[0]?.quoi === 'peint' && r.note.every(q => q.n <= 15), r); console.log('       ' + JSON.stringify(r));
    }
    await c.close();
  }
  if (lot('gravier')) { // que du gravier : sur une banderole
    const { c, p } = await nouveau({ viewport: { width: 1280, height: 720 } });
    await partir(p, '3', '&surf=1'); await p.evaluate(() => __dbg.peinture.ecrit('Allez !', 'Marie')); await p.waitForFunction(() => __dbg.banners.list.some(o => o.mot), null, { timeout: 90000 }).catch(() => {});
    const e = await etat(p); ok('sur le gravier : pas de peinture, une banderole', !e.L.length && e.ban.join() === 'Allez !', e); await c.close();
  }
  for (const [nom, o] of [['ordinateur', { viewport: { width: 1280, height: 720 } }], ['telephone', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }]]) { // envoi depuis la sortie
    if (!lot(nom)) continue;
    const { c, p, S } = await nouveau(o); await partir(p);
    await p.evaluate(() => { document.querySelector('#ctrls .more').click(); document.getElementById('banbtn').click(); });
    await p.waitForSelector('#voixBox input'); await p.fill('#voixBox input', 'x'.repeat(40)); await p.click('.motOu [data-sol="1"]');
    ok(nom + ' : 30 caractères au plus sur la route', (await p.inputValue('#voixBox input')).length === 30);
    await p.fill('#voixBox input', 'Belle montée !'); await p.waitForTimeout(300); await photo(p, '3-envoi-sortie-' + nom);
    const r = await p.evaluate(() => { const b = document.getElementById('voixBox').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, innerWidth, innerHeight]; });
    ok(nom + ' : cadre d\'envoi entier à l\'écran', r[0] >= 0 && r[1] >= 0 && r[2] <= r[4] && r[3] <= r[5], r);
    await p.click('#voixBtns .ok'); await p.waitForFunction(() => document.getElementById('voixBox').hidden);
    ok(nom + ' : envoyé au copain, avec la marque de la peinture', JSON.stringify(S.posts.slice(-1)) === '[["Thierry","🖌️ Belle montée !"]]', S.posts);
    await p.evaluate(() => document.getElementById('banbtn').click()); await p.waitForSelector('.motOu'); ok(nom + ' : choix gardé pour la fois suivante', await p.getAttribute('.motOu [data-sol="1"]', 'aria-pressed') === 'true');
    await c.close();
  }
  if (lot('cafe')) { // café du téléphone
    const { c, p, S } = await nouveau({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    await p.goto(URL0 + 'cafe.html'); await p.getByText('📍 Suivre').click(); await p.waitForTimeout(800); await p.locator('button.ban.sol').first().scrollIntoViewIfNeeded(); await photo(p, '4-cafe-boutons'); await p.locator('button.ban.sol').first().click(); await p.waitForTimeout(500);
    await p.locator('.bans button').nth(1).click(); await photo(p, '5-cafe-apercu');
    ok('café : aperçu dessiné sur la route', await p.evaluate(() => { const g = document.querySelector('.banvue').getContext('2d').getImageData(300, 100, 424, 440).data; let n = 0; for (let i = 0; i < g.length; i += 4) if (g[i] > 220) n++; return n > 3000; }));
    await p.locator('#sheetIn button.main.ride').click(); await p.waitForTimeout(500);
    ok('café : envoyé', JSON.stringify(S.posts) === '[["Thierry","🖌️ Courage, tu y es presque !"]]', S.posts); await c.close();
  }
  await b.close(); process.exit(ko);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
