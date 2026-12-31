// Courses longue distance (demande de Patrick, serveur ≥ 1.20.0, voir serveur/raid.py) : le parcours s'ouvre à tous au même
// moment, chacun roule quand il veut pendant des semaines ou des mois, sur n'importe quel parcours.
// - la place (tronçon n, mètre s) est tenue par le serveur : on repart exactement où l'on s'est arrêté, sur n'importe quel appareil ;
// - chaque sortie est une « trace du jour », gardée ici puis envoyée au serveur (réseau coupé : envoyée plus tard, rien n'est perdu) ;
// - à l'arrivée, toutes les traces sont mises bout à bout : la trace totale, pour Strava ;
// - la carte des balises est dans raidmap.js.
import { jeton } from './compte.js';
import { drapeauHtml } from './drapeaux.js';
import { t, LOCALE } from './i18n.js';
import { pretAdd, pretDel, pretList } from './pack.js';
import { Recorder } from './recorder.js';
import { strava } from './strava.js';
import { RaidCarte } from './raidmap.js';

const esc = (s) => String(s ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 0) => Number(v).toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
const jour = (ep, an = true) => new Date(ep * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', ...(an ? { year: 'numeric' } : {}) });
const quand = (ep) => new Date(ep * 1000).toLocaleString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const heures = (s) => s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + String(Math.floor(s / 60) % 60).padStart(2, '0');
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const OUVERTE = 'simvelo:raidsortie';                    // sortie de course en cours : { raid, rid, n, s }
const PLACE = (id) => 'simvelo:raidplace:' + id;         // dernière réponse du serveur sur ma place, pour repartir sans réseau
const ENVOI = (id) => 'simvelo:raidenvoi:' + id;         // organisateur : parcours en cours d'envoi
const apres = (a, b) => a.n > b.n || (a.n === b.n && a.s > b.s);

// ---------------------------------------------------------------- traces en attente d'envoi (gardées même appli fermée)
let dbP = null;
const db = () => dbP || (dbP = new Promise((res, rej) => { const r = indexedDB.open('simvelo-raid', 1); r.onupgradeneeded = () => r.result.createObjectStore('file', { keyPath: 'rid' }); r.onsuccess = () => res(r.result); r.onerror = () => { dbP = null; rej(r.error); }; }));
const file = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const x = d.transaction('file', mode), q = fn(x.objectStore('file')); x.oncomplete = () => res(q?.result); x.onerror = x.onabort = () => rej(x.error); }); };

// points de l'enregistreur → trace du jour (format BRT1 du serveur, 24 octets par point), compressée si le navigateur sait faire
const PT = 24, TETE = 16;
export async function coder(pts) {
  const b = new DataView(new ArrayBuffer(TETE + pts.length * PT)); [66, 82, 84, 49].forEach((c, i) => b.setUint8(i, c));
  b.setUint32(4, pts.length, true); b.setFloat64(8, pts[0][0], true);
  const u16 = (v) => Math.max(0, Math.min(65535, Math.round(v) || 0));
  pts.forEach((q, i) => {
    const o = TETE + i * PT;
    b.setUint32(o, q[0] - pts[0][0], true); b.setInt32(o + 4, Math.round(q[1] * 1e7), true); b.setInt32(o + 8, Math.round(q[2] * 1e7), true);
    b.setUint16(o + 12, u16((q[3] + 500) * 10), true); b.setUint32(o + 14, Math.max(0, Math.round(q[4] * 10)), true); b.setUint16(o + 18, u16(q[5] * 100), true);
    b.setUint16(o + 20, Math.min(32767, u16(q[6])) | (q[9] ? 32768 : 0), true); b.setUint8(o + 22, Math.min(255, u16(q[7]))); b.setUint8(o + 23, Math.min(255, u16(q[8])));
  });
  if (typeof CompressionStream === 'undefined') return b.buffer;
  return new Response(new Blob([b.buffer]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}
export async function decoder(buf) {
  const u = new Uint8Array(buf);
  if (u[0] === 0x1f && u[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const b = new DataView(buf), n = b.getUint32(4, true), t0 = b.getFloat64(8, true), out = new Array(n);
  for (let i = 0; i < n; i++) { const o = TETE + i * PT, w = b.getUint16(o + 20, true); out[i] = [t0 + b.getUint32(o, true), b.getInt32(o + 4, true) / 1e7, b.getInt32(o + 8, true) / 1e7, b.getUint16(o + 12, true) / 10 - 500, b.getUint32(o + 14, true) / 10, b.getUint16(o + 18, true) / 100, w & 32767, b.getUint8(o + 22), b.getUint8(o + 23), w >> 15]; }
  return out;
}

// Trace totale. Strava reçoit une activité de tout le parcours : le temps entre deux sorties (et les pauses) est retiré, sinon l'activité
// durerait des mois et la durée ne tiendrait même pas dans le fichier .fit (50 jours au plus). Elle se termine à l'heure de la dernière
// sortie, donc commence à une autre heure que la première : Strava refuse deux fichiers qui commencent à la même seconde.
// Points regroupés pour rester sous la taille acceptée : moyenne de puissance, cadence et cœur de chaque groupe.
export const POINTS_FIT = 200000;
export class Cumul {
  constructor(total, maxi = POINTS_FIT) { this.pas = Math.max(1, Math.ceil(total / maxi)); this.pts = []; this.t = 0; this.d = 0; this.fin = 0; }
  ajouter(P) {
    let t0 = P[0][0] - 1000, d0 = P[0][4], g = [];
    const clore = () => {
      if (!g.length) return; const q = g[g.length - 1], hr = g.filter(x => x[8] > 0), moy = (L, k) => L.length ? Math.round(L.reduce((a, x) => a + x[k], 0) / L.length) : 0;
      this.pts.push([this.t, q[1], q[2], q[3], Math.round(this.d * 10) / 10, q[5], moy(g, 6), moy(g, 7), moy(hr, 8), 1]); g = [];
    };
    for (const q of P) { const dt = q[0] - t0; this.t += dt > 30000 ? 1000 : Math.max(0, dt); t0 = q[0]; this.d += Math.max(0, q[4] - d0); d0 = q[4]; g.push(q); if (g.length >= this.pas) clore(); }
    clore(); this.fin = Math.max(this.fin, P[P.length - 1][0]);
  }
  recorder(nom) {
    const R = new Recorder(), dec = Math.round((this.fin - this.t) / 1000) * 1000; R.name = nom; R.pts = this.pts; for (const q of R.pts) q[0] = Math.round(q[0]) + dec; return R;
  }
}

// ---------------------------------------------------------------- tracés pour la carte : [lat, lon, m] ; ecart en mètres
export function simplifier(P, ecart, maxi) {
  const kx = Math.cos(P[0][0] * Math.PI / 180) * 111320, X = P.map(p => p[1] * kx), Y = P.map(p => p[0] * 110540);
  for (;; ecart *= 1.5) {
    const garde = new Uint8Array(P.length), pile = [[0, P.length - 1]]; garde[0] = garde[P.length - 1] = 1;
    // boucles et allers-retours : au moins un point tous les 2 km, sinon le départ et l'arrivée confondus feraient une droite
    for (let i = 1, a = 0; i < P.length - 1; i++) if (P[i][2] - P[a][2] > 2000) { garde[i] = 1; pile[pile.length - 1] = [a, i]; pile.push([i, P.length - 1]); a = i; }
    while (pile.length) {
      const [i, j] = pile.pop(); if (j - i < 2) continue;
      const dx = X[j] - X[i], dy = Y[j] - Y[i], L = dx * dx + dy * dy; let bd = ecart * ecart, b = -1;
      for (let m = i + 1; m < j; m++) { const px = X[m] - X[i], py = Y[m] - Y[i], f = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0, d = (px - f * dx) ** 2 + (py - f * dy) ** 2; if (d > bd) { bd = d; b = m; } }
      if (b > 0) { garde[b] = 1; pile.push([i, b], [b, j]); }
    }
    const r = P.filter((p, i) => garde[i]).map(p => [+p[0].toFixed(5), +p[1].toFixed(5), Math.round(p[2])]);
    if (r.length <= maxi) return r;
  }
}

export class Raids {
  // h : { serveur, box, compteOk, ouvrirCompte, pseudo, maillot, sexe, pays, parcours() → liste, lire(e) → tronçon prêt à envoyer,
  //       appareil() → home-trainer connecté ?, materiel(), rouler(libId, s, reprise), etat() → { roule, s, v, n }, enregistreur, relire(rid) → points,
  //       preparer(buf) → { nom, km, extra }, toast }
  constructor(h) {
    this.h = h; this.data = null; this.en = null; this.occupe = ''; this.msg = ''; this.ouvert = {}; this.charges = new Map(); this.refus = [];
    h.box.addEventListener('click', (e) => this.clic(e));
    h.box.addEventListener('toggle', (e) => { if (e.target.classList?.contains('raadm')) this.admOpen = e.target.open; }, true);
    setInterval(() => this.battre(), 5000);
    addEventListener('online', () => this.envoyer());
  }
  async api(chemin, { corps, brut, methode } = {}) {
    const H = jeton() ? { Authorization: 'Bearer ' + jeton() } : {}; if (corps) H['Content-Type'] = 'application/json'; if (brut) H['Content-Type'] = 'application/octet-stream';
    const r = await fetch(this.h.serveur() + '/api/raids' + chemin, { method: methode || (corps || brut ? 'POST' : 'GET'), headers: H, body: brut || (corps ? JSON.stringify(corps) : undefined), cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(t(j.erreur || 'erreur ' + r.status)); e.status = r.status; e.j = j; throw e; }
    return j;
  }
  // ---------------------------------------------------------------- liste
  async charger() {
    try { const d = await this.api(''); this.ok = Array.isArray(d.raids); if (this.ok) this.data = d; } catch (e) { if (e.status === 404) this.ok = false; }   // 404 : serveur d'avant la 1.20
    if (this.ok && !this.en) await this.rattraper();
    this.dessiner(); return this.data;
  }
  dessiner() {
    const b = this.h.box, D = this.data; b.hidden = !this.ok; if (!this.ok || !D) return;
    if (!D.raids.length && !D.admin) { b.hidden = true; return; }
    if (b.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && !this.forcer) return;   // formulaire en cours de saisie
    this.forcer = false;
    const vus = D.raids.filter(r => r.phase !== 'finie').sort((a, c) => a.depart - c.depart), finis = D.raids.filter(r => r.phase === 'finie');
    b.innerHTML = `<b class="mptitle">${esc(t('Courses longue distance'))}</b><p class="st">${esc(t('Le parcours s\'ouvre à tous au même moment, puis chacun roule quand il veut. Votre balise vous attend où vous vous êtes arrêté.'))}</p>`
      + (this.msg ? `<p class="st ok">${esc(this.msg)}</p>` : '') + (this.err ? `<p class="st err">${esc(this.err)}</p>` : '')
      + this.refus.map(m => `<p class="st err">${esc(m)}</p>`).join('')
      + (vus.length ? '' : `<p class="st">${esc(t('Aucune course longue distance annoncée pour le moment.'))}</p>`)
      + vus.concat(finis).map(r => this.carte(r)).join('') + (D.admin ? this.formulaire() : '');
  }
  carte(r) {
    const D = this.data, now = D.maintenant, m = D.miens?.[r.id], enCours = r.phase === 'encours', o = !!this.occupe;
    const dans = r.depart - now, B = (cle, txt, cl = '') => `<button type="button" class="dev ${cl}" data-ra="${cle}" data-id="${r.id}"${o ? ' disabled' : ''}>${esc(txt)}</button>`;
    const chip = { preparation: t('pas encore publiée'), annulee: t('annulée'), finie: t('terminée'), encours: t('en cours') }[r.phase] || (dans < 172800 ? t('dans {h} h', { h: Math.max(1, Math.round(dans / 3600)) }) : t('dans {j} jours', { j: Math.round(dans / 86400) }));
    let b = '';
    if (enCours && m && !m.arrivee) b += B('partir', m.m > 0 ? t('Continuer au km {k}', { k: fmt(m.m / 1000, 1) }) : t('Prendre le départ'), 'crgo');
    if ((enCours || r.phase === 'prevue') && !m) b += B('inscrire', t('S\'inscrire'), 'crgo');
    if (r.phase !== 'preparation') b += B('voir', t('Carte des balises'));
    if (m && m.m > 0) b += B('trace', m.arrivee ? t('Ma trace totale') : t('Mes sorties'));
    if (m && r.phase === 'prevue') b += B('desinscrire', t('Se désinscrire'));
    if (D.admin) {
      if (r.phase === 'preparation') b += B('continuer', t('Continuer l\'envoi et publier'), 'crgo') + B('supprimer', t('Supprimer'), 'libdel');
      else if (r.phase === 'annulee') b += B('supprimer', t('Supprimer'), 'libdel');
      else if (r.phase !== 'finie') b += B('annuler', t('Annuler la course'), 'libdel');
    }
    const p = m ? Math.min(100, m.m / r.m * 100) : 0;
    return `<div class="crcard${m ? ' mine' : ''}"><div class="crh"><b>${esc(r.titre)}</b><span class="crchip${enCours ? ' live' : ''}">${esc(chip)}</span></div>
      <div class="crinfo">${esc(t('Départ : {d}', { d: quand(r.depart) }))}<br>${esc(t('Jusqu\'au {d}', { d: jour(r.fin) }))}<br>${fmt(r.m / 1000)} km${r.dplus ? ' · ' + fmt(r.dplus) + ' m D+' : ''} · ${esc(r.parcours)}<br>${r.inscrits} ${esc(t('inscrit(s)'))}${m ? ' · <b class="crok">' + esc(m.arrivee ? t('vous êtes arrivé') : t('vous êtes inscrit')) + '</b>' : ''}</div>
      ${r.texte ? `<div class="crtxt">${esc(r.texte)}</div>` : ''}${m && r.phase !== 'prevue' ? `<div class="rabar" role="img" aria-label="${fmt(p, 1)} %"><i style="width:${p}%"></i></div><div class="crinfo">${esc(t('{a} km sur {b}', { a: fmt(m.m / 1000, 1), b: fmt(r.m / 1000) }))}</div>` : ''}
      <div class="devrow">${b}</div>${this.occupe === r.id || this.occupe === '*' ? `<p class="st" id="raOcc" role="status">${esc(this.occTxt || '')}</p>` : ''}${this.ouvert[r.id] ? this.mesSorties(r, this.ouvert[r.id]) : ''}</div>`;
  }
  mesSorties(r, M) {
    const S = M.sorties, B = (cle, txt, cl = '') => `<button type="button" class="dev ${cl}" data-ra="${cle}" data-id="${r.id}"${this.occupe ? ' disabled' : ''}>${esc(txt)}</button>`;
    return `<div class="crdet"><table class="crtab"><tr><th>${esc(t('Jour'))}</th><th>${esc(t('Du km au km'))}</th><th>${esc(t('Temps'))}</th></tr>${S.slice().reverse().map(x => `<tr><td>${esc(jour(x.debut, false))}</td><td>${fmt(x.m0 / 1000, 1)} → ${fmt(x.m1 / 1000, 1)}</td><td>${heures(x.sec)}</td></tr>`).join('')}</table></div>
      <div class="devrow">${M.arrivee && strava.available ? B('strava', t('Envoyer la trace totale sur Strava'), 'strava') : ''}${B('fichier', M.arrivee ? t('Enregistrer la trace totale (.fit)') : t('Enregistrer ma trace jusqu\'ici (.fit)'), 'strava')}</div>
      <p class="st">${esc(t('La trace totale réunit toutes vos sorties. Si vos sorties du jour sont déjà sur Strava, les kilomètres y compteront deux fois.'))}</p>`;
  }
  dire(id, txt) { this.occupe = id; this.occTxt = txt; const e = document.getElementById('raOcc'); if (e && id) e.textContent = txt; else { this.forcer = true; this.dessiner(); } }
  // ---------------------------------------------------------------- rouler
  async inscrire(id) { await this.api(`/${id}/inscription`, { corps: { pseudo: this.h.pseudo(), maillot: this.h.maillot(), sexe: this.h.sexe(), pays: this.h.pays() } }); }
  async place(id) {
    try { const m = await this.api(`/${id}/moi`); ls.set(PLACE(id), m); return m; }
    catch (e) { const m = ls.get(PLACE(id)); if (e.status || !m) throw e.status ? e : new Error(t('serveur injoignable')); return m; }   // pas de réseau : dernière place connue
  }
  // identifiant du tronçon prêté sur cet appareil ; téléchargé s'il manque (une seule fois à la fois)
  async troncon(M, n, dire) {
    const x = M.tr.find(y => y.n === n); if (x?.corse) return 'corse';
    const ref = M.id + ':' + n, deja = (await pretList()).find(e => e.src === 'raid' && e.ref === ref); if (deja) return deja.id;
    if (!this.charges.has(ref)) this.charges.set(ref, (async () => {
      const r = await fetch(`${this.h.serveur()}/api/raids/${M.id}/pack/${n}`, { headers: { Authorization: 'Bearer ' + jeton() }, cache: 'no-store' });
      if (!r.ok) throw new Error(t((await r.json().catch(() => ({}))).erreur || 'erreur ' + r.status));
      const tot = +r.headers.get('Content-Length') || x?.octets || 0, rd = r.body.getReader(), L = []; let k = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; L.push(value); k += value.length; if (tot) this.charges.get(ref)?.dire?.(k / tot); }
      if (tot && k !== tot) throw new Error(t('réseau indisponible'));
      const u = new Uint8Array(k); let o = 0; for (const p of L) { u.set(p, o); o += p.length; }
      const i = await this.h.preparer(u.buffer);
      return pretAdd(i.nom, u.buffer, i.km, 'raid', ref, M.fin + 3 * 86400, i.extra);
    })());
    const p = this.charges.get(ref); if (dire) p.dire = dire;
    try { return await p; } finally { this.charges.delete(ref); }
  }
  async partir(id) {
    if (!this.h.compteOk()) { this.h.ouvrirCompte(); return; }
    if (this.h.etat().roule) return;
    if (!this.h.appareil()) { this.h.materiel(); this.h.toast(t('Connectez votre home-trainer : dans cette course, seuls les kilomètres roulés avec lui comptent.'), 7); return; }
    this.err = this.msg = '';
    try {
      this.dire(id, t('Recherche de votre place…')); await this.rattraper(); await this.envoyer();
      const M = await this.place(id);
      if (M.arrivee) { this.dire('', ''); return; }
      if (M.phase !== 'encours') throw new Error(t('course pas ouverte'));
      const lib = await this.troncon(M, M.n, (x) => this.dire(id, t('Téléchargement de votre tronçon : {p} %', { p: Math.round(x * 100) })));
      this.dire('', '');
      await this.lancer(M, lib, M.n, M.s, null);
    } catch (e) { this.err = e.message; this.dire('', ''); }
  }
  async lancer(M, lib, n, s, reprise) {
    this.en = { id: M.id, titre: M.titre, M, n, t: 0, place: 0, sur: 0 };
    try { await this.h.rouler(lib, s, reprise); } catch (e) { this.en = null; throw e; }
    this.garder(); this.battre(true); this.nettoyer(M.id, n); if (n < M.troncons) this.suivant(n + 1);
  }
  // « Reprendre la sortie » du menu : la même sortie continue, sauf si l'on a roulé plus loin entre-temps sur un autre appareil
  async reprendre(o) {
    const M = await this.place(o.raid).catch(() => null), n = o.raidn || 1; if (!M || M.arrivee) return false;
    const lib = o.cur === 'corse' ? 'corse' : (await pretList()).find(e => e.src === 'raid' && e.ref === o.raid + ':' + n)?.id;
    if (!lib || !this.h.appareil() || apres(M, { n, s: o.s + 300 })) { await this.partir(o.raid); return true; }
    await this.lancer(M, lib, n, o.s, o); return true;
  }
  // tronçon n pour l'enchaînement en roulant : son entrée s'il est là, sinon rien (il se télécharge)
  async suivant(n) {
    const e = this.en; if (!e) return null;
    const x = (await pretList()).find(y => y.src === 'raid' && y.ref === e.id + ':' + n); if (x) return x;
    if (!this.charges.has(e.id + ':' + n) && !(Date.now() - (e.essai || 0) < 15000)) { e.essai = Date.now(); this.troncon(e.M, n).catch(() => {}); }
    return null;
  }
  // les tronçons déjà roulés ne restent pas sur l'appareil
  async nettoyer(id, n) { for (const x of await pretList()) if (x.src === 'raid' && x.ref.startsWith(id + ':') && +x.ref.split(':')[1] < n) await pretDel(x.id); }
  async change(n) {   // on vient de passer sur le tronçon n
    if (!this.en) return; const id = this.en.id; this.en.n = n; this.en.essai = 0; this.garder(); await this.battre(true);
    await this.nettoyer(id, n);
    if (this.en && n < this.en.M.troncons) this.suivant(n + 1);
  }
  garder() { const e = this.en, x = this.h.etat(); if (e && x.roule) ls.set(OUVERTE, { raid: e.id, rid: this.h.enregistreur.id, n: e.n, s: Math.round(x.s * 10) / 10 }); }
  // la balise : ma position toutes les 30 s
  async battre(tout = false) {
    const e = this.en, x = this.h.etat(); if (!e || !x.roule || e.vol || (!tout && Date.now() - e.t < 30000)) return;
    e.vol = true; e.t = Date.now();
    try { const r = await this.api(`/${e.id}/direct`, { corps: { n: e.n, s: Math.round(x.s * 10) / 10, v: Math.round(x.v * 100) / 100 } }); e.place = r.place; e.sur = r.sur; e.perdu = false; }
    catch (err) { e.perdu = true; } finally { e.vol = false; }
  }
  // fin de la sortie (Terminer, retour au menu ou arrivée) : la trace du jour est rangée puis envoyée
  async finir(arrivee = false) {
    const e = this.en; if (!e) return null; const x = this.h.etat(), R = this.h.enregistreur; this.en = null;
    const s = arrivee ? 1e6 : Math.round(x.s * 10) / 10, pts = R.pts.slice(), rid = R.id;
    this.dernier = { id: e.id, titre: e.titre, m: arrivee ? e.M.m : null, arrivee, etat: 'envoi' };
    ls.set(OUVERTE, { raid: e.id, rid, n: e.n, s });
    try { if (pts.length > 1) await this.ranger(e.id, rid, e.n, s, pts); ls.set(OUVERTE, null); } catch (err) {}   // rangement impossible : rattraper() réessaiera
    this.api(`/${e.id}/direct`, { corps: { n: e.n, s, stop: 1 } }).catch(() => {});
    ls.set(PLACE(e.id), { ...e.M, n: e.n, s });
    this.dernier.etat = await this.envoyer() ? 'ok' : 'attente';
    await this.charger(); return this.dernier;
  }
  async ranger(raid, rid, n, s, pts) { const data = await coder(pts); await file('readwrite', (f) => f.put({ rid, raid, n, s, data })); }
  // appli fermée ou plantée en roulant : la trace gardée par l'enregistreur est récupérée
  async rattraper() {
    const o = ls.get(OUVERTE); if (!o || this.en || this.h.etat().roule) return;
    const pts = await this.h.relire(o.rid); if (pts?.length > 1) { try { await this.ranger(o.raid, o.rid, o.n, o.s, pts); } catch (e) { return; } }
    ls.set(OUVERTE, null); this.envoyer();
  }
  envoyer() { return this.envoi ||= this._envoyer().finally(() => { this.envoi = null; }); }
  async _envoyer() {
    if (!jeton()) return false; let ok = true; this.refus = [];
    for (const x of (await file('readonly', (f) => f.getAll()).catch(() => [])) || []) {
      try { await this.api(`/${x.raid}/sortie?rid=${x.rid}&n=${x.n}&s=${x.s}`, { brut: x.data }); await file('readwrite', (f) => f.delete(x.rid)); }
      catch (e) { ok = false; if ([400, 403, 409, 413].includes(e.status)) this.refus.push(t('Une sortie n\'a pas pu être comptée : {m}', { m: e.message })); else break; }   // refusée : gardée ici, jamais effacée en silence
    }
    return ok;
  }
  // ---------------------------------------------------------------- trace totale
  async total(id) {
    await this.envoyer(); const M = await this.api(`/${id}/moi`), S = M.sorties; if (!S.length) throw new Error(t('aucune sortie enregistrée'));
    const C = new Cumul(S.reduce((a, x) => a + x.points, 0));
    for (const [i, x] of S.entries()) {
      this.dire(id, t('Assemblage de vos sorties : {a} sur {b}', { a: i + 1, b: S.length }));
      const r = await fetch(`${this.h.serveur()}/api/raids/${id}/sortie/${x.rid}`, { headers: { Authorization: 'Bearer ' + jeton() }, cache: 'no-store' }); if (!r.ok) throw new Error(t('réseau indisponible'));
      C.ajouter(await decoder(await r.arrayBuffer()));
    }
    return { M, R: C.recorder(M.titre), nom: M.titre.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) + '-trace-totale.fit' };
  }
  async totalFichier(id) {
    const { R, nom } = await this.total(id), u = URL.createObjectURL(new Blob([R.toFIT()], { type: 'application/octet-stream' })), a = document.createElement('a');
    a.href = u; a.download = nom; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000);
    this.msg = t('Trace enregistrée : {n}', { n: nom });
  }
  async totalStrava(id) {
    if (!strava.connected) { if (strava.inApp) { this.msg = t('Strava s\'ouvre dans votre navigateur : autorisez l\'accès, puis revenez ici.'); strava.connectApp(() => { this.msg = t('Strava connecté : envoyez maintenant votre trace totale.'); this.forcer = true; this.dessiner(); }); } else strava.connect(); return null; }
    const { M, R, nom } = await this.total(id);
    const url = await strava.upload(R.toFIT(), nom, M.titre, (s) => this.dire(id, s === 'envoi' ? t('Envoi sur Strava…') : t('Strava traite la sortie…')));
    this.msg = t('Trace totale envoyée sur Strava !'); return url;
  }
  // ---------------------------------------------------------------- clics
  async clic(ev) {
    const b = ev.target.closest('[data-ra]'); if (!b || this.occupe) return; const { ra, id } = b.dataset; this.err = this.msg = '';
    try {
      if (ra === 'voir') { this.voir(id); return; }
      if (ra === 'partir') { await this.partir(id); return; }
      if (ra === 'publier') { await this.publier(); return; }
      if (ra === 'inscrire') { if (!this.h.compteOk()) { this.h.ouvrirCompte(); return; } await this.inscrire(id); this.msg = t('Inscription enregistrée.'); if (this.data.raids.find(r => r.id === id)?.phase === 'prevue') this.h.inscrit?.(); }
      else if (ra === 'desinscrire') { if (!confirm(t('Se désinscrire de cette course ?'))) return; await this.api(`/${id}/desinscription`, { methode: 'POST' }); }
      else if (ra === 'trace') { if (this.ouvert[id]) delete this.ouvert[id]; else this.ouvert[id] = await this.api(`/${id}/moi`); }
      else if (ra === 'fichier') { this.dire(id, ''); await this.totalFichier(id); }
      else if (ra === 'strava') { this.dire(id, ''); await this.totalStrava(id); }
      else if (ra === 'annuler') { if (!confirm(t('Annuler cette course pour tout le monde ?'))) return; await this.api(`/${id}/annuler`, { methode: 'POST' }); }
      else if (ra === 'supprimer') { if (!confirm(t('Supprimer cette course et tout ce qu\'elle contient ?'))) return; await this.api(`/${id}/supprimer`, { methode: 'POST' }); }
      else if (ra === 'continuer') await this.envoyerParcours(id);
      this.occupe = ''; this.forcer = true; await this.charger();
    } catch (e) { this.err = /duplicate/i.test(e.message) ? t('Cette sortie est déjà sur Strava.') : e.message; this.dire('', ''); }
  }
  voir(id) { (this.map ||= new RaidCarte({ api: (c) => this.api(c), drapeau: drapeauHtml })).ouvrir(id); }
  // ---------------------------------------------------------------- organisateur
  formulaire() {
    const L = this.parc || []; if (!this.parc && !this.parcEnVol) { this.parcEnVol = true; this.h.parcours().then(l => { this.parc = l; this.parcEnVol = false; this.dessiner(); }); }
    const d = new Date(Date.now() + 86400e3 * 7), d8 = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'), f = new Date(+d); f.setMonth(f.getMonth() + 6);
    return `<details class="more cradm raadm"${this.admOpen ? ' open' : ''}><summary>${esc(t('Organiser une course longue distance'))}</summary>
      <p class="st">${esc(t('N\'importe lequel de vos parcours convient, court ou long. S\'il est en plusieurs tronçons, ils sont prêtés un par un aux participants.'))}</p>
      <div class="row"><label>${esc(t('Parcours'))}<select id="raParc">${L.map((p, i) => `<option value="${i}"${p.manque ? ' disabled' : ''}>${esc(p.nom)} · ${fmt(p.km)} km${p.manque ? ' · ' + esc(t('il manque {n} tronçon(s)', { n: p.manque })) : ''}</option>`).join('')}</select></label></div>
      <div class="row"><label>${esc(t('Nom de la course'))}<input id="raTitre" maxlength="80"></label></div>
      <div class="row"><label>${esc(t('Message aux coureurs'))}<input id="raTexte" maxlength="600" placeholder="${esc(t('facultatif'))}"></label></div>
      <div class="row"><label>${esc(t('Jour du départ'))}<input id="raJour" type="date" value="${d8(d)}"></label><label>${esc(t('Heure du départ'))}<input id="raHeure" type="time" value="10:00"></label><label>${esc(t('Dernier jour'))}<input id="raFin" type="date" value="${d8(f)}"></label></div>
      <div class="devrow"><button type="button" class="dev" data-ra="publier"${this.occupe ? ' disabled' : ''}>${esc(t('Envoyer le parcours et annoncer la course'))}</button></div>${this.occupe === '*' ? `<p class="st" id="raOcc" role="status">${esc(this.occTxt || '')}</p>` : ''}</details>`;
  }
  async publier() {
    const g = (i) => document.getElementById(i), p = this.parc?.[+g('raParc').value], titre = g('raTitre').value.trim(), texte = g('raTexte').value.trim();
    const date = (j, h) => { const [y, m, d] = j.split('-').map(Number), [a, b] = h.split(':').map(Number); return new Date(y, m - 1, d, a, b).getTime() / 1000; };
    const depart = date(g('raJour').value, g('raHeure').value), fin = date(g('raFin').value, '23:59');
    const refus = !p ? t('Choisissez un parcours.') : !titre ? t('Donnez un nom à la course.') : !(depart > Date.now() / 1000 - 3000) ? t('Choisissez une heure de départ dans le futur.') : !(fin > depart + 3600) ? t('Le dernier jour doit être après le départ.') : '';
    if (refus) { this.h.toast(refus, 5); return; }
    if (!confirm(t('Annoncer « {n} », départ {d} ? Tous les utilisateurs de l\'appli la verront.', { n: titre, d: quand(depart) }))) return;
    this.occupe = '*';
    const T = [];
    for (const [i, e] of p.tr.entries()) { this.dire('*', t('Lecture du parcours : tronçon {a} sur {b}', { a: i + 1, b: p.tr.length })); const x = await this.h.lire(e); T.push({ n: i + 1, m0: i ? Math.round((e.km0 || 0) * 1000) : 0, m: x.m, dplus: x.dplus, corse: e.id === 'corse' ? 1 : 0 }); }
    const { id } = await this.api('', { corps: { titre, texte, parcours: p.nom, depart, fin, troncons: T } }); ls.set(ENVOI(id), p.cle);
    await this.envoyerParcours(id);
    this.occupe = ''; this.admOpen = false; this.forcer = true; await this.charger();
  }
  // tronçons envoyés un par un ; coupure ou appli fermée : « Continuer l'envoi » ne renvoie que ce qui manque
  async envoyerParcours(id) {
    this.occupe = '*'; const cle = ls.get(ENVOI(id)), p = (await this.h.parcours()).find(x => x.cle === cle); if (!p) throw new Error(t('Le parcours de cette course n\'est plus dans Mes parcours sur cet appareil.'));
    const { manque } = await this.api(`/${id}/manquants`);
    for (const [i, n] of manque.entries()) {
      this.dire('*', t('Envoi du parcours : tronçon {a} sur {b}', { a: i + 1, b: manque.length }));
      const x = await this.h.lire(p.tr[n - 1], true);
      if (x.data) await this.api(`/${id}/pack/${n}`, { brut: x.data });
      await this.api(`/${id}/trace/${n}`, { corps: { grosse: simplifier(x.pts, 40, 400), fine: simplifier(x.pts, 4, 8000) } });
    }
    await this.api(`/${id}/ouvrir`, { methode: 'POST' }); ls.set(ENVOI(id), null); this.msg = t('Course publiée : elle apparaît chez tous les utilisateurs.');
  }
}
