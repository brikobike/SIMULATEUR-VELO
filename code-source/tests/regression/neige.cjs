// Neige en montagne (Patrick, 2026-12-29 : « Il pourrait neiger aussi en montagne »). Les flocons ne tombent que sur les hauteurs
// (600 m au moins, jamais au bord de mer) ; la pluie devient neige au-dessus de la limite ; météo du jour respectée.
const { chromium } = require('playwright'), path = require('path');
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ouvrir = async (q, pack, meteo) => {
    const c = await b.newContext({ viewport: { width: 480, height: 300 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await c.route('https://api.open-meteo.com/**', (r) => meteo ? r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ timezone: 'Europe/Paris', elevation: meteo.elev, current: { weather_code: meteo.code, cloud_cover: 100, temperature_2m: meteo.temp, wind_speed_10m: 4, wind_direction_10m: 300, precipitation: 1 } }) }) : r.abort());
    const p = await c.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
    p.on('console', m => { if (m.type() === 'error' && /shader|WebGLProgram|refusé/i.test(m.text())) ok('dessin', false, m.text().slice(0, 300)); });
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&norivers&q=basse&tod=noon${q}`); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden);
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L); }
    return p;
  };
  // météo à une altitude donnée du parcours, et ce qui est vraiment dessiné
  const a = (p, alt) => p.evaluate(async (alt) => {
    const R = __dbg.route(); let m = 0; for (let i = 0; i < R.n; i++) if (Math.abs(R.e[i] - alt) < Math.abs(R.e[m] - alt)) m = i;
    __dbg.bike.s = m * R.step; await new Promise(r => setTimeout(r, 1500));
    let pts = null; __scene.traverse(o => { if (o.isPoints && o.geometry.attributes.aR && o.material.uniforms?.uOff) pts = o; });
    const h = __dbg.heure(); return { alt: Math.round(R.e[m]), neige: h.ici.snow || 0, pluie: h.ici.rain || 0, ligne: Math.round(h.ligne), flocons: !!pts?.visible, note: document.getElementById('seaNote').textContent };
  }, alt);
  // le parcours d'essai va de 1 320 à 1 900 m : ?sealine=1500 y place la limite de la neige entre les deux
  const V = path.join(__dirname, 'packs/ventoux-ar.simvelo'), BAS = '&sealine=1500';
  const essais = [
    async () => { const p = await ouvrir('&wx=snow&sea=auto', V); await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden);
      const r = await a(p, 1700); ok('« Neige » au sommet, en roulant : il neige', r.neige > 0.9 && r.flocons && !r.pluie && r.ligne === 600, r); await p.close(); },
    async () => { const p = await ouvrir('&wx=snow&sea=auto' + BAS, V); let r = await a(p, 1300); ok('« Neige » sous la limite : pas un flocon', !r.neige && !r.flocons && !r.pluie && r.alt < 1500, r); r = await a(p, 1800); ok('« Neige » au-dessus : il neige', r.neige > 0.9 && r.flocons, r); await p.close(); },
    async () => { const p = await ouvrir('&wx=rain&sea=winter' + BAS, V); let r = await a(p, 1800); ok('pluie en hiver, en haut : neige', r.neige > 0.9 && !r.pluie && r.flocons, r); r = await a(p, 1300); ok('pluie en hiver, en bas : pluie', r.pluie === 1 && !r.neige && !r.flocons, r);
      r = await a(p, 1575); ok('entre les deux : pluie et neige mêlées', r.pluie > 0.05 && r.neige > 0.05, r); await p.close(); },
    async () => { const p = await ouvrir('&wx=rain&sea=summer', V), r = await a(p, 1800); ok('pluie en été, sommet : pluie', r.pluie === 1 && !r.neige, r); await p.close(); },
    async () => { const p = await ouvrir('&wx=sun&sea=winter', V), r = await a(p, 1800); ok('beau temps en hiver : pas de flocons', !r.neige && !r.flocons, r); await p.close(); },
    async () => { const p = await ouvrir('&wx=live&sea=winter' + BAS, V, { code: 73, temp: -2, elev: 900 }); await p.waitForFunction(() => __dbg.heure().wx === 'snow'); let r = await a(p, 1800); ok('météo du jour « neige » : il neige en haut', r.neige > 0.9 && r.flocons, r); r = await a(p, 1300); ok('météo du jour « neige » : rien en bas', !r.neige, r); await p.close(); },
    async () => { const p = await ouvrir('&wx=live&sea=winter', V, { code: 63, temp: 12, elev: 900 }); await p.waitForFunction(() => __dbg.heure().live); const r = await a(p, 1800); ok('pluie réelle et douceur (12 °C) : pluie jusqu\'en haut', r.pluie === 1 && !r.neige, r); await p.close(); },
    async () => { const p = await ouvrir('&wx=snow&sea=auto'), r = await a(p, 5); ok('Cap Corse, bord de mer : jamais de neige', !r.neige && !r.flocons && r.ligne === 600, r); await p.close(); },
  ];
  const file = async () => { while (essais.length) await essais.shift()(); };
  await Promise.all([file(), file()]);   // deux pages à la fois au plus (4 cœurs)
  await b.close(); process.exit(ko ? 1 : 0);
})();
