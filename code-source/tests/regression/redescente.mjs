// Tracé prolongé par la descente (redescente.js) : revêtement retourné, un seul demi-tour, altitudes identiques aux deux passages ;
// parcours où le demi-tour est proposé ou non.
import { allerRetour, arriveeAuSommet } from '../../src/redescente.js';
import { buildRoute } from '../../src/route.js';
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const la = 45, kx = Math.cos(la * Math.PI / 180) * 111320, P = (x, y, e) => [la + y / 110540, 6 + x / kx, e];
const montee = [], N = 400; for (let i = 0; i <= N; i++) { const d = i * 20; montee.push(P(300 * Math.sin(d / 500), d, 500 + d * 0.06)); }
const g = { name: 'x', pts: montee, surface: [[0, 0], [100, 1, 3], [250, 0]] }, a = allerRetour(g), der = a.pts.length - 1;
const code = (q, i) => { let c = 0; for (const x of q) if (x[0] <= i) c = x[1]; return c; };
let faux = 0; for (let i = 0; i < N; i++) if (code(a.surface, i) !== code(g.surface, i)) faux++; for (let i = 0; i < N; i++) if (code(a.surface, der - i - 1) !== code(g.surface, i)) faux++;
ok('revêtement identique à l\'aller et au retour', faux === 0 && a.surface.every((q, i) => !i || q[0] >= a.surface[i - 1][0]), a.surface);
const r0 = buildRoute(g), r = buildRoute(a); ok('un seul demi-tour, au sommet', r.turns.length === 1 && Math.abs(r.turns[0].s - r0.length) < 40, r.turns);
let m = 0, h = 0; for (let i = 20; i < r0.n - 60; i++) { let b = 1e9, e = 0; for (let k = r.n - 1 - i - 12; k <= Math.min(r.n - 1, r.n - 1 - i + 12); k++) { const d = Math.hypot(r.x[k] - r.x[i], r.z[k] - r.z[i]); if (d < b) { b = d; e = Math.abs(r.e[k] - r.e[i]); } } m = Math.max(m, b); h = Math.max(h, e); }
ok('descente sur la même chaussée que la montée', m < 3.5 && h < 0.5, [m, h]);
let bouge = 0; for (let i = 0; i < r0.n - 60; i++) bouge = Math.max(bouge, Math.hypot(r.x[i] - r0.x[i], r.z[i] - r0.z[i]), Math.abs(r.e[i] - r0.e[i])); ok('la montée ne bouge pas', bouge < 0.05, bouge);
ok('le D+ de la montée ne change pas', Math.abs(r.upCum[r0.n - 60] - r0.upCum[r0.n - 60]) < 0.5);
ok('montée seule : demi-tour proposé', arriveeAuSommet(r0)); ok('aller-retour : non proposé', !arriveeAuSommet(r));
ok('descente seule : non proposé', !arriveeAuSommet(buildRoute({ name: 'x', pts: [...montee].reverse() })));
ok('parcours plat : non proposé', !arriveeAuSommet(buildRoute({ name: 'x', pts: montee.map(q => [q[0], q[1], 100]) })));
const hesite = montee.concat([P(300 * Math.sin(16) + 6, 8000 + 2, 980), P(300 * Math.sin(16) - 5, 8000 - 6, 980), P(300 * Math.sin(16) + 9, 8000 - 12, 980)]);
ok('fin de trace hésitante : demi-tour retrouvé en raccourcissant', [0, 30, 60, 100].some(c => { const q = buildRoute(allerRetour({ name: 'x', pts: hesite }, c)); return q.turns.some(u => Math.abs(u.s - q.length / 2) < 60); }));
process.exit(ko ? 1 : 0);
