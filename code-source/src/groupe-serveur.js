// Rouler à plusieurs via le serveur de Patrick (remplace le relais MQTT public de multiplayer.js).
// Même interface que la classe Group : join(name, group, routeKey, jersey, serveur, code), leave(), tick(dt, me),
// peers (Map), active, connected, onstatus, onpeers, sex.
// Toutes les secondes : un POST qui envoie ma position et rend celles des autres (pas de connexion permanente,
// ce qu'un hébergement mutualisé n'accepte pas).
// Le salon = SHA-256(parcours | groupe | code secret) : ni le nom du groupe ni le code ne sont envoyés.
import { paysOk } from './drapeaux.js';
export const SERVEUR_GROUPE = 'https://convertir.briko-bike.com';
const TIMEOUT = 15000;
const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

async function salonDe(routeKey, group, code) {
  const txt = `simvelo-groupe-v1|${routeKey}|${norm(group)}|${String(code || '').trim()}`;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export class GroupeServeur {
  constructor() {
    this.id = Math.random().toString(36).slice(2, 10);
    this.peers = new Map(); this.connected = false; this.running = false;
    this.onstatus = null; this.onpeers = null; this.name = ''; this.jersey = 0; this.sex = 'm';
    this.me = null; this.echecs = 0; this.enVol = false; this.lastPub = 0; this.intervalle = 2000;
  }
  get active() { return this.running; }
  async join(name, group, routeKey, jersey, serveur, code) {
    this.leave();
    this.name = String(name || 'Cycliste').slice(0, 20); this.jersey = jersey;
    this.serveur = String(serveur || SERVEUR_GROUPE).replace(/\/$/, '');
    this.running = true; this.echecs = 0;
    this.onstatus?.('connexion…', '');
    this.url = `${this.serveur}/api/groupe/${await salonDe(routeKey, group, code)}`;
  }
  leave() {
    if (this.running && this.url) {
      const corps = JSON.stringify({ id: this.id, m: null });
      try { navigator.sendBeacon?.(this.url, new Blob([corps], { type: 'text/plain' })) || fetch(this.url, { method: 'POST', body: corps, keepalive: true }); } catch (e) {}
    }
    this.running = false; this.connected = false; this.url = null;
    this.peers.clear(); this.onpeers?.(this.peers);
  }
  async envoyer(msg) {
    this.enVol = true;
    const url = this.url;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(url, { method: 'POST', body: JSON.stringify({ id: this.id, m: msg }), headers: { 'Content-Type': 'text/plain' }, signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      const j = await r.json().catch(() => ({}));
      if (url !== this.url) return;                    // groupe quitté entre-temps
      if (!r.ok) throw new Error(j.erreur || 'erreur ' + r.status);
      if (!this.connected) { this.connected = true; this.onstatus?.('connecté au groupe', 'ok'); }
      this.echecs = 0;
      if (j.intervalle >= 500 && j.intervalle <= 30000) this.intervalle = j.intervalle;   // rythme fixé par le serveur
      this.recevoir(j.pairs || {});
    } catch (e) {
      if (url !== this.url) return;
      this.echecs++;
      if (this.connected && this.echecs >= 3) { this.connected = false; }
      this.onstatus?.(this.echecs >= 10 ? 'impossible de joindre le serveur (réseau ?)' : 'serveur injoignable, nouvel essai…', 'err');
    } finally { this.enVol = false; }
  }
  recevoir(pairs) {
    const now = performance.now();
    let changed = false;
    for (const [id, { m, age }] of Object.entries(pairs)) {
      if (!m || typeof m.s !== 'number') continue;
      let p = this.peers.get(id);
      if (!p) { p = { id, s: m.s, shown: m.s }; this.peers.set(id, p); changed = true; }
      p.name = String(m.n || 'Cycliste').slice(0, 20); p.s = m.s; p.v = +m.v || 0; p.power = +m.p || 0; p.cad = +m.c || 0; p.hr = +m.h || 0;
      p.wkg = m.g != null && +m.g >= 0 ? Math.min(30, +m.g) : null; p.pays = paysOk(m.y); p.jersey = (+m.j || 1); p.sex = m.x === 'f' ? 'f' : 'm'; p.paused = !!m.z; p.k = typeof m.k === 'string' ? m.k.slice(0, 100) : ''; p.r = typeof m.r === 'string' ? m.r.slice(0, 12) : ''; p.rn = typeof m.rn === 'string' ? m.rn.slice(0, 30) : '';
      p.at = now - Math.min(5, +age || 0) * 1000;     // âge du message côté serveur
    }
    for (const id of this.peers.keys()) if (!(id in pairs)) { this.peers.delete(id); changed = true; }
    if (changed) this.onpeers?.(this.peers);
  }
  // à chaque image : envoyer (au rythme demandé par le serveur, 2 s par défaut ; plus lentement en cas d'échecs) et mettre à jour les positions estimées
  tick(dt, me) {
    const now = performance.now();
    if (this.running && this.url && !this.enVol && now - this.lastPub > this.intervalle * (this.echecs ? Math.min(8, 1 + this.echecs) : 1)) {
      this.lastPub = now;
      const msg = { n: this.name, s: Math.round(me.s * 10) / 10, v: Math.round(me.v * 100) / 100, p: Math.round(me.power), c: Math.round(me.cad), h: me.hr || 0, j: this.jersey, x: this.sex === 'f' ? 'f' : 'm', z: me.paused ? 1 : 0 };
      if (this.pays) msg.y = this.pays;   // drapeau (drapeaux.js) ; les versions plus anciennes l'ignorent
      if (me.kg > 0) msg.g = Math.round(me.power / me.kg * 10) / 10;   // W/kg pour la liste des participants (le poids lui-même ne part pas)
      if (this.tenue) msg.k = this.tenue;   // tenue et vélo personnalisés (tenue.js)
      if (me.r) { msg.r = me.r; msg.rn = String(me.rn || '').slice(0, 30); }   // parcours roulé (pour signaler un parcours différent)
      this.envoyer(msg);
    }
    let changed = false;
    for (const [id, p] of this.peers) {
      if (now - p.at > TIMEOUT) { this.peers.delete(id); changed = true; continue; }
      const target = p.s + (p.paused ? 0 : p.v * Math.min(6, (now - p.at) / 1000));
      p.shown += (target - p.shown) * Math.min(1, dt * 3);
    }
    if (changed) this.onpeers?.(this.peers);
  }
}
