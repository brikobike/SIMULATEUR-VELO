// Appui sur la mini-carte pendant la sortie : grande carte (parcours entier, position, zoom), sortie jamais interrompue, SOS visible.
// Parcours en tronçons : tous ceux de l'appareil sont montrés, un trou là où il en manque un. CAPT=dossier : captures.
const { chromium } = require('playwright'), fs = require('fs'), crypto = require('crypto');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
// LOT=tel | pc | troncons : une partie seulement (lancer.sh les lance ensemble)
const LOT = process.env.LOT, fait = (l) => !LOT || LOT === l;
// 4 tronçons fabriqués avec le Cap Corse découpé (décor de Siblas : seule la carte compte)
async function troncons() {
  const src = fs.readFileSync(__dirname + '/../../src/pack.js', 'utf8').replace(/^import .*$/gm, 'const t = (s) => s;') + '\nexport { keyBytes };';
  const M = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const { DEFAULT_GPX } = await import('data:text/javascript;base64,' + fs.readFileSync(__dirname + '/../../src/defaultRoute.js').toString('base64'));
  const f = fs.readFileSync(__dirname + '/packs/siblas.simvelo'), c = Buffer.from(await M.unwrapPack(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)));
  const L = c.readUInt32LE(8), H0 = JSON.parse(c.subarray(12, 12 + L)), fin = c.subarray(12 + L), P = DEFAULT_GPX.pts, cum = [0];
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; cum.push(cum[i - 1] + Math.hypot((b[0] - a[0]) * 110540, (b[1] - a[1]) * 111320 * Math.cos(b[0] * Math.PI / 180)) / 1000); }
  const tot = cum[cum.length - 1], pas = tot / 4;
  return [1, 2, 3, 4].map(n => {
    const i0 = cum.findIndex(k => k >= (n - 1) * pas), i1 = n === 4 ? P.length : cum.findIndex(k => k >= n * pas + 1);   // 1 km de recouvrement
    const H = JSON.parse(JSON.stringify(H0)); H.name = `Grand tour (${n}/4)`; H.serie = { id: 'gc1', n, total: 4, km0: cum[i0], km_total: tot, nom: 'Grand tour' };
    H.route = { name: H.name, pts: P.slice(i0, i1) }; for (const k of ['places', 'landmarks', 'lakes', 'roads', 'rails']) delete H[k];
    let len = 0, j; for (let k = 0; k < 6; k++) { for (const s of Object.keys(H0.sections)) if (H0.sections[s]) H.sections[s].offset = H0.sections[s].offset + len - L; j = Buffer.from(JSON.stringify(H)); if (j.length === len) break; len = j.length; }
    const t = Buffer.alloc(12); t.write('SIMVELO1'); t.writeUInt32LE(len, 8);
    const iv = crypto.randomBytes(12), a = crypto.createCipheriv('aes-256-gcm', Buffer.from(M.keyBytes()), iv);
    return { name: `gt-${n}.simvelo`, mimeType: 'application/octet-stream', buffer: Buffer.concat([Buffer.from('SIMVELO2'), iv, a.update(Buffer.concat([t, j, fin])), a.final(), a.getAuthTag()]) };
  });
}
const etat = (p) => p.evaluate(() => {
  const s = __rideMap.state(), k = s && 2 ** s.z, w = s && document.getElementById('rmapWrap').getBoundingClientRect(), E = (x, y) => [(x - s.cx) * k + w.width / 2, (y - s.cy) * k + w.height / 2];
  const libre = (id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1 && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); };
  return s ? { ouvert: true, z: s.z, fz: s.fz, follow: s.follow, W: w.width, H: w.height, pos: E(s.pos.x, s.pos.y), d: s.pos.d, dedans: s.pts.every(q => { const [x, y] = E(q[3], q[4]); return x >= 0 && y >= 0 && x <= w.width && y <= w.height; }), n: s.pts.length, morceaux: s.pieces.map(([a, b]) => [Math.round(s.pts[a][5] / 1000), Math.round(s.pts[b][5] / 1000)]), total: s.total, txt: document.getElementById('rmapStats').textContent, libres: ['rmapClose', 'rmapIn', 'rmapOut', 'rmapFit', 'rmapMe', 'sos'].filter(i => !libre(i)) } : { ouvert: false };
});
const sortie = (p) => p.evaluate(() => !document.getElementById('hud').hidden && document.getElementById('menu').hidden && document.getElementById('finish').hidden);
async function rouler(p, km) {
  await p.evaluate((km) => { document.getElementById('startkm').value = km; document.getElementById('go').click(); }, km);
  await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 180000 }); await p.waitForTimeout(2500); await p.keyboard.press('Digit3');
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = async (vp, tel) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: D ? 2 : 1, isMobile: tel, hasTouch: tel, locale: 'fr-FR' }); await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); }); const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); await p.goto(URL0); await p.waitForFunction(() => window.__vg && window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 }); return p; };
  const cap = async (p, n) => { if (D) { await p.waitForTimeout(3500); await p.screenshot({ path: `${D}/${n}.png` }); } };
  for (const [lot, ecrans] of [['tel', [['portrait', 390, 780], ['petit', 320, 568]]], ['pc', [['paysage', 780, 360], ['pc', 1366, 768]]]]) {
  if (!fait(lot)) continue;
  const p = await page({ width: ecrans[0][1], height: ecrans[0][2] }, true); await rouler(p, 60);
  await cap(p, '0-sortie-' + lot);
  const mc = async () => { const r = await p.locator('#hud .mapbox').boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  // déplacer la mini-carte n'ouvre pas la grande
  { const [x, y] = await mc(); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 40, y + 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400); const [, y2] = await mc(); ok('glisser déplace la mini-carte sans ouvrir la grande', !(await etat(p)).ouvert && y2 - y > 25, [y, y2]); await p.evaluate(() => { localStorage.removeItem('simvelo:panels'); dispatchEvent(new Event('resize')); }); await p.waitForTimeout(400); }
  for (const [nom, width, height] of ecrans) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(800);
    await p.mouse.click(...await mc()); await p.waitForTimeout(700);
    const a = await etat(p); ok(`${nom} : un appui montre le parcours entier et la position`, a.ouvert && a.dedans && Math.abs(a.d / 1000 - 60) < 3 && a.pos[0] > 0 && a.pos[0] < a.W && a.pos[1] > 0 && a.pos[1] < a.H, a);
    ok(`${nom} : boutons de la carte et SOS tous accessibles`, a.ouvert && !a.libres.length, a.libres);
    await cap(p, `1-${nom}`);
    await p.click('#rmapIn'); await p.waitForTimeout(500); await p.click('#rmapIn'); await p.waitForTimeout(500);
    const z = await etat(p); ok(`${nom} : + zoome vers le cycliste`, z.z > a.z + 1 && Math.hypot(z.pos[0] - z.W / 2, z.pos[1] - z.H / 2) < 3, z);
    await p.click('#rmapMe'); await p.waitForTimeout(500); const g = await etat(p); ok(`${nom} : 🎯 rapproche`, g.z >= 13.9, g); await cap(p, `2-${nom}-zoom`);
    const w = await p.locator('#rmapWrap').boundingBox(), cx = w.x + w.width / 2, cy = w.y + w.height * 0.7;
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx - 60, cy - 30, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(1200);
    const m = await etat(p); ok(`${nom} : la carte déplacée reste où on l'a mise`, !m.follow && Math.hypot(m.pos[0] - g.pos[0], m.pos[1] - g.pos[1]) > 40, m.pos);
    await p.click('#rmapFit'); await p.waitForTimeout(400); const f = await etat(p); ok(`${nom} : ⤢ revient au parcours entier`, f.dedans, f);
    await p.waitForTimeout(2000); ok(`${nom} : la sortie continue sous la carte`, (await etat(p)).d > a.d, [a.d, f.d]);
    await [() => p.click('#rmapClose'), () => p.click('#rmapBack'), () => p.keyboard.press('Escape'), () => p.evaluate(() => history.back())][['portrait', 'petit', 'paysage', 'pc'].indexOf(nom)](); await p.waitForTimeout(500);
    ok(`${nom} : fermée, retour à la sortie`, !(await etat(p)).ouvert && await sortie(p));
  }
  await p.context().close();
  }
  if (fait('troncons')) {
  // parcours en tronçons : 1, 2 et 4 présents, le 3 manque
  const T = await troncons(), q = await page({ width: 390, height: 780 }, true);
  const importer = async (f, n) => { await q.setInputFiles('#gpxfile', f); await q.waitForFunction((n) => [...document.querySelectorAll('#lib .libname')].some(e => e.textContent.includes(n + '/4')), n, { timeout: 90000 }); await q.waitForTimeout(3000); };
  await importer([T[0], T[1], T[3]], 3);
  await q.waitForFunction(() => __dbg.route()?.serie, null, { timeout: 60000 }); const n = await q.evaluate(() => __dbg.route().serie.n); await rouler(q, 5);
  const ouvre = async () => { await q.evaluate(() => document.querySelector('#hud .mapbox').click()); await q.waitForFunction(() => __rideMap.state() && !/lecture/.test(document.getElementById('rmapStats').textContent), null, { timeout: 60000 }); await q.waitForTimeout(500); return etat(q); };
  const s = await ouvre(); ok('tronçons 1, 2 et 4 : trou à la place du 3, position dans le parcours entier', s.dedans && s.morceaux.length === 3 && s.morceaux[1][1] < s.morceaux[2][0] - 40 && Math.abs(s.d / 1000 - 5 - (n - 1) * s.total / 4000) < 2 && s.txt.includes('3/4'), [n, s.morceaux, s.txt, s.d]);
  await cap(q, '3-troncons-manque');
  await q.click('#rmapClose'); await q.waitForTimeout(500);
  await q.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await importer([T[2]], 4);
  await rouler(q, 5); const e = await ouvre(); ok('4 tronçons sur 4 : parcours entier sans trou', e.dedans && e.morceaux.length === 4 && e.morceaux.every((m, i, A) => !i || m[0] === A[i - 1][1]) && !e.txt.includes('/4'), [e.morceaux, e.txt]);
  await cap(q, '4-troncons-tous');
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
