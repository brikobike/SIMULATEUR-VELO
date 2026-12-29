// 12.26 (Patrick : « il va dans le café, il retourne au menu et le home-trainer est déconnecté ») :
// menu → café → menu sans perdre le Bluetooth, sur PC et téléphone ; nouvelles du compte reprises au retour ; cafe.html seul inchangé.
const { chromium, devices } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, OUT = process.env.OUT || '/tmp';
// Lots (en parallèle si besoin) : LOT=pc, tel, autres ; sans LOT, tout est lancé.
const lot = (n) => !process.env.LOT || process.env.LOT === n;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko = 1; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const fauxBt = () => {
  const car = (u) => { const c = new EventTarget(); Object.assign(c, { uuid: u, startNotifications: async () => {
    if (u.startsWith('00002ad2')) setInterval(() => { window.__trames = (window.__trames || 0) + 1; c.value = new DataView(new Uint8Array([0x44, 0, 0, 0, 170, 0, 185, 0]).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); }, 300);
    return c; }, writeValue: async () => {}, writeValueWithResponse: async () => {}, writeValueWithoutResponse: async () => {}, readValue: async () => new DataView(new Uint8Array([88]).buffer) }); return c; };
  const d = new EventTarget(); d.id = d.name = 'Tacx Neo 2T';
  const g = d.gatt = { connected: false, disconnect() { g.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); }, async connect() { g.connected = true; return g; },
    getPrimaryServices: async () => [], getPrimaryService: async (u) => { if (!String(u).startsWith('00001826')) throw new Error('absent'); return { getCharacteristic: async (x) => car(String(x)) }; } };
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => d }, configurable: true });
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const nouveau = async (o) => {
    const c = await b.newContext({ locale: 'fr-FR', ...o }), S = c.S = { synchros: 0, direct: { pseudo: 'Test', copains: [], demandes: [], envoyees: [], bloques: [], comptoir: 0 } };
    await c.route('https://convertir.briko-bike.com/**', (r) => {
      const p = new URL(r.request().url()).pathname, H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST' };
      const J = (x, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: H, body: JSON.stringify(x) });
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
      if (p === '/api/sante') return J({ ok: true, version: '1.13.5' });
      if (p === '/api/synchro') { S.synchros++; return J({ parcours: [], donnees: {}, place: { utilise: 0, maxi: 1e9 } }); }
      if (p === '/api/synchro/donnees') return J({ donnees: {} });
      if (p === '/api/cafe/direct') return J(S.direct);
      return J({ erreur: 'introuvable' }, 404);
    });
    await c.addInitScript(fauxBt); await c.addInitScript(() => { try { localStorage.setItem('simvelo:jeton', 'J1'); } catch (e) {} /* page d'erreur du réseau coupé */ Element.prototype.requestFullscreen = async () => {}; });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); return p;
  };
  const pret = (p) => p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 120000 });
  const branche = async (p) => { await p.evaluate(() => { window.__meme = 1; document.getElementById('btTrainer').click(); }); await p.waitForFunction(() => __dbg.trainer.connected && window.__trames > 1); };
  const etat = (p) => p.evaluate(async () => { const n = window.__trames || 0; await new Promise(r => setTimeout(r, 900)); return { meme: !!window.__meme, connecte: !!window.__dbg?.trainer.connected, recoit: (window.__trames || 0) > n, menu: !!document.getElementById('menu') && !document.getElementById('menu').hidden, cafe: !!document.querySelector('#cafeVue iframe') }; });
  const bon = (e) => e.meme && e.connecte && e.recoit && e.menu && !e.cafe;
  const cafe = async (p) => { await p.evaluate(() => document.getElementById('cafeTab').click()); return p.frameLocator('#cafeVue iframe'); };
  const attendreCafe = (F) => F.locator('#nav button').first().waitFor({ timeout: 20000 });
  for (const [nom, o] of [['PC', { viewport: { width: 1366, height: 768 } }], ['téléphone', devices['Pixel 7']]]) {
    if (!lot(nom === 'PC' ? 'pc' : 'tel')) continue;
    const p = await nouveau(o), S = p.context().S; await p.goto(URL0 + '?nocafe=1'); await pret(p); await p.waitForTimeout(1500); await branche(p);
    const F = await cafe(p); await attendreCafe(F); await p.waitForTimeout(500);
    let e = await etat(p); ok(nom + ' : café ouvert, home-trainer toujours connecté', e.cafe && e.connecte && e.recoit, e);
    await p.screenshot({ path: `${OUT}/cafe-retour-${nom === 'PC' ? 'pc' : 'tel'}.png` });
    const n = S.synchros; await F.locator('#retour').click(); await p.waitForTimeout(800);
    e = await etat(p); ok(nom + ' : « ← Menu » : même page, home-trainer connecté', bon(e), e);
    for (const t0 = Date.now(); S.synchros <= n && Date.now() - t0 < 10000;) await p.waitForTimeout(100);   // relus 1,7 à 1,8 s après le retour sur machine lente
    ok(nom + ' : parcours du compte relus au retour', S.synchros > n, [n, S.synchros]);
    await attendreCafe(await cafe(p)); await p.goBack(); e = await etat(p); ok(nom + ' : bouton Retour du téléphone / navigateur', bon(e), e);
    // café d'avant encore dans le cache : son bouton charge index.html dans le cadre
    await attendreCafe(await cafe(p)); await p.evaluate(() => { document.querySelector('#cafeVue iframe').contentWindow.location.href = 'index.html?nocafe=1'; }); await p.waitForTimeout(2500);
    e = await etat(p); ok(nom + ' : ancien café en cache, pas d\'appli dans l\'appli', bon(e), e);
    // Rejoindre un copain et compte déconnecté au café
    await attendreCafe(await cafe(p)); await p.evaluate(() => { localStorage.setItem('simvelo:rejoindre', JSON.stringify({ pseudo: 'Copain', lib: 'corse', t: Date.now() })); localStorage.removeItem('simvelo:jeton'); });
    await p.frameLocator('#cafeVue iframe').locator('#retour').click(); await p.waitForTimeout(800);
    e = await p.evaluate(() => ({ r: localStorage.getItem('simvelo:rejoindre'), c: window.__cafeCop.pseudo })); ok(nom + ' : demande « Rejoindre » prise en compte au retour', e.r === null && e.c === 'Copain', e);
    e = await etat(p); ok(nom + ' : toujours connecté après déconnexion du compte', bon(e), e);
    // réseau coupé
    await p.context().route('**/cafe.html*', r => r.abort()); await cafe(p); await p.waitForTimeout(2500); e = await etat(p); ok(nom + ' : café injoignable, retour au menu', bon(e), e);
    ok(nom + ' : aucune erreur JavaScript', !p.errs.length, p.errs); await p.context().close();
  }
  if (lot('autres')) { // sortie en cours sur la TV du même compte : le téléphone passe au café, retour possible
    const p = await nouveau(devices['Pixel 7']); p.context().S.direct.ma_seance = { en_cours: true, ici: false, plateforme: 'tv', parcours: 'Cap Corse', km: 12, watts: 180, messages: [] };
    await p.goto(URL0 + '?tod=noon'); await pret(p); await p.waitForSelector('#cafeVue iframe', { timeout: 30000 });
    ok('sortie sur la TV : café ouvert en mode compagnon', /auto=1/.test(await p.evaluate(() => document.querySelector('#cafeVue iframe').src)));
    await p.frameLocator('#cafeVue iframe').locator('#retour').click(); await p.waitForTimeout(23000);
    ok('« Rouler ici » respecté : le café ne se rouvre pas', !(await etat(p)).cafe); await p.context().close();
  }
  if (lot('autres')) { // cafe.html ouvert seul
    const p = await nouveau({ viewport: { width: 1366, height: 768 } }); await p.goto(URL0 + 'cafe.html'); await p.locator('#nav button').first().waitFor();
    await p.click('#retour'); await p.waitForURL(/index\.html\?nocafe=1/); ok('cafe.html seul : le bouton ouvre toujours l\'appli', true); await p.context().close();
  }
  await b.close(); process.exit(ko);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
