// Vélodrome : forme de la piste, physique du cycliste sur l'anneau et chrono. Aucun lien avec l'affichage (testable avec node).
// Repère : x, z au sol, y vers le haut ; on tourne à gauche (sens réglementaire), s = distance sur la ligne noire depuis le
// milieu de la ligne droite d'arrivée, d = distance sur le bois depuis le bord intérieur (0 = bas de la piste).

// Une ligne par vélodrome. SQY : 250 × 8 m, rayon 23 m, 43,8° en virage et 13° en ligne droite = chiffres publiés
// (Yvelines Infos, Le Moniteur, UCPA). La longueur des raccords entre droites et virages (Lc) est déduite, pas publiée.
export const PISTES = [
  { id: 'sqy', nom: 'Vélodrome national de Saint-Quentin-en-Yvelines', lieu: 'Montigny-le-Bretonneux, France', L: 250, R: 23, largeur: 8,
    virage: 43.8, droite: 13, lat: 48.7881, lon: 2.0349 },
];

export const NOIRE = 0.20, ROUGE = 0.85;   // règlement UCI : ligne de mesure à 20 cm, ligne des sprinteurs à 85 cm
const G = 9.81, RAD = Math.PI / 180;
const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Anneau {
  constructor(p) {
    this.p = p; this.L = p.L; this.largeur = p.largeur; this.bleue = Math.max(2.45, p.largeur / 3);
    // deux lignes droites, deux virages de rayon constant, raccords progressifs (clothoïdes) de Lc mètres
    const Lc = this.Lc = 15; this.S = p.L / 2 - Lc - Math.PI * p.R;
    const N = this.N = 5000, h = p.L / N, X = this.X = new Float64Array(N + 1), Z = this.Z = new Float64Array(N + 1), A = this.A = new Float64Array(N + 1);
    for (let i = 0; i < N; i++) {
      const k = this.courbure((i + 0.5) * h), a = A[i] + k * h / 2;
      A[i + 1] = A[i] + k * h; X[i + 1] = X[i] + Math.sin(a) * h; Z[i + 1] = Z[i] + Math.cos(a) * h;
    }
    this.fermeture = Math.hypot(X[N], Z[N]);
    const cx = (X[0] + X[N / 2]) / 2, cz = (Z[0] + Z[N / 2]) / 2;
    for (let i = 0; i <= N; i++) { X[i] -= cx; Z[i] -= cz; }
    this.arrivee = Math.round((this.S / 2 - 6) * 10) / 10;            // vers la fin de la ligne droite
    this.ligne200 = (this.arrivee + p.L - 200) % p.L;                 // 200 m avant l'arrivée
    this.poursuite = [0, p.L / 2];                                    // milieu des deux lignes droites
  }
  // distance au milieu de la ligne droite la plus proche (0 à L/4)
  bord(s) { const m = this.L / 2; const u = ((s % m) + m) % m; return Math.min(u, m - u); }
  courbure(s) { const u = this.bord(s) - this.S / 2; return u <= 0 ? 0 : Math.min(1, u / this.Lc) / this.p.R; }
  inclinaison(s) { const u = this.bord(s), a = this.S / 2; return (this.p.droite + (this.p.virage - this.p.droite) * lisse(a - 8, a + 20, u)) * RAD; }
  // point de la piste ; dx, dz = sens de la marche, nx, nz = vers l'extérieur
  point(s, d = NOIRE, out = {}) {
    const f = (((s % this.L) + this.L) % this.L) / this.L * this.N, i = Math.min(this.N - 1, Math.floor(f)), u = f - i;
    const a = this.A[i] + (this.A[i + 1] - this.A[i]) * u, b = this.inclinaison(s), tx = Math.sin(a), tz = Math.cos(a);
    const e = d >= 0 ? (d - NOIRE) * Math.cos(b) : d - NOIRE * Math.cos(b);
    out.dx = tx; out.dz = tz; out.nx = -tz; out.nz = tx; out.b = b; out.cap = a; out.e = e;
    out.x = this.X[i] + (this.X[i + 1] - this.X[i]) * u - tz * e; out.z = this.Z[i] + (this.Z[i + 1] - this.Z[i]) * u + tx * e;
    out.y = d > 0 ? d * Math.sin(b) : 0;
    return out;
  }
}

// Cycliste sur la piste. Le centre de gravité penche vers l'intérieur dans les virages : il parcourt un cercle plus petit que
// les roues et descend un peu, d'où le léger coup d'accélérateur que les pistards sentent à chaque entrée de virage.
export const H_CG = 1.05;
export class CyclistePiste {
  constructor(an) { this.an = an; this.masse = 83.5; this.crr = 0.0025; this.cda = 0.24; this.rho = 1.15; this.eff = 0.98; this.abri = 1; this.raz(0); }
  raz(s) { this.s = s; this.D = 0; this.roule = 0; this.v = 0; this.vr = 0; this.d = this.cible = 0.35; this.vd = 0; this.phi = 0; this.z = null; this.glisse = false; }
  penche(v) { const k = this.an.courbure(this.s), kk = k / (1 + k * Math.max(0, this.d - NOIRE) * Math.cos(this.an.inclinaison(this.s))); return [Math.atan(v * v * kk / G), kk, k]; }
  pas(dt, puissance) {
    for (let n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n; n--;) this.petitPas(h, puissance);
  }
  petitPas(dt, puissance) {
    const m = this.masse;
    // trop lent pour tenir en haut du virage : on redescend vers la ligne noire
    this.glisse = this.vr < 7.5 && this.cible > 1 && this.an.inclinaison(this.s) > 25 * RAD;
    if (this.glisse) this.cible = 0.35;
    const but = this.cible, vmax = Math.min(1.5, this.vr * 0.13);
    const veut = Math.max(-vmax, Math.min(vmax, (but - this.d) * 1.6));
    this.vd += Math.max(-1.6 * dt, Math.min(1.6 * dt, veut - this.vd)); this.d = Math.max(0.12, Math.min(this.an.largeur - 0.4, this.d + this.vd * dt));
    let [phi, kk, k] = this.penche(this.v);
    const gn = Math.hypot(G, this.v * this.v * kk);
    // au démarrage la force sur la pédale est limitée (gros braquet)
    const F = Math.min(puissance * this.eff / Math.max(this.v, 0.4), 0.35 * m * G) - (this.v > 0.01 ? this.crr * m * gn : 0) - 0.5 * this.rho * this.cda * this.abri * this.v * this.v;
    let v2 = Math.max(0, this.v + F / (m * 1.02) * dt);
    this.vr = v2 / (1 - H_CG * Math.sin(phi) * kk);
    const ds = this.vr * dt / (1 + k * (this.d - NOIRE) * Math.cos(this.an.inclinaison(this.s)));
    this.s += ds; this.D += ds; this.roule += this.vr * dt;
    // énergie : monter dans la piste coûte de la vitesse, plonger en rend
    [phi] = this.penche(v2);
    const z = this.d * Math.sin(this.an.inclinaison(this.s)) + H_CG * Math.cos(phi);
    if (this.z != null) v2 = Math.sqrt(Math.max(0, v2 * v2 - 2 * G * (z - this.z)));
    this.z = z; this.v = v2; this.phi = phi;
  }
}

// ---------- épreuves ----------
// depart : 's' où l'on part ; elan : distance avant le chrono ; dist : distance chronométrée ; duree : épreuve au temps
export const EPREUVES = [
  { id: 'libre', nom: 'Entraînement libre', aide: 'Tu tournes autant que tu veux, chaque tour est chronométré.' },
  { id: '200', nom: '200 m lancé', aide: "Trois tours : tu prends ton élan, et le chrono ne compte que les 200 derniers mètres. Monte en haut de la piste puis plonge.", elan: 550, dist: 200, ligne: 'arrivee' },
  { id: 'km', nom: 'Kilomètre départ arrêté', aide: '4 tours à fond, départ arrêté.', dist: 1000, arrete: true },
  { id: 'poursuite', nom: 'Poursuite 4 km', aide: "16 tours, départ arrêté. Ton adversaire part en même temps de l'autre côté de la piste.", dist: 4000, arrete: true },
  { id: 'keirin', nom: 'Keirin', aide: "6 tours contre 5 adversaires. Reste à l'abri derrière le derny, il s'écarte à 3 tours de l'arrivée, puis c'est le sprint.", dist: 1500, arrete: true, ligne: 'arrivee' },
  { id: 'heure', nom: "L'heure", aide: 'La plus grande distance possible en 60 minutes.', duree: 3600, arrete: true },
];

export class Chrono {
  constructor(ep, L) { this.ep = ep; this.L = L; this.t = 0; this.t0 = ep.elan ? null : 0; this.D0 = ep.elan || 0; this.tours = []; this.dernier = 0; this.fini = null; this.prec = 0; }
  // D = distance sur la ligne noire depuis le départ ; heure du passage calculée entre deux images
  avance(dt, D) {
    if (this.fini) return [];
    const ev = [], a = this.prec, ta = this.t; this.t += dt; this.prec = D;
    const quand = (x) => ta + dt * (D > a ? (x - a) / (D - a) : 1);
    if (this.t0 == null && D >= this.D0) { this.t0 = quand(this.D0); this.dernier = this.t0; ev.push({ type: 'top' }); }
    if (this.t0 == null) { const k = Math.floor(D / this.L), k0 = Math.floor(a / this.L); if (k > k0) ev.push({ type: 'elan', reste: this.D0 + this.ep.dist - D }); return ev; }
    const fin = this.ep.dist ? this.D0 + this.ep.dist : Infinity;
    if (!this.ep.elan) for (let n = this.tours.length + 1; D >= n * this.L && n * this.L <= fin + 1e-6; n = this.tours.length + 1) {
      const t = quand(n * this.L); this.tours.push(t - this.dernier); this.dernier = t; ev.push({ type: 'tour', n, t: this.tours[n - 1] });
    }
    if (D >= fin) { this.fini = { temps: quand(fin) - this.t0, distance: this.ep.dist }; ev.push({ type: 'fin' }); }
    else if (this.ep.duree && this.t - this.t0 >= this.ep.duree) { this.fini = { temps: this.ep.duree, distance: D - this.D0 }; ev.push({ type: 'fin' }); }
    return ev;
  }
  get temps() { return this.fini ? this.fini.temps : this.t0 == null ? 0 : this.t - this.t0; }
  get tour() { return this.t - this.dernier; }
  get meilleur() { return this.tours.length ? Math.min(...this.tours) : null; }
}

// adversaire de la poursuite : départ arrêté puis allure régulière, pour finir la distance en T secondes
export function allure(dist, T, tau = 6) {
  const v = dist / (T - tau * (1 - Math.exp(-T / tau)));
  return (t) => t <= 0 ? 0 : v * (t - tau * (1 - Math.exp(-t / tau)));
}
export const vitesseMoyenne = (m, t) => t > 0 ? m / t * 3.6 : 0;
