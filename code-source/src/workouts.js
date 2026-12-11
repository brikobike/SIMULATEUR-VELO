// Test FTP et entraînements ciblés. Une séance = liste d'étapes :
//   { d: durée (s), p: % FTP (ou p0 → p1 en rampe), label, free: true si effort libre (pas d'ERG) }
// Le home-trainer reçoit la puissance cible en mode ERG ; dans une étape « libre », il revient
// en mode simulation (route plate) et c'est vous qui gérez l'effort.

const W = (min) => min * 60;
const warm = (min = 10) => [{ d: W(min), p0: 0.45, p1: 0.7, label: 'Échauffement' }];
const cool = (min = 5) => [{ d: W(min), p0: 0.6, p1: 0.45, label: 'Retour au calme' }];
const reps = (n, on, off) => { const r = []; for (let i = 1; i <= n; i++) { r.push({ ...on, label: `${on.label} ${i}/${n}` }); if (i < n || off.last) r.push({ ...off }); } return r; };

export const FTP_TEST = {
  id: 'ftp', name: 'Test FTP (20 min)', test: true,
  desc: "5 min d'échauffement, 20 min à fond (le plus régulier possible), 5 min de récupération. FTP = 95 % de votre puissance moyenne sur les 20 min.",
  steps: [
    { d: W(4), p0: 0.5, p1: 0.75, label: 'Échauffement' },
    { d: W(1), p: 0.95, label: 'Échauffement : mise en route' },
    { d: W(20), free: true, test: true, label: 'Test : 20 min à fond' },
    { d: W(5), p0: 0.55, p1: 0.4, label: 'Récupération' },
  ],
};

export const WORKOUTS = [
  FTP_TEST,
  { id: 'recup', name: 'Récupération active (30 min)', desc: 'Pédalage très facile pour récupérer (zone 1).',
    steps: [{ d: W(5), p0: 0.4, p1: 0.5, label: 'Mise en route' }, { d: W(22), p: 0.5, label: 'Récupération' }, { d: W(3), p: 0.4, label: 'Fin' }] },
  { id: 'endu', name: 'Endurance (1 h)', desc: 'Fond, zone 2 : la base de tout entraînement.',
    steps: [...warm(10), { d: W(45), p: 0.65, label: 'Endurance' }, ...cool(5)] },
  { id: 'tempo', name: 'Tempo 3 × 12 min (1 h)', desc: 'Rythme soutenu mais confortable (zone 3).',
    steps: [...warm(10), ...reps(3, { d: W(12), p: 0.8, label: 'Tempo' }, { d: W(4), p: 0.55, label: 'Récup' }), ...cool(6)] },
  { id: 'sweet', name: 'Sweet spot 3 × 10 min (55 min)', desc: 'Juste sous le seuil (88-93 %) : le meilleur rapport efficacité / fatigue.',
    steps: [...warm(10), ...reps(3, { d: W(10), p: 0.9, label: 'Sweet spot' }, { d: W(5), p: 0.55, label: 'Récup' }), ...cool(5)] },
  { id: 'seuil', name: 'Seuil 2 × 15 min (55 min)', desc: 'À votre FTP : améliore la puissance tenue sur une longue montée.',
    steps: [...warm(10), ...reps(2, { d: W(15), p: 1.0, label: 'Seuil' }, { d: W(5), p: 0.5, label: 'Récup' }), ...cool(10)] },
  { id: 'over', name: 'Over-under 3 × 9 min (50 min)', desc: 'Alternance 2 min à 95 % / 1 min à 108 % : apprend à encaisser les relances au seuil.',
    steps: [...warm(10), ...[1, 2, 3].flatMap(n => [
      { d: W(2), p: 0.95, label: `Under ${n}/3` }, { d: W(1), p: 1.08, label: `Over ${n}/3` },
      { d: W(2), p: 0.95, label: `Under ${n}/3` }, { d: W(1), p: 1.08, label: `Over ${n}/3` },
      { d: W(2), p: 0.95, label: `Under ${n}/3` }, { d: W(1), p: 1.08, label: `Over ${n}/3` },
      ...(n < 3 ? [{ d: W(4), p: 0.5, label: 'Récup' }] : [])]), ...cool(5)] },
  { id: 'vo2', name: 'VO2max 5 × 3 min (45 min)', desc: 'Efforts durs (115-120 %) : augmente votre plafond aérobie.',
    steps: [...warm(10), ...reps(5, { d: W(3), p: 1.18, label: 'VO2max' }, { d: W(3), p: 0.5, label: 'Récup' }), ...cool(8)] },
  { id: 'anaer', name: 'Explosivité 8 × 30 s (35 min)', desc: 'Courtes accélérations à 150 % : relances et sprints.',
    steps: [...warm(10), ...reps(8, { d: 30, p: 1.5, label: 'Sprint' }, { d: 90, p: 0.5, label: 'Récup' }), ...cool(5)] },
];

export const ZONES = [
  { max: 0.555, name: 'Z1 récupération', color: '#8a96a0' },
  { max: 0.755, name: 'Z2 endurance', color: '#3d8fd1' },
  { max: 0.905, name: 'Z3 tempo', color: '#4caf50' },
  { max: 1.055, name: 'Z4 seuil', color: '#f2c230' },
  { max: 1.205, name: 'Z5 VO2max', color: '#ee8a35' },
  { max: 99, name: 'Z6 anaérobie', color: '#d94436' },
];
export const zoneOf = (pct) => ZONES.find(z => pct < z.max) || ZONES[ZONES.length - 1];

export const totalDur = (w) => w.steps.reduce((a, s) => a + s.d, 0);
export const stepPct = (s, f) => s.free ? null : (s.p != null ? s.p : s.p0 + (s.p1 - s.p0) * f);

// Déroulement d'une séance
export class WorkoutRun {
  constructor(w, ftp) {
    this.w = w; this.ftp = ftp; this.t = 0; this.i = 0; this.done = false;
    this.total = totalDur(w); this.starts = []; let a = 0; for (const s of w.steps) { this.starts.push(a); a += s.d; }
    this.testSum = 0; this.testN = 0; this.result = null;
  }
  get step() { return this.w.steps[this.i]; }
  get inStep() { return this.t - this.starts[this.i]; }
  get left() { return this.step.d - this.inStep; }
  target() {                                    // watts visés, ou null (effort libre)
    if (this.done) return null;
    const pct = stepPct(this.step, this.inStep / this.step.d);
    return pct == null ? null : Math.round(pct * this.ftp);
  }
  // avance le temps ; renvoie 'step' au changement d'étape, 'done' à la fin
  tick(dt, power) {
    if (this.done) return null;
    this.t += dt;
    if (this.step.test) { this.testSum += power * dt; this.testN += dt; }
    let ev = null;
    while (!this.done && this.t >= this.starts[this.i] + this.step.d) {
      if (this.step.test && this.testN > 60) {
        const avg = this.testSum / this.testN;
        this.result = { avg: Math.round(avg), ftp: Math.round(avg * 0.95), dur: Math.round(this.testN) };
        ev = 'test';
      }
      if (this.i >= this.w.steps.length - 1) { this.done = true; return ev || 'done'; }
      this.i++; ev = ev || 'step';
    }
    return ev;
  }
  skip() { if (!this.done) { this.t = this.starts[this.i] + this.step.d - 0.001; } }
  testAvg() { return this.testN > 0 ? Math.round(this.testSum / this.testN) : 0; }
}
