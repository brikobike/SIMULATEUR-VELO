// 12.58 (utilisateur sur iPad, cycliste devenu « transparent » après plusieurs changements d'heure) : la puce graphique est
// reprise à la page et les images décodées du cycliste sont effacées. Après le retour, il doit être comme avant.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const essai = async (nom, x, tenue) => {
    const c = await b.newContext({ viewport: { width: 480, height: 360 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Safari/604.1' });
    const p = await c.newPage(); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    if (tenue) await p.addInitScript(() => localStorage.setItem('simvelo:jersey', '3'));
    await p.clock.install({ time: new Date('2026-12-26T14:00:00+01:00') }); await p.clock.resume();
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?test=37.3&q=basse&p=0&cam=0&nocafe&tod=custom&todTime=12:00&wx=sun&sea=auto${x}`);
    await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
    await p.waitForFunction(() => { let n = 0; __scene.traverse(o => { if (o.userData.glb) n++; }); return n; }, null, { timeout: 60000 });
    await p.addStyleTag({ content: 'body>*:not(#view){visibility:hidden!important}' });
    // sans cyclistes virtuels
    await p.evaluate(() => { const e = document.getElementById('botsN'); e.value = '0'; e.dispatchEvent(new Event('change')); });
    // machine chargée (plusieurs contrôles à la fois) : attendre aussi des images dessinées, sinon la photo part avec la lumière de l'heure d'avant
    const images = (n) => p.evaluate((n) => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); }), n);
    const heure = async (h) => { await p.evaluate(h => { const e = document.getElementById('todTime'); e.value = h; e.dispatchEvent(new Event('change')); }, h); await images(10); await p.waitForTimeout(1500); };
    const photo = async (n) => { const s = await p.screenshot(process.env.CAPT ? { path: `${process.env.CAPT}/${nom}-${n}.png` } : {}); return p.evaluate(async (u) => {
      const im = new Image(); im.src = u; await im.decode(); const v = document.createElement('canvas'); v.width = 480; v.height = 360; const g = v.getContext('2d'); g.drawImage(im, 0, 0);
      return [...g.getImageData(235, 195, 50, 80).data]; }, 'data:image/png;base64,' + s.toString('base64')); };
    const ecart = (a, z) => { let t = 0; for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - z[i]); return t / a.length * 4 / 3; };
    await heure('12:00'); const avant = await photo('avant');
    await p.evaluate(() => { const g = __renderer.getContext(); window.__perte = g.getExtension('WEBGL_lose_context'); __perte.loseContext();
      __scene.traverse(o => { if (o.userData.glb) for (const m of o.material) for (const k of ['map', 'normalMap', 'roughnessMap']) m[k]?.image?.close?.(); }); });
    await p.waitForTimeout(800); await p.evaluate(() => __perte.restoreContext());
    if (!x.includes('oldimg')) await p.waitForFunction(() => /images du cycliste rechargées/.test(localStorage.getItem('simvelo:journal')), null, { timeout: 40000 }).catch(() => {});
    await images(10); await p.waitForTimeout(3000);
    const retour = ecart(avant, await photo('retour'));
    for (const h of ['22:30', '08:45', '12:00']) await heure(h);   // l'utilisateur change l'heure pour s'en sortir
    const apres = ecart(avant, await photo('apres')), journal = await p.evaluate(() => /images du cycliste rechargées/.test(localStorage.getItem('simvelo:journal')));
    await c.close(); return { retour, apres, journal };
  };
  const [ancien, origine, perso] = await Promise.all([essai('ancien', '&oldimg'), essai('origine', ''), essai('perso', '&glbcolors', true)]);
  const det = JSON.stringify({ ancien, origine, perso });
  dit('le défaut se voit bien sans la correction (essai valable)', ancien.apres > 8, det);
  dit('cycliste identique dès le retour de l\'affichage', origine.retour < 4 && perso.retour < 4);
  dit('toujours identique après des changements d\'heure', origine.apres < 4 && perso.apres < 4);
  dit('noté dans le journal', origine.journal && !ancien.journal);
  await b.close(); process.exit(ko ? 1 : 0);
})();
