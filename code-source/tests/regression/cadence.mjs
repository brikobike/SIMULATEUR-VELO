// 13.00 (un ami de Patrick : 94 tr/min au plus en pédalant, « Cadence max. 194 » sur Strava) : un relevé faux du capteur ne passe plus,
// ni en direct, ni dans le fichier envoyé à Strava. Les vraies accélérations restent entières. Sans navigateur, fichier FIT relu octet par octet.
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let T = 1000; Object.defineProperty(globalThis, 'performance', { value: { now: () => T }, configurable: true });
const { FtmsSource, PowerMeter } = await import('../../src/bluetooth.js');
const { Recorder } = await import('../../src/recorder.js');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const dv = (b) => new DataView(new Uint8Array(b).buffer);

// --- fichier FIT : cadences des points
const lire = (f) => { const v = new DataView(f.buffer, f.byteOffset, f.length), defs = {}, out = []; let o = 14; const fin = 14 + v.getUint32(4, true);
  while (o < fin) { const h = v.getUint8(o++), l = h & 15;
    if (h & 0x40) { const g = v.getUint16(o + 2, true), n = v.getUint8(o + 4), c = []; o += 5; for (let i = 0; i < n; i++, o += 3) c.push([v.getUint8(o), v.getUint8(o + 1)]); defs[l] = { g, c }; }
    else for (const [num, t] of defs[l].c) { if (defs[l].g === 20 && num === 4) out.push(v.getUint8(o)); o += t; } }
  return out; };
const sortie = (cad, trou = {}) => { const r = new Recorder(); let t = Date.parse('2026-12-28T10:00:00Z'); r.name = 'essai'; r.pts = cad.map((c, i) => { t += 1000 + (trou[i] || 0); return [t, 43, 5, 100, i * 8, 8, 180, c, 130, 1]; }); return r; };
const max = (l) => Math.max(...l), base = Array.from({ length: 60 }, (_, i) => 70 + (i % 9) * 3);   // 70 à 94
const avec = (i, ...v) => { const c = base.slice(); c.splice(i, v.length, ...v); return c; };
const fit = (c, tr) => lire(sortie(c, tr).toFIT());
ok('sortie sans défaut : inchangée', JSON.stringify(fit(base)) === JSON.stringify(base), max(fit(base)));
ok('un relevé à 194 : max 94', max(fit(avec(30, 194))) === 94, max(fit(avec(30, 194))));
ok('194 au premier et au dernier point', max(fit(avec(0, 194))) === 94 && max(fit(avec(59, 194))) === 94);
ok('194 figé 4 s puis arrêt', max(fit(avec(30, 194, 194, 194, 194, 0, 0, 0, 0, 0, 0))) === 94);
ok('194 en pleine roue libre : 0', fit(avec(20, 0, 0, 0, 0, 0, 0, 194, 0, 0, 0, 0, 0, 0))[26] === 0);
ok('194 juste après une pause', max(fit(avec(30, 194), { 30: 600000 })) === 94);
ok('fichier .tcx aussi', max([...sortie(avec(30, 194)).toTCX().matchAll(/<Cadence>(\d+)/g)].map(m => +m[1])) === 94);
const sprint = avec(20, 92, 101, 112, 124, 133, 138, 137, 130, 118, 104, 95);
ok('vrai sprint à 138 gardé entier', JSON.stringify(fit(sprint)) === JSON.stringify(sprint), max(fit(sprint)));
const velo = avec(20, ...Array(15).fill(125)); ok('vélocité 15 s à 125 gardée', JSON.stringify(fit(velo)) === JSON.stringify(velo));
const r = sortie(avec(30, 194)); r.toFIT(); ok('sortie gardée dans l\'appli non modifiée', r.pts[30][7] === 194);

// --- en direct : tours de pédalier (pédales, manivelle, capteur) puis home-trainer
const tours = (o, env) => { let rev = 0, h = 0, vu = 0; return { tour(rpm, n = 1, dRev = 1) { for (let i = 0; i < n; i++) { rev += dRev; h = (h + Math.round(61440 / rpm)) & 0xFFFF; T += 60000 / rpm; env(rev, h); vu = Math.max(vu, o.cadence); } }, get vu() { return vu; }, raz() { vu = 0; } }; };
{ const p = new PowerMeter(); const g = tours(p, (r, h) => p.parse(dv([0x20, 0, 200, 0, r & 255, r >> 8, h & 255, h >> 8])));
  g.tour(90, 10); g.tour(97, 1, 2); g.tour(90, 5); ok('pédales : deux tours comptés d\'un coup (194)', g.vu <= 97 && Math.abs(p.cadence - 90) <= 1, g.vu);
  g.raz(); for (const c of [95, 105, 115, 125, 135, 140, 140, 140]) g.tour(c); ok('pédales : vraie accélération à 140 suivie', p.cadence >= 139, p.cadence);
  T += 3000; g.raz(); g.tour(150, 8); ok('pédales : 150 maintenu, accepté', p.cadence >= 149, p.cadence); }
{ const s = new FtmsSource(), env = (c, n = 1) => { let m = 0; for (let i = 0; i < n; i++) { T += 250; s.parse(dv([0x44, 0, 0, 0, (c * 2) & 255, (c * 2) >> 8, 200, 0])); m = Math.max(m, s.cadence); } return m; };
  env(85, 8); ok('home-trainer : 194 pendant 1 s ignoré', env(194, 4) === 85 && env(86, 4) === 86); env(90, 4); env(130, 8); ok('home-trainer : 130 maintenu, accepté', s.cadence === 130, s.cadence);
  const f = new FtmsSource(), pg = (c) => { T += 250; f.parseFec(dv([0xA4, 9, 0x4E, 5, 0x19, 0, c, 0, 0, 200, 0, 0, 0])); return f.cadence; };
  for (let i = 0; i < 6; i++) pg(88); ok('home-trainer (mode Tacx) : 194 ignoré', pg(194) === 88 && pg(88) === 88); }
process.exit(ko ? 1 : 0);
