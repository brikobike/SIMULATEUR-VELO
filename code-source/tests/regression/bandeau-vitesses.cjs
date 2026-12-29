// 12.72 (Patrick : « remettre les vitesses du Zwift Ride affichées à l'écran ») : la vitesse enclenchée se voit sous le rond du bandeau dès que
// les manettes du Zwift Ride sont connectées, suit les manettes, ne recouvre rien ; rien sans vitesses, ni en double. CAPT=dossier : captures.
const { chromium } = require('playwright');
const fauxBt = () => {
  const car = (u) => { const c = new EventTarget(); Object.assign(c, { uuid: u, startNotifications: async () => {
    if (u.startsWith('00002ad2')) setInterval(() => { c.value = new DataView(new Uint8Array([0x44, 0, 0, 0, 170, 0, 185, 0]).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); }, 300);
    return c; }, writeValue: async () => {}, writeValueWithResponse: async () => {}, writeValueWithoutResponse: async () => {}, readValue: async () => new DataView(new Uint8Array([88]).buffer) }); return c; };
  const d = new EventTarget(); d.id = d.name = 'KICKR CORE 2';
  const g = d.gatt = { connected: false, disconnect() { g.connected = false; }, async connect() { g.connected = true; return g; },
    getPrimaryServices: async () => [], getPrimaryService: async (u) => { if (!String(u).startsWith('00001826')) throw new Error('absent'); return { getCharacteristic: async (x) => car(String(x)) }; } };
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => d }, configurable: true });
};
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
  const D = process.env.CAPT, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([['pc', 1280, 720, false], ['telephone', 384, 744, true], ['paysage', 780, 360, true]].map(async ([nom, width, height, mob]) => {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: D ? 2 : 1, isMobile: mob, hasTouch: mob, locale: 'fr-FR' });
    await c.addInitScript(fauxBt); await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); localStorage.setItem('simvelo:ftp', '250'); });
    const p = await c.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => ok(nom + ' : erreur', false, String(e)));
    await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden);
    const mode = (v) => p.evaluate((v) => { const e = document.getElementById('vgMode'); e.value = v; e.dispatchEvent(new Event('change')); }, v);
    await mode('off'); await p.evaluate(() => document.getElementById('btTrainer').click()); await p.waitForFunction(() => __dbg.trainer.connected);
    await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.waitForTimeout(5000);
    const LU = "(() => { const e = document.querySelector('#bdo .bdrap'); return e.getClientRects().length ? e.textContent : ''; })()";
    const lu = async (re, sauf) => { await p.waitForFunction(`(${re}).test(${LU}) && ${LU} !== ${JSON.stringify(sauf || 0)}`, null, { timeout: 15000 }).catch(() => {}); return p.evaluate(LU); };
    ok(nom + ' : sans vitesses virtuelles, rien', await lu(/^$/) === '');
    await mode('cog'); await p.waitForTimeout(3000); ok(nom + ' : vitesses virtuelles sans Zwift Ride, rien (12.99)', await lu(/^$/) === '');
    if (D) await p.screenshot({ path: `${D}/vit-${nom}-sans-ride.png` });
    await p.evaluate(() => window.__zr.devs.push({ ok: true, side: 'gauche', dev: { gatt: { disconnect() {} } } }));   // manettes connectées
    await mode('cass'); const a = await lu(/×/); ok(nom + ' : plateau × pignon affiché', /^\d+×\d+$/.test(a), a);
    await p.evaluate(() => window.__zr.onpress('shiftUpR')); const z = await lu(/×/, a); ok(nom + ' : suit la manette du Zwift Ride', /^\d+×\d+$/.test(z) && z !== a, a + ' / ' + z);
    const gene = await p.evaluate(() => { const B = document.getElementById('bdo').getBoundingClientRect(), R = document.querySelector('#bdo .bdrap').getBoundingClientRect(), pb = []; if (R.bottom > B.bottom + 1) pb.push('dépasse du bandeau'); { const z = document.querySelector('#bdo .bdz').getBoundingClientRect(), u = document.querySelector('#bdo button[data-i="2"]').getBoundingClientRect(); if (z.height && z.top < u.bottom - 4) pb.push('rond écrasé ' + [z.top, u.bottom, B.height].map(Math.round)); }
      for (const s of ['#hud .mapbox', '#ctrls', '#hud .bottom', '#sos', '#turn', '#mplist']) { const r = document.querySelector(s).getBoundingClientRect(); if (r.width && r.left < R.right && r.right > R.left && r.top < R.bottom && r.bottom > R.top) pb.push(s); } return pb.join(); });
    ok(nom + ' : ne recouvre rien', !gene, gene);
    if (D) { await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.waitForTimeout(500); await p.screenshot({ path: `${D}/vit-${nom}.png` });
      require('fs').writeFileSync(`${D}/vit-${nom}-photo.jpg`, Buffer.from(await p.evaluate(async () => { await __captures.photo({}); const l = await __captures.list(0, Date.now() + 1e4), u = await new Promise(z => { const r = new FileReader(); r.onload = () => z(r.result); r.readAsDataURL(l[l.length - 1].blob); }); return u.split(',')[1]; }), 'base64')); }
    await mode('cog'); const k = await lu(/24$/); ok(nom + ' : pignon unique, numéro de vitesse', /^\d+\/24$/.test(k), k);
    await p.evaluate(() => { const e = document.getElementById('bdoCases'); e.value = 't,v,p,rap,cad,g,km,up'; e.dispatchEvent(new Event('change')); }); ok(nom + ' : déjà dans une place, pas en double', await lu(/^$/) === '');
    await p.evaluate(() => { const e = document.getElementById('bdoCases'); e.value = 't,v,p,rem,cad,g,km,up'; e.dispatchEvent(new Event('change')); }); ok(nom + ' : revient sous le rond', /24$/.test(await lu(/24$/)));
    await p.evaluate(() => { window.__zr.devs.length = 0; }); ok(nom + ' : manettes retirées, disparaît', await lu(/^$/) === '');
    await c.close();
  }));
  await b.close(); process.exit(ko ? 1 : 0);
})();
