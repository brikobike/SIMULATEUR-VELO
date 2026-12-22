// Chants d'oiseaux fabriqués sur place (aucun enregistrement, donc aucune licence) : une espèce = une petite partition
// tirée au sort à chaque chant. Une note = { t: début (s), d: durée, f: [fréquences traversées, Hz], a: force 0..1 }.
const R = Math.random;
const rnd = (a, b) => a + R() * (b - a), int = (a, b) => Math.floor(rnd(a, b + 1)), pick = (l) => l[int(0, l.length - 1)];

// suite de n notes : fn(k) rend [durée, silence, fréquences, force]
function seq(n, fn, t = 0, out = []) {
  for (let k = 0; k < n; k++) { const [d, gap, f, a = 1] = fn(k, n); out.push({ t, d, f, a }); t += d + gap; }
  return out;
}
const endOf = (n) => { const l = n[n.length - 1]; return l ? l.t + l.d : 0; };

// w : poids au tirage ; when : 'day' (défaut) ou 'night', jamais les deux (Patrick : respecter diurnes et nocturnes) ; summer : migrateur absent l'hiver ; alt : [min, max] en mètres
// rep : nombre de reprises du même oiseau, gap : silence entre deux reprises ; vol : force ; make() rend { n, harm, rasp, noise }
export const BIRDS = {
  // --- petits chanteurs ---
  merle: { w: 3, rep: [2, 4], gap: [2, 4.5], vol: 0.07, make() {        // phrase flûtée et lente, fin aiguë et gazouillée
    const b = rnd(1700, 2100);
    const n = seq(int(4, 6), () => { const f = b * pick([0.9, 1, 1.12, 1.25, 1.4]); return [rnd(0.13, 0.3), rnd(0.02, 0.09), [f, f * rnd(0.85, 1.25), f * rnd(0.85, 1.15)]]; });
    return { harm: [1, 0.12, 0.04], n: seq(int(4, 8), () => { const f = rnd(3800, 6200); return [rnd(0.03, 0.06), 0.02, [f, f * rnd(0.7, 1.3)], 0.35]; }, endOf(n) + 0.05, n) };
  } },
  mesangeCharbonniere: { w: 3, rep: [2, 4], gap: [1.5, 4], vol: 0.055, make() {   // « ti-tu ti-tu ti-tu »
    const hi = rnd(4300, 5000), lo = hi * rnd(0.74, 0.82), first = R() < 0.5;
    return { n: seq(2 * int(3, 7), (k) => { const f = (k % 2 === 0) === first ? hi : lo; return [f === hi ? 0.1 : 0.14, 0.05, [f, f * 0.985]]; }) };
  } },
  mesangeBleue: { w: 2, rep: [2, 4], gap: [1.5, 4], vol: 0.045, make() {     // deux notes très aiguës puis un trille
    const n = seq(int(2, 3), () => [0.12, 0.06, [7300, 7000]]), f = rnd(5000, 5600);
    return { n: seq(int(9, 16), () => [0.035, 0.028, [f * 1.08, f * 0.92], 0.9], endOf(n) + 0.05, n) };
  } },
  pinson: { w: 3, rep: [2, 4], gap: [4, 8], vol: 0.06, make() {             // cascade qui accélère en descendant, fioriture finale
    const n = [];
    let t = 0;
    for (const [f, m, d] of [[rnd(4800, 5400), int(4, 6), 0.085], [rnd(3900, 4400), int(4, 6), 0.07], [rnd(3000, 3400), int(3, 5), 0.06]]) { seq(m, () => [d, 0.03, [f * 1.25, f * 0.85]], t, n); t = endOf(n) + 0.03; }
    n.push({ t, d: 0.09, f: [2600, 3300], a: 1 }, { t: t + 0.11, d: 0.17, f: [3400, 5200, 2700], a: 1 });
    return { n };
  } },
  rougegorge: { w: 3, rep: [2, 4], gap: [2.5, 5], vol: 0.045, make() {       // filets cristallins, imprévisibles
    const n = [];
    for (let g = 0, t = 0; g < int(3, 5); g++) {
      const f = rnd(3000, 7000), slow = R() < 0.4;
      seq(slow ? int(1, 2) : int(4, 9), (k) => { const q = f * (slow ? 1 : 1 + 0.18 * Math.sin(k * 2.1)); return slow ? [rnd(0.18, 0.34), 0.05, [q, q * rnd(0.8, 1.2), q * 0.9], 0.8] : [0.045, 0.02, [q, q * rnd(0.75, 1.25)], rnd(0.5, 1)]; }, t, n);
      t = endOf(n) + rnd(0.05, 0.16);
    }
    return { n };
  } },
  troglodyte: { w: 2, rep: [1, 3], gap: [3, 7], vol: 0.05, make() {         // minuscule mais très sonore : longue phrase pressée et trilles
    const n = [];
    for (let g = 0, t = 0; g < 5; g++) {
      const f = rnd(4200, 6400), tr = g === 2 || g === 4;
      seq(tr ? int(14, 22) : int(4, 7), () => tr ? [0.025, 0.018, [f * 1.1, f * 0.9], 0.9] : [0.055, 0.025, [f, f * rnd(0.72, 1.28)]], t, n);
      t = endOf(n) + 0.05;
    }
    return { n };
  } },
  pouillotVeloce: { w: 2, summer: true, rep: [1, 2], gap: [3, 7], vol: 0.05, make() {   // « tchiff-tchaff »
    return { n: seq(int(6, 14), () => { const f = pick([3900, 4600, 4600, 5100]); return [0.09, 0.17, [f * 1.45, f, f * 1.05]]; }) };
  } },
  fauvetteTeteNoire: { w: 2, summer: true, rep: [2, 3], gap: [3, 7], vol: 0.055, make() {  // babil grinçant puis notes flûtées et fortes
    const n = seq(int(10, 16), () => { const f = rnd(2800, 5600); return [rnd(0.03, 0.06), 0.015, [f, f * rnd(0.7, 1.35)], 0.4]; });
    return { harm: [1, 0.1], n: seq(int(5, 8), () => { const f = pick([2000, 2300, 2700, 3100]); return [rnd(0.09, 0.18), 0.03, [f, f * rnd(0.85, 1.25)]]; }, endOf(n) + 0.03, n) };
  } },
  griveMusicienne: { w: 2, rep: [2, 3], gap: [1.5, 3.5], vol: 0.06, make() {   // chaque motif est répété 2 à 4 fois
    const n = [];
    for (let g = 0, t = 0; g < int(2, 4); g++) {
      const m = Array.from({ length: int(2, 3) }, () => { const f = rnd(2000, 4200); return [rnd(0.07, 0.16), 0.03, [f, f * rnd(0.75, 1.35)]]; });
      for (let r = int(2, 4); r > 0; r--) { seq(m.length, (k) => m[k], t, n); t = endOf(n) + 0.12; }
      t += 0.35;
    }
    return { harm: [1, 0.1], n };
  } },
  alouette: { w: 2, summer: true, rep: [1, 2], gap: [1, 3], vol: 0.035, make() {    // grisolle : ruban continu de plusieurs secondes
    const n = [];
    for (let t = 0; t < rnd(4, 7);) {
      const f = rnd(2900, 5400), q = rnd(0.75, 1.3);
      seq(int(3, 9), () => [rnd(0.035, 0.055), 0.02, [f, f * q], rnd(0.6, 1)], t, n); t = endOf(n) + 0.025;
    }
    return { n };
  } },
  chardonneret: { w: 2, rep: [2, 4], gap: [2, 5], vol: 0.045, make() {       // tintement liquide « stiglit-stiglit »
    const n = [];
    for (let g = 0, t = 0; g < int(3, 6); g++) { const f = rnd(4000, 5600); seq(3, (k) => [0.04, 0.025, [f * [1, 1.3, 0.85][k], f * [1.25, 0.95, 1.1][k]]], t, n); t = endOf(n) + rnd(0.05, 0.12); }
    return { n };
  } },
  moineau: { w: 2, alt: [0, 1300], rep: [3, 7], gap: [0.35, 1.3], vol: 0.05, make() {  // « tchip, tchirp »
    const f = rnd(3000, 3900);
    return { harm: [1, 0.3, 0.12], n: seq(int(1, 2), () => [rnd(0.07, 0.12), 0.09, [f * 0.8, f * 1.25, f * 0.85]]) };
  } },
  sittelle: { w: 1, rep: [1, 3], gap: [3, 6], vol: 0.055, make() {           // sifflets montants, clairs et réguliers
    const f = rnd(2100, 2600);
    return { harm: [1, 0.15], n: seq(int(5, 10), () => [0.13, 0.06, [f, f * 1.35]]) };
  } },
  bruantJaune: { w: 1, rep: [2, 3], gap: [4, 8], vol: 0.05, make() {         // notes pressées puis une longue finale
    const f = rnd(4600, 5300), n = seq(int(7, 10), (k) => [0.06, 0.04, [f, f * 1.12], 0.45 + 0.06 * k]);
    const t = endOf(n) + 0.05; n.push({ t, d: 0.13, f: [f * 1.25, f * 1.22], a: 0.7 }, { t: t + 0.17, d: 0.55, f: [f * 0.94, f * 0.9], a: 0.9 });
    return { n };
  } },
  hirondelle: { w: 2, summer: true, rep: [1, 3], gap: [1.5, 4], vol: 0.04, make() {   // gazouillis bavard, crécelle à la fin
    const n = seq(int(12, 24), () => { const f = rnd(2800, 6000); return [rnd(0.03, 0.07), rnd(0.01, 0.04), [f, f * rnd(0.7, 1.4)], rnd(0.5, 1)]; });
    return { harm: [1, 0.2], n: seq(12, () => [0.016, 0.018, [3200, 2700], 0.7], endOf(n) + 0.03, n) };
  } },
  // --- voix plus graves ou plus lointaines ---
  coucou: { w: 2, summer: true, rep: [1, 2], gap: [4, 8], vol: 0.07, make() {
    const f = rnd(610, 690);
    return { harm: [1, 0.08], n: seq(2 * int(3, 8), (k) => k % 2 ? [0.26, 0.72, [f * 0.81, f * 0.79], 0.9] : [0.16, 0.13, [f * 1.03, f]]) };
  } },
  tourterelle: { w: 2, alt: [0, 1000], rep: [1, 2], gap: [2, 5], vol: 0.075, make() {  // « hou-HOUUU-hou »
    const f = rnd(480, 560), n = [];
    for (let k = 0, t = 0; k < int(2, 5); k++, t += 2.0) n.push({ t, d: 0.26, f: [f * 0.92, f * 0.96], a: 0.7 }, { t: t + 0.34, d: 0.62, f: [f * 0.98, f * 1.1, f], a: 1 }, { t: t + 1.1, d: 0.28, f: [f * 0.93, f * 0.88], a: 0.65 });
    return { harm: [1, 0.15, 0.05], n };
  } },
  pigeonRamier: { w: 1, rep: [1, 2], gap: [4, 8], vol: 0.075, make() {       // cinq roucoulements « rou-ROU-rou, rou-rou »
    const f = rnd(420, 480), n = [];
    for (let g = 0, t = 0; g < int(2, 3); g++, t += 0.35) for (const [d, q, a] of [[0.2, 0.95, 0.7], [0.48, 1.08, 1], [0.38, 1, 0.8], [0.2, 0.95, 0.7], [0.24, 0.97, 0.7]]) { n.push({ t, d, f: [f * q * 0.97, f * q], a }); t += d + 0.09; }
    return { harm: [1, 0.3, 0.1], rasp: [24, 0.03], n };
  } },
  huppe: { w: 1, summer: true, alt: [0, 1300], rep: [2, 5], gap: [1.8, 4], vol: 0.07, make() {   // « houp-houp-houp »
    const f = rnd(500, 570);
    return { harm: [1, 0.1], n: seq(int(2, 4), () => [0.12, 0.1, [f * 1.05, f * 0.95]]) };
  } },
  loriot: { w: 1, summer: true, alt: [0, 900], rep: [2, 3], gap: [3, 7], vol: 0.065, make() {   // « didelio » flûté
    const f = rnd(1450, 1750);
    return { harm: [1, 0.2, 0.05], n: [{ t: 0, d: 0.12, f: [f, f * 1.25], a: 0.8 }, { t: 0.14, d: 0.13, f: [f * 1.35, f * 0.95], a: 0.9 }, { t: 0.29, d: 0.2, f: [f * 1.05, f * 1.5], a: 1 }, { t: 0.5, d: 0.3, f: [f * 1.35, f * 0.8], a: 1 }] };
  } },
  picVert: { w: 2, rep: [1, 2], gap: [5, 10], vol: 0.055, make() {           // long rire qui descend un peu
    const f = rnd(1750, 2050), m = int(9, 16);
    return { harm: [1, 0.35, 0.15], n: seq(m, (k) => [0.075, 0.065, [f * (0.85 - 0.12 * k / m), f * (1.12 - 0.16 * k / m), f * (0.9 - 0.14 * k / m)], 1 - 0.4 * k / m]) };
  } },
  picEpeiche: { w: 1, rep: [1, 3], gap: [4, 9], vol: 0.4, make() {          // tambourinage sur un tronc creux
    const m = int(10, 16);
    return { noise: [rnd(900, 1400), 4], n: seq(m, (k) => [0.018, 0.03, [1000, 1000], 1 - 0.75 * k / m]) };
  } },
  corneille: { w: 1, rep: [1, 2], gap: [3, 7], vol: 0.09, make() {          // « crôa » rauque, deux à quatre fois
    const f = rnd(480, 560);
    return { harm: [0.5, 0.8, 1, 0.8, 0.6, 0.4, 0.3], rasp: [75, 0.16], n: seq(int(2, 4), () => [rnd(0.24, 0.34), rnd(0.2, 0.32), [f * 0.9, f * 1.08, f * 0.85]]) };
  } },
  pie: { w: 1, alt: [0, 1300], rep: [1, 3], gap: [2, 5], vol: 0.055, make() {      // crécelle « tcha-tcha-tcha »
    const f = rnd(1300, 1600);
    return { harm: [0.8, 1, 0.7, 0.5, 0.3], rasp: [110, 0.2], n: seq(int(5, 11), () => [0.06, 0.045, [f * 1.1, f * 0.9], rnd(0.8, 1)]) };
  } },
  geai: { w: 1, rep: [1, 2], gap: [2, 5], vol: 0.055, make() {              // cri d'alarme éraillé
    const f = rnd(1250, 1500);
    return { harm: [0.7, 1, 0.8, 0.6, 0.4], rasp: [140, 0.3], n: seq(int(1, 3), () => [rnd(0.35, 0.5), 0.18, [f * 1.1, f, f * 0.85]]) };
  } },
  // --- montagne ---
  chocard: { w: 5, alt: [1300, 9000], rep: [2, 5], gap: [0.8, 3], vol: 0.055, make() {   // chocard à bec jaune, sifflets roulés des cols
    if (R() < 0.5) { const f = rnd(2700, 3300); return { harm: [1, 0.25], rasp: [38, 0.07], n: [{ t: 0, d: rnd(0.3, 0.45), f: [f * 1.1, f, f * 0.95], a: 1 }] }; }
    return { harm: [1, 0.3], n: [{ t: 0, d: 0.32, f: [3700, 3300, 1900], a: 1 }] };
  } },
  rougequeueNoir: { w: 3, summer: true, alt: [700, 9000], rep: [2, 4], gap: [2.5, 5], vol: 0.045, make() {  // notes pressées, froissement, finale
    const f = rnd(3900, 4600), n = seq(int(5, 8), () => [0.05, 0.04, [f * 1.1, f * 0.9]]);
    const t = endOf(n) + 0.35; seq(18, () => { const q = rnd(3000, 7000); return [0.014, 0.006, [q, q * 0.8], 0.4]; }, t, n);
    return { n: seq(int(4, 6), () => [0.055, 0.03, [f * 0.85, f * 1.2]], endOf(n) + 0.05, n) };
  } },
  // --- nuit ---
  hulotte: { w: 4, when: 'night', rep: [1, 2], gap: [6, 12], vol: 0.075, make() {      // « houuu… hou, hou-ou-ou-ouuu » tremblé
    const f = rnd(740, 830), n = [{ t: 0, d: 0.75, f: [f * 0.97, f * 1.04, f * 0.95], a: 1 }, { t: 2.3, d: 0.12, f: [f * 0.92, f * 0.92], a: 0.5 }];
    seq(9, (k) => [0.075, 0.025, [f * 0.98, f * 1.02], 0.5 + 0.04 * k], 2.6, n);
    n.push({ t: endOf(n) + 0.02, d: 0.65, f: [f * 1.03, f * 1.02, f * 0.92], a: 1 });
    return { harm: [1, 0.06, 0.05], n };
  } },
  grandDuc: { w: 2, when: 'night', rep: [2, 4], gap: [5, 9], vol: 0.09, make() {      // « OU-hou » grave et bref
    const f = rnd(340, 400);
    return { harm: [1, 0.3, 0.12, 0.05], n: [{ t: 0, d: 0.36, f: [f * 0.96, f * 1.08, f], a: 1 }, { t: 0.4, d: 0.24, f: [f * 0.88, f * 0.82], a: 0.5 }] };
  } },
  effraie: { w: 1, when: 'night', alt: [0, 1000], rep: [1, 2], gap: [6, 12], vol: 0.12, make() {   // chouette effraie : long souffle strident
    return { noise: [rnd(2600, 3200), 3], n: [{ t: 0, d: rnd(0.9, 1.4), f: [1, 1], a: 1 }] };
  } },
  cheveche: { w: 2, when: 'night', alt: [0, 1000], rep: [2, 4], gap: [2, 5], vol: 0.06, make() {   // chevêche : « kiou » montant
    const f = rnd(950, 1100);
    return { harm: [1, 0.3, 0.12], n: [{ t: 0, d: 0.38, f: [f * 0.85, f, f * 1.6], a: 1 }] };
  } },
  petitDuc: { w: 3, when: 'night', summer: true, alt: [0, 1000], rep: [5, 9], gap: [2.3, 2.7], vol: 0.055, same: true, make() {  // « tiou » régulier des nuits du Midi
    const f = rnd(1280, 1400);
    return { n: [{ t: 0, d: 0.24, f: [f * 1.05, f, f * 0.96], a: 1 }] };
  } },
  rossignol: { w: 3, when: 'night', summer: true, alt: [0, 1000], rep: [3, 5], gap: [1.5, 3.5], vol: 0.06, make() {  // « piou-piou-piou » qui enfle, puis trille sonore
    const f = rnd(2100, 2900), m = int(4, 8), n = seq(m, (k) => [0.2, 0.08, [f * 1.15, f], 0.25 + 0.6 * k / m]), g = rnd(1700, 3800);
    return { harm: [1, 0.1], n: seq(int(8, 16), () => [0.04, 0.03, [g * 1.25, g * 0.8]], endOf(n) + 0.06, n) };
  } },
};

// jour / nuit d'après la lumière du décor (NIGHT : 0 plein jour, 1 nuit noire). Entre les deux, au crépuscule, plus personne ne commence à chanter.
export const awake = (id, night) => BIRDS[id].when === 'night' ? night >= 0.6 : night <= 0.4;

// choix de l'espèce : seulement celles qui conviennent (jour/nuit, saison, altitude), et jamais une des dernières entendues
export class BirdPicker {
  constructor() { this.last = []; }
  list({ night = 0, winter = 0, alt = 200 } = {}) {
    return Object.keys(BIRDS).filter((k) => { const b = BIRDS[k]; return awake(k, night) && !(b.summer && winter > 0.4) && (!b.alt || (alt >= b.alt[0] && alt <= b.alt[1])); });
  }
  next(env) {
    const all = this.list(env); if (!all.length) return null;
    const keep = Math.min(6, Math.floor(all.length / 2));
    const recent = keep ? this.last.slice(-keep) : [], ok = all.filter((k) => !recent.includes(k));
    let x = R() * ok.reduce((s, k) => s + BIRDS[k].w, 0), id = ok[ok.length - 1];
    for (const k of ok) if ((x -= BIRDS[k].w) < 0) { id = k; break; }
    this.last.push(id); if (this.last.length > 12) this.last.shift();
    return id;
  }
}

// joue une phrase à l'instant t0 vers la sortie out ; far (0..1) = éloignement. Un seul oscillateur par phrase, donc très léger.
export function playPhrase(ctx, out, p, t0, vol, far = 0, noiseBuf = null) {
  if (!p.n.length) return 0;
  const len = endOf(p.n), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 11000 - 6500 * far; g.gain.value = 0;
  let src;
  if (p.noise) {
    src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = p.noise[0]; bp.Q.value = p.noise[1];
    src.connect(bp).connect(g);
  } else {
    src = ctx.createOscillator();
    if (p.harm) { const re = new Float32Array(p.harm.length + 1), im = new Float32Array([0, ...p.harm]); src.setPeriodicWave(ctx.createPeriodicWave(re, im)); }
    src.connect(g);
    if (p.rasp) {   // voix éraillée ou roulée : fréquence qui tremble vite
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.type = 'triangle'; l.frequency.value = p.rasp[0]; lg.gain.value = 1200 * p.rasp[1];   // en centièmes de demi-ton
      l.connect(lg).connect(src.detune); l.start(t0); l.stop(t0 + len + 0.1);
    }
  }
  g.connect(lp).connect(out);
  const lev = vol * (1 - 0.65 * far);
  for (const { t, d, f, a } of p.n) {
    const s = t0 + t, att = Math.min(0.03, d * 0.25), rel = Math.min(0.12, d * 0.5);
    if (src.frequency) { src.frequency.setValueAtTime(f[0], s); for (let i = 1; i < f.length; i++) src.frequency.exponentialRampToValueAtTime(f[i], s + d * i / (f.length - 1)); }
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(lev * a, s + att); g.gain.setValueAtTime(lev * a, s + d - rel); g.gain.linearRampToValueAtTime(0, s + d);
  }
  src.start(t0); src.stop(t0 + len + 0.1);
  return len;
}
