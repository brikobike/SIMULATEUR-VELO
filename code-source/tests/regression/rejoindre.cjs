// 2026-12-29 (Patrick : « je viens de rejoindre un ami parti depuis 15 min mais je l'ai rejoint au début de la map ») : « Rejoindre »
// du café doit faire partir juste derrière le copain, au bon tronçon, sans compter le saut dans la sortie. Vrai serveur, 2 comptes.
const { chromium, devices } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const troncons = require('./troncons-fabriques.cjs');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const PORT = '8795', S = 'http://localhost:' + PORT, DEP = `http://localhost:${process.env.PORT || 8765}/`;
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'rej-')), SRV = path.join(__dirname, '../../../serveur');
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), PORT, D], { stdio: ['ignore', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let envoi = null;
  try {
    for (let i = 0; i < 100; i++) { if (await fetch(S + '/api/sante').then(() => true, () => false)) break; await new Promise(r => setTimeout(r, 300)); }
    execFileSync('python3', ['-c', `import os,sys,time
os.environ['SIMVELO_DONNEES']=${JSON.stringify(D)}
sys.path.insert(0,${JSON.stringify(SRV)})
import comptes,cafe
t=time.time()
for i,(m,p) in enumerate([('patrick','Patrick'),('copain','Marco')],1):
    comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (?,?,0,?)',(i,m,t)); comptes.db().execute('INSERT INTO jetons VALUES (?,?,?,?)',(comptes._h('J'+m),i,t,t))
    cafe.choisir_pseudo({'id':i},{'pseudo':p})
cafe.copain({'id':1},{'pseudo':'Marco'}); cafe.copain({'id':2},{'pseudo':'Patrick'})`]);
    const page = async (opts, reel) => {
      const c = await b.newContext({ locale: 'fr-FR', ...opts });
      await c.addInitScript((s) => { localStorage.setItem('simvelo:convSrv', s); localStorage.setItem('simvelo:jeton', 'Jpatrick'); localStorage.setItem('simvelo:secu', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse' })); Element.prototype.requestFullscreen = async () => {}; }, S);
      const p = await c.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); p.on('dialog', d => d.accept());
      await p.goto(DEP + '?nocafe=1&tod=noon&sea=summer' + (reel ? '&reel' : '')); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden); await p.waitForTimeout(1500); return p;
    };
    // le copain : état envoyé comme son appli, il avance à 30 km/h
    const marco = (o) => { const t0 = Date.now(); clearInterval(envoi); let tr = o.trace;
      const f = async () => { const m = o.m + (Date.now() - t0) / 1000 * 8.33, pos = o.pos(m);
        await fetch(S + '/api/cafe/statut', { method: 'POST', headers: { Authorization: 'Bearer Jcopain', 'Content-Type': 'text/plain', 'User-Agent': 'copain' }, body: JSON.stringify({ appareil: 'x', plateforme: 'pc', parcours: o.nom, km: Math.round(m / 10) / 100, km_total: o.total / 1000, watts: 200, kmh: 30, lat: pos[0], lon: pos[1], trace: tr, depuis: 0 }) }).then(async r => { if (!r.ok) console.log('statut', r.status, await r.text()); }); };
      envoi = setInterval(f, 5000); return f().then(() => () => o.m + (Date.now() - t0) / 1000 * 8.33); };
    // points [lat, lon] tous les 20 m du parcours chargé dans une page
    const lire = (p) => p.evaluate(() => { const r = __dbg.route(), kx = Math.cos(r.lat0 * Math.PI / 180) * 111320, P = []; for (let i = 0; i < r.n; i += 4) P.push([r.lat0 - r.z[i] / 110540, r.lon0 + r.x[i] / kx]); return { nom: r.name, total: r.length, P }; });
    const suivre = (R, m, nom) => { const pos = (x) => R.P[Math.min(R.P.length - 1, Math.round(x / 20))], pas = Math.ceil(R.P.length / 700), trace = [];
      for (let i = 0; i < R.P.length; i += pas) trace.push([...R.P[i], i * 0.02]); return marco({ m, nom: nom || R.nom, total: Math.round(R.total / 10) * 10, pos, trace }); };
    const rejoindre = async (p) => { await p.evaluate(() => document.getElementById('cafeTab').click()); const f = p.frameLocator('#cafeVue iframe');
      await f.locator('button', { hasText: 'Suivre' }).first().click({ timeout: 120000 }); await f.locator('button.rejoindre').click({ timeout: 120000 }); };
    const parti = (p) => p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden && !document.getElementById('hud').hidden);
    const voir = (p) => p.evaluate(() => ({ s: __dbg.bike.s, lui: __cafeCop.shown, vu: !!__cafeCop.g?.visible, n: __dbg.route().serie?.n, pts: __rec.pts.slice(-1)[0]?.[4], km: parseFloat((document.getElementById('dist')?.textContent || '').replace(',', '.')), dplus: parseFloat(document.getElementById('dplus')?.textContent) }));
    const controle = async (p, nom, ici) => { await parti(p); await p.waitForTimeout(6000); const e = await voir(p), v = ici();
      ok(nom + ' : parti à côté de lui', Math.abs(e.s - v) < 150, { ...e, marco: v }); ok(nom + ' : il est visible', e.vu, e); ok(nom + ' : compteurs partis de 0 (km roulés et D+)', e.km < 0.5 && e.dplus < 60, e); return e; };

    // 1) téléphone, aucun appareil connecté : le gros bouton « Rouler » part à côté de lui
    const tel = await page({ ...devices['Pixel 7'] }); const R = await lire(tel); let ici = await suivre(R, 7500);
    await rejoindre(tel); await tel.waitForFunction(() => !document.getElementById('grpStart').hidden); if (process.env.CAPT) await tel.screenshot({ path: process.env.CAPT + '/rejoindre-menu.png' });
    await tel.click('#go'); await controle(tel, 'sans appareil, bouton Rouler', ici); if (process.env.CAPT) await tel.screenshot({ path: process.env.CAPT + '/rejoindre-route.png' });
    await tel.context().close();
    // 2) appareil connecté : départ direct ; parcours nommé autrement chez lui ; le saut ne compte pas
    const pc = await page({ viewport: { width: 900, height: 560 } }, true); ici = await suivre(R, 30000, 'Tour de Corse à moi'); await rejoindre(pc);
    const e = await controle(pc, 'appareil connecté, sans autre bouton, parcours renommé', ici); ok('distance enregistrée : seulement ce qui est roulé', e.pts != null && e.pts < 300, e);
    await pc.context().close();
    // 3) parcours en tronçons : lui sur le 3, moi sur le 1, « Rouler » appuyé pendant l'ouverture
    const T = await troncons(), q = await page({ viewport: { width: 900, height: 560 } }, true);
    await q.setInputFiles('#gpxfile', [T[0], T[1], T[2]]); await q.waitForFunction(() => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes('3/4')));
    await q.waitForTimeout(2500); const id = await q.evaluate(() => new Promise(ok => { const r = indexedDB.open('simvelo', 1); r.onsuccess = () => { const g = r.result.transaction('packs').objectStore('packs').get('libindex'); g.onsuccess = () => ok(Object.fromEntries(g.result.filter(e => e.serie).map(e => [e.serie.n, e.id]))); }; }));
    const ouvre = async (n) => { await q.evaluate(() => document.querySelector('.mnav [data-tab=parcours]').click()); if (!await q.locator('.trliste').count()) await q.click('.trtete'); await q.click(`.trong[data-n="${n}"]`); await q.waitForFunction((n) => __dbg.route()?.serie?.n === n, n); await q.waitForTimeout(800); };
    await ouvre(3); const R3 = await lire(q); await ouvre(1); ici = await suivre(R3, 12000);
    // le café avait noté le tronçon 1 (il a changé de tronçon depuis)
    await q.evaluate((lib) => { localStorage.setItem('simvelo:rejoindre', JSON.stringify({ pseudo: 'Marco', lib, t: Date.now() })); document.getElementById('cafeTab').click(); }, id[1]);
    await q.frameLocator('#cafeVue iframe').locator('#retour').click(); await q.evaluate(() => document.getElementById('go').click());
    const g = await controle(q, 'tronçon 3, « Rouler » appuyé trop tôt', ici); ok('bon tronçon ouvert', g.n === 3, g); await q.context().close();
    // 4) il ne roule plus : c'est dit, et « Rouler » marche normalement
    clearInterval(envoi); await fetch(S + '/api/cafe/fin', { method: 'POST', headers: { Authorization: 'Bearer Jcopain', 'Content-Type': 'text/plain', 'User-Agent': 'copain' }, body: '{}' });
    const z = await page({ viewport: { width: 900, height: 560 } }, true); await z.evaluate(() => { localStorage.setItem('simvelo:rejoindre', JSON.stringify({ pseudo: 'Marco', lib: 'corse', t: Date.now() })); document.getElementById('cafeTab').click(); });
    await z.frameLocator('#cafeVue iframe').locator('#retour').click();
    ok('copain arrêté : message', await z.waitForFunction(() => /ne roule plus/.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 20000 }).then(() => true, () => false));
    await z.click('#go'); await parti(z); ok('puis « Rouler » part normalement', (await voir(z)).s < 200, await voir(z));
  } catch (e) { ok('déroulement', false, String(e)); for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: '/tmp/cap/err.png' }); }
  finally { clearInterval(envoi); await b.close(); srv.kill(); fs.rmSync(D, { recursive: true, force: true }); }
  process.exit(ko ? 1 : 0);
})();
