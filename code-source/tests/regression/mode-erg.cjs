// Patrick, 2026-12-29 : « le mode ERG est activé automatiquement pendant un entraînement ? une information à l'écran ».
// Pastille de l'encart de séance = ce que le home-trainer reçoit vraiment (ordre 0x05), pause pendant les 20 min du test FTP, retour à la pente à la fin.
const { chromium } = require('playwright');
const fauxBt = () => {
  window.__ordres = [];
  const car = (u) => { const c = new EventTarget(), w = async (b) => { if (u.startsWith('00002ad9')) __ordres.push([...new Uint8Array(b.buffer || b)]); };
    Object.assign(c, { uuid: u, startNotifications: async () => {
      if (u.startsWith('00002ad2')) setInterval(() => { c.value = new DataView(new Uint8Array([0x44, 0, 0, 0, 170, 0, 120, 0]).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); }, 300);
      return c; }, writeValue: w, writeValueWithResponse: w, writeValueWithoutResponse: w }); return c; };
  const d = new EventTarget(); d.id = 'neo'; d.name = 'Tacx Neo 2T 12345';
  const g = d.gatt = { connected: false, disconnect() { g.connected = false; }, async connect() { g.connected = true; return g; }, getPrimaryServices: async () => [],
    getPrimaryService: async (u) => { if (!/^00001826/.test(String(u))) throw new Error('absent'); return { getCharacteristic: async (x) => { if (window.__sansPilotage && String(x).startsWith('00002ad9')) throw new Error('absent'); return car(String(x)); } }; } };
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => d }, configurable: true });
};
(async () => {
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ouvrir = async (o) => {
    const c = await b.newContext({ viewport: o.vue, locale: o.langue || 'fr-FR' }); await c.addInitScript(fauxBt);
    await c.addInitScript((o) => { window.__sansPilotage = o.sansPilotage; Element.prototype.requestFullscreen = async () => {}; localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1');
      localStorage.setItem('simvelo:prog', o.prog); localStorage.setItem('simvelo:ftp', '200'); localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse', bandeauOffice: 1, ...(o.bandeau ? { hudStyle: 'bandeau' } : {}) })); }, o);
    const p = await c.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon${o.x || ''}`); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden);
    if (o.trainer) { await p.evaluate(() => document.getElementById('btTrainer').click()); await p.waitForFunction(() => __dbg.trainer.connected); }
    await p.evaluate((v) => { const e = document.getElementById('prog'); e.value = v; e.dispatchEvent(new Event('change')); document.getElementById('go').click(); }, o.prog);
    await p.waitForFunction(() => !document.getElementById('hud').hidden);
    return p;
  };
  const past = (p, e) => p.waitForFunction((e) => { const x = document.getElementById('wkErg'); return !x.hidden && x.dataset.e === e; }, e).then(() => p.evaluate(() => { const croise = (a, b) => b.width && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1, x = document.getElementById('wkErg'), r = x.getBoundingClientRect(), w = document.getElementById('wk').getBoundingClientRect(), l = document.getElementById('wkLabel').getBoundingClientRect();
    return { tx: x.textContent, toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent, src: document.getElementById('src').textContent,
      boites: ['wk', 'ctrls', 'toast'].map(i => { const q = document.getElementById(i).getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); }), dedans: r.width > 10 && r.left >= w.left && r.right <= w.right + 1 && r.top >= w.top && r.bottom <= w.bottom && w.left >= 0 && w.right <= innerWidth && w.top >= 0 && !croise(w, document.getElementById('ctrls').getBoundingClientRect()) && !croise(w, document.getElementById('toast').getBoundingClientRect()) && l.right <= r.left + 1, ordres: __ordres.map(o => o[0]) }; }));
  const vues = { pc: { width: 1280, height: 800 }, tel: { width: 390, height: 844 }, paysage: { width: 844, height: 390 } };
  for (const [n, vue, bandeau] of Object.entries(vues).flatMap(([n, v]) => [[n, v, false], [n + '-bandeau', v, true]])) {
    const p = await ouvrir({ vue, bandeau, prog: 'tempo', trainer: true }), r = await past(p, 'on');
    ok(n + ' : pastille « ERG actif » dans l\'encart', r.tx === 'ERG actif' && r.dedans, r);
    ok(n + ' : message au départ', /Mode ERG activé/.test(r.toast), r.toast);
    ok(n + ' : puissance vraiment envoyée au home-trainer', r.ordres.includes(5), r.ordres);
    await p.waitForTimeout(1500); await p.screenshot({ path: `/tmp/regression-erg-${n}.png` });
    if (n === 'pc') { const s = await p.evaluate(() => document.getElementById('src').textContent); ok('ligne du home-trainer : mode ERG et watts', /mode ERG : \d+ W/.test(s), s);
      await p.evaluate(() => { __dbg.trainer.manual = true; __dbg.trainer.lost(__dbg.trainer.device); }); const q = await past(p, 'sans'); ok('home-trainer coupé : la pastille ne ment pas', q.tx === 'Sans ERG', q); }
    await p.context().close();
  }
  { // test FTP accéléré : ERG à l'échauffement, en pause pendant les 20 min, de nouveau actif ensuite, pente à la fin
    const p = await ouvrir({ vue: vues.pc, prog: 'ftp', trainer: true, x: '&wkx=25' });
    await past(p, 'on'); ok('test FTP : ERG à l\'échauffement', true);
    const l = await past(p, 'libre'); ok('test FTP : « ERG en pause » pendant les 20 minutes', l.tx === 'ERG en pause' && /vous qui dosez/.test(l.toast), l); await p.screenshot({ path: '/tmp/regression-erg-ftp.png' });
    await past(p, 'on'); ok('test FTP : ERG de retour à la récupération', true);
    await p.waitForFunction(() => document.getElementById('wk').hidden); await p.evaluate(() => { __ordres.length = 0; }); await p.waitForTimeout(6000);
    const o = await p.evaluate(() => ({ l: __ordres.map(x => x[0]), erg: __dbg.trainer.ergOn })); ok('séance finie : retour à la pente, plus de puissance imposée', !o.erg && !o.l.includes(5), o);
    await p.context().close();
  }
  { const p = await ouvrir({ vue: vues.pc, prog: 'tempo' }), r = await past(p, 'sans'); ok('clavier : « Sans ERG », pas de message', r.tx === 'Sans ERG' && !/ERG/.test(r.toast), r); await p.context().close(); }
  { const p = await ouvrir({ vue: vues.pc, prog: 'tempo', trainer: true, sansPilotage: true, langue: 'en-GB' }), r = await past(p, 'sans'); ok('home-trainer non pilotable (anglais)', r.tx === 'No ERG' && /No ERG mode/.test(r.toast), r); await p.context().close(); }
  { const p = await ouvrir({ vue: vues.pc, prog: '', trainer: true }); await p.waitForTimeout(3000); ok('sortie libre : aucune mention', await p.evaluate(() => document.getElementById('wk').hidden && !/ERG/.test(document.getElementById('src').textContent))); await p.context().close(); }
  await b.close(); process.exit(ko ? 1 : 0);
})();
