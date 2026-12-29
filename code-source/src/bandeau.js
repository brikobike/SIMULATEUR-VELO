// 12.57 : bandeau de données en haut au centre (Patrick, 2026-12-26) ; forme demandée par Patrick : un rond au milieu, deux longs
// côtés droits, arrondis au bout, une couleur par donnée, et le curseur des zones de puissance (Z1 à Z6) autour du rond, à place fixe.
// Chacun choisit la donnée de chaque place : un appui sur une place ouvre le choix.
// Remplace les compteurs de gauche et de droite et l'encart des zones quand il est choisi (Réglages > Affichage).
import { t } from './i18n.js';
import { zoneOf, ZONES } from './workouts.js';
import { zonePos } from './zonebar.js';

// dessins 24×24, au trait
const I = {
  vitesse: 'M4 17a9 9 0 1 1 16 0M12 14l4-5', watt: 'M13 2 5 14h6l-1 8 8-12h-6z', zone: 'M4 20v-5M10 20V11M16 20V7M22 20V3',
  tour: 'M12 5a7 7 0 1 1-6.6 4.7M5 4.5v5.4h5.2', coeur: 'M12 20.5 3.6 12a5 5 0 0 1 8.4-5.2A5 5 0 0 1 20.4 12z', pente: 'M3 19 21 7v12z',
  mont: 'M2 20 9 7l4 7 3-4 6 10z', route: 'M8 21 10 3M16 21 14 3M12 5v3M12 11v3M12 17v3', fin: 'M5 21V4h13l-3 4 3 4H5', monte: 'M12 20V5M6 11l6-6 6 6',
  temps: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', dent: 'M12 5.6a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8M12 10.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2M18.5 14.7L21.2 15.8M14.7 18.5L15.8 21.2M9.3 18.5L8.2 21.2M5.5 14.7L2.8 15.8M5.5 9.3L2.8 8.2M9.3 5.5L8.2 2.8M14.7 5.5L15.8 2.8M18.5 9.3L21.2 8.2',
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
  km: ['Position sur le parcours', 'route', 'km du parcours', (d, f) => f(d.km, 1)],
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
// couleur des chiffres, par famille (dessin)
const TEINTE = { vitesse: '#6fd6ff', watt: '#ffd84d', zone: '#ffd84d', tour: '#74e58a', coeur: '#ff7f8f', pente: '#ffb057', route: '#c9b8ff', fin: '#c9b8ff', monte: '#5fe3c4', mont: '#5fe3c4', temps: '#ffffff', dent: '#ffffff', vent: '#a8e6ff', feu: '#ffb057' };
// place 0 : en haut du rond ; 1 et 3 : grande valeur du côté gauche, du côté droit ; 2 : au milieu du rond ; 4, 5 et 6, 7 : petites, à gauche et à droite
export const DEPART = ['t', 'v', 'p', 'fc', 'cad', 'g', 'fait', 'up'];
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

// ---------- dessin, le même à l'écran et sur les photos : W = largeur, e = taille du texte (tout en découle) ----------
const LARGE = 26;   // largeur minimale du bandeau, en tailles de texte : au-dessous, le texte rétrécit
const RAYON = 4.2, HAUT = RAYON * 2;   // rond, en tailles de texte ; la feuille de style (.bdo) suit les mêmes mesures
const A0 = Math.PI * 0.72, A1 = Math.PI * 2.28;   // l'anneau des zones est ouvert en bas
const pol = (x, y, r, a) => (x + r * Math.cos(a)).toFixed(2) + ' ' + (y + r * Math.sin(a)).toFixed(2);
const arc = (x, y, r, a, b) => `M${pol(x, y, r, a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pol(x, y, r, b)}`;
export function formes(W, e) {
  const cx = W / 2, cy = RAYON * e, r = RAYON * e, ri = r + e * 0.32, an = 0.74, x0 = ri * Math.cos(an), y0 = ri * Math.sin(an), L = W / 2;
  // côté : creux contre le rond, bords droits, bout en demi-cercle (Patrick : « droites, juste arrondies aux extrémités, sans effet bombé », sans cerclage, plus sobre)
  const cote = (s) => { const X = (d) => (cx + s * d).toFixed(2), Y = (d) => (cy + d).toFixed(2), b = L - y0, w = s > 0 ? 1 : 0;
    return `M${X(x0)} ${Y(-y0)}H${X(b)}A${y0} ${y0} 0 0 ${w} ${X(b)} ${Y(y0)}H${X(x0)}A${ri} ${ri} 0 0 ${1 - w} ${X(x0)} ${Y(-y0)}Z`; };
  const ra = r - e * 0.42, n = ZONES.length, pas = (A1 - A0) / n, jeu = 0.035;
  return { cx, cy, r, ra, gauche: cote(-1), droite: cote(1), ep: e * 0.5, zones: ZONES.map((z, i) => ({ d: arc(cx, cy, ra, A0 + i * pas + jeu, A0 + (i + 1) * pas - jeu), c: z.color })), anneau: arc(cx, cy, ra, A0 + jeu, A1 - jeu) };
}
const angle = (pct) => A0 + (A1 - A0) * zonePos(pct);
// curseur : pointe blanche posée sur l'anneau, tournée vers le milieu
const curseur = (F, e, a) => `M${pol(F.cx, F.cy, F.ra - e * 0.62, a)}L${pol(F.cx, F.cy, F.ra + e * 0.52, a - 0.13)}L${pol(F.cx, F.cy, F.ra + e * 0.52, a + 0.13)}Z`;
// Patrick : « un peu de transparence, moins lourd, tout en restant lisible » ; l'ombre des chiffres (.bdo b, .bdo span) fait la lisibilité
const OPAC = { cote: .54, rond: .64 };
const COULEURS = { cote: ['#182a33', '#0a1317'], rond: ['#1d333e', '#060c0f'] };

// vitesse enclenchée, sous le rond, seulement quand les manettes du Zwift Ride sont connectées (d.ride ; Patrick, 2026-12-29 : « supprimer le cadran
// lorsque l'on n'utilise pas un Zwift Ride », le réglage des vitesses virtuelles restait allumé avec un autre vélo) (Patrick, 2026-12-27 : disparue avec les anciens compteurs) ;
// pas en double si on l'a déjà mise dans une place ; pas en séance pilotée (d.erg), où le home-trainer règle tout seul
const rapportSous = (places, d) => (d.rap && d.ride && !d.erg && !places.includes('rap') ? d.rap : '');

let nFond = 0;
// un bandeau (celui de la sortie, ou l'aperçu du choix) ; surPlace(i) : appui sur une place
export class Bandeau {
  constructor(el, surPlace) {
    this.el = el; this.places = []; this.pct = null;
    el.innerHTML = '<div class="bda"><div></div></div><div class="bdr"></div><div class="bda"><div></div></div>';
    const [G, M, D] = el.children;
    this.cases = DEPART.map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.addEventListener('click', () => surPlace(i)); return b; });
    const c = this.cases; M.append(c[0], c[2]); G.prepend(c[1]); G.lastChild.append(c[4], c[5]); D.prepend(c[3]); D.lastChild.append(c[6], c[7]);
    this.ailes = [G, D]; this.nz = document.createElement('em'); this.nz.className = 'bdz'; M.append(this.nz);
    this.rap = document.createElement('em'); this.rap.className = 'bdrap'; this.rap.hidden = true; this.rap.innerHTML = svg('dent') + '<b></b>'; this.rap.title = t('Vitesse enclenchée'); M.append(this.rap);
    this.id = 'bdf' + nFond++; this.fond = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.fond.setAttribute('class', 'bdf'); this.fond.setAttribute('aria-hidden', 'true'); el.prepend(this.fond);
    if (window.ResizeObserver) new ResizeObserver(() => this.habiller()).observe(el);
  }
  poser(places) {
    this.places = places;
    this.cases.forEach((b, i) => {
      const D = DONNEES[places[i]]; b.classList.toggle('vide', !D); b.dataset.k = places[i];
      b.setAttribute('aria-label', D ? t(D[0]) : t('Rien')); b.title = D ? t(D[0]) : '';
      b.innerHTML = D ? `<b></b><span>${svg(D[1])}<i></i></span>` : '<b></b>';
      b._v = b._f = null; if (D) { b.querySelector('i').textContent = t(D[2]); b.firstChild.style.color = TEINTE[D[1]]; }
    });
    // un côté sans aucune donnée disparaît (sauf dans l'aperçu, où l'on doit pouvoir la remplir)
    for (const A of this.ailes) { const v = [...A.querySelectorAll('button')].every(b => b.classList.contains('vide')), p = [...A.lastChild.children].every(b => b.classList.contains('vide')); A.classList.toggle('vide', v); A.lastChild.classList.toggle('vide', p); }
    this.habiller();
  }
  habiller() {
    const W = this.el.offsetWidth; if (!W) return;
    // la taille du texte suit la largeur disponible (Patrick, 2026-12-27 : texte agrandi dans les réglages d'Android → chiffres coupés).
    // mesurée, pas calculée : la page Android multiplie toute taille écrite en px par ce réglage
    const s = this.el.style, lue = () => parseFloat(getComputedStyle(this.el).fontSize); s.fontSize = '';
    let e = lue(); if (e > W / LARGE) { s.fontSize = '10px'; s.fontSize = 10 * W / LARGE / lue() + 'px'; e = lue(); }
    const F = this.F = formes(W, e), id = this.id, deg = (n, [a, b], x = 0) => `<linearGradient id="${id}${n}" x1="0" y1="0" x2="${x}" y2="1"><stop offset="0" stop-color="${a}" stop-opacity="${OPAC[n]}"/><stop offset="1" stop-color="${b}" stop-opacity="${OPAC[n]}"/></linearGradient>`;
    const cache = (i) => !this.ailes[i].getClientRects().length;
    const flanc = (n, i) => cache(i) ? '' : `<path d="${F[n]}" fill="url(#${id}cote)"/>`;
    this.fond.innerHTML = '<defs>' + deg('cote', COULEURS.cote) + deg('rond', COULEURS.rond) + '</defs>' + flanc('gauche', 0) + flanc('droite', 1)
      + `<circle cx="${F.cx}" cy="${F.cy}" r="${F.r}" fill="url(#${id}rond)"/><g fill="none" stroke-width="${F.ep}">` + F.zones.map(z => `<path class="z" d="${z.d}" stroke="${z.c}"/>`).join('') + `<path class="nu" d="${F.anneau}" stroke="#ffd84d" stroke-width="${F.ep * .5}"/></g><path class="cur" fill="#fff" stroke="#0b1418" stroke-width="1"/>`;
    this.e = e; this.z = [...this.fond.querySelectorAll('.z')]; this.nu = this.fond.querySelector('.nu'); this.cur = this.fond.querySelector('.cur'); this.zone(this.pct);
  }
  // pct : puissance / FTP ; null : pas de FTP, ou zones masquées dans les réglages → simple anneau jaune
  zone(pct) {
    this.pct = pct; if (!this.F) return;
    const sans = pct == null, k = !sans && pct > 0 ? ZONES.indexOf(zoneOf(pct)) : -1;
    this.nu.style.display = sans ? '' : 'none'; this.cur.style.display = sans ? 'none' : '';
    this.z.forEach((p, i) => { p.style.display = sans ? 'none' : ''; p.style.opacity = i === k ? 1 : 0.42; p.style.strokeWidth = i === k ? this.F.ep * 1.35 : this.F.ep; });
    if (!sans) this.cur.setAttribute('d', curseur(this.F, this.e, angle(pct)));
    const n = k < 0 ? '' : ZONES[k].name.slice(0, 2); if (this.nz.textContent !== n) { this.nz.textContent = n; this.nz.style.background = n ? ZONES[k].color : ''; }
  }
  montrer(d, f) {
    const g = rapportSous(this.places, d); if (g !== this._g) { this._g = g; this.rap.lastChild.textContent = g; this.rap.hidden = !g; this.el.classList.toggle('avecrap', !!g); }
    this.zone(d.ftp == null || d.sansZones ? null : (d.p || 0) < 1 ? 0 : d.p / d.ftp);
    this.cases.forEach((b, i) => {
      const r = valeur(this.places[i], d, f); if (!r) return;
      if (r.v !== b._v) { b.firstChild.textContent = b._v = r.v; b.classList.toggle('long', r.v.length > 5); b.classList.toggle('moyen', r.v.length === 5 || r.v.length === 4); }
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
  const e = Math.min(16 * k, (W - 16 * k) / LARGE), L = Math.min(W - 16 * k, 30 * e), F = formes(L, e), fam = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const ecrit = (i, X, Y, px, larg, dy) => {
    const r = valeur(places[i], d, f); if (!r) return; const D = DONNEES[places[i]];
    const mot = (s, y, t, c, g) => { ctx.font = `${g} ${t}px ${fam}`; const m = ctx.measureText(s).width; if (m > larg) ctx.font = `${g} ${t * larg / m}px ${fam}`; ctx.fillStyle = c; ctx.fillText(s, X, y); return Math.min(m, larg); };
    if (r.fond) { ctx.fillStyle = r.fond; ctx.beginPath(); ctx.roundRect(X - px * .85, Y - px * .86, px * 1.7, px * 1.06, px * .2); ctx.fill(); }
    mot(r.v, Y, px, r.fond ? '#14140c' : TEINTE[D[1]], 'italic 800'); if (r.u && dy) mot(r.u, Y + dy, Math.max(e * .66, px * .3), '#fff', '500');
  };
  ctx.save(); ctx.translate((W - L) / 2, 10 * k); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const deg = ([a, b]) => { const g = ctx.createLinearGradient(0, 0, 0, F.r * 2); g.addColorStop(0, a); g.addColorStop(1, b); return g; }, plein = (i) => places[i] !== RIEN;
  ctx.globalAlpha = OPAC.cote;
  for (const [n, l] of [['gauche', [1, 4, 5]], ['droite', [3, 6, 7]]]) if (l.some(plein)) { ctx.fillStyle = deg(COULEURS.cote); ctx.fill(new Path2D(F[n])); }
  ctx.globalAlpha = OPAC.rond; ctx.fillStyle = deg(COULEURS.rond); ctx.beginPath(); ctx.arc(F.cx, F.cy, F.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 4 * k; ctx.shadowOffsetY = k;
  if (d.ftp == null || d.sansZones) { ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = F.ep * .5; ctx.stroke(new Path2D(F.anneau)); }
  else {
    const pct = d.p < 1 ? 0 : d.p / d.ftp, z = pct > 0 ? ZONES.indexOf(zoneOf(pct)) : -1;
    F.zones.forEach((q, i) => { ctx.globalAlpha = i === z ? 1 : .42; ctx.strokeStyle = q.c; ctx.lineWidth = F.ep * (i === z ? 1.35 : 1); ctx.stroke(new Path2D(q.d)); }); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.fill(new Path2D(curseur(F, e, angle(pct))));
  }
  const aile = (F.cx - F.r) * .98, y = F.cy;
  for (const [s, g, p, q] of [[-1, 1, 4, 5], [1, 3, 6, 7]]) {
    const X = F.cx + s * (F.r + aile * .47), bas = plein(p) || plein(q);
    ecrit(g, X, y + (bas ? -e * .72 : e * .45), e * 2.1, aile * .8, e * .95);
    if (bas) { ecrit(p, X - aile * .2, y + e * 1.5, e * 1.12, aile * .38, e * .82); ecrit(q, X + aile * .2, y + e * 1.5, e * 1.12, aile * .38, e * .82); }
  }
  ecrit(0, F.cx, y - e * 1.75, e * 1.05, F.r * 1.2, 0); ecrit(2, F.cx, y + e * .8, e * 2.6, F.r * 1.5, e * 1.15);
  if (d.ftp != null && !d.sansZones && d.p >= 1) {   // pastille de la zone, en bas du rond
    const z = zoneOf(d.p / d.ftp), l = e * 1.9, h = e * 1.1, Y = y + F.r - h - e * .15;
    ctx.fillStyle = z.color; ctx.beginPath(); ctx.roundRect(F.cx - l / 2, Y, l, h, h / 2); ctx.fill();
    ctx.fillStyle = '#10181c'; ctx.font = `800 ${e * .85}px ${fam}`; ctx.fillText(z.name.slice(0, 2), F.cx, Y + h * .77);
  }
  const g = rapportSous(places, d);
  if (g) {
    ctx.font = `italic 800 ${e * 1.35}px ${fam}`; const m = ctx.measureText(g).width, h = e * 1.8, l = m + e * 3, Y = F.r * 2 + e * .2, u = e * 1.25 / 24;
    ctx.save(); ctx.shadowColor = 'transparent'; ctx.globalAlpha = OPAC.rond; ctx.fillStyle = COULEURS.rond[1]; ctx.beginPath(); ctx.roundRect(F.cx - l / 2, Y, l, h, h / 2); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.fillText(g, F.cx + e * .75, Y + e * 1.38);
    ctx.save(); ctx.translate(F.cx - l / 2 + e * .7, Y + h / 2 - 12 * u); ctx.scale(u, u); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke(new Path2D(I.dent)); ctx.restore();
  }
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
