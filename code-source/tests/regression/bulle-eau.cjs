// Bulle à l'approche d'un point d'eau (13.52, Patrick : « une petite bulle qui s'affiche lorsque l'on s'approche d'un point d'eau pour
// bien le repérer »). Cap Corse, données intégrées (hors ligne). SHOTS=dossier : garde les images.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); }, S = process.env.SHOTS;
  const tel = process.env.ECRAN === 'tel', p = await b.newPage({ viewport: tel ? { width: 390, height: 780 } : S ? { width: 1280, height: 720 } : { width: 480, height: 270 }, deviceScaleFactor: S && !tel ? 1 : tel ? 2 : 1, isMobile: tel, hasTouch: tel, locale: 'fr-FR' }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?test=5&q=${process.env.Q || 'basse'}&p=0&nocafe&corse0&tod=noon&wx=sun`); await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  const L = await p.evaluate(() => __dbg.rue.approches.map(a => ({ s: a.s, k: a.k, d: a.d })));
  dit('points d\'eau à signaler, jamais serrés', L.length > 8 && L.every((a, i) => !i || a.s - L[i - 1].s >= 120), `${L.length}`);
  const i = L.findIndex((a, i) => i && a.k === 2 && a.d < 12 && a.s > 1000 && a.s - L[i - 1].s > 260), A = L[i]; dit('point d\'eau potable isolé trouvé', !!A, JSON.stringify(A)); if (!A) process.exit(1);
  const a = async (d, nom) => {   // vélo à d mètres avant le point d'eau
    await p.evaluate(s => { __dbg.bike.s = s; __dbg.bike.v = 0; }, A.s - d); await p.waitForTimeout(S ? 9000 : 3500);
    const r = await p.evaluate(() => { const B = __dbg.bulleEau, v = B.sp.position.clone().project(__cam), H = document.querySelector('canvas').clientHeight; return { vu: B.sp.visible && B.sp.material.opacity > 0.9, off: !B.sp.visible, cle: B.cle, x: v.x, y: v.y, z: v.z, px: B.sp.scale.y * __cam.projectionMatrix.elements[5] * H / 2, g: (v.x + (B.dx - B.l / 1120) * B.sp.scale.x * __cam.projectionMatrix.elements[0]), d: (v.x + (B.dx + B.l / 1120) * B.sp.scale.x * __cam.projectionMatrix.elements[0]), s: __dbg.bike.s, w: B.p && B.p.s }; });
    if (S) await p.addStyleTag({ content: '#toast{display:none!important}' }); if (S) await p.screenshot({ path: `${S}/${nom}.png` }); console.log(d, JSON.stringify(r)); return r;
  };
  const loin = await a(210, '0-loin'), r1 = await a(110, '1-110m'), r2 = await a(40, '2-40m'), ap = await a(-40, '3-apres');
  dit('rien de loin', loin.off);
  dit('bulle à 110 m, avec la distance', r1.vu && r1.w === A.s && /Eau potable1[01]0/.test(r1.cle), r1.cle);
  dit('distance qui diminue', r2.vu && /Eau potable[34]0/.test(r2.cle), r2.cle);
  dit('à l\'image, taille discrète', [r1, r2].every(r => Math.abs(r.x) < 1 && Math.abs(r.y) < 1 && r.z < 1 && r.px >= 43 && r.px <= 73), `${r1.px.toFixed()} px`);
  dit('bulle entière, jamais coupée par le bord', [r1, r2].every(r => r.g > -1 && r.d < 1), [r1.g, r1.d, r2.g, r2.d].map(x => x.toFixed(2)).join(' '));
  dit('effacée une fois passé', ap.off);
  await b.close(); process.exit(ko ? 1 : 0);
})();
