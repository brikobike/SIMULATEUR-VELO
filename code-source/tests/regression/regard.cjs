// 12.14 (Patrick : « comme si le cycliste tournait la tête pour regarder le paysage ») : en vue cycliste, glisser l'image ou
// maintenir ← / → tourne le regard de 90° au plus, il revient vers la route quand on lâche ; rien dans les autres vues,
// et déplacer une fenêtre ne tourne pas la tête.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 }, locale: 'fr-FR' }); let ko = 0;
  const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.addInitScript(() => localStorage.setItem('simvelo:ui', '{"hudStyle":"classique","bandeauOffice":1}'));
  await p.goto('http://localhost:8765/?tod=noon&sea=summer&test=1&q=basse&p=0');
  await p.waitForFunction(() => window.__ready, null, { timeout: 90000 }); await p.waitForTimeout(3000);
  // angle réel de la caméra par rapport à la route (degrés, + = droite) et hauteur du regard
  const vue = () => p.evaluate(() => {
    const d = new __THREE.Vector3(); __cam.getWorldDirection(d); const y = __dbg.regard.yaw * 180 / Math.PI;
    const a = Math.atan2(d.x, d.z) * 180 / Math.PI; return { yaw: Math.round(y), a, haut: Math.round(Math.asin(d.y) * 180 / Math.PI) };
  });
  const ecart = (v, z) => Math.round(((z.a - v.a + 540) % 360) - 180);
  const attend = (f) => p.waitForFunction(f, null, { timeout: 60000 }).then(() => true, () => false);
  const glisse = async (dx) => { await p.mouse.move(320, 170); await p.mouse.down(); await p.mouse.move(320 + dx / 2, 170); await p.mouse.move(320 + dx, 170); };
  const cam = () => p.evaluate(() => document.getElementById('cam').click());

  // 12.29 (Patrick : « sur toutes les vues, avec un retour automatique au centre »)
  const NOMS = ['poursuite', 'cycliste', 'drone', 'côté', 'maillot', 'hélicoptère'];
  const autres = async (i) => {
    const z = await vue(); await glisse(-310); const la = await attend(() => __dbg.regard.yaw > 1.55), v = await vue();
    const q = await p.evaluate(() => { let c; __scene.traverse(o => { if (o.isSpotLight && !c) { c = o; while (c.parent !== __scene) c = c.parent; } }); const n = c.position.clone().setY(c.position.y + 1).project(__cam); return { x: +n.x.toFixed(2), y: +n.y.toFixed(2), z: n.z }; });
    dit(`vue ${NOMS[i]} : 90° à droite`, la && Math.abs(ecart(v, z) - 90) < 8, `${ecart(v, z)}°`);
    dit(`vue ${NOMS[i]} : le cycliste reste à l'image`, Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.9 && q.z < 1, JSON.stringify(q));
    await p.mouse.up(); dit(`vue ${NOMS[i]} : retour automatique au centre`, await attend(() => __dbg.regard.yaw === 0));
  };
  await autres(0);
  await cam(); await p.waitForTimeout(1500);
  dit('aide affichée en vue cycliste', /regarder autour/.test(await p.textContent('#toast')));
  const z = await vue();
  await p.evaluate(() => { const gl = __renderer.getContext(), lp = gl.linkProgram.bind(gl); window.__links = 0; gl.linkProgram = (x) => { window.__links++; lp(x); }; });
  await glisse(-310); dit('tirer vers la gauche : regard à 90° à droite', await attend(() => __dbg.regard.yaw > 1.55), JSON.stringify(await vue()));
  const v = await vue(); dit('la caméra a vraiment tourné à droite, à l\'horizontale', Math.abs(ecart(v, z) - 90) < 8 && Math.abs(v.haut) <= 4, `${ecart(v, z)}°`);
  await p.mouse.up(); dit('on lâche : retour vers la route', await attend(() => __dbg.regard.yaw === 0));
  await glisse(310); dit('tirer vers la droite : 90° à gauche', await attend(() => __dbg.regard.yaw < -1.55)); await p.mouse.up(); await attend(() => __dbg.regard.yaw === 0);
  await p.keyboard.down('ArrowRight'); dit('flèche → maintenue : 90° à droite, pas plus', await attend(() => __dbg.regard.yaw > 1.55 && __dbg.regard.yaw <= Math.PI / 2 + 1e-6));
  await p.keyboard.up('ArrowRight'); dit('flèche lâchée : retour vers la route', await attend(() => __dbg.regard.yaw === 0));
  await p.keyboard.down('ArrowLeft'); dit('flèche ← : à gauche', await attend(() => __dbg.regard.yaw < -1));
  await cam(); await p.waitForTimeout(1000); dit('changer de vue remet le regard droit', (await vue()).yaw === 0); await p.keyboard.up('ArrowLeft');
  await autres(2); await cam(); await p.waitForTimeout(1000); await autres(3); await cam(); await p.waitForTimeout(1000); await autres(4); await cam(); await p.waitForTimeout(1000); await autres(5);
  await cam(); await cam(); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const e = document.querySelector('#hud .meter'), q = e.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
  await p.mouse.move(r.x, r.y); await p.mouse.down(); await p.mouse.move(r.x + 60, r.y + 40, { steps: 4 }); await p.waitForTimeout(800);
  const f = await p.evaluate(() => ({ fl: document.querySelector('#hud .meter').classList.contains('fl'), y: __dbg.regard.yaw })); await p.mouse.up();
  dit('déplacer une fenêtre ne tourne pas la tête', f.fl && f.y === 0, JSON.stringify(f));
  console.log('       programmes compilés en tournant la tête :', await p.evaluate(() => window.__links));
  await b.close(); process.exit(ko ? 1 : 0);
})();
