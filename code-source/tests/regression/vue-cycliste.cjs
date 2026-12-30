// 11.82 (Patrick : « l'image se fige pendant quelques secondes » en passant en vue cycliste) : masquer le cycliste retirait
// aussi les lumières du vélo, et tous les matériaux du décor étaient recompilés d'un coup. Le nombre de lumières ne doit pas
// changer d'une vue à l'autre, le cycliste reste caché dans sa propre vue et revient entier dans les autres.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto('http://localhost:8765/?tod=noon&sea=summer'); await p.waitForFunction(() => window.__dbg, null, { timeout: 90000 }); await p.waitForTimeout(4000);
  await p.setInputFiles('#gpxfile', __dirname + '/packs/ventoux-ar.simvelo');
  await p.waitForFunction(() => __dbg.route().length < 30000, null, { timeout: 60000 }); await p.waitForTimeout(2000);
  await p.click('#go'); await p.waitForTimeout(15000);
  await p.evaluate(() => {
    const gl = __renderer.getContext(), lp = gl.linkProgram.bind(gl); window.__links = 0; gl.linkProgram = (x) => { window.__links++; lp(x); };
    // ce que three.js dessine vraiment : pièces accrochées au cycliste (celui qui porte le phare)
    const rb = __renderer.renderBufferDirect.bind(__renderer); window.__pieces = 0;
    __renderer.renderBufferDirect = (cam, sc, geo, mat, obj, grp) => { let o = obj; while (o.parent && o.parent !== __scene) o = o.parent; if (o === window.__cyc) window.__pieces++; return rb(cam, sc, geo, mat, obj, grp); };
    __scene.traverse(o => { if (o.isSpotLight) { let r = o; while (r.parent !== __scene) r = r.parent; window.__cyc = r; } });
  });
  const vue = async () => {
    await p.evaluate(() => { window.__links = 0; document.getElementById('cam').click(); });
    await p.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); window.__pieces = 0; for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); });
    return p.evaluate(() => { let n = 0; const f = (o) => { if (!o.visible) return; if (o.isLight && o.layers.test(__cam.layers)) n++; o.children.forEach(f); }; f(__scene); return { lum: n, pieces: window.__pieces, compiles: window.__links }; });
  };
  const V = []; for (let i = 0; i < 6; i++) V.push(await vue());   // cycliste, drone, côté, maillot, hélicoptère, poursuite
  const det = JSON.stringify(V);
  dit('même nombre de lumières dans toutes les vues', V.every(v => v.lum === V[0].lum && v.lum > 0), det);
  dit('passage en vue cycliste sans recompiler le décor', V[0].compiles <= 10, `${V[0].compiles} programmes`);
  dit('cycliste caché dans sa propre vue', V[0].pieces === 0);
  dit('cycliste présent dans les autres vues', V.every((v, i) => i === 0 || i === 4 || v.pieces > 10));   // pas dessiné non plus de si haut (hélicoptère, un repère le remplace)
  await b.close(); process.exit(ko ? 1 : 0);
})();
