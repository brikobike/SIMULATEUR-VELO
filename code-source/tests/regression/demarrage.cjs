// 13.37 (Patrick : « l'appli démarre en 2 ou 3 fois ») : une seule ouverture, rien ne se recharge ni ne bouge une fois le menu visible.
// LOT=compte, lent, version, tardive, plein, direct, appli (en parallèle si besoin)
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`;
const lot = (n) => !process.env.LOT || process.env.LOT.split(',').includes(n);
const chk = []; const ok = (n, v, d = '') => { chk.push(!!v); console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const attendre = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // compte connecté, réglages changés sur un autre appareil ; delai = réponse du serveur (ms)
  const ouvrir = async ({ delai = 100, jeton = true, avant = {}, appli = false } = {}) => {
    const c = await b.newContext({ viewport: { width: 1000, height: 420 }, locale: 'fr-FR' }), d = { delai };
    const ui = JSON.stringify({ quality: 'basse', mass: '71', bmass: '8', bandeauOffice: 1, kmRoules: 1 });
    const dist = { 'simvelo:ui': { v: ui, t: Date.now() + 1e7 }, 'simvelo:ftp': { v: '287', t: Date.now() + 1e7 } };
    await c.route('https://convertir.briko-bike.com/**', async (r) => {
      const p = new URL(r.request().url()).pathname, H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      const J = (o, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: H, body: JSON.stringify(o) }).catch(() => {});
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
      if (p === '/api/sante') return J({ ok: true, version: '1.18.0', put: true });
      if (p === '/api/synchro/donnees') { await attendre(d.delai); return J({ donnees: dist }); }
      if (p === '/api/synchro') return J({ parcours: [], donnees: dist, place: { utilise: 0, maxi: 1e9 } });
      return J({ erreur: 'introuvable' }, 404);
    });
    await c.addInitScript(({ jeton, avant, appli }) => {
      if (!localStorage.getItem('essai')) { localStorage.setItem('essai', '1'); localStorage.setItem('simvelo:secu', '1'); localStorage.setItem('simvelo:noacct', '1');
        localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse', mass: '80', bmass: '8', bandeauOffice: 1, kmRoules: 1 }));
        if (jeton) localStorage.setItem('simvelo:jeton', 'J1'); for (const k in avant) localStorage.setItem(k, avant[k]); }
      if (appli) window.SIMVELO_APP = 'windows';
    }, { jeton, avant, appli });
    const p = await c.newPage(); p.pages = 0; p.errs = []; p.dist = d;
    p.on('framenavigated', (f) => { if (f === p.mainFrame()) p.pages++; }); p.on('pageerror', (e) => p.errs.push(String(e)));
    return p;
  };
  const pret = (p) => p.waitForFunction(() => document.getElementById('boot')?.hidden && window.__bienvenue, null, { timeout: 90000 });
  const mass = (p) => p.evaluate(() => document.getElementById('mass').value);
  const cas = {
    async compte() {
      const p = await ouvrir(); await p.goto(URL0); await pret(p);
      ok('réglages du compte déjà là quand le menu apparaît', await mass(p) === '71' && await p.evaluate(() => localStorage.getItem('simvelo:ftp')) === '287');
      await attendre(+process.env.ATT || 12000); ok('une seule ouverture, aucun rechargement', p.pages === 1, p.pages + ' page(s)');
      ok('aucune erreur', !p.errs.length, p.errs.join(' | '));
    },
    async lent() {
      const p = await ouvrir({ delai: 5000 }); await p.goto(URL0); await pret(p);
      const m0 = await mass(p); await p.waitForFunction(() => document.getElementById('mass').value === '71', null, { timeout: 40000 }).catch(() => {});
      ok('serveur lent : l\'appli s\'ouvre quand même, réglages appliqués ensuite', m0 === '80' && await mass(p) === '71', m0 + ' → ' + await mass(p));
      await attendre(3000); ok('serveur lent : aucun rechargement', p.pages === 1, p.pages + ' page(s)');
    },
    async version() {
      const p = await ouvrir({ jeton: false }); let n = 0;
      await p.route('**/index.html?t=*', async (r) => { n++; const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()).replace(/(BRIKO-RIDE ULTRA · version )[\d.]+/, '$199.1') }); });
      let menuVu = false; await p.exposeFunction('__vu', () => { menuVu = true; }); await p.addInitScript(() => { if (!/v=99/.test(location.search)) setInterval(() => { const m = document.getElementById('menu'); if (m && !m.hidden) window.__vu(); }, 20); });
      await p.goto(URL0); await p.waitForURL(/v=99\.1/, { timeout: 60000 }); await pret(p); await attendre(2000);
      ok('nouvelle version prise pendant l\'écran de chargement, une fois', p.pages === 2 && !menuVu && n >= 1, `${p.pages} pages, menu vu avant : ${menuVu}`);
    },
    async tardive() {
      const p = await ouvrir({ jeton: false });
      await p.route('**/index.html?t=*', async (r) => { const x = await r.fetch(); const t = (await x.text()).replace(/(BRIKO-RIDE ULTRA · version )[\d.]+/, '$199.1'); await p.waitForFunction(() => window.__demarre, null, { timeout: 60000 }).catch(() => {}); r.fulfill({ response: x, body: t }).catch(() => {}); });
      await p.goto(URL0); await pret(p); await p.waitForFunction(() => localStorage.getItem('simvelo:majvue'), null, { timeout: 20000 }).catch(() => {}); await attendre(1500);
      ok('version connue trop tard : pas de rechargement', p.pages === 1 && await p.evaluate(() => localStorage.getItem('simvelo:majvue')) === '99.1');
      await p.goto(URL0); await p.waitForURL(/v=99\.1/, { timeout: 20000 }).catch(() => {}); ok('… mais prise à l\'ouverture suivante', /v=99\.1/.test(p.url()), p.url());
    },
    async plein() {
      const p = await ouvrir({ jeton: false }); await p.goto(URL0); await pret(p);
      const plein = () => p.evaluate(() => !!document.fullscreenElement);
      await p.evaluate(() => { window.__j = []; const v = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = function (o) { window.__j.push(window.__bas ? 'bouton enfoncé' : 'bouton relâché'); return v.call(this, o); };
        addEventListener('pointerdown', () => { window.__bas = true; }, true); addEventListener('pointerup', () => { window.__bas = false; }, true); });
      ok('page des appareils affichée', await p.evaluate(() => window.__bienvenue.etape === 2));
      await p.mouse.click(500, 5); await attendre(300); ok('un appui à côté ne change pas l\'écran', !await plein());
      await p.evaluate(() => new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.id === 'voilePE') window.__voile = true; }).observe(document.body, { childList: true }));
      await p.click('#bvPasser');
      await p.waitForFunction(() => document.fullscreenElement && !document.getElementById('voilePE'), null, { timeout: 15000 }).catch(() => {});
      ok('« Passer » : menu ouvert et plein écran, après l\'appui', await plein() && await p.evaluate(() => document.getElementById('bienvenue').hidden && window.__j.join() === 'bouton relâché'), await p.evaluate(() => window.__j.join()));
      ok('voile pendant le passage, puis retiré', await p.evaluate(() => window.__voile) && !await p.evaluate(() => !!document.getElementById('voilePE')));
    },
    async direct() {   // appareils déjà passés dans cette session : on arrive sur le menu
      const q = await ouvrir({ jeton: false }); await q.addInitScript(() => sessionStorage.setItem('simvelo:bvFait', '1')); await q.goto(URL0); await pret(q);
      await q.evaluate(() => { __renderer.render = () => {}; }); const bt = q.locator('.mnav [data-tab=parcours]').first(); const r1 = await bt.boundingBox(); await bt.click(); await attendre(1000); const r2 = await bt.boundingBox();
      ok('menu direct : le premier clic agit et rien ne bouge', r1 && r2 && r1.x === r2.x && r1.y === r2.y && !await q.evaluate(() => !!document.fullscreenElement));
    },
    async appli() {   // appli PC/Mac : la fenêtre passe en plein écran juste après son ouverture
      const p = await ouvrir({ jeton: false, appli: true });
      await p.addInitScript(() => { window.__t = []; addEventListener('resize', () => window.__t.push(document.getElementById('boot').hidden ? 'menu visible' : 'chargement')); });
      let fait; const change = new Promise(r => { fait = r; }); await p.exposeFunction('__pret', () => p.setViewportSize({ width: 1100, height: 500 }).then(fait));
      await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const m = document.getElementById('menu');   // dès que le menu est prêt, derrière l'écran de chargement (image arrêtée : pas de carte graphique ici)
        const o = new MutationObserver(() => { if (!m.hidden) { o.disconnect(); __renderer.render = () => {}; window.__pret(); } }); o.observe(m, { attributes: true }); }));
      await p.goto(URL0); await change; await pret(p);
      ok('appli PC/Mac : le changement de taille est caché par l\'écran de chargement', (await p.evaluate(() => window.__t.join())) === 'chargement', await p.evaluate(() => window.__t.join()));
    },
  };
  await Promise.all(Object.entries(cas).filter(([n]) => lot(n)).map(async ([n, f]) => { try { await f(); } catch (e) { ok(n, false, String(e).split('\n')[0]); } }));
  await b.close(); process.exit(chk.length && chk.every(Boolean) ? 0 : 1);
})();
