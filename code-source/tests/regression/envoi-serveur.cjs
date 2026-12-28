// 2026-12-26 (Patrick : « un ami roule et n'apparaît pas ») : la protection d'o2switch bloque les POST des navigateurs.
// Un nouveau venu crée son compte puis roule : l'e-mail part, le compte existe, le cycliste est compté. Puis pareil avec un ancien serveur.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const attendre = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 200)); } return null; };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
// 2026-12-28 : applis installées PC/Mac (page briko://app) : la réponse du serveur doit autoriser PUT, sinon « Failed to fetch »
async function applisInstallees() {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'heb-')), S = 'http://localhost:8793';
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), '8793', D], { stdio: ['ignore', 'inherit', 'inherit'] });
  try {
    await attendre(() => fetch(S + '/api/sante').then(() => true, () => false));
    const r = await fetch(S + '/api/compte/code', { method: 'OPTIONS', headers: { Origin: 'briko://app' } }), autre = await fetch(S + '/api/sante', { headers: { Origin: 'https://exemple.com' } });
    ok('appli PC/Mac : envois acceptés', r.headers.get('access-control-allow-origin') === 'briko://app' && /PUT/.test(r.headers.get('access-control-allow-methods') || ''));
    ok('site inconnu : toujours refusé', !autre.headers.get('access-control-allow-origin'));
  } finally { srv.kill(); fs.rmSync(D, { recursive: true, force: true }); }
}
async function essai(b, nom, port, ancien) {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'heb-')), lu = (f) => { try { return fs.readFileSync(path.join(D, f), 'utf8'); } catch (e) { return ''; } };
  const srv = spawn('python3', [path.join(__dirname, 'faux-hebergeur.py'), port, D, ...(ancien ? ['ancien'] : [])], { stdio: ['ignore', 'inherit', 'inherit'] });
  try {
    const S = 'http://localhost:' + port; await attendre(() => fetch(S + '/api/sante').then(() => true, () => false));
    const c = await b.newContext({ viewport: { width: 900, height: 600 }, locale: 'fr-FR', userAgent: UA });
    await c.addInitScript((s) => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); localStorage.setItem('simvelo:convSrv', s); }, S);
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
    await p.goto('http://localhost:8765/'); await p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 120000 });
    await p.click('#bvSecuOk');   // 12.69 : « Avant de rouler » d'abord, une fois
    await p.fill('#bvMail', 'nouveau@example.com'); await p.click('#bvCodeBtn');
    const code = (await attendre(() => (lu('mails.jsonl').match(/: (\d{6})"/) || [])[1])); ok(nom + ' : code de connexion envoyé par e-mail', !!code);
    if (code) { await p.fill('#bvCode', code); await p.press('#bvCode', 'Enter'); }
    ok(nom + ' : compte créé, connecté', !!await attendre(() => p.evaluate(() => !!localStorage.getItem('simvelo:jeton')).catch(() => false)));
    await attendre(() => p.locator('#bvPasser').isVisible().catch(() => false)); await p.click('#bvPasser'); await p.evaluate(() => document.getElementById('go').click());   // pas p.click : sur une machine lente, le départ 3D dépasse son délai de 30 s
   
    const jour = await attendre(() => { const f = fs.existsSync(D + '/stats') && fs.readdirSync(D + '/stats').find(x => x.startsWith('jour-')); return f && lu('stats/' + f).includes('"pc"') && (JSON.parse(lu('stats/' + f)).sorties || []).length && JSON.parse(lu('stats/' + f)); }, 60000);
    ok(nom + ' : le cycliste qui roule est compté', jour && Object.keys(jour.ids).length === 1 && jour.sorties.length === 1);
    ok(nom + ' : appareil qui ouvre l\'appli compté une fois, comme nouveau', jour && Object.values(jour.ouv || {}).join() === 'pc' && jour.nouveaux === 1 && JSON.parse(lu('stats/ouvertures.json') || '{}').total?.pc === 1, JSON.stringify(jour && jour.ouv));
    ok(nom + ' : en ligne maintenant', Object.keys(JSON.parse(lu('stats/en-ligne.json') || '{}')).length === 1);
    ok(nom + ' : statut du café reçu', !!await attendre(() => /(PUT|POST) \/api\/cafe\/statut/.test(lu('requetes.txt'))));
    const gros = await p.evaluate(async (s) => { const x = new XMLHttpRequest(); return new Promise(r => { x.open('POST', s + '/api/presence'); x.onload = () => r(x.status); x.onerror = () => r('bloqué'); x.send(new Uint8Array(3e6)); }); }, S);
    ok(nom + ' : envoi d\'un gros fichier (XHR) reçu par le serveur', gros === 400, String(gros));
    p.on('dialog', d => d.accept().catch(() => {})); await p.evaluate(() => document.getElementById('stopYes').click()); const parti = await attendre(() => lu('stats/en-ligne.json') === '{}', 10000); ok(nom + ' : fin de sortie signalée (bouton Terminer)', !!parti, parti ? '' : lu('stats/en-ligne.json') + lu('requetes.txt').split('\n').slice(-8).join(' | '));
    const posts = (lu('requetes.txt').match(/^POST/mg) || []).length, puts = (lu('requetes.txt').match(/^PUT/mg) || []).length;
    ok(nom + (ancien ? ' : aucun PUT' : ' : aucun POST'), ancien ? puts === 0 : posts === 0, `${posts} POST, ${puts} PUT`);
    await c.close();
  } finally { srv.kill(); fs.rmSync(D, { recursive: true, force: true }); }
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([applisInstallees(), essai(b, 'protection o2switch', '8791', false), essai(b, 'ancien serveur', '8792', true)]);
  await b.close(); process.exit(ko ? 1 : 0);
})();
