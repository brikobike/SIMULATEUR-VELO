// Patrick : « une jolie porte en bois et quelques vitraux aux fenêtres », « et une croix sur le toit ». Ces détails tiennent dans
// une seule image : jamais plus de quatre matières au plus par case, donc pas un dessin de plus par image.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto('http://localhost:8765/?test=83&q=basse&p=0&nocafe&noregion&tod=noon&wx=sun'); await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  const mesure = (style) => p.evaluate((style) => {
    const C = __dbg.churches; if (style) { C.style = style; C.build(__dbg.terrain(), false); }
    const cases = {}, r = { porte: 0, vitraux: 0, abatson: 0, nan: 0, uni: 0 }, mats = new Set();
    for (const m of C.group.children) { const c = m.geometry.boundingSphere; mats.add(m.material); void c;
      const { position: P, uv } = m.geometry.attributes; for (let i = 0; i < P.count * 3; i += 50) if (!isFinite(P.array[i])) r.nan++;
      if (m.material !== C.mats.flat) continue;
      for (let i = 0; i < uv.count; i += 3) { const u = uv.getX(i), v = uv.getY(i); if (v > 0.51) r.vitraux++; else if (v < 0.485 && u < 0.28) r.porte++; else if (u > 0.28 && u < 0.45) r.abatson++; else r.uni++; } }
    // chaque église du parcours garde un sommet fin et sombre (croix) au-dessus de ses tuiles
    const flat = C.group.children.filter(m => m.material === C.mats.flat), tile = C.group.children.filter(m => m.material === C.mats.tile); let sans = 0;
    const haut = (ms, o) => { let h = -1e9; for (const m of ms) { const s = m.geometry.boundingSphere; if (Math.hypot(s.center.x - o.x, s.center.z - o.z) > s.radius + 30) continue; const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (Math.hypot(a.getX(i) - o.x, a.getZ(i) - o.z) < o.L / 2 + 3 && a.getY(i) > h) h = a.getY(i); } return h; };
    for (const o of C.list) if (haut(flat, o) < haut(tile, o) + 0.6) sans++;
    return { ...r, sans, n: C.list.length, mats: mats.size, dessins: C.group.children.length };
  }, style);
  const corse = await mesure(), nord = await mesure({ roof: 'slate', pointed: true });
  dit('portes, vitraux et géométrie saine (Corse)', corse.porte > corse.n * 10 && corse.vitraux > corse.n * 20 && !corse.nan, JSON.stringify(corse));
  dit('portes, vitraux et abat-son (églises de pierre)', nord.porte > nord.n * 10 && nord.vitraux > nord.n * 20 && nord.abatson > 100 && !nord.nan, JSON.stringify(nord));
  dit('une croix au-dessus de chaque toit', !corse.sans && !nord.sans);
  dit('jamais plus de quatre matières', corse.mats <= 4 && nord.mats <= 4);
  await b.close(); process.exit(ko ? 1 : 0);
})();
