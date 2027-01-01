// Cycliste repère : W/kg constants quelle que soit la pente, même vitesse que nous à W/kg égaux, attente au bout du tracé rattrapée.
import { Repere, borne } from '../../src/repere.js';
import { BikePhysics } from '../../src/sim.js';
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
const pente = (s) => s < 1000 ? 0.08 : s < 2500 ? -0.07 : s < 3500 ? 0 : s < 4000 ? 0.15 : -0.02;
const ctx = (o = {}) => ({ wkg: 3, corps: 75, masse: 83.5, cda: 0.33, longueur: 6000, sampleAt: (s) => ({ grade: pente(s), head: 0, surf: 0 }), crr: () => 0.0045, vent: () => 0, ...o });
const r = new Repere(), moi = new BikePhysics(); moi.mass = 83.5; const W = new Set(); let ecart = 0;
const pas = r.velo.step.bind(r.velo); r.velo.step = (h, w, g) => { W.add(w); return pas(h, w, g); };
for (let i = 0; i < 60 * 3600 && moi.s < 5900; i++) { moi.step(1 / 60, 225, pente(moi.s)); r.pas(1 / 60, ctx()); ecart = Math.max(ecart, Math.abs(r.s - moi.s)); }
ok('3 W/kg × 75 kg = 225 W à chaque pas, montées et descentes', W.size === 1 && W.has(225), [...W]);
ok('à W/kg égaux : côte à côte sur tout le parcours', moi.s >= 5900 && ecart < 0.01, [moi.s, ecart]);
const vit = (g, wkg) => { const x = new Repere(); for (let i = 0; i < 4000; i++) x.pas(0.1, ctx({ wkg, longueur: 1e9, sampleAt: () => ({ grade: g, head: 0, surf: 0 }) })); return x.v * 3.6; };
const P = (v, g) => { v /= 3.6; const th = Math.atan(g); return v * (83.5 * 9.81 * (0.0045 * Math.cos(th) + Math.sin(th)) + 0.6 * 0.33 * v * v) / 0.975 / 75; };
for (const g of [0.12, 0.05, 0, -0.04, -0.06]) { const v = vit(g, 3); ok(`pente ${g * 100} % : ${v.toFixed(1)} km/h, soit ${P(v, g).toFixed(2)} W/kg`, Math.abs(P(v, g) - 3) < 0.02); }
const a = new Repere(), b = new Repere(); for (let i = 0; i < 9000; i++) { a.pas(0.1, ctx({ longueur: 800 })); b.pas(0.1, ctx({ longueur: 1e9 })); }
ok('attend au bout du tracé', a.s === 800 && a.v === 0 && a.dette > 1, [a.s, a.dette]); a.pas(0.1, ctx({ longueur: 1e9 })); b.pas(0.1, ctx({ longueur: 1e9 }));
ok('le temps d\'attente est rattrapé quand la route continue', Math.abs(a.s - b.s) < 40, [a.s, b.s]);
ok('réglage borné', borne('') === 3 && borne(0.2) === 1 && borne(12) === 7 && borne('2.84') === 2.8);
process.exit(ko ? 1 : 0);
