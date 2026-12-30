// Course longue distance, de bout en bout avec le vrai serveur : Patrick publie un parcours en 4 tronçons, Anne s'inscrit, roule, s'arrête, repart
// exactement au même endroit, change de tronçon, survit à une coupure de l'appli, arrive, et récupère sa trace totale. Carte des balises.
// CAPT=dossier : captures. PORT : page de l'appli (8765 obligatoire, origine acceptée par le serveur d'essai).
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), troncons = require('./troncons-fabriques.cjs');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const P0 = '8798', S = 'http://localhost:' + P0, CAPT = process.env.CAPT;
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'raid-')), SRV = path.join(__dirname, '../../../serveur');
  const py = (code) => execFileSync('python3', ['-c', `import os,sys,time,json\nos.environ['SIMVELO_DONNEES']=${JSON.stringify(D)}\nsys.path.insert(0,${JSON.stringify(SRV)})\nimport comptes,raid\n${code}`], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(D, 'reglages.json'), JSON.stringify({ admins: ['patrick@essai.fr'] }));
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), P0, D], { stdio: ['ignore', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const get = async (u, j) => (await fetch(S + '/api/raids' + u, { headers: j ? { Authorization: 'Bearer ' + j } : {} })).json();
  const appli = async (opt, j) => {
    const c = await b.newContext({ locale: 'fr-FR', acceptDownloads: true, ...opt });
    await c.addInitScript(([s, j]) => { Element.prototype.requestFullscreen = () => Promise.resolve(); for (const [k, v] of Object.entries({ 'simvelo:convSrv': s, 'simvelo:jeton': j, 'simvelo:secu': '1', 'simvelo:noacct': '1', 'simvelo:name': j.slice(1), 'simvelo:ui': '{"quality":"basse"}' })) localStorage.setItem(k, v); }, [S, j]);
    const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); await p.goto('http://localhost:8765/?tod=noon&sea=summer'); await pret(p); return p;
  };
  const pret = (p) => p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 120000 });
  const courses = (p) => p.evaluate(() => { document.querySelector('.mnav [data-tab=ensemble]').click(); document.getElementById('crsRow').click(); });
  const trainer = (p) => p.evaluate(() => { const D = __dbg, T = D.trainer; Object.defineProperty(T, 'connected', { get: () => !window.__coupe, configurable: true }); for (const [k, v] of [['power', 420], ['cadence', 84], ['hr', 150]]) Object.defineProperty(T, k, { get: () => v, set() {}, configurable: true }); D.useTrainer(); });
  const roule = (p) => p.waitForFunction(() => !document.getElementById('hud').hidden && !document.getElementById('ctrls').hidden, null, { timeout: 240000 });
  const moi = async (id, vrai) => { let M; for (let i = 0; i < 40; i++) { M = await get(`/${id}/moi`, 'JAnne'); if (vrai(M)) break; await new Promise(r => setTimeout(r, 1000)); } return M; };   // machine lente : l'envoi peut prendre quelques secondes
  const act = (p, a) => p.evaluate((a) => document.querySelector(`#ctrls [data-act=${a}]`).click(), a);
  const terminer = async (p) => { await act(p, 'stop'); await p.evaluate(() => document.getElementById('stopYes').click()); await p.waitForFunction(() => /enregistrée|gardée/.test(document.getElementById('raidFinTxt').textContent), null, { timeout: 30000 }); };
  try {
    for (let i = 0; i < 100 && !await fetch(S + '/api/sante').then(() => 1, () => 0); i++) await new Promise(r => setTimeout(r, 200));
    py(`t=time.time()
for i,m in enumerate(['patrick','Anne','bob'],1):
    comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (?,?,0,?)',(i,m+'@essai.fr',t)); comptes.db().execute('INSERT INTO jetons VALUES (?,?,?,?)',(comptes._h('J'+m),i,t,t))`);
    const T = await troncons(), A = await appli({ viewport: { width: 760, height: 560 } }, 'Jpatrick');
    await A.setInputFiles('#gpxfile', T.slice(0, 3)); await A.waitForFunction(() => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes('3/4')), null, { timeout: 300000 });
    await courses(A); await A.waitForSelector('.raadm'); await A.click('.raadm summary');
    ok('parcours incomplet : pas choisissable', /il manque 1/.test(await A.textContent('#raParc')) && await A.locator('#raParc option[disabled]').count() === 1);
    await A.setInputFiles('#gpxfile', [T[3]]); await A.waitForFunction(() => [...document.querySelectorAll('#raParc option')].some(e => /Grand tour/.test(e.textContent) && !e.disabled), null, { timeout: 200000 });
    if (await A.evaluate(() => document.querySelector('section[data-tab=courses]').hidden)) await courses(A);
    if (!await A.evaluate(() => document.querySelector('.raadm').open)) await A.click('.raadm summary');
    ok('n\'importe quel parcours : Cap Corse et série proposés', await A.locator('#raParc option').count() === 2);
    await A.selectOption('#raParc', { label: (await A.locator('#raParc option', { hasText: 'Grand tour' }).textContent()) }); await A.fill('#raTitre', 'La grande boucle');
    await A.evaluate(() => { const d = new Date(Date.now() - 60000), f = (n) => String(n).padStart(2, '0'); document.getElementById('raJour').value = `${d.getFullYear()}-${f(d.getMonth() + 1)}-${f(d.getDate())}`; document.getElementById('raHeure').value = `${f(d.getHours())}:${f(d.getMinutes())}`; });
    if (CAPT) await A.locator('.raadm').screenshot({ path: CAPT + '/organisateur.png' });
    await A.click('[data-ra=publier]'); await A.waitForFunction(() => /Course publiée/.test(document.getElementById('raidBox').textContent), null, { timeout: 200000 });
    const id = (await get('')).raids[0].id, K = await get(`/${id}/carte`); ok('course publiée, 4 tronçons avec leur tracé', K.phase === 'encours' && K.tr.length === 4 && K.tr.every(x => x.p.length > 20), K.phase);
    ok('tracé fin plus détaillé', (await get(`/${id}/trace/2`)).p.length > K.tr[1].p.length * 2);

    const p = await appli({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: CAPT ? 2 : 1 }, 'JAnne'); await courses(p);
    await p.click('[data-ra=inscrire]'); await p.waitForSelector('[data-ra=partir]'); await p.click('[data-ra=partir]');
    ok('sans home-trainer : pas de départ', await p.evaluate(() => !document.querySelector('section[data-tab=appareils]').hidden && document.getElementById('hud').hidden));
    await trainer(p); await courses(p); await p.click('[data-ra=partir]'); await roule(p); await p.waitForTimeout(45000);
    ok('parcours prêté : absent de Mes parcours', await p.evaluate(() => new Promise(r => { const q = indexedDB.open('simvelo'); q.onsuccess = () => { const d = q.result, s = [...d.objectStoreNames][0], g = d.transaction(s).objectStore(s).get('libindex'); g.onsuccess = () => { d.close(); r(!g.result?.length); }; }; q.onerror = () => r('?'); })));
    await p.evaluate(() => { window.__coupe = 1; }); await p.waitForTimeout(1500); const f1 = await p.evaluate(() => __dbg.bike.s); await p.waitForTimeout(3000); ok('home-trainer débranché : la balise attend', Math.abs(await p.evaluate(() => __dbg.bike.s) - f1) < .5); await p.evaluate(() => { window.__coupe = 0; }); await p.waitForTimeout(1500);
    await terminer(p); const s1 = await p.evaluate(() => __dbg.bike.s); let M = await get(`/${id}/moi`, 'JAnne');
    ok('trace du jour reçue, place au mètre près', M.sorties.length === 1 && M.n === 1 && Math.abs(M.s - s1) < 1 && M.sorties[0].points > 20, [M.s, s1, M.sorties]);
    ok('écran de fin : « repartira exactement d\'ici »', /repartira exactement/.test(await p.textContent('#raidFinTxt')) && await p.evaluate(() => document.getElementById('memBox').hidden && document.getElementById('raidFinStv').hidden));
    if (CAPT) await p.screenshot({ path: CAPT + '/fin-de-sortie.png' });
    // le lendemain, appli rouverte
    await p.reload(); await pret(p); await trainer(p); await courses(p); await p.waitForSelector('[data-ra=partir]'); if (CAPT) await p.locator('#raidBox').screenshot({ path: CAPT + '/course-telephone.png' });
    await p.click('[data-ra=partir]'); await roule(p); const s2 = await p.evaluate(() => __rec.s0 ?? __dbg.bike.s); ok('le lendemain : on repart du même endroit', Math.abs(s2 - s1) < 15, [s1, s2]);
    // appli tuée en roulant : la trace est récupérée à l'ouverture suivante
    await p.waitForTimeout(32000); await p.reload(); await pret(p); await courses(p); await p.waitForFunction(() => !localStorage.getItem('simvelo:raidsortie'), null, { timeout: 30000 }); M = await moi(id, M => M.sorties.length === 2);
    ok('appli fermée en roulant : trace récupérée', M.sorties.length === 2 && M.s > s1 + 50, [M.s, s1, M.sorties.length]);
    // fin du tronçon 1 : passage au 2 en roulant
    const L1 = K.tr[0].m; py(`raid.db().execute('UPDATE inscrits SET s=?, m=? WHERE compte=2',(${L1}-1500,${L1}-1500))`);
    await trainer(p); await p.reload(); await pret(p); await trainer(p); await courses(p); await p.waitForSelector('[data-ra=partir]'); await p.click('[data-ra=partir]'); await roule(p);
    await p.waitForFunction(() => __dbg.route()?.serie?.n === 2, null, { timeout: 400000 }); await p.waitForTimeout(12000); await act(p, 'menu');
    M = await moi(id, M => M.sorties.length === 3); ok('tronçon suivant enchaîné, retour au menu compté', M.n === 2 && M.sorties.length === 3 && M.s > 20, [M.n, M.s, M.sorties.length]);
    ok('tronçon fini effacé de l\'appareil', await p.evaluate(() => new Promise(r => { const q = indexedDB.open('simvelo'); q.onsuccess = () => { const d = q.result, s = [...d.objectStoreNames][0], g = d.transaction(s).objectStore(s).get('pretindex'); g.onsuccess = () => { d.close(); r(g.result.filter(x => x.src === 'raid').every(x => +x.ref.split(':')[1] >= 2)); }; }; })));
    // « Reprendre la sortie » : toujours dans la course
    await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelector('.mnav [data-tab=rouler]').click()); await p.waitForSelector('#sessGo', { state: 'visible' }); await p.evaluate(() => document.getElementById('sessGo').click()); await roule(p); await p.waitForTimeout(15000); await terminer(p);
    const M2 = await moi(id, x => x.sorties.length === 3 && x.sorties[2].points > M.sorties[2].points); ok('« Reprendre » : même sortie, prolongée', M2.sorties.length === 3 && M2.s > M.s && M2.sorties[2].points > M.sorties[2].points, [M.s, M2.s, M2.sorties.length]);
    // arrivée
    const x4 = K.tr[3]; py(`raid.db().execute('UPDATE inscrits SET n=4, s=?, m=? WHERE compte=2',(${x4.m}-450,${x4.m0 + x4.m}-450))`);
    await p.reload(); await pret(p); await trainer(p); await courses(p); await p.waitForSelector('[data-ra=partir]'); await p.click('[data-ra=partir]'); await roule(p);
    await p.waitForFunction(() => !document.getElementById('raidFinStv').hidden, null, { timeout: 300000 }); M = await moi(id, M => M.arrivee && M.sorties.length === 4); ok('arrivée enregistrée', !!M.arrivee && M.sorties.length === 4 && Math.abs(M.fait - K.m) < 1, M);
    if (CAPT) await p.screenshot({ path: CAPT + '/arrivee.png' });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.evaluate(() => document.getElementById('raidFinStv').click())]), fit = fs.readFileSync(await dl.path()), somme = M.sorties.reduce((a, x) => a + x.d, 0), pts = M.sorties.reduce((a, x) => a + x.points, 0);
    // FIT : enregistrements de 25 octets (local 3) après les en-têtes ; on lit le dernier et le premier
    const recs = []; { let o = 14 + 6 + 15 + 1 + 1 + 2 + 2 + 4 + 4; const def = {}; o = 14; while (o < fit.length - 2) { const h = fit[o]; if (h & 0x40) { const n = fit[o + 5]; let t = 1; for (let i = 0; i < n; i++) t += fit[o + 7 + i * 3]; def[h & 15] = t; o += 6 + n * 3; } else { if (h === 3) recs.push([fit.readUInt32LE(o + 1), fit.readInt32LE(o + 5), fit.readUInt32LE(o + 15)]); o += def[h]; } } }
    ok('trace totale : toutes les sorties bout à bout', dl.suggestedFilename() === 'la-grande-boucle-trace-totale.fit' && recs.length === pts && Math.abs(recs.at(-1)[2] / 100 - somme) < 3 && recs.every((r, i) => !i || (r[0] >= recs[i - 1][0] && r[0] - recs[i - 1][0] <= 30 && r[2] >= recs[i - 1][2])), [dl.suggestedFilename(), recs.length, pts, recs.at(-1), somme]);
    ok('trace totale : ne commence pas à la même seconde que la première sortie', recs[0][0] + 631065600 !== Math.round(M.sorties[0].debut));
    // carte des balises
    await p.evaluate(() => document.getElementById('raidFinMap').click()); await p.waitForFunction(() => /Vous/.test(document.querySelector('#raidCarte ol').textContent)); await p.waitForTimeout(2500);
    ok('carte : classement et fiche', /arrivé le/.test(await p.textContent('#raidCarte ol')) && /1er sur 1/.test(await p.textContent('#raidCarte .rfiche')), await p.textContent('#raidCarte .rfiche'));
    await p.click('#raidCarte [data-a=pres]'); await p.waitForTimeout(3000); ok('carte zoomée : tracé fin demandé', fs.readFileSync(D + '/requetes.txt', 'utf8').includes(`/api/raids/${id}/trace/`));
    await p.evaluate(() => document.querySelector('#raidCarte [data-a=fermer]').click()); ok('carte fermée', await p.evaluate(() => document.getElementById('raidCarte').hidden));
  } catch (e) { ok('essai interrompu', false, String(e).slice(0, 600)); }
  finally { srv.kill(); await b.close(); }
  process.exit(ko ? 1 : 0);
})();
