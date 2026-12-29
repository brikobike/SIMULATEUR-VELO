// Menu à 5 pages (Patrick, 2026-12-26) : tout reste accessible, « Retour » ramène d'où l'on vient, rien ne déborde, noms entiers dans les 5 langues.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const TEL = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36' };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = async (o, q = '') => {
    const c = await b.newContext({ locale: 'fr-FR', ...o }); await c.route(/^https:\/\//, r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('simvelo:noacct', '1'); localStorage.setItem('simvelo:tab', 'ambiance'); sessionStorage.setItem('simvelo:bvFait', '1'); });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); p.on('dialog', d => d.accept());
    await p.goto(URL0 + q); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 }); await p.evaluate(() => { __renderer.render = () => {}; }); return p;   // image arrêtée : seul le menu est vérifié
  };
  const va = (p, s) => p.evaluate((x) => { const e = [...document.querySelectorAll(x)].find(e => e.getClientRects().length); if (e) e.click(); return !!e; }, s);
  const cur = (p) => p.evaluate(() => document.getElementById('menu').dataset.page);
  const vu = (p, s) => p.evaluate((x) => { const e = document.querySelector(x); return !!e && e.getClientRects().length > 0; }, s);
  const parcourir = async (nom, o) => {
    const p = await page(o); ok(nom + ' : ouverture sur « Rouler », bouton Rouler visible', await cur(p) === 'rouler' && await vu(p, '#go'));
    const vus = new Set(['rouler']), pb = [];
    const mesure = async (x) => { const d = await p.evaluate(() => [...document.querySelectorAll('#menu .card *')].filter(e => e.getClientRects().length && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map(e => e.id || e.className || e.tagName).slice(0, 3)); if (d.length) pb.push([x, d]); };
    await mesure('rouler');
    for (const m of ['rouler', 'parcours', 'ensemble', 'appareils', 'reglages']) {
      await va(p, `.mnav [data-tab=${m}]`); vus.add(m); if (await cur(p) !== m) pb.push('page ' + m); await mesure(m);
      if (m !== 'rouler' && await vu(p, '#go')) pb.push('Rouler visible sur ' + m);
      for (const s of await p.evaluate(() => [...document.querySelectorAll('section.tab:not([hidden]) [data-aller]')].filter(e => e.getClientRects().length).map(e => e.dataset.aller))) {
        if (!await p.evaluate((x) => !!document.querySelector(`section.tab[data-tab="${x}"]`), s)) { pb.push('lien mort ' + s); continue; }
        await va(p, `section.tab:not([hidden]) [data-aller=${s}]`); vus.add(s); await mesure(s); await p.waitForTimeout(60);
        if (await p.evaluate((x) => !!document.querySelector(`section.tab[data-tab="${x}"]`).dataset.parent, s)) { if (!await va(p, '#mRetour') || await cur(p) !== m) pb.push(`Retour depuis ${s} : ${await cur(p)}`); await p.waitForTimeout(60); } else await va(p, `.mnav [data-tab=${m}]`);
      }
    }
    const manque = (await p.evaluate(() => [...document.querySelectorAll('section.tab')].map(e => e.dataset.tab))).filter(x => !vus.has(x) && x !== 'compte' && x !== 'circuits');   // circuits : bouton montré par le serveur, voir circuits.cjs
    ok(nom + ' : toutes les pages accessibles, Retour juste, rien ne déborde', !pb.length && !manque.length, { pb, manque });
    const hors = await p.evaluate(() => [...document.querySelectorAll('#menu button, #menu input, #menu select, #menu textarea')].filter(e => !e.closest('section.tab,.mhead,.mnav,.mfoot')).map(e => e.id)); ok(nom + ' : aucun réglage perdu hors des pages', !hors.length, hors);
    ok(nom + ' : aucune erreur', !p.errs.length, p.errs); return p;
  };
  // 12.47 : ☕ a son propre bouton, visible depuis toutes les pages, et ouvre le café par-dessus le menu
  const cafe = async (p, nom) => { const v = await vu(p, '.mnav #cafeTab') && !await p.evaluate(() => document.querySelector('section.tab #cafeTab')); await va(p, '#cafeTab'); await p.waitForTimeout(800); ok(nom + ' : ☕ Café a son bouton dans la barre et ouvre le café', v && await vu(p, '#cafeVue iframe')); };
  const ordre = async (p, nom) => { const o = await p.evaluate(() => [...document.querySelectorAll('.mnav button')].filter(e => e.getClientRects().length && !e.matches('.navsos')).map(e => e.dataset.tab || e.id).join(' ')); ok(nom + ' : ordre des boutons voulu par Patrick', o === 'parcours appareils rouler ensemble cafeTab reglages', o); };
  // 12.52 : le bloc « Adresse du serveur » est parti ; une ancienne adresse gardée sur l'appareil ne sert plus
  const srv = async () => { const p = await page({ viewport: { width: 1366, height: 768 } }), u = []; p.on('request', r => { if (/\/api\//.test(r.url())) u.push(r.url()); });
    await p.evaluate(() => localStorage.setItem('simvelo:convSrv', 'https://ancien.exemple.fr')); await p.reload(); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 }); await p.waitForTimeout(1500);
    ok('serveur : champ retiré, ancienne adresse ignorée', u.length && u.every(x => x.startsWith('https://convertir.briko-bike.com/')) && !await p.evaluate(() => document.getElementById('convSrv')), u); await p.context().close(); };
  // 12.65 : les 4 applis de musique, boutons de même taille, noms entiers, chacun ouvre la sienne
  const musique = async (p, nom, pc) => { await va(p, '.mnav [data-tab=rouler]'); await va(p, '[data-aller=ambiance]'); const r = await p.evaluate((pc) => { const B = [...document.querySelectorAll('.mapp')], t = B.map(e => e.getBoundingClientRect()), u = []; if (pc) { const o = window.open; window.open = (x) => { u.push(x); }; B.forEach(e => e.click()); window.open = o; }
      return { n: B.length, larg: Math.max(...t.map(x => x.width)) - Math.min(...t.map(x => x.width)), haut: Math.max(...t.map(x => x.height)) - Math.min(...t.map(x => x.height)), coupes: B.filter(e => e.querySelector('b').scrollWidth > e.querySelector('.mt').clientWidth + 1).length, u: u.join(' ') }; }, pc);
    ok(nom + ' : 4 boutons musique égaux' + (pc ? ', chacun ouvre son appli' : ''), r.n === 4 && r.larg < 1 && r.haut < 1 && !r.coupes && (!pc || r.u === 'https://open.spotify.com https://www.deezer.com https://music.youtube.com https://music.apple.com'), r); };
  const tel = async () => {
    const p = await parcourir('téléphone', TEL);
    await va(p, '.mnav [data-tab=parcours]'); await va(p, '.msos'); const u = await vu(p, '#sosPanel') && await vu(p, '#sosGo'); await va(p, '#sosNo'); ok('téléphone : SOS ouvre l\'alerte (2 appuis)', u && !await vu(p, '#sosPanel'));
    await va(p, '.mnav [data-tab=reglages]'); await va(p, '[data-aller=urgence]'); const v = await cur(p); await p.goBack().catch(() => {}); await p.waitForTimeout(300);
    ok('téléphone : touche Retour du téléphone → page d\'avant', v === 'urgence' && await cur(p) === 'reglages', [v, await cur(p)]);
    await va(p, '.mnav [data-tab=parcours]'); const n0 = await p.textContent('#rname');
    await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-patrick.simvelo'); await p.waitForFunction((n) => document.getElementById('rname').textContent !== n, n0, { timeout: 90000 }); await p.waitForTimeout(1500);
    ok('téléphone : parcours ajouté → page de départ avec son nom', await cur(p) === 'rouler' && await vu(p, '#go'), await cur(p));
    await va(p, '#go'); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.evaluate(() => document.querySelector('.hint [data-act=menu]').click()); await p.waitForTimeout(500);
    ok('téléphone : départ puis menu → page de départ', await cur(p) === 'rouler' && await vu(p, '#go') && !p.errs.length, p.errs); await musique(p, 'téléphone', false); await ordre(p, 'téléphone'); await cafe(p, 'téléphone'); await p.context().close();
  };
  const pc = async () => { const p = await parcourir('ordinateur', { viewport: { width: 1366, height: 768 } });
    ok('ordinateur : barre à gauche avec Urgence', await p.evaluate(() => { const r = document.querySelector('.mnav').getBoundingClientRect(); return r.left === 0 && r.width < 260 && r.height > 700; }) && await vu(p, '.mnav .navsos')); const cp = await p.evaluate(() => { const e = document.getElementById('cafeSt'); e.textContent = '12'; e.hidden = false; return [...document.querySelectorAll('.mnav span')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent); }); ok('ordinateur : noms entiers dans la barre', !cp.length, cp); await musique(p, 'ordinateur', true); await ordre(p, 'ordinateur'); await cafe(p, 'ordinateur'); await p.context().close();
    const q = await page({ viewport: { width: 1366, height: 768 } }, '?tab=entrainement'); ok('lien direct ?tab=', await cur(q) === 'entrainement' && await vu(q, '#prog')); await q.context().close(); };
  const langues = async () => { for (const l of ['fr-FR', 'en-GB', 'de-DE', 'it-IT', 'es-ES']) { const p = await page({ ...TEL, locale: l }); for (const L of [320, 360, 412]) { await p.setViewportSize({ width: L, height: 740 });
    const r = await p.evaluate(() => ({ bord: document.querySelector('.mnav').scrollWidth > innerWidth, coupes: [...document.querySelectorAll('.mnav span')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), t: document.getElementById('mTitre').textContent }));
    const fr = l === 'fr-FR' ? [] : await p.evaluate(() => { const F = /\b(Retour|Séance|Matériel|Réglages|Changer|Autres|Mon |Mes |Tenue|Poids|Aide|Rejoindre|savoir)\b/; return [...document.querySelectorAll('#menu .mhead,#menu .mrow b,#menu .mrow small,#menu .mnav,#menu summary,#menu h2,#menu .mroute small,#menu .mroute button')].map(e => e.textContent.trim()).filter(x => F.test(x)); });
    ok(`noms entiers et traduits : ${l}, ${L} px`, !r.coupes.length && !r.bord && !fr.length, { r, fr }); } await p.context().close(); } };
  await Promise.all([tel(), pc(), langues(), srv()]); await b.close(); process.exit(ko ? 1 : 0);
})();
