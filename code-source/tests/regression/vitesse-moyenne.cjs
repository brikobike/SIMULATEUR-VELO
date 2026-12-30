// 12.44 (Patrick) : vitesse moyenne dans l'encart de gauche, sans les arrêts ni les pauses, gardée à la reprise, même calcul dans le récapitulatif.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  // calcul du récapitulatif : 60 s à 10 m/s, 30 s à l'arrêt, pause de 10 min, 60 s à 5 m/s
  const { analyse } = await import('../../src/summary.js');
  const pts = []; let at = 0, d = 0; const add = (n, v) => { for (let i = 0; i < n; i++) { at += 1000; d += v; pts.push([at, 0, 0, 0, d, v, 200, 90, 0, 1]); } };
  add(61, 10); add(30, 0); at += 600000; add(61, 5);
  const v = analyse(pts, 200).avgV; ok('récapitulatif : arrêts et pause non comptés', Math.abs(v - 7.5) < 0.02, v.toFixed(2) + ' m/s');

  const D = process.env.CAPT;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', '{"hudStyle":"classique","bandeauOffice":1}'); });
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
  const lire = () => p.evaluate(() => { const n = (i) => parseFloat(document.getElementById(i).textContent.replace(/\s/g, '').replace(',', '.')), h = document.getElementById('time').textContent.split(':'); return { v: n('spd'), moy: n('vmoy'), km: n('dist'), s: +h[0] * 3600 + +h[1] * 60 + +h[2] }; });
  const act = (a, n = 1) => p.evaluate(([a, n]) => { for (let i = 0; i < n; i++) document.querySelector(`#ctrls [data-act=${a}]`).click(); }, [a, n]);
  const seance = () => p.evaluate(() => JSON.parse(localStorage.getItem('simvelo:sess') || 'null'));
  await p.goto('http://localhost:8765/?reel&tod=noon&q=basse&p=250&test=5'); await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  await p.waitForFunction(() => { const h = document.getElementById('time').textContent.split(':'); return +h[1] * 60 + +h[2] >= 60; }, null, { timeout: 400000 });
  let a = await lire(); const att = a.km / a.s * 3600;
  ok('moyenne = distance / temps', Math.abs(a.moy - att) < 1.5, `${a.moy} km/h affichés, ${att.toFixed(1)} calculés`);
  if (D) await p.screenshot({ path: D + '/pc.png' });
  await act('pause'); await p.waitForTimeout(500); const p1 = await lire(); await p.waitForTimeout(5000); const p2 = await lire();
  ok('pause : moyenne figée', p1.moy === p2.moy && p1.s === p2.s, `${p1.moy} → ${p2.moy}`); await act('pause');
  // arrêt sans pause : plus de puissance, le temps continue, la moyenne ne bouge plus
  await act('down', 40);
  await p.waitForFunction(() => parseFloat(document.getElementById('spd').textContent.replace(',', '.')) < 0.1, null, { timeout: 400000 }).catch(() => {});
  const q1 = await lire(); await p.waitForTimeout(8000); const q2 = await lire();
  ok('arrêt : le temps avance, la moyenne ne baisse pas', q2.v < 0.1 && q2.s > q1.s && q2.moy === q1.moy, `v ${q2.v}, temps ${q1.s} → ${q2.s}, moyenne ${q1.moy} → ${q2.moy}`);
  await p.waitForFunction((s) => (JSON.parse(localStorage.getItem('simvelo:sess') || '{}').el || 0) >= s, q1.s, { timeout: 60000 }).catch(() => {});
  const S = await seance(); ok('sortie en cours : moyenne sauvegardée', S && S.mt > 0 && Math.abs(S.md / S.mt * 3.6 - q2.moy) < 0.6, S && `${S.md} m en ${S.mt} s`);
  // reprise après fermeture de la page
  await p.goto('http://localhost:8765/?reel&tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(6000);
  await p.evaluate(() => document.getElementById('sessGo').click());
  await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 }); await p.waitForTimeout(1500);
  const r = await lire(); ok('reprise : moyenne retrouvée', r.s >= S.el && Math.abs(r.moy - q2.moy) < 1.5, `${q2.moy} → ${r.moy}`);
  // l'encart tient dans l'écran sans toucher ses voisins, avec la zone de puissance et le cardio, tous formats
  await p.evaluate(() => { document.getElementById('vmoy').id = 'vmoyX'; const x = document.createElement('b'); x.id = 'vmoy'; x.hidden = true; document.body.append(x); document.getElementById('vmoyX').textContent = '38,4'; });
  for (const [n, w, h] of [['tel', 390, 780], ['petit', 360, 640], ['paysage', 780, 360], ['tablette', 1024, 768]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(1500);
    const g = await p.evaluate(() => { const R = (s) => document.querySelector(s).getBoundingClientRect(), m = R('#hud .meter'), s = R('#hud .side'), v = R('.vmoy'), w = R('#hud .pw'); return { dedans: v.left >= m.left && v.bottom <= m.bottom && v.width > 20, colonnes: v.right <= w.left + 1, voisins: m.right <= s.left + 1 || m.bottom <= s.top, m: [m.width, m.height].map(Math.round) }; });
    ok(`mise en page ${n} (${w}×${h})`, g.dedans && g.colonnes && g.voisins, JSON.stringify(g)); if (D) await p.screenshot({ path: `${D}/${n}.png` });
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
