// Carte des balises d'une course longue distance (raid.js) : vraie carte avec zoom (plan ou vue du ciel, fonds.js), la balise de
// chaque participant, le classement, la fiche d'un cycliste et le film de la course.
import { FONDS, dessinerTuile } from './fonds.js';
import { t, LOCALE } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 0) => Number(v).toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
const date = (ep, h) => new Date(ep * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', ...(h ? { hour: '2-digit', minute: '2-digit' } : {}) });
const mx = (lon) => (lon + 180) / 360 * 256;
const my = (lat) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256; };
const ATT = { plan: '© IGN', photo: '© IGN', usgs: 'USGS', osm: '© OpenStreetMap contributors' };
const ZMIN = 2, ZMAX = 18, ZFIN = 11;   // à partir du zoom 11 : tracé fin des tronçons visibles
const CSS = `#raidCarte{position:fixed;inset:0;z-index:60;background:#0a1216;color:#f3f5f2;font:15px/1.4 system-ui,sans-serif;display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) 340px;padding:var(--sat,0px) var(--sar,0px) var(--sab,0px) var(--sal,0px)}
#raidCarte[hidden]{display:none}#raidCarte *{box-sizing:border-box;min-width:0}
#raidCarte header{grid-column:1/3;display:flex;gap:12px;align-items:center;padding:8px 8px 8px 16px}#raidCarte h1{font-size:19px;line-height:1.2;margin:0;font-weight:800;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
#raidCarte header p{margin:0;color:#a9b6b8;font-size:13px}#raidCarte header>div:first-child{min-width:0}#raidCarte header button{flex:none}#raidCarte .rjour{flex:none;margin-left:auto;text-align:right;font-size:20px;font-weight:800;white-space:nowrap;line-height:1.15}#raidCarte .rjour small{display:block;font-size:13px;font-weight:400;color:#a9b6b8}
#raidCarte button{font:600 15px system-ui,sans-serif;color:#f3f5f2;background:#1b2a31;border:1px solid #ffffff1f;border-radius:10px;min-height:44px;padding:0 14px;margin:0;width:auto;cursor:pointer}
#raidCarte button:focus-visible,#raidCarte input:focus-visible{outline:2px solid #f4d35e;outline-offset:2px}
#raidCarte .rvue{position:relative;overflow:hidden;background:#aad3df;touch-action:none;cursor:grab}#raidCarte canvas{position:absolute;inset:0;width:100%;height:100%}
#raidCarte .rctl{position:absolute;left:10px;top:10px;display:grid;gap:8px}#raidCarte .rctl button{width:44px;padding:0;font-size:20px;background:#0c161bf0}
#raidCarte .ratt{position:absolute;left:4px;bottom:3px;font-size:11px;color:#1a2226;background:#ffffffc4;padding:1px 5px;border-radius:4px;pointer-events:none}
#raidCarte .rfiche{position:absolute;right:10px;bottom:10px;width:min(330px,calc(100% - 20px));background:#0c161bf5;border:1px solid #ffffff1f;border-radius:14px;padding:12px 14px}#raidCarte .rfiche[hidden]{display:none}
#raidCarte h2{margin:0 40px 0 0;font-size:17px}#raidCarte .rfiche p{margin:2px 0 8px;color:#a9b6b8;font-size:13px}#raidCarte dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0}#raidCarte dt{font-size:13px;color:#a9b6b8}#raidCarte dd{margin:0;font-weight:800;font-size:16px}
#raidCarte .rfiche .rx{position:absolute;right:4px;top:2px;background:none;border:0;padding:0;width:44px;font-size:22px}#raidCarte .rpres{margin-top:10px;width:100%}
#raidCarte aside{background:#101b20;display:flex;flex-direction:column;overflow:hidden}#raidCarte .rf{display:flex;gap:8px;padding:10px 12px}#raidCarte .rf button{flex:1;padding:0 6px;font-size:14px}#raidCarte .rf button[aria-pressed=true]{background:#f4d35e;color:#20190a}
#raidCarte ol{list-style:none;margin:0;padding:0 8px 8px;overflow:auto;flex:1}#raidCarte li button{display:grid;grid-template-columns:30px 12px minmax(0,1fr) auto;gap:0 8px;align-items:center;padding:6px 8px;width:100%;background:none;border:0;text-align:left;font-weight:400}
#raidCarte li button:hover,#raidCarte li button.s{background:#1b2a31}#raidCarte li i{width:11px;height:11px;border-radius:50%}#raidCarte li span{color:#a9b6b8;text-align:right}#raidCarte li strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}#raidCarte li em{font-style:normal;font-weight:800}#raidCarte li small{grid-column:3/5;color:#a9b6b8;font-size:13px}#raidCarte li.rien{padding:10px;color:#a9b6b8}
#raidCarte footer{grid-column:1/3;display:flex;gap:12px;align-items:center;padding:6px 14px}#raidCarte footer input{flex:1;height:44px;accent-color:#f4d35e;margin:0}
@media(max-width:760px){#raidCarte{grid-template:auto minmax(0,1fr) auto 38%/minmax(0,1fr)}#raidCarte header,#raidCarte footer{grid-column:1}#raidCarte header p{display:none}#raidCarte h1{font-size:16px}#raidCarte .rjour{font-size:16px}#raidCarte footer{padding:4px 10px;order:2}#raidCarte aside{order:3}#raidCarte .rfiche{position:fixed;z-index:2;left:0;right:0;bottom:0;width:auto;height:38%;border-radius:0;border-width:1px 0 0;padding:12px 14px;background:#0c161b;overflow:auto}}
@media(max-height:480px){#raidCarte{grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) 260px}#raidCarte aside{order:1}#raidCarte footer{order:2}#raidCarte header,#raidCarte footer{grid-column:1/3}#raidCarte header{padding-top:2px;padding-bottom:2px}#raidCarte .rctl{grid-auto-flow:column}#raidCarte .rfiche{position:fixed;z-index:2;left:auto;right:0;top:48px;bottom:56px;width:260px;height:auto;border-radius:0;border-width:0 0 0 1px;padding:8px 12px;background:#0c161b;overflow:auto}#raidCarte dl{grid-template-columns:1fr 1fr;gap:4px}#raidCarte .rpres{margin-top:4px}}`;

export class RaidCarte {
  constructor(h) { this.h = h; this.tuiles = new Map(); this.Z = 4; this.cx = 128; this.cy = 128; this.couche = 'plan'; this.gen = 0; }
  monter() {
    if (this.el) return;
    const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
    const d = this.el = document.createElement('div'); d.id = 'raidCarte'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<header><div><h1></h1><p>${esc(t('Chacun roule quand il veut, sa balise avance avec lui'))}</p></div><div class="rjour"></div><button data-a="fermer">${esc(t('Fermer'))}</button></header>
      <div class="rvue"><canvas></canvas><div class="rctl"><button data-a="plus" aria-label="${esc(t('Zoomer'))}">+</button><button data-a="moins" aria-label="${esc(t('Dézoomer'))}">−</button><button data-a="tout" aria-label="${esc(t('Voir tout le parcours'))}" title="${esc(t('Voir tout le parcours'))}">⤢</button><button data-a="couche"></button></div><section class="rfiche" hidden></section><div class="ratt"></div></div>
      <footer><button data-a="film"></button><input type="range" min="0" max="1000" value="1000" aria-label="${esc(t('Moment de la course'))}"></footer>
      <aside><div class="rf"><button data-f="0">${esc(t('Tous'))}</button><button data-f="1">${esc(t('En selle'))}</button><button data-f="2">${esc(t('Près de moi'))}</button></div><ol></ol></aside>`;
    d.append(d.querySelector('aside')); d.insertBefore(d.querySelector('aside'), d.querySelector('footer'));   // ordre de lecture : carte, classement, film
    document.body.append(d);
    this.$ = (q) => d.querySelector(q); this.vue = this.$('.rvue'); this.cv = this.$('canvas'); this.c = this.cv.getContext('2d'); this.curseur = this.$('input');
    d.addEventListener('click', (e) => this.clic(e));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.el.hidden) { e.stopImmediatePropagation(); this.fermer(); } }, true);
    addEventListener('popstate', () => { if (!this.el.hidden) this.fermer(true); });
    this.curseur.addEventListener('input', async () => { this.stop(); await this.lireJournal(); this.tt = this.tDe(+this.curseur.value); this.tracer(); });
    this.gestes();
    new ResizeObserver(() => { const r = this.vue.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); if (!r.width) return; const neuf = !this.W; this.W = r.width; this.H = r.height; this.k = k; this.cv.width = Math.round(r.width * k); this.cv.height = Math.round(r.height * k); if (neuf || this.aCadrer) this.cadrer(); this.tracer(); }).observe(this.vue);
  }
  async ouvrir(id) {
    this.monter(); const g = ++this.gen; this.el.hidden = false; this.retour = document.activeElement; try { history.pushState({ fen: 'raid' }, ''); } catch (e) {}
    Object.assign(this, { id, D: null, J: null, fines: new Map(), sel: null, filtre: 0, tt: null, aCadrer: true }); this.$('h1').textContent = t('Chargement…'); this.$('.rjour').textContent = ''; this.$('ol').innerHTML = ''; this.boutons(); this.$('[data-a=fermer]').focus();
    this.tracer(); await this.lire(g, false);
    clearInterval(this.minuteur); this.minuteur = setInterval(() => { if (this.el.hidden || document.hidden) return; if (Date.now() - this.lu > 30000) this.lire(g, true); else if (this.tt == null) this.tracer(); }, 2000);
  }
  fermer(parRetour) { if (this.el.hidden) return; this.stop(); clearInterval(this.minuteur); this.gen++; this.el.hidden = true; this.retour?.focus?.(); if (!parRetour && history.state?.fen === 'raid') history.back(); }
  async lire(g, leger) {
    this.lu = Date.now();
    try {
      const D = await this.h.api(`/${this.id}/carte${leger && this.D ? '?leger=1' : ''}`); if (g !== this.gen) return;
      if (!D.tr) D.tr = this.D.tr; else for (const x of D.tr) this.projeter(x.p);
      this.dec = D.maintenant - Date.now() / 1000; this.D = D; if (this.sel == null && D.moi && !leger) this.sel = D.moi;
      this.$('h1').textContent = `${D.titre}, ${fmt(D.m / 1000)} km`; if (this.aCadrer && this.W) this.cadrer(); this.tracer();
    } catch (e) { if (g === this.gen && !this.D) this.$('h1').textContent = t('Carte indisponible : {m}', { m: e.message }); }
  }
  async lireJournal() { if (this.J || !this.D) return; const g = this.gen; try { const { j } = await this.h.api(`/${this.id}/journal`); if (g !== this.gen) return; const M = new Map(); for (const x of j) { if (!M.has(x[0])) M.set(x[0], []); M.get(x[0]).push(x); } this.J = M; } catch (e) {} }
  projeter(P) { for (const p of P) { p[3] = mx(p[1]); p[4] = my(p[0]); } }
  get now() { return Date.now() / 1000 + (this.dec || 0); }
  get bout() { return Math.min(this.now, this.D.fin); }
  tDe(v) { return v >= 1000 ? null : this.D.depart + (this.bout - this.D.depart) * v / 1000; }
  // ---------------------------------------------------------------- où en est chacun à l'instant affiché
  etats() {
    const D = this.D, T = this.tt; let L;
    if (T == null) L = D.coureurs.map(r => { const v = r.selle ? r.v : 0; return { r, m: r.arrivee ? D.m : Math.min(D.m, r.m + v * Math.min(60, Math.max(0, this.now - r.t))), selle: !!r.selle, arr: r.arrivee, vu: r.sorties || r.m ? r.t : null, sec: r.sec, n: r.sorties }; });
    else L = D.coureurs.map(r => {
      let m = 0, sec = 0, n = 0, selle = false, vu = null;
      for (const [, a, b, m0, m1, s] of this.J?.get(r.d) || []) { if (a > T) break; n++; const f = b > a ? Math.min(1, (T - a) / (b - a)) : 1; m = Math.max(m, m0 + (m1 - m0) * f); sec += s * f; selle = f < 1; vu = Math.min(b, T); }
      const arr = r.arrivee && r.arrivee <= T ? r.arrivee : null; return { r, m: arr ? D.m : m, selle: selle && !arr, arr, vu, sec, n };
    });
    L.sort((a, b) => (a.arr ? 0 : 1) - (b.arr ? 0 : 1) || (a.arr && a.arr - b.arr) || b.m - a.m || a.r.d - b.r.d); L.forEach((e, i) => { e.p = i + 1; }); return L;
  }
  ou(m) {
    const T = this.D.tr; let i = T.length - 1; while (i > 0 && T[i].m0 > m) i--;
    const x = T[i], P = this.fines.get(x.n)?.length ? this.fines.get(x.n) : x.p, s = m - x.m0; if (!P.length) return null;
    let a = 0, b = P.length - 1; while (b - a > 1) { const k = (a + b) >> 1; if (P[k][2] <= s) a = k; else b = k; }
    const A = P[a], B = P[b], f = B[2] > A[2] ? Math.max(0, Math.min(1, (s - A[2]) / (B[2] - A[2]))) : 0; return [A[3] + (B[3] - A[3]) * f, A[4] + (B[4] - A[4]) * f];
  }
  coul(e) { return e.r.d === this.D.moi ? '#ff2e55' : e.arr ? '#f4d35e' : e.selle ? '#2fd073' : '#ffffff'; }
  dit(e) {
    if (e.arr) return t('arrivé le {d}', { d: date(e.arr) }); if (e.selle) return t('en selle maintenant'); if (!e.vu) return t('pas encore parti');
    const h = ((this.tt ?? this.now) - e.vu) / 3600; return h < 1 ? t('dernière sortie il y a moins d\'une heure') : h < 24 ? t('dernière sortie il y a {n} h', { n: Math.floor(h) }) : h < 48 ? t('dernière sortie il y a 1 jour') : t('dernière sortie il y a {n} jours', { n: Math.floor(h / 24) });
  }
  // ---------------------------------------------------------------- dessin
  tracer() { if (!this.prevu) { this.prevu = true; requestAnimationFrame(() => { this.prevu = false; if (!this.el.hidden) this.dessiner(); }); } }
  deja = (k, z, x, y) => this.tuiles.get(k + '/' + z + '/' + x + '/' + y);
  charger = (k, z, x, y) => {
    const cle = k + '/' + z + '/' + x + '/' + y; let im = this.tuiles.get(cle); if (im?.bad && Date.now() - im.bad > 20000) im = null;
    if (!im) { im = new Image(); im.onload = () => { im.ok = true; this.tracer(); }; im.onerror = () => { im.bad = Date.now(); this.tracer(); }; im.src = FONDS[k].url(z, x, y); }
    this.tuiles.delete(cle); this.tuiles.set(cle, im); if (this.tuiles.size > 400) this.tuiles.delete(this.tuiles.keys().next().value); return im;   // la moins récemment vue s'en va
  };
  px(X) { return (X - this.cx) * 2 ** this.Z + this.W / 2; }
  py(Y) { return (Y - this.cy) * 2 ** this.Z + this.H / 2; }
  dessiner() {
    if (!this.W) return; const c = this.c, W = this.W, H = this.H, Z = this.Z, D = this.D;
    c.setTransform(this.k, 0, 0, this.k, 0, 0); c.fillStyle = '#dfe5e2'; c.fillRect(0, 0, W, H);
    const zt = Math.max(0, Math.min(19, Math.round(Z))), n = 2 ** zt, cote = 256 * 2 ** (Z - zt), vus = new Set(), g = (v) => Math.floor(v * n / 256), dx = W / 2 / 2 ** Z, dy = H / 2 / 2 ** Z;
    for (let ty = Math.max(0, g(this.cy - dy)); ty <= Math.min(n - 1, g(this.cy + dy)); ty++) for (let tx = g(this.cx - dx); tx <= g(this.cx + dx); tx++) { const f = dessinerTuile(c, this.couche, zt, ((tx % n) + n) % n, ty, this.px(tx * 256 / n), this.py(ty * 256 / n), cote + .5, this.charger, this.deja); if (f) vus.add(ATT[f]); }
    this.$('.ratt').textContent = [...vus].join(' · '); if (!D) return;
    const E = this.etats(), moi = E.find(e => e.r.d === D.moi), S = E.find(e => e.r.d === this.sel);
    c.lineJoin = c.lineCap = 'round';
    const boite = (P) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[3]); x1 = Math.max(x1, p[3]); y0 = Math.min(y0, p[4]); y1 = Math.max(y1, p[4]); } return [x0, x1, y0, y1]; };
    const ligne = (fin, cl, l) => {
      c.beginPath();
      for (const [i, x] of D.tr.entries()) {
        if (x.m0 >= fin) break; if (!x.p.length) continue; x.b ||= boite(x.p); if (x.b[1] < this.cx - dx - .01 || x.b[0] > this.cx + dx + .01 || x.b[3] < this.cy - dy - .01 || x.b[2] > this.cy + dy + .01) continue;
        if (Z >= ZFIN && !this.fines.has(x.n)) { const f = this.fines; f.set(x.n, null); this.h.api(`/${this.id}/trace/${x.n}`).then(r => { this.projeter(r.p); f.set(x.n, r.p); this.tracer(); }).catch(() => setTimeout(() => f.delete(x.n), 20000)); }
        const P = (Z >= ZFIN && this.fines.get(x.n)) || x.p, lim = Math.min(fin - x.m0, i + 1 < D.tr.length ? D.tr[i + 1].m0 - x.m0 : Infinity);   // les tronçons se recouvrent d'environ 1 km : chacun s'arrête où commence le suivant
        let vu = false; for (const p of P) { if (p[2] > lim) break; const X = this.px(p[3]), Y = this.py(p[4]); vu ? c.lineTo(X, Y) : c.moveTo(X, Y); vu = true; }
        const o = lim < x.m && this.ou(x.m0 + lim - (lim < fin - x.m0 ? .01 : 0)); if (o && vu) c.lineTo(this.px(o[0]), this.py(o[1]));
      }
      c.strokeStyle = cl; c.lineWidth = l; c.stroke();
    };
    const l = Z > 13 ? 6 : 4; ligne(D.m + 1, '#0a1216', l + 4); ligne(D.m + 1, '#ff6a2b', l); const suivi = S || moi; if (suivi?.m > 0) ligne(suivi.m, '#1b1f8a', l + 4), ligne(suivi.m, suivi === moi ? '#ff2e55' : '#35c2ff', l);
    // balises puis noms : jamais deux noms l'un sur l'autre
    const pris = [], libre = (x, y, w, h) => !pris.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]);
    const B = E.map(e => { const o = this.ou(e.m); return { e, x: o ? this.px(o[0]) : -99, y: o ? this.py(o[1]) : -99 }; }).filter(b => b.x > -20 && b.x < W + 20 && b.y > -20 && b.y < H + 20);
    this.B = B; for (const b of B) pris.push([b.x - 8, b.y - 8, 16, 16]); pris.push([0, 0, 62, 220]);
    const etiq = (x, y, w, h, fond, txt, coul, gras, bord) => { c.fillStyle = fond; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill(); if (bord) { c.strokeStyle = bord; c.lineWidth = 2; c.stroke(); } c.fillStyle = coul; c.font = `${gras} 13px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x + w / 2, y + h / 2 + .5); };
    c.font = '800 13px system-ui,sans-serif'; const A = [this.ou(0), this.ou(D.m)], boucle = Math.hypot(this.px(A[0][0]) - this.px(A[1][0]), this.py(A[0][1]) - this.py(A[1][1])) < 60;
    for (const [i, txt] of (boucle ? [t('Départ et arrivée')] : [t('Départ'), t('Arrivée')]).entries()) { const w = c.measureText(txt).width + 18, X = this.px(A[i][0]), Y = this.py(A[i][1]); if (X < -40 || X > W + 40 || Y < -40 || Y > H + 40) continue; const x = Math.max(64, Math.min(W - w - 4, X - w / 2)); pris.push([x, Y + 14, w, 24]); etiq(x, Y + 14, w, 24, '#f4d35e', txt, '#20190a', 800, '#0a1216'); }
    const rang = (e) => (e === S ? 4 : 0) + (e === moi ? 2 : 0) + (e.selle ? 1 : 0);
    for (const { e, x, y } of [...B].sort((a, b) => rang(a.e) - rang(b.e) || b.e.p - a.e.p)) { const gros = e === S || e === moi; if (e.selle) { c.globalAlpha = .35; c.fillStyle = '#2fd073'; c.beginPath(); c.arc(x, y, gros ? 18 : 14, 0, 7); c.fill(); c.globalAlpha = 1; } c.beginPath(); c.arc(x, y, gros ? 9.5 : 7, 0, 7); c.fillStyle = this.coul(e); c.fill(); c.strokeStyle = '#0a1216'; c.lineWidth = 2.5; c.stroke(); }
    c.font = '600 13px system-ui,sans-serif';
    for (const { e, x, y } of [...B].sort((a, b) => rang(b.e) - rang(a.e) || a.e.p - b.e.p).slice(0, 60)) {
      c.font = '600 13px system-ui,sans-serif'; const nom = e === moi ? t('Vous') : e.r.nom, w = c.measureText(nom).width + 16;
      for (const [ox, oy] of [[-w / 2, -34], [-w / 2, 13], [12, -11], [-w - 12, -11], [-w / 2, -60], [-w / 2, 39]]) { const X = x + ox, Y = y + oy; if (X < 4 || X + w > W - 4 || Y < 4 || Y + 22 > H - 4 || !libre(X, Y, w, 22)) continue; pris.push([X, Y, w, 22]);
        if (oy < -40 || oy > 30) { c.strokeStyle = '#0a1216'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y + (oy < 0 ? -9 : 9)); c.lineTo(x, oy < 0 ? Y + 22 : Y); c.stroke(); }
        etiq(X, Y, w, 22, e === moi ? '#d3123c' : '#0c161bee', nom, '#fff', 600, e === S ? '#f4d35e' : ''); break; }
    }
    if (this.film && performance.now() - (this.listeT || 0) < 250) return; this.listeT = performance.now(); this.panneaux(E, moi, S);
  }
  panneaux(E, moi, S) {
    const D = this.D, T = this.tt ?? this.now, avant = T < D.depart;
    this.$('.rjour').innerHTML = avant ? `${esc(t('Départ le {d}', { d: date(D.depart) }))}` : `${esc(t('Jour {n}', { n: Math.floor((Math.min(T, D.fin) - D.depart) / 86400) + 1 }))}<small>${esc(date(Math.min(T, D.fin)))}</small>`;
    this.$('footer').style.visibility = avant ? 'hidden' : '';
    const F = E.filter(e => this.filtre === 1 ? e.selle : this.filtre === 2 && moi ? Math.abs(e.p - moi.p) < 4 : true), html = F.slice(0, 200).map(e => `<li><button data-r="${e.r.d}" class="${e === S ? 's' : ''}"><span>${e.p}</span><i style="background:${this.coul(e)}"></i><strong>${this.h.drapeau(e.r.pays)}${esc(e === moi ? t('Vous') : e.r.nom)}</strong><em>${fmt(e.m / 1000, D.m < 1e6 ? 1 : 0)} km</em><small>${esc(this.dit(e))}</small></button></li>`).join('')
      || `<li class="rien">${esc(this.filtre === 1 ? t('Personne ne roule à ce moment.') : t('Personne pour l\'instant.'))}</li>`;
    if (html !== this.html) { const f = document.activeElement?.dataset?.r, ol = this.$('ol'); this.html = ol.innerHTML = html; this.html = html; if (f && !ol.contains(document.activeElement)) ol.querySelector(`[data-r="${f}"]`)?.focus({ preventScroll: true }); }
    this.boutons();
    const fi = this.$('.rfiche'); fi.hidden = !S; if (!S) { this.fh = ''; return; }
    const j = Math.max(1, ((S.arr || Math.min(T, D.fin)) - D.depart) / 86400), kj = S.m / 1000 / j, reste = (D.m - S.m) / 1000, c = (a, b) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`, h = S.sec / 3600, km1 = D.m < 1e6 ? 1 : 0;
    const x = `<button class="rx" data-a="lacher" aria-label="${esc(t('Fermer'))}">×</button><h2>${esc(t('{n} : {p} sur {t}', { n: S === moi ? t('Vous') : S.r.nom, p: LOCALE.startsWith('fr') ? S.p + (S.p === 1 ? 'er' : 'e') : S.p, t: E.length }))}</h2><p>${esc(this.dit(S))}</p><dl>${c(t('Parcouru'), fmt(S.m / 1000, km1) + ' km')}${c(t('Il reste'), fmt(reste, km1) + ' km')}${c(t('En selle'), h < 10 ? Math.floor(h) + ' h ' + String(Math.floor(h * 60 % 60)).padStart(2, '0') : fmt(h) + ' h')}${c(t('Sorties'), fmt(S.n))}${c(t('Par semaine'), j < 2 ? '–' : fmt(kj * 7) + ' km')}${S.arr ? c(t('Arrivée'), date(S.arr)) : c(t('Arrivée prévue'), S.m > 0 && j >= 2 ? date(T + reste / kj * 86400) : '–')}</dl><button class="rpres" data-a="pres">${esc(this.Z >= 13 ? t('Voir tout le parcours') : t('Voir de près'))}</button>`;
    if (x !== this.fh) { const f = fi.contains(document.activeElement) && document.activeElement.dataset.a; this.fh = x; fi.innerHTML = x; if (f) fi.querySelector(`[data-a=${f}]`)?.focus(); }
  }
  boutons() {
    for (const b of this.el.querySelectorAll('[data-f]')) { b.setAttribute('aria-pressed', +b.dataset.f === this.filtre); if (b.dataset.f === '2') b.hidden = !this.D?.moi; }
    const f = this.$('[data-a=film]'); f.textContent = this.film ? t('Pause') : this.tt != null ? t('Continuer') : t('Revoir la course'); const c = this.$('[data-a=couche]'), l = this.couche === 'plan' ? t('Vue du ciel') : t('Plan'); c.textContent = this.couche === 'plan' ? '🛰️' : '🗺️'; c.title = l; c.setAttribute('aria-label', l);
    if (this.tt == null) this.curseur.value = 1000;
  }
  // ---------------------------------------------------------------- commandes
  clic(e) {
    const r = e.target.closest('[data-r]'); if (r) { this.choisir(+r.dataset.r, true); return; }
    const f = e.target.closest('[data-f]'); if (f) { this.filtre = +f.dataset.f; this.tracer(); return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'fermer') this.fermer(); else if (a === 'plus') this.zoomer(1); else if (a === 'moins') this.zoomer(-1); else if (a === 'tout') { this.cadrer(); this.tracer(); }
    else if (a === 'couche') { this.couche = this.couche === 'plan' ? 'sat' : 'plan'; this.boutons(); this.tracer(); } else if (a === 'lacher') { this.sel = null; this.tracer(); }
    else if (a === 'pres') { if (this.Z >= 13) this.cadrer(); else { this.Z = 14.5; this.centrer(); } this.tracer(); } else if (a === 'film') this.lancerFilm();
  }
  choisir(d, montrer) { this.sel = d; const e = this.etats().find(x => x.r.d === d), o = e && this.ou(e.m); if (o && montrer) { const x = this.px(o[0]), y = this.py(o[1]); if (x < 70 || x > this.W - 40 || y < 40 || y > this.H * .6) this.centrer(); } this.tracer(); }
  centrer() { const e = this.etats().find(x => x.r.d === this.sel), o = e && this.ou(e.m); if (!o) return; this.cx = o[0]; this.cy = o[1]; }
  cadrer() {
    if (!this.D || !this.W) return; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const x of this.D.tr) for (const p of x.p) { x0 = Math.min(x0, p[3]); x1 = Math.max(x1, p[3]); y0 = Math.min(y0, p[4]); y1 = Math.max(y1, p[4]); }
    if (x0 > x1) return; this.aCadrer = false; const g = 64, d = this.W > 700 && this.H > 480 && this.sel != null ? 356 : 24, h = 40, b = this.W < 700 ? 44 : 50;
    this.Z = Math.max(ZMIN, Math.min(16, Math.log2(Math.min((this.W - g - d) / Math.max(1e-6, x1 - x0), (this.H - h - b) / Math.max(1e-6, y1 - y0))))); this.cx = (x0 + x1) / 2 - (g - d) / 2 / 2 ** this.Z; this.cy = (y0 + y1) / 2 + (b - h) / 2 / 2 ** this.Z;
  }
  zoomer(dz, x = this.W / 2, y = this.H / 2) {   // le point sous le doigt ou la souris ne bouge pas
    const Z = Math.max(ZMIN, Math.min(ZMAX, this.Z + dz)), X = this.cx + (x - this.W / 2) / 2 ** this.Z, Y = this.cy + (y - this.H / 2) / 2 ** this.Z; this.Z = Z; this.cx = X - (x - this.W / 2) / 2 ** Z; this.cy = Y - (y - this.H / 2) / 2 ** Z; this.tracer();
  }
  gestes() {
    const v = this.vue, P = new Map(); let bouge = 0, dernier = 0;
    v.addEventListener('pointerdown', (e) => { if (e.target.closest('button,section')) return; v.setPointerCapture(e.pointerId); if (!P.size) bouge = 0; P.set(e.pointerId, [e.clientX, e.clientY]); });
    v.addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId); if (!p) return; const n = [e.clientX, e.clientY], a = [...P].find(q => q[0] !== e.pointerId)?.[1], r = v.getBoundingClientRect(); bouge += Math.hypot(n[0] - p[0], n[1] - p[1]); P.set(e.pointerId, n); if (bouge < 5) return;
      const k = 2 ** this.Z; if (!a) { this.cx -= (n[0] - p[0]) / k; this.cy = Math.max(0, Math.min(256, this.cy - (n[1] - p[1]) / k)); this.tracer(); return; }
      this.cx -= (n[0] - p[0]) / 2 / k; this.cy -= (n[1] - p[1]) / 2 / k; this.zoomer(Math.log2(Math.max(1, Math.hypot(n[0] - a[0], n[1] - a[1])) / Math.max(1, Math.hypot(p[0] - a[0], p[1] - a[1]))), (n[0] + a[0]) / 2 - r.left, (n[1] + a[1]) / 2 - r.top);
    });
    v.addEventListener('pointerup', (e) => {
      if (!P.delete(e.pointerId) || bouge >= 5 || P.size) return; const r = v.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, d = 24; for (const q of this.B || []) { const k = Math.hypot(q.x - x, q.y - y); if (k < d) { d = k; b = q; } }
      if (b) { this.choisir(b.e.r.d); dernier = 0; } else if (Date.now() - dernier < 350) { this.zoomer(1, x, y); dernier = 0; } else dernier = Date.now();
    });
    v.addEventListener('pointercancel', (e) => P.delete(e.pointerId));
    v.addEventListener('wheel', (e) => { if (e.target.closest('section')) return; e.preventDefault(); const r = v.getBoundingClientRect(); this.zoomer(-Math.max(-1, Math.min(1, e.deltaY * (e.deltaMode ? 30 : 1) / 240)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  }
  stop() { cancelAnimationFrame(this.film); this.film = 0; }
  async lancerFilm() {
    if (this.film) { this.stop(); this.tracer(); return; } await this.lireJournal(); if (!this.J || this.el.hidden) return;
    let v = this.tt == null || +this.curseur.value >= 1000 ? 0 : +this.curseur.value, t0 = performance.now();   // toute la course en 40 s
    const pas = (n) => { v += (n - t0) / 40; t0 = n; if (v >= 1000) { this.film = 0; this.tt = null; this.tracer(); return; } this.curseur.value = v; this.tt = this.tDe(v); this.film = requestAnimationFrame(pas); this.tracer(); };
    this.film = requestAnimationFrame(pas);
  }
}
