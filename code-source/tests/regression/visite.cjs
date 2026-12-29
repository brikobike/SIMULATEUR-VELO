// 12.92 : sortie sans aucun appareil = visite (rien de gardé ni d'envoyé), deux appareils du même compte ne se gênent plus ;
// une vraie sortie dont le home-trainer se coupe reste une vraie sortie ; appareil connecté en route = enregistrée à partir de là.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const compte = {}, cafe = [];   // le compte (partagé) et ce que le café reçoit
  const appareil = async (nom) => {
    const c = await b.newContext({ viewport: { width: 640, height: 400 }, locale: 'fr-FR' });
    await c.route('https://convertir.briko-bike.com/**', (r) => {
      const q = r.request(), p = new URL(q.url()).pathname, H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT' };
      const J = (x, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: H, body: JSON.stringify(x) });
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
      if (p === '/api/sante') return J({ ok: true, version: '1.15.0', cafe: true });
      if (p === '/api/synchro') return J({ parcours: [], donnees: compte, place: { utilise: 0, maxi: 1e9 } });
      if (p === '/api/synchro/donnees') { let d = {}; try { d = JSON.parse(q.postData()).donnees || {}; } catch (e) {} for (const k in d) if (!compte[k] || d[k].t > compte[k].t) compte[k] = d[k]; return J({ donnees: compte }); }
      if (p === '/api/cafe/direct') return J({ pseudo: 'Test', copains: [], demandes: [], envoyees: [], bloques: [], comptoir: 0 });
      if (/^\/api\/cafe\/(statut|fin)$/.test(p)) { cafe.push([nom, p.split('/').pop()]); return J({ messages: [], trace_ok: true }); }
      return J({ erreur: 'introuvable' }, 404);
    });
    await c.addInitScript(() => { localStorage.setItem('simvelo:jeton', 'J1'); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse' })); Element.prototype.requestFullscreen = async () => {}; });
    const p = await c.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', e => ok(nom + ' : erreur JavaScript', false, String(e))); p.on('dialog', d => d.accept());
    await p.goto(URL0); await p.waitForFunction(() => document.getElementById('boot').hidden && window.__rideMap); await p.waitForTimeout(4000); return p;
  };
  const relie = (p, v) => p.evaluate((v) => { const T = __dbg.trainer; window.__rel = v; Object.defineProperty(T, 'connected', { get: () => window.__rel, configurable: true }); for (const [k, x] of [['power', 300], ['cadence', 85], ['hr', 140]]) Object.defineProperty(T, k, { get: () => window.__rel ? x : 0, set() {}, configurable: true }); if (v) __dbg.useTrainer(); }, v);
  const go = async (p, km) => { await p.evaluate((km) => { document.getElementById('startkm').value = km; document.getElementById('go').click(); }, km); await p.waitForFunction(() => !document.getElementById('hud').hidden); };
  const points = (p, n) => p.waitForFunction((n) => __dbg.rec.pts.length >= n, n);
  const menu = async (p) => { await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForTimeout(2500); await p.keyboard.press('Escape'); };
  const etat = (p) => p.evaluate(() => new Promise((res) => { const r = indexedDB.open('simvelo-ride', 1); r.onupgradeneeded = () => r.result.createObjectStore('ride'); r.onsuccess = () => { const q = r.result.transaction('ride').objectStore('ride').get('last'); q.onsuccess = () => { const o = q.result; r.result.close();
    res({ n: o ? o.n : 0, t0: o ? o.flat[0] : 0, sess: JSON.parse(localStorage.getItem('simvelo:sess') || 'null'), pos: Object.keys(localStorage).filter(k => k.startsWith('simvelo:pos:')).map(k => localStorage[k]).join(), box: !document.getElementById('sessBox').hidden, km: +document.getElementById('startkm').value, txt: document.getElementById('ride').hidden ? '' : document.getElementById('ridetxt').textContent, mem: __dbg.rec.pts.length }); }; }; }));

  // A : ordinateur oublié, sans appareil
  const A = await appareil('A'); await go(A, 12); await points(A, 13); let a = await etat(A);
  ok('visite : ni sortie en cours, ni points, ni place mémorisés', !a.sess && !a.n && !a.pos, a); ok('visite : rien au café', !cafe.length, cafe);
  // B : même compte, home-trainer connecté, pendant que A continue
  const B = await appareil('B'); await relie(B, true); await go(B, 3); await points(B, 14); let v = await etat(B);
  ok('vraie sortie : enregistrée', v.sess?.s > 2900 && v.n >= 5, v); ok('café : seulement la vraie sortie', cafe.length && cafe.every(x => x[0] === 'B'), cafe);
  await A.evaluate(() => document.querySelector('#ctrls [data-act=pause]').click()); await A.waitForTimeout(1500);
  await B.evaluate(() => document.querySelector('#ctrls [data-act=pause]').click()); await B.waitForTimeout(1500);
  const sc = JSON.parse(compte['simvelo:sess']?.v || 'null'); ok('compte : « sortie en cours » = la vraie', sc && sc.dev === v.sess.dev, sc);
  await B.evaluate(() => document.querySelector('#ctrls [data-act=pause]').click());
  // le home-trainer se coupe en route : toujours une vraie sortie
  await relie(B, false); const n0 = await B.evaluate(() => __dbg.rec.pts.length); await points(B, n0 + 15); await menu(B); v = await etat(B);
  ok('home-trainer coupé en route : la sortie entière est gardée', v.n >= n0 + 15 && v.box && /km/.test(v.txt), [n0, v]);
  // visite ailleurs ensuite, sans appareil : la vraie sortie reste à reprendre et à envoyer
  await go(B, 20); await points(B, 13); const pend = await etat(B); await menu(B); const w = await etat(B);
  ok('visite après une vraie sortie : rien d\'écrasé', w.n === v.n && w.t0 === v.t0 && w.sess?.rid === v.sess.rid && w.pos === v.pos && w.box && w.txt === v.txt && w.mem === v.n, [v, pend, w]);
  ok('visite : « Rouler » repart d\'où l\'on était', w.km >= 20 && w.km < 21, w.km);
  // reprise sans appareil : reste la vraie sortie
  await B.evaluate(() => document.getElementById('sessGo').click()); await B.waitForFunction((n) => !document.getElementById('hud').hidden && __dbg.rec.pts.length > n + 3, v.n); await menu(B); const x = await etat(B);
  ok('« Reprendre » : tous les points sont là', x.t0 === v.t0 && x.n > v.n, [v, x]);
  // visite, puis appareil connecté tout seul en route
  await go(B, 25); await points(B, 5); await B.evaluate(() => { window.__p0 = __dbg.rec.pts[0][0]; }); await relie(B, true); await B.waitForFunction(() => __dbg.rec.pts.length && __dbg.rec.pts[0][0] !== window.__p0); await points(B, 13); const y = await etat(B);
  ok('appareil connecté en route : enregistrée à partir de là', y.n >= 5 && y.t0 > x.t0 && y.sess.s >= 25000, y);
  // fin d'une visite : dite sur l'écran d'arrivée
  await A.evaluate(() => { document.querySelector('#ctrls [data-act=pause]').click(); document.querySelector('#ctrls [data-act=stop]').click(); document.getElementById('stopYes').click(); }); await A.waitForTimeout(1500);
  const f = await A.evaluate(() => [document.getElementById('finish').hidden, document.getElementById('fintxt').textContent, document.getElementById('stv2').hidden, document.getElementById('exp2').hidden]);
  ok('fin de visite : « pas enregistrée », pas de bouton Strava', !f[0] && /pas enregistrée/.test(f[1]) && f[2] && f[3], f); if (process.env.CAPT) await A.screenshot({ path: process.env.CAPT + '/fin-visite.png' });
  await A.evaluate(() => document.getElementById('again').click()); await A.waitForTimeout(1500); a = await etat(A); ok('après la visite : rien dans « Dernière sortie », rien de gardé', !a.txt && !a.n, a);
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
