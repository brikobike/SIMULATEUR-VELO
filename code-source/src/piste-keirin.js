// Keirin (demande de Patrick, 2026-12-23), d'après le règlement UCI : 6 tours de 250 m, départ derrière le derny dans un ordre tiré au sort,
// derny de 30 à 50 km/h qui s'écarte à la ligne de poursuite à 3 tours de l'arrivée, puis sprint. Sans affichage, testable avec node.
// Écart voulu avec le règlement : dépasser le derny n'est pas éliminatoire, le jeu en empêche simplement.
export const TOURS = 6, DIST = 1500;
// t = 200 m lancé officiel (voir piste-champions.js) ; estime : pas de temps relevé, valeur choisie pour le jeu
export const PELOTONS = {
  h: [{ nom: 'Harrie Lavreysen', t: 9.088 }, { nom: 'Matthew Richardson', t: 8.857 }, { nom: 'Tom Derache', t: 9.366 }, { nom: 'François Pervis', t: 9.347 }, { nom: 'Jeffrey Hoogland', t: 9.3, estime: 1 }],
  f: [{ nom: 'Mathilde Gros', t: 10.173, f: 1 }, { nom: 'Emma Finucane', t: 9.759, f: 1 }, { nom: 'Lea Friedrich', t: 10.029, f: 1 }, { nom: 'Yuan Liying', t: 9.776, f: 1 }, { nom: 'Hetty van de Wouw', t: 10.1, f: 1, estime: 1 }],
};
// k = part de leur vitesse de 200 m lancé tenue au sprint ; v0, v1 = vitesses du derny
export const NIVEAUX = {
  decouverte: { nom: 'Découverte (derny à 40 km/h)', k: 0.57, v0: 25, v1: 40 },
  confirme: { nom: 'Confirmé (derny à 45 km/h)', k: 0.7, v0: 30, v1: 45 },
  champions: { nom: 'Champions (derny à 50 km/h)', k: 0.92, v0: 30, v1: 50 },
};
const G = 9.81, BAS = 0.45, COL = 0.8, ROUE = 2.3;   // hauteur du couloir des sprinteurs, écart latéral d'un autre couloir, écart entre deux coureurs qui se suivent
const borne = (a, b, x) => Math.max(a, Math.min(b, x));

export class Keirin {
  constructor(an, phys, { champ = 'h', niveau = 'confirme', hasard = Math.random } = {}) {
    this.an = an; this.phys = phys; this.n = NIVEAUX[niveau] || NIVEAUX.confirme; this.t = 0; this.moi = { moi: true, D: 0, v: 0, d: BAS }; this.rang = null; this.arrives = [];
    const l = [...PELOTONS[champ === 'f' ? 'f' : 'h'].map(c => ({ ...c })), { moi: true }];
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(hasard() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    this.sortie = DIST - 3 * an.L - an.arrivee;   // ligne de poursuite de la ligne droite d'arrivée, à 3 tours de la fin
    this.derny = { D: 0, v: 0, d: BAS, la: true, derny: true };
    this.bots = []; l.forEach((c, i) => {
      const D = -3 - i * ROUE; if (c.moi) { this.place0 = i + 1; phys.raz(an.arrivee + D); phys.D = D; phys.d = phys.cible = BAS; return; }
      const vmax = 200 / c.t * this.n.k * (0.965 + hasard() * 0.06);
      this.bots.push({ ...c, D, v: 0, d: BAS, but: BAS, vmax, attaque: 620 - hasard() * 400, effort: 0, phi: 0, fini: null });
    });
  }
  corps() { const p = this.phys; Object.assign(this.moi, { D: p.D, v: p.vr, d: p.d }); return this.derny.la ? [this.derny, this.moi, ...this.bots] : [this.moi, ...this.bots]; }
  devant(q, tous, d = q.d, marge = 0.6) { let r = null; for (const o of tous) if (o !== q && o.D > q.D + 0.05 && Math.abs(o.d - d) < marge && (!r || o.D < r.D)) r = o; return r; }
  libre(q, tous, d, av, ar) { return !tous.some(o => o !== q && Math.abs(o.d - d) < 0.65 && o.D - q.D < av && q.D - o.D < ar); }
  // avant la physique du joueur : l'abri derrière une roue (l'air freine beaucoup moins)
  abri() {
    const p = this.phys, t = this.corps(), f = this.devant(this.moi, t, p.d, 0.7), e = f ? f.D - p.D : 99;
    return e < 7 ? 1 - (f.derny ? 0.45 : 0.36) * borne(0, 1, (7 - e) / 4.5) : 1;
  }
  pas(dt) {
    const ev = [], an = this.an, p = this.phys, dn = this.derny; this.t += dt;
    // derny
    if (dn.la) {
      const v0 = this.n.v0 / 3.6, v1 = this.n.v1 / 3.6, u = borne(0, 1, (dn.D - 80) / (this.sortie - 130)), but = v0 + (v1 - v0) * u;
      dn.v += borne(-1, 0.9, (but - dn.v) * 2) * dt; dn.D += dn.v * dt;
      if (dn.D >= this.sortie) { dn.la = false; ev.push({ type: 'derny' }); }
    } else if (dn.d > -5) { dn.d -= 1.6 * dt; dn.v = Math.max(6, dn.v - 1.5 * dt); dn.D += dn.v * dt; }
    let tous = this.corps(); const tete = Math.max(...tous.filter(o => !o.derny).map(o => o.D));
    // le joueur ne traverse personne et ne dépasse pas le derny
    { const f = this.devant(this.moi, tous, p.d, 0.55), lim = Math.min(f ? f.D - 2 : Infinity, dn.la ? dn.D - 2.2 : Infinity), fv = f && f.D - 2 <= lim ? f.v : dn.v; this.bloque = 0;
      if (p.D > lim) { const x = Math.min(p.D - lim, 3 * dt + Math.max(0, p.vr - fv) * dt); p.D -= x; p.s -= x; if (p.vr > fv) { p.v *= fv / p.vr; p.vr = fv; } this.bloque = dn.la && lim === dn.D - 2.2 ? 2 : 1; } }
    tous = this.corps();
    for (const b of [...this.bots].sort((x, y) => y.D - x.D)) {
      const reste = DIST - b.D, f = this.devant(b, tous), e = f ? f.D - b.D : 99;
      let veut;
      if (b.fini) veut = 9;
      else if (dn.la) {   // derrière le derny : chacun suit la roue de devant ; si le joueur laisse un trou, on le passe
        const trou = f?.moi && (() => { const g = this.devant(f, tous); return g ? g.D - f.D : 0; })() > 7;
        b.att = trou ? (b.att || 0) + dt : 0; if (b.att > 1.5) b.but = BAS + COL * 1.3;
        const g = this.devant(b, tous, BAS); if (b.but > BAS && this.libre(b, tous, BAS, 1.9, 1.9)) b.but = BAS;
        const h = b.but > BAS ? g?.moi ? this.devant(g, tous) || dn : g : f; veut = h ? Math.min(dn.v + 4, h.v + ((h.D - b.D) - ROUE) * 0.7) : dn.v + 2;
        if (b.D > dn.D - 2.4) veut = Math.min(veut, dn.v - 0.5);
      } else {
        const lance = reste < b.attaque; if (lance) b.effort += dt;
        const vm = b.vmax * (1 - 0.006 * Math.max(0, b.effort - 14)) * (e < 4 ? 1.02 : 1), croisiere = this.n.v1 / 3.6 + (b.vmax * 0.9 - this.n.v1 / 3.6) * borne(0, 1, 1 - reste / 900);
        veut = lance ? vm : Math.max(croisiere, tete - b.D > 8 ? vm * 0.95 : 0);
        const gene = f && e < ROUE + 0.5 + Math.max(0, b.v - f.v) * 1.3 && veut > f.v + 0.15;
        if (gene && lance) { const h = b.but + COL; if (h < 3.6 && this.libre(b, tous, h, 2.6, 1.9)) b.but = h; }
        else if (b.but > BAS && Math.abs(b.d - b.but) < 0.1) { const h = Math.max(BAS, b.but - COL); if (this.libre(b, tous, h, 2.6, 2.4)) b.but = h; }
        if (f && e < ROUE + 1.5) veut = Math.min(veut, f.v + (e - ROUE) * 1.1);
      }
      { const o = tous.find(o => o !== b && !o.derny && Math.abs(o.D - b.D) < 1.7 && Math.abs(o.d - b.d) < 0.55 && (o.moi || o.d < b.d)); if (o) b.but = Math.max(b.but, o.d + COL); }   // au coude à coude : il s'écarte
      b.v = Math.max(0, b.v + borne(-3, b.v < 8 ? 1.5 : 1.0, (veut - b.v) * 2.5) * dt);
      b.d += borne(-1.1, 1.1, (b.but - b.d) * 2) * dt; b.D += b.v * dt / (1 + an.courbure(an.arrivee + b.D) * Math.max(0, b.d - 0.2) * 0.8);
      const g = this.devant(b, tous, b.d, 0.5); if (g && g.D - b.D < 2) b.D = Math.max(b.D - 3 * dt, g.D - 2);
      b.phi = Math.atan(b.v * b.v * an.courbure(an.arrivee + b.D) / G);
      if (!b.fini && b.D >= DIST) { b.fini = this.t; this.arrives.push(b); }
    }
    if (this.rang == null && p.D >= DIST) { this.rang = this.arrives.length + 1; this.arrives.push(this.moi); ev.push({ type: 'arrivee', rang: this.rang }); }
    return ev;
  }
  get place() { return this.rang ?? 1 + this.bots.filter(b => b.D > this.phys.D).length; }
  get classement() { return [...this.arrives, ...[this.moi, ...this.bots].filter(o => !this.arrives.includes(o)).sort((a, b) => b.D - a.D)]; }
}
