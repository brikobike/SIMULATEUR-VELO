// 11.95 : la cycliste femme détaillée se charge, est portée par le cycliste quand « Femme » est choisi, et l'homme garde ses propres textures.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.addInitScript(() => { localStorage.setItem('simvelo:sex', 'f'); localStorage.setItem('simvelo:noacct', '1'); });
  await p.goto('http://localhost:8765/?tod=noon&sea=summer');
  const corps = () => p.evaluate(() => { let r = null; __scene.traverse(o => { if (o.isSkinnedMesh && o.userData.glb && !r) r = { n: o.geometry.attributes.position.count, tenue: o.material.find(m => m.name === 'CLOTHING').map.uuid, relief: !!o.material.find(m => m.name === 'CLOTHING').normalMap }; }); return r; });
  const attendre = async (n) => { let c; for (let i = 0; i < 60; i++) { c = await corps(); if (c && c.n === n) return c; await p.waitForTimeout(500); } return c; };
  const choisir = (v) => p.evaluate((v) => { const s = document.getElementById('sex'); s.value = v; s.dispatchEvent(new Event('change')); }, v);
  const f = await attendre(17438); dit('femme détaillée affichée', f?.n === 17438, JSON.stringify(f));
  await choisir('m'); const h = await attendre(21877); dit('homme détaillé affiché', h?.n === 21877, JSON.stringify(h));
  dit('chacun sa tenue', f && h && f.tenue !== h.tenue && h.relief && !f.relief);
  await choisir('f'); const g = await attendre(17438); dit('retour à la femme', g?.tenue === f?.tenue);
  await b.close(); process.exit(ko ? 1 : 0);
})();
