// 12.54 (Patrick) : la case « Afficher le bouton SOS » (Réglages > Contacts d'urgence) masque SOS dans le menu, pendant la sortie et dans le café ; l'alerte reste dans Contacts d'urgence.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const vu = (p, s) => p.evaluate((x) => { const e = document.querySelector(x); return !!e && e.getClientRects().length > 0; }, s);
  const va = (p, s) => p.evaluate((x) => { const e = [...document.querySelectorAll(x)].find(e => e.getClientRects().length); if (e) e.click(); return !!e; }, s);
  const photo = async (p, n) => { if (D) await p.screenshot({ path: `${D}/${n}.png` }); };
  const essai = async (nom, o, sel) => {
    const c = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: D ? 2 : 1, ...o });
    await c.route(/^https:\/\//, r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); Element.prototype.requestFullscreen = () => Promise.resolve(); });
    const p = await c.newPage(); p.on('pageerror', e => ok(nom + ' : erreur', false, String(e))); p.on('dialog', d => d.accept());
    const pret = () => p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 });
    const rouler = async () => { await va(p, '.mnav [data-tab=rouler]'); await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(3000); };
    await p.goto(URL0 + '?tod=noon'); await pret(); await va(p, '.mnav [data-tab=reglages]'); await photo(p, nom + '-0-reglages'); await va(p, 'section.tab [data-aller=urgence]');
    ok(nom + ' : case dans Contacts d\'urgence, cochée au départ, SOS dans le menu', await p.isChecked('#sosBtn') && await vu(p, sel)); await photo(p, nom + '-1-urgence-coche');
    await p.click('#sosBtn'); await p.waitForTimeout(300);
    ok(nom + ' : décochée, SOS retiré du menu', !await vu(p, sel)); await photo(p, nom + '-2-urgence-decoche');
    await p.reload(); await pret(); ok(nom + ' : choix retenu', !await p.isChecked('#sosBtn') && !await vu(p, sel));
    await va(p, '.mnav [data-tab=reglages]'); await va(p, 'section.tab [data-aller=urgence]');
    ok(nom + ' : page Urgence, onglet Réglages allumé', await p.evaluate(() => document.querySelector('.mnav button.on')?.dataset.tab) === 'reglages');
    await va(p, '#sosOuvrir'); ok(nom + " : alerte toujours possible depuis Contacts d'urgence", await vu(p, '#sosPanel') && await vu(p, '#sosNo')); await va(p, '#sosNo');
    await rouler(); ok(nom + ' : pas de SOS pendant la sortie', !await vu(p, '#sos') && await vu(p, '#hud')); await photo(p, nom + '-3-sortie-sans');
    await p.evaluate(() => document.querySelector('#hud .mapbox').click()); await p.waitForFunction(() => window.__rideMap?.state(), null, { timeout: 60000 });
    ok(nom + ' : pas de SOS sur la grande carte', !await vu(p, '#sos') && await vu(p, '#rmapWrap')); await p.keyboard.press('Escape');
    await p.evaluate(() => { const e = document.getElementById('sosBtn'); e.checked = true; e.dispatchEvent(new Event('change')); });
    ok(nom + ' : recochée, SOS revient dans la sortie', await vu(p, '#sos')); await c.close();
  };
  // café : sortie en cours sur le PC du compte, vue du téléphone (réponse du serveur simulée)
  const cafe = async () => {
    for (const [ui, attendu] of [['{}', true], ['{"sosBtn":false}', false], ['{"sosBtn":true}', true]]) {
      const c = await b.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36' });
      await c.addInitScript((u) => { localStorage.setItem('simvelo:ui', u); localStorage.setItem('simvelo:jeton', 'essai'); }, ui);
      await c.route(/^https:\/\//, r => /\/direct/.test(r.request().url())
        ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ pseudo: 'Essai', copains: [], demandes: [], comptoir: 0, ma_seance: { en_cours: true, ici: false, km: 3, parcours: 'Essai' } }) })
        : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '{}' }));
      const p = await c.newPage(); await p.goto(URL0 + 'cafe.html'); await p.waitForTimeout(3500);
      ok(`café, réglage ${ui} : SOS ${attendu ? 'affiché' : 'masqué'}`, await vu(p, '#csos') === attendu, await p.evaluate(() => document.body.innerText.slice(0, 200))); await c.close();
    }
  };
  await essai('telephone', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }, '.msos');
  await essai('ordinateur', { viewport: { width: 1366, height: 768 } }, '.mnav .navsos');
  await cafe();
  await b.close(); process.exit(ko ? 1 : 0);
})();
