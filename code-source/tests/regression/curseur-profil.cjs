// 12.04 (Patrick : « le curseur du graph est bloqué ») : glisser une 2e fois sur le graphique pendant « Préparation du décor »
// laissait la sortie figée (chrono et position arrêtés, sans panneau Pause). On vérifie aussi la pause et le doigt perdu.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', '{"hudStyle":"classique","bandeauOffice":1}'); });   // on lit « Temps » et « Au km » des compteurs habituels
  const p = await c.newPage(); let ko = 0;
  const dit = (n, v, d = '') => { console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); if (!v) ko++; };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto('http://localhost:' + (process.env.PORT || 8765) + '/?reel&tod=noon'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.click('#go'); await p.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('hud').hidden, null, { timeout: 60000 });
  await p.evaluate(() => {
    const q = document.getElementById('profile'); q.setPointerCapture = () => {};
    const e = (t, f) => { const r = q.getBoundingClientRect(); q.dispatchEvent(new PointerEvent(t, { clientX: r.left + r.width * f, clientY: r.top + 45, pointerId: 1, isPrimary: true, bubbles: true })); };   // isPrimary : vrai doigt
    window.E = e; window.V = (a, z) => { e('pointerdown', a); e('pointermove', z); e('pointerup', z); }; window.G = (a, z) => { V(a, z); document.getElementById('profGo').click(); };
  });
  const lire = () => p.evaluate(() => { const t = document.getElementById('hud').innerText.replace(/\s+/g, ' '), [h, m, s] = t.match(/Temps (\d+):(\d+):(\d+)/).slice(1).map(Number); return { km: __dbg.bike.s / 1000, t: h * 3600 + m * 60 + s, pause: !document.getElementById('pause').hidden }; });
  const pret = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 90000 }); await p.waitForTimeout(7000); };   // 7 s : les deux chargements doivent être finis
  const avance = async () => { const a = await lire(); await p.waitForTimeout(3500); const z = await lire(); return [z.t > a.t, z]; };

  await p.evaluate(() => { G(.05, .5); requestAnimationFrame(() => G(.5, .3)); }); await pret();
  let [ok, z] = await avance(); dit('deux glissements de suite : la sortie continue', ok && !z.pause && Math.abs(z.km - 57) < 2, JSON.stringify(z));
  await p.evaluate(() => { G(.3, .6); requestAnimationFrame(() => document.getElementById('pausebtn').click()); }); await pret();
  [ok, z] = await avance(); dit('pause demandée pendant le chargement : respectée et affichée', !ok && z.pause, JSON.stringify(z));
  await p.evaluate(() => G(.6, .2)); await pret();
  [ok, z] = await avance(); dit('saut en pause : on reste en pause au nouvel endroit', !ok && z.pause && Math.abs(z.km - 38) < 2, JSON.stringify(z));
  await p.evaluate(() => document.getElementById('pausebtn').click()); [ok, z] = await avance(); dit('reprendre', ok && !z.pause, JSON.stringify(z));
  const bleu = () => p.evaluate(() => { const c = document.getElementById('profile'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 95 && d[i + 1] === 180 && d[i + 2] === 255) n++; return n; });
  await p.evaluate(() => { E('pointerdown', .2); E('pointermove', .7); }); const n1 = await bleu();
  await p.evaluate(() => E('lostpointercapture', .7)); await p.waitForTimeout(800); const n2 = await bleu();
  dit('doigt perdu : curseur bleu retiré, pas de saut', n1 > 50 && n2 === 0 && (await lire()).km < 45, `${n1} → ${n2}`);
  // 13.69 (Patrick) : viser ne déplace pas le cycliste, « Rouler ici » l'y emmène, ✕ / départ du délai annulent
  const ici = () => p.evaluate(() => { const r = document.getElementById('profIci').getBoundingClientRect(), g = document.getElementById('profGo').getBoundingClientRect(); return { vu: r.width > 0, txt: document.getElementById('profGo').textContent, dedans: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, dessus: document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2)?.id, h: g.height }; });
  for (const f of [.02, .5, .98]) {
    const a = await lire(); await p.evaluate((f) => V(.4, f), f); await p.waitForTimeout(1500); const k = await ici(), z2 = await lire();
    dit(`viser ${f * 100} % : rien ne bouge, bouton visible et touchable`, Math.abs(z2.km - a.km) < 0.3 && k.vu && k.dedans && k.dessus === 'profGo' && k.txt === 'Rouler ici' && k.h >= 36 && await bleu() > 20, JSON.stringify([a.km, z2.km, k]));
  }
  await p.tap('#profNon'); dit('✕ : curseur retiré', !(await ici()).vu && await bleu() === 0);
  await p.evaluate(() => { E('pointerdown', .5); E('pointerup', .5); }); dit('simple toucher : curseur posé', (await ici()).vu);
  await p.tap('#profGo'); await pret(); z = await lire(); dit('« Rouler ici » : on y est', Math.abs(z.km - 95) < 2 && !z.pause && !(await ici()).vu, JSON.stringify(z));
  await p.evaluate(() => V(.4, .2)); await p.waitForFunction(() => document.getElementById('profIci').hidden, null, { timeout: 60000 }); z = await lire(); dit('sans réponse : curseur effacé, pas de saut', z.km > 90 && await bleu() === 0, JSON.stringify(z));
  await b.close(); process.exit(ko ? 1 : 0);
})();
