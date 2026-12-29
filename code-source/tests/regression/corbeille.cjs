// Corbeille (13.09, serveur 1.17.0 ; Patrick, 2026-12-29 : BikingMan 555 supprimé par erreur). Deux appareils du même compte, vrai serveur :
// supprimer, récupérer depuis l'autre appareil, sans réseau, effacer pour de bon, 30 jours passés, place du compte ; puis avec un
// serveur d'avant la 1.17.0 et sans compte. CAPT=dossier : captures.
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const URL0 = process.env.URL0 || 'http://localhost:8765/', CAPT = process.env.CAPT, SRV = path.join(__dirname, '../../../serveur');
let ko = 0; const ok = (c, m, x) => { console.log((c ? 'OK     ' : 'ÉCHEC  ') + m + (c ? '' : ' : ' + JSON.stringify(x))); if (!c) ko = 1; };
const PORT = +(process.env.PORT_SRV || 8797), D = fs.mkdtempSync(path.join(os.tmpdir(), 'corb-'));
const py = (code) => execFileSync('python3', ['-c', `import os,sys,time,json\nos.environ['SIMVELO_DONNEES']=${JSON.stringify(D)}\nsys.path.insert(0,${JSON.stringify(SRV)})\nimport comptes as K, synchro as S\n${code}`], { encoding: 'utf8' }).trim();
let ancien = false, coupe = false;
async function appareil(b, nom, jeton, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: CAPT ? 2 : 1, locale: 'fr-FR', ...opts });
  await ctx.route('https://convertir.briko-bike.com/**', async (route) => {
    const q = route.request(), u = new URL(q.url()), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (coupe) return route.abort();
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    // serveur 1.15.1 : pas d'adresse « corbeille », rien dans la liste, suppression définitive
    if (ancien && u.pathname === '/api/synchro/corbeille') return route.fulfill({ status: 404, headers: H, contentType: 'application/json', body: '{"erreur":"introuvable"}' });
    const h = q.headers(); delete h.origin; delete h['user-agent']; delete h.host; delete h['content-length'];
    const r = await fetch(`http://127.0.0.1:${PORT}${u.pathname}${u.search}`, { method: q.method(), headers: h, body: ['GET', 'HEAD'].includes(q.method()) ? undefined : q.postDataBuffer() || '' });
    let body = Buffer.from(await r.arrayBuffer());
    if (ancien && u.pathname === '/api/synchro') { const o = JSON.parse(body); delete o.corbeille; body = JSON.stringify(o); }
    if (ancien && /supprimer$/.test(u.pathname)) { py(`c=1\nwith S._verrou(c):\n i=S._index(c); S._effacer_de_corbeille(c,i,list(i['corbeille']))`); body = '{"ok":true}'; }
    return route.fulfill({ status: r.status, headers: H, contentType: r.headers.get('content-type') || 'application/json', body });
  });
  await ctx.addInitScript((j) => { if (j) localStorage.setItem('simvelo:jeton', j); localStorage.setItem('simvelo:noacct', '1'); Element.prototype.requestFullscreen = () => Promise.resolve(); window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 2500); }, jeton);
  const p = await ctx.newPage(); p.nom = nom; p.on('pageerror', e => ok(false, nom + ' : erreur JavaScript', String(e)));
  p.on('dialog', d => { p.dit = d.message(); d.accept(); });
  await ouvrir(p); return p;
}
const ouvrir = async (p) => { await p.goto(URL0 + '?tod=noon'); await p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 90000 }); await p.waitForTimeout(4000); await p.evaluate(() => document.querySelector('.mnav [data-tab=parcours]')?.click()); };
const noms = (p) => p.evaluate(() => [...document.querySelectorAll('#lib .libname')].map(e => e.textContent));
const corb = (p) => p.evaluate(() => { const b = document.getElementById('corbBtn'); if (b.getAttribute('aria-expanded') !== 'true') b.click(); return document.getElementById('corbBox').hidden ? [] : [...document.querySelectorAll('.corbitem')].map(e => e.textContent); });
const attendre = async (p, f, c, m) => { let l; for (let i = 0; i < 60; i++) { l = await f(p); if (c(l)) break; await p.waitForTimeout(500); } ok(c(l), `${p.nom} : ${m}`, l); };
const synchro = async (p) => { for (let k = 0; k < 2; k++) {
  const avant = await p.evaluate(() => JSON.parse(localStorage.getItem('simvelo:synclast') || '{}').at || 0);
  await p.evaluate(() => document.getElementById('acctSyncBtn').click());
  await p.waitForFunction((a) => (JSON.parse(localStorage.getItem('simvelo:synclast') || '{}').at || 0) > a, avant, { timeout: 90000 }); await p.waitForTimeout(800);
} };
const clic = (p, sel, nom, bouton) => p.evaluate(([sel, nom, bouton]) => { const r = [...document.querySelectorAll(sel)].find(r => r.textContent.includes(nom)); [...r.querySelectorAll('button')].find(b => b.textContent.includes(bouton)).click(); }, [sel, nom, bouton]);
const suppr = (p, nom) => clic(p, '#lib .librow', nom, '✕'), repr = (p, nom) => clic(p, '.corbitem', nom, 'Récupérer'), effa = (p, nom) => clic(p, '.corbitem', nom, '✕');
const a = (l, n) => l.filter(x => x.includes(n)).length;
const compte = () => JSON.parse(py(`v=S.vue(1);print(json.dumps({'p':len(v['parcours']),'c':len(v['corbeille']),'u':v['place']['utilise'],'f':len(os.listdir(os.path.join(S._dossier(1),'parcours')))}))`));
const capt = async (p, n) => { if (CAPT) { await p.evaluate(() => document.querySelector('.mnav [data-tab=parcours]').click()); await p.waitForTimeout(600); await p.evaluate(() => document.getElementById('corbBox').scrollIntoView({ block: 'end' })); await p.waitForTimeout(400); await p.screenshot({ path: `${CAPT}/${n}.png` }); } };
(async () => {
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), PORT, D], { stdio: ['ignore', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (let i = 0; i < 100 && !await fetch(`http://127.0.0.1:${PORT}/api/sante`).then(() => 1, () => 0); i++) await new Promise(r => setTimeout(r, 200));
    const J = py(`t=time.time();c=K.db();c.execute("INSERT INTO comptes (email,cree) VALUES ('a@b.fr',?)",(t,));c.execute("INSERT INTO jetons VALUES (?,1,?,?)",(K._h('J1'),t,t));c.commit();print('J1')`);
    let g, sib = 'Siblas'; const S = __dirname + '/packs/siblas.simvelo', importer = async (p, f) => { await p.setInputFiles('#gpxfile', f); await p.waitForTimeout(5000); };
    if (process.env.LOT !== 'seul') {
    const T = await require('./troncons-fabriques.cjs')();
    const A = await appareil(b, 'PC', J);
    await importer(A, T); await importer(A, S); await synchro(A);
    let l = await noms(A); console.log('au départ', l, compte()); g = l.find(x => /4\/4/.test(x)).split(' · ')[0];
    const B = await appareil(b, 'téléphone', J, { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: CAPT ? 2 : 1 }); await synchro(B);
    await attendre(B, noms, l => a(l, g) === 1 && a(l, sib) === 1, 'reçoit les parcours');
    // 1. supprimé sur le PC, récupéré depuis le téléphone
    await suppr(A, g); await attendre(A, noms, l => !a(l, g), 'parcours en 4 tronçons retiré'); ok(/30 jours/.test(A.dit), 'la question annonce les 30 jours', A.dit);
    await attendre(A, corb, l => a(l, g) === 1 && /4\/4 tronçons/.test(l[0]) && /récupérable jusqu'au/.test(l[0]) && !/sur cet appareil/.test(l[0]), 'une seule ligne dans la corbeille, gardée par le compte');
    let c = compte(); ok(c.p === 1 && c.c === 4 && c.f === 5 && c.u === fs.statSync(S).size, 'compte : 4 tronçons à la corbeille, hors de la place utilisée', c);
    await capt(A, 'pc-corbeille'); await synchro(B); await attendre(B, noms, l => !a(l, g), 'retiré aussi ici'); await attendre(B, corb, l => a(l, g) === 1, 'visible dans la corbeille d\'ici'); await capt(B, 'telephone-corbeille');
    ok(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.corbitem button')].every(e => e.getBoundingClientRect().right <= innerWidth)), 'téléphone : rien ne dépasse de l\'écran');
    await repr(B, g); await attendre(B, noms, l => a(l, g) === 1 && l.some(x => x.includes('4/4')), 'récupéré en entier'); await attendre(B, corb, l => !l.length, 'corbeille vide');
    const msg = await B.evaluate(() => document.getElementById('corbSt').textContent); ok(/de retour/.test(msg), 'message de retour', msg); await capt(B, 'telephone-recupere');
    await synchro(A); await attendre(A, noms, l => a(l, g) === 1 && l.some(x => x.includes('4/4')), 'revenu tout seul sur le PC');
    // 2. supprimé sans réseau : ne revient pas, puis passe à la corbeille du compte
    coupe = true; await suppr(A, sib); await attendre(A, noms, l => !a(l, sib), 'sans réseau, retiré'); await attendre(A, corb, l => a(l, sib) === 1 && /sur cet appareil/.test(l[0]), 'sans réseau, gardé par l\'appareil');
    coupe = false; await synchro(A); await attendre(A, noms, l => !a(l, sib), 'réseau revenu : ne revient pas dans la liste'); c = compte(); ok(c.c === 1 && c.p === 4, 'réseau revenu : à la corbeille du compte', c);
    // 3. supprimé sans réseau puis récupéré aussitôt
    coupe = true; await suppr(A, g); await attendre(A, noms, l => !a(l, g), 'sans réseau, tronçons retirés'); await attendre(A, corb, l => a(l, g) === 1, 'dans la corbeille'); await repr(A, g); await attendre(A, noms, l => a(l, g) === 1, 'récupéré sans réseau'); coupe = false;
    await synchro(A); c = compte(); ok(c.p === 4 && c.c === 1, 'compte inchangé', c);
    // 4. le même fichier ajouté à nouveau sort de la corbeille
    await importer(A, S); await synchro(A); await attendre(A, corb, l => !l.length, 'même fichier ajouté à nouveau : plus dans la corbeille'); c = compte(); ok(c.p === 5 && !c.c && c.f === 5, 'compte : revenu', c);
    // 5. effacer pour de bon
    await suppr(A, sib); await attendre(A, corb, l => a(l, sib) === 1, 'à la corbeille'); await effa(A, sib); await attendre(A, corb, l => !l.length, 'effacé pour de bon'); c = compte(); ok(c.p === 4 && !c.c && c.f === 4, 'compte : fichier effacé', c);
    // 5 bis. supprimé par une ancienne version de l'appli (un tronçon à la fois, sans fiche)
    py(`for h in list(S._index(1)['parcours']): S.supprimer_parcours(1,h)`); await synchro(A); await attendre(A, corb, l => l.length === 1 && l[0].startsWith('Grand tour (4)'), 'supprimé par une ancienne version : une seule ligne');
    await repr(A, g); await attendre(A, noms, l => a(l, g) === 1 && l.some(x => x.includes('4/4')), 'récupéré en entier');
    // 6. trente jours passés ; place pleine : tout ou rien
    await suppr(A, g); await attendre(A, corb, l => a(l, g) === 1, 'à la corbeille'); await A.waitForTimeout(1500);
    c = py(`S._maxi=lambda c: 1000\ni=S._index(1);hs=list(i['corbeille'])\nprint(S.action_corbeille(1,{'action':'restaurer','h':hs})[0], len(S._index(1)['corbeille']))`); ok(/^507.* 4$/.test(c), 'place pleine : refusé, rien de perdu', c);
    py(`i=S._index(1)\nfor p in i['corbeille'].values(): p['supprime']-=29*86400\nS._sauver(1,i)`); c = compte(); ok(c.c === 4, '29 jours : toujours là', c);
    py(`i=S._index(1)\nfor p in i['corbeille'].values(): p['supprime']-=2*86400\nS._sauver(1,i)\nS.nettoyer_corbeilles()`); c = compte(); ok(!c.c && !c.f, '31 jours : effacé du serveur', c);
    await synchro(A); await attendre(A, corb, l => !l.length, '31 jours : plus dans la corbeille'); await synchro(B); await B.context().close();
    // 7. serveur d'avant la 1.17.0 : chaque appareil garde ce qu'il avait
    ancien = true; await importer(A, T); await synchro(A); const C = await appareil(b, 'tablette', J); await synchro(C); await attendre(C, noms, l => a(l, g) === 1, 'ancien serveur, parcours reçu');
    await suppr(A, g); await attendre(A, corb, l => a(l, g) === 1 && /sur cet appareil/.test(l[0]), 'ancien serveur, gardé par l\'appareil'); await A.waitForTimeout(3000); c = compte(); ok(!c.p, 'ancien serveur : supprimé du compte', c);
    await synchro(C); await attendre(C, noms, l => !a(l, g), 'ancien serveur, retiré'); await attendre(C, corb, l => a(l, g) === 1, 'ancien serveur, gardé ici aussi');
    await repr(C, g); await attendre(C, noms, l => a(l, g) === 1, 'ancien serveur, récupéré'); await synchro(C); c = compte(); ok(c.p === 4, 'ancien serveur : renvoyé au compte', c);
    await synchro(A); await attendre(A, noms, l => a(l, g) === 1 && l.some(x => x.includes('4/4')), 'ancien serveur, revenu'); await attendre(A, corb, l => !l.length, 'ancien serveur, corbeille vide'); ancien = false; await A.context().close(); await C.context().close();
    }
    // 8. sans compte, fermeture de l'appli entre les deux
    const N = await appareil(b, 'sans compte', ''); await importer(N, S); await attendre(N, noms, l => a(l, sib) === 1, 'parcours ajouté'); if (ko) console.log(await N.evaluate(() => document.getElementById('err').textContent + ' | ' + document.getElementById('menu').dataset.page)); await suppr(N, sib); await attendre(N, noms, l => !a(l, sib), 'retiré'); await ouvrir(N); await attendre(N, corb, l => a(l, sib) === 1, 'toujours à la corbeille après réouverture'); await repr(N, sib); await attendre(N, noms, l => a(l, sib) === 1, 'récupéré');
    await suppr(N, sib); await attendre(N, corb, l => a(l, sib) === 1, 'à nouveau à la corbeille');
    await N.evaluate(() => new Promise((res) => { const r = indexedDB.open('simvelo', 1); r.onsuccess = () => { const s = r.result.transaction('packs', 'readwrite').objectStore('packs'), g = s.get('corbindex'); g.onsuccess = () => { for (const e of g.result) e.supprime -= 31 * 86400000; s.put(g.result, 'corbindex').onsuccess = res; }; }; }));
    await ouvrir(N); await attendre(N, corb, l => !l.length, '31 jours : effacé'); const reste = await N.evaluate(() => new Promise((res) => { const r = indexedDB.open('simvelo', 1); r.onsuccess = () => { const g = r.result.transaction('packs').objectStore('packs').getAllKeys(); g.onsuccess = () => res(g.result.filter(k => /^lib:/.test(k)).length); }; })); ok(reste === 0, 'sans compte : place rendue', reste);
  } catch (e) { ok(false, 'essai interrompu', String(e.stack || e)); }
  await b.close(); srv.kill(); fs.rmSync(D, { recursive: true, force: true }); process.exit(ko);
})();
