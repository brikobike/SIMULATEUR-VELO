// Keirin : règles, comportement du peloton et équité. node tests/piste/keirin.mjs
import { Anneau, CyclistePiste, PISTES } from '../../src/piste-physique.js';
import { Keirin, NIVEAUX, DIST } from '../../src/piste-keirin.js';
let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const an = new Anneau(PISTES[0]), alea = (g) => () => (g = (g * 16807) % 2147483647) / 2147483647;
// joueur simple : w1 derrière le derny, w2 au sprint, double en montant d'un couloir s'il est bloqué
function course(niveau, champ, g, w1, w2, { bouge = true } = {}) {
  const p = new CyclistePiste(an), k = new Keirin(an, p, { niveau, champ, hasard: alea(g) }), r = { cogne: 0, sort: null, devantDerny: 0, abri: 0, n: 0, vs: 0 };
  for (let t = 0; t < 400 && k.arrives.length < 6; t += 0.05) {
    p.abri = k.abri(); r.abri += p.abri; r.n++; const reste = DIST - p.D; let w = k.derny.la ? w1 : reste < 500 ? w2 : (w1 + w2) / 2; if (w1 === 'suit') { const f = k.devant(k.moi, k.corps()); w = k.derny.la || reste > 420 ? (f && f.D - p.D < 2.5 ? 60 : 420) : w2; }
    p.pas(0.05, p.D > DIST ? 0 : w); for (const e of k.pas(0.05)) if (e.type === 'derny') { r.sort = k.derny.D; r.vs = k.derny.v * 3.6; r.file = k.corps().map(o => +(k.derny.D - o.D).toFixed(1)).sort((a, b) => a - b); }
    if (bouge) { if (k.bloque === 1 && !k.derny.la && p.cible < 2.5) p.cible += 0.9; else if (!k.bloque && p.cible > 0.5 && k.libre(k.moi, k.corps(), 0.45, 3, 3)) p.cible = 0.45; }
    const c = k.corps(); for (let i = 0; i < c.length; i++) for (let j = 0; j < i; j++) if (Math.abs(c[i].D - c[j].D) < 1.2 && Math.abs(c[i].d - c[j].d) < 0.3) r.cogne++;
    if (k.derny.la && c.some(o => !o.derny && o.D > k.derny.D - 1)) r.devantDerny++;
  }
  return Object.assign(r, { rang: k.rang, k, t: k.bots.map(b => b.fini), abri: r.abri / r.n });
}
for (const [id, n] of Object.entries(NIVEAUX)) for (const champ of ['h', 'f']) {
  const R = Array.from({ length: 20 }, (_, i) => course(id, champ, 11 + i * 97, 'suit', id === 'champions' ? 1300 : id === 'confirme' ? 700 : 420));
  dit(`${n.nom}, ${champ}`, R.every(r => r.k.arrives.length === 6 && Math.abs(r.sort - (750 - an.arrivee)) < 1 && Math.abs(r.vs - n.v1) < 0.6 && !r.devantDerny), `derny sorti à ${R[0].vs.toFixed(1)} km/h, file ${R[0].file.join(' ')}, places ${R.map(r => r.rang).join('')}, vainqueur en ${Math.min(...R[0].t).toFixed(1)} s`);
  dit('  personne ne se traverse', R.reduce((a, r) => a + r.cogne, 0) < 20, R.map(r => r.cogne).join(' ')); 
  dit('  vainqueurs variés', new Set(R.map(r => r.k.classement.find(b => !b.moi).nom)).size > 1);
}
{ const r = course('confirme', 'h', 5, 120, 120); dit('trop lent : le peloton passe et la course se termine', r.k.arrives.filter(b => !b.moi).length === 5, `place ${r.rang}`); }
{ const r = course('confirme', 'h', 5, 1200, 1500); dit('impossible de dépasser le derny', !r.devantDerny && r.rang === 1, `place ${r.rang}, abri moyen ${r.abri.toFixed(2)}`); }
{ const p = new CyclistePiste(an); p.raz(0); p.abri = 0.64; for (let i = 0; i < 6000; i++) p.pas(0.05, 250); console.log('       250 W à l\'abri :', (p.vr * 3.6).toFixed(1), 'km/h'); }
process.exit(ko ? 1 : 0);
