// Forme de la piste, chrono et physique : node tests/piste/physique.mjs
import { Anneau, CyclistePiste, Chrono, EPREUVES, PISTES, allure } from '../../src/piste-physique.js';
import { CHAMPIONS } from '../../src/piste-champions.js';
let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
const an = new Anneau(PISTES[0]), P = (s, d) => an.point(s, d);
dit('anneau fermé', an.fermeture < 0.02, an.fermeture.toFixed(4) + ' m');
let L = 0; for (let i = 0; i < 2500; i++) { const a = P(i / 10, 0.2), b = P((i + 1) / 10, 0.2); L += Math.hypot(a.x - b.x, a.z - b.z); }
dit('250 m sur la ligne noire', Math.abs(L - 250) < 0.02, L.toFixed(3));
dit('virage à 43,8°, ligne droite à 13°', Math.abs(P(62.5).b * 57.2958 - 43.8) < 0.01 && Math.abs(P(0).b * 57.2958 - 13) < 0.01, `droite de ${an.S.toFixed(1)} m`);
{ const a = P(62.5, 0), b = P(62.5, 8); dit('8 m de bois', Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - 8) < 1e-6, `haut du virage à ${b.y.toFixed(2)} m`); }
{ const a = P(0), b = P(0.1), c = P(62.5), n = Math.hypot(P(62.5, 5).x, P(62.5, 5).z) > Math.hypot(c.x, c.z); dit('on tourne à gauche, le haut est à l\'extérieur', an.A[an.N] > 6.28 && n); }
const roule = (w, t, f) => { const c = new CyclistePiste(an); c.raz(0); let mx = 0, mn = 99; for (let i = 0; i < t * 50; i++) { f?.(c, i / 50); c.pas(0.02, w); if (i > (t - 40) * 50) { mx = Math.max(mx, c.vr); mn = Math.min(mn, c.vr); } } return { c, mx, mn }; };
{ const { c, mx, mn } = roule(300, 200); dit('300 W ≈ 45-48 km/h', c.vr * 3.6 > 44 && c.vr * 3.6 < 49, `${(mn * 3.6).toFixed(1)} à ${(mx * 3.6).toFixed(1)} km/h`); }
{ const { c } = roule(300, 200, c => { c.cible = 5; }); dit('en haut de la piste on roule plus long', c.roule > c.D * 1.05, `${(c.roule / c.D).toFixed(3)}`); }
{ // plongeon : vitesse gagnée en descendant de 6 m à la ligne noire
  const c = new CyclistePiste(an); c.raz(0); for (let i = 0; i < 5000; i++) { c.cible = 6; c.pas(0.02, 250); } while (an.bord(c.s) < 60) c.pas(0.02, 250);
  const v0 = c.vr; c.cible = 0.35; for (let i = 0; i < 300; i++) c.pas(0.02, 250); dit('plonger fait accélérer', c.vr > v0 + 1, `${(v0 * 3.6).toFixed(1)} → ${(c.vr * 3.6).toFixed(1)} km/h`); }
{ const { c } = roule(60, 90); c.cible = 6; for (let i = 0; i < 1500; i++) c.pas(0.02, 40); let hi = 0; for (let i = 0; i < 1500; i++) { c.pas(0.02, 40); if (an.inclinaison(c.s) > 0.7) hi = Math.max(hi, c.d); } dit('trop lent : on redescend dans le virage', hi < 4.5, hi.toFixed(2)); }
{ const { c } = roule(0, 60); dit('sans pédaler on reste sur place', c.D < 0.01 && !Number.isNaN(c.s)); }
for (const id of ['200', 'km', 'poursuite', 'heure']) {
  const ep = EPREUVES.find(e => e.id === id), a = [];
  for (const dt of [0.016, 0.05]) { const ch = new Chrono(ep, 250), c = new CyclistePiste(an); c.raz(0); let n = 0; while (!ch.fini && n++ < 400000) { c.pas(dt, 350); ch.avance(dt, c.D); } a.push(ch); }
  const [x, y] = a; dit(`${ep.nom}`, !!x.fini && (ep.duree ? Math.abs(x.fini.distance - y.fini.distance) < 40 : Math.abs(x.fini.temps - y.fini.temps) < 0.15) && (!ep.dist || ep.elan || (x.tours.length === ep.dist / 250 && Math.abs(x.tours.reduce((p, q) => p + q, 0) - x.fini.temps) < 1e-6)), `${x.fini.temps.toFixed(2)} s, ${x.fini.distance.toFixed(0)} m, ${x.tours.length} tours`);
}
{ let n = 0, k = 0; for (const [e, l] of Object.entries(CHAMPIONS)) for (const c of l) { n++; if (e === '200' ? c.t > 8.8 && c.t < 10.3 : e === 'heure' ? Math.abs(allure(c.t, 3600)(3600) - c.t) < 0.01 : Math.abs(allure(e === 'km' ? 1000 : 4000, c.t)(c.t) - (e === 'km' ? 1000 : 4000)) < 0.01) k++; } dit('chaque champion finit exactement dans son temps', n === k, `${k} / ${n}`); }
{ const f = allure(4000, 300); dit("l'adversaire finit à l'heure", Math.abs(f(300) - 4000) < 0.01 && f(1) < 2); }
process.exit(ko ? 1 : 0);
