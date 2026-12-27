// Mesure de fréquentation anonyme : pendant une sortie, un petit signal « je roule » par minute au serveur.
// 12.74 : et, une fois par jour au plus, un signal « appli ouverte », même sans rouler (ouverture()).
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

// 12.74 (Patrick : « Peut-on savoir le nombre de personnes qui ont utilisé l'application ») : appareils qui ouvrent l'appli.
// Au plus un signal par jour et par appareil ; retenu seulement si le serveur (≥ 1.13.7) l'a reçu, sinon on réessaie à l'ouverture suivante.
// « n » = première fois sur cet appareil : le serveur tient ainsi un total sans garder les identifiants.
const CLE_OUV = 'simvelo:ouverture';
const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
let ouvEnCours = false;
async function ouverture() {
  if (ouvEnCours || document.visibilityState === 'hidden' || nePasCompter() || /bot\b|crawl|spider|facebookexternalhit/i.test(navigator.userAgent || '')) return;
  ouvEnCours = true;
  try {
    const vu = localStorage.getItem(CLE_OUV), jour = aujourdhui();      // sans stockage possible : pas compté, plutôt que compté à chaque fois
    if (vu === jour) return;
    localStorage.setItem(CLE_OUV, vu || '');
    let p = plateforme(); if (p === 'pc' && /Macintosh/.test(navigator.userAgent)) p = 'mac';
    const r = await fetch(presence.serveur.replace(/\/$/, '') + '/api/ouverture', { method: 'POST', body: JSON.stringify({ id: idAppli(), p, n: vu ? 0 : 1 }), headers: { 'Content-Type': 'text/plain' } });
    if (r.ok) localStorage.setItem(CLE_OUV, jour);
  } catch (e) {} finally { ouvEnCours = false; }
}

export const presence = {
  // à l'ouverture de la page, puis au retour dessus (appli laissée ouverte d'un jour à l'autre)
  ouverte(serveur) {
    this.serveur = serveur;
    ouverture();
    document.addEventListener('visibilitychange', ouverture);
  },
  serveur: 'https://convertir.briko-bike.com',
  version: '',
  actif: true,          // false : n'envoie rien (option « ne pas compter mes sorties » si on veut l'ajouter)
  _t: null, _s: null,
  _envoyer(extra = {}) {
    if (!this.actif || !this._s || nePasCompter()) return;
    const corps = JSON.stringify({ id: idAppli(), s: this._s, p: plateforme(), v: this.version, ...extra });
    const url = this.serveur.replace(/\/$/, '') + '/api/presence';
    try {
      if (extra.fin && navigator.sendBeacon?.(url, new Blob([corps], { type: 'text/plain' }))) return;
      fetch(url, { method: 'POST', body: corps, headers: { 'Content-Type': 'text/plain' }, keepalive: true }).catch(() => {});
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
