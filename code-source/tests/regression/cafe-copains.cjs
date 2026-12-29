// 2026-12-29 (Patrick : « je ne vois plus mes amis rouler au café, et pas d'alerte ») : vrai serveur derrière la fausse protection d'o2switch,
// deux comptes. Un copain part rouler : visible au café, alerte envoyée, y compris après une panne du serveur ou un envoi coupé.
const { chromium, devices } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
const attendre = async (f, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 300)); } return null; };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const PORT = '8794', S = 'http://localhost:' + PORT, DEP = `http://localhost:${process.env.PORT || 8765}/`;
(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'cop-')), SRV = path.join(__dirname, '../../../serveur');
  const py = (code) => execFileSync('python3', ['-c', `import os,sys,time,json\nos.environ['SIMVELO_DONNEES']=${JSON.stringify(D)}\nsys.path.insert(0,${JSON.stringify(SRV)})\nimport comptes,cafe,alertes\n${code}`], { encoding: 'utf8' }).trim();
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), PORT, D], { stdio: ['ignore', 'inherit', 'inherit'] });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    await attendre(() => fetch(S + '/api/sante').then(() => true, () => false));
    py(`t=time.time()
for i,(m,p) in enumerate([('patrick','Patrick'),('copain','Marco')],1):
    comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (?,?,0,?)',(i,m,t)); comptes.db().execute('INSERT INTO jetons VALUES (?,?,?,?)',(comptes._h('J'+m),i,t,t))
    cafe.choisir_pseudo({'id':i},{'pseudo':p})
cafe.copain({'id':1},{'pseudo':'Marco'}); cafe.copain({'id':2},{'pseudo':'Patrick'})
alertes.abonner(cafe.db(),1,{'genre':'fcm','jeton':'T'*40})`);
    const page = async (opts, jeton) => { const c = await b.newContext({ locale: 'fr-FR', ...opts });
      await c.addInitScript(([s, j]) => { localStorage.setItem('simvelo:convSrv', s); localStorage.setItem('simvelo:jeton', j); localStorage.setItem('simvelo:secu', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse' })); Element.prototype.requestFullscreen = async () => {}; }, [S, jeton]);
      const p = await c.newPage(); p.setDefaultTimeout(150000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); p.on('dialog', d => d.accept()); return p; };
    const tel = await page({ ...devices['Pixel 7'] }, 'Jpatrick'); await tel.goto(DEP + 'cafe.html');
    await tel.waitForFunction(() => /Personne ne roule/.test(document.getElementById('main').textContent)); ok('café : personne au départ', true);
    // le copain part pendant une panne passagère du serveur (404 le temps d'une mise à jour)
    const pc = await page({ viewport: { width: 640, height: 400 }, userAgent: UA }, 'Jcopain');
    let panne = true; const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT' };
    let refus = 0; await pc.route('**/api/cafe/statut', r => panne ? (r.request().method() !== 'OPTIONS' && refus++, r.fulfill({ status: r.request().method() === 'OPTIONS' ? 204 : 404, headers: H, body: '{}' })) : r.continue());
    await pc.goto(DEP + '?reel&tod=noon'); await pc.waitForFunction(() => document.getElementById('boot').hidden);
    await pc.evaluate(() => document.getElementById('go').click()); await pc.waitForFunction(() => !document.getElementById('hud').hidden);
    ok('panne du serveur au départ', await attendre(() => refus)); panne = false;
    ok('copain visible au café après la panne', await tel.waitForFunction(() => /Copains en route \(1\)/.test(document.getElementById('main').textContent) && /Marco/.test(document.getElementById('main').textContent), null, { timeout: 90000 }).then(() => true, () => false));
    if (process.env.CAPT) await tel.screenshot({ path: process.env.CAPT + '/cafe-copain.png' });
    const al = await attendre(() => { const v = JSON.parse(py(`r=cafe.db().execute('SELECT etat,copains,appareils,erreur FROM alertes_envoyees WHERE compte=2').fetchone(); print(json.dumps(list(r) if r else None))`)); return v && v[0] === 'faite' && v; }, 30000);
    ok('alerte de départ traitée pour 1 copain, 1 appareil', al && al[1] === 1 && al[2] === 1, JSON.stringify(al));
    // café coupé : c'est dit, puis tout revient
    await tel.route('**/api/cafe/**', r => r.abort()); ok('café injoignable : affiché', await tel.waitForSelector('#horsLigne', { timeout: 40000 }).then(() => true, () => false));
    if (process.env.CAPT) await tel.screenshot({ path: process.env.CAPT + '/cafe-coupe.png' });
    await tel.unroute('**/api/cafe/**'); ok('café revenu : message retiré, copain toujours là', await tel.waitForFunction(() => !document.getElementById('horsLigne') && /Marco/.test(document.getElementById('main').textContent), null, { timeout: 40000 }).then(() => true, () => false));
    // compte déconnecté pendant la sortie : le cycliste est prévenu
    py(`comptes.db().execute('DELETE FROM jetons WHERE compte=2')`);
    ok('compte déconnecté : le cycliste le sait', await pc.waitForFunction(() => /ne voient pas cette sortie/.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 60000 }).then(() => true, () => false));
    // envoi en arrière-plan coupé par l'hébergeur : repris à la nouvelle suivante, une seule fois ; /cafe-admin le montre
    const r = JSON.parse(py(`E=[]; alertes.fcm_pret=lambda:True; alertes._envoyer_fcm=lambda a,ch:E.append(ch['titre']) or True
c=cafe.db(); c.execute('DELETE FROM alertes_envoyees'); c.execute('UPDATE seances SET fini=1 WHERE compte=2')
class Mort:
    def __init__(s,**k): pass
    def start(s): pass
vrai=alertes.threading.Thread; alertes.threading.Thread=Mort
S=lambda: cafe.statut({'id':2},{'parcours':'Essai','km':1,'km_total':50,'plateforme':'pc'})
S(); a=len(E); S(); b=len(E); c.execute('UPDATE alertes_envoyees SET maj=maj-70'); S(); S(); d=len(E)
c.execute('UPDATE seances SET fini=1 WHERE compte=2'); S(); f=len(E)
h=cafe.page_admin('x')[1]
c.execute("UPDATE alertes_envoyees SET quand=quand-8000"); c.execute('UPDATE seances SET fini=1 WHERE compte=2'); alertes.threading.Thread=vrai; S(); time.sleep(2); g=len(E)
print(json.dumps([a,b,d,f,g,'1 sur 1' in h and 'Marco' in h and 'Sorties reçues' in h]))`).split('\n').pop());
    ok('alerte coupée puis reprise une seule fois, rien de plus avant 2 h, nouvelle alerte ensuite, page de modération', JSON.stringify(r) === '[0,0,1,1,2,true]', JSON.stringify(r));
  } catch (e) { ok('déroulement', false, String(e)); }
  finally { await b.close(); srv.kill(); fs.rmSync(D, { recursive: true, force: true }); }
  process.exit(ko ? 1 : 0);
})();
