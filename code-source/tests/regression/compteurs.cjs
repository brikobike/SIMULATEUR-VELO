// 12.11 (Patrick : importer les traces d'un compteur Garmin, Coros, Wahoo ou Hammerhead) : .fit, .tcx, .zip et .gz déposés dans
// l'appli, dans le café et partagés depuis Android → le serveur reçoit un GPX fidèle. Serveur remplacé par un faux.
// Les .fit d'essai sont écrits ici octet par octet, avec ce que font les vrais compteurs : gros-boutiste, champs ajoutés, trous GPS, fichier coupé.
const { chromium } = require('playwright'); const zlib = require('zlib'), path = require('path');
const N = 4000, P = Array.from({ length: N }, (_, i) => [44.1 + i * 6e-5, 5.2 + Math.sin(i / 200) * .01, 300 + 150 * Math.sin(i / 700)]);
const semi = (d) => Math.round(d * 2 ** 31 / 180);
function fit({ gros = false, dev = false, fin2 = false, gps = true, nom = '', coupe = 0 } = {}) {
  const b = [], u8 = (v) => b.push(Buffer.from([v])), u16 = (v) => { const x = Buffer.alloc(2); gros ? x.writeUInt16BE(v) : x.writeUInt16LE(v); b.push(x); }, u32 = (v) => { const x = Buffer.alloc(4); gros ? x.writeUInt32BE(v >>> 0) : x.writeUInt32LE(v >>> 0); b.push(x); };
  if (nom) { u8(0x41); u8(0); u8(gros ? 1 : 0); u16(31); u8(1); b.push(Buffer.from([5, 24, 7])); u8(1); const s = Buffer.alloc(24); s.write(nom); b.push(s); }
  u8(dev ? 0x60 : 0x40); u8(0); u8(gros ? 1 : 0); u16(20); u8(5);
  b.push(Buffer.from([253, 4, 0x86, 0, 4, 0x85, 1, 4, 0x85, fin2 ? 78 : 2, fin2 ? 4 : 2, fin2 ? 0x86 : 0x84, 7, 2, 0x84])); if (dev) b.push(Buffer.from([1, 0, 2, 0]));
  P.forEach((p, i) => { const vide = !gps || i % 500 === 250; u8(0); u32(1150000000 + i); u32(vide ? 0x7fffffff : semi(p[0])); u32(vide ? 0x7fffffff : semi(p[1])); const a = Math.round((p[2] + 500) * 5); fin2 ? u32(a) : u16(a); u16(210); if (dev) u16(7); });
  let d = Buffer.concat(b); const h = Buffer.alloc(14); h[0] = 14; h[1] = 32; h.writeUInt32LE(d.length, 4); h.write('.FIT', 8);
  d = Buffer.concat([h, d, Buffer.alloc(2)]); return coupe ? d.subarray(0, Math.floor(d.length * coupe)) : d;
}
const tcx = Buffer.from(`<?xml version="1.0"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Id>2026-12-20T08:12:00Z</Id><Lap><Track>${P.map((p) => `<Trackpoint><Time>2026-12-20T08:12:00Z</Time><Position><LatitudeDegrees>${p[0]}</LatitudeDegrees><LongitudeDegrees>${p[1]}</LongitudeDegrees></Position><AltitudeMeters>${p[2]}</AltitudeMeters></Trackpoint>`).join('')}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`);
function zip(nom, d, comprime) {
  const c = comprime ? zlib.deflateRawSync(d) : d, n = Buffer.from(nom), l = Buffer.alloc(30), e = Buffer.alloc(46), f = Buffer.alloc(22);
  l.writeUInt32LE(0x04034b50); l.writeUInt16LE(comprime ? 8 : 0, 8); l.writeUInt16LE(n.length, 26);   // tailles à 0 dans l'en-tête, comme les .zip faits à la volée
  e.writeUInt32LE(0x02014b50); e.writeUInt16LE(comprime ? 8 : 0, 10); e.writeUInt32LE(c.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(n.length, 28);
  f.writeUInt32LE(0x06054b50); f.writeUInt16LE(1, 8); f.writeUInt16LE(1, 10); f.writeUInt32LE(46 + n.length, 12); f.writeUInt32LE(30 + n.length + c.length, 16);
  return Buffer.concat([l, n, c, e, n, f]);
}
const lire = (s) => [...s.matchAll(/<trkpt lat="([-\d.]+)" lon="([-\d.]+)"><ele>([-\d.]+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
const CAS = [   // fichier, contenu, part des points attendue, nom attendu
  ['18234567_ACTIVITY.fit', fit(), 1, /^Sortie du \d\d-\d\d-\d{4} \d\dh\d\d$/], ['2026-12-25-081200-ELEMNT BOLT.fit', fit({ fin2: true, dev: true }), 1, /^Sortie du /],
  ['Tour du Luberon.fit', fit({ gros: true }), 1, /^Tour du Luberon$/], ['course.fit', fit({ nom: 'Col & Vallée' }), 1, /^Col &amp; Vallée$/],
  ['coupe.fit', fit({ coupe: .5 }), .5, /./], ['sortie.tcx', tcx, 1, /./], ['18234567.zip', zip('18234567_ACTIVITY.fit', fit(), true), 1, /^Sortie du /],
  ['brut.zip', zip('a/b.fit', fit(), false), 1, /./], ['x.fit.gz', zlib.gzipSync(fit()), 1, /./],
  ['salon.fit', fit({ gps: false }), 0, /pas de position GPS/], ['photos.zip', zip('a.jpg', Buffer.from('x'), false), 0, /ne contient pas de sortie/]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let ko = 0;
  const page = async (android) => {
    const p = await (await b.newContext({ locale: 'fr-FR' })).newPage(); p.recu = []; p.on('pageerror', (e) => { console.log('ERR', String(e)); ko++; });
    await p.route('https://convertir.briko-bike.com/**', (r) => {
      const q = r.request(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers });
      if (!/\/api\/travaux$/.test(q.url())) return r.fulfill({ status: 404, headers, json: {} });
      p.recu.push(q.postDataBuffer().toString()); return r.fulfill({ status: 202, headers, json: { id: 'x', nom: 'x' } });
    });
    if (android) await p.addInitScript((b64) => {
      let r = { nom: '18234567_ACTIVITY.fit', b64 }; window.Capacitor = { PluginHeaders: [{ name: 'SimVelo', methods: [{ name: 'fichierRecu' }] }], Plugins: { SimVelo: { addListener() {}, fichierRecu: async () => { const x = r; r = {}; return x; } } } };
    }, android);
    return p;
  };
  const juger = (nom, txt, part, attendu) => {
    const Q = lire(txt || ''), A = P.filter((_, i) => i % 500 !== 250 || /tcx/.test(nom)), n = A.length * part, t = /<trk><name>(.*?)<\/name>/.exec(txt || '')?.[1] || '';
    const ok = Math.abs(Q.length - n) <= n * .01 + 1 && Q.every((q, i) => Math.abs(q[0] - A[i][0]) < 2e-6 && Math.abs(q[1] - A[i][1]) < 2e-6 && Math.abs(q[2] - A[i][2]) < .2) && attendu.test(t);
    if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + nom, `${Q.length} points, « ${t} »`);
  };
  // tous les formats, sur le module seul (page vide : rapide)
  const formats = async () => {
    const js = require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../../src/trace.js')], bundle: true, format: 'iife', globalName: 'T', write: false }).outputFiles[0].text;
    const p = await (await b.newContext({ locale: 'fr-FR' })).newPage(); await p.addScriptTag({ content: js });
    for (const [nom, d, part, attendu] of CAS) {
      const r = await p.evaluate(async ([nom, b64]) => { try { return await T.enGPX(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, nom); } catch (e) { return { erreur: e.message }; } }, [nom, d.toString('base64')]);
      if (part) juger(nom, r.texte, part, attendu); else { const ok = attendu.test(r.erreur || ''); if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + nom, r.erreur); }
    }
  };
  // dans l'appli : un fichier de compteur part en conversion, une sortie sans GPS est expliquée
  const appli = async () => {
    const p = await page(); await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 60000 });
    for (const [name, buffer, part, attendu] of [CAS[6], CAS[9]]) {
      p.recu.length = 0; await p.evaluate(() => { document.getElementById('err').textContent = ''; });
      await p.setInputFiles('#gpxfile', { name, mimeType: 'application/octet-stream', buffer });
      for (let i = 0; i < 150 && !p.recu.length && !(!part && await p.textContent('#err')); i++) await p.waitForTimeout(100);
      if (part) juger(name, p.recu[0], part, attendu);
      else { const e = await p.textContent('#err'), ok = attendu.test(e) && !p.recu.length; if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + name, e); }
      await p.evaluate(() => document.getElementById('convStop').click());
    }
  };
  const partage = async () => {
    const p = await page(fit().toString('base64')); await p.goto('http://localhost:8765/?tod=noon');
    for (let i = 0; i < 600 && !p.recu.length; i++) await p.waitForTimeout(100);
    juger('partagé depuis Android', p.recu[0], 1, /^Sortie du /);
  };
  // liens partagés par Strava et Garmin Connect (12.12) : bonne page ouverte, puis fichier choisi
  const liens = async () => {
    const p = await (await b.newContext({ locale: 'fr-FR', viewport: { width: 412, height: 860 } })).newPage(); p.on('pageerror', (e) => { console.log('ERR', String(e)); ko++; });
    await p.route('https://convertir.briko-bike.com/**', (r) => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: {} }));
    await p.addInitScript(() => {
      window.__f = [{ site: 'strava', id: '123456', lien: 'https://strava.app.link/abc' }]; window.__web = [];
      window.Capacitor = { PluginHeaders: [{ name: 'SimVelo', methods: [{ name: 'fichierRecu' }] }], Plugins: { SimVelo: { addListener(n, f) { window.__recu = f; }, fichierRecu: async () => __f.shift() || {}, ouvrirWeb: async (o) => { __web.push(o.url); } } } };
    });
    await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => !document.getElementById('lienBox').hidden, null, { timeout: 60000 });
    const voir = (nom, ok, x = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + nom, x); };
    const ouvrir = async (f) => { if (f) { await p.evaluate((f) => { __f.push(f); __recu(); }, f); await p.waitForTimeout(500); } await p.evaluate(() => document.getElementById('lienWeb').click()); return p.evaluate(() => __web.at(-1)); };
    if (process.env.PHOTO) await p.screenshot({ path: process.env.PHOTO });
    let u = await ouvrir(); voir('lien Strava : export GPX de la sortie', u === 'https://www.strava.com/activities/123456/export_gpx', u);
    u = await ouvrir({ site: 'strava', id: '', lien: 'https://strava.app.link/abc' }); voir('lien Strava court non suivi : page de la sortie', u === 'https://strava.app.link/abc', u);
    u = await ouvrir({ site: 'garmin', id: '9', lien: 'https://connect.garmin.com/modern/activity/9' }); voir('lien Garmin : page de la sortie', u === 'https://connect.garmin.com/modern/activity/9' && /Garmin/.test(await p.textContent('#lienT')), u);
    u = await ouvrir({ site: 'strava', id: '77', lien: 'https://strava.app.link/abc', ouvert: true }); voir('navigateur déjà ouvert par l\'APK 1.8 : « Ouvrir » expliqué', /touchez « Ouvrir »/.test(await p.textContent('#lienTxt')) && /77\/export_gpx/.test(u), u);
    if (process.env.PHOTO) await p.screenshot({ path: process.env.PHOTO });
    await p.evaluate(() => { __f.push({ site: '' }); __recu(); }); await p.waitForTimeout(500); voir('autre texte partagé : expliqué', /ne contient pas/.test(await p.textContent('#err')));
  };
  await formats(); await Promise.all([appli(), partage(), liens()]);
  await b.close(); process.exit(ko ? 1 : 0);
})();
