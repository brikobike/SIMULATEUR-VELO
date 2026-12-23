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
      const P = __piste; document.querySelectorAll('.ep')[['libre', '200', 'km', 'poursuite', 'heure'].indexOf(id)].click(); document.getElementById('go').click();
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
  if (S) for (const [n, i, choix, t, v] of [['adv-200', 1, 'derache-ici', 0.6, 0], ['adv-km', 2, 'derache', 9, 3], ['adv-elan', 1, 'gros', -3, 0]]) { await p.evaluate((i) => document.querySelectorAll('.ep')[i].click(), i); await p.selectOption('#advT', choix); await p.evaluate(([t, v]) => { const P = __piste; document.getElementById('go').click(); P.vue(v); let n = 0; while (n++ < 90000 && !(t < 0 ? P.phys.D > 500 : P.chrono.t0 != null && P.chrono.temps > t && P.etat === 'roule')) { P.clavier.power = P.etat === 'depart' ? 0 : 500; P.pas(0.02); } P.hud(); P.pas(0.02); P.rendre(); }, [t, v]); await p.screenshot({ path: `${S}/${n}.png` }); await p.click('#stop'); await p.click('#retour'); }
  dit('records gardés', await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('simvelo:pisteRecords'))).length === 4));
  dit("la dernière sortie sur route n'est pas touchée", await p.evaluate(async () => { const l = await indexedDB.databases(); return !l.some(d => d.name === 'simvelo-ride') && !localStorage.getItem('simvelo:ride'); }));
  // page fermée aux autres utilisateurs
  const c = await b.newContext(), q = await c.newPage(); await q.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await q.goto(url); await q.waitForTimeout(800); dit('fermée si on n\'est pas administrateur', await q.evaluate(() => !window.__piste && document.getElementById('chargement').textContent.includes('essai')));
  // téléphone : rien ne dépasse ni ne se chevauche
  for (const [n, w, h] of [['portrait', 390, 844], ['petit portrait', 360, 740], ['paysage', 844, 390], ['petit paysage', 667, 375], ['ordinateur', 1366, 768], ['petit ordinateur', 1024, 700]]) {
    const m = await b.newPage({ viewport: { width: w, height: h }, locale: 'fr-FR', hasTouch: true }); await m.goto(url); await m.waitForFunction(() => window.__piste, null, { timeout: 60000 });
    const r = await m.evaluate(() => { const P = __piste; P.arret(); P.reg.ep = 'poursuite'; P.lancer(); for (let i = 0; i < 1300; i++) { P.clavier.power = 300; P.pas(0.05); } P.hud(); P.pas(0.02); P.rendre();
      // tous les capteurs reliés, valeurs longues, détails ouverts
      const $ = (i) => document.getElementById(i); for (const [i, t] of [['hr', '188'], ['cad', '112'], ['pui', '1250'], ['chr', '12:41,6'], ['tourN', '16 / 16'], ['ecart', '−229,4 m']]) $(i).textContent = t; $('hrB').hidden = $('cadB').hidden = false; $('zone').hidden = false; $('zone').textContent = 'Z6';
      const ecran = innerWidth * innerHeight, L = ['.hg', '.hc', '.hd', '.haut', '#mic', '#cam', '#stop'], aire = L.reduce((a, s) => { const x = document.querySelector(s).getBoundingClientRect(); return a + x.width * x.height; }, 0) / ecran; $('det').click();
      const R = ['.hg', '.hc', '.hd', '.haut', '#simu', '#mic', '#cam', '#stop'].map(s => [s, document.querySelector(s).getBoundingClientRect()]), pb = [];
      R.forEach(([a, x], i) => { if (x.left < 0 || x.top < 0 || x.right > innerWidth + 1 || x.bottom > innerHeight + 1) pb.push(a + ' sort'); R.slice(i + 1).forEach(([c, y]) => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) pb.push(a + ' sur ' + c); }); }); if (aire > 0.2) pb.push('compteurs trop gros : ' + Math.round(aire * 100) + ' %'); return pb; });
    dit('écran ' + n, !r.length, r.join(', ')); if (S) await m.screenshot({ path: `${S}/tel-${n}.png` }); await m.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
