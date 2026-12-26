// Coach, conseils d'effort (Patrick, 2026-12-26) : quand il parle, et surtout quand il se tait. Sans navigateur, secondes simulées.
const S = {}; globalThis.localStorage = { getItem: (k) => S[k] ?? null, setItem: (k, v) => { S[k] = v; } };
const { CoachEffort, PHRASES } = await import('../../src/coach-effort.js');
const { readFileSync } = await import('node:fs');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
const de = (l) => Object.keys(PHRASES).find((k) => PHRASES[k] === l);
let T = Date.parse('2026-12-26T10:00:00');
// etapes : [durée s, mesures] ; renvoie [[seconde, conseil, variables]…]
function roule(etapes, { km = 0, refuse = () => false, vide = true } = {}) {
  if (vide) for (const k in S) delete S[k];
  const dits = []; let c;
  c = new CoachEffort((l, o) => { if (refuse(c.t)) return false; dits.push([c.t, de(l), o.vars, l]); }, () => km, () => T);
  for (const [d, m] of etapes) for (let i = 0; i < d; i++) c.tick(1, { reel: true, ftp: 200, cad: 85, g: 0, ...(typeof m === 'function' ? m(i) : m) });
  return dits;
}
const noms = (d) => d.map((x) => x[1]).join(',');
const chauf = [600, { p: 130, fc: 120 }];
let d;
d = roule([[7200, { p: 140, fc: 130, fcMax: 185 }]]); ok('2 h en endurance : silence', !d.length, noms(d));
d = roule([chauf, [50, { p: 260 }], [300, { p: 120 }]]); ok('sprint de 50 s : silence', !d.length, noms(d));
d = roule([chauf, [120, { p: 260 }]]); ok('zone 6 : prévenu après 1 min', d[0]?.[1] === 'zone6' && d[0][0] >= 660 && d[0][0] < 680, JSON.stringify(d));
d = roule([chauf, [400, { p: 260 }]]); ok('zone 6 qui dure : une seule bulle en 6 min', d.filter((x) => x[1] === 'zone6').length === 1, noms(d));
d = roule([chauf, [120, { p: 260, g: 0.07 }]], { km: 3.24 }); ok('zone 6 dans une bosse : km restants et watts conseillés', d[0]?.[1] === 'zone6Reste' && d[0][2].km === 3.2 && d[0][2].w === 180, JSON.stringify(d));
d = roule([chauf, [200, { p: 260 }]], { refuse: (t) => t < 700 }); ok('bulle occupée : le conseil revient ensuite', d[0]?.[0] === 700, JSON.stringify(d));
d = roule([chauf, [400, { p: 220 }]]); ok('zone 5 : prévenu après 5 min', d[0]?.[1] === 'zone5' && d[0][0] > 840, JSON.stringify(d));
d = roule([[300, { p: 210 }]]); ok('départ trop rapide', noms(d) === 'departVite', noms(d));
d = roule([chauf, [240, { p: 150, g: 0.06, fc: 175, fcMax: 185 }]]); ok('cœur trop haut dans une bosse', noms(d) === 'coeurBosse', noms(d));
d = roule([chauf, [240, { p: 150, g: 0.06, fc: 175, fcMax: 185 }], [200, { p: 100, fc: 140, fcMax: 185 }]]); ok('puis un mot quand il redescend', noms(d) === 'coeurBosse,coeurRedescend', noms(d));
d = roule([chauf, [240, { p: 150, g: 0.06, fc: 160, fcMax: 185 }]]); ok('cœur normal en montée : silence', !d.length, noms(d));
d = roule([chauf, [240, (i) => ({ p: 190, g: 0.06, fc: Math.min(168, 120 + i * 0.4) })]]); ok('sans FC max : montée rapide du cœur', noms(d) === 'coeurMonteVite', noms(d));
d = roule([chauf, [240, (i) => ({ reel: false, p: 0, g: 0.06, fc: Math.min(168, 120 + i * 0.4) })]]); ok('ceinture seule, sans puissance : prévenu aussi', noms(d) === 'coeurMonteVite', noms(d));
d = roule([[1200, { p: 140, fc: 130 }], [2400, { p: 140, fc: 144 }]]); ok('dérive du cœur', noms(d) === 'coeurDerive', noms(d));
d = roule([chauf, [200, { p: 150, g: 0.07, cad: 48 }]]); ok('pédale trop en force', noms(d) === 'cadence', noms(d));
d = roule([chauf, [200, { p: 150, g: 0.07, cad: null }]]); ok('sans capteur de cadence : silence', !d.length, noms(d));
d = roule([chauf, [900, { p: 170, g: 0.06 }], [100, { p: 90, g: -0.03 }]]); ok('belle montée : bravo', noms(d) === 'montee', noms(d));
d = roule([[1300, { p: 225, fc: 150 }]], { refuse: (t) => t < 1199 }); ok('20 min au-dessus de la FTP : refaire un test', noms(d).includes('ftpBasse'), noms(d));
d = roule([[1500, { p: 260, fc: 184, fcMax: 185, test: true, seance: true }]]); ok('test FTP : silence', !d.length, noms(d));
d = roule([[1500, { p: 240, fc: 174, fcMax: 185, seance: true }]]); ok("séance dure : la puissance vient du programme, silence", !d.length, noms(d));
d = roule([chauf, [600, { p: 260, course: true }]]); ok('course : pas de conseil de puissance', !d.length, noms(d));
d = roule([chauf, [600, { p: 300, reel: false }]]); ok('clavier, sans home-trainer : silence', !d.length, noms(d));
d = roule([chauf, [600, { p: 300, ftp: null }]]); ok('aucune FTP enregistrée : aucun conseil de zone', !d.length, noms(d));
// état de forme
const forme = (F, opt = {}) => { for (const k in S) delete S[k]; S['simvelo:forme'] = JSON.stringify(F); return roule([[700, { p: 130, ...opt }]], { vide: false }); };
d = forme({ '2026-12-24': 120, '2026-12-25': 130 }); ok('grosse charge ces deux jours', noms(d) === 'fatigue', noms(d));
ok('charge du jour ajoutée', JSON.parse(S['simvelo:forme'])['2026-12-26'] > 5);
d = roule([[700, { p: 130 }]], { vide: false }); ok('deuxième départ le même jour : pas répété', !d.length, noms(d));
d = forme({ '2026-12-10': 60 }); ok('reprise après 16 jours', d[0]?.[1] === 'reprise' && d[0][2].n === 16, JSON.stringify(d));
d = forme({ '2026-12-23': 50 }, { ftpDate: T - 70 * 86400000 }); ok('test FTP de plus de deux mois', noms(d) === 'ftpVieille', noms(d));
d = forme({ '2026-12-25': 60 }); ok('forme normale : silence', !d.length, noms(d));
// traductions
const src = readFileSync(new URL('../../src/i18n.js', import.meta.url), 'utf8');
const manque = Object.values(PHRASES).flat().filter((p) => !src.includes(JSON.stringify(p) + ': ['));
ok('phrases traduites', !manque.length, manque.length + ' manquantes, ex. ' + manque[0]);
process.exit(ko ? 1 : 0);
