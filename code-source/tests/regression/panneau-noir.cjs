// 12.32 (vidéo d'un utilisateur : « un panneau noir qui se promène sur le parcours ») : en qualité Cinéma, un seul point d'image
// invalide (NaN ou infini) était étalé par le halo lumineux en un grand rectangle noir. Il doit rester invisible.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto('http://localhost:8765/?test=11&q=cinema&tod=noon&sea=summer&nocafe=1' + (process.env.PLUS || ''));
  await p.waitForFunction('window.__ready', null, { timeout: 120000 });
  await p.evaluate(() => { window.requestAnimationFrame = f => { window.__raf = f; return 1; }; }); await p.waitForFunction('window.__raf');
  await p.evaluate(() => __raf(performance.now()));
  const noir = (e) => p.evaluate((e) => {
    const T = __THREE; if (window.__m) __scene.remove(__m);
    if (e) { const m = window.__m = new T.Mesh(new T.PlaneGeometry(0.05, 0.05), new T.ShaderMaterial({ fragmentShader: `uniform float z; void main(){ gl_FragColor = vec4(vec3(${e}), 1.0); }`, uniforms: { z: { value: 0 } } }));
      m.position.set(-1, 0, -4).applyMatrix4(__cam.matrixWorld); m.quaternion.copy(__cam.quaternion); m.frustumCulled = false; __scene.add(m); }
    __dbg.post().render(0);
    const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); g.drawImage(__renderer.domElement, 0, 0, 160, 90);
    const d = g.getImageData(0, 0, 160, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 6) n++;
    return +(100 * n / 14400).toFixed(1);
  }, e);
  const sain = await noir(null), nan = await noir('sqrt(z - 1.0)'), inf = await noir('1.0 / z');
  dit('point NaN : pas de rectangle noir', nan < sain + 2, `${sain} % de noir sans défaut, ${nan} % avec`);
  dit('point infini : pas de rectangle noir', inf < sain + 2, `${inf} %`);
  await b.close(); process.exit(ko ? 1 : 0);
})();
