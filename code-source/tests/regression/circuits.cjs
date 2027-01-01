// Circuits Premium (serveur 1.16.0) : page de Patrick dans un vrai navigateur (derrière la fausse protection d'o2switch), droits d'accès,
// photos ajoutées depuis un téléphone, page « Circuits Premium » de l'appli : rouler, prolonger, expirer, ne rien écraser. CAPT=dossier : captures. PHOTOS=a.jpg,b.jpg : photos des circuits. PORT : page de l'appli (8765 obligatoire).
const { chromium, devices } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const PORT = '8796', S = 'http://localhost:' + PORT, DEP = 'http://localhost:8765/', CAPT = process.env.CAPT, PHOTOS = (process.env.PHOTOS || '').split(',').filter(Boolean);
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'cir-')), SRV = path.join(__dirname, '../../../serveur'), P = path.join(__dirname, 'packs');
  const py = (code) => execFileSync('python3', ['-c', `import os,sys,time,json\nos.environ['SIMVELO_DONNEES']=${JSON.stringify(D)}\nsys.path.insert(0,${JSON.stringify(SRV)})\nimport comptes,stats,circuits\n${code}`], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(D, 'reglages.json'), JSON.stringify({ admins: ['patrick@essai.fr'] }));
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), PORT, D], { stdio: ['ignore', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const get = async (u, j) => { const r = await fetch(S + u, { headers: j ? { Authorization: 'Bearer ' + j } : {} }); return { s: r.status, j: await r.clone().json().catch(() => null), n: (await r.arrayBuffer()).byteLength }; };
  try {
    for (let i = 0; i < 100 && !await fetch(S + '/api/sante').then(() => 1, () => 0); i++) await new Promise(r => setTimeout(r, 200));
    const cle = py(`t=time.time()
for i,m in enumerate(['patrick','abonne','autre'],1):
    comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (?,?,0,?)',(i,m+'@essai.fr',t)); comptes.db().execute('INSERT INTO jetons VALUES (?,?,?,?)',(comptes._h('J'+m),i,t,t))
print(stats.cle())`);
    // parcours en 2 tronçons fabriqué à partir d'un vrai parcours : le 2e commence 100 points avant la fin du 1er (débordement)
    const T = [1, 2].map(i => path.join(D, `serie-${i}.simvelo`));
    py(`import struct
from simvelo.packcrypt import decrypt_pack, encrypt_pack
b=decrypt_pack(open(${JSON.stringify(path.join(P, 'ventoux-patrick.simvelo'))},'rb').read()); L=struct.unpack('<I',b[8:12])[0]; h=json.loads(b[12:12+L]); base=min(x['offset'] for x in h['sections'].values()); corps=b[base:]; S0={k:x['offset']-base for k,x in h['sections'].items()}; pts=h['route']['pts']
import math
d=sum(math.hypot((q[0]-p[0])*110540,(q[1]-p[1])*111320*math.cos(math.radians(p[0]))) for p,q in zip(pts[:4500],pts[1:4501]))/1000
for n,(a,z,km0) in enumerate([(0,4600,0),(4500,len(pts),d)],1):
    h['route']['pts']=pts[a:z]; h['serie']=dict(id='abc',n=n,total=2,km0=km0,km_total=42.7,nom='Le Ventoux par Bédoin'); h['dplus']=800; h['name']='Bédoin - tronçon %d/2'%n
    fin=len(json.dumps(h))+200; fin+=-(12+fin)%4
    for k in S0: h['sections'][k]['offset']=12+fin+S0[k]
    j=json.dumps(h).encode().ljust(fin)
    open(${JSON.stringify(D)}+'/serie-%d.simvelo'%n,'wb').write(encrypt_pack(b'SIMVELO1'+struct.pack('<I',len(j))+j+corps))`);
    ok('page refusée sans la clé', (await fetch(S + '/circuits-admin?cle=faux')).status === 403);
    ok('fichier refusé sans la clé', (await fetch(S + '/circuits-admin?cle=faux&a=pack&id=0123456789', { method: 'PUT', body: 'x' })).status === 403);
    const c = await b.newContext({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: CAPT ? 2 : 1, locale: 'fr-FR' }), p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript (page de Patrick)', false, String(e)));
    const U = S + '/circuits-admin?cle=' + cle, info = () => p.textContent('#info');
    await p.goto(U); ok('fermé au départ', /Rubrique fermée/.test(await p.textContent('body')));
    const ajouter = async (nom, region, texte, fichiers, gratuit) => {
      await p.click('.plus > summary');   // formulaire replié depuis le serveur 1.23.1
      await p.fill('#nouveau [name=nom]', nom); await p.fill('#nouveau [name=region]', region); await p.fill('#nouveau [name=texte]', texte);
      if (gratuit) await p.check('#nouveau [name=gratuit]'); await p.setInputFiles('#fic', fichiers.filter(f => f && /simvelo$/.test(f))); await p.setInputFiles('#pho', fichiers.filter(f => f && !/simvelo$/.test(f)));
      await Promise.all([p.waitForNavigation(), p.click('#nouveau button')]);
    };
    await ajouter('Montée du Ventoux depuis le Chalet Reynard', 'Provence', 'Les six derniers kilomètres dans la pierre blanche, puis retour au Chalet Reynard.', [path.join(P, 'ventoux-ar.simvelo'), PHOTOS[0]], true);
    ok('circuit ajouté en brouillon', /ajouté en brouillon/.test(await info()), await info());
    await ajouter('<b>Calanques</b>', 'Corse', 'Les roches rouges de Piana, au-dessus du golfe de Porto.', [path.join(P, 'calanques.simvelo'), PHOTOS[1]]);
    ok('nom affiché sans être exécuté', await p.locator('.h b', { hasText: '<b>Calanques</b>' }).count() === 1);
    // un seul tronçon sur 2 : ne peut pas être publié ; un tronçon d'un autre parcours est refusé
    await ajouter('', 'Provence', 'L\'ascension complète depuis Bédoin, puis la descente par la même route.', [T[0], PHOTOS[2]]);
    const carte = p.locator('.c', { has: p.locator('.h b', { hasText: 'Le Ventoux par Bédoin' }) });
    ok('tronçon manquant signalé, pas de bouton Publier', /1 sur 2/.test(await carte.textContent()) && !await carte.locator('button', { hasText: 'Publier' }).count());
    await carte.locator('input[type=file]:not([accept])').setInputFiles([path.join(P, 'siblas.simvelo')]); await p.waitForFunction(() => /même parcours/.test(document.getElementById('info').textContent)); ok('tronçon d\'un autre parcours refusé', true);
    await Promise.all([p.waitForNavigation(), carte.locator('input[type=file]:not([accept])').setInputFiles([T[1]])]);
    const faux = path.join(D, 'faux.simvelo'); fs.writeFileSync(faux, 'SIMVELO2' + 'x'.repeat(500));
    await ajouter('Faux', '', '', [faux]); ok('fichier abîmé refusé', /illisible/.test(await info()), await info());
    await p.locator('.x', { has: p.locator('.h b', { hasText: 'Faux' }) }).locator('summary').click(); await p.locator('.c', { has: p.locator('.h b', { hasText: 'Faux' }) }).locator('button', { hasText: 'Supprimer' }).click(); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Confirmer : supprimer")')]); ok('circuit supprimé', /supprimé/.test(await info()));
    await p.locator('.c', { hasText: '<b>Calanques</b>' }).locator('summary').click(); await p.locator('.c', { hasText: '<b>Calanques</b>' }).locator('[name=nom]').fill('Calanques de Piana'); await Promise.all([p.waitForNavigation(), p.click('.gere[open] button')]);
    for (let n = 0; n < 3; n++) await Promise.all([p.waitForNavigation(), p.locator('button.vert', { hasText: 'Publier' }).first().click()]);
    // dossiers : créés, renommés, ordonnés, circuits classés, un dossier supprimé garde ses circuits
    const creerD = async (n) => { await p.fill('[placeholder="Nom du dossier"]', n); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Créer le dossier")')]); };
    const noms = () => p.locator('.dos li b').allTextContents(), ligne = (n) => p.locator('.dos li', { has: p.locator('b', { hasText: n }) }), carteDe = (n) => p.locator('.c', { has: p.locator('.h b', { hasText: n }) });
    const classer = async (n, d) => { await Promise.all([p.waitForNavigation(), carteDe(n).locator('select').selectOption({ label: d })]); };
    ok('sans dossier : rien de changé dans la liste', !(await get('/api/circuits', 'Jpatrick')).j.dossiers.length);
    for (const n of ['Corse', 'Provance', 'Vide', 'À jeter']) await creerD(n); await creerD('corse'); ok('dossier en double refusé', /existe déjà/.test(await info()) && (await noms()).length === 4, await noms());
    await ligne('Provance').locator('summary').click(); await ligne('Provance').locator('[name=nom]').fill('Cols de <i>Provence</i>'); await Promise.all([p.waitForNavigation(), ligne('Provance').locator('button', { hasText: 'Enregistrer' }).click()]);
    await Promise.all([p.waitForNavigation(), ligne('Provence').locator('button', { hasText: 'Monter' }).click()]); ok('dossier renommé et monté', (await noms()).slice(0, 2).join() === 'Cols de <i>Provence</i>,Corse', await noms());
    await classer('Bédoin', 'Cols de <i>Provence</i>'); await classer('Calanques', 'Corse'); await classer('Reynard', 'À jeter');
    await ligne('À jeter').locator('button', { hasText: 'Supprimer' }).click(); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Confirmer : supprimer")')]);
    { const r = (await get('/api/circuits', 'Jpatrick')).j, de = (n) => r.dossiers.find(d => d.id === r.circuits.find(c => c.nom.includes(n)).dossier)?.nom;
      ok('circuits classés, dossier supprimé sans perdre son circuit, dossier vide montré à Patrick seulement', r.dossiers.map(d => d.nom).join() === 'Cols de <i>Provence</i>,Corse,Vide' && /Provence/.test(de('Bédoin')) && de('Calanques') === 'Corse' && !de('Reynard') && r.circuits.length === 3, r); }
    await ligne('Provence').locator('summary').click(); await ligne('Provence').locator('[name=nom]').fill('Cols de Provence'); await Promise.all([p.waitForNavigation(), ligne('Provence').locator('button', { hasText: 'Enregistrer' }).click()]);
    // photos : ajoutées depuis un téléphone (capture de 6 Mo réduite avant l'envoi), première choisie, supprimée
    const tel = await b.newContext({ ...devices['Pixel 7'], locale: 'fr-FR' }), pt = await tel.newPage(); pt.on('pageerror', e => ok('erreur JavaScript (page de Patrick, téléphone)', false, String(e)));
    const grosse = path.join(D, 'capture.png'); execFileSync('python3', ['-c', `from PIL import Image\nimport os\nImage.frombytes('RGB',(1440,3120),os.urandom(1440*3120*3)).save(${JSON.stringify(grosse)})`]);
    await pt.goto(U); const ct = pt.locator('.c', { has: pt.locator('.h b', { hasText: 'Bédoin' }) }), nph = await ct.locator('figure').count();
    ok('téléphone : la page tient dans l\'écran', await pt.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await Promise.all([pt.waitForNavigation(), ct.locator('input[accept]').setInputFiles([grosse, ...(PHOTOS.length ? PHOTOS : [grosse])])]);
    const srcs = () => ct.locator('figure img').evaluateAll(l => l.map(x => x.src)), av = await srcs();
    ok('téléphone : photos ajoutées', av.length === nph + 1 + (PHOTOS.length || 1), av); ok('grosse capture réduite', fs.readdirSync(D + '/circuits-premium', { recursive: true }).filter(f => /photo-/.test(f)).every(f => fs.statSync(D + '/circuits-premium/' + f).size < 4e6) && fs.statSync(grosse).size > 9e6);
    await ct.locator('.gere > summary').click(); await Promise.all([pt.waitForNavigation(), ct.locator('figure').nth(1).locator('button', { hasText: 'En premier' }).click()]); ok('photo mise en premier', (await srcs())[0] === av[1]);
    const bruit = (await srcs()).indexOf(av[nph]); await ct.locator('.gere > summary').click(); await ct.locator('figure').nth(bruit).locator('button', { hasText: 'Supprimer' }).click();
    await Promise.all([pt.waitForNavigation(), pt.click('button:has-text("Confirmer : supprimer")')]); ok('photo supprimée', !(await srcs()).includes(av[nph]) && (await fetch(av[nph])).status === 404);
    if (CAPT) { await ct.scrollIntoViewIfNeeded(); await pt.screenshot({ path: CAPT + '/page-patrick-tel.png', fullPage: true }); } await tel.close(); await p.reload();
    ok('3 circuits publiés', await p.locator('.oui', { hasText: 'publié' }).count() === 3);

    ok('fermé : rien pour le public', !(await get('/api/circuits')).j.circuits.length);
    const L = (await get('/api/circuits', 'Jpatrick')).j.circuits; ok('fermé : Patrick voit ses 3 circuits', L.length === 3, L);
    const id = (n) => L.find(x => x.nom.includes(n)).id, V = id('Reynard'), T2 = id('Bédoin'), tour = L.find(x => x.id === T2);
    ok('fermé : même le circuit gratuit ne se télécharge pas', (await get(`/api/circuits/${V}/pack/0`)).s === 404);
    ok('distance et dénivelé sans compter deux fois le débordement', Math.abs(tour.km - 42.7) < 1.5 && tour.n === 2 && tour.dplus > 1300 && tour.dplus <= 1600 && Math.max(...tour.profil) > 1850, tour);
    if (CAPT) await p.screenshot({ path: CAPT + '/page-patrick.png', fullPage: true });
    await p.click('button:has-text("Ouvrir la rubrique")'); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Confirmer : ouvrir")')]);
    await p.fill('[name=email]', 'Abonne@essai.fr'); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Donner l\'accès")')]);
    ok('accès donné', /abonne@essai\.fr\s*jusqu'au/.test(await p.textContent('.acc')));

    const pub = (await get('/api/circuits')).j; ok('ouvert : tout le monde voit la liste, dossiers gardés', pub.dossiers.length === 2 && pub.circuits.length === 3 && pub.circuits.filter(x => x.acces).length === 1, pub);
    const taille = fs.statSync(path.join(P, 'ventoux-ar.simvelo')).size;
    ok('gratuit : téléchargé sans compte', (await get(`/api/circuits/${V}/pack/0`)).n === taille);
    ok('réservé : refusé sans compte', (await get(`/api/circuits/${T2}/pack/0`)).s === 401);
    ok('réservé : refusé à un compte sans abonnement', (await get(`/api/circuits/${T2}/pack/1`, 'Jautre')).s === 403);
    ok('réservé : donné à l\'abonné, à l\'identique', (await get(`/api/circuits/${T2}/pack/1`, 'Jabonne')).n === fs.statSync(T[1]).size);
    ok('réservé : donné à Patrick', (await get(`/api/circuits/${T2}/pack/0`, 'Jpatrick')).s === 200);
    for (const x of ['2', '..', '%2e%2e%2f0', 'abc']) ok('tronçon inconnu refusé : ' + x, (await get(`/api/circuits/${T2}/pack/${x}`, 'Jpatrick')).s === 404);
    py(`circuits.donner_acces('abonne@essai.fr',0,'x')`); const a = (await get('/api/circuits', 'Jabonne')).j, J = Date.now() / 1000 + 30 * 86400;
    ok('accès jamais raccourci, droit de rouler de 30 jours au plus', a.abonne && a.circuits.every(x => x.acces && x.valable <= J + 5 && x.valable > J - 600), a);

    // page de l'appli
    py(`circuits._Index(circuits.ABONNES)\nwith circuits._Index(circuits.ABONNES) as d: d['abonne@essai.fr']['fin']=time.time()+5*86400`);   // abonnement qui finit dans 5 jours
    const appli = async (opts, jeton) => {
      const cx = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: CAPT ? 2 : 1, ...opts });
      await cx.addInitScript(([s, j]) => { Element.prototype.requestFullscreen = () => Promise.resolve(); localStorage.setItem('simvelo:convSrv', s); if (j) localStorage.setItem('simvelo:jeton', j); localStorage.setItem('simvelo:secu', '1'); localStorage.setItem('simvelo:noacct', '1'); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse' })); sessionStorage.setItem('simvelo:bvFait', '1'); }, [S, jeton]);
      await cx.route(/^https:\/\//, r => r.abort()); const q = await cx.newPage(); q.on('pageerror', e => ok('erreur JavaScript', false, String(e))); q.on('dialog', d => d.accept());
      q.pret = async () => { await q.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); await q.evaluate(() => { __renderer.render = () => {}; }); };
      q.base = () => q.evaluate(() => new Promise(o => { const r = indexedDB.open('simvelo', 1); r.onsuccess = () => { const g = r.result.transaction('packs').objectStore('packs').get('libindex'); g.onsuccess = () => { r.result.close(); o(g.result || []); }; }; }));
      q.ecrire = (l) => q.evaluate((l) => new Promise(o => { const r = indexedDB.open('simvelo', 1); r.onsuccess = () => { const x = r.result.transaction('packs', 'readwrite'); x.objectStore('packs').put(l, 'libindex'); x.oncomplete = () => { r.result.close(); o(); }; }; }), l);
      await q.goto(DEP + '?tod=noon'); await q.pret(); return q;
    };
    const page = async (q) => { await q.click('.mnav [data-tab=parcours]'); await q.click('#cpRow'); await q.waitForSelector('.cpc'); };
    const dossier = async (q, n) => { await q.locator('.cpd', { hasText: n }).click(); await q.waitForTimeout(200); };
    const visibles = (q) => q.evaluate(() => [...document.querySelectorAll('.cpbox > *')].filter(x => x.offsetHeight).map(x => x.querySelector('b')?.textContent || x.textContent).join(' | '));
    const taille2 = (q) => q.evaluate(() => { const r = document.querySelector('#menu .mbody'); return { n: document.querySelectorAll('.cpc').length, f: document.querySelectorAll('.cpc.ferme').length, large: r.scrollWidth - r.clientWidth, h: document.getElementById('mTitre').textContent }; });
    const visiteur = async () => {
      const q = await appli({ viewport: { width: 1440, height: 900 } }, ''); await page(q); await q.waitForTimeout(600); const m = await taille2(q);
      ok('visiteur : 3 circuits, 2 réservés', m.n === 3 && m.f === 2 && m.large <= 0 && m.h === 'Circuits Premium', m); if (CAPT) await q.screenshot({ path: CAPT + '/pc-visiteur.png' });
      ok('visiteur : bouton des circuits réservés éteint', await q.locator('.cpc.ferme .dev:disabled').count() === 2);
      const v0 = await visibles(q); ok('dossiers dans l\'ordre, puis les circuits non classés', v0 === '📁 Cols de Provence | 📁 Corse | Autres circuits | Montée du Ventoux depuis le Chalet Reynard', v0);
      await dossier(q, 'Corse'); ok('dossier ouvert : seulement ses circuits, son nom en titre', await visibles(q) === 'Calanques de Piana' && await q.textContent('#mTitre') === 'Corse', await visibles(q));
      await q.click('#mRetour'); ok('Retour ramène aux dossiers', await visibles(q) === v0 && await q.textContent('#mTitre') === 'Circuits Premium');
      await q.click('#mRetour'); ok('Retour ramène à Parcours', await q.textContent('#mTitre') === 'Parcours');
      // rubrique fermée ou ancien serveur : aucun bouton
      await q.route('**/api/circuits', r => r.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' })); await q.reload(); await q.pret(); await Promise.all([q.waitForResponse('**/api/circuits'), q.click('.mnav [data-tab=parcours]')]); await q.waitForTimeout(300);
      ok('ancien serveur : aucun bouton', !await q.locator('#cpRow').isVisible()); await q.context().close();
    };
    const abonne = async () => {
      const q = await appli({ ...devices['Pixel 7'] }, 'Jabonne');
      await q.setInputFiles('#gpxfile', T[0]); await q.waitForFunction(() => /1\/2/.test(document.getElementById('lib').textContent), null, { timeout: 60000 }); const mien = (await q.base())[0];   // déjà à lui : le 1er tronçon
      await page(q); await q.waitForTimeout(600); const m = await taille2(q); ok('abonné : tout est ouvert', m.n === 3 && m.f === 0 && m.large <= 0, m); if (CAPT) await q.screenshot({ path: CAPT + '/telephone-dossiers.png' });
      await dossier(q, 'Provence'); await q.goBack(); await q.waitForTimeout(300); ok('touche Retour du téléphone : du dossier à la liste', await q.textContent('#mTitre') === 'Circuits Premium' && await q.locator('.cpd').first().isVisible(), await q.textContent('#mTitre'));
      await q.goBack(); await q.waitForTimeout(300); ok('deuxième Retour : Parcours', await q.textContent('#mTitre') === 'Parcours', await q.textContent('#mTitre')); await page(q); await dossier(q, 'Provence');
      const k = q.locator('.cpc', { hasText: 'Bédoin' }); await k.scrollIntoViewIfNeeded(); if (await k.locator('.cpv').count()) { await k.locator('.cpv.d').click(); await q.waitForTimeout(900); ok('photo suivante', /^2 \//.test(await k.locator('.cpn').textContent())); }
      if (CAPT) await q.screenshot({ path: CAPT + '/telephone-abonne.png' });
      await k.locator('.dev').click(); await q.waitForFunction(() => document.getElementById('menu').dataset.page === 'rouler', null, { timeout: 60000 });
      ok('nom du circuit affiché sur la page Rouler', await q.waitForFunction(() => document.getElementById('rname').textContent === 'Le Ventoux par Bédoin', null, { timeout: 15000 }).then(() => 1, () => 0), await q.textContent('#rname')); let L = await q.base(); const pr = L.filter(e => e.premId);
      ok('circuit chargé, son propre tronçon gardé, seul le 2e téléchargé', L.length === 2 && pr.length === 1 && pr[0].serie.n === 2 && L.some(e => e.id === mien.id && !e.pretFin), L);
      ok('un tronçon Premium ne se partage pas avec des amis', !await q.locator('#lib button', { hasText: '🎁' }).count());
      ok('droit de rouler limité à la fin de l\'abonnement (5 jours)', Math.abs(pr[0].pretFin - Date.now() / 1000 - 5 * 86400) < 600, pr[0]);
      if (CAPT) { await q.click('.mnav [data-tab=parcours]'); await q.waitForTimeout(300); await q.screenshot({ path: CAPT + '/telephone-parcours.png' }); }
      // circuit gratuit du même nom qu'un parcours personnel : rien n'est écrasé
      await q.ecrire([{ id: 'moi', name: 'Montée du Ventoux depuis le Chalet Reynard', kind: 'pack', km: 3, dplus: 1, date: 1 }, ...L]);
      await page(q); await q.locator('.cpc', { hasText: 'Reynard' }).locator('.dev').click(); await q.waitForFunction(() => document.getElementById('menu').dataset.page === 'rouler', null, { timeout: 60000 }); L = await q.base();
      ok('parcours personnel du même nom gardé', L.some(e => e.id === 'moi' && !e.premId) && L.some(e => /\(Premium\)$/.test(e.name)), L.map(e => e.name));
      // rechargé sans nouveau téléchargement ; on peut rouler
      let n = 0; q.on('request', r => { if (/\/pack\//.test(r.url())) n++; }); await page(q); await q.locator('.cpc', { hasText: 'Reynard' }).locator('.dev').click(); await q.waitForFunction(() => document.getElementById('menu').dataset.page === 'rouler'); ok('déjà téléchargé : pas de nouveau téléchargement', n === 0, n);
      await q.click('#go'); await q.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 60000 }); ok('la sortie démarre', true);
      // abonnement prolongé : date repoussée à la prochaine ouverture ; sans internet, on roule jusqu'à la date ; date passée : effacé
      py(`circuits.donner_acces('abonne@essai.fr',time.time()+90*86400,'x')`); await q.goto(DEP + '?tod=noon'); await q.pret(); await q.waitForFunction(() => 1); await q.waitForTimeout(1500); L = await q.base();
      const p2 = L.find(e => e.premId === T2); ok('abonnement prolongé : 30 jours de plus sans rien faire', Math.abs(p2.pretFin - Date.now() / 1000 - 30 * 86400) < 600, p2);
      await q.route(S + '/**', r => r.abort()); await q.reload(); await q.pret(); ok('sans internet : le circuit reste chargé', /Reynard/.test(await q.textContent('#rname')), await q.textContent('#rname'));
      await q.ecrire(L.map(e => e.premId ? { ...e, pretFin: 1 } : e)); await q.reload(); await q.pret(); L = await q.base(); ok('date passée : circuits effacés, parcours personnels gardés', L.length === 2 && !L.some(e => e.premId), L.map(e => e.name));
      await q.context().close();
    };
    await Promise.all([visiteur(), abonne()]);
    ok('aucun circuit Premium envoyé sur le compte', !fs.readdirSync(D, { recursive: true }).filter(f => /^synchro.*\.simvelo$/.test(f)).some(f => fs.statSync(D + '/' + f).size !== fs.statSync(T[0]).size));

    py(`comptes.supprimer(2)`); ok('compte supprimé : accès effacé', py(`print(circuits._lire(circuits.ABONNES))`) === '{}');
    ok('circuits rangés à part, aucun dans les parcours des utilisateurs', fs.readdirSync(path.join(D, 'circuits-premium')).filter(f => !/verrou$/.test(f)).length === 5, fs.readdirSync(path.join(D, 'circuits-premium')));
  } catch (e) { ok('essai interrompu', false, String(e.stack || e)); }
  finally { await b.close(); srv.kill(); }
  process.exit(ko ? 1 : 0);
})();
