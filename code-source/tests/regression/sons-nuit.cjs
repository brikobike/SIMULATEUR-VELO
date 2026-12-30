// Sons de la nature (Patrick, 2026-12-22/23) : oiseaux de nuit seulement la nuit, oiseaux de jour seulement le jour, aucune
// voix qui évoque un hibou le jour, chants rares, grillons seulement la nuit en forêt et de temps en temps.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 }, locale: 'fr-FR' });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8765/?tod=noon&sea=summer'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-ar.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 30000, null, { timeout: 60000 }); await p.waitForTimeout(2000);
  await p.click('#go'); await p.waitForTimeout(3000);
  const mesure = (tod, sea) => p.evaluate(async ([tod, sea]) => {
    for (const [i, v] of [['tod', tod], ['sea', sea]]) { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
    const a = __dbg.amb, pro = Object.getPrototypeOf(a); let env;
    __dbg.bike.s = 200; a.update = (d, e) => { env = e; }; 
    // attend que l'appli ait recalculé la lumière et la forêt (0,5 s de jeu, plus long sur une machine chargée)
    for (let k = 0; k < 60; k++) { await new Promise(r => setTimeout(r, 500)); if (k > 5 && env && (tod === 'night' ? env.night > 0.9 && env.forest > 0 : env.night < 0.1) && (sea === 'winter') === env.winter > 0.4) break; }
    // 10 heures de sortie simulées, avec l'heure, la saison et la forêt réellement calculées par l'appli
    const T = 36000, ids = new Set(); let phrases = 0, gri = 0; const ph = pro.phrase;
    a.singers = []; a.phrase = (x) => { ids.add(x.id); phrases++; ph.call(a, x); };
    for (let i = 0; i < T; i++) { pro.update.call(a, 1, { ...env, going: true, alt: 300 }); gri += a.crickets.on; }
    delete a.phrase; return { night: env.night, forest: +env.forest.toFixed(2), ids: [...ids], parHeure: phrases / 10, grillons: gri / T };
  }, [tod, sea]);
  const NUIT = ['hulotte', 'grandDuc', 'effraie', 'cheveche', 'petitDuc', 'rossignol'], HIBOU = ['tourterelle', 'pigeonRamier', 'huppe', 'coucou'];
  const jour = await mesure('noon', 'summer'), nuit = await mesure('night', 'summer'), hiver = await mesure('night', 'winter');
  const chk = [
    ['le jour : aucun oiseau de nuit, aucune voix de hibou', jour.night < 0.1 && jour.ids.length > 10 && !jour.ids.some(i => NUIT.includes(i) || HIBOU.includes(i))],
    ['la nuit : seulement des oiseaux de nuit', nuit.night > 0.9 && nuit.ids.length > 2 && nuit.ids.every(i => NUIT.includes(i))],
    ['chants rares (moins de 90 reprises par heure)', jour.parHeure < 90],
    ['grillons la nuit en forêt, de temps en temps', nuit.forest > 0.5 && nuit.grillons > 0.1 && nuit.grillons < 0.4],
    ['pas de grillons le jour ni en hiver', jour.grillons === 0 && hiver.grillons === 0],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  console.log(JSON.stringify({ jour, nuit, hiver }), errs.slice(0, 2));
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
