// Passants, trottoirs et mobilier (13.17). Patrick : « à condition que cela ne ralentisse pas trop la fluidité ». Personne sur la chaussée
// du parcours ni dans un mur, rien hors des villages, coût borné, case des réglages respectée. LOT=pc ou tel ; Cap Corse hors ligne.
const { chromium } = require('playwright');
const TEL = process.env.LOT === 'tel', UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + (TEL ? '[téléphone] ' : '[PC] ') + n, d); };
  const p = await (await b.newContext({ viewport: { width: 400, height: 240 }, locale: 'fr-FR', ...(TEL ? { userAgent: UA } : {}) })).newPage(); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?test=${TEL ? 19.5 : 7}&q=basse&p=0&nocafe&corse0&tod=noon&wx=sun`); await p.waitForFunction(() => window.__ready && window.__dbg.passants.foule, null, { timeout: 180000 });
  const r = await p.evaluate((s0) => {
    const P = __dbg.passants, T = __dbg.trottoirs, r = P.route, o = { n: 0, route: 0, mur: 0, saut: 0, ms: 0, max: 0, vus: 0, dessins: 0, types: {} }, faits = () => [...T.meubles.values()].flat();
    const dans = (Q, x, z) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
    // distance au bord réel de la chaussée (petites routes de montagne : demi-largeur de 2,1 à 2,7 m au lieu de 3,2)
    const bord = (x, z) => { let d = 99; for (const i of T.terrain.fine.near(x, z, 1)) { if (i >= r.n - 1) continue; const ax = r.x[i], az = r.z[i], ux = r.x[i + 1] - ax, uz = r.z[i + 1] - az, q = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(x - ax - ux * q, z - az - uz * q) - Math.min(T.demi(i), T.demi(i + 1))); } return d; };
    // le cycliste avance de 1,2 km à 25 km/h, 1 500 images
    const N = 1500, D = []; P.vider(); while (T.update(s0, 350, 1000));
    for (let k = 0; k < N; k++) {
      const s = s0 + k * 0.8, av = new Map(); for (const g of P.G) for (const q of g.P) av.set(q, q.pos.clone());
      const t = performance.now(); T.update(s, 350); const t1 = performance.now(); P.update(0.1, s, __cam, {}); const t2 = performance.now(); o.ms += t2 - t1; D.push(t2 - t); o.max = Math.max(o.max, P.G.length); o.vus = Math.max(o.vus, P.vus);
      for (const g of P.G) for (const q of g.P) if (av.has(q) && av.get(q).distanceTo(q.pos) > 0.5) o.saut++;
      if (k % 10) continue; { let n = 0; P.foule.group.traverse(m => { if (m.isMesh && m.visible) n++; }); o.dessins = Math.max(o.dessins, n); } for (const g of P.G) { const c = g.pous ? 'poussette' : g.chien ? 'chien' : g.meuble ? g.meuble.type : g.type; o.types[c] = (o.types[c] || 0) + 1; for (const q of g.P) { o.n++; if (!g.trav && bord(q.pos.x, q.pos.z) < 0) o.route++; if (T.maisons(q.pos.x, q.pos.z).some(Q => dans(Q, q.pos.x, q.pos.z))) o.mur++; } }
    }
    o.ms = +(o.ms / N).toFixed(3); D.sort((a, b) => a - b); o.p99 = +D[N * 0.99 | 0].toFixed(1); o.pire = +D[N - 1].toFixed(1);
    // meubles : tout le parcours
    T.meubles.clear(); for (let c = 0; c * 30 < r.n; c++) T.meublesDe(c); const M = faits(); o.meubles = M.length; o.mRoute = M.filter(m => bord(m.x, m.z) < 0).length; o.pres0 = +Math.min(...M.map(m => bord(m.x, m.z))).toFixed(2); o.mMur = M.filter(m => T.maisons(m.x, m.z).some(Q => dans(Q, m.x, m.z))).length; o.bancs = M.filter(m => m.type === 'banc').length; o.abris = M.filter(m => m.type === 'abri').length; o.hors = M.filter(m => !T.zone(m.s)).length;
    o.abrisHors = M.filter(m => m.type === 'abri' && !T.zones.some(z => z.grande && m.s >= z.a - 35 && m.s <= z.b + 35)).length;
    // abribus : à Bastia (fin du parcours), aucun dans les villages du cap Corse ; les mêmes rues, si c'étaient de grandes villes, en auraient
    o.grandes = T.zones.filter(z => z.grande).map(z => z.name); { const g = T.zones.map(z => z.grande); for (const z of T.zones) z.grande = true; T.meubles.clear(); for (let c = 0; c * 30 < r.n; c++) T.meublesDe(c); const A = faits().filter(m => m.type === 'abri'); o.abrisVille = A.length; o.abrisMal = A.filter(m => bord(m.x, m.z) < 0).length; T.zones.forEach((z, i) => z.grande = g[i]); T.meubles.clear(); for (let c = 0; c * 30 < r.n; c++) T.meublesDe(c); }
    // marche : pied d'appui fixe par rapport au sol, jambes jamais croisées, pieds jamais sous le sol
    o.marche = {}; for (const nom in P.foule.M) { const I = P.foule.M[nom], os = (f, i, j = i) => { const q = (f * 19 * 3 + i * 3) * 4, J = I.J[j]; return [0, 1, 2].map(k => I.img[q + k * 4] * J[0] + I.img[q + k * 4 + 1] * J[1] + I.img[q + k * 4 + 2] * J[2] + I.img[q + k * 4 + 3]); }; let gl = 0, ec = 9, bas = 9; for (let f = 0; f < 24; f++) { if (f >= 3 && f < 7) gl = Math.max(gl, Math.abs(os(f, 13)[2] - os(f + 1, 13)[2] - I.pas / 24)); ec = Math.min(ec, os(f, 13)[0] - os(f, 17)[0]); bas = Math.min(bas, os(f, 14)[1] - I.J[14][1], os(f, 18)[1] - I.J[18][1]); } o.marche[nom] = [gl, ec, bas].map(v => +(v * 100).toFixed(1)); }
    // passages cloutés
    const PC = []; for (let c = 0; c * 30 < r.n; c++) { const q = T.passage(c); if (q) PC.push(q.s); } o.pc = PC.length; o.pcTrou = PC.filter(s => [-2, 0, 2].some(d => !T.large(s + d, 1) || !T.large(s + d, -1))).length; o.car = T.carrefours.length; o.pcCar = PC.filter(s => T.carrefours.some(m => Math.abs(m.s - s) < m.d + 3)).length; o.pcMeuble = PC.filter(s => M.some(m => Math.abs(m.s - s) < 2.2)).length;
    // un cycliste passe et repasse à 45 km/h devant le premier passage de ville, un autre en face : qui est sur la chaussée quand il arrive ?
    const hasard = Math.random; o.trav = 0; o.gene = 0; o.pres = 999; for (const S of [...PC.filter(s => s > s0), ...PC].slice(0, 4)) {   // quatre passages : au téléphone, peu de monde devant un seul
    const me = { s: S - 300, v: 12.5 }, face = { s: S + 700, v: 9 }; P.vider(); while (T.update(S, 350, 1000));
    Math.random = () => hasard() * 0.999; for (let k = 0; k < 5000; k++) {
      me.s += 1.25; if (me.s > S + 700) me.s = S - 500; face.s -= 0.9; if (face.s < S - 600) face.s = S + 600; P.update(0.1, S - 40, __cam, { velos: [me, face] });
      for (const g of P.G) { if (g.traversees) { o.trav += g.traversees; g.traversees = 0; } for (const q of g.P) if (bord(q.pos.x, q.pos.z) < 0) for (const v of [me, face]) { const d = Math.abs(v.s - g.s); o.pres = Math.min(o.pres, Math.round(d)); if (d < 8) o.gene++; } }
    } Math.random = hasard; }
    // hors des villages : ni trottoir ni passant
    let c = -1; for (let s = 3000; s < r.length - 3000; s += 100) if (!T.zone(s) && !T.zone(s - 700) && !T.zone(s + 700) && !T.zone(s + 300) && !T.zone(s - 300)) { c = s; break; }
    P.vider(); for (let k = 0; k < 20; k++) P.update(0.1, c, __cam, {}); o.campagne = c; o.vide = P.G.length === 0 && !P.foule.group.visible; T.clear(); for (let k = 0; k < 12; k++) T.update(c, 200, 1000); o.dalles = [...T.live.values()].filter(Boolean).length;
    P.enabled = false; P.update(0.1, s0, __cam, {}); o.coupe = P.G.length === 0; P.enabled = true; return o;
  }, TEL ? 19500 : 7000);
  console.log(JSON.stringify(r));
  dit('des passants, variés', r.n > (TEL ? 300 : 1500) && Object.keys(r.types).length >= (TEL ? 3 : 4), JSON.stringify(r.types));
  dit('personne sur la chaussée ni dans un mur', !r.route && !r.mur); dit('aucun passant qui saute', r.saut <= 5, `${r.saut}`);
  dit('peu de calcul et peu de dessins', r.ms < 1.5 && r.p99 < 8 && r.max <= (TEL ? 10 : 20) && r.dessins > 0 && r.dessins <= 16, `${r.ms} ms par image (trottoirs compris : 99 % sous ${r.p99} ms, au pire ${r.pire} ms), ${r.max} groupes, ${r.dessins} dessins au plus`);
  dit('mobilier sur les trottoirs, hors chaussée et hors murs', r.bancs > 40 && !r.mRoute && !r.mMur && !r.hors, `${r.meubles} objets, ${r.bancs} bancs`);
  dit('abribus : aucun dans les villages, seulement dans les grandes villes', !r.abrisHors && r.abris > 2 && r.grandes.includes('Saint-Antoine') && !r.grandes.some(n => /Florent|Erbalunga|Macinaggio|Pino|Nonza/.test(n)) && r.abrisVille > 40 && !r.abrisMal, `${r.abris} à Bastia (${r.grandes}), ${r.abrisHors} ailleurs ; ${r.abrisVille} si tout était une grande ville`);
  dit('marche : pied posé qui ne glisse pas, jambes jamais croisées', Object.values(r.marche).every(([g, e, b]) => g < 0.5 && e > 7 && b > -1), 'glissement, écart des chevilles, pointe sous le sol (cm) ' + JSON.stringify(r.marche));
  dit('passages cloutés : un trottoir des deux côtés, aucun meuble dessus, jamais dans un carrefour', r.pc > 20 && !r.pcTrou && !r.pcMeuble && r.car > 0 && !r.pcCar, `${r.pc} passages, ${r.car} carrefours`);
  dit('des passants traversent, jamais devant ni sur un cycliste', r.trav > 0 && !r.gene, `${r.trav} traversées, au plus près ${r.pres} m d'un cycliste`);
  dit('rien en pleine campagne', r.campagne > 0 && r.vide && !r.dalles, `km ${(r.campagne / 1000).toFixed(1)}`); dit('case décochée : plus personne', r.coupe);
  await b.close(); process.exit(ko ? 1 : 0);
})();
