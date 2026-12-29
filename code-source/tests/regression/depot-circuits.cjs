// Fichiers .simvelo déposés dans l'appli par l'administrateur (serveur 1.19.0) : sur un dossier, dans la page, dossier Windows entier, puis « Publier ».
// Vrai glisser-déposer du navigateur (CDP), derrière la fausse protection d'o2switch. CAPT=dossier : captures. Page de l'appli sur le port 8765.
const { chromium, devices } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const PORT = '8797', S = 'http://localhost:' + PORT, DEP = 'http://localhost:8765/', CAPT = process.env.CAPT;
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'dep-')), SRV = path.join(__dirname, '../../../serveur'), P = path.join(__dirname, 'packs'), F = path.join(D, 'fichiers'); fs.mkdirSync(F);
  const py = (code) => execFileSync('python3', ['-c', `import os,sys,time,json\nos.environ['SIMVELO_DONNEES']=${JSON.stringify(D)}\nsys.path.insert(0,${JSON.stringify(SRV)})\nimport comptes,circuits\n${code}`], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(D, 'reglages.json'), JSON.stringify({ admins: ['patrick@essai.fr'] }));
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), PORT, D], { stdio: ['ignore', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const liste = async (j) => (await fetch(S + '/api/circuits', { headers: j ? { Authorization: 'Bearer ' + j } : {} })).json();
  const envoyer = (u, j, body) => fetch(S + '/api/circuits/' + u, { method: 'PUT', body, headers: j ? { Authorization: 'Bearer ' + j } : {} }).then(r => r.status);
  try {
    for (let i = 0; i < 100 && !await fetch(S + '/api/sante').then(() => 1, () => 0); i++) await new Promise(r => setTimeout(r, 200));
    py(`t=time.time()
for i,m in enumerate(['patrick','autre'],1):
    comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (?,?,0,?)',(i,m+'@essai.fr',t)); comptes.db().execute('INSERT INTO jetons VALUES (?,?,?,?)',(comptes._h('J'+m),i,t,t))
for n in ['Alpes','Pyrénées']: circuits.action({'action':'dossier-creer','nom':n})
import struct
from simvelo.packcrypt import decrypt_pack, encrypt_pack
b=decrypt_pack(open(${JSON.stringify(path.join(P, 'siblas.simvelo'))},'rb').read()); L=struct.unpack('<I',b[8:12])[0]; base=min(x['offset'] for x in json.loads(b[12:12+L])['sections'].values())
def fab(f,nom,serie=None):
    h=json.loads(b[12:12+L]); h['name']=nom; fin=len(json.dumps(h))+400; fin+=-(12+fin)%4
    if serie: h['serie']=serie
    for x in h['sections'].values(): x['offset']+=12+fin-base
    j=json.dumps(h).encode().ljust(fin); open(${JSON.stringify(F)}+'/'+f,'wb').write(encrypt_pack(b'SIMVELO1'+struct.pack('<I',len(j))+j+b[base:]))
for i in range(1,13): fab('col-%02d.simvelo'%i,'Col n° %d'%i)
for n in (1,2): fab('tour-%d.simvelo'%n,'Grand tour - tronçon %d/2'%n,dict(id='gt',n=n,total=2,km0=0.8*(n-1),km_total=1.6,nom='Grand tour'))
fab('seul-1.simvelo','Seul 1/3',dict(id='sl',n=1,total=3,km0=0,km_total=3,nom='Incomplet'))`);
    const col = (n) => path.join(F, `col-${String(n).padStart(2, '0')}.simvelo`), tour = [1, 2].map(n => path.join(F, `tour-${n}.simvelo`));
    fs.writeFileSync(path.join(F, 'photo.jpg'), 'x'); fs.writeFileSync(path.join(F, 'abime.simvelo'), 'SIMVELO2' + 'x'.repeat(300));
    ok('envoi refusé sans compte', await envoyer('ajouter', '', fs.readFileSync(col(1))) === 403); ok('envoi refusé à un autre compte', await envoyer('ajouter', 'Jautre', fs.readFileSync(col(1))) === 403);
    ok('publication refusée à un autre compte', await envoyer('publier', 'Jautre', '{"ids":[]}') === 403); ok('dossier inconnu refusé', await envoyer('ajouter?dossier=zz', 'Jpatrick', fs.readFileSync(col(1))) === 404 && !(await liste('Jpatrick')).circuits.length);
    const appli = async (opts, jeton) => {
      const cx = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: CAPT ? 2 : 1, ...opts });
      await cx.addInitScript(([s, j]) => { Element.prototype.requestFullscreen = () => Promise.resolve(); localStorage.setItem('simvelo:convSrv', s); if (j) localStorage.setItem('simvelo:jeton', j); localStorage.setItem('simvelo:secu', '1'); localStorage.setItem('simvelo:noacct', '1'); localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse' })); sessionStorage.setItem('simvelo:bvFait', '1'); }, [S, jeton]);
      await cx.route(/^https:\/\//, r => r.abort()); const q = await cx.newPage(); q.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
      await q.goto(DEP + '?tod=noon'); await q.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await q.evaluate(() => { __renderer.render = () => {}; });
      await q.click('.mnav [data-tab=parcours]'); return q;
    };
    const q = await appli({ viewport: { width: 1280, height: 860 } }, 'Jpatrick'), cdp = await q.context().newCDPSession(q), msg = () => q.textContent('.cpa span');
    await q.click('#cpRow'); await q.waitForSelector('.cpd'); ok('aucun circuit : la page s\'ouvre et montre les dossiers vides', await q.locator('.cpd').count() === 2 && /Vide/.test(await q.locator('.cpd').first().textContent()));
    const glisser = async (loc, files, lacher = true) => {
      const r = await loc.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, data = { items: [], files, dragOperationsMask: 1 };
      for (const type of ['dragEnter', 'dragOver', ...(lacher ? ['drop'] : [])]) await cdp.send('Input.dispatchDragEvent', { type, x, y, data });
    };
    const fini = () => q.waitForFunction(() => { const m = document.querySelector('.cpa span').textContent; return !/^Envoi|^Glissez/.test(m); }, null, { timeout: 60000 }).then(() => q.waitForTimeout(700));
    const alpes = q.locator('.cpd', { hasText: 'Alpes' }), pyr = q.locator('.cpd', { hasText: 'Pyrénées' });
    await glisser(alpes, [col(1)], false); ok('dossier visé mis en évidence', await alpes.evaluate(x => x.classList.contains('vise'))); if (CAPT) await q.screenshot({ path: CAPT + '/depot-survol.png' });
    await glisser(alpes, [...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(col), ...tour, path.join(F, 'photo.jpg'), path.join(F, 'abime.simvelo')]); await fini();
    const m = await msg(); ok('10 cols et un parcours en 2 tronçons = 11 circuits, les autres fichiers signalés', /^11 circuits reçus dans « Alpes »\. 1 fichier ignoré .* 1 fichier refusé/.test(m), m); ok('le fichier refusé est nommé', /abime\.simvelo : fichier illisible/.test(await q.textContent('.cpa ul')));
    let L = await liste('Jpatrick'); const A = L.dossiers.find(d => d.nom === 'Alpes').id, Y = L.dossiers.find(d => d.nom === 'Pyrénées').id;
    ok('rangés dans le dossier, à leur nom, en brouillon', L.circuits.length === 11 && L.circuits.every(c => c.dossier === A && !c.publie) && L.circuits.some(c => c.nom === 'Grand tour' && c.n === 2) && L.circuits.some(c => c.nom === 'Col n° 10'), L.circuits.map(c => c.nom));
    if (CAPT) await q.screenshot({ path: CAPT + '/depot-recu.png' });
    // mêmes fichiers une 2e fois : rien en double ; déposés sur un autre dossier : ils y passent
    await glisser(pyr, [col(1), col(11)]); await q.waitForFunction(() => /déjà/.test(document.querySelector('.cpa span').textContent), null, { timeout: 30000 }); await q.waitForTimeout(700); L = await liste('Jpatrick');
    ok('fichier déjà reçu : pas de double, déplacé dans le nouveau dossier', L.circuits.length === 12 && L.circuits.filter(c => c.nom === 'Col n° 1').length === 1 && L.circuits.filter(c => c.dossier === Y).length === 2, await msg());
    // dossier ouvert : le dépôt n'importe où dans la page y va ; dossier Windows entier ; tronçons manquants signalés
    const W = path.join(D, 'Mes cols'); fs.mkdirSync(path.join(W, 'sous'), { recursive: true }); fs.copyFileSync(col(12), path.join(W, 'sous', 'col.simvelo')); fs.copyFileSync(path.join(F, 'seul-1.simvelo'), path.join(W, 'seul.simvelo'));
    await pyr.click(); await glisser(q.locator('.cpc').first(), [W]); await q.waitForFunction(() => /2 circuits reçus/.test(document.querySelector('.cpa span').textContent), null, { timeout: 30000 }); await q.waitForTimeout(700); L = await liste('Jpatrick');
    ok('dossier Windows déposé dans un dossier ouvert', L.circuits.find(c => c.nom === 'Col n° 12')?.dossier === Y); ok('tronçons manquants signalés', /Incomplet \(1 sur 3\)/.test(await q.locator('section[data-tab=circuits] > .note').textContent()), L.incomplets);
    ok('cartes marquées Brouillon', await q.locator('.cpc:visible .cpb.brouillon').count() === 3); if (CAPT) await q.screenshot({ path: CAPT + '/depot-dossier.png' });
    // publier : seulement ce dossier, puis le reste
    await q.click('.cpa button:has-text("Publier les 3 brouillons")'); await q.waitForFunction(() => /3 circuits publiés/.test(document.querySelector('.cpa span').textContent)); await q.waitForTimeout(500); L = await liste('Jpatrick');
    ok('publiés : ceux du dossier ouvert seulement', L.circuits.filter(c => c.publie).length === 3 && L.circuits.filter(c => c.publie).every(c => c.dossier === Y)); ok('plus de bouton Publier dans ce dossier', !await q.locator('.cpa button:has-text("Publier")').isVisible());
    ok('fermée : les autres ne voient rien', !(await liste('Jautre')).circuits.length); py(`circuits.action({'action':'ouvrir'})`);
    const pub = await liste('Jautre'); ok('ouverte : les autres voient les publiés, ni brouillon, ni dossier vide, ni manque', pub.circuits.length === 3 && pub.dossiers.length === 1 && !pub.admin && !pub.incomplets, pub);
    // coupure de réseau pendant l'envoi : repris sans perte
    await q.click('#mRetour'); let n = 0; await q.route('**/api/circuits/ajouter*', r => ++n === 1 ? r.abort() : r.continue()); await q.setInputFiles('.cpa input', [path.join(P, 'calanques.simvelo')]);
    await q.waitForFunction(() => /1 circuit reçu\./.test(document.querySelector('.cpa span').textContent), null, { timeout: 30000 }); ok('coupure de réseau : renvoyé tout seul (bouton Choisir des fichiers)', n === 2, n);
    // Mes parcours : fichiers déposés dans la liste = ajoutés ; parcours glissé sur un dossier Premium ; bouton ⛰️
    await q.waitForTimeout(700); await q.click('#mRetour'); await q.waitForTimeout(400); await glisser(q.locator('#lib .libitem').first(), [...tour, col(9)]); await q.waitForFunction(() => /Grand tour/.test(document.getElementById('lib').textContent) && /Col n° 9/.test(document.getElementById('lib').textContent), null, { timeout: 60000 }); ok('fichiers déposés dans Mes parcours : ajoutés à la liste', !await q.locator('.cppan').isVisible());
    await q.waitForTimeout(1500); await q.click('.mnav [data-tab=parcours]'); await q.waitForTimeout(500); py(`circuits.action({'action':'supprimer','id':next(k for k,v in circuits._tout()[1].items() if v['nom']=='Grand tour')})`);
    const src = q.locator('#lib .libitem', { hasText: 'Grand tour' }), r0 = await src.boundingBox(), pan = q.locator('.cppan');
    await q.mouse.move(r0.x + 40, r0.y + 18); await q.mouse.down(); await q.mouse.move(r0.x + 60, r0.y + 30, { steps: 4 }); await q.waitForTimeout(400); ok('parcours pris : les dossiers Premium apparaissent', /Déplacer « Grand tour »/.test(await pan.textContent()));
    const c0 = await pan.locator('.dev', { hasText: 'Pyrénées' }).boundingBox(); await q.mouse.move(c0.x + 60, c0.y + 20, { steps: 6 }); await q.waitForTimeout(150); if (CAPT) await q.screenshot({ path: CAPT + '/depot-mes-parcours.png' }); await q.mouse.up();
    await q.waitForFunction(() => /1 circuit reçu dans « Pyrénées »\. Retiré de Mes parcours/.test(document.querySelector('.cppan p').textContent), null, { timeout: 30000 }).catch(() => {}); L = await liste('Jpatrick');
    ok('parcours de 2 tronçons glissé sur le dossier : entier, en brouillon', L.circuits.some(c => c.nom === 'Grand tour' && c.n === 2 && c.dossier === Y && !c.publie), await pan.textContent()); await src.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {}); await q.locator('#corbBox').waitFor({ timeout: 10000 }).catch(() => {}); ok('déplacé : plus dans Mes parcours, dans la corbeille', await src.count() === 0 && await q.locator('#corbBox').isVisible(), await pan.textContent()); if (CAPT) await q.screenshot({ path: CAPT + '/depot-mes-parcours-fini.png' });
    // envoi refusé, puis vérification impossible : le parcours reste
    const neuf9 = q.locator('#lib .libitem', { hasText: 'Col n° 9' }), pousse = async (re) => { await pan.locator('button', { hasText: 'Fermer' }).click(); await neuf9.locator('.cpvers').click(); await pan.locator('.dev', { hasText: 'Pyrénées' }).click(); await q.waitForFunction((r) => new RegExp(r).test(document.querySelector('.cppan p').textContent), re, { timeout: 30000 }).catch(() => {}); };
    await q.unroute('**/api/circuits/ajouter*'); await q.route('**/api/circuits/ajouter*', r => r.abort()); await pousse('Il reste dans'); ok('envoi coupé : il reste dans Mes parcours', await neuf9.count() === 1 && /refusé/.test(await pan.textContent()), await pan.textContent()); await q.unroute('**/api/circuits/ajouter*');
    await q.route('**/api/circuits', r => r.abort()); await pousse('Il reste dans'); ok('vérification impossible : il reste dans Mes parcours', await neuf9.count() === 1, await pan.textContent()); await q.unroute('**/api/circuits');
    await pan.locator('button', { hasText: 'Fermer' }).click(); await q.locator('#lib .libitem', { hasText: 'Col n° 9' }).locator('.cpvers').click(); await pan.locator('.dev', { hasText: 'Pyrénées' }).click(); await q.waitForFunction(() => /déjà sur le serveur, rangé dans « Pyrénées »\. Retiré/.test(document.querySelector('.cppan p').textContent), null, { timeout: 30000 }).catch(() => {}); L = await liste('Jpatrick');
    ok('bouton ⛰️ : circuit déjà reçu, changé de dossier', L.circuits.filter(c => c.nom === 'Col n° 9').length === 1 && L.circuits.find(c => c.nom === 'Col n° 9').dossier === Y, await pan.textContent()); await neuf9.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {}); ok('doublon déjà rangé : enlevé de Mes parcours', await neuf9.count() === 0); await pan.locator('button', { hasText: 'Fermer' }).click();
    // fichier survolant la page : panneau aussi, et dépôt direct sur un dossier
    await glisser(q.locator('#lib .libitem').first(), [col(8)], false); await q.waitForTimeout(200); await glisser(pan.locator('.dev', { hasText: 'Pyrénées' }), [col(8)]); await q.waitForFunction(() => /déjà/.test(document.querySelector('.cppan p').textContent), null, { timeout: 30000 }).catch(() => {});
    ok('corbeille : le parcours déplacé peut revenir', await (async () => { await pan.locator('button', { hasText: 'Fermer' }).click(); await q.click('#corbBtn'); await q.locator('.corbitem', { hasText: 'Col n° 9' }).locator('.dev').first().click(); return neuf9.waitFor({ timeout: 15000 }).then(() => true, () => false); })());
    ok('fichier déposé sur un dossier depuis Mes parcours', (await liste('Jpatrick')).circuits.find(c => c.nom === 'Col n° 8').dossier === Y && !/Col n° 8/.test(await q.textContent('#lib')));
    const v = await appli({ ...devices['Pixel 7'] }, 'Jautre'); await v.click('#cpRow'); await v.waitForSelector('.cpc', { state: 'attached' }); ok('un autre compte n\'a pas la zone de dépôt', !await v.locator('.cpa').isVisible()); await v.click('#mRetour'); await v.setInputFiles('#gpxfile', [col(7)]); await v.waitForFunction(() => /Col n° 7/.test(document.getElementById('lib').textContent), null, { timeout: 60000 }); await v.click('.mnav [data-tab=parcours]'); ok('un autre compte n\'a pas le bouton ⛰️', await v.locator('.cpvers').count() > 0 && !await v.locator('.cpvers').first().isVisible());
    ok('aucun reste d\'envoi sur le serveur', !fs.readdirSync(path.join(D, 'circuits-premium')).some(f => /^envoi/.test(f)));
  } catch (e) { ok('essai interrompu', false, String(e.stack || e)); }
  finally { await b.close(); srv.kill(); }
  process.exit(ko ? 1 : 0);
})();
