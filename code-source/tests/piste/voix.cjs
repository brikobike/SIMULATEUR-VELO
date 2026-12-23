// Commande vocale du vélodrome : la reconnaissance du navigateur est remplacée par une fausse, qui « entend » ce que l'essai lui dicte.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.addInitScript(() => { window.webkitSpeechRecognition = window.SpeechRecognition = class { constructor() { window.__sr = this; window.__nb = (window.__nb || 0) + 1; this.L = []; } start() { setTimeout(() => this.onstart?.(), 0); } abort() {}
    dire(i, t, fin) { this.L[i] = Object.assign([{ transcript: t }], { isFinal: !!fin }); this.onresult({ resultIndex: i, results: this.L }); } }; });
  await p.goto(`http://localhost:${process.env.PORT || 8770}/piste.html?q=basse`); await p.waitForFunction(() => window.__piste, null, { timeout: 60000 });
  await p.evaluate(() => __piste.arret());
  await p.check('#voix'); await p.waitForFunction(() => document.getElementById('mic').getAttribute('aria-pressed') === 'true');
  const menu = await p.evaluate(() => { __sr.dire(0, 'monte', true); return document.getElementById('stVoix').textContent; }); dit('essai du micro dans le menu', /monte.*compris/.test(menu), menu);
  await p.evaluate(() => { __piste.lancer(); __piste.clavier.power = 350; for (let i = 0; i < 600; i++) __piste.pas(0.1); __sr.L = []; });
  let k = 0; const cas = async (nom, depart, dites, attendu) => { k++; const c = await p.evaluate(([k, depart, dites]) => { __piste.phys.cible = depart; dites.forEach((t, j) => __sr.dire(k, t, j === dites.length - 1)); return __piste.phys.cible; }, [k, depart, dites]); dit(nom, c === attendu, c + ' m'); };
  await cas('« monte », une seule fois malgré les textes provisoires', 0.35, ['mon', 'monte', 'Monte.', 'monte'], 1.2);
  await cas('« monte monte »', 0.35, ['monte', 'monte monte'], 2.9);
  await cas('« monte plus haut » = un seul couloir', 1.2, ['monte', 'monte plus', 'monte plus haut'], 2.9);
  await cas('« descends »', 2.9, ['descend', 'descends'], 1.2);
  await cas('« corde »', 4.8, ['corde'], 0.35);
  await cas('« la bleue »', 0.35, ['la bleue'], 2.9);
  await cas('« ligne rouge »', 4.8, ['ligne rouge'], 1.2);
  await cas('« milieu »', 0.35, ['milieu'], 4.8);
  await cas('« tout en haut »', 0.35, ['tout', 'tout en haut'], 7);
  await cas('« monte à la bleue » finit à la bleue', 0.35, ['monte', 'monte à la bleue'], 2.9);
  await cas('mots proches (« montre », « d\'accord »)', 1.2, ['montre', "montre d'accord"], 0.35);
  await cas('une phrase quelconque ne fait rien', 1.2, ['allez on ne lâche rien il fait chaud ce soir au bord de la montagne'], 1.2);
  const t = await p.evaluate(() => { __piste.phys.cible = 0.35; for (let i = 0; i < 100; i++) __piste.pas(0.05); const d0 = __piste.phys.d; __sr.dire(90, 'bleue'); let t = 0; while (__piste.phys.d < d0 + 0.1 && t < 10) { __piste.pas(0.05); t += 0.05; } let u = t; while (__piste.phys.d < 2.75 && u < 20) { __piste.pas(0.05); u += 0.05; } return [t, u]; });
  dit('le vélo réagit dès le mot entendu', t[0] < 0.6, `bouge de 10 cm en ${t[0].toFixed(2)} s, atteint la bleue en ${t[1].toFixed(2)} s`);
  dit('refus de monter trop lentement', await p.evaluate(() => { const P = __piste, v = P.phys.vr; P.phys.cible = 0.35; P.phys.vr = 5; __sr.dire(91, 'balustrade'); const c = P.phys.cible; P.phys.vr = v; return c === 0.35 && /27 km/.test(document.getElementById('msg').textContent); }));
  const n = await p.evaluate(() => { const n = __nb; __sr.onend(); return n; }); await p.waitForFunction((n) => __nb === n + 1, n, { timeout: 3000 }); dit('relancée quand le navigateur coupe', true);
  await p.evaluate(() => __sr.onerror({ error: 'not-allowed' })); dit('micro refusé : message et arrêt', await p.evaluate(() => document.getElementById('mic').getAttribute('aria-pressed') === 'false' && !document.getElementById('voix').checked && /refusé/.test(document.getElementById('msg').textContent)));
  if (process.env.CAPTURES) { await p.click('#mic'); await p.evaluate(() => { __sr.onstart(); __sr.dire(0, 'bleue', true); for (let i = 0; i < 20; i++) __piste.pas(0.05); __piste.hud(); __piste.pas(0.02); __piste.rendre(); }); await p.screenshot({ path: process.env.CAPTURES + '/voix-piste.png' }); await p.click('#stop'); await p.click('#retour'); await p.check('#voix'); await p.waitForTimeout(200); await p.evaluate(() => { document.getElementById('menu').scrollTop = 1e4; __piste.rendre(); }); await p.screenshot({ path: process.env.CAPTURES + '/voix-menu.png' }); }
  await b.close(); process.exit(ko ? 1 : 0);
})();
