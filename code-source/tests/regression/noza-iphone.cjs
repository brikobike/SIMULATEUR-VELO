// 12.09 (Patrick) : NOZA S sur iPhone (Bluefy), déconnexions en série et page rechargée.
const { chromium } = require('playwright');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Bluefy/3.9.3 Mobile/15E148';
const fauxBt = () => {
  const F = window.__bt = { connexions: 0, coupeA: 0 };
  const d = new EventTarget(); d.id = d.name = 'NOZA S';
  const g = d.gatt = { connected: false,
    couper() { if (!g.connected) return; g.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); },
    disconnect() { g.couper(); },
    async connect() { await new Promise(r => setTimeout(r, 50)); F.connexions++; g.connected = true; return g; }, getPrimaryServices: async () => [],
    getPrimaryService: async (u) => { u = String(u);
      // service Tacx, cherché en dernier et dont l'absence est ignorée : c'est là que la liaison retombe
      if (u.startsWith('6e40fec1') && F.connexions === F.coupeA) g.couper();
      if (!g.connected || !/^0000(1826|1818)/.test(u)) throw new Error('absent');
      return { getCharacteristic: async (x) => { x = String(x); if (!/^0000(2ad2|2ad9|2a63)/.test(x)) throw new Error('absent'); const c = new EventTarget(), w = async () => {}; let i = 0, lien = F.connexions;
        return Object.assign(c, { writeValue: w, writeValueWithResponse: w, startNotifications: async () => { if (x.startsWith('00002ad2')) i = setInterval(() => { if (!g.connected || lien !== F.connexions) return clearInterval(i); c.value = new DataView(new Uint8Array([0x40, 0, 0, 0, 200, 0]).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); }, 250); return c; } }); } }; } };
  F.d = d; Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => d }, configurable: true });
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, x = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, x); };
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR', userAgent: UA }); await c.addInitScript(fauxBt);
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
  const url = 'http://localhost:' + (process.env.PORT || 8765) + '/?tod=noon', pret = () => p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 120000 });
  // réglages venus du PC par le compte : Ultra
  await p.addInitScript(() => { if (!localStorage.getItem('essai')) { localStorage.setItem('essai', '1'); localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'ultra' })); } });
  await p.goto(url); await pret(); await p.waitForTimeout(500);
  const q = () => p.evaluate(() => document.getElementById('quality').value);
  ok('Ultra du PC non repris sur iPhone', await q() === 'moyenne', await q());
  await p.evaluate(() => document.getElementById('btTrainer').click()); await p.waitForFunction(() => __dbg.trainer.connected && __dbg.trainer.power === 200, null, { timeout: 15000 }).catch(() => {});
  ok('NOZA S connecté', await p.evaluate(() => __dbg.trainer.connected && __dbg.trainer.power === 200));
  await p.evaluate(() => { __bt.coupeA = __bt.connexions + 1; __bt.d.gatt.couper(); });   // coupé, puis recoupé pendant la reconnexion
  await p.waitForFunction(() => __bt.connexions >= __bt.coupeA + 1 && __dbg.trainer.power === 200, null, { timeout: 15000 }).catch(() => {});
  const e = await p.evaluate(() => ({ n: __bt.connexions, a: __bt.coupeA, lien: __bt.d.gatt.connected, app: __dbg.trainer.connected, w: __dbg.trainer.power }));
  ok('coupure pendant la reconnexion : nouvel essai jusqu\'au retour des watts', e.n > e.a && e.lien && e.app && e.w === 200, JSON.stringify(e));
  const tx = await p.evaluate(async () => { for (let k = 0; k < 60; k++) { let m = 0; __scene.traverse(o => { if (o.isSkinnedMesh) for (const x of [o.material].flat()) for (const y of ['map', 'normalMap', 'roughnessMap']) m = Math.max(m, x[y]?.image?.width || 0); }); if (m > 0) return m; await new Promise(r => setTimeout(r, 500)); } return 0; });
  ok('textures du cycliste réduites sur iPhone', tx > 0 && tx <= 1024, tx + ' px');
  // relance après un arrêt : le dernier signe de vie est écrit depuis une page neutre (un vrai arrêt brutal ne prévient pas la page)
  const relance = async (vis) => { await p.goto(url.replace('?tod=noon', 'manifest.webmanifest')); await p.evaluate((v) => localStorage.setItem('simvelo:alive', JSON.stringify({ t: Date.now(), vis: v, km: '3', ver: 't', q: 'moyenne', fps: 30 })), vis); await p.goto(url); await pret(); await p.waitForTimeout(500); };
  await relance('hidden'); ok('appli fermée par le cycliste : qualité gardée', await q() === 'moyenne', await q());
  await relance('visible'); ok('arrêt brutal : un cran de moins, et noté au journal', await q() === 'basse' && await p.evaluate(() => /moyenne → basse/.test(localStorage.getItem('simvelo:journal'))), await q());
  await p.reload(); await pret(); await p.waitForTimeout(500); ok('la qualité baissée est retenue', await q() === 'basse', await q());
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
