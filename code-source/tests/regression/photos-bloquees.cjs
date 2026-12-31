// Pack exact de Patrick (Ventoux, 20/12/2026) : 1 photo aérienne sur 3 ne se décode jamais (mémoire du téléphone).
// Avant la 11.32 le sol détaillé n'était jamais construit (route enterrée, plaque dans le vide, cycliste qui vole).
// photos aériennes qui ne se décodent jamais (hang) pour 1 dalle sur 3 : le sol proche se construit-il quand même ?
const { chromium } = require('playwright');
(async () => {
  const port = 8765;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });  p.setDefaultTimeout(120000);   // l'appui sur Rouler prend près de 30 s sans vraie carte graphique
  await p.addInitScript(() => { const o = window.createImageBitmap; let n = 0; window.createImageBitmap = function (...a) { if (a[0] instanceof Blob && a[0].type === 'image/webp' && (n++ % 3 === 1)) return new Promise(() => {}); return o.apply(this, a); }; });
  await p.goto(`http://localhost:${port}/?tod=noon&sea=summer`); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.evaluate(v => { const e = document.getElementById('quality'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, 'ultra');
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-patrick.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 100000, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  await p.click('#go'); await p.waitForTimeout(3000);
  for (const s of [20200, 20570]) { await p.evaluate(s => { __dbg.bike.s = s; }, s); await p.waitForTimeout(12000); }
  await p.evaluate(() => { __dbg.bike.s = 20570; }); await p.waitForTimeout(300);
  await p.screenshot({ path: `/tmp/regression-photos-bloquees.png` });
  const r = await p.evaluate(() => { const T = __THREE, rc = new T.Raycaster(), R = __dbg.route(), meshes = [...__dbg.tiles().values()].map(v => v.mesh).filter(Boolean); let miss = 0, n = 0; for (let s = 20560; s <= 20900; s += 20) { const i = Math.round(s / R.step); rc.set(new T.Vector3(R.x[i], R.e[i] + 200, R.z[i]), new T.Vector3(0, -1, 0)); n++; if (!rc.intersectObjects(meshes, false).length) miss++; } return { miss, n }; });
  const ok = r.miss === 0; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + `sol détaillé au sommet du Ventoux malgré des photos bloquées (${r.miss}/${r.n} sans sol)`);
  await b.close(); process.exit(ok ? 0 : 1);
})();
