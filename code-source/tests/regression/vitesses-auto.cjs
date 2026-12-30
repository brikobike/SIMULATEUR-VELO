// 13.09 (Patrick : « désactiver automatiquement la fonction virtuelle lorsqu'un home-trainer autre que le Zwift Ride est connecté ») :
// vraies vitesses sans Zwift Ride, virtuelles avec, choix fait à la main retenu, rien de brusque en pleine sortie.
const { chromium } = require('playwright');
const fauxBt = () => {
  const car = (u) => { const c = new EventTarget(); Object.assign(c, { uuid: u, startNotifications: async () => {
    if (u.startsWith('00002ad2')) setInterval(() => { c.value = new DataView(new Uint8Array([0x44, 0, 0, 0, 170, 0, 185, 0]).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); }, 300);
    return c; }, writeValue: async () => {}, writeValueWithResponse: async () => {}, writeValueWithoutResponse: async () => {}, readValue: async () => new DataView(new Uint8Array([88]).buffer) }); return c; };
  const app = (nom, svc) => { const d = new EventTarget(); d.id = Math.random().toString(36); d.name = nom;   // identifiant différent à chaque ouverture, comme Chrome
    const g = d.gatt = { connected: false, disconnect() { g.connected = false; }, async connect() { g.connected = true; return g; }, getPrimaryServices: async () => [],
      getPrimaryService: async (u) => { if (!svc.test(String(u))) throw new Error('absent'); return { getCharacteristic: async (x) => car(String(x)) }; } }; return d; };
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async (o) => /94a|2378|manufacturer|fc82/i.test(JSON.stringify(o)) ? app('Zwift Ride', /fc82/i) : app(window.__nom, /^00001826/) }, configurable: true });
};
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let file = Promise.resolve(); const cas = (...a) => (file = file.then(() => cas0(...a)));   // un cas à la fois : six pages ensemble bloquent une machine sans carte graphique
  const cas0 = async (ui, f) => {
    const c = await b.newContext({ viewport: { width: 640, height: 400 }, locale: 'fr-FR' }); await c.addInitScript(fauxBt);
    await c.addInitScript((ui) => { Element.prototype.requestFullscreen = async () => {}; localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); if (!localStorage.getItem('simvelo:ui')) localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse', bandeauOffice: 1, ...ui })); }, ui);
    const p = await c.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
    const T = { p, ouvrir: async () => { await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon`); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden); },
      trainer: async (nom) => { await p.evaluate(async (n) => { window.__nom = n; if (__dbg.trainer.connected) { document.getElementById('btTrainer').click(); } }, nom); await p.waitForFunction(() => !__dbg.trainer.connected); await p.evaluate(() => document.getElementById('btTrainer').click()); await p.waitForFunction(() => __dbg.trainer.connected); await p.waitForTimeout(400); },
      ride: async () => { await p.evaluate(() => document.getElementById('btZr').click()); await p.waitForFunction(() => __zr.connected); await p.waitForTimeout(400); },
      choisir: (v) => p.evaluate((v) => { const e = document.getElementById('vgMode'); e.value = v; e.dispatchEvent(new Event('change')); }, v),
      mode: () => p.evaluate(() => { const v = document.getElementById('vgMode').value; return v === __vg.mode ? v : v + '/' + __vg.mode; }),
      go: async () => { await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden); } };
    await T.ouvrir(); await f(T); await c.close();
  };
  const est = async (T, n, v) => { const m = await T.mode(); ok(n, m === v, m); };
  await Promise.all([
    cas({ vgMode: 'cog', vgRealKind: 'zr' }, async (T) => {   // le cas de Patrick
      await T.trainer('Tacx Neo 2T 12345'); await est(T, 'virtuelles restées allumées + Neo 2T : vraies vitesses', 'off');
      await T.trainer('KICKR CORE 1A2B'); await T.ride(); await est(T, 'manettes du Zwift Ride : vitesses virtuelles', 'cog');
      await T.ouvrir(); await T.trainer('Tacx Neo 2T 12345'); await est(T, 'de retour sur le Neo 2T : vraies vitesses', 'off');
      await T.ouvrir(); await T.trainer('KICKR CORE 1A2B'); await est(T, 'home-trainer du Zwift Ride, manettes endormies : virtuelles', 'cog');
    }),
    cas({ vgMode: 'cass', vgRealKind: 'zr' }, async (T) => {
      await T.trainer('KICKR CORE 9'); await T.ride(); await est(T, 'plateaux et cassette retrouvés avec les manettes', 'cass');
    }),
    cas({ vgMode: 'off' }, async (T) => {   // Zwift Cog sans manettes
      await T.choisir('cog'); await T.trainer('KICKR CORE C'); await est(T, 'pignon unique choisi avant de connecter : gardé', 'cog');
      await T.ouvrir(); await T.trainer('KICKR CORE C'); await est(T, 'pignon unique retenu à l\'ouverture suivante', 'cog');
      await T.choisir('off'); await T.ouvrir(); await T.trainer('KICKR CORE C'); await est(T, 'vraies vitesses choisies à la main : gardées', 'off');
    }),
    cas({ vgMode: 'cog', vgRealKind: 'cog' }, async (T) => { await T.trainer('KICKR CORE D'); await est(T, 'réglage « Zwift Cog » d\'avant : reste virtuel', 'cog'); }),
    cas({ vgMode: 'off', vgRealKind: 'zr' }, async (T) => {   // manettes connectées en pleine sortie
      const { p } = T; await T.trainer('KICKR CORE E'); await T.go(); await p.waitForTimeout(12000);
      await p.evaluate(() => { window.__l = []; const t = __dbg.trainer; setInterval(() => __l.push([performance.now(), t.sentGrade, __dbg.bike.v, __vg.mode]), 200); }); await p.waitForTimeout(1500);
      await T.ride(); await est(T, 'manettes connectées en pleine sortie : virtuelles', 'cog'); await p.waitForTimeout(16000);
      const l = await p.evaluate(() => __l), x = l.filter(q => q[1] != null), i = x.findIndex(q => q[3] === 'cog'); let saut = 0, dv = 0; for (let k = i; k < x.length; k++) { const j = x.findIndex(q => q[0] >= x[k][0] - 1000); saut = Math.max(saut, Math.abs(x[k][1] - x[j][1])); if (x[k][0] - x[i][0] < 5000) dv = Math.max(dv, Math.abs(x[k][2] - x[j][2])); }
      ok('dureté changée en douceur (moins de 2 % de pente par seconde)', saut < 0.02, saut); ok('vitesse sans saut (moins de 3 km/h par seconde)', dv < 0.85, dv);
      await p.evaluate(() => { const d = __zr.devs[0]; d.dev.gatt.connect = async () => { throw new Error('loin'); }; __zr.lost(d); }); await p.waitForTimeout(3000); await est(T, 'manettes coupées un instant : rien ne change', 'cog');
    }),
  ]);
  await b.close(); process.exit(ko ? 1 : 0);
})();
