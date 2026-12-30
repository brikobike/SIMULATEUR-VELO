// Patrick (2026-12-26) : le son de la route et celui de la nature (oiseaux…) se règlent séparément.
// On mesure le son réellement produit par chaque voie, curseurs bougés comme par l'utilisateur.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  // ancien réglage (un seul volume, 0,3) : la route doit le reprendre
  await p.addInitScript(() => { if (!localStorage.getItem('essai')) { localStorage.setItem('essai', '1'); localStorage.setItem('simvelo:snd', JSON.stringify({ mode: 'nature', nv: 0.3, mv: 0.6 })); } });
  await p.goto('http://localhost:8765/?tod=noon&sea=summer'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  const mesure = (road, nat, going) => p.evaluate(async ([road, nat, going]) => {
    const a = __dbg.amb, up = Object.getPrototypeOf(a).update; a.unlock();
    if (!window.__an) { window.__an = [a.road, a.nat].map(g => { const n = a.ctx.createAnalyser(); n.fftSize = 8192; g.connect(n); return n; }); }
    a.update = () => {}; a.singers = []; a.nextSong = 1e9; a.tryT = 0;
    const pas = () => up.call(a, 0.05, { v: 9, sea: 0, night: 0, winter: 0, alt: 200, forest: 0, going });
    const attendre = async (ms, f) => { const fin = performance.now() + ms; while (performance.now() < fin) { pas(); f && f(); await new Promise(r => setTimeout(r, 50)); } };
    a.rain = 0; const regler = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
    await attendre(1500);
    if (road != null) regler('sndRoad', road); if (nat != null) regler('sndNat', nat);
    if (going) { a.tryT = 0; await attendre(5000); a.song('merle', { night: 0, winter: 0, alt: 200 }); }
    const pic = [0, 0], buf = new Float32Array(8192);
    await attendre(2000, () => __an.forEach((n, i) => { n.getFloatTimeDomainData(buf); for (const x of buf) pic[i] = Math.max(pic[i], Math.abs(x)); }));
    delete a.update; return { route: +pic[0].toFixed(4), nature: +pic[1].toFixed(4) };
  }, [road, nat, going]);
  await p.evaluate(() => { window.requestAnimationFrame = () => 0; });   // image arrêtée : sans carte graphique elle bloque la page 2 s et ferait rater l'extrait
  const repris = await p.evaluate(() => [__dbg.amb.roadVol, __dbg.amb.natureVol, +document.getElementById('sndRoad').value]);
  const r = { sansRoute: await mesure(0, 0.8, true), sansNature: await mesure(0.8, 0, true), lesDeux: await mesure(0.8, 0.8, true),
    essaiRoute: await mesure(0.7, null, false), essaiNature: await mesure(null, 0.7, false), repos: await mesure(null, null, false) };
  await p.reload(); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  const garde = await p.evaluate(() => [__dbg.amb.roadVol, __dbg.amb.natureVol]);
  const nul = 0.002, chk = [
    ['ancien réglage repris pour la route', repris.every(v => v === 0.3)],
    ['route coupée : on entend encore les oiseaux', r.sansRoute.route < nul && r.sansRoute.nature > 0.005],
    ['nature coupée : on entend encore la route', r.sansNature.nature < nul && r.sansNature.route > 0.01],
    ['les deux ensemble', r.lesDeux.route > 0.01 && r.lesDeux.nature > 0.005],
    ['hors sortie : extrait du son dont on bouge le curseur, pas de l\'autre', r.essaiRoute.route > 0.01 && r.essaiRoute.nature < nul && r.essaiNature.nature > 0.003 && r.essaiNature.route < nul],
    ['hors sortie : silence sinon', r.repos.route < nul && r.repos.nature < nul],
    ['les deux volumes sont gardés après rechargement', garde[0] === 0.7 && garde[1] === 0.7],
    ['aucune erreur JavaScript', !errs.length],
  ];
  for (const [n, ok] of chk) console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n);
  console.log(JSON.stringify({ repris, ...r, garde }), errs.slice(0, 2));
  await b.close(); process.exit(chk.every(c => c[1]) ? 0 : 1);
})();
