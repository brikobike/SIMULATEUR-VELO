// 2026-12-27 (Patrick : « Peut-on savoir le nombre de personnes qui ont utilisé l'application ») : signal « appli ouverte ».
// Une fois par jour et par appareil, « première fois » dite une seule fois, jamais pour l'administrateur ni pour un robot, réessayé si le serveur n'a pas répondu.
const { chromium } = require('playwright'), esbuild = require('esbuild'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const js = esbuild.buildSync({ entryPoints: [path.join(__dirname, '../../src/presence.js')], bundle: true, write: false, format: 'iife', globalName: 'P' }).outputFiles[0].text;
const UA = { android: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36', ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
  pc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0 Safari/537.36' };
(async () => {
  const b = await chromium.launch();
  async function appareil(ua, { robot = false, admin = false } = {}) {
    const c = await b.newContext({ userAgent: ua }), recu = []; let code = 200;
    await c.addInitScript(([r, a]) => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => r }); if (a) localStorage.setItem('simvelo:isAdmin', '1'); }, [robot, admin]);
    await c.route('**/*', r => { const q = r.request(); if (q.url().endsWith('/api/ouverture')) { recu.push(JSON.parse(q.postData())); return r.fulfill({ status: code, body: '{}' }); } return r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }); });
    const p = await c.newPage(); await p.goto('http://essai.test/');
    const ouvrir = async () => { await p.reload(); await p.addScriptTag({ content: js + ';P.presence.ouverte("http://essai.test")' }); await p.waitForTimeout(250); };
    return { recu, ouvrir, p, panne: (v) => { code = v ? 404 : 200; }, fin: () => c.close() };
  }
  for (const k of Object.keys(UA)) { const a = await appareil(UA[k]); await a.ouvrir(); ok(`type d'appareil : ${k}`, a.recu.length === 1 && a.recu[0].p === k && a.recu[0].n === 1, JSON.stringify(a.recu)); await a.fin(); }
  const a = await appareil(UA.pc);
  a.panne(true); await a.ouvrir(); a.panne(false); await a.ouvrir(); await a.ouvrir();
  ok('serveur pas à jour : réessayé, toujours « première fois », puis plus rien le même jour', a.recu.length === 2 && a.recu[1].n === 1 && a.recu[0].id === a.recu[1].id, JSON.stringify(a.recu));
  await a.p.evaluate(() => localStorage.setItem('simvelo:ouverture', '2026-1-1')); await a.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await a.p.waitForTimeout(250);
  ok('appli laissée ouverte jusqu\'au lendemain : compté ce jour-là, pas comme nouveau', a.recu.length === 3 && a.recu[2].n === 0); await a.fin();
  for (const [n, u, o] of [['administrateur', UA.pc, { admin: true }], ['navigateur piloté', UA.pc, { robot: true }], ['robot de Google', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', {}]]) { const x = await appareil(u, o); await x.ouvrir(); ok('pas compté : ' + n, x.recu.length === 0); await x.fin(); }
  await b.close(); process.exit(ko ? 1 : 0);
})();
