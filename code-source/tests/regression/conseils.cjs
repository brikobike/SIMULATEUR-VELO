// Conseils de santé (Patrick, 2026-12-26) : page « Avant de rouler » une seule fois (nouveaux ET anciens comptes), mention près du SOS,
// bulles « Coach » pendant la sortie : au hasard, à gauche, jamais au milieu, désactivables. CAPT=dossier : captures.
const { chromium } = require('playwright'); const path = require('path');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  // ---- tirage, sans navigateur : 200 h simulées
  const { Conseils, PHRASES } = await import('data:text/javascript,' + encodeURIComponent(require('fs').readFileSync(path.join(__dirname, '../../src/conseils.js'), 'utf8')));
  const L = [], c0 = new Conseils({ montrer: m => L.push([c0.t, m]) }); for (let s = 0; s < 720000; s++) c0.pas(s);
  const ec = L.map((x, i) => x[0] - (i ? L[i - 1][0] : 0)), tout = Object.values(PHRASES).flat();
  ok('une bulle toutes les 12 à 18 min', Math.min(...ec) >= 719 && Math.max(...ec) <= 1081, [Math.min(...ec), Math.max(...ec)]);
  ok('jamais deux fois de suite la même phrase, toutes sont utilisées', L.every((x, i) => !i || x[1] !== L[i - 1][1]) && new Set(L.map(x => x[1])).size === tout.length);
  ok('boire une fois sur deux', Math.abs(L.filter(x => PHRASES.boire.includes(x[1])).length / L.length - .5) < .01);
  ok('manger : pas avant une heure', L.filter(x => PHRASES.manger.includes(x[1])).every(x => x[0] > 3600));
  const V = [], c1 = new Conseils({ montrer: m => V.push(m) }); c1.pas(1); c1.pas(7200); c1.pas(7201); ok('sortie reprise à 2 h : pas de bulle au départ', !V.length);
  const r = [c1.dire(['a']), c1.dire(['b']), c1.dire(['c'], { priorite: true }), c1.dire(['d'], { priorite: true })]; for (let s = 7202; s < 7322; s++) c1.pas(s);
  ok('une bulle à la fois, 2 min entre deux, priorité devant un rappel', r.join() === 'true,false,true,false' && c1.dire(['e']) && V.join() === 'a,c,e', [r, V]);
  const i18n = require('fs').readFileSync(path.join(__dirname, '../../src/i18n.js'), 'utf8'); ok('phrases toutes traduites', tout.every(x => i18n.includes(JSON.stringify(x) + ': [')));
  // ---- dans l'appli
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const photo = async (p, n) => { if (D) await p.screenshot({ path: `${D}/${n}.png` }); };
  const vu = (p, s) => p.evaluate((x) => { const e = document.querySelector(x); return !!e && e.getClientRects().length > 0; }, s);
  const ouvre = async (o, ls = {}) => { const c = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: D ? 2 : 1, ...o }); await c.route(/^https:\/\//, r => r.abort());
    await c.addInitScript((v) => { for (const k in v) if (localStorage.getItem(k) == null) localStorage.setItem(k, v[k]); Element.prototype.requestFullscreen = () => Promise.resolve(); }, ls);
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e))); return p; };
  const pret = (p) => p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 120000 });
  const T = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }, C = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, PC = { viewport: { width: 1366, height: 768 } };
  for (const [nom, o] of [['telephone', T], ['couche', C], ['ordinateur', PC]]) {
    let p = await ouvre(o); await p.goto(URL0); await pret(p); await p.waitForTimeout(400);
    ok(nom + ' : « Avant de rouler » d\'abord', await vu(p, '#bvSecu') && !await vu(p, '#bvCompte')); await photo(p, nom + '-1-avant-de-rouler');
    const e = await p.evaluate(() => { const z = document.getElementById('bienvenue'); return [z.scrollWidth - z.clientWidth, z.scrollHeight - z.clientHeight]; }); ok(nom + ' : tout tient sans défiler', e[0] <= 0 && e[1] <= 0, e);
    await p.click('#bvSecuOk'); await p.waitForTimeout(300); ok(nom + ' : puis la suite', !await vu(p, '#bvSecu') && await vu(p, '#bienvenue'));
    await p.reload(); await pret(p); await p.waitForTimeout(300); ok(nom + ' : une seule fois', !await vu(p, '#bvSecu')); await p.context().close();
  }
  { // déjà inscrit, venu par une invitation : la page, puis le menu
    const p = await ouvre(PC, { 'simvelo:jeton': 'essai' }); await p.goto(URL0 + '?invit=ABC234'); await pret(p); await p.waitForTimeout(300);
    ok('déjà un compte, lien d\'invitation : page montrée', await vu(p, '#bvSecu')); await p.click('#bvSecuOk'); ok('puis directement le menu', !await vu(p, '#bienvenue') && await vu(p, '#menu')); await p.context().close(); }
  for (const [nom, o] of [['telephone', T], ['couche', C], ['ordinateur', PC]]) {
    const p = await ouvre(o, { 'simvelo:noacct': '1' }); await p.goto(URL0 + '?tod=noon'); await pret(p);
    await p.evaluate(() => document.getElementById('sosOuvrir').click()); ok(nom + ' : mention dans l\'alerte SOS', /envoi non garanti/.test(await p.innerText('#sosPanel'))); await photo(p, nom + '-2-sos'); await p.click('#sosNo');
    await p.evaluate(() => { __dbg.conseils.h = () => 0; document.getElementById('go').click(); }); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(4000);
    ok(nom + ' : pas de bulle au départ', !await vu(p, '.cafemsg'));
    await p.evaluate(() => { __dbg.conseils.reste = 0; }); await p.waitForSelector('.cafemsg.conseil', { timeout: 20000 }); await p.waitForTimeout(700);
    const r = await p.evaluate(() => { const r = document.querySelector('.conseil').getBoundingClientRect(); return { t: document.querySelector('.conseil').textContent, d: r.right / innerWidth, h: r.height }; });
    ok(nom + ' : petite bulle « Coach » à gauche, jamais au milieu', /^🚴 Coach Pense à boire/.test(r.t) && r.d < .45 && r.h < 90, r); await photo(p, nom + '-3-bulle');
    await p.waitForFunction(() => !document.querySelector('.cafemsg'), null, { timeout: 40000 }); ok(nom + ' : elle s\'efface toute seule', true);
    await p.evaluate(() => { const e = document.getElementById('conseilsOn'); e.checked = false; e.dispatchEvent(new Event('change')); __dbg.conseils.reste = 0; }); await p.waitForTimeout(3000);
    ok(nom + ' : case décochée, plus de bulle', !await vu(p, '.cafemsg') && await p.evaluate(() => __dbg.conseils.reste > 0)); await p.context().close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
