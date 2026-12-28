// Première connexion guidée (11.86) : page compte la première fois, puis page des appareils (vert une fois connecté, Suivant), puis menu.
// Lots (en parallèle si besoin) : LOT=pc, tel, tailles, langues ; sans LOT, tout est lancé.
const { chromium, devices } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, OUT = process.env.OUT || '/tmp', S = +(process.env.S || 1);
const compte = { 'simvelo:ftp': { v: '250', t: Date.now() } };
async function serveur(ctx, mort) {
  await ctx.route('https://convertir.briko-bike.com/**', async (r) => {
    if (mort) return r.abort();
    const p = new URL(r.request().url()).pathname, H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST' };
    const J = (o, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    if (p === '/api/sante') return J({ ok: true, version: '1.13.5' });
    if (p === '/api/compte/code') return J({ ok: true });
    if (p === '/api/compte/connexion') return JSON.parse(r.request().postData()).code === '123456' ? J({ jeton: 'J1', compte: {} }) : J({ erreur: 'code faux' }, 400);
    if (p === '/api/synchro/donnees') return J({ donnees: compte });
    if (p === '/api/synchro') return J({ parcours: [], donnees: compte, place: { utilise: 0, maxi: 1e9 } });
    return J({ erreur: 'introuvable' }, 404);
  });
}
// faux Bluetooth : home-trainer FTMS, ceinture, manettes ; __refus = la personne ferme la fenêtre
const fauxBt = () => {
  const car = (u, dev) => { const c = new EventTarget(); Object.assign(c, { uuid: u, startNotifications: async () => {
    const env = (b) => { c.value = new DataView(new Uint8Array(b).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); };
    if (u.startsWith('00002a37')) setInterval(() => env([0, 128]), 300);
    if (u.startsWith('00002ad2')) setInterval(() => env([0x44, 0, 0, 0, 170, 0, 185, 0]), 300);
    if (u.startsWith('00000002-19ca')) window.__appuiA = () => env([0x23, 0x08, 0xef, 0xff, 0xff, 0xff, 0x0f]);
    return c; }, writeValue: async () => {}, writeValueWithResponse: async () => {}, writeValueWithoutResponse: async () => {},
    readValue: async () => new DataView(new Uint8Array([88]).buffer) }); return c; };
  const app = (name, svcs) => { const d = new EventTarget(); d.id = name; d.name = name;
    const g = { connected: false, disconnect() { g.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); }, async connect() { await new Promise(r => setTimeout(r, 900)); g.connected = true; return g; },
      getPrimaryServices: async () => [], getPrimaryService: async (u) => { if (!svcs.some(s => String(u).startsWith(s))) throw new Error('absent'); return { getCharacteristic: async (x) => car(String(x), d) }; } };
    d.gatt = g; return d; };
  const bt = { requestDevice: async (o) => { (window.__btGestes ||= []).push(navigator.userActivation.isActive);
    await new Promise(r => setTimeout(r, 500)); if (window.__refus) throw new DOMException('fermé', 'NotFoundError');
    const j = JSON.stringify(o); return /180d/i.test(j) ? app('TICKR 4F2A', ['0000180d']) : /1826/.test(j) ? app('Tacx Neo 2T', ['00001826']) : app('Zwift Ride', ['0000fc82', '0000180f']); } };
  Object.defineProperty(navigator, 'bluetooth', { value: bt, configurable: true });
};
const lot = (n) => !process.env.LOT || process.env.LOT.split(',').includes(n);
const chk = []; const ok = (n, v, d = '') => { chk.push(!!v); console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const vu = (p, id) => p.evaluate((i) => { const e = document.getElementById(i); return !!e && e.getClientRects().length > 0; }, id);
const etats = (p) => p.evaluate(() => [...document.querySelectorAll('.bvdev')].map(e => e.dataset.etat).join(','));
const large = (p) => p.evaluate(() => { const e = document.getElementById('bienvenue'); return e.scrollWidth <= e.clientWidth; });
const pret = (p) => p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 120000 });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const nouveau = async (o, { mort, sansBt } = {}) => { const c = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: S, ...o }); await serveur(c, mort); await c.addInitScript(() => localStorage.setItem('simvelo:secu', '1')); if (!sansBt) await c.addInitScript(fauxBt); const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); return p; };
  const photo = (p, n) => p.screenshot({ path: `${OUT}/bienvenue-${n}.png` });
  let p;
  // ---- PC, tout neuf
  if (lot('pc')) {
  p = await nouveau({ viewport: { width: 1366, height: 768 } });
  await p.goto(URL0); await pret(p);
  ok('première ouverture : page compte', await vu(p, 'bvCompte') && !await vu(p, 'bvAppareils')); await photo(p, 'pc-1-compte');
  await p.fill('#bvMail', 'essai@exemple.fr'); await p.press('#bvMail', 'Enter'); await p.waitForSelector('#bvCodeForm:not([hidden])');
  await p.fill('#bvCode', '000000'); await p.click('#bvOkBtn'); await p.waitForFunction(() => /refusé/.test(document.getElementById('bvMsg').textContent));
  ok('code faux refusé, on reste sur la page', await vu(p, 'bvCompte'));
  await p.fill('#bvCode', '123456'); await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.click('#bvOkBtn')]); await pret(p);
  ok('réglages du compte reçus, puis page des appareils après rechargement', await vu(p, 'bvAppareils') && await p.evaluate(() => localStorage.getItem('simvelo:ftp') === '250'));
  ok('pas de bouton Suivant au départ', !await vu(p, 'bvSuivant') && await vu(p, 'bvPasser')); await photo(p, 'pc-2-appareils');
  await p.click('[data-dev=trainer] .bvbig'); await p.waitForTimeout(250);
  ok('recherche en cours affichée', /^busy/.test(await etats(p)));
  await p.waitForFunction(() => __bienvenue.app[0].connecte()); await p.waitForTimeout(700);
  await p.evaluate(() => { window.__refus = true; }); await p.click('[data-dev=hr] .bvbig');
  await p.waitForFunction(() => document.querySelector('[data-dev=hr]').dataset.etat === 'err', null, { timeout: 15000 }).catch(() => {});   // pas un délai fixe : machine chargée
  ok('fenêtre fermée sans choisir : signalé, on peut recommencer', await etats(p) === 'on,err,off,off,off,off');
  await p.evaluate(() => { window.__refus = false; }); await p.click('[data-dev=hr] .bvbig'); await p.waitForFunction(() => __bienvenue.app[1].connecte()); await p.waitForTimeout(600);
  ok('deux appareils au vert, manettes sans réponse : Suivant est là (12.21)', await etats(p) === 'on,on,off,off,off,off' && await vu(p, 'bvSuivant') && !await vu(p, 'bvPasser')); await photo(p, 'pc-3-deux-connectes');
  await p.click('[data-dev=zr] .bvbig'); await p.waitForFunction(() => __bienvenue.app[2].connecte()); await p.waitForTimeout(1200);
  ok('tout au vert : Suivant apparaît', await etats(p) === 'on,on,on,off,off,off' && await vu(p, 'bvSuivant')); await photo(p, 'pc-4-tout-connecte');
  ok('fenêtre Bluetooth toujours ouverte par un vrai appui (plein écran ne le prend pas)', await p.evaluate(() => __btGestes.length === 4 && __btGestes.every(Boolean)));
  await p.click('[data-dev=trainer] .bvbig'); await p.waitForTimeout(300);
  ok('toucher un appareil connecté ne le déconnecte pas', await etats(p) === 'on,on,on,off,off,off');
  await p.evaluate(() => __appuiA()); await p.waitForTimeout(400);
  ok('bouton A des manettes = Suivant, sans lancer la sortie', !await vu(p, 'bienvenue') && await vu(p, 'menu') && !await vu(p, 'hud'));
  await photo(p, 'pc-5-menu');
  await p.reload(); await pret(p);
  ok('rechargement dans la même session : menu directement', !await vu(p, 'bienvenue') && !await vu(p, 'acctPanel'));
  const p2 = await p.context().newPage(); await p2.goto(URL0); await pret(p2);
  ok('ouverture suivante : appareils directement, sans la page compte', await vu(p2, 'bvAppareils') && !await vu(p2, 'bvCompte'));
  ok('aucune erreur JavaScript (PC)', !p.errs.length); if (p.errs.length) console.log(p.errs); await p.context().close();
  }
  // ---- téléphone, sans compte, sans ceinture ni manettes
  if (lot('tel')) {
  p = await nouveau({ ...devices['Pixel 7'], locale: 'fr-FR' });
  await p.goto(URL0); await pret(p); await photo(p, 'tel-1-compte'); ok('téléphone : rien ne dépasse (compte)', await large(p));
  await p.tap('#bvSans'); await p.waitForTimeout(300); await photo(p, 'tel-2-appareils'); ok('téléphone : rien ne dépasse (appareils)', await large(p));
  await p.tap('[data-dev=trainer] .bvbig'); await p.waitForFunction(() => __bienvenue.app[0].connecte());
  ok('téléphone : fenêtre Bluetooth ouverte par un vrai appui', await p.evaluate(() => __btGestes.every(Boolean)));
  await p.waitForTimeout(600); ok('home-trainer seul : Suivant visible à l\'écran (12.21)', await vu(p, 'bvSuivant') && await p.evaluate(() => { const r = document.getElementById('bvSuivant').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })); await photo(p, 'tel-3-home-trainer-seul');
  await p.tap('[data-dev=hr] .bvnon'); await p.tap('[data-dev=zr] .bvnon'); await p.waitForTimeout(900);
  ok('« Je n\'en ai pas » : Suivant apparaît', await etats(p) === 'on,non,non,off,off,off' && await vu(p, 'bvSuivant')); await photo(p, 'tel-4-sans-ceinture');
  await p.tap('#bvSuivant'); await p.waitForTimeout(300); ok('menu affiché, sans le panneau compte', await vu(p, 'menu') && !await vu(p, 'bienvenue') && !await vu(p, 'acctPanel'));
  ok('aucune erreur JavaScript (téléphone)', !p.errs.length); await p.context().close();
  // ---- serveur injoignable, navigateur sans Bluetooth, téléphone couché
  p = await nouveau({ viewport: { width: 844, height: 390 } }, { mort: true, sansBt: true });
  await p.addInitScript(() => Object.defineProperty(navigator, 'bluetooth', { value: undefined, configurable: true }));
  await p.goto(URL0); await pret(p); await p.waitForTimeout(1500);
  ok('serveur injoignable : pas bloqué sur la page compte', await vu(p, 'bvAppareils')); ok('sans Bluetooth : explication affichée', await vu(p, 'bvBt') && (await p.textContent('#bvBtTxt')).length > 20);
  await photo(p, 'couche-sans-bluetooth'); await p.click('#bvPasser'); await p.waitForTimeout(200); ok('Passer : menu', await vu(p, 'menu') && !await vu(p, 'bienvenue')); await p.context().close();
  }
  // ---- 12.08 (Patrick) : deux icônes par ligne sur téléphone, tout visible sans défiler (debout : 5 langues ; couché : une seule ligne)
  if (lot('tailles')) for (const [l, T] of Object.entries({ 'fr-FR': [[412, 839], [390, 664], [360, 640], [844, 390], [740, 360]], 'de-DE': [[360, 640], [740, 360]], 'it-IT': [[360, 640]], 'es-ES': [[360, 640]], 'en-GB': [[360, 640]] })) {
    p = await nouveau({ viewport: { width: 412, height: 839 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: l }); await p.addInitScript(() => { Element.prototype.requestFullscreen = async () => {}; }); await p.goto(URL0); await pret(p);
    await p.evaluate(() => document.getElementById('bvSans').click());
    for (const [w, h] of T) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); await photo(p, `tel-${w}x${h}-${l.slice(0, 2)}`);
      const m = await p.evaluate(() => { const e = document.getElementById('bienvenue'), r = [...document.querySelectorAll('.bvdev')].map(x => x.getBoundingClientRect());
        return { reste: e.scrollHeight - e.clientHeight, parLigne: r.filter(x => Math.abs(x.top - r[0].top) < 3).length, bas: Math.round(Math.max(...r.map(x => x.bottom))), haut: Math.round(document.querySelector('#bvAppareils .bvbas').getBoundingClientRect().top) }; });
      ok(`téléphone ${w} × ${h} ${l} : tout visible sans défiler`, m.reste <= 1 && m.bas <= m.haut + 1 && m.parLigne === (w < h ? 2 : 6) && await large(p), JSON.stringify(m));
    }
    await p.context().close();
  }
  // ---- langues
  if (lot('langues')) for (const l of ['en-GB', 'de-DE', 'it-IT', 'es-ES']) {
    p = await nouveau({ viewport: { width: 390, height: 844 }, locale: l }); await p.goto(URL0); await pret(p); const a = await p.innerText('#bvCompte'); await p.click('#bvSans'); await p.waitForTimeout(200);
    const x = a + await p.innerText('#bvAppareils'); ok('traduit ' + l, !/Bienvenue|Touchez|Connectez|n'en ai|Passer|Recevoir|Ceinture|Manettes|Pédales|Facultatif|Simulateur|Capteur/.test(x) && await large(p)); if (l === 'de-DE') await photo(p, 'tel-de'); await p.context().close();
  }
  await b.close(); process.exit(chk.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
