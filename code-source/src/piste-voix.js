// 🎤 Se placer sur la piste à la voix (demande de Patrick, 2026-12-23) : « monte », « descends », « corde », « rouge », « bleue », « milieu », « balustrade ».
// Reconnaissance vocale du navigateur (Chrome, Edge). L'appli Android (WebView) et les applis de bureau (Electron) ne l'ont pas.

// Ordres reconnus dans une phrase, dans l'ordre où ils sont dits : +1 / -1 = d'un couloir, { ligne } = va directement au couloir (0 à 4).
// Les mots proches que la dictée entend souvent à la place (« montre », « d'accord ») sont acceptés : on n'attend ici que ces ordres-là.
const ORDRES = [
  [/arrete[rsz]? (?:de filmer|la video|le film|la camera)|stop (?:video|camera)/, { action: 'coupe' }], [/filme[rsz]?|enregistre[rsz]?/, { action: 'film' }], [/photos?/, { action: 'photo' }],   // caméra
  [/tout en haut|balustrade|barriere|sommet/, { ligne: 4 }],
  [/tout en bas/, { ligne: 0 }],
  [/(?:mont(?:e|es|er|ez|ee|ent|re|res)|remont(?:e|es|er|ez)) (?:(?:un peu|encore|plus|en|vers le) )*haut/, 1],
  [/(?:re)?descen[a-z]* (?:(?:un peu|encore|plus|en|vers le) )*bas/, -1],
  [/mont(?:e|es|er|ez|ee|ent|re|res)|remont(?:e|es|er|ez)|(?:plus|en) haut/, 1],
  [/(?:re)?descen[a-z]*|des cents?|plonge[a-z]*|plus bas/, -1],
  [/cordes?|(?:d )?accord|noire?s?|en bas/, { ligne: 0 }],
  [/rouges?/, { ligne: 1 }], [/bleue?s?/, { ligne: 2 }], [/milieux?/, { ligne: 3 }],
];
const TOUT = new RegExp('\\b(?:' + ORDRES.map(([r]) => '(' + r.source + ')').join('|') + ')\\b', 'g');
export function comprendre(texte) {
  const t = String(texte).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ');
  return [...t.matchAll(TOUT)].map(m => ORDRES[m.slice(1).findIndex(x => x !== undefined)][1]);
}

const UA = typeof navigator === 'undefined' ? '' : navigator.userAgent;
export const voixPossible = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition) && !/Electron/i.test(UA) && !window.Capacitor?.isNativePlatform?.();

export class Voix {
  constructor({ ordre, entendu, etat }) { Object.assign(this, { ordre, entendu, etat }); this.actif = false; this.rec = null; this.rates = 0; }
  demarrer() { if (this.actif) return; this.actif = true; this.rates = 0; this.ecouter(); }
  arreter(raison = '') { this.actif = false; clearTimeout(this.relance); const r = this.rec; this.rec = null; try { r?.abort(); } catch (e) {} this.etat(false, raison); }
  ecouter() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition, r = this.rec = new R(), debut = Date.now(); let faits = [], attente = 0, utile = false;
    r.lang = 'fr-FR'; r.interimResults = true; r.maxAlternatives = 1;
    r.continuous = !/Android/i.test(UA);   // Chrome Android répète les phrases en écoute continue : une phrase à la fois, puis on relance
    r.onstart = () => { if (this.rec === r) this.etat(true, ''); };
    r.onresult = (e) => {
      if (this.rec !== r) return; utile = true;
      // on agit dès le texte provisoire (sans attendre la fin de la phrase), et chaque ordre une seule fois. Chrome coupe souvent le provisoire
      // en deux résultats, et un mot passe de l'un à l'autre : on compte donc sur tout le provisoire réuni (attente = ordres déjà exécutés dedans).
      let prov = '', vu = '';
      for (let i = 0; i < e.results.length; i++) {
        const texte = e.results[i][0].transcript; if (i >= e.resultIndex) vu += ' ' + texte;
        if (!e.results[i].isFinal) { prov += ' ' + texte; continue; }
        const l = comprendre(texte), n = faits[i] ?? attente; if (faits[i] == null) attente = Math.max(0, attente - l.length);
        for (const o of l.slice(n)) this.ordre(o); faits[i] = Math.max(faits[i] || 0, l.length);
      }
      const l = comprendre(prov); for (const o of l.slice(attente)) this.ordre(o); attente = prov ? Math.max(attente, l.length) : 0;
      vu = vu.trim(); if (vu) this.entendu(vu, comprendre(vu).length > 0);
    };
    r.onerror = (e) => {
      if (this.rec !== r) return;
      const x = { 'not-allowed': 'Micro refusé : autorise-le dans le navigateur', 'service-not-allowed': 'Reconnaissance vocale refusée par le navigateur', 'audio-capture': 'Aucun micro trouvé', 'language-not-supported': 'Français non disponible dans ce navigateur' }[e.error]; if (x) this.arreter(x);
      else if (e.error === 'network') this.reseau = true;
    };
    r.onend = () => {   // le navigateur coupe de lui-même après un silence : on relance
      if (this.rec !== r || !this.actif) return;
      this.rates = utile || Date.now() - debut > 2500 ? 0 : this.rates + 1;
      if (this.rates >= 6) return this.arreter(this.reseau ? 'Commande vocale coupée : pas de liaison Internet' : 'Commande vocale coupée par le navigateur');
      this.reseau = false; this.relance = setTimeout(() => this.ecouter(), (utile ? 0 : 150) + 400 * this.rates);
    };
    try { r.start(); } catch (e) { this.arreter('La commande vocale ne démarre pas : ' + (e?.message || e)); }
  }
}
