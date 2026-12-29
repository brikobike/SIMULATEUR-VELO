// 13.01 (Patrick : « adapter non pas à l'endroit où l'utilisateur se trouve mais à l'endroit de la map ») : heure et météo du lieu du
// parcours, jamais la position de l'utilisateur ; heures choisies (matin, midi, nuit…) à l'heure du lieu ; sans réseau, fuseau estimé.
const { chromium } = require('playwright'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const LIEUX = { tokyo: [35.68, 139.7, 'Asia/Tokyo', 'rain', 61], maroc: [31.1, -8.35, 'Africa/Casablanca', 'cloudy', 2], denver: [39.7, -105, 'America/Denver', 'fog', 45] };
(async () => {
  const F = await import(path.join(__dirname, '../../src/fuseau.js'));
  const h = (z, d) => new Date(d).toLocaleTimeString('fr-FR', { timeZone: z, hour: '2-digit', minute: '2-digit' });
  const ete = new Date('2026-07-14T22:30:00Z'), hiver = new Date('2026-01-10T10:00:00Z');
  ok('heure du lieu : été, hiver, demi-heure, changement d\'heure', F.heureLa('Asia/Tokyo', ete, 9, 30).toISOString() === '2026-07-15T00:30:00.000Z' && F.heureLa('Europe/Paris', hiver, 9, 30).toISOString() === '2026-01-10T08:30:00.000Z'
    && F.heureLa('Asia/Kolkata', hiver, 13, 30).toISOString() === '2026-01-10T08:00:00.000Z' && F.heureLa('Europe/Paris', new Date('2026-03-29T00:30:00Z'), 9, 30).toISOString() === '2026-03-29T07:30:00.000Z');
  ok('sans réseau : fuseau de l\'appareil en France, estimé au loin', F.fuseauEstime(2, hiver, 'Europe/Paris') === 'Europe/Paris' && F.fuseauEstime(-4, ete, 'Europe/Paris') === 'Europe/Paris' && F.fuseauEstime(139.7, hiver, 'Europe/Paris') === 'Etc/GMT-9' && F.fuseauEstime(-105, hiver, 'Europe/Paris') === 'Etc/GMT+7' && F.fuseauEstime(178, hiver, 'Pacific/Auckland') === 'Pacific/Auckland');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ouvrir = async (query, reseau) => {
    const c = await b.newContext({ viewport: { width: 640, height: 400 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', geolocation: { latitude: 48.85, longitude: 2.35 }, permissions: ['geolocation'] }), dem = [];
    await c.route('https://api.open-meteo.com/**', (r) => {
      const u = new URL(r.request().url()), la = +u.searchParams.get('latitude'), lo = +u.searchParams.get('longitude'); dem.push([la, lo]); if (!reseau.on) return r.abort();
      const L = Object.values(LIEUX).find(l => Math.abs(l[0] - la) < 1.5 && Math.abs(l[1] - lo) < 1.5) || [0, 0, 'Europe/Paris', 'sun', 0];
      r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ timezone: L[2], current: { weather_code: L[4], cloud_cover: 10, temperature_2m: 12, wind_speed_10m: 3, wind_direction_10m: 90, precipitation: 0 } }) });
    });
    await c.addInitScript(() => { window.__geo = 0; navigator.geolocation.getCurrentPosition = () => { window.__geo++; }; localStorage.setItem('simvelo:ui', JSON.stringify({ quality: 'basse' })); });
    const p = await c.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion${query}`); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden); return { p, dem };
  };
  const aller = (p, l) => p.evaluate(([la, lo]) => __dbg.deplacer((g) => { const q = g.pts || g.points, k = q[0]; const a = la - (k.lat ?? k[0]), o = lo - (k.lon ?? k[1]); const r = q.map(x => Array.isArray(x) ? [x[0] + a, x[1] + o, ...x.slice(2)] : { ...x, lat: x.lat + a, lon: x.lon + o }); return { ...g, [g.pts ? 'pts' : 'points']: r }; }), l);
  const etat = (p) => p.evaluate(() => ({ ...__dbg.heure(), note: document.getElementById('wxNote').textContent, tod: document.getElementById('todNote').textContent, geo: window.__geo }));
  const choisir = (p, id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change')); }, [id, v]);

  const { p, dem } = await ouvrir('&tod=morning&wx=live', { on: true }); await p.waitForTimeout(2500); let e = await etat(p);
  ok('Cap Corse : météo du parcours, pas celle de Paris', dem.length && dem.every(d => d[0] > 42 && d[0] < 44 && d[1] > 9), dem); ok('Cap Corse : 9 h 30 à l\'heure française, note inchangée', h('Europe/Paris', e.sim) === '09:30' && !/Heures du lieu/.test(e.tod), e);
  for (const [n, l] of Object.entries(LIEUX)) {
    await aller(p, l); await p.waitForFunction((z) => __dbg.heure().fuseau === z, l[2]); await p.waitForTimeout(500); e = await etat(p);
    ok(`${n} : matin = 9 h 30 là-bas, bonne météo`, h(l[2], e.sim) === '09:30' && e.wx === l[3] && /Sur le parcours en ce moment/.test(e.note), e);
    ok(`${n} : demandé à l'endroit du parcours`, Math.abs(dem.at(-1)[0] - l[0]) < 0.1 && Math.abs(dem.at(-1)[1] - l[1]) < 0.1, dem.at(-1)); ok(`${n} : heure du lieu affichée`, /Départ à 09:30/.test(e.tod) && /Heures du lieu/.test(e.tod), e.tod);
  }
  await choisir(p, 'tod', 'night'); e = await etat(p); ok('Denver : nuit = 22 h 30 là-bas', h('America/Denver', e.sim) === '22:30', e);
  await choisir(p, 'tod', 'real'); e = await etat(p); ok('heure réelle = maintenant', Math.abs(e.sim - Date.now()) < 5000, e);
  // la météo suit le cycliste
  await aller(p, LIEUX.tokyo); await p.waitForFunction(() => __dbg.heure().live?.tz === 'Asia/Tokyo'); let n = dem.length;
  await p.evaluate(() => __dbg.liveSuivre()); await p.waitForTimeout(300); ok('sur place : pas de nouvelle demande', dem.length === n, dem.slice(n));
  await p.evaluate(() => { document.getElementById('startkm').value = 40; document.getElementById('go').click(); }); await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.waitForTimeout(1500);
  await p.evaluate(() => { __dbg.bike.s = 60000; __dbg.liveSuivre(); }); await p.waitForTimeout(1000); const dk = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 100;
  ok('en roulant : nouvelle météo plus loin', dem.length > n && dk(dem.at(-1), dem[n - 1]) > 5, dem.slice(n - 1));
  await p.waitForFunction(() => /\d\d:\d\d/.test(document.getElementById('bdo')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  ok('position de l\'utilisateur jamais demandée', !(await etat(p)).geo);

  // sans réseau
  const res = { on: false }, x = await ouvrir('&tod=morning&wx=live', res); await aller(x.p, LIEUX.tokyo); await x.p.waitForTimeout(1500); e = await etat(x.p);
  ok('sans réseau : beau temps, matin à Tokyo quand même', e.wx === 'sun' && /indisponible/.test(e.note) && h('Asia/Tokyo', e.sim) === '09:30', e);
  // météo fixe choisie : le fuseau est quand même demandé, une seule fois par lieu
  const y = await ouvrir('&tod=sunset&wx=rain', { on: true }); await aller(y.p, LIEUX.maroc); await y.p.waitForFunction(() => __dbg.heure().fuseau === 'Africa/Casablanca'); await y.p.waitForTimeout(1500); e = await etat(y.p); n = y.dem.length; await aller(y.p, LIEUX.maroc); await y.p.waitForTimeout(500);
  ok('météo choisie gardée, fuseau retenu', e.wx === 'rain' && y.dem.length === n, [e, y.dem]); ok('coucher du soleil : soleil bas au Maroc', e.alt > 2 && e.alt < 12, e);
  await b.close(); process.exit(ko ? 1 : 0);
})();
