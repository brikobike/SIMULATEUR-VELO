// Café, onglet Copains : « 🔔 Alertes quand un copain part rouler » (12.76, demande Patrick 2026-12-28).
// Reçues même appli fermée (serveur 1.14.0, alertes.py) :
//   - appli Android récente : vraie notification Android (Firebase, plugin PushNotifications de Capacitor) ;
//   - navigateurs : Web Push avec le service worker alertes-sw.js (aucune mise en cache) ;
//   - iPhone : seulement depuis l'icône de l'écran d'accueil (iOS 16.4+), Safari ne le permet pas ailleurs.
// Chacun coche les copains dont il veut l'alerte (tous par défaut).

const hote = () => { try { return window.parent !== window && window.parent.Capacitor ? window.parent : window; } catch (e) { return window; } };
const appli = () => { try { return window.SIMVELO_APP || (window.parent !== window && window.parent.SIMVELO_APP) || ''; } catch (e) { return window.SIMVELO_APP || ''; } };
const pushNatif = () => { const C = hote().Capacitor; return C?.isPluginAvailable?.('PushNotifications') ? C.Plugins.PushNotifications : null; };
const webPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !appli();
const iosHorsIcone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
const CLE = 'simvelo:alerteCle';
const memo = (v) => { try { if (v === undefined) return localStorage.getItem(CLE) || ''; v ? localStorage.setItem(CLE, v) : localStorage.removeItem(CLE); } catch (e) { return ''; } };
const b64 = (s) => { const t = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(t, (c) => c.charCodeAt(0)); };

// Cet appareil peut-il recevoir des notifications ? '' : oui ; sinon la raison (chaque page a son texte). fcm : serveur prêt pour l'appli Android.
export function empechement(fcm) {
  if (pushNatif()) return fcm ? '' : 'fcm';
  if (appli() === 'android') return 'apk';
  if (appli()) return 'installee';
  if (iosHorsIcone()) return 'ios';
  return webPossible() ? '' : 'navigateur';
}
// Autorisation du téléphone ou du navigateur : 'ok', 'demander' (jamais demandée : Android 13 et plus affiche déjà « Bloqué »), 'bloque' (refusée :
// seule la personne peut la rendre, dans ses réglages). Android la retire aussi tout seul quand l'appli reste longtemps inutilisée.
export async function permissionAlertes() {
  const P = pushNatif(); let p;
  try { p = P ? (await P.checkPermissions()).receive : window.Notification?.permission; } catch (e) {}
  return p === 'granted' ? 'ok' : p === 'denied' ? 'bloque' : 'demander';
}
export const cleAlerte = () => memo();
// usage : 'tout' (café : copains et courses) ou 'courses' (rappels de course seulement)
export const activerAlertes = (api, r, usage) => { const P = pushNatif(); return P ? activerNatif(api, P, usage) : activerWeb(api, r.vapid, usage); };

async function activerWeb(api, vapid, usage) {
  if (Notification.permission === 'denied') throw new Error('les notifications sont bloquées pour ce site : autorisez-les dans les réglages du navigateur');
  if (await Notification.requestPermission() !== 'granted') throw new Error('notifications refusées');
  const reg = await navigator.serviceWorker.register('alertes-sw.js', { scope: './' });
  await navigator.serviceWorker.ready;
  let ab = await reg.pushManager.getSubscription();
  if (!ab) ab = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(vapid) });
  await api('/alertes/abonner', { methode: 'POST', corps: { genre: 'web', abonnement: ab.toJSON(), appareil: navigator.platform || '', usage } });
  memo(ab.endpoint);
}

const canaux = async (P) => { try { await P.createChannel?.({ id: 'courses', name: 'Rappels de course', importance: 4, visibility: 1 }); } catch (e) {} };
function activerNatif(api, P, usage) {
  return new Promise(async (ok, ko) => {
    try {
      const perm = await P.requestPermissions();
      if (perm.receive !== 'granted') return ko(new Error('notifications refusées : autorisez-les dans les réglages Android de l\'appli'));
      try { await P.createChannel?.({ id: 'copains', name: 'Copains qui partent rouler', importance: 4, visibility: 1 }); } catch (e) {}
      await canaux(P);
      const fini = setTimeout(() => ko(new Error('pas de réponse de Google (Firebase)')), 15000);
      const l1 = await P.addListener('registration', async (t) => {
        clearTimeout(fini); l1.remove?.(); l2.remove?.();
        try { await api('/alertes/abonner', { methode: 'POST', corps: { genre: 'fcm', jeton: t.value, appareil: 'android', usage } }); memo(t.value); ok(); } catch (e) { ko(e); }
      });
      const l2 = await P.addListener('registrationError', (e) => { clearTimeout(fini); l1.remove?.(); l2.remove?.(); ko(new Error(e?.error || 'Firebase indisponible')); });
      await P.register();
    } catch (e) { ko(e); }
  });
}

// À chaque ouverture (appli ou café) : l'adresse d'envoi de cet appareil est renvoyée au serveur. Google et les navigateurs la changent
// parfois (mise à jour, réinstallation, longue inactivité) ; l'ancienne ne reçoit plus rien, et rien ne le signalait.
// Ne fait rien si les alertes n'ont pas été activées ici, ou si l'autorisation a été retirée. Ne demande jamais d'autorisation.
export async function entretenirAlertes(api) {
  const ancien = memo(); if (!ancien || window.__alerteEntretien) return;
  window.__alerteEntretien = 1;
  const garder = async (corps, cle) => {
    await api('/alertes/abonner', { methode: 'POST', corps: { ...corps, ancien } });
    if (memo() !== ancien) return;   // coupées ou réactivées entre-temps
    memo(cle);
    if (cle !== ancien) await api('/alertes/desabonner', { methode: 'POST', corps: { cle: ancien } });
  };
  try {
    const P = pushNatif();
    if (P) {
      if ((await P.checkPermissions()).receive !== 'granted') return;
      await canaux(P);
      const l = await P.addListener('registration', (t) => { l.remove?.(); garder({ genre: 'fcm', jeton: t.value, appareil: 'android' }, t.value).catch(() => {}); });
      await P.register();
    } else if (webPossible() && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker.register('alertes-sw.js', { scope: './' });
      await navigator.serviceWorker.ready;
      const ab = await reg.pushManager.getSubscription()
        || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64((await api('/alertes')).vapid) });
      await garder({ genre: 'web', abonnement: ab.toJSON(), appareil: navigator.platform || '' }, ab.endpoint);
    }
  } catch (e) {}
}

// Toucher une alerte dans l'appli Android : ouvrir le café (une fois par chargement de page)
export function ecouterOuvertures(ouvrir) {
  const P = pushNatif(); if (!P || window.__alerteEcoute) return;
  window.__alerteEcoute = 1;
  P.addListener('pushNotificationActionPerformed', () => ouvrir?.()).catch?.(() => {});
}

export function carteAlertes(h, api, toast) {
  const etat = h('p', { class: 'small mute', style: 'margin:6px 0 10px' }, 'Chargement…');
  const actes = h('div', { class: 'acts' }), liste = h('div', { class: 'pals' });
  const carte = h('div', { class: 'card alertes' }, h('h2', {}, '🔔 Alertes quand un copain part rouler'), etat, actes, liste);
  const dessiner = async () => {
    let r;
    try { r = await api('/alertes?cle=' + encodeURIComponent(memo())); }
    catch (e) { etat.textContent = e.status === 404 ? 'Le serveur doit être mis à jour pour envoyer les alertes.' : 'Alertes indisponibles : ' + e.message; actes.replaceChildren(); return; }
    const ici = r.ici;
    const raison = empechement(r.fcm), possible = !raison;
    const pourquoi = { fcm: 'Les alertes de l\'appli Android arrivent bientôt (réglage en cours côté serveur).',
      apk: 'Installez la nouvelle appli Android pour recevoir les alertes, même appli fermée.',
      installee: 'Sur ordinateur, les alertes se reçoivent dans Chrome, Edge ou Safari (ouvrez le café dans le navigateur).',
      ios: 'Sur iPhone : dans Safari, touchez Partager puis « Sur l\'écran d\'accueil », ouvrez BRIKO-RIDE depuis cette icône, puis revenez ici.',
      navigateur: 'Ce navigateur ne sait pas recevoir d\'alertes. Essayez Chrome.' }[raison] || '';
    etat.textContent = ici ? '✓ Activées sur cet appareil : vous êtes prévenu dès qu\'un copain coché commence sa sortie, même appli fermée.'
      : possible ? 'Recevez une notification dès qu\'un copain commence sa sortie, même quand l\'appli est fermée.' : pourquoi;
    const btns = [];
    if (possible && !ici) btns.push(h('button', { class: 'main', onclick: async (e) => {
      e.target.disabled = true;
      try { await activerAlertes(api, r, 'tout'); toast('🔔 Alertes activées'); await dessiner(); }
      catch (x) { toast(x.message, 5); e.target.disabled = false; }
    } }, '🔔 Activer sur cet appareil'));
    if (ici) {
      btns.push(h('button', { class: 'ghost', onclick: async () => { try { const x = await api('/alertes/essai', { methode: 'POST' }); toast(x.envoyes ? 'Alerte d\'essai envoyée' : 'Aucun appareil n\'a reçu l\'essai', 4); } catch (e) { toast(e.message); } } }, 'Essayer'));
      btns.push(h('button', { class: 'ghost', onclick: async () => {
        try { await api('/alertes/desabonner', { methode: 'POST', corps: { cle: memo() } }); } catch (e) {}
        try { (await (await navigator.serviceWorker?.getRegistration('./'))?.pushManager.getSubscription())?.unsubscribe(); } catch (e) {}
        memo(null); toast('Alertes coupées sur cet appareil'); dessiner();
      } }, 'Couper ici'));
    }
    actes.replaceChildren(...btns);
    liste.replaceChildren(...(r.copains.length && (ici || r.appareils) ? [h('p', { class: 'small mute', style: 'margin:12px 0 4px' }, 'Prévenez-moi pour :'),
      ...r.copains.map((c) => { const cb = h('input', { type: 'checkbox' }); cb.checked = c.actif;
        cb.addEventListener('change', async () => { try { await api('/alertes/copain', { methode: 'POST', corps: { pseudo: c.pseudo, actif: cb.checked } }); } catch (e) { cb.checked = !cb.checked; toast(e.message); } });
        return h('label', { class: 'pal alerte' }, cb, h('b', {}, c.pseudo)); })] : []));
  };
  dessiner();
  return carte;
}
