// Fantôme du meilleur chrono (12.84) : enregistrement, comparaison, choix. Calculs seuls, sans navigateur.
const M = new Map(); globalThis.localStorage = { getItem: k => M.has(k) ? M.get(k) : null, setItem: (k, v) => M.set(k, String(v)), removeItem: k => M.delete(k), key: i => [...M.keys()][i], get length() { return M.size; } };
const F = await import('../../src/fantome.js');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const near = (a, b, e) => Math.abs(a - b) <= e;
// roule de a à b à v m/s ; att = attente au départ ; arret = [s, durée]
function roule(k, L, a, b, v, { reel = true, att = 0, arret = null, coupe = null } = {}) {
  let tr = new F.Trace(k, L, a), s = a, t = 0; const dt = 0.1;
  for (; t < att; t += dt) tr.pas(dt, s, t, reel, 0);
  while (s < b) {
    if (arret && s >= arret[0]) { for (let i = 0; i < arret[1] * 10; i++) { t += dt; tr.pas(dt, s, t, reel, 0); } arret = null; }
    if (coupe && s >= coupe) { tr.garder(7); tr = F.reprendre(7, k); coupe = null; ok('reprise après fermeture : trace retrouvée', !!tr); s = Math.round(s); }
    t += dt; s = Math.min(b, s + v * dt); tr.pas(dt, s, t, reel, 200);
  }
  return tr.finir();
}
let r = roule('A:20000', 20000, 0, 20000, 10, { att: 30 });
ok('premier chrono gardé', r.garde && r.gain === null, r); ok('l\'attente avant de pédaler ne compte pas', near(r.temps, 2000, 0.5), r.temps);
let c = F.lire('A:20000')[0];
ok('passages relus', near(F.temps(c, 5025), 502.5, 0.3) && near(F.position(c, 1000), 10000, 5) && F.temps(c, 20001) === null && F.position(c, 1e6) === 20000);
ok('place : moins de 2 Ko pour 20 km', JSON.stringify(c).length < 2000, JSON.stringify(c).length);
r = roule('A:20000', 20000, 0, 20000, 9); ok('moins bon : l\'ancien reste, écart annoncé', !r.garde && near(r.gain, -222, 2) && near(F.total(F.lire('A:20000')[0]), 2000, 1), r);
r = roule('A:20000', 20000, 0, 20000, 11, { arret: [8000, 60], coupe: 12000 }); ok('meilleur malgré un arrêt et une reprise : remplacé', r.garde && near(r.gain, 2000 - 20000 / 11 - 60, 2), r);
r = roule('A:20000', 20000, 0, 9000, 15); ok('sortie abandonnée plus rapide : ne remplace pas le chrono entier', !r.garde && F.lire('A:20000').length === 1, r);
ok('clavier : jamais de chrono', roule('B:9000', 9000, 0, 9000, 10, { reel: false }) === null); ok('moins de 1 km : rien', roule('B:9000', 9000, 0, 900, 5) === null);
roule('C:50000', 50000, 0, 20000, 10); r = roule('C:50000', 50000, 19990.37, 50000, 8); let l = F.lire('C:50000');
ok('parcours fait en deux fois : deux portions', r.garde && l.length === 2, l.length);
ok('départ au km 20 : on suit la seconde portion', F.choisir(l, 20000).b === 50000); ok('départ au km 5 : la première', F.choisir(l, 5000).a === 0); ok('près de la fin : personne', F.choisir(l, 49500) === null);
r = roule('C:50000', 50000, 0, 50000, 7); l = F.lire('C:50000'); ok('parcours enfin fait d\'une traite : une seule portion', r.garde && l.length === 1 && l[0].b === 50000);
for (const a of [0, 49.996, 50, 50.004, 123.456]) for (const b of [1499.996, 1500, 1500.004, 1523.4]) if (!F.valide({ ...roule('D' + a + b, 3000, a, b, 10), ...F.lire('D' + a + b)[0] })) ok(`bornes ${a} → ${b}`, false);
ok('données abîmées ignorées', !F.valide({ a: 0, b: 2000, p: 50, d: '1,2' }) && !F.valide(null) && !F.valide({ a: 0, b: 2000, p: 50, d: '<x>' }));
new F.Trace('E:5000', 5000, 0); { const t = new F.Trace('E:5000', 5000, 0); for (let i = 1; i <= 2000; i++) t.pas(0.1, i, i / 10, true, 200); t.garder(9); }
ok('sortie laissée en plan : comptée au départ suivant', F.solder()?.garde && F.lire('E:5000').length === 1 && F.reprendre(9, 'E:5000') === null);
// compte : deux appareils, chacun son chrono, le meilleur gagne des deux côtés
const srv = {}, s = { envoyerDonnees: async (d) => Object.assign(srv, d) }, pc = new Map(M);
await F.synchroniser(s, srv); M.clear(); roule('A:20000', 20000, 0, 20000, 12); await F.synchroniser(s, srv);
ok('compte : le téléphone reçoit les autres parcours', F.lire('C:50000').length === 1); ok('compte : le meilleur chrono gagne', near(F.total(JSON.parse(srv['fan:A:20000'].v)[0]), 20000 / 12, 1));
M.clear(); for (const [k, v] of pc) M.set(k, v); let n = 0; await F.synchroniser({ envoyerDonnees: async () => n++ }, srv);
ok('compte : le PC reçoit le meilleur, rien à renvoyer', near(F.total(F.lire('A:20000')[0]), 20000 / 12, 1) && n === 0, n);
for (let i = 0; i < 60; i++) roule('Z' + i, 3000, 0, 1500, 10); ok('40 parcours au plus sur l\'appareil', F.cles().length <= 40, F.cles().length);
process.exit(ko ? 1 : 0);
