// Mesure de fréquentation anonyme : pendant une sortie, un petit signal « je roule » par minute au serveur.
// Rien d'autre n'est envoyé (ni position, ni nom, ni réglages). L'identifiant est un nombre au hasard créé par l'appli.
//   presence.debut()  au départ d'une sortie ;  presence.fin()  à l'arrêt ;  presence.serveur = '…' pour changer d'adresse.
const CLE = 'simvelo:presenceId';
const alea = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);

function plateforme() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return /TV|AFT|BRAVIA|SMART-TV/i.test(ua) ? 'tv' : 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/SMART-TV|Tizen|Web0S|AppleTV/i.test(ua)) return 'tv';
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return 'pc';
  return 'autre';
}

function idAppli() {
  try {
    let v = JSON.parse(localStorage.getItem(CLE) || 'null');
    // nouvel identifiant tous les 13 mois au plus (recommandation CNIL pour la mesure d'audience)
    if (!v || Date.now() - v.cree > 395 * 86400e3) { v = { id: alea(), cree: Date.now() }; localStorage.setItem(CLE, JSON.stringify(v)); }
    return v.id;
  } catch (e) { return alea(); }
}

// 11.09 (demande Patrick : « 45 cyclistes alors que j'ai partagé à 5 personnes ») : ne pas compter
//  - les navigateurs pilotés par un robot (captures et essais automatiques : navigator.webdriver / HeadlessChrome),
//    car chacun démarre sans mémoire et crée un nouvel identifiant à chaque lancement ;
//  - les appareils de l'administrateur (simvelo:isAdmin), pour que les essais de Patrick ne gonflent pas les chiffres.
function nePasCompter() {
  try {
    if (navigator.webdriver || /HeadlessChrome|Playwright|Puppeteer/i.test(navigator.userAgent || '')) return true;
    if (localStorage.getItem('simvelo:isAdmin') === '1') return true;
  } catch (e) {}
  return false;
}

export const presence = {
  serveur: 'https://convertir.briko-bike.com',
  version: '',
  actif: true,          // false : n'envoie rien (option « ne pas compter mes sorties » si on veut l'ajouter)
  _t: null, _s: null,
  _envoyer(extra = {}) {
    if (!this.actif || !this._s || nePasCompter()) return;
    const corps = JSON.stringify({ id: idAppli(), s: this._s, p: plateforme(), v: this.version, ...extra });
    const url = this.serveur.replace(/\/$/, '') + '/api/presence';
    try {
      if (extra.fin && navigator.sendBeacon) navigator.sendBeacon(url, new Blob([corps], { type: 'text/plain' }));
      else fetch(url, { method: 'POST', body: corps, headers: { 'Content-Type': 'text/plain' }, keepalive: true }).catch(() => {});
    } catch (e) {}
  },
  debut() {
    if (this._t) return;
    this._s = alea();
    this._envoyer();
    this._t = setInterval(() => this._envoyer(), 60000);
    this._quitte = () => this.fin();
    addEventListener('pagehide', this._quitte);
  },
  fin() {
    if (!this._t) return;
    clearInterval(this._t); this._t = null;
    this._envoyer({ fin: 1 }); this._s = null;
    removeEventListener('pagehide', this._quitte);
  },
};
