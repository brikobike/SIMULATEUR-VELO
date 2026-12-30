// Animaux du bord de route (hardes de sangliers, vaches, chèvres… selon la région) : ils broutent
// et s'écartent du cycliste. Ils ne vont JAMAIS sur la chaussée (Patrick, 2026-12-30 : un cycliste virtuel est passé à travers
// une vache qui traversait ; « les animaux devaient rester sur le bord de route »).
import * as THREE from 'three';
import { sampleAt } from './route.js';
import { ROAD_HALF } from './road.js';
import { rng } from './textures.js';
import { makeAnimal, animalsReady, SPECIES } from './animals.js';
import { fauneXZ, pickAnimal, pickNeige, TROUPEAU } from './regions.js';
import { solEnneige } from './season.js';
import { inRock } from './calanques.js';

// (Patrick, 2026-12-22 : « des vaches au milieu des immeubles ») : jamais d'animal dans une agglomération.
// Trois contrôles : entre les panneaux d'entrée et de sortie (avec une marge), près d'un bâtiment, et bâti dense autour
// (villes et lotissements sans nom dans le pack). Une ferme isolée reste possible.
// 12.79 (Patrick, 2026-12-28, sur téléphone : « je ne vois plus un seul ni vache ni cochon ») : la règle de la 11.61 laissait jusqu'à
// 8 km sans animal (départ de Bastia, montée du Ventoux). Toujours rien entre les panneaux ni dans le bâti, mais une grande ferme
// ou des cabanons ne comptent plus comme une ville, et les animaux sont plus fréquents en campagne.
const TOWN_MARGIN = 40;
export function inTown(terrain, towns, s, x, z) {
  for (const t of towns || []) if (s > t.a - TOWN_MARGIN && s < t.b + TOWN_MARGIN) return true;
  const real = terrain.real; if (!real?.builtAround) return false;
  const b = real.builtAround(x, z, 180);
  return b.near < 45 || b.big >= 7 || b.n >= 10 || (b.area > 3000 && b.big >= 4) || real.builtAround(x, z, 350).big >= 30;
}

// 13.13 (un utilisateur, par Patrick : « les vaches, au lieu de monter sur la colline, rentrent carrément à travers la colline ») :
// l'animal restait à l'horizontale dans la pente (l'avant du corps dans le talus) et filait droit dans les pentes les plus raides.
// Il se penche maintenant avec le sol dessiné, grimpe les pentes praticables et longe celles qui sont trop raides.
const OLD_SLOPE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldslope');   // essais : avant la 13.13
const STEEP = 0.75, MAXTILT = 0.75;                       // pente la plus raide qu'un animal prend (37°), inclinaison maxi du corps (rad)
const TURNS = [0.45, 0.9, 1.35, 1.75, 2.2];               // détours essayés devant une pente trop raide (rad)

// distance mini entre le centre de l'animal et le milieu de la route : une demi-longueur de corps, pour que ni la tête ni la croupe ne dépassent
const OLD_FAUNE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldfaune');   // essais : vaches dans la neige, comme avant
const keepOff = (kind) => ROAD_HALF + 0.3 + SPECIES[kind].L * 0.55;

// Gestion des hardes le long du parcours
export class Boars {
  constructor(scene) { this.scene = scene; this.herds = []; this.nextAt = 400; this.enabled = true; this.r = rng(4242); }
  reset(s) { for (const h of this.herds) for (const a of h.animals) this.drop(a); this.herds = []; this.nextAt = s + 30 + this.r() * 120; }
  drop(a) { this.scene.remove(a.obj); a.obj.userData.dispose?.(); }     // géométries et matières sont partagées entre animaux
  // altitude du sol tel qu'il est dessiné (main.js donne this.drawn) ; le relief calculé passe parfois au-dessus ou en dessous
  ground(terrain, x, z) { return this.drawn && !OLD_SLOPE ? this.drawn(x, z) : terrain.sample(x, z).h; }
  // chemin praticable sur len mètres dans cette direction ? (ni pente trop raide, à la montée comme à la descente, ni rocher)
  walkable(terrain, x, z, dir, len) {
    const sx = Math.sin(dir), sz = Math.cos(dir); let h = this.ground(terrain, x, z);
    for (let d = 1; d <= len + 0.01; d++) {
      const px = x + sx * d, pz = z + sz * d, h1 = this.ground(terrain, px, pz);
      if (Math.abs(h1 - h) > STEEP || inRock(px, pz)) return false;
      h = h1;
    }
    return true;
  }
  // pente la plus forte autour d'un point
  slope(terrain, x, z) {
    return Math.hypot(this.ground(terrain, x + 1, z) - this.ground(terrain, x - 1, z), this.ground(terrain, x, z + 1) - this.ground(terrain, x, z - 1)) / 2;
  }
  // renvoie false si l'endroit ne convient pas (mer, falaise) : on réessaie un peu plus loin
  spawn(route, terrain, s) {
    const r = this.r, at = s + 110 + r() * 80;
    if (at > route.length - 50 || !animalsReady()) return false;
    if (this.autres?.(at)) return false;   // nomades (nomades.js) : pas l'un dans l'autre
    if (route.br && route.br.subarray(Math.max(0, Math.floor(at / route.step) - 5), Math.floor(at / route.step) + 6).some(b => b)) return false;   // pas de traversée sur un pont
    const st = sampleAt(route, at), neige = solEnneige(st.e) && !OLD_FAUNE;   // sol enneigé : petite faune sauvage, tout près du bord, sinon on ne la voit pas
    const first = r() < 0.5 ? -1 : 1;
    const rx = -Math.cos(st.head), rz = Math.sin(st.head), near = this.portrait; let off = ROAD_HALF + (neige ? 1 : near ? 1.7 : 3) + r() * (neige || near ? 1.5 : 6);   // téléphone tenu droit : l'image est étroite, les animaux restent près du bord, sinon ils en sortent encore tout petits
    let side = 0, cx = 0, cz = 0;
    for (const sd of [first, -first]) {                 // côté terre, à peu près au niveau de la route (visible)
      const x = st.x + rx * sd * off, z = st.z + rz * sd * off, h = terrain.sample(x, z).h;
      if (h > 1.5 && Math.abs(h - st.e) < 4 && terrain.wet > 3 && (OLD_SLOPE || this.slope(terrain, x, z) < STEEP) && !inTown(terrain, this.towns, at, x, z)) { side = sd; cx = x; cz = z; break; }
    }
    if (!side) return false;
    // espèce typique de la région (sanglier, vaches, chèvres, éléphants…) ; ?animal=xxx pour tester
    const kind = this.force || (neige ? pickNeige(fauneXZ(cx, cz, st.e), st.e, r) : pickAnimal(fauneXZ(cx, cz, st.e), r)), SPc = SPECIES[kind], keep = keepOff(kind);
    if (off < keep) { cx += rx * side * (keep - off); cz += rz * side * (keep - off); off = keep; }   // éléphant, bison… : un peu plus loin du bord
    if (terrain.sample(cx, cz).d < keep - 0.2) return false;   // creux d'un lacet : trop près d'un autre bout de la route
    if (SPc.petit && !neige && off > ROAD_HALF + 2.5) {   // renard, fennec : tout près du bord, sinon on ne les voit pas
      const o = ROAD_HALF + 1 + r() * 1.5, x = st.x + rx * side * o, z = st.z + rz * side * o; if (terrain.sample(x, z).d >= keep && this.slope(terrain, x, z) < STEEP) { cx = x; cz = z; off = o; }
    }
    const animals = [], spread = SPc.petit ? 2 : Math.max(6, SPc.L * 3);
    const add = (young, male) => {
      const obj = makeAnimal(kind, young, male, 1 + Math.floor(r() * 97)); this.scene.add(obj);
      // téléphone tenu droit : harde étirée le long de la route, vers l'extérieur seulement
      const al = (r() - 0.5) * spread * 1.5, la = r() * 2;
      let px = near ? cx + Math.sin(st.head) * al + rx * side * la : cx + (r() - 0.5) * spread, pz = near ? cz + Math.cos(st.head) * al + rz * side * la : cz + (r() - 0.5) * spread;
      if (terrain.sample(px, pz).d < keep || (!OLD_SLOPE && this.slope(terrain, px, pz) > STEEP)) { px = cx; pz = cz; }   // virage : jamais posé sur la chaussée, ni dans une pente trop raide
      const a = { obj, x: px, z: pz, dir: r() * 6.28, speed: 0, young, wander: r() * 3 };
      animals.push(a);
    };
    if (kind === 'boar') {
      const n = 1 + Math.floor(r() * 2.2), piglets = r() < 0.75 ? 2 + Math.floor(r() * 4) : 0;
      for (let k = 0; k < Math.max(1, n); k++) add(false, k === 0 && r() < 0.4);
      for (let k = 0; k < piglets; k++) add(true, false);
    } else {
      const [a0, a1] = SPc.herd, n = a0 + Math.floor(r() * (a1 - a0 + 1));
      for (let k = 0; k < n; k++) add(k > 0 && r() < 0.25 && kind !== 'donkey', k === 0 || r() < 0.3);
    }
    this.onSpawn?.(kind, animals.length, at);
    this.herds.push({ at, side, e: st.e, animals, kind, voice: r() < 0.75, rx, rz, ax: st.x, az: st.z });
    return true;
  }
  // le cycliste s'écarte d'un animal tout au bord, près de sa trajectoire, sans quitter la chaussée (maxLat = demi-largeur utile)
  avoid(st, lane, maxLat) {
    const fx = Math.sin(st.head), fz = Math.cos(st.head), rx = -Math.cos(st.head), rz = Math.sin(st.head);
    let near = null;
    for (const h of this.herds) for (const a of h.animals) {
      const dx = a.x - st.x, dz = a.z - st.z, along = dx * fx + dz * fz;
      if (along < -1.5 || along > 24) continue;
      const lat = dx * rx + dz * rz, w = (h.kind === 'boar' ? (a.young ? 0.25 : 0.5) : SPECIES[h.kind].L * 0.45) + 0.9;
      if (Math.abs(lat - lane) > w + 0.3 || Math.abs(lat) > maxLat + w) continue;
      if (!near || along < near.along) near = { along, lat, w, sd: a.flee > 0 ? a.fleeSd : 0 };
    }
    if (!near) return null;
    const left = Math.max(-maxLat, near.lat - near.w), right = Math.min(maxLat, near.lat + near.w);
    const cand = [];
    if (near.lat - near.w >= -maxLat) cand.push(left);
    if (near.lat + near.w <= maxLat) cand.push(right);
    if (near.sd && cand.length === 2) return near.sd > 0 ? left : right;   // l'animal file d'un côté : on passe de l'autre
    if (!cand.length) return Math.abs(left - lane) < Math.abs(right - lane) ? left : right;   // pas la place : on serre au bord, l'animal se dégage
    return cand.reduce((b, c) => Math.abs(c - lane) < Math.abs(b - lane) ? c : b);
  }
  // sur la chaussée : posés sur l'asphalte (sans marche au bord) ; ailleurs : sur le sol dessiné, le corps penché comme la pente
  place(a, kind, terrain, dt) {
    const o = a.obj;
    if (OLD_SLOPE) { const g = terrain.sample(a.x, a.z); o.position.set(a.x, g.d < ROAD_HALF + 1 ? g.h + 0.48 : g.h - 0.03, a.z); o.rotation.y = a.dir; return; }
    const at = (x, z) => { const s = terrain.sample(x, z), k = Math.min(1, Math.max(0, s.d - ROAD_HALF)); return k >= 1 ? this.ground(terrain, x, z) - 0.03 : (s.h + 0.48) * (1 - k) + (this.ground(terrain, x, z) - 0.03) * k; };
    // points d'appui : sabots avant et arrière, puis de chaque côté
    const L = (kind === 'boar' ? 1.1 : SPECIES[kind].L) * (a.young ? 0.56 : 1) * 0.33, W = L * 0.5, sx = Math.sin(a.dir), sz = Math.cos(a.dir);
    const f = at(a.x + sx * L, a.z + sz * L), b = at(a.x - sx * L, a.z - sz * L), r = at(a.x + sz * W, a.z - sx * W), l = at(a.x - sz * W, a.z + sx * W);
    const lim = (v) => Math.max(-MAXTILT, Math.min(MAXTILT, v)), p = lim(Math.atan2(f - b, 2 * L)), q = lim(Math.atan2(r - l, 2 * W)) * 0.6;   // de côté, une bête se tient plus droite que la pente
    const k = a.tilt ? Math.min(1, dt * 7) : 1, T = a.tilt || (a.tilt = { p: 0, q: 0 }); T.p += (p - T.p) * k; T.q += (q - T.q) * k;
    o.position.set(a.x, (f + b) / 2, a.z); o.rotation.set(-T.p, a.dir, T.q, 'YXZ');
  }
  // rider = { x, z, head, v } : position du cycliste, pour que les animaux se dégagent
  update(dt, route, terrain, s, rider = null) {
    if (!this.enabled || !route) return;
    if (s > this.nextAt) this.nextAt = s + (this.spawn(route, terrain, s) ? 450 + this.r() * 900 : 30);
    for (const h of this.herds) {
      const keep = keepOff(h.kind), petit = SPECIES[h.kind].petit;   // petite faune : reste près du bord, détale au dernier moment
      if (h.voice && h.at - s < 70) { h.voice = false; this.onNear?.(h.kind); }   // cri de l'animal à l'approche (avant la 13.29 : quand il traversait)
      h.animals.forEach((a) => {
        let tx, tz, want;
        a.wander -= dt;
        if (a.wander < 0) {
          a.wander = 2 + Math.random() * 4;
          const gx = a.x + (Math.random() - 0.5) * 5, gz = a.z + (Math.random() - 0.5) * 5;
          const dg = terrain.sample(gx, gz).d;
          a.goal = (petit ? dg > keep + 0.2 && dg < keep + 2.5 : dg > Math.max(keep, ROAD_HALF + 2)) && (OLD_SLOPE || this.slope(terrain, gx, gz) < STEEP) ? [gx, gz] : [a.x, a.z];   // jamais vers la chaussée ni dans une pente trop raide
        }
        [tx, tz] = a.goal || [a.x, a.z]; want = SPECIES[h.kind].pas || 0.6;
        // cycliste tout près sur sa trajectoire : l'animal file sur le côté, en courant
        if (rider) {
          const fx = Math.sin(rider.head), fz = Math.cos(rider.head), rrx = -Math.cos(rider.head), rrz = Math.sin(rider.head);
          const ex = a.x - rider.x, ez = a.z - rider.z, along = ex * fx + ez * fz, lat = ex * rrx + ez * rrz;
          if (!(a.flee > 0) && along > -1 && along < (petit ? 3 + rider.v * 0.7 : 6 + rider.v * 1.5) && Math.abs(lat) < (petit ? 6 : 2.2)) {
            // le côté est choisi UNE fois, vers son bord à lui, et gardé jusqu'au bout (avant : il changeait
            // de côté à chaque image quand il était pile devant le vélo, d'où le tremblement)
            const latRoad = (a.x - h.ax) * h.rx + (a.z - h.az) * h.rz;
            a.fleeSd = Math.abs(latRoad) > 0.5 ? Math.sign(latRoad) : h.side;
            a.flee = petit ? 1.2 : 2.2;
          }
        }
        if (a.flee > 0) {
          a.flee -= dt;
          const fx = Math.sin(rider?.head || 0), fz = Math.cos(rider?.head || 0), sp = (h.kind === 'boar' ? 4.2 : SPECIES[h.kind].speed) * 1.8;
          tx = a.x + h.rx * a.fleeSd * 6 + fx * 2; tz = a.z + h.rz * a.fleeSd * 6 + fz * 2; want = Math.max(want || 0, sp);
        }
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        // pente trop raide devant : l'animal la longe, toujours du même côté ; sans issue, il s'arrête
        let ang = Math.atan2(dx, dz), stuck = false;
        if (!OLD_SLOPE && d > 0.3 && want > 0 && terrain.sample(a.x, a.z).d > ROAD_HALF) {
          const len = Math.min(3, Math.max(1, Math.ceil(d)));
          if (this.walkable(terrain, a.x, a.z, ang, len)) a.turn = 0;
          else {
            // premier détour : du côté où l'animal regarde déjà
            const sg = a.turn || (Math.sin(a.dir - ang) >= 0 ? 1 : -1); let ok = null;
            for (const g of [sg, -sg]) { for (const T of TURNS) if (this.walkable(terrain, a.x, a.z, ang + g * T, 2) && terrain.sample(a.x + Math.sin(ang + g * T) * 2, a.z + Math.cos(ang + g * T) * 2).d > ROAD_HALF + 0.5) { ok = ang + g * T; a.turn = g; break; } if (ok != null) break; }
            if (ok != null) ang = ok; else stuck = true;
          }
        }
        const target = d < 0.3 || stuck ? 0 : want;
        a.speed += (target - a.speed) * Math.min(1, dt * 3);
        if (d > 0.05) {
          let da = ang - a.dir; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
          a.dir += da * Math.min(1, dt * (a.flee > 0 ? 8 : 2));
          const step = stuck ? 0 : Math.min(d, a.speed * dt), nx = a.x + Math.sin(a.dir) * step, nz = a.z + Math.cos(a.dir) * step;
          // la chaussée est interdite : il s'arrête au bord (s'il en est trop près, il ne peut que s'en éloigner)
          const d1 = terrain.sample(nx, nz).d, route1 = d1 < keep && d1 <= terrain.sample(a.x, a.z).d;
          // pendant le demi-tour, il ne coupe pas non plus par la pente trop raide
          if (!route1 && (OLD_SLOPE || step <= 0 || this.walkable(terrain, a.x, a.z, a.dir, 1))) { a.x = nx; a.z = nz; } else a.speed *= Math.max(0, 1 - dt * 6);
        }
        // jamais l'un dans l'autre : si le cycliste arrive quand même sur l'animal, l'animal est poussé de côté
        if (rider) {
          const ex = a.x - rider.x, ez = a.z - rider.z, dd = Math.hypot(ex, ez), R = (h.kind === 'boar' ? 0.6 : SPECIES[h.kind].L * 0.5) + 0.45;
          if (dd < R) { const k2 = dd > 0.01 ? (R - dd) / dd : 1; const lx = dd > 0.01 ? ex : -Math.cos(rider.head), lz = dd > 0.01 ? ez : Math.sin(rider.head); a.x += lx * k2; a.z += lz * k2; }
        }
        this.place(a, h.kind, terrain, dt);
        if (rider) a.obj.userData.setLod(Math.hypot(a.x - rider.x, a.z - rider.z));
        a.obj.userData.animate(dt, a.speed, a.speed < 0.3);
      });
    }
    // on retire les hardes dépassées, et les troupeaux si la neige arrive (saison ou météo changée pendant la sortie)
    this.herds = this.herds.filter(h => {
      if (h.at - s > -80 && !(!OLD_FAUNE && !this.force && TROUPEAU.has(h.kind) && solEnneige(h.e, 100))) return true;
      for (const a of h.animals) this.drop(a);
      return false;
    });
  }
}
