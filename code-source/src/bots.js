// Cyclistes virtuels sur la route (pour ne pas rouler seul).
// Certains roulent dans notre sens (plus vite : ils nous doublent ; moins vite : on les rattrape),
// d'autres en sens inverse sur l'autre côté de la chaussée (ils descendent quand on monte, et l'inverse).
// Leur vitesse vient de la même physique que la nôtre (puissance en W/kg, pente, vent relatif, virages).
// Rien n'est envoyé sur Internet : tout est calculé sur l'appareil, différent à chaque sortie.

const G = 9.81, RHO = 1.2;

// vitesse d'équilibre pour une puissance donnée (Newton sur P = v·(m·g·(Crr·cosθ + sinθ) + ½ρ·CdA·v²))
function steadySpeed(P, m, cda, crr, grade) {
  const th = Math.atan(grade), F0 = m * G * (crr * Math.cos(th) + Math.sin(th)), k = 0.5 * RHO * cda;
  if (P <= 1 && F0 >= 0) return 0;
  let v = F0 < 0 ? Math.sqrt(-F0 / k) + 3 : 8;   // en descente on part de la vitesse « roue libre »
  for (let i = 0; i < 12; i++) {
    const f = v * (F0 + k * v * v) - P, df = F0 + 3 * k * v * v;
    if (Math.abs(df) < 1e-6) break;
    const nv = v - f / df;
    if (!Number.isFinite(nv)) break;
    v = Math.max(0.5, nv);
    if (Math.abs(f) < 0.5) break;
  }
  return Math.min(18, v);   // 65 km/h max (amateurs qui freinent un peu)
}

// deps : { scene, makeRider, nJerseys, route(), sampleAt, laneInfo(s) -> {base, half, track}, seat(obj, st, s, lane, dir) }
export function createBots(deps) {
  const bots = [];            // pool réutilisé : un cycliste 3D ne se construit qu'une fois
  let poolMax = 0, built = 0, buildT = 0, seq = 0, greetT = 3;
  const api = {
    enabled: true, density: 1, mobile: false, essai: null,
    greet: true,   // salut des cyclistes : main levée ou signe de tête, sans voix (Patrick 12/2026 : voix trop robotisées)
    peloton: 0,   // essais de fluidité (?peloton=N) : N cyclistes groupés autour de nous, qui roulent à notre vitesse
    get list() { return bots; },
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // essai : au-delà de 15 m, les petites pièces du vélo ne font plus d'ombre (invisible à cette distance) ; ?botlod
  const LOD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('botlod');
  function shadowLod(b, d) {
    if (!LOD) return;
    if (!b.small) { b.small = []; b.obj.traverse(m => { if (m.isMesh && m.castShadow && !m.isSkinnedMesh) { m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere.radius < 0.25) b.small.push(m); } }); }
    const far = d > 15;
    if (b.far !== far) { b.far = far; for (const m of b.small) m.castShadow = !far; }
  }

  // tenue tirée au hasard : maillot, bande, cuissard, casque, cadre, type de vélo, teint
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const MAILLOTS = ['#c0392b', '#e74c3c', '#1e8449', '#27ae60', '#f39c12', '#f1c40f', '#7d3c98', '#17202a', '#f5f5f5', '#16a085', '#2e86c1', '#d35400', '#e91e63', '#00bcd4', '#8bc34a', '#ff7043', '#5d6d7e', '#ad1457', '#004d40', '#fdd835', '#90caf9', '#b71c1c'];
  const BANDES = ['#ffffff', '#141518', '#f2c230', '#e74c3c', '#2e86c1', '#27ae60', '#ff9800', '#9e9e9e'];
  const CADRES = ['#b00d26', '#1d1f22', '#f2f2f2', '#1f4e8c', '#16a085', '#d4ac0d', '#922b21', '#5d6d7e', '#ff5722', '#2e7d32', '#6a1b9a', '#90a4ae', '#000000', '#00838f'];
  const PEAUX = [0xf1c8a8, 0xe0ac8a, 0xc48a64, 0xa86e4a, 0x8a5636, 0x5e3a24];
  const hexDark = (h, f) => { const n = parseInt(h.slice(1), 16); return '#' + [16, 8, 0].map(k => Math.round(((n >> k) & 255) * f).toString(16).padStart(2, '0')).join(''); };
  function tenueHasard() {
    const main = pick(MAILLOTS);
    let band = pick(BANDES); if (band === main) band = main === '#ffffff' ? '#141518' : '#ffffff';
    const shorts = Math.random() < 0.65 ? '#141518' : Math.random() < 0.5 ? hexDark(main, 0.55) : pick(['#1a237e', '#263238', '#4e342e', '#f5f5f5']);
    const helmet = pick(['#f3f3f1', '#141518', main, band, '#9e9e9e']);
    const cadre = pick(CADRES), deco = pick(['#ffffff', '#141518', band]);
    return { main, dark: hexDark(main, 0.72), band, shorts, helmet, frame: parseInt(cadre.slice(1), 16), deco };
  }
  // ?fige (essais d'image avant/après) : tenues tirées d'une suite fixe, identiques d'un essai à l'autre
  const FIGE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('fige');
  function makeOne() {
    if (FIGE) { const R0 = Math.random; let x = 2463534242 + built * 7919; Math.random = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; try { return make1(); } finally { Math.random = R0; } }
    return make1();
  }
  function make1() {
    built++;
    const sex = Math.random() < 0.28 ? 'f' : 'm';
    const rv = Math.random(), velo = rv < 0.16 ? 'gravel' : rv < 0.21 ? 'chrono' : 'route';   // quelques gravels et vélos de chrono parmi les vélos de route
    const obj = deps.makeRider(0, { sex, skin: pick(PEAUX), tenue: { J: tenueHasard(), velo, logo: null, sur: 0 }, shadowProxy: true });
    obj.userData.setAero?.(false);
    obj.visible = false;
    deps.warm?.(obj);
    deps.scene.add(obj);
    bots.push({ obj, active: false, wait: rnd(0, 6), id: ++seq, skip: 0, f: sex === 'f' });
  }

  // tirage d'un nouveau cycliste autour de nous
  function spawn(b, me, first) {
    const r = deps.route(); if (!r) return false;
    const L = r.length;
    let nSame = 0, nOpp = 0;
    for (const o of bots) if (o.active) o.dir > 0 ? nSame++ : nOpp++;
    const same = nSame === nOpp ? Math.random() < 0.6 : nSame < nOpp * 1.5;   // environ 60 % dans notre sens
    b.dir = same ? 1 : -1;
    b.mass = rnd(60, 92) + 8.5;
    b.wkg = same ? Math.max(1.6, Math.min(5, 2.9 + (Math.random() + Math.random() + Math.random() - 1.5) * 1.3)) : rnd(1.8, 4.2);
    b.cda = rnd(0.30, 0.40); b.crr = rnd(0.0042, 0.0058);
    b.cad = rnd(78, 96); b.var = rnd(0, 6.28);
    const g = me.grade * b.dir;
    const vNat = steadySpeed(b.wkg * (b.mass - 8.5), b.mass, b.cda, b.crr, g);
    let s;
    if (same) {
      const faster = vNat > Math.max(me.v, 2) + 0.4;
      // plus rapide : il arrive de derrière ; plus lent : on le rattrapera (placé loin devant pour ne pas apparaître sous nos yeux)
      s = first ? me.s + (faster ? rnd(-260, -60) : rnd(40, 420)) : me.s + (faster ? rnd(-380, -160) : rnd(520, 1300));
      if (s < 5) s = me.s + rnd(first ? 60 : 520, first ? 420 : 1300);   // début du parcours : pas de place derrière, il part devant
    } else s = first ? me.s + rnd(80, 600) : me.s + rnd(650, 1500);
    if (s < 5 || s > L - 5) return false;
    // pas collé à un autre cycliste virtuel du même sens
    for (const o of bots) if (o !== b && o.active && o.dir === b.dir && Math.abs(o.s - s) < 25) return false;
    b.s = s; b.pd = null; b.v = vNat; b.lane = null; b.shift = 0; b.active = true; b.t = 0;
    return true;
  }

  // courbure de la route au point s (rad/m), pour ralentir dans les épingles en descente
  function curv(r, s) {
    const a = deps.sampleAt(r, Math.max(0, s - 12)).head, c = deps.sampleAt(r, Math.min(r.length, s + 12)).head;
    let d = c - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d) / 24;
  }

  const plein = () => (api.mobile ? 4 : 8) * [0, 0.6, 1, 1.6][api.density], RAB = () => api.mobile ? 2 : 5;
  // pendant le chargement : fabrique un cycliste par appel, rend vrai tant qu'il en reste à faire
  api.prepare = function () {
    const n = api.enabled && deps.route() && !api.peloton ? Math.round(plein()) : 0;
    if (!n || built >= n + RAB()) return false;
    makeOne(); return built < n + RAB();
  };

  // me = { s, v, grade, lane, running, paused, night, rain }
  api.update = function (dt, me) {
    const r = deps.route();
    if (api.peloton) return pelotonUpdate(dt, me, r);
    const want = !api.enabled || !r ? 0 : Math.round(plein() * (me.night ? 0.35 : 1) * (me.rain ? 0.6 : 1));
    poolMax = Math.max(poolMax, want ? want + RAB() : 0);   // quelques tenues de plus que de cyclistes affichés : on ne revoit pas toujours les mêmes
    // construction étalée (un cycliste toutes les 0,4 s) pour ne pas faire sauter l'image
    if (built < poolMax && me.running && (buildT -= dt) <= 0) { makeOne(); buildT = 0.4; }
    let act = 0;
    for (const b of bots) if (b.active) act++;
    const go = me.running && !me.paused ? Math.min(1, me.rdt ?? dt) : 0;
    greetT -= go;
    dt = Math.min(0.1, dt);
    const order = bots.map((b, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }   // cyclistes libres pris au hasard
    for (const i of order) {
      const b = bots[i];
      if (!b.active) {
        b.obj.visible = false;
        if (act >= want || !me.running) continue;
        if ((b.wait -= go || (me.running ? dt * 0.2 : 0)) > 0) continue;
        if (spawn(b, me, b.first !== false && me.t < 20)) { act++; b.first = false; } else b.wait = rnd(0.5, 2);
        continue;
      }
      // physique (pas de 0,1 s au plus : sur un appareil lent, le temps réel est rattrapé comme pour notre vélo)
      for (let left = go; left > 1e-4;) {
        const go = Math.min(0.1, left); left -= go;
        const st = deps.sampleAt(r, Math.max(0, Math.min(r.length, b.s)));
        const g = st.grade * b.dir;
        b.t += go;
        const surge = 1 + 0.06 * Math.sin(b.t * 0.21 + b.var) + 0.03 * Math.sin(b.t * 0.83 + b.var * 2);
        const P = b.wkg * (b.mass - 8.5) * surge * (g < -0.05 ? 0.08 : g < -0.02 ? 0.45 : 1);   // en descente : roue libre ou presque
        let vt = steadySpeed(P, b.mass, b.cda, b.crr, g);
        const k = curv(r, b.s + b.dir * 15);
        if (k > 0.002) vt = Math.min(vt, Math.sqrt(3.2 / k));   // virage : 3,2 m/s² latéral max
        const a = vt > b.v ? Math.min(0.8, (vt - b.v) * 0.5) : Math.max(-3, (vt - b.v) * 0.8);
        b.v = Math.max(0, b.v + a * go);
        b.s += b.dir * b.v * go;
        b.pw = P; b.coast = g < -0.05 && b.v > 9;
      }
      const d = b.s - me.s;
      // salut (sans voix) : celui qui nous double lève la main ou fait un signe de tête ; en face, parfois aussi
      if (go && b.pd != null && me.running && !me.paused && api.greet) {
        // Patrick : pas tous, seulement un de temps en temps, et sans voix → un dépassement sur deux, main levée ou signe de tête
        if (b.dir > 0 && b.pd < -3 && d >= -3 && b.v > me.v + 0.3 && Math.abs(b.lane - me.lane) < 2.2 && greetT <= 0 && Math.random() < 0.5) {
          greetT = 12; Math.random() < 0.6 ? b.obj.userData.wave?.(2.8) : b.obj.userData.nod?.(1.4);
        } else if (b.dir < 0 && b.pd > 35 && d <= 35 && Math.random() < 0.3) Math.random() < 0.6 ? b.obj.userData.wave?.(2) : b.obj.userData.nod?.(1.4);
      }
      b.pd = d;
      if (b.s < 2 || b.s > r.length - 2 || d < (b.dir > 0 ? -450 : -160) || d > 2200) { b.active = false; b.obj.visible = false; b.wait = rnd(2, 14) / Math.max(0.5, api.density); act--; continue; }
    }
    // place sur la chaussée : sens inverse = côté opposé ; même sens = voie de droite, se décale à gauche pour doubler
    if (api.essai) { for (const b of bots) { b.obj.position.copy(api.essai); b.obj.visible = true; } return; }   // image d'essai cachée (main.js)
    const actifs = [];
    for (const b of bots) if (b.active) actifs.push(b);
    for (const b of actifs) {
      const s = Math.max(0, Math.min(r.length, b.s)), info = deps.laneInfo(s);
      let want;
      if (b.dir < 0) want = info.track ? -Math.min(info.half, Math.max(0.55, info.half * 0.6)) : -Math.max(0.6, Math.min(info.base, info.half));
      else {
        want = info.base;
        // quelqu'un devant de 0 à 14 m, plus lent, ou à côté : on passe à gauche (nous compris)
        const others = [{ s: me.s, v: me.v, lane: me.lane, me: true }, ...(me.autres || []), ...actifs.filter(o => o !== b && o.dir > 0)];
        let pass = false;
        for (const o of others) {
          const dd = o.s - b.s;
          if ((dd > -2.5 && dd < 14 && b.v > o.v + 0.2) || (o.me ? dd >= 0 && dd < 2.5 && Math.abs(me.lane - info.base) < 0.5 : Math.abs(dd) < 2.5 && o.id < b.id)) { pass = true; break; }
        }
        b.shift = pass ? 1 : 0;
        if (pass) want = Math.max(info.base - 1.25, -info.half * 0.35);
      }
      b.lane = b.lane == null ? want : b.lane + Math.max(-0.9 * dt, Math.min(0.9 * dt, want - b.lane));
      const dme = Math.abs(b.s - me.s);
      b.obj.visible = dme < 750;
      if (!b.obj.visible) continue;
      const st = deps.sampleAt(r, s);
      deps.seat(b.obj, st, s, b.lane, b.dir, b.v);
      shadowLod(b, dme);
      if (deps.inView && !deps.inView(b.obj)) { b.obj.visible = false; b.acc = Math.min(0.5, (b.acc || 0) + (me.paused ? 0 : dt)); continue; }   // hors de l'écran : ni dessiné ni animé
      // loin (> 250 m) : jambes animées une image sur quatre seulement (économie sur téléphone)
      b.acc = (b.acc || 0) + (me.paused ? 0 : dt);
      if (dme < 250 || ++b.skip % 4 === 0 || !b.skip) { b.obj.userData.animate(b.acc, me.paused ? 0 : b.v, me.paused || b.coast ? 0 : b.cad, st.grade * b.dir, b.pw || 0); b.acc = 0; }
    }
  };

  // essai de fluidité : un peloton de N cyclistes en rangs de 3, de 4 m derrière à ~25 m devant, à notre vitesse
  function pelotonUpdate(dt, me, r) {
    const N = api.peloton;
    if (!r || !me.running) return;
    while (built < N) makeOne();   // tout de suite : c'est une mesure, pas une sortie
    bots.forEach((b, i) => {
      if (!b.active) { b.active = true; b.dir = 1; b.off = -4 + Math.floor(i / 3) * 2.6 + (i % 2) * 0.6; b.col = (i % 3) - 1; b.cad = rnd(80, 95); b.v = me.v; }
      b.v = me.v; b.s = me.s + b.off;
      if (b.s < 2 || b.s > r.length - 2) { b.obj.visible = false; return; }
      const s = b.s, info = deps.laneInfo(s);
      b.lane = info.base + b.col * 0.75 - (b.off > -1.5 && b.off < 1.5 && b.col === 0 ? 0.9 : 0);   // pas dans notre roue
      b.obj.visible = true;
      deps.seat(b.obj, deps.sampleAt(r, s), s, b.lane, 1, b.v);
      shadowLod(b, Math.abs(b.off));
      if (deps.inView && !deps.inView(b.obj)) { b.obj.visible = false; return; }
      if (FIGE) return;   // essais d'image : peloton immobile, pose identique d'un essai à l'autre
      b.obj.userData.animate(Math.min(0.1, dt), me.paused ? 0 : Math.max(b.v, 6), me.paused ? 0 : b.cad, me.grade, 220);
    });
  }

  // notre propre écart pour doubler un cycliste virtuel plus lent juste devant (null = rien à faire)
  api.myPass = function (me, base, maxLat) {
    if (!api.enabled) return null;
    for (const b of bots) {
      if (!b.active || b.dir < 0) continue;
      const dd = b.s - me.s;
      if (dd > -2 && dd < 12 && me.v > b.v + 0.2 && Math.abs((b.lane ?? base) - me.lane) < 0.8) return Math.max(base - 1.25, -maxLat * 0.35);
      if (dd > 0 && dd < 2.5 && Math.abs((b.lane ?? base) - base) < 0.5) return Math.max(base - 1.25, -maxLat * 0.35);   // côte à côte : celui de derrière s'écarte
    }
    return null;
  };

  api.reset = function () { for (const b of bots) { b.active = false; b.obj.visible = false; b.wait = rnd(0, 3); b.first = true; } };
  api.clear = function () { for (const b of bots) deps.scene.remove(b.obj); bots.length = 0; built = 0; poolMax = 0; };
  return api;
}
