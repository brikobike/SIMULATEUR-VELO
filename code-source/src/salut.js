// Petit mot sympa d'un cycliste virtuel qui nous double, dit à voix haute (pas de bulle, choix de Patrick).
// Voix du système : synthèse vocale du navigateur, ou celle d'Android dans l'APK (SimVelo.say).
// Suit le réglage du son : rien si le son est coupé ou si l'ambiance « nature » est arrêtée.
import { LANG } from './i18n.js';

const MOTS = {
  fr: { tout: ['Salut !', 'Bonjour !', 'Salut, bonne route !', 'Bonne sortie !', 'Allez, bon courage !', 'Belle journée pour rouler !', 'Salut l\'ami !', 'Bonne balade !', 'Coucou !', 'Ça roule ?'],
    monte: ['Allez, courage, ça monte !', 'Accroche-toi, le sommet n\'est pas loin !', 'Ça grimpe, hein !', 'Courage, on y est presque !'],
    plat: ['Belle allure !', 'On se retrouve au café ?'] },
  en: { tout: ['Hi!', 'Hello!', 'Morning!', 'Have a good ride!', 'Hey there!', 'Lovely day for a ride!', 'Keep it up!', 'Enjoy the ride!', 'How\'s it going?'],
    monte: ['Come on, keep going!', 'Nearly at the top!', 'Tough climb, eh!', 'Hang in there!'],
    plat: ['Nice pace!', 'See you at the café?'] },
  de: { tout: ['Hallo!', 'Servus!', 'Grüß dich!', 'Gute Fahrt!', 'Schönen Tag noch!', 'Viel Spaß beim Fahren!', 'Na, alles gut?', 'Weiter so!'],
    monte: ['Durchhalten, gleich oben!', 'Ganz schön steil, was?', 'Komm, du schaffst das!'],
    plat: ['Schönes Tempo!', 'Bis gleich im Café?'] },
  it: { tout: ['Ciao!', 'Buongiorno!', 'Buona pedalata!', 'Buon giro!', 'Bella giornata per pedalare!', 'Forza!', 'Tutto bene?'],
    monte: ['Dai, coraggio, si sale!', 'Quasi in cima!', 'Che salita, eh!', 'Forza, non mollare!'],
    plat: ['Bel ritmo!', 'Ci vediamo al bar?'] },
  es: { tout: ['¡Hola!', '¡Buenos días!', '¡Buena ruta!', '¡Buen paseo!', '¡Qué buen día para rodar!', '¡Ánimo!', '¿Qué tal?'],
    monte: ['¡Ánimo, que sube!', '¡Casi arriba!', '¡Vaya subida, eh!', '¡Vamos, tú puedes!'],
    plat: ['¡Buen ritmo!', '¿Nos vemos en el café?'] },
};
const LOC = { fr: 'fr-FR', en: 'en-GB', de: 'de-DE', it: 'it-IT', es: 'es-ES' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
let last = '';

export function motSympa(grade) {
  const M = MOTS[LANG] || MOTS.fr;
  const pool = grade > 0.04 && Math.random() < 0.55 ? M.monte : grade < 0.02 && Math.random() < 0.2 ? M.plat : M.tout;
  let m = pick(pool); if (m === last) m = pick(pool);
  return (last = m);
}

// voix du navigateur pour la langue de l'appli ; une voix par cycliste (stable), plus aiguë pour les femmes
function voixPour(id) {
  const ss = window.speechSynthesis; if (!ss) return null;
  const lang = (LOC[LANG] || 'fr-FR').slice(0, 2);
  const vs = ss.getVoices().filter(v => (v.lang || '').toLowerCase().startsWith(lang));
  return vs.length ? vs[id % vs.length] : null;
}
if (typeof window !== 'undefined' && window.speechSynthesis) { try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => {}; } catch (e) {} }

// dit le mot ; vol 0..1 ; f = voix de femme
export function dire(texte, { id = 0, f = false, vol = 0.8 } = {}) {
  if (!texte || vol <= 0.02) return;
  const pitch = (f ? 1.25 : 0.88) + ((id * 37) % 10 - 5) * 0.02, rate = 1.02 + ((id * 13) % 7 - 3) * 0.03;
  const nat = window.Capacitor?.Plugins?.SimVelo;
  if (window.Capacitor?.isNativePlatform?.() && nat?.say) { nat.say({ text: texte, lang: LOC[LANG] || 'fr-FR', pitch, rate, volume: vol }).catch(() => {}); return; }
  const ss = window.speechSynthesis; if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = LOC[LANG] || 'fr-FR'; const v = voixPour(id); if (v) u.voice = v;
    u.pitch = pitch; u.rate = rate; u.volume = Math.min(1, vol);
    ss.cancel(); ss.speak(u);
  } catch (e) {}
}
