// Vitesses virtuelles : la chaîne reste sur un pignon du home-trainer, l'appli choisit le rapport.
// Vitesse = cadence × développement ; le home-trainer (mode ERG) impose la puissance qu'il faut à cette vitesse.
export const WHEEL = 2.105;   // circonférence d'une roue 700×28 (m)
// pignon unique : 24 rapports réguliers (de très facile à très dur), de 0,75 à 4,75
export const COG = Array.from({ length: 24 }, (_, k) => Math.round(0.75 * Math.pow(4.75 / 0.75, k / 23) * 100) / 100);
export const FRONTS = { '50/34': [34, 50], '52/36': [36, 52], '53/39': [39, 53], '48/35': [35, 48], '46/30': [30, 46], '40': [40], '42': [42] };
export const CASSETTES = {
  '11-28': [11, 12, 13, 14, 15, 16, 17, 19, 21, 23, 25, 28], '11-30': [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30],
  '11-32': [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 28, 32], '11-34': [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
  '10-33': [10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 33], '10-36': [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36],
  '10-44': [10, 11, 13, 15, 17, 19, 21, 24, 28, 32, 38, 44], '10-52': [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 52],
};
export class VGear {
  constructor() { this.mode = 'off'; this.front = '50/34'; this.cass = '11-30'; this.cog = 11; this.fi = 1; this.ri = 6; }
  get F() { return FRONTS[this.front] || FRONTS['50/34']; }
  get C() { return CASSETTES[this.cass] || CASSETTES['11-30']; }
  clamp() { this.fi = Math.max(0, Math.min(this.F.length - 1, this.fi)); this.ri = Math.max(0, Math.min(this.C.length - 1, this.ri)); this.cog = Math.max(0, Math.min(COG.length - 1, this.cog)); }
  // pignons rangés du plus grand (facile) au plus petit (dur) : ri croissant = plus dur
  ratio() { this.clamp(); if (this.mode === 'cog') return COG[this.cog]; const C = this.C; return this.F[this.fi] / C[C.length - 1 - this.ri]; }
  dev() { return this.ratio() * WHEEL; }
  label(fmt, t) {
    this.clamp();
    if (this.mode === 'cog') return t('rapport {g}/{n} · {d} m', { g: this.cog + 1, n: COG.length, d: fmt(this.dev(), 1) });
    const C = this.C; return `${this.F[this.fi]}×${C[C.length - 1 - this.ri]} · ${fmt(this.dev(), 1)} m`;
  }
  // le rapport seul, pour le bandeau de données : « 6/12 » ou « 50×17 »
  court() { return this.label((v) => v, (s, o) => `${o.g}/${o.n} ·`).split(' ·')[0]; }
  // rapport le plus proche de r
  caler(r) {
    const pres = (l) => l.reduce((b, x, i) => Math.abs(Math.log(x / r)) < Math.abs(Math.log(l[b] / r)) ? i : b, 0);
    if (this.mode === 'cog') { this.cog = pres(COG); return; }
    const C = this.C, tout = this.F.flatMap((f, fi) => C.map((c, k) => [f / c, fi, C.length - 1 - k])), m = tout[pres(tout.map(x => x[0]))]; this.fi = m[1]; this.ri = m[2];
  }
  // d = +1 plus dur, −1 plus facile ; front = changement de plateau
  shift(d, front = false) {
    if (this.mode === 'cog') this.cog += d;
    else if (front) this.fi += d;
    else this.ri += d;
    this.clamp();
  }
}
