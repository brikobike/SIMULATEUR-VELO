// Groupe : un copain a fait demi-tour au sommet et redescend, je monte encore. Même parcours pour tous les deux (pas de message
// « autre parcours »), je le croise, face à moi. Et l'inverse : je redescends, je croise celui qui monte.
const { chromium } = require('playwright');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 900, height: 520 }, locale: 'fr-FR' }); p.on('pageerror', e => ok('erreur JavaScript', false, String(e.stack || e)));
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer&reel`); await p.waitForFunction(() => window.__rideMap, null, { timeout: 90000 }); await p.waitForTimeout(1500);
  await p.setInputFiles('#gpxfile', __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo'); await p.waitForFunction(() => __dbg.route().length < 20000, null, { timeout: 60000 }); await p.waitForTimeout(2000);
  const copain = (s) => p.evaluate((s) => { const G = __dbg.group; window.__tag ||= ''; const q = { name: 'Paul', shown: s, s, v: 5, power: 150, cad: 80, jersey: 1, sex: 'm', paused: false, r: window.__tag, rn: 'x' };
    G.cur = { active: true, connected: true, id: 'a', name: 'Moi', jersey: 0, peers: new Map([['b', q]]), tick(dt, me) { window.__tag = q.r = me.r; }, leave() {} }; }, s);
  const vu = () => p.evaluate(() => { const R = __dbg.route(), B = __dbg.rider, l = []; __scene.traverse(o => { if (o !== B && o.userData?.animate && o.visible && o.children.some(c => c.isSprite)) l.push(o); }); const o = l[0]; if (!o) return null; const dir = (x) => { const v = new __THREE.Vector3(0, 0, 1).applyQuaternion(x.quaternion); return [v.x, v.z]; }, a = dir(o), c = dir(B); return { d: o.position.distanceTo(B.position), cos: a[0] * c[0] + a[1] * c[1], dy: Math.abs(o.position.y - B.position.y) }; });
  await p.evaluate(() => { document.getElementById('startkm').value = (__dbg.route().length - 700) / 1000; document.getElementById('go').click(); }); await p.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('loading').hidden, null, { timeout: 180000 });
  const L = await p.evaluate(() => __dbg.route().length);
  await p.evaluate(() => __dbg.src.power = 0); await copain(L + 680); await p.waitForTimeout(2500); let v = await vu();
  ok('je monte : le copain qui redescend est là, face à moi', v && v.d < 120 && v.cos < -0.5, v); ok('pas de message « autre parcours »', !/autre parcours/.test(await p.evaluate(() => document.body.innerText)));
  if (process.env.CAP) await p.screenshot({ path: process.env.CAP + '/copain.png' });
  await p.evaluate(() => { __dbg.bike.s = __dbg.route().length - 1; __dbg.bike.v = 3; __dbg.src.power = 200; }); await p.waitForFunction(() => __dbg.sommet, null, { timeout: 60000 }); await p.click('#somOui');
  await p.waitForFunction(() => __dbg.route().ar && document.getElementById('loading').hidden, null, { timeout: 120000 }); await p.evaluate((L) => { __dbg.bike.s = L + 600; }, L); await copain(L - 640); await p.waitForTimeout(2500); v = await vu();
  ok('je redescends : je croise celui qui monte', v && v.d < 120 && v.cos < -0.5, v); ok('toujours le même parcours', !/autre parcours/.test(await p.evaluate(() => document.body.innerText)));
  await b.close(); process.exit(ko ? 1 : 0);
})();
