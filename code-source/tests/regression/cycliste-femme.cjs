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
  // 11.98 : dos plat. Creux (mm) du milieu du dos sous la ligne tendue des hanches aux épaules (35 à 45 mm avec les « vagues » de la 11.95)
  const creux = await p.evaluate(() => {
    let m; __scene.traverse(o => { if (o.isSkinnedMesh && o.userData.glb && !m) m = o; }); m.updateWorldMatrix(true, true);
    const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, g = m.geometry.groups[m.material.findIndex(x => x.name === 'CLOTHING')], L = {}, v = m.position.clone();
    for (const i of new Set(m.geometry.index.array.slice(g.start, g.start + g.count))) { const y = P.getY(i) + 0.75; if (Math.abs(P.getX(i)) > 0.035 || N.getZ(i) > -0.3 || y < 0.99 || y > 1.31) continue; m.getVertexPosition(i, v); (L[Math.round(y / 0.025)] ||= []).push([v.z, v.y]); }
    const pt = Object.keys(L).map(Number).sort((a, b) => a - b).map(k => [0, 1].map(j => L[k].reduce((s, q) => s + q[j], 0) / L[k].length)); let pire = 0;
    for (let i = 0; i < pt.length; i++) for (let j = i + 2; j < pt.length; j++) for (let k = i + 1; k < j; k++) { const [a, b, c] = [pt[i], pt[j], pt[k]], dz = b[0] - a[0], dy = b[1] - a[1]; pire = Math.max(pire, ((c[0] - a[0]) * dy - (c[1] - a[1]) * dz) / Math.hypot(dz, dy)); }
    return { mm: Math.round(pire * 1000), points: pt.length };
  });
  dit('dos plat (creux < 12 mm)', creux.points > 8 && creux.mm < 12, JSON.stringify(creux));
  // 11.99 : selle dégagée au-dessus du cadre, petite sacoche dans la pente du tube (femme puis homme)
  const cadre = async (n) => { const c = await p.evaluate(() => { let r; __scene.traverse(o => { if (o.userData.cadre && !r) r = o.userData.cadre; }); return r; });
    dit('selle et cadre à la taille, ' + n, c && c.tige > 0.15 && c.selle > c.cintre - 0.05, JSON.stringify(c)); dit('petite sacoche alignée sur le tube, ' + n, c && Math.abs(c.sacoche - c.tube) < 0.01); };
  dit('roue avant écartée du cadre (> 1 cm)', await p.evaluate(() => { let r; __scene.traverse(o => { if (o.userData.cadre && !r) r = o.userData.cadre; }); return r.jeuRoue > 0.01; }));
  await cadre('femme');
  await choisir('m'); const h = await attendre(21877); dit('homme détaillé affiché', h?.n === 21877, JSON.stringify(h)); await cadre('homme');
  dit('chacun sa tenue', f && h && f.tenue !== h.tenue && h.relief && !f.relief);
  await choisir('f'); const g = await attendre(17438); dit('retour à la femme', g?.tenue === f?.tenue);
  await b.close(); process.exit(ko ? 1 : 0);
})();
