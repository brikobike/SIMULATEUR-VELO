// 11.96 : homme en tenue personnalisée, « briko-bike.com » était deux fois dans le dos (texte peint dans la texture + texte dessiné par l'appli).
// La texture recolorée ne doit plus contenir le texte peint (il occupait 995-1328 × 1563-1612) ; la tenue d'origine le garde.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let ko = 0;
  for (const perso of [true, false]) {
    const c = await b.newContext({ viewport: { width: 480, height: 270 }, locale: 'fr-FR' }), p = await c.newPage();
    p.on('pageerror', e => { ko++; console.log('ERR', String(e)); });
    await p.addInitScript((perso) => { localStorage.setItem('simvelo:sex', 'm'); localStorage.setItem('simvelo:noacct', '1'); localStorage.setItem('simvelo:tenue', JSON.stringify({ perso, maillot: '#c0392b', sur: 1 })); }, perso);
    await p.goto('http://localhost:8765/?tod=noon&sea=summer');
    const blancs = await p.evaluate(async () => {
      for (let i = 0; i < 60; i++) {
        let im = null; __scene.traverse(o => { if (!im && o.isSkinnedMesh && o.userData.glb) im = o.material.find(m => m.name === 'CLOTHING').map.image; });
        if (im) { const c = document.createElement('canvas'); c.width = 333; c.height = 49; const g = c.getContext('2d'); g.drawImage(im, 995, 1563, 333, 49, 0, 0, 333, 49);
          const d = g.getImageData(0, 0, 333, 49).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.min(d[k], d[k + 1], d[k + 2]) > 200) n++; return n; }
        await new Promise(r => setTimeout(r, 500));
      }
      return -1;
    });
    const ok = perso ? blancs === 0 : blancs > 1000; if (!ok) ko++;
    console.log((ok ? 'OK     ' : 'ÉCHEC  ') + (perso ? 'tenue personnalisée : pas de texte peint en double' : "tenue d'origine : texte peint gardé"), blancs); await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
