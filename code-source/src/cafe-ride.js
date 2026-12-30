// Briko-ride café (11.13), côté appli qui roule : pendant une sortie avec un compte connecté, l'état part au serveur
// toutes les 15 s (le téléphone du même compte passe alors en café, les copains voient qui roule) et les messages
// du fil de la sortie reviennent pour s'afficher à l'écran. Rien n'est envoyé sans compte.
import { jeton } from './compte.js';
import { monPays, paysChoisi } from './drapeaux.js';
import { api, appareil, plateforme } from './cafe-api.js';

export class CafeRide {
  constructor({ etat, trace, cleTrace, onMessages, onEtat }) { this.onEtat = onEtat || (() => {}); this.panne = null; this.etat = etat; this.trace = trace; this.cleTrace = cleTrace; this.cle = undefined; this.traceOk = false; this.onMessages = onMessages; this.t = null; this.depuis = 0; this.premier = true; }
  get actif() { return !!this.t; }
  debut() {
    if (this.t || !jeton()) return;
    this.depuis = 0; this.premier = true; this.traceOk = false; this.panne = null;
    this.envoyer();
    this.t = setInterval(() => this.envoyer(), 15000);
  }
  async envoyer() {
    if (!jeton()) return this.arret();
    try {
      const e = this.etat();
      // tracé du parcours (pour la carte des copains) : envoyé seulement si le serveur ne l'a pas encore pour cette sortie
      // 11.53 (Patrick : copain sur les 7 Majeurs montré sur le tracé du Cap Corse) : si le parcours chargé a changé
      // depuis l'envoi du tracé (parcours remplacé après le départ, reprise, tronçon suivant…), on renvoie le bon tracé
      const cle = this.cleTrace ? this.cleTrace() : null;
      if (cle !== this.cle) { this.cle = cle; this.traceOk = false; }
      if (!this.traceOk && this.trace) { const tr = this.trace(); if (tr) e.trace = tr; }
      const r = await api('/statut', { methode: 'POST', corps: { appareil: appareil(), plateforme: plateforme(), depuis: this.depuis, ...(paysChoisi() ? { pays: monPays() } : {}), ...e } });
      if (!Array.isArray(r.messages)) throw new Error('réponse incomplète');   // coupée en route : sinon les messages d'avant le départ passaient ensuite pour nouveaux
      if (this.panne) { this.panne = null; this.onEtat('ok'); }
      this.traceOk = r.trace_ok !== false;
      const m = (r.messages || []).filter((x) => !(x.id <= this.depuis));   // réseau lent : deux réponses qui se croisent ne donnent pas deux fois le même message
      if (m.length) {
        this.depuis = m[m.length - 1].id;
        // au premier envoi (reprise de sortie) : pas de rafale d'anciens messages, seulement le dernier
        this.onMessages(this.premier ? m.slice(-1) : m, this.premier);
      }
      this.premier = false;
    } catch (err) {
      // avant : silence complet, et un seul 404 (serveur en cours de mise à jour) coupait le café jusqu'au rechargement de la page.
      // Maintenant on réessaie toujours, et on dit une fois ce qui ne passe pas (journal ; à l'écran si le compte est déconnecté).
      const panne = String(err.status || err.message || err);
      if (panne !== this.panne) { this.panne = panne; this.onEtat(err.status === 401 ? 'deconnecte' : 'panne', panne); }
      if (err.status === 401) this.arret();
    }
  }
  arret() { clearInterval(this.t); this.t = null; }
  fin(resume) {
    if (!this.t) return;
    this.arret();
    api('/fin', { methode: 'POST', corps: { appareil: appareil(), ...(resume || {}) } }).catch(() => {});
  }
}
