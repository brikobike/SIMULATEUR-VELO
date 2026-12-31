// « Me prévenir avant mes courses » (demande de Patrick 2026-12-31 : « par mail, ou popup téléphone »), en haut de la page Courses en ligne.
// Le serveur (≥ 1.21, rappels.py) envoie : inscription, la veille, une heure avant, horaire changé, course annulée ; appli ouverte ou non.
import { jeton } from './compte.js';
import { t, LANG } from './i18n.js';
import { activerAlertes, cleAlerte, empechement, permissionAlertes } from './cafe-alertes.js';

const pushNatifIci = () => window.SIMVELO_APP === 'android';

export class Rappels {
  // h : { box, ask, oui, non (question après une inscription), serveur(), cafe(chemin, options) → api du café (abonnement de l'appareil), toast }
  constructor(h) {
    this.h = h; this.v = null;
    h.box.addEventListener('change', (e) => this.change(e.target));
    h.box.addEventListener('click', (e) => { if (e.target.closest('[data-rap=essai]')) this.essai(); });
    h.oui.addEventListener('click', () => { h.ask.hidden = true; this.activer(true); });
    h.non.addEventListener('click', () => { h.ask.hidden = true; });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !h.box.hidden && this.perm === 'bloque') this.charger(); });   // retour des réglages du téléphone
  }
  async api(chemin = '', corps) {
    const r = await fetch(this.h.serveur() + '/api/rappels' + chemin + '?cle=' + encodeURIComponent(cleAlerte()), { method: corps ? 'POST' : 'GET', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + jeton(), ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(t(j.erreur || 'erreur ' + r.status));
    return j;
  }
  async charger() {
    if (!jeton()) { this.h.box.hidden = true; return; }
    try {
      this.v = await this.api();
      let fuseau = ''; try { fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
      // messages dans la langue de l'appli et à l'heure d'ici
      if (this.v.langue !== LANG || (fuseau && this.v.fuseau !== fuseau)) this.v = await this.api('', { langue: LANG, fuseau });
    } catch (e) { this.h.box.hidden = true; return; }     // serveur d'avant la 1.21, ou injoignable
    this.perm = await permissionAlertes(); this.dessiner();
  }
  get actif() { return this.v.telephone && this.v.ici && this.perm === 'ok'; }
  // Juste après une inscription : la question, puis seulement si c'est oui l'autorisation d'Android (il ne la montre que deux fois).
  async proposer() {
    if (!this.v) await this.charger();
    if (!this.v || this.h.box.hidden || this.actif || this.perm === 'bloque' || empechement(this.v.fcm)) return;   // bloqué : expliqué dans le cadre
    this.h.ask.hidden = false; this.h.oui.focus();
  }
  dessiner() {
    const v = this.v, b = this.h.box, raison = empechement(v.fcm), tel = this.actif;
    const non = { fcm: t('Les notifications de l\'appli Android ne sont pas encore prêtes : les e-mails prennent le relais.'),
      apk: t('Installez la nouvelle appli Android pour recevoir les notifications.'),
      installee: t('Notifications : ouvrez cette page sur votre téléphone, ou dans Chrome ou Edge.'),
      ios: t('Notifications sur iPhone : dans Safari, touchez Partager puis « Sur l\'écran d\'accueil », et ouvrez BRIKO-RIDE depuis cette icône. Sinon, les e-mails suffisent.'),
      navigateur: t('Ce navigateur ne reçoit pas de notifications : essayez Chrome.') }[raison];
    b.replaceChildren();
    const el = (n, txt, cl) => { const e = document.createElement(n); if (cl) e.className = cl; if (txt) e.textContent = txt; return e; };
    const case_ = (cle, oui, txt, bloque) => { const l = el('label', '', 'check'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = oui; i.disabled = !!bloque; i.dataset.rap = cle; l.append(i, ' ' + txt); return l; };
    b.append(el('b', '🔔 ' + t('Me prévenir avant mes courses')), el('p', t('La veille et une heure avant le départ, et si l\'horaire change ou si la course est annulée.'), 'st'),
      case_('courriel', v.courriel, t('Par e-mail : {m}', { m: v.email })), case_('telephone', tel, t('Par une notification sur cet appareil, même appli fermée'), raison), case_('annonces', v.annonces, t('M\'annoncer les nouvelles courses par e-mail')));
    if (!raison && this.perm === 'bloque') b.append(el('p', pushNatifIci() ? t('Notifications bloquées par le téléphone. Pour les autoriser : Paramètres > Applications > BRIKO-RIDE ULTRA > Notifications, puis revenez ici et cochez la case.')
      : t('Notifications bloquées pour ce site : autorisez-les dans les réglages du navigateur, puis revenez ici et cochez la case.'), 'st err'));
    if (non) b.append(el('p', non, 'st'));
    if (tel) { const x = el('button', t('Essayer la notification'), 'dev'); x.type = 'button'; x.dataset.rap = 'essai'; b.append(x); }
    if (!v.courriel && !tel) b.append(el('p', t('Rien de coché : vous ne serez prévenu que dans l\'appli.'), 'st'));
    b.hidden = false;
  }
  async activer(oui) {
    try {
      if (oui && !(this.v.ici && this.perm === 'ok')) await activerAlertes(this.h.cafe, this.v, 'courses');
      this.v = await this.api('', { telephone: oui });
      if (oui) this.h.toast(t('Notifications activées sur cet appareil'));
    } catch (e) { this.h.toast(t(e.message), 6); }
    this.perm = await permissionAlertes(); this.dessiner();
  }
  async change(i) {
    const k = i.dataset.rap; if (!k) return; i.disabled = true;
    if (k === 'telephone') return this.activer(i.checked);
    try { this.v = await this.api('', { [k]: i.checked }); } catch (e) { this.h.toast(t(e.message), 6); }
    this.dessiner();
  }
  async essai() {
    try { const r = await this.api('/essai', {}); this.h.toast(r.envoyes ? t('Notification d\'essai envoyée') : t('Aucun appareil n\'a reçu l\'essai'), 4); } catch (e) { this.h.toast(e.message, 5); }
  }
}
