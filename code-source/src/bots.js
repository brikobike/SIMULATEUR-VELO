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
  let poolMax = 0, built = 0, buildT = 0, seq = 0;
  const api = {
    enabled: true, density: 1, mobile: false,
    get list() { return bots; },
  };
  const rnd = (a, b) => a + Math.random() * (b - a);

  function makeOne() {
    const i = built++;
    const sex = Math.random() < 0.28 ? 'f' : 'm';
    const j = deps.nJerseys > 1 ? 1 + [0, 3, 1, 5, 2, 4][i % 6] % (deps.nJerseys - 1) : 0;   // couleurs variées, jamais le maillot bleu par défaut
    const obj = deps.makeRider(j, { sex });
    obj.userData.setAero?.(false);
    obj.visible = false;
    deps.scene.add(obj);
    bots.push({ obj, active: false, wait: rnd(0, 6), id: ++seq, skip: 0 });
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
    b.s = s; b.v = vNat; b.lane = null; b.shift = 0; b.active = true; b.t = 0;
    return true;
  }

  // courbure de la route au point s (rad/m), pour ralentir dans les épingles en descente
  function curv(r, s) {
    const a = deps.sampleAt(r, Math.max(0, s - 12)).head, c = deps.sampleAt(r, Math.min(r.length, s + 12)).head;
    let d = c - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d) / 24;
  }

  // me = { s, v, grade, lane, running, paused, night, rain }
  api.update = function (dt, me) {
    const r = deps.route();
    const want = !api.enabled || !r ? 0 : Math.round((api.mobile ? 4 : 8) * [0, 0.6, 1, 1.6][api.density] * (me.night ? 0.35 : 1) * (me.rain ? 0.6 : 1));
    poolMax = Math.max(poolMax, want);
    // construction étalée (un cycliste toutes les 0,4 s) pour ne pas faire sauter l'image
    if (built < poolMax && me.running && (buildT -= dt) <= 0) { makeOne(); buildT = 0.4; }
    let act = 0;
    for (const b of bots) if (b.active) act++;
    const go = me.running && !me.paused ? Math.min(1, me.rdt ?? dt) : 0;
    dt = Math.min(0.1, dt);
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (!b.active) {
        b.obj.visible = false;
        if (i >= want || act >= want || !me.running) continue;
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
      if (b.s < 2 || b.s > r.length - 2 || d < (b.dir > 0 ? -450 : -160) || d > 2200) { b.active = false; b.obj.visible = false; b.wait = rnd(2, 14) / Math.max(0.5, api.density); act--; continue; }
    }
    // place sur la chaussée : sens inverse = côté opposé ; même sens = voie de droite, se décale à gauche pour doubler
    const pick = [];
    for (const b of bots) if (b.active) pick.push(b);
    for (const b of pick) {
      const s = Math.max(0, Math.min(r.length, b.s)), info = deps.laneInfo(s);
      let want;
      if (b.dir < 0) want = info.track ? -Math.min(info.half, Math.max(0.55, info.half * 0.6)) : -Math.max(0.6, Math.min(info.base, info.half));
      else {
        want = info.base;
        // quelqu'un devant de 0 à 14 m, plus lent, ou à côté : on passe à gauche (nous compris)
        const others = [{ s: me.s, v: me.v, lane: me.lane, me: true }, ...pick.filter(o => o !== b && o.dir > 0)];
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
      deps.seat(b.obj, st, s, b.lane, b.dir);
      // loin (> 250 m) : jambes animées une image sur quatre seulement (économie sur téléphone)
      b.acc = (b.acc || 0) + (me.paused ? 0 : dt);
      if (dme < 250 || ++b.skip % 4 === 0 || !b.skip) { b.obj.userData.animate(b.acc, me.paused ? 0 : b.v, me.paused || b.coast ? 0 : b.cad, st.grade * b.dir, b.pw || 0); b.acc = 0; }
    }
  };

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
