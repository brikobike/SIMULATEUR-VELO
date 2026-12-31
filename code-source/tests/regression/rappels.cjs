// « Me prévenir avant mes courses » dans la page Courses en ligne, avec le vrai serveur : choix gardés, notification reçue par le navigateur,
// toucher le rappel ouvre la page Courses sans recharger. CAPT=dossier : captures. PORT 8765 obligatoire (origine acceptée).
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const P0 = '8797', S = 'http://localhost:' + P0, CAPT = process.env.CAPT;
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'rappels-')), SRV = path.join(__dirname, '../../../serveur');
  const py = (code) => execFileSync('python3', ['-c', `import os,sys,time,json\nos.environ['SIMVELO_DONNEES']=${JSON.stringify(D)}\nsys.path.insert(0,${JSON.stringify(SRV)})\nimport comptes,courses,rappels,cafe\n${code}`], { encoding: 'utf8' }).trim();
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), P0, D], { stdio: ['ignore', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (let i = 0; i < 100 && !await fetch(S + '/api/sante').then(() => 1, () => 0); i++) await new Promise(r => setTimeout(r, 200));
    py(`t=time.time()
comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (1,?,0,?)',('anne@essai.fr',t)); comptes.db().execute('INSERT INTO jetons VALUES (?,1,?,?)',(comptes._h('JAnne'),t,t))
courses.creer({'titre':'Grand Prix du Cap Corse','depart':t+3*86400,'d0':0,'d1':20000,'longueur_route':40000,'denivele':310,'parcours':'Cap Corse','pack':'corse'})`);
    const page = async (lang, ua, imite, arg) => {
      const c = await b.newContext({ locale: lang, timezoneId: 'America/Montreal', viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: CAPT ? 2 : 1, ...(ua ? { userAgent: ua } : {}) });
      await c.grantPermissions(['notifications'], { origin: 'http://localhost:8765' });
      await c.addInitScript(([s]) => { Element.prototype.requestFullscreen = () => Promise.resolve(); for (const [k, v] of Object.entries({ 'simvelo:convSrv': s, 'simvelo:jeton': 'JAnne', 'simvelo:secu': '1', 'simvelo:noacct': '1', 'simvelo:name': 'Anne', 'simvelo:ui': '{"quality":"basse"}' })) localStorage.setItem(k, v);
        // pas de service d'envoi de Google ici : abonnement imité, le reste (service worker, affichage) est vrai
        Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); Notification.requestPermission = async () => 'granted';   // toujours refusé sans écran
        if (window.PushManager) { const ab = { endpoint: 'https://push.essai/anne', toJSON: () => ({ endpoint: 'https://push.essai/anne', keys: { p256dh: 'x', auth: 'y' } }) }; PushManager.prototype.getSubscription = async () => null; PushManager.prototype.subscribe = async () => ab; } }, [S]);
      if (imite) await c.addInitScript(imite, arg);
      const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
      await p.goto('http://localhost:8765/?tab=courses&tod=noon&sea=summer'); await p.waitForSelector('#rapBox:not([hidden])', { timeout: 120000 }); return p;
    };
    const p = await page('fr-FR'), coche = (k) => p.locator(`#rapBox [data-rap=${k}]`), choix = () => py("r=rappels.db().execute('SELECT * FROM choix').fetchone(); print(json.dumps(dict(r)))");
    ok('lien de l\'e-mail (?tab=courses) : page Courses ouverte', await p.evaluate(() => !document.querySelector('section[data-tab=courses]').hidden));
    ok('annonces des nouvelles courses : décoché au départ', !await coche('annonces').isChecked()); ok('e-mail coché d\'office, notification à activer', await coche('courriel').isChecked() && !await coche('telephone').isChecked() && /anne@essai\.fr/.test(await p.textContent('#rapBox')));
    let v = JSON.parse(choix()); ok('fuseau et langue de l\'appareil connus du serveur', /Montreal|Toronto/.test(v.fuseau) && v.langue === 'fr', v);
    await coche('telephone').click(); await p.waitForSelector('#rapBox [data-rap=essai]', { timeout: 10000 }).catch(() => {}); ok('notification activée, pour les courses seulement', await coche('telephone').isChecked() && py("print([tuple(r) for r in cafe.db().execute('SELECT usage, genre FROM alerte_appareils')])") === "[('courses', 'web')]");
    await p.click('[data-ins]'); await p.waitForTimeout(500); ok('déjà activé : pas de question', await p.evaluate(() => document.getElementById('rapAsk').hidden)); await p.waitForFunction(() => /Inscription enregistrée/.test(document.getElementById('crsBox').textContent), null, { timeout: 30000 });
    if (CAPT) { await p.evaluate(() => { document.getElementById('rapBox').scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(400); await p.screenshot({ path: CAPT + '/rappels-telephone.png' }); }
    ok('rien ne déborde du téléphone', await p.evaluate(() => { const r = document.getElementById('rapBox'); return r.scrollWidth <= r.clientWidth + 1; }));
    ok('le travailleur aurait envoyé la confirmation', py("import courriel; L=[]; courriel.envoyer=lambda *a:L.append(a[1]); rappels.entretien(); print(L)") === "['Inscription enregistrée : Grand Prix du Cap Corse']");
    // notification touchée, appli ouverte sur une autre page : message, sans rechargement
    await p.evaluate(() => { window.__meme = 1; document.querySelector('.mnav [data-tab=rouler]').click(); });
    const sw = p.context().serviceWorkers()[0]; ok('service des notifications en place', !!sw);
    await sw.evaluate(async () => { const e = new Event('notificationclick'); e.notification = { close() {}, data: { url: './?tab=courses' } }; e.waitUntil = (x) => { self.__w = x.catch(() => {}); }; self.dispatchEvent(e); await self.__w; });
    await p.waitForTimeout(800); ok('rappel touché : page Courses, sans recharger l\'appli', await p.evaluate(() => window.__meme === 1 && !document.querySelector('section[data-tab=courses]').hidden));
    await coche('courriel').click(); await p.waitForTimeout(800); v = JSON.parse(choix()); ok('e-mail décoché : retenu', v.courriel === 0 && v.telephone === 1, v);
    await coche('telephone').click(); await p.waitForFunction(() => /prévenu que dans l'appli/.test(document.getElementById('rapBox').textContent), null, { timeout: 10000 }).then(() => ok('rien de coché : l\'appli le dit', true), () => ok('rien de coché : l\'appli le dit', false));
    await p.context().close();
    // appli Android : 'prompt' = jamais demandée (réglages : « Bloqué »)
    fs.writeFileSync(path.join(D, 'firebase-compte.json'), '{}');
    const apk = async (reponse) => { py("cafe.db().execute('DELETE FROM alerte_appareils'); rappels.db().execute('DELETE FROM choix'); courses.db().execute('DELETE FROM inscrits')");
      return page('fr-FR', 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', (rep) => {
        window.SIMVELO_APP = 'android'; window.__perm = 'prompt'; window.__demandes = 0; const L = {};
        const P = { checkPermissions: async () => ({ receive: window.__perm }), requestPermissions: async () => { window.__demandes++; if (window.__perm !== 'granted') window.__perm = rep; return { receive: window.__perm }; }, createChannel: async () => {},
          addListener: async (n, f) => { L[n] = f; return { remove() {} }; }, register: async () => { setTimeout(() => L.registration({ value: 'jeton-android-imite-0123456789' }), 50); } };
        window.Capacitor = { isPluginAvailable: (n) => n === 'PushNotifications', Plugins: { PushNotifications: P } }; }, reponse); };
    const a = await apk('granted'), coa = a.locator('#rapBox [data-rap=telephone]');
    ok('Android, jamais demandé : case libre, aucune demande surprise', !await coa.isDisabled() && !await coa.isChecked() && await a.evaluate(() => window.__demandes === 0 && document.getElementById('rapAsk').hidden));
    await a.click('[data-ins]'); await a.waitForSelector('#rapAsk:not([hidden])', { timeout: 15000 }); if (CAPT) await a.screenshot({ path: CAPT + '/question-inscription.png' });
    ok('inscription : la question d\'abord, Android pas encore sollicité', await a.evaluate(() => window.__demandes === 0));
    await a.click('#rapOui'); await a.waitForSelector('#rapBox [data-rap=essai]', { timeout: 15000 }); ok('« Oui » puis Autoriser : activé', await coa.isChecked() && py("print([tuple(r) for r in cafe.db().execute('SELECT usage, genre FROM alerte_appareils')])") === "[('courses', 'fcm')]");
    await a.context().close();
    const r = await apk('denied'); await r.click('[data-ins]'); await r.click('#rapOui'); await r.waitForFunction(() => /Paramètres > Applications/.test(document.getElementById('rapBox').textContent), null, { timeout: 15000 });
    if (CAPT) { await r.waitForTimeout(6500); await r.evaluate(() => document.getElementById('rapBox').scrollIntoView({ block: 'center' })); await r.screenshot({ path: CAPT + '/notifications-refusees.png' }); }
    ok('refus : le chemin des réglages est écrit, case décochée', !await r.locator('#rapBox [data-rap=telephone]').isChecked());
    await r.evaluate(() => { window.__perm = 'granted'; document.dispatchEvent(new Event('visibilitychange')); }); await r.waitForFunction(() => !/Paramètres > Applications/.test(document.getElementById('rapBox').textContent), null, { timeout: 10000 });
    await r.locator('#rapBox [data-rap=telephone]').click(); await r.waitForSelector('#rapBox [data-rap=essai]', { timeout: 10000 }); ok('autorisé dans les réglages, retour dans l\'appli : la case marche', true);
    await r.context().close();
    const i = await page('de-DE', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
    ok('iPhone, en allemand : explication, case impossible', /Home-Bildschirm/.test(await i.textContent('#rapBox')) && /Mich vor meinen Rennen/.test(await i.textContent('#rapBox')) && await i.locator('[data-rap=telephone]').isDisabled());
  } catch (e) { ok('déroulement', false, String(e)); }
  await b.close(); srv.kill(); fs.rmSync(D, { recursive: true, force: true }); process.exit(ko ? 1 : 0);
})();
