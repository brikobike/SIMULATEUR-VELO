// 11.67 (Patrick : « il reçoit un message fichier trop gros ») : un GPX de plus de 5 Mo (cardio, puissance, heure à chaque seconde)
// est allégé avant l'envoi, dans l'appli et dans le café ; un petit GPX part tel quel. Serveur remplacé par un faux qui refuse > 5 Mo.
// Pour essayer avec le vrai code du serveur lancé en local : SERVEUR=http://127.0.0.1:8099
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const VRAI = process.env.SERVEUR, LIMITE = 5_000_000;
function gpx(n, pasM, riche, nom) {   // n points espacés de pasM mètres, en lacets
  const l = []; let la = 44, lo = 4, cap = 0;
  for (let i = 0; i < n; i++) {
    cap = Math.sin(i / 90) * 1.2; la += Math.cos(cap) * pasM / 111000; lo += Math.sin(cap) * pasM / 80000;
    l.push(`<trkpt lat="${la.toFixed(riche ? 14 : 6)}" lon="${lo.toFixed(riche ? 14 : 6)}"><ele>${(300 + 200 * Math.sin(i / 3000)).toFixed(1)}</ele>` + (riche ? `<time>2026-07-01T06:00:00.000Z</time><extensions><power>210</power><gpxtpx:TrackPointExtension><gpxtpx:atemp>21</gpxtpx:atemp><gpxtpx:hr>140</gpxtpx:hr><gpxtpx:cad>85</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions>` : '') + '</trkpt>');
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="essai" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>${nom}</name><trkseg>\n${l.join('\n')}\n</trkseg></trk></gpx>`;
}
const lire = (s) => [...s.matchAll(/<trkpt lat="([-\d.]+)" lon="([-\d.]+)"/g)].map(m => [+m[1], +m[2]]);
const km = (P) => { let d = 0; for (let i = 1; i < P.length; i++) d += Math.hypot((P[i][0] - P[i - 1][0]) * 110540, (P[i][1] - P[i - 1][1]) * 111320 * Math.cos(P[i][0] * Math.PI / 180)); return d / 1000; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0;
  const cas = [['petit GPX, envoyé tel quel', gpx(3000, 7, true, 'Petit'), true], ['trace de 200 km, 1 point par seconde', gpx(29000, 7, true, 'Sortie &amp; col'), false],
    ['trace de 550 km très dense', gpx(180000, 3.05, true, 'Ultra'), false], ['trace de 2500 km', gpx(170000, 14.7, true, 'Traversée'), false]];
  const p = await (await b.newContext({ locale: 'fr-FR' })).newPage();
  p.on('pageerror', e => { console.log('ERR', String(e)); ko++; });
  const fic = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gpx-')), 'essai.gpx');   // par le disque : Playwright refuse plus de 50 Mo en mémoire
  let recu = null, rep = null;
  await p.route('https://convertir.briko-bike.com/**', async (r) => {
    const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (!/\/api\/travaux$/.test(q.url())) return r.fulfill({ status: 404, headers: cors, json: {} });
    recu = q.postDataBuffer();
    if (VRAI) { const x = await fetch(VRAI + '/api/travaux', { method: 'POST', body: recu }); rep = [x.status, await x.json()]; }
    else rep = recu.length > LIMITE ? [413, { erreur: 'fichier trop gros' }] : [202, { id: 'x', nom: 'x' }];
    return r.fulfill({ status: rep[0], headers: cors, json: rep[1] });
  });
  await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  for (const [nom, txt, pareil] of cas) {
    recu = rep = null; fs.writeFileSync(fic, txt);
    await p.setInputFiles('#gpxfile', fic, { timeout: 60000 });
    if (nom.includes('2500')) {   // trop long pour le serveur : rien n'est envoyé, le convertisseur est proposé
      await p.waitForFunction(() => !document.getElementById('convPc').hidden, null, { timeout: 240000 }).catch(() => {});
      const r = await p.evaluate(() => [document.getElementById('convTxt').textContent, [...document.querySelectorAll('#convPc button')].map(b => b.textContent).join(' | ')]);
      const ok = !recu && /2328 km/.test(r[0]) && /Télécharger|lien/.test(r[1]); if (!ok) ko++;
      console.log((ok ? 'OK     ' : 'ÉCHEC  ') + nom + ' : convertisseur pour ordinateur proposé, rien envoyé', JSON.stringify(r)); continue;
    }
    for (let i = 0; i < 360 && !rep; i++) await p.waitForTimeout(500);
    await p.waitForTimeout(500);
    const A = lire(txt), B = recu ? lire(recu.toString()) : [], a = km(A), c = km(B);
    const bouts = B.length && [0, 1].every(j => Math.abs(A[0][j] - B[0][j]) < 2e-6 && Math.abs(A.at(-1)[j] - B.at(-1)[j]) < 2e-6);
    const attendu = 202;
    const ok = rep && rep[0] === attendu && bouts && Math.abs(a - c) / a < .005 && (!pareil || recu.toString() === txt);
    if (!ok) ko++;
    console.log((ok ? 'OK     ' : 'ÉCHEC  ') + nom, `${(txt.length / 1e6).toFixed(1)} Mo → ${((recu?.length || 0) / 1e6).toFixed(1)} Mo, ${a.toFixed(1)} → ${c.toFixed(1)} km, ${A.length} → ${B.length} points`, VRAI ? JSON.stringify(rep) + ' ' + await p.textContent('#convTxt') : '');
    await p.evaluate(() => document.getElementById('convStop').click());
  }
  fs.rmSync(path.dirname(fic), { recursive: true });
  await b.close(); process.exit(ko ? 1 : 0);
})();
