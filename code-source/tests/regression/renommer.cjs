// 11.63 (Patrick : « lorsque je renomme des parcours […] il revient dans l'ancien nom »)
// Deux appareils du même compte : un nom choisi sur l'un doit arriver et rester sur l'autre (parcours simple et en tronçons).
const { chromium } = require('playwright'), fs = require('fs'), crypto = require('crypto');
const URL0 = process.env.URL0 || 'http://localhost:8765/';
const store = { donnees: {}, parcours: new Map() };
let ko = 0, cafe = false; const ok = (c, m, x) => { console.log((c ? 'OK     ' : 'ÉCHEC  ') + m + (c ? '' : ' : ' + JSON.stringify(x))); if (!c) ko = 1; };
// clé lue dans pack.js : sert à fabriquer 3 tronçons d'essai à partir du pack Siblas
async function troncons() {
  const src = fs.readFileSync(__dirname + '/../../src/pack.js', 'utf8').replace(/^import .*$/gm, 'const t = (s) => s;') + '\nexport { keyBytes };';
  const M = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const f = fs.readFileSync(__dirname + '/packs/siblas.simvelo'), brut = f.buffer.slice(f.byteOffset, f.byteOffset + f.length);
  const c = Buffer.from(await M.unwrapPack(brut)), L = c.readUInt32LE(8), H0 = JSON.parse(c.subarray(12, 12 + L)), fin = c.subarray(12 + L);
  return [1, 2, 3].map(n => {
    const H = JSON.parse(JSON.stringify(H0)); H.name = `Serie Essai (${n}/3)`; H.serie = { id: 'essai1', n, total: 3, km0: 0, km_total: 60, nom: 'Serie Essai' };
    let len = 0, j;   // les décalages des sections dépendent de la longueur de l'en-tête : on itère jusqu'à stabilité
    for (let k = 0; k < 5; k++) { const d = len - L; for (const s of Object.keys(H0.sections)) if (H0.sections[s]) H.sections[s].offset = H0.sections[s].offset + d; j = Buffer.from(JSON.stringify(H)); if (j.length === len) break; len = j.length; }
    const t = Buffer.alloc(12); t.write('SIMVELO1'); t.writeUInt32LE(len, 8);
    const iv = crypto.randomBytes(12), a = crypto.createCipheriv('aes-256-gcm', Buffer.from(M.keyBytes()), iv);
    const x = Buffer.concat([a.update(Buffer.concat([t, j, fin])), a.final(), a.getAuthTag()]);
    return { name: `essai-${n}.simvelo`, mimeType: 'application/octet-stream', buffer: Buffer.concat([Buffer.from('SIMVELO2'), iv, x]) };
  });
}
async function appareil(b, nom, prep) {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 600 }, locale: 'fr-FR' });
  await ctx.route('https://convertir.briko-bike.com/**', async (route) => {
    const q = route.request(), p = new URL(q.url()).pathname, m = q.method(), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const J = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (p === '/api/sante') return J({ ok: true, version: '1.13.2' });
    if (p === '/api/synchro') return J({ parcours: [...store.parcours.values()].map(x => ({ h: x.h, nom: x.nom, octets: x.buf.length, ajoute: 1 })), donnees: store.donnees, place: { utilise: 0, maxi: 1e9 } });
    if (p === '/api/synchro/donnees') { const d = JSON.parse(q.postData()).donnees || {}; for (const k in d) if (!store.donnees[k] || d[k].t > store.donnees[k].t) store.donnees[k] = d[k]; return J({ donnees: store.donnees }); }
    if (p === '/api/cafe/direct' && cafe) return J({ pseudo: 'Test', copains: [], demandes: [], envoyees: [], bloques: [], comptoir: 0 });
    const h = p.match(/^\/api\/synchro\/parcours\/([0-9a-f]+)$/)?.[1];
    if (h && m === 'POST') { store.parcours.set(h, { h, nom: decodeURIComponent(q.headers()['x-nom-fichier'] || 'p'), buf: q.postDataBuffer() }); return J({ ok: true }); }
    if (h) return route.fulfill({ status: 200, headers: H, contentType: 'application/octet-stream', body: store.parcours.get(h).buf });
    return J({ erreur: 'introuvable' }, 404);
  });
  await ctx.addInitScript(() => { localStorage.setItem('simvelo:jeton', 'J1'); window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 2500); });   // image presque arrêtée : seule la liste compte
  const p = await ctx.newPage(); p.on('pageerror', e => console.log(nom, 'ERREUR', String(e)));
  p.suivant = ''; p.on('dialog', d => d.accept(d.type() === 'prompt' ? p.suivant : undefined));
  await ouvrir(p); return p;
}
const ouvrir = async (p) => { await p.goto(URL0 + '?tod=noon'); await p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 90000 }); await p.waitForTimeout(4000); };
const noms = (p) => p.evaluate(() => [...document.querySelectorAll('#lib .libname')].map(e => e.textContent));
const synchro = async (p) => { await synchro1(p); await synchro1(p); };   // la première peut être celle déjà en cours
const synchro1 = async (p) => {
  const avant = await p.evaluate(() => JSON.parse(localStorage.getItem('simvelo:synclast') || '{}').at || 0);
  await p.evaluate(() => document.getElementById('acctSyncBtn').click());
  await p.waitForFunction((a) => (JSON.parse(localStorage.getItem('simvelo:synclast') || '{}').at || 0) > a, avant, { timeout: 90000 }); await p.waitForTimeout(1500);
};
const renommer = async (p, de, vers) => {
  p.suivant = vers;
  await p.evaluate((de) => { const r = [...document.querySelectorAll('#lib .librow')].find(r => r.querySelector('.libname').textContent.startsWith(de)); [...r.querySelectorAll('button')].find(b => b.textContent === '✏️').click(); }, de);
  await p.waitForTimeout(1500);
};
const importer = async (p, f) => { await p.setInputFiles('#gpxfile', f); await p.waitForTimeout(5000); };
// la liste se redessine un peu après l'action : on attend jusqu'à 25 s l'état voulu
const voir = async (p, c, m) => { let l; for (let i = 0; i < 50; i++) { l = await noms(p); if (c(l)) break; await p.waitForTimeout(500); } ok(c(l), m, l); };
const a = (l, n) => l.filter(x => x.startsWith(n)).length;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const T = await troncons(), S = __dirname + '/packs/siblas.simvelo';
  const A = await appareil(b, 'PC'); await importer(A, S); await importer(A, T.slice(0, 2)); await synchro(A);
  let l = await noms(A); const siblas = l.find(x => /siblas/i.test(x)).split(' · ')[0]; console.log('au départ', l);
  const B = await appareil(b, 'téléphone'); await synchro(B); await voir(B, l => a(l, siblas) === 1 && a(l, 'Serie Essai') === 1, 'le téléphone reçoit les parcours');
  await renommer(B, siblas, 'Ma boucle'); await renommer(B, 'Serie Essai', 'Mon grand tour');
  await voir(B, l => a(l, 'Ma boucle') === 1 && a(l, 'Mon grand tour') === 1, 'renommés sur le téléphone');
  await synchro(B); await ouvrir(B); await voir(B, l => a(l, 'Ma boucle') === 1 && a(l, 'Mon grand tour') === 1 && !a(l, siblas) && !a(l, 'Serie Essai'), 'noms gardés après synchro et réouverture');
  await synchro(A); await voir(A, l => a(l, 'Ma boucle') === 1 && a(l, 'Mon grand tour') === 1 && !a(l, siblas), 'noms arrivés sur le PC');
  await importer(A, T[2]); await importer(A, T[0]); await voir(A, l => l.some(x => x.startsWith('Mon grand tour · 3/3')) && !a(l, 'Serie Essai'), 'tronçons ajoutés ou refaits après : nom gardé');
  await importer(A, S); await voir(A, l => a(l, 'Ma boucle') === 1 && !a(l, siblas), 'même fichier ajouté à nouveau : nom gardé, pas de doublon');
  await renommer(A, 'Ma boucle', 'Boucle du dimanche'); await synchro(A); await synchro(B); await voir(B, l => a(l, 'Boucle du dimanche') === 1 && a(l, 'Mon grand tour') === 1, 'second renommage, du PC vers le téléphone');
  // parcours renommé avec une version d'avant la 11.63 (aucune date de renommage)
  await A.evaluate(() => new Promise((res) => { const r = indexedDB.open('simvelo', 1); r.onsuccess = () => { const t = r.result.transaction('packs', 'readwrite'), s = t.objectStore('packs'), g = s.get('libindex'); g.onsuccess = () => { const l = g.result; for (const e of l) { delete e.nomT; delete e.nom0; delete e.nomVu; if (e.serie) e.serie.nom = 'Ancien choix'; } s.put(l, 'libindex'); }; t.oncomplete = res; }; }));
  store.donnees = Object.fromEntries(Object.entries(store.donnees).filter(([k]) => !k.startsWith('nom:')));
  const C = await appareil(b, 'neuf'); await ouvrir(A); await synchro(A); await synchro(C);
  await voir(C, l => a(l, 'Boucle du dimanche') === 1 && a(l, 'Ancien choix') === 1, 'renommages d\'avant la 11.63 récupérés sur un appareil neuf');
  // liste des parcours du café (téléphone)
  cafe = true; await C.goto(URL0 + 'cafe.html'); await C.waitForTimeout(3000);
  await C.evaluate(() => document.querySelector('#nav [data-v=parcours]').click()); await C.waitForTimeout(2500);
  const liste = await C.evaluate(() => document.getElementById('plist')?.innerText || 'liste absente'); ok(/Boucle du dimanche/.test(liste) && /Ancien choix · 1\/3/.test(liste), 'mêmes noms dans le café', liste);
  await b.close(); process.exit(ko);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
