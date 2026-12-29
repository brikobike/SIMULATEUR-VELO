// Circuits Premium (serveur 1.16.0) : page de Patrick dans un vrai navigateur (derrière la fausse protection d'o2switch), droits d'accès,
// maquette de l'onglet. CAPT=dossier : captures. PHOTOS=a.jpg,b.jpg : photos des circuits. PORT : page de l'appli (8765 obligatoire).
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
b=decrypt_pack(open(${JSON.stringify(path.join(P, 'ventoux-patrick.simvelo'))},'rb').read()); L=struct.unpack('<I',b[8:12])[0]; h=json.loads(b[12:12+L]); pts=h['route']['pts']
import math
d=sum(math.hypot((q[0]-p[0])*110540,(q[1]-p[1])*111320*math.cos(math.radians(p[0]))) for p,q in zip(pts[:4500],pts[1:4501]))/1000
for n,(a,z,km0) in enumerate([(0,4600,0),(4500,len(pts),d)],1):
    h['route']['pts']=pts[a:z]; h['serie']=dict(id='abc',n=n,total=2,km0=km0,km_total=42.7,nom='Le Ventoux par Bédoin'); h['dplus']=800; j=json.dumps(h).encode()
    open(${JSON.stringify(D)}+'/serie-%d.simvelo'%n,'wb').write(encrypt_pack(b'SIMVELO1'+struct.pack('<I',len(j))+j))`);
    ok('page refusée sans la clé', (await fetch(S + '/circuits-admin?cle=faux')).status === 403);
    ok('fichier refusé sans la clé', (await fetch(S + '/circuits-admin?cle=faux&a=pack&id=0123456789', { method: 'PUT', body: 'x' })).status === 403);
    const c = await b.newContext({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: CAPT ? 2 : 1, locale: 'fr-FR' }), p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript (page de Patrick)', false, String(e)));
    const U = S + '/circuits-admin?cle=' + cle, info = () => p.textContent('#info');
    await p.goto(U); ok('fermé au départ', /Rubrique fermée/.test(await p.textContent('body')));
    const ajouter = async (nom, region, texte, fichiers, gratuit) => {
      await p.fill('#nouveau [name=nom]', nom); await p.fill('#nouveau [name=region]', region); await p.fill('#nouveau [name=texte]', texte);
      if (gratuit) await p.check('#nouveau [name=gratuit]'); await p.setInputFiles('#fic', fichiers.filter(Boolean));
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
    await carte.locator('input[type=file]').setInputFiles([path.join(P, 'siblas.simvelo')]); await p.waitForFunction(() => /même parcours/.test(document.getElementById('info').textContent)); ok('tronçon d\'un autre parcours refusé', true);
    await Promise.all([p.waitForNavigation(), carte.locator('input[type=file]').setInputFiles([T[1]])]);
    const faux = path.join(D, 'faux.simvelo'); fs.writeFileSync(faux, 'SIMVELO2' + 'x'.repeat(500));
    await ajouter('Faux', '', '', [faux]); ok('fichier abîmé refusé', /illisible/.test(await info()), await info());
    await p.locator('.c', { has: p.locator('.h b', { hasText: 'Faux' }) }).locator('button', { hasText: 'Supprimer' }).click(); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Confirmer : supprimer")')]); ok('circuit supprimé', /supprimé/.test(await info()));
    await p.locator('.c', { hasText: '<b>Calanques</b>' }).locator('summary').click(); await p.locator('.c', { hasText: '<b>Calanques</b>' }).locator('[name=nom]').fill('Calanques de Piana'); await Promise.all([p.waitForNavigation(), p.click('details[open] button')]);
    for (let n = 0; n < 3; n++) await Promise.all([p.waitForNavigation(), p.locator('button.vert', { hasText: 'Publier' }).first().click()]);
    ok('3 circuits publiés', await p.locator('.oui', { hasText: 'publié' }).count() === 3);

    ok('fermé : rien pour le public', !(await get('/api/circuits')).j.circuits.length);
    const L = (await get('/api/circuits', 'Jpatrick')).j.circuits; ok('fermé : Patrick voit ses 3 circuits', L.length === 3, L);
    const id = (n) => L.find(x => x.nom.includes(n)).id, V = id('Reynard'), T2 = id('Bédoin'), tour = L.find(x => x.id === T2);
    ok('fermé : même le circuit gratuit ne se télécharge pas', (await get(`/api/circuits/${V}/pack/0`)).s === 404);
    ok('distance et dénivelé sans compter deux fois le débordement', Math.abs(tour.km - 42.7) < 1.5 && tour.n === 2 && tour.dplus > 1300 && tour.dplus <= 1600 && Math.max(...tour.profil) > 1850, tour);
    if (CAPT) await p.screenshot({ path: CAPT + '/page-patrick.png', fullPage: true });
    await p.click('button:has-text("Ouvrir la rubrique")'); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Confirmer : ouvrir")')]);
    await p.fill('[name=email]', 'Abonne@essai.fr'); await Promise.all([p.waitForNavigation(), p.click('button:has-text("Donner l\'accès")')]);
    ok('accès donné', /abonne@essai\.fr · jusqu'au/.test(await p.textContent('ul')));

    const pub = (await get('/api/circuits')).j; ok('ouvert : tout le monde voit la liste', pub.circuits.length === 3 && pub.circuits.filter(x => x.acces).length === 1, pub);
    const taille = fs.statSync(path.join(P, 'ventoux-ar.simvelo')).size;
    ok('gratuit : téléchargé sans compte', (await get(`/api/circuits/${V}/pack/0`)).n === taille);
    ok('réservé : refusé sans compte', (await get(`/api/circuits/${T2}/pack/0`)).s === 401);
    ok('réservé : refusé à un compte sans abonnement', (await get(`/api/circuits/${T2}/pack/1`, 'Jautre')).s === 403);
    ok('réservé : donné à l\'abonné, à l\'identique', (await get(`/api/circuits/${T2}/pack/1`, 'Jabonne')).n === fs.statSync(T[1]).size);
    ok('réservé : donné à Patrick', (await get(`/api/circuits/${T2}/pack/0`, 'Jpatrick')).s === 200);
    for (const x of ['2', '..', '%2e%2e%2f0', 'abc']) ok('tronçon inconnu refusé : ' + x, (await get(`/api/circuits/${T2}/pack/${x}`, 'Jpatrick')).s === 404);
    py(`circuits.donner_acces('abonne@essai.fr',0,'x')`); const a = (await get('/api/circuits', 'Jabonne')).j, J = Date.now() / 1000 + 30 * 86400;
    ok('accès jamais raccourci, droit de rouler de 30 jours au plus', a.abonne && a.circuits.every(x => x.acces && x.valable <= J + 5 && x.valable > J - 600), a);

    // maquette de l'onglet
    if (await fetch(DEP).then(() => 1, () => 0)) for (const [nom, opts, jeton] of [['pc-visiteur', { viewport: { width: 1440, height: 900 } }, ''], ['telephone-abonne', { ...devices['Pixel 7'] }, 'Jabonne']]) {
      const cx = await b.newContext({ locale: 'fr-FR', deviceScaleFactor: CAPT ? 2 : 1, ...opts });
      await cx.addInitScript(([s, j]) => { Element.prototype.requestFullscreen = () => Promise.resolve(); localStorage.setItem('simvelo:convSrv', s); if (j) localStorage.setItem('simvelo:jeton', j); localStorage.setItem('simvelo:secu', '1'); localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); }, [S, jeton]);
      await cx.route(/^https:\/\//, r => r.abort()); const q = await cx.newPage(); q.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
      const pret = () => q.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 });
      if (!jeton) { await q.goto(DEP + '?tod=noon'); await pret(); ok('sans ?premium : aucune trace dans l\'appli', !await q.locator('#cpRow').count()); }
      await q.goto(DEP + '?premium&tod=noon'); await pret(); await q.evaluate(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 1500); });
      await q.click('.mnav [data-tab=parcours]'); await q.waitForTimeout(300); if (CAPT) await q.screenshot({ path: `${CAPT}/${nom}-parcours.png` });
      await q.click('#cpRow'); await q.waitForSelector('.cpc'); await q.waitForLoadState('networkidle').catch(() => {}); await q.waitForTimeout(600);
      const m = await q.evaluate(() => { const r = document.querySelector('#menu .mbody'); return { n: document.querySelectorAll('.cpc').length, f: document.querySelectorAll('.cpc.ferme').length, large: r.scrollWidth - r.clientWidth, h: document.getElementById('mTitre').textContent }; });
      ok(`maquette ${nom}`, m.n === 3 && m.f === (jeton ? 0 : 2) && m.large <= 0 && m.h === 'Circuits Premium', m);
      if (CAPT) await q.screenshot({ path: `${CAPT}/${nom}.png` });
      await q.click('#mRetour'); ok('Retour ramène à Parcours', await q.textContent('#mTitre') === 'Parcours'); await cx.close();
    } else ok('page de l\'appli servie sur le port 8765', false);

    py(`comptes.supprimer(2)`); ok('compte supprimé : accès effacé', py(`print(circuits._lire(circuits.ABONNES))`) === '{}');
    ok('circuits rangés à part, aucun dans les parcours des utilisateurs', !fs.readdirSync(D, { recursive: true }).some(f => /^synchro.*\.simvelo$/.test(f)) && fs.readdirSync(path.join(D, 'circuits-premium')).length === 5, fs.readdirSync(path.join(D, 'circuits-premium')));
  } catch (e) { ok('essai interrompu', false, String(e.stack || e)); }
  finally { await b.close(); srv.kill(); }
  process.exit(ko ? 1 : 0);
})();
