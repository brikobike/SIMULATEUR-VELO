// 12.55 : bandeau de données en haut au centre (Patrick, 2026-12-26) : le temps dans l'onglet, trois grandes valeurs (celle du milieu sur
// fond jaune), quatre petites dessous. Chacun choisit la donnée de chaque place : un appui sur une place ouvre le choix.
// Remplace les compteurs de gauche et de droite quand il est choisi (Réglages > Affichage).
import { t } from './i18n.js';
import { zoneOf } from './workouts.js';

// dessins 24×24, au trait
const I = {
  vitesse: 'M4 17a9 9 0 1 1 16 0M12 14l4-5', watt: 'M13 2 5 14h6l-1 8 8-12h-6z', zone: 'M4 20v-5M10 20V11M16 20V7M22 20V3',
  tour: 'M12 5a7 7 0 1 1-6.6 4.7M5 4.5v5.4h5.2', coeur: 'M12 20.5 3.6 12a5 5 0 0 1 8.4-5.2A5 5 0 0 1 20.4 12z', pente: 'M3 19 21 7v12z',
  mont: 'M2 20 9 7l4 7 3-4 6 10z', route: 'M8 21 10 3M16 21 14 3M12 5v3M12 11v3M12 17v3', fin: 'M5 21V4h13l-3 4 3 4H5', monte: 'M12 20V5M6 11l6-6 6 6',
  temps: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', dent: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  vent: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3', feu: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 1 2 2 2 2 2 0-3 0-5 2-8',
};
const DASH = '–', moins = (v) => v == null;
// clé → [nom dans la liste, dessin, unité, valeur affichée (d = mesures du moment, f = mise en forme des nombres)]
export const DONNEES = {
  v: ['Vitesse', 'vitesse', 'km/h', (d, f) => f(d.v, 1)],
  vm: ['Vitesse moyenne', 'vitesse', 'km/h moy.', (d, f) => f(d.vm, 1)],
  p: ['Puissance', 'watt', 'W', (d, f) => f(d.p)],
  pm: ['Puissance moyenne', 'watt', 'W moy.', (d, f) => f(d.pm)],
  wkg: ['Puissance par kilo', 'watt', 'W/kg', (d, f) => f(d.p / d.kg, 1)],
  z: ['Zone de puissance', 'zone', 'zone', (d) => moins(d.ftp) || d.p < 1 ? DASH : zoneOf(d.p / d.ftp).name.slice(0, 2), (d) => moins(d.ftp) || d.p < 1 ? '' : zoneOf(d.p / d.ftp).color],
  ftp: ['Pourcentage de la FTP', 'zone', '% FTP', (d, f) => f(d.p / d.ftp * 100)],
  cad: ['Cadence', 'tour', 'tr/min', (d, f) => f(d.cad)],
  cadm: ['Cadence moyenne', 'tour', 'tr/min moy.', (d, f) => f(d.cadm)],
  fc: ['Cœur', 'coeur', 'bpm', (d, f) => f(d.fc)],
  fcm: ['Cœur moyen', 'coeur', 'bpm moy.', (d, f) => f(d.fcm)],
  g: ['Pente', 'pente', '%', (d, f) => (d.g >= 0 ? '+' : '') + f(d.g, 1)],
  g1: ['Pente du prochain km', 'pente', '% à venir', (d, f) => (d.g1 >= 0 ? '+' : '') + f(d.g1, 1)],
  km: ['Position sur le parcours', 'route', 'km', (d, f) => f(d.km, 1)],
  fait: ['Distance roulée', 'route', 'km roulés', (d, f) => f(d.fait, 1)],
  rem: ['Distance restante', 'fin', 'km restants', (d, f) => f(d.rem, 1)],
  up: ['Dénivelé fait', 'monte', 'm D+', (d, f) => f(d.up)],
  upr: ['Dénivelé restant', 'monte', 'm D+ restants', (d, f) => f(d.upr)],
  alt: ['Altitude', 'mont', 'm alt.', (d, f) => f(d.alt)],
  t: ['Temps de la sortie', 'temps', '', (d) => d.t || DASH],
  h: ['Heure', 'temps', 'heure', (d) => d.h || DASH],
  rap: ['Vitesse enclenchée', 'dent', 'rapport', (d) => d.rap || DASH],
  vent: ['Vent (+ de face, − de dos)', 'vent', 'km/h vent', (d, f) => (d.vent > 0 ? '+' : '') + f(d.vent)],
  kj: ['Énergie', 'feu', 'kJ', (d, f) => f(d.kj)],
};
// place 0 : onglet du haut ; 1 à 3 : grandes valeurs ; 4 à 7 : petites
export const DEPART = ['t', 'v', 'p', 'fc', 'cad', 'g', 'km', 'up'];
// valeurs montrées dans l'aperçu quand on ne roule pas
export const EXEMPLE = { v: 31.4, vm: 28.6, p: 214, pm: 187, kg: 75, ftp: 250, cad: 88, cadm: 85, fc: 142, fcm: 136, g: 3.2, g1: 4.1, km: 24.6, fait: 24.6, rem: 41.8, up: 385, upr: 620, alt: 412, t: '0:51:36', h: '18:42', rap: '7/12', vent: 6, kj: 579 };
const RIEN = '-';
export const lirePlaces = (s) => { const l = String(s || '').split(','); return l.length === DEPART.length && l.every(k => k === RIEN || Object.hasOwn(DONNEES, k)) ? l : [...DEPART]; };
// la donnée choisie est déjà ailleurs : les deux places échangent
export function poser(places, i, k) {
  const l = [...places], j = k === RIEN ? -1 : l.indexOf(k);
  if (j >= 0) l[j] = l[i]; l[i] = k; return l;
}
export function valeur(k, d, f) {
  const D = DONNEES[k]; if (!D) return null;
  let v = DASH; try { v = D[3](d, (x, n = 0) => { if (x == null || !Number.isFinite(x)) throw 0; return f(x, n); }); } catch (e) { if (e !== 0) throw e; }
  return { v, u: t(D[2]), fond: D[4]?.(d) || '' };
}

const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
// un bandeau (celui de la sortie, ou l'aperçu du choix) ; surPlace(i) : appui sur une place
export class Bandeau {
  constructor(el, surPlace) {
    this.el = el; this.places = [];
    el.innerHTML = '<div class="bdt"></div><div class="bdg"></div><div class="bdp"></div>';
    this.cases = DEPART.map((_, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => surPlace(i));
      el.children[i === 0 ? 0 : i < 4 ? 1 : 2].append(b); return b;
    });
  }
  poser(places) {
    this.places = places;
    this.cases.forEach((b, i) => {
      const D = DONNEES[places[i]]; b.classList.toggle('vide', !D); b.dataset.k = places[i];
      b.setAttribute('aria-label', D ? t(D[0]) : t('Rien')); b.title = D ? t(D[0]) : '';
      b.innerHTML = D ? `<b></b><span>${svg(D[1])}<i></i></span>` : '<b></b>';
      b._v = b._f = null; if (D) b.querySelector('i').textContent = t(D[2]);
    });
    // une rangée sans aucune donnée disparaît (sauf dans l'aperçu, où l'on doit pouvoir la remplir)
    [...this.el.children].forEach((r) => r.classList.toggle('vide', [...r.children].every(b => b.classList.contains('vide'))));
  }
  montrer(d, f) {
    this.cases.forEach((b, i) => {
      const r = valeur(this.places[i], d, f); if (!r) return;
      if (r.v !== b._v) { b.firstChild.textContent = b._v = r.v; b.classList.toggle('long', r.v.length > 5); }
      if (r.fond !== b._f) { b._f = r.fond; b.firstChild.style.background = r.fond; b.classList.toggle('zone', !!r.fond); }
    });
  }
}

// moyennes de la sortie, d'après ses points (même calcul que le récapitulatif) ; seuls les nouveaux points sont lus
export class Moyennes {
  lire(pts) {
    if (this.pts !== pts || pts.length < this.i) { this.pts = pts; this.i = this.p = this.c = this.nc = this.h = this.nh = 0; }
    for (; this.i < pts.length; this.i++) { const q = pts[this.i]; this.p += q[6]; if (q[7] > 0 && q[6] > 0) { this.c += q[7]; this.nc++; } if (q[8] > 0) { this.h += q[8]; this.nh++; } }
    return { pm: this.i ? this.p / this.i : null, cadm: this.nc ? this.c / this.nc : null, fcm: this.nh ? this.h / this.nh : null, kj: this.i ? this.p / 1000 : null };
  }
}

// le même bandeau, écrit sur les photos et les vidéos
export function dessiner(ctx, W, k, places, d, f) {
  const L = Math.min(W - 16 * k, 440 * k), x = (W - L) / 2, y = 12 * k, fam = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const boite = (X, Y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(X, Y, w, h, r); ctx.fill(); };
  const ecrit = (s, X, Y, px, c, g, w) => { ctx.fillStyle = c; ctx.font = `${g} ${px * k}px ${fam}`; const m = ctx.measureText(s).width; if (m > w) ctx.font = `${g} ${px * k * w / m}px ${fam}`; ctx.fillText(s, X, Y); };
  const V = places.map(p => valeur(p, d, f)), nuit = 'rgba(10,18,22,.72)', gris = '#cfd6d8';
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  let Y = y;
  if (V[0]) { boite(W / 2 - 74 * k, Y, 148 * k, 30 * k, [12 * k, 12 * k, 0, 0], nuit); ecrit(V[0].v + (V[0].u ? ' ' + V[0].u : ''), W / 2, Y + 23 * k, 20, '#fff', 700, 136 * k); Y += 30 * k; }
  const G = [1, 2, 3].filter(i => V[i]), P = [4, 5, 6, 7].filter(i => V[i]);
  if (G.length) {
    boite(x, Y, L, 64 * k, 14 * k, nuit); const w = L / G.length;
    G.forEach((i, n) => { const m = x + w * (n + .5), or = i === 2; if (or) boite(m - w / 2 + 4 * k, Y - 3 * k, w - 8 * k, 70 * k, 12 * k, '#f4d35e');
      if (V[i].fond) boite(m - 34 * k, Y + 7 * k, 68 * k, 36 * k, 8 * k, V[i].fond);
      ecrit(V[i].v, m, Y + 38 * k, or ? 40 : 32, or || V[i].fond ? '#14140c' : '#fff', 700, w - 16 * k); ecrit(V[i].u, m, Y + 56 * k, 13, or ? '#3a3416' : gris, 500, w - 16 * k); });
    Y += 68 * k;
  }
  if (P.length) { const X = x + 14 * k, w = (L - 28 * k) / P.length; boite(X, Y, L - 28 * k, 40 * k, 12 * k, nuit);
    P.forEach((i, n) => { const m = X + w * (n + .5); if (V[i].fond) boite(m - 18 * k, Y + 4 * k, 36 * k, 19 * k, 5 * k, V[i].fond); ecrit(V[i].v, m, Y + 20 * k, 17, V[i].fond ? '#14140c' : '#fff', 700, w - 8 * k); ecrit(V[i].u, m, Y + 34 * k, 11, gris, 500, w - 8 * k); }); }
  ctx.restore();
}

// fenêtre du choix : l'aperçu en haut (on y touche une place), la liste des données dessous
export class Choix {
  constructor(apercu, liste, change) {
    this.liste = liste; this.change = change; this.i = 2; this.places = [...DEPART];
    this.vue = new Bandeau(apercu, (i) => this.place(i));
    this.boutons = [...Object.keys(DONNEES), RIEN].map((k) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'dev'; b.dataset.k = k;
      b.innerHTML = (k === RIEN ? '' : svg(DONNEES[k][1])) + '<span></span><em></em>'; b.children[k === RIEN ? 0 : 1].textContent = k === RIEN ? t('Rien (place vide)') : t(DONNEES[k][0]);
      b.addEventListener('click', () => { this.change(poser(this.places, this.i, k)); }); liste.append(b); return b;
    });
  }
  poser(places) { this.places = places; this.vue.poser(places); this.place(this.i); }
  place(i) {
    this.i = i; this.vue.cases.forEach((b, j) => { b.classList.toggle('choisie', j === i); b.setAttribute('aria-pressed', j === i); });
    for (const b of this.boutons) { const on = b.dataset.k === this.places[i]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  }
  montrer(d, f) {
    this.vue.montrer(d, f);
    for (const b of this.boutons) { const r = valeur(b.dataset.k, d, f); if (r) b.lastChild.textContent = r.v + (r.u ? ' ' + r.u : ''); }
  }
}
