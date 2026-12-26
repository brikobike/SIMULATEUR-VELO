// Essai de la page piste.html (serveur local sur dist, voir PORT) : épreuves complètes en temps accéléré, chrono, menus, téléphone.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const url = `http://localhost:${process.env.PORT || 8770}/piste.html?q=basse`, S = process.env.CAPTURES;
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto(url); await p.waitForFunction(() => window.__piste, null, { timeout: 60000 }); await p.evaluate(() => __piste.arret());
  for (const [id, w, tours] of [['200', 400, 0], ['km', 450, 4], ['poursuite', 350, 16], ['heure', 250, 150]]) {
    const r = await p.evaluate(([id, w]) => {
      const P = __piste; document.querySelectorAll('.ep')[['libre', '200', 'km', 'poursuite', 'keirin', 'heure'].indexOf(id)].click(); document.getElementById('go').click();
      const dep = P.etat; let n = 0; while (P.etat !== 'fin' && n++ < 200000) { P.clavier.power = P.etat === 'depart' ? 0 : w; P.pas(0.05); } P.hud(); P.pas(0.05);
      return { dep, f: P.chrono.fini, tours: P.chrono.tours.length, chr: document.getElementById('chr').textContent, ecart: document.getElementById('ecart').textContent };
    }, [id, w]);
    dit('épreuve ' + id, r.f && r.tours >= tours && r.dep === (id === '200' ? 'roule' : 'depart'), JSON.stringify(r));
    await p.waitForSelector('#fin:not([hidden])', { timeout: 8000 });
    if (S) { await p.evaluate(() => { __piste.vue(0); __piste.pas(0.02); __piste.rendre(); }); await p.screenshot({ path: `${S}/fin-${id}.png` }); }
    await p.click('#retour');
  }
  // un vrai coureur comme adversaire : nom affiché, arrivée à son temps officiel, écart dans le résultat
  for (const [id, i, choix, nom, T, w] of [['km', 2, 'derache', 'Tom Derache', 60.779, 400], ['200', 1, 'derache-ici', 'Tom Derache', 9.543, 400], ['poursuite', 3, 'knight', 'Josie Knight', 259.461, 350]]) {
    await p.evaluate((i) => document.querySelectorAll('.ep')[i].click(), i); await p.selectOption('#advT', choix); const info = await p.textContent('#advInfo'); if (S && id === 'km') { await p.evaluate(() => { document.getElementById('menu').scrollTop = 420; }); await p.waitForTimeout(300); await p.screenshot({ path: `${S}/adv-menu.png` }); }
    const r = await p.evaluate(([w]) => { const P = __piste; document.getElementById('go').click(); let a = null, n = 0; const nom = document.getElementById('advNom').textContent; while (P.etat !== 'fin' && n++ < 200000) { P.clavier.power = P.etat === 'depart' ? 0 : w; P.pas(0.02); if (a == null && / a fini/.test(document.getElementById('msg').textContent)) a = P.chrono.temps; } P.hud(); P.pas(0.02); return { a, nom, lig: document.getElementById('finL').textContent, ec: document.getElementById('ecart').textContent }; }, [w]);
    dit(`adversaire ${nom} (${id})`, info.includes(nom) && Math.abs(r.a - T) < 0.05 && nom.endsWith(r.nom) && r.lig.includes(nom) && /retard/.test(r.lig), JSON.stringify(r)); await p.waitForSelector('#fin:not([hidden])', { timeout: 8000 }); await p.click('#retour');
  }
  // keirin : peloton, derny, classement ; et caméra pendant la course
  { await p.evaluate(() => document.querySelectorAll('.ep')[4].click()); await p.selectOption('#niv', 'confirme');
    const r = await p.evaluate(() => { const P = __piste; document.getElementById('go').click(); let n = 0, place0 = P.K.place0, sorti = 0; while (P.etat !== 'fin' && n++ < 20000) { P.clavier.power = P.etat === 'depart' ? 0 : P.K.derny.la ? 260 : 700; if (P.K.bloque === 1 && !P.K.derny.la && P.phys.cible < 2) P.phys.cible += 0.9; if (!P.K.derny.la && !sorti) sorti = P.phys.D; P.pas(0.05); } return { place0, sorti, titre: document.getElementById('finT').textContent, lig: [...document.querySelectorAll('#finL dt')].slice(0, 6).map(x => x.textContent) }; });
    dit('keirin', r.lig.length === 6 && r.lig.some(x => /Toi/.test(x)) && r.lig.some(x => /Tom Derache/.test(x)) && r.sorti > 700 && r.sorti < 760 && /Victoire|sur 6/.test(r.titre), JSON.stringify(r)); await p.waitForSelector('#fin:not([hidden])', { timeout: 8000 }); if (S) await p.screenshot({ path: `${S}/kei-fin.png` }); await p.click('#retour'); dit('peloton caché au menu', await p.evaluate(() => !__piste.K));
    if (S) for (const [n, d, v] of [['kei-derny', 420, 0], ['kei-cote', 470, 2], ['kei-face', 700, 4], ['kei-sprint', 1300, 0]]) { await p.evaluate(([d, v]) => { const P = __piste; document.getElementById('go').click(); P.vue(v); let n = 0; while (P.phys.D < d && n++ < 20000) { P.clavier.power = P.etat === 'depart' ? 0 : P.K.derny.la ? 260 : 420; P.pas(0.05); } P.hud(); P.pas(0.02); P.rendre(); }, [d, v]); await p.screenshot({ path: `${S}/${n}.png` }); await p.click('#stop'); await p.click('#retour'); }
    console.log('       rendu :', await p.evaluate(() => { const P = __piste; document.getElementById('go').click(); P.rendre(); const i = P.renderer.info.render, r = i.calls + ' dessins, ' + i.triangles + ' triangles'; document.getElementById('stop').click(); document.getElementById('retour').click(); return r; }));
  }
  if (S) for (const [n, i, choix, t, v] of [['adv-200', 1, 'derache-ici', 0.6, 0], ['adv-km', 2, 'derache', 9, 3], ['adv-elan', 1, 'gros', -3, 0]]) { await p.evaluate((i) => document.querySelectorAll('.ep')[i].click(), i); await p.selectOption('#advT', choix); await p.evaluate(([t, v]) => { const P = __piste; document.getElementById('go').click(); P.vue(v); let n = 0; while (n++ < 90000 && !(t < 0 ? P.phys.D > 500 : P.chrono.t0 != null && P.chrono.temps > t && P.etat === 'roule')) { P.clavier.power = P.etat === 'depart' ? 0 : 500; P.pas(0.02); } P.hud(); P.pas(0.02); P.rendre(); }, [t, v]); await p.screenshot({ path: `${S}/${n}.png` }); await p.click('#stop'); await p.click('#retour'); }
  dit('records gardés', await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('simvelo:pisteRecords'))).length === 5));
  dit("la dernière sortie sur route n'est pas touchée", await p.evaluate(async () => { const l = await indexedDB.databases(); return !l.some(d => d.name === 'simvelo-ride') && !localStorage.getItem('simvelo:ride'); }));
  // 12.06 : vrai vélo de piste, ni prolongateurs ni roue avant qui touche le cadre, mains plus basses que la selle
  { const r = await p.evaluate(() => { const u = __piste.moi.userData, a = u.aeroW(); u.setAero(true); for (let i = 0; i < 60; i++) u.animate(0.05, 12, 95, 0, 250); return { avant: a, aero: u.aeroW(), jeu: u.cadre.jeuRoue, selle: u.cadre.selle, cintre: u.cadre.cintre, velo: u.velo }; });
    dit('vélo de piste : pas de prolongateurs, cintre sous la selle, roue dégagée', r.velo === 'piste' && r.avant === 0 && r.aero === 0 && r.jeu > 0.008 && r.selle - r.cintre > 0.03, JSON.stringify(r)); }
  // caméra : photo et vidéo pendant la séance, plusieurs parties à la suite, liste à la fin
  { const v = await b.newPage({ viewport: { width: 640, height: 360 } }); v.on('pageerror', e => dit('erreur JavaScript', false, String(e))); await v.addInitScript(() => { const s = setTimeout; window.setTimeout = (f, t, ...a) => s(f, t === 600000 ? 2500 : t, ...a); localStorage.setItem('simvelo:piste', JSON.stringify({ filmer: true, ep: 'libre' })); });
    await v.goto(url); await v.waitForFunction(() => window.__piste, null, { timeout: 60000 }); await v.waitForTimeout(500); await v.click('#go'); await v.waitForTimeout(6500); await v.click('#photo'); await v.waitForTimeout(1500); const film = await v.textContent('#film'); await v.click('#stop'); await v.waitForFunction(() => __piste.enveloppe.liste.filter(c => c.kind === 'video').length >= 2, null, { timeout: 8000 }).catch(() => {});
    await v.waitForTimeout(800); const r = await v.evaluate(async () => ({ l: __piste.enveloppe.liste.map(c => [c.kind, c.blob.size, c.type]), vues: document.querySelectorAll('#capG>*').length, film: !!__piste.captures.rec, vu: !document.getElementById('caps').hidden, db: (await __piste.captures.list(0, Date.now())).length }));
    dit('caméra : photo et vidéo en plusieurs parties', /Arrêter 0:[01]\d/.test(film) && r.l.filter(c => c[0] === 'video' && c[1] > 5000).length >= 2 && r.l.some(c => c[0] === 'photo' && c[1] > 5000) && r.vues === r.l.length && r.db === r.l.length && r.vu && !r.film, film + ' ' + JSON.stringify(r));
    if (S) { await v.evaluate(() => { document.getElementById('fin').scrollTop = 1e4; }); await v.screenshot({ path: `${S}/cam-fin.png` }); const u = await v.evaluate(async () => { const c = __piste.enveloppe.liste.find(c => c.kind === 'photo'); return new Promise(k => { const r = new FileReader(); r.onload = () => k(r.result.split(',')[1]); r.readAsDataURL(c.blob); }); }); require('fs').writeFileSync(`${S}/cam-photo.jpg`, Buffer.from(u, 'base64')); } await v.close(); }
  // page fermée aux autres utilisateurs
  const c = await b.newContext(), q = await c.newPage(); await q.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await q.goto(url); await q.waitForTimeout(800); dit('fermée si on n\'est pas administrateur', await q.evaluate(() => !window.__piste && document.getElementById('chargement').textContent.includes('essai')));
  // téléphone : rien ne dépasse ni ne se chevauche
  for (const [n, w, h] of [['portrait', 390, 844], ['petit portrait', 360, 740], ['paysage', 844, 390], ['petit paysage', 667, 375], ['ordinateur', 1366, 768], ['petit ordinateur', 1024, 700]]) {
    const m = await b.newPage({ viewport: { width: w, height: h }, locale: 'fr-FR', hasTouch: true }); await m.goto(url); await m.waitForFunction(() => window.__piste, null, { timeout: 60000 });
    const r = await m.evaluate(() => { const P = __piste; P.arret(); P.reg.ep = 'poursuite'; P.lancer(); for (let i = 0; i < 1300; i++) { P.clavier.power = 300; P.pas(0.05); } P.hud(); P.pas(0.02); P.rendre();
      // tous les capteurs reliés, valeurs longues, détails ouverts
      const $ = (i) => document.getElementById(i); for (const [i, t] of [['hr', '188'], ['cad', '112'], ['pui', '1250'], ['chr', '12:41,6'], ['tourN', '16 / 16'], ['ecart', '−229,4 m']]) $(i).textContent = t; $('hrB').hidden = $('cadB').hidden = false; $('zone').hidden = false; $('zone').textContent = 'Z6';
      const ecran = innerWidth * innerHeight, L = ['.hg', '.hc', '.hd', '.haut', '#photo', '#film', '#mic', '#cam', '#stop'], aire = L.reduce((a, s) => { const x = document.querySelector(s).getBoundingClientRect(); return a + x.width * x.height; }, 0) / ecran; $('det').click();
      const R = ['.hg', '.hc', '.hd', '.haut', '#simu', '#photo', '#film', '#mic', '#cam', '#stop'].map(s => [s, document.querySelector(s).getBoundingClientRect()]), pb = [];
      R.forEach(([a, x], i) => { if (x.left < 0 || x.top < 0 || x.right > innerWidth + 1 || x.bottom > innerHeight + 1) pb.push(a + ' sort'); R.slice(i + 1).forEach(([c, y]) => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) pb.push(a + ' sur ' + c); }); }); if (aire > 0.2) pb.push('compteurs trop gros : ' + Math.round(aire * 100) + ' %'); return pb; });
    dit('écran ' + n, !r.length, r.join(', ')); if (S) await m.screenshot({ path: `${S}/tel-${n}.png` }); await m.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
