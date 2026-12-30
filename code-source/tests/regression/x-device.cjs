const { chromium, devices } = require('playwright');
const crypto = require('crypto');
const store = { donnees: {}, parcours: new Map() };
async function mock(ctx) {
  await ctx.route('https://convertir.briko-bike.com/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
    const J = (o, st = 200) => route.fulfill({ status: st, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST' } });
    if (p === '/api/sante') return J({ ok: true, version: '1.10.1', en_file: 0, payant: false, strava: true, cafe: true });
    if (p === '/api/synchro' && m === 'GET') return J({ parcours: [...store.parcours.values()].map(x => ({ h: x.h, nom: x.nom, octets: x.buf.length, ajoute: 1 })), donnees: store.donnees, place: { utilise: 0, maxi: 5e8 } });
    if (p === '/api/synchro/donnees') { const d = JSON.parse(req.postData()).donnees || {}; for (const k in d) if (!store.donnees[k] || d[k].t > store.donnees[k].t) store.donnees[k] = d[k]; return J({ donnees: store.donnees }); }
    const mm = p.match(/^\/api\/synchro\/parcours\/([0-9a-f]+)$/);
    if (mm && m === 'POST') { const buf = req.postDataBuffer(); store.parcours.set(mm[1], { h: mm[1], nom: decodeURIComponent(req.headers()['x-nom-fichier'] || 'p'), buf }); return J({ ok: true }); }
    if (mm && m === 'GET') { const x = store.parcours.get(mm[1]); return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/octet-stream', body: x.buf }); }
    return J({ erreur: 'introuvable' }, 404);
  });
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // appareil A : PC
  const A = await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' }); await mock(A);
  await A.addInitScript(() => { localStorage.setItem('simvelo:jeton', 'J1'); });
  const pa = await A.newPage(); pa.on('pageerror', e => console.log('A ERR', String(e)));
  await pa.goto('http://localhost:8765/?reel&tod=noon'); await pa.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await pa.waitForTimeout(5000);
  await pa.setInputFiles('#gpxfile', __dirname + '/packs/siblas.simvelo');
  await pa.waitForFunction(() => __dbg.route().length < 30000, null, { timeout: 60000 }); await pa.waitForTimeout(8000);
  console.log('parcours sur le compte', store.parcours.size);
  await pa.click('#go'); await pa.waitForTimeout(3000);
  await pa.evaluate(() => { __dbg.bike.s = 0; });
  await pa.waitForFunction(() => __dbg.bike.s > 320, null, { timeout: 120000 });
  await pa.keyboard.press('Space'); await pa.waitForTimeout(3000);
  console.log('sess compte', store.donnees['simvelo:sess'] && store.donnees['simvelo:sess'].v.slice(0, 160));
  console.log('compte apres A', store.parcours.size);
  await A.close();
  // appareil B : téléphone neuf, même compte
  const B = await b.newContext({ ...devices['Pixel 7'], locale: 'fr-FR' }); await mock(B);
  await B.addInitScript(() => { localStorage.setItem('simvelo:jeton', 'J1'); });
  const pb = await B.newPage(); pb.on('pageerror', e => console.log('B ERR', String(e)));
  await pb.goto('http://localhost:8765/?reel&tod=noon'); await pb.waitForFunction(() => window.__dbg?.route()?.name === 'Siblas' && !document.getElementById('sessBox').hidden, null, { timeout: 180000, polling: 1000 }).catch(() => {}); await pb.waitForTimeout(3000);   // l'appli se recharge une fois avec les réglages du compte : durée variable
  console.log('B parcours chargé', await pb.evaluate(() => __dbg.route().name + ' ' + Math.round(__dbg.route().length)), 'sessBox', await pb.evaluate(() => !document.getElementById('sessBox').hidden && document.getElementById('sessTxt').textContent));
  await pb.screenshot({ path: '/tmp/regression-xdev-telephone.png' });
  await pb.click('#sessGo').catch(e => console.log('sessGo', e.message.split('\n')[0]));
  await pb.waitForTimeout(8000);
  const km = await pb.evaluate(() => __dbg.bike.s), nom = await pb.evaluate(() => __dbg.route().name);
  console.log('B reprise km', km);
  const okX = km > 300 && /siblas/i.test(nom);
  console.log((okX ? 'OK     ' : 'ÉCHEC  ') + 'le téléphone reprend la sortie commencée sur le PC');
  await pb.screenshot({ path: '/tmp/regression-xdev-reprise.png' });
  await b.close(); process.exit(okX ? 0 : 1);
})();
