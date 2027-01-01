// Courses en ligne (serveur ≥ 1.5.0, voir serveur/courses.py).
// - CoursesUI : onglet « Courses » du menu (liste, inscription, résultats, points, et pour l'organisateur seul :
//   créer / annuler une course) + bandeau d'annonce sur l'accueil.
// - CourseLive : la course en direct. Même interface que les groupes (peers, tick, leave…), branchée dans GroupHub :
//   les autres coureurs s'affichent comme les copains d'un groupe. Une requête toutes les 2 à 3 s (serveur mutualisé).
import { jeton } from './compte.js';
import { drapeauHtml, paysOk } from './drapeaux.js';
import { t, LOCALE } from './i18n.js';

export const coursesOk = (v) => { const [a, b] = String(v || '0').split('.').map(Number); return a > 1 || (a === 1 && b >= 5); };
const esc = (s) => String(s ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 0) => Number(v).toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
export const hms = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const quand = (ep) => new Date(ep * 1000).toLocaleString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const CLE = (id) => 'simvelo:course:' + id;             // {cle, dossard} : clé du dossard de cette course sur cet appareil
const PACK = (id) => 'simvelo:coursepack:' + id;        // identifiant du parcours prêté pour la course
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
export const SAS_MIN = 30;                               // la ligne de départ ouvre 30 min avant

async function api(serveur, chemin, { methode = 'GET', corps, auth = true } = {}) {
  const h = {};
  if (corps) h['Content-Type'] = 'application/json';
  if (auth && jeton()) h.Authorization = 'Bearer ' + jeton();
  const r = await fetch(serveur + chemin, { method: methode, headers: h, body: corps ? JSON.stringify(corps) : undefined, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.erreur || ('erreur ' + r.status)); e.status = r.status; throw e; }
  return j;
}

// ---------------------------------------------------------------- course en direct
export class CourseLive {
  constructor(serveur, course, cle, dossard, { name, jersey, sex, tenue = '', pays = '' }) {
    this.serveur = serveur; this.c = course; this.cle = cle; this.dossard = dossard;
    this.name = name; this.jersey = jersey; this.sex = sex; this.tenue = tenue; this.pays = pays;
    this.tenues = {}; this.paysC = {}; this.tenuesT = -1e9;   // tenues personnalisées des coureurs (dossard -> code), relues toutes les 30 s
    this.peers = new Map(); this.rows = []; this.connected = false; this.running = true;
    this.offset = 0; this.bestRtt = 1e9; this.intervalle = 2000; this.lastPub = -1e9; this.enVol = false; this.echecs = 0;
    this.etat = 'prevue'; this.fin = null; this.rank = 0; this.total = 0;
    this.onstatus = null; this.onpeers = null; this.onfinal = null;
    this.url = `${serveur}/api/courses/${course.id}/direct`;
  }
  get active() { return this.running; }
  now() { return Date.now() / 1000 + this.offset; }       // heure du serveur
  get waiting() { return this.now() < this.c.depart; }
  get d0() { return this.c.d0; }
  get d1() { return this.c.d1; }
  leave() {
    if (this.running) {
      const corps = JSON.stringify({ k: this.cle, quitte: 1 });
      try { navigator.sendBeacon?.(this.url, new Blob([corps], { type: 'text/plain' })) || fetch(this.url, { method: 'POST', body: corps, keepalive: true }); } catch (e) {}
    }
    this.running = false; this.connected = false; this.peers.clear(); this.onpeers?.(this.peers);
  }
  async envoyer(corps) {
    this.enVol = true;
    const t0 = Date.now();
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(this.url, { method: 'POST', body: JSON.stringify(corps), headers: { 'Content-Type': 'text/plain' }, signal: ctl.signal, cache: 'no-store' });
      clearTimeout(tm);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(j.erreur || 'erreur ' + r.status); e.status = r.status; throw e; }
      const t1 = Date.now(), rtt = t1 - t0;
      // horloge du serveur : on garde la mesure faite avec l'aller-retour le plus court
      if (j.maintenant && rtt <= this.bestRtt * 1.5) { const off = j.maintenant - (t0 + t1) / 2000; this.offset = rtt < this.bestRtt ? off : this.offset * 0.7 + off * 0.3; this.bestRtt = Math.min(this.bestRtt, rtt); }
      if (j.t0) this.c.depart = j.t0;
      if (j.intervalle >= 500 && j.intervalle <= 30000) this.intervalle = j.intervalle;
      if (!this.connected) { this.connected = true; this.onstatus?.(t('connecté à la course'), 'ok'); }
      this.echecs = 0;
      this.recevoir(j);
    } catch (e) {
      this.echecs++;
      if (this.echecs >= 3) this.connected = false;
      this.onstatus?.(e.status === 403 ? t('dossard refusé : réinscrivez-vous') : t('serveur injoignable, nouvel essai…'), 'err');
    } finally { this.enVol = false; }
  }
  recevoir(j) {
    const now = performance.now(), prev = this.etat;
    this.etat = j.etat || this.etat;
    const rows = j.r || [];
    this.rows = rows; this.total = rows.length;
    const mi = rows.findIndex(x => x[0] === this.dossard);
    this.rank = mi + 1;
    if (mi >= 0 && rows[mi][7] != null) this.finSrv = rows[mi][7];
    const seen = new Set();
    for (const [dos, pseudo, maillot, sexe, d, v, p, f, age] of rows) {
      if (dos === this.dossard) continue;
      const id = 'c' + dos; seen.add(id);
      let q = this.peers.get(id);
      const s = this.c.d0 + d;
      if (!q) { q = { id, s, shown: s }; this.peers.set(id, q); }
      Object.assign(q, { name: String(pseudo || 'Cycliste').slice(0, 20), s, v: f != null ? 0 : +v || 0, power: f != null ? 0 : +p || 0, cad: v > 0.5 ? 85 : 0, jersey: +maillot || 0, k: this.tenues[dos] || '', pays: paysOk(this.paysC[dos]), sex: sexe === 'f' ? 'f' : 'm', paused: f != null || (+v || 0) < 0.3, fin: f, at: now - Math.min(8, +age || 0) * 1000, dos });
    }
    let changed = false;
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); changed = true; }
    this.onpeers?.(this.peers);
    if (this.etat === 'finie' && prev !== 'finie') this.onfinal?.(this);
  }
  // me = { s, v, power, cad, hr, paused, ht }
  async lireTenues() {
    try {
      const r = await fetch(`${this.serveur}/api/courses/${this.c.id}/tenues`, { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); if (j && typeof j.tenues === 'object') this.tenues = j.tenues; if (j && j.pays && typeof j.pays === 'object') this.paysC = j.pays; }
    } catch (e) {}
  }
  tick(dt, me) {
    const now = performance.now();
    if (this.running && now - this.tenuesT > 30000) { this.tenuesT = now; this.lireTenues(); }
    if (this.running && !this.enVol && now - this.lastPub > this.intervalle * (this.echecs ? Math.min(6, 1 + this.echecs) : 1) && this.etat !== 'finie' && this.etat !== 'annulee') {
      this.lastPub = now;
      const corps = { k: this.cle, d: Math.round((me.s - this.c.d0) * 10) / 10, v: Math.round(me.v * 100) / 100, p: Math.round(me.power || 0), c: Math.round(me.cad || 0), h: me.hr || 0, ht: me.ht ? 1 : 0 };
      if (this.fin != null) corps.f = Math.round(this.fin * 100) / 100;
      this.envoyer(corps);
    }
    for (const p of this.peers.values()) {
      const target = Math.min(this.c.d1, p.s + (p.paused ? 0 : p.v * Math.min(6, (now - p.at) / 1000)));
      p.shown += (target - p.shown) * Math.min(1, dt * 3);
    }
  }
}

// ---------------------------------------------------------------- onglet « Courses »
export class CoursesUI {
  // host : { serveur(), box, ban, tabBtn, compteOk(), ouvrirCompte(), pseudo(), maillot(), sexe(), parcoursActuel(), troncon(d0, d1),
  //          courir(course, live), toast(m) }
  constructor(host) {
    this.h = host; this.data = null; this.ok = false; this.ouvert = {}; this.msg = '';
    host.box.addEventListener('click', (e) => this.clic(e));
    host.ban.addEventListener('click', (e) => { if (e.target.closest('[data-ban]')) host.montrer(); });   // le bandeau est hors de la boîte : « Voir » ne faisait rien
  }
  async verifier() {
    try { const r = await fetch(this.h.serveur() + '/api/sante', { cache: 'no-store' }); this.ok = coursesOk((await r.json()).version); } catch (e) { this.ok = false; }
    return this.ok;
  }
  async charger() {
    if (!this.ok && !(await this.verifier())) { this.dessiner(); return null; }
    try { this.data = await api(this.h.serveur(), '/api/courses'); this.err = ''; }
    catch (e) { this.err = e.message; }
    if (this.data) showAdminBits(!!this.data.admin);
    this.dessiner(); this.annonce();
    return this.data;
  }
  mesCourses() { return new Set(this.data?.mes_inscriptions || []); }
  // bandeau en couleur vive sur Rouler seulement (Patrick, 2026-12-31 : pas sur la page des appareils, on oublierait d'appairer le home-trainer) + pastille sur l'onglet : prochaine course dans les 7 jours (ou la mienne qui part bientôt)
  annonce() {
    const D = this.data; const ban = this.h.ban;
    const now = D?.maintenant || Date.now() / 1000, mes = this.mesCourses();
    const prochaines = (D?.courses || []).filter(c => c.etat !== 'sans_pack' && c.depart - now < 7 * 86400);
    const c = prochaines.find(x => mes.has(x.id) && x.depart - now < SAS_MIN * 60) || prochaines[0];
    this.h.tabBtn?.classList.toggle('dot', !!prochaines.length);
    if (!c) { ban.hidden = true; return; }
    const dans = c.depart - now, inscrit = mes.has(c.id);
    const txt = dans < 0 ? t('en cours') : dans < SAS_MIN * 60 && inscrit ? t('départ dans {m} min : rejoignez la ligne !', { m: Math.max(1, Math.ceil(dans / 60)) }) : quand(c.depart);
    const h = `<span>🏁 <b>${esc(c.titre)}</b> · ${esc(txt)} · ${fmt(c.distance / 1000, 1)} km${inscrit ? ' · ' + esc(t('inscrit')) + ' ✔' : ''}</span><button type="button" class="dev" data-ban="1">${esc(t('Voir'))}</button>`;
    if (ban.dataset.h !== h) { ban.innerHTML = h; ban.dataset.h = h; }
    ban.hidden = false;
  }
  carte(c, mes, now, fini) {
    const inscrit = mes.has(c.id), dans = c.depart - now, admin = this.data?.admin;
    const enCours = dans <= 0 && !fini, sas = inscrit && !fini && dans < SAS_MIN * 60 && now < c.depart + c.limite_min * 60;
    const chip = fini ? t('terminée') : c.etat === 'annulee' ? t('annulée') : c.etat === 'sans_pack' ? t('parcours pas encore envoyé') : enCours ? t('en cours') : dans < 3600 ? t('départ dans {m} min', { m: Math.max(1, Math.ceil(dans / 60)) }) : dans < 86400 * 2 ? t('dans {h} h', { h: Math.round(dans / 3600) }) : t('dans {j} jours', { j: Math.round(dans / 86400) });
    let b = '';
    if (!fini && c.etat !== 'annulee' && c.etat !== 'sans_pack') {
      if (sas) b += `<button type="button" class="dev crgo" data-go="${c.id}">🏁 ${esc(enCours ? t('Rejoindre la course') : t('Aller sur la ligne de départ'))}</button>`;
      if (!inscrit && !enCours) b += `<button type="button" class="dev" data-ins="${c.id}">${esc(t('S\'inscrire'))}</button>`;
      if (!inscrit && enCours) b += `<button type="button" class="dev" data-ins="${c.id}">${esc(t('S\'inscrire et partir'))}</button>`;
      if (inscrit && !enCours) b += `<button type="button" class="dev" data-des="${c.id}">${esc(t('Se désinscrire'))}</button>`;
    }
    b += `<button type="button" class="dev" data-det="${c.id}">${esc(this.ouvert[c.id] ? t('Masquer') : fini ? t('Classement') : t('Engagés'))}</button>`;
    if (admin && !fini && c.etat !== 'annulee') b += `<button type="button" class="dev libdel" data-ann="${c.id}">${esc(t('Annuler la course'))}</button>`;
    const det = this.ouvert[c.id] ? `<div class="crdet">${this.detail(this.ouvert[c.id], fini)}</div>` : '';
    return `<div class="crcard${inscrit ? ' mine' : ''}"><div class="crh"><b>${esc(c.titre)}</b><span class="crchip${enCours ? ' live' : ''}">${esc(chip)}</span></div>
      <div class="crinfo">📅 ${esc(quand(c.depart))}<br>📏 ${fmt(c.distance / 1000, 1)} km${c.denivele ? ' · ⛰️ ' + fmt(c.denivele) + ' m D+' : ''} · ${esc(c.parcours || '')} (km ${fmt(c.d0 / 1000, 1)} → ${fmt(c.d1 / 1000, 1)})<br>👥 ${c.inscrits} ${esc(t('inscrit(s)'))}${inscrit ? ' · <b class="crok">' + esc(t('vous êtes inscrit')) + ' ✔</b>' : ''}</div>
      ${c.texte ? `<div class="crtxt">${esc(c.texte)}</div>` : ''}<div class="devrow">${b}</div>${det}</div>`;
  }
  detail(d, fini) {
    if (d === 'load') return esc(t('Chargement…'));
    if (fini && d.resultats) {
      if (!d.resultats.length) return esc(t('Aucun classé.'));
      return '<table class="crtab"><tr><th>#</th><th>' + esc(t('Coureur')) + '</th><th>' + esc(t('Temps')) + '</th><th>' + esc(t('Points')) + '</th></tr>' +
        d.resultats.slice(0, 100).map(r => `<tr${r.dossard === d.mon_dossard ? ' class="me"' : ''}><td>${r.place}</td><td>${drapeauHtml(r.pays)}${esc(r.pseudo)}${r.clavier ? ' <span class="lab">⌨</span>' : ''}</td><td>${r.statut === 'fini' ? hms(r.temps) : esc(t('abandon')) + ' · ' + fmt(r.distance / 1000, 1) + ' km'}</td><td>${r.points || ''}</td></tr>`).join('') + '</table>';
    }
    if (!d.engages?.length) return esc(t('Personne pour l\'instant.'));
    return '<div class="creng">' + d.engages.map(e => `<span${e.dossard === d.mon_dossard ? ' class="me"' : ''}>#${e.dossard} ${drapeauHtml(e.pays)}${esc(e.pseudo)}</span>`).join('') + '</div>';
  }
  dessiner() {
    const box = this.h.box, D = this.data;
    if (!this.ok) { box.innerHTML = `<p class="st">${esc(t('Les courses en ligne arrivent bientôt : le serveur doit d\'abord être mis à jour.'))}</p>`; return; }
    const now = D?.maintenant || Date.now() / 1000, mes = this.mesCourses(), compte = this.h.compteOk();
    let h = `<p class="st">${esc(t('Départ groupé à heure fixe sur une portion de parcours, classement en direct, et des points à l\'arrivée qui se changent en imports de parcours GPX.'))}</p>`;
    if (this.err) h += `<p class="st err">${esc(t('Liste des courses indisponible : {m}', { m: this.err }))}</p>`;
    if (this.msg) h += `<p class="st ok">${esc(this.msg)}</p>`;
    // points
    if (compte && D) {
      const ppi = D.points_par_import || 100, pts = D.points || 0;
      h += `<div class="crpts"><span>⭐ ${esc(t('Mes points'))} : <b>${fmt(pts)}</b> <span class="lab">· ${esc(t('{n} points = 1 import GPX', { n: ppi }))}</span></span><button type="button" class="dev" data-conv="1"${pts < ppi ? ' disabled' : ''}>${esc(t('Convertir en imports'))}</button></div>`;
    } else if (!compte) {
      h += `<div class="crpts"><span>${esc(t('Un compte (gratuit) est nécessaire pour s\'inscrire et gagner des points.'))}</span><button type="button" class="dev" data-acct="1">${esc(t('Se connecter'))}</button></div>`;
    }
    h += `<b class="mptitle">${esc(t('Prochaines courses'))}</b>`;
    const list = D?.courses || [];
    h += list.length ? list.map(c => this.carte(c, mes, now, false)).join('') : `<p class="st">${esc(t('Aucune course annoncée pour le moment.'))}</p>`;
    if (D?.finies?.length) h += `<b class="mptitle">${esc(t('Résultats'))}</b>` + D.finies.map(c => this.carte(c, mes, now, true)).join('');
    if (D?.admin) h += this.formAdmin();
    box.innerHTML = h;
    if (D?.admin) this.majTroncon();
  }
  // ---------------------------------------------------------------- organisateur
  formAdmin() {
    const D = this.data, p = this.h.parcoursActuel();
    const br = (D.brouillons || []).map(c => `<div class="librow"><span class="libname">${esc(c.titre)} · ${esc(c.etat === 'annulee' ? t('annulée') : t('parcours pas encore envoyé'))}</span></div>`).join('');
    const dt = new Date(Date.now() + 86400e3); dt.setMinutes(0, 0, 0); dt.setHours(9);
    const d8 = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    return `<details class="more cradm"${this.admOpen ? ' open' : ''}><summary>👑 ${esc(t('Organiser une course (réservé à l\'organisateur)'))}</summary>
      <p class="st">${esc(t('La course se court sur le parcours chargé : {n}', { n: p ? p.nom : '—' }))}${p && p.kind === 'gpx' ? ' · <b class="err">' + esc(t('fichier GPX : convertissez-le d\'abord en pack (décor réel) pour que tout le monde ait le même parcours.')) + '</b>' : ''}</p>
      <div class="row"><label>${esc(t('Nom de la course'))}<input id="crTitre" maxlength="80" placeholder="${esc(t('Grand Prix du Cap Corse'))}"></label></div>
      <div class="row"><label>${esc(t('Message aux coureurs'))}<input id="crTexte" maxlength="600" placeholder="${esc(t('facultatif'))}"></label></div>
      <div class="row"><label>${esc(t('Jour'))}<input id="crJour" type="date" value="${d8(dt)}"></label><label>${esc(t('Heure du départ'))}<input id="crHeure" type="time" value="09:00"></label><label>${esc(t('Temps limite (h)'))}<input id="crLim" type="number" min="0.5" max="24" step="0.5" value="4"></label></div>
      <div class="row"><label>${esc(t('Départ au km'))}<input id="crD0" type="number" min="0" step="0.1" value="0"></label><label>${esc(t('Arrivée au km'))}<input id="crD1" type="number" min="0.5" step="0.1" value="${p ? fmt(Math.min(p.km, 40), 1).replace(',', '.').replace(/\s/g, '') : 20}"></label></div>
      <p class="st" id="crSeg"></p>
      <div class="devrow"><button type="button" class="dev" data-pub="1"${!p || p.kind === 'gpx' ? ' disabled' : ''}>📣 ${esc(t('Publier et annoncer la course'))}</button></div>
      <p class="st" id="crPubSt"></p>${br}</details>`;
  }
  majTroncon() {
    const el = document.getElementById('crSeg'); if (!el) return;
    const upd = () => {
      const d0 = parseFloat(document.getElementById('crD0').value) * 1000, d1 = parseFloat(document.getElementById('crD1').value) * 1000;
      const s = this.h.troncon(d0, d1);
      el.textContent = s ? t('Portion de course : {km} km · {d} m de D+', { km: fmt(s.dist / 1000, 1), d: fmt(s.dplus) }) : t('Départ et arrivée invalides (500 m au moins, dans le parcours).');
    };
    for (const id of ['crD0', 'crD1']) document.getElementById(id).addEventListener('input', upd);
    upd();
    document.querySelector('.cradm')?.addEventListener('toggle', (e) => { this.admOpen = e.target.open; });
  }
  async publier() {
    const g = (id) => document.getElementById(id), st = g('crPubSt');
    const p = this.h.parcoursActuel(); if (!p || p.kind === 'gpx') return;
    const titre = g('crTitre').value.trim(); if (!titre) { st.textContent = t('Donnez un nom à la course.'); return; }
    const [y, mo, da] = g('crJour').value.split('-').map(Number), [hh, mi] = g('crHeure').value.split(':').map(Number);
    const depart = new Date(y, mo - 1, da, hh, mi).getTime() / 1000;
    if (!(depart > Date.now() / 1000 + 120)) { st.textContent = t('Choisissez une heure de départ dans le futur.'); return; }
    const d0 = parseFloat(g('crD0').value) * 1000, d1 = parseFloat(g('crD1').value) * 1000, seg = this.h.troncon(d0, d1);
    if (!seg) { st.textContent = t('Départ et arrivée invalides (500 m au moins, dans le parcours).'); return; }
    if (!confirm(t('Publier « {n} » le {d} ? Tous les utilisateurs de l\'appli la verront.', { n: titre, d: quand(depart) }))) return;
    const btn = document.querySelector('[data-pub]'); btn.disabled = true;
    try {
      st.textContent = t('Création de la course…');
      const r = await api(this.h.serveur(), '/api/courses', { methode: 'POST', corps: { titre, texte: g('crTexte').value.trim(), depart, d0, d1, longueur_route: p.longueur, denivele: Math.round(seg.dplus), parcours: p.nom, limite_min: Math.round(parseFloat(g('crLim').value || 4) * 60), pack: p.kind === 'corse' ? 'corse' : undefined } });
      if (p.kind !== 'corse') {
        const buf = await p.data();
        await envoyerPack(this.h.serveur(), r.id, buf, (x) => { st.textContent = t('Envoi du parcours : {p} %', { p: Math.round(x * 100) }); });
        ls.set(PACK(r.id), p.libId);    // l'organisateur a déjà ce parcours
      }
      st.textContent = ''; this.msg = t('Course publiée : elle apparaît chez tous les utilisateurs.'); this.admOpen = false;
      await this.charger();
    } catch (e) { st.textContent = t('Publication impossible : {m}', { m: e.message }); btn.disabled = false; }
  }
  // ---------------------------------------------------------------- clics
  async clic(e) {
    const b = e.target.closest('button'); if (!b) return;
    const S = this.h.serveur(), ds = b.dataset;
    try {
      if (ds.acct) { this.h.ouvrirCompte(); return; }
      if (ds.pub) { await this.publier(); return; }
      if (ds.det) {
        if (this.ouvert[ds.det]) { delete this.ouvert[ds.det]; this.dessiner(); return; }
        this.ouvert[ds.det] = 'load'; this.dessiner();
        this.ouvert[ds.det] = await api(S, '/api/courses/' + ds.det); this.dessiner(); return;
      }
      if (ds.ins) {
        if (!this.h.compteOk()) { this.h.ouvrirCompte(); return; }
        b.disabled = true;
        const c = [...(this.data?.courses || [])].find(x => x.id === ds.ins);
        await inscrire(S, ds.ins, this.h);
        this.msg = c && c.pack !== 'corse' ? t('Inscription enregistrée : le parcours vous est prêté pour la course (téléchargé maintenant, effacé après).') : t('Inscription enregistrée.');
        await this.charger();
        if (c && c.depart - Date.now() / 1000 > 600) this.h.inscrit?.();
        if (c) { if (c.depart <= Date.now() / 1000) await this.partir(c); else prepPack(S, c, this.h).catch(() => {}); }   // course déjà partie : « S'inscrire et partir »
        return;
      }
      if (ds.des) {
        if (!confirm(t('Se désinscrire de cette course ?'))) return;
        await api(S, `/api/courses/${ds.des}/desinscription`, { methode: 'POST' }); ls.set(CLE(ds.des), null);
        this.msg = t('Désinscription faite.'); await this.charger(); return;
      }
      if (ds.ann) {
        if (!confirm(t('Annuler cette course pour tout le monde ?'))) return;
        await api(S, `/api/courses/${ds.ann}/annuler`, { methode: 'POST' }); this.msg = t('Course annulée.'); await this.charger(); return;
      }
      if (ds.conv) {
        const D = this.data, ppi = D.points_par_import || 100, max = Math.floor((D.points || 0) / ppi);
        const n = parseInt(prompt(t('Combien d\'imports GPX ? ({n} au plus, {p} points chacun)', { n: max, p: ppi }), String(max)) || '0', 10);
        if (!(n >= 1 && n <= max)) return;
        const r = await api(S, '/api/points/convertir', { methode: 'POST', corps: { imports: n } });
        this.msg = t('{n} import(s) ajouté(s) à votre compte · il vous reste {p} points.', { n, p: r.points }); await this.charger(); return;
      }
      if (ds.go) {
        const c = (this.data?.courses || []).find(x => x.id === ds.go); if (c) await this.partir(c);
      }
    } catch (err) { this.msg = ''; this.err = err.message; this.dessiner(); b.disabled = false; }
  }
  async partir(c) {
    const S = this.h.serveur();
    let k = ls.get(CLE(c.id));
    if (!k) k = await inscrire(S, c.id, this.h);
    else try { k = await inscrire(S, c.id, this.h); } catch (e) {}   // met à jour pseudo, maillot et tenue
    this.msg = t('Téléchargement du parcours de la course…'); this.dessiner();
    const libId = await prepPack(S, c, this.h, (x) => { this.msg = t('Téléchargement du parcours de la course : {p} %', { p: Math.round(x * 100) }); this.dessiner(); });
    this.msg = ''; this.dessiner();
    const live = new CourseLive(S, { ...c }, k.cle, k.dossard, { name: this.h.pseudo(), jersey: this.h.maillot(), sex: this.h.sexe(), tenue: this.h.tenue?.() || '', pays: this.h.pays?.() || '' });
    await this.h.courir(c, live, libId);
  }
}

async function inscrire(S, id, h) {
  const r = await api(S, `/api/courses/${id}/inscription`, { methode: 'POST', corps: { pseudo: h.pseudo(), maillot: h.maillot(), sexe: h.sexe(), tenue: h.tenue?.() || '', pays: h.pays?.() || '' } });
  const k = { cle: r.cle, dossard: r.dossard }; ls.set(CLE(id), k); return k;
}

// parcours de la course : téléchargé une fois, prêté le temps de la course (10.70)
async function prepPack(S, c, h, onProg) {
  if (c.pack === 'corse') return c.parcours === 'Nouvel An 2027 · Cap Corse' ? 'nouvelan' : 'corse';
  const known = ls.get(PACK(c.id));
  if (known && await h.libExiste(known)) return known;
  const r = await fetch(`${S}/api/courses/${c.id}/pack`, { headers: jeton() ? { Authorization: 'Bearer ' + jeton() } : {}, cache: 'no-store' });
  if (r.status === 403) throw new Error(t('inscrivez-vous d\'abord à la course'));
  if (!r.ok) throw new Error(t('parcours de la course introuvable'));
  const tot = +r.headers.get('Content-Length') || c.pack_octets || 0, rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (tot) onProg?.(n / tot); }
  const buf = new Uint8Array(n); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  const id = await h.pretAjout(buf.buffer, c);   // prêté pour la course : pas dans « Mes parcours », effacé ensuite
  ls.set(PACK(c.id), id);
  return id;
}

function envoyerPack(S, id, buf, onProg) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${S}/api/courses/${id}/pack`);
    x.setRequestHeader('Authorization', 'Bearer ' + jeton());
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProg(e.loaded / e.total); };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} x.status === 200 ? res(j) : rej(new Error(j.erreur || 'erreur ' + x.status)); };
    x.onerror = () => rej(new Error(t('réseau indisponible')));
    x.send(buf);
  });
}

// Patrick : statistiques, codes testeurs et vélodrome ne sont visibles que pour l'administrateur (compte listé dans « admins » côté serveur)
export function showAdminBits(on) {
  try { if (on) localStorage.setItem('simvelo:isAdmin', '1'); else localStorage.removeItem('simvelo:isAdmin'); } catch (e) {}
  for (const id of ['statsBox', 'pisteBox']) { const b = document.getElementById(id); if (b) b.hidden = !on; }
}
try { if (localStorage.getItem('simvelo:isAdmin') === '1') queueMicrotask(() => { for (const id of ['statsBox', 'pisteBox']) { const b = document.getElementById(id); if (b) b.hidden = false; } }); } catch (e) {}
