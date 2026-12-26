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

// sexe d'une voix du navigateur d'après son nom (l'API ne le donne pas) : '' = inconnu
const FEM = /female|femme|weiblich|femmin|mujer|amélie|amelie|audrey|aurélie|aurelie|denise|julie|hortense|virginie|marie|céline|celine|léa\b|brigitte|coralie|eloise|éloïse|jacqueline|josephine|yvette|ariane|charline|vivienne|sylvie|chantal|caroline|samantha|karen|moira|tessa|victoria|serena|kate|susan|hazel|zira|aria|jenny|libby|sonia|maisie|anna|petra|katja|helena|hedda|elsa|alice|federica|paola|isabella|monica|mónica|paulina|laura|lucia|elvira|conchita|marisol|sabina|ximena|dalia|seraphina|vicki|gisela|amala|louisa|tanja|giselle|fiamma|imelda|irma|palmira|pierina|abril|estrella|irene|lia\b|nuria|triana|vera|eloise|yvonne|coralie|juliette|celeste|charlotte|clara|amandine|manon|google français|google deutsch|google italiano|google español/i;
const MASC = /\bmale\b|homme|männlich|maschil|hombre|thomas|henri|paul\b|claude|nicolas|daniel|jacques|rémy|remy|alain|antoine|fabrice|jean\b|mathieu|gérard|gerard|guillaume|yves|eddy|reed|grandpa|rocko|fred\b|ralph|albert|arthur|oliver|george|ryan|guy\b|david|mark\b|stefan|conrad|killian|markus|yannick|luca\b|cosimo|diego|giorgio|jorge|alvaro|álvaro|pablo|raul|raúl|juan\b|alessio|benigno|calimero|gianni|lisandro|rinaldo|arnau|dario|elias|gerardo|saul|teo\b|alonso|jerome|jérôme|maurice|alexandre|claude|lucien|ralf|bernd|christoph|kasper|klaus|florian|georg|jonas|kai\b|kilian|ryan|thomas|elliot|noah|alfie|ethan|eric\b/i;
export function genreVoix(name) {
  const n = name || '';
  if (/female|weiblich|femme/i.test(n)) return 'f';
  if (/\bmale\b|männlich|homme/i.test(n)) return 'm';
  const f = FEM.test(n), m = MASC.test(n);
  return f && !m ? 'f' : m && !f ? 'm' : '';
}
// voix du navigateur pour la langue de l'appli et le sexe du cycliste ; une voix par cycliste (stable)
function voixPour(id, f) {
  const ss = window.speechSynthesis; if (!ss) return { v: null, ok: false };
  const lang = (LOC[LANG] || 'fr-FR').slice(0, 2), want = f ? 'f' : 'm';
  const vs = ss.getVoices().filter(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith(lang));
  const bons = vs.filter(v => genreVoix(v.name) === want);
  if (bons.length) return { v: bons[((id * 2654435761) >>> 0) % bons.length], ok: true };
  // aucune voix du bon sexe : voix par défaut, hauteur forcée
  return { v: vs.find(v => v.default) || vs[0] || null, ok: false };
}
if (typeof window !== 'undefined' && window.speechSynthesis) { try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => {}; } catch (e) {} }

// dit le mot ; vol 0..1 ; f = voix de femme
export function dire(texte, { id = 0, f = false, vol = 0.8 } = {}) {
  if (!texte || vol <= 0.02) return;
  // la vraie voix du bon sexe fait le travail : hauteur à peine variée d'un cycliste à l'autre
  const pitch = 1 + ((id * 37) % 10 - 5) * 0.015, rate = 1.02 + ((id * 13) % 7 - 3) * 0.03;
  const nat = window.Capacitor?.Plugins?.SimVelo;
  if (window.Capacitor?.isNativePlatform?.() && nat?.say) { nat.say({ text: texte, lang: LOC[LANG] || 'fr-FR', pitch, rate, volume: vol, gender: f ? 'f' : 'm', seed: id }).catch(() => {}); return; }
  const ss = window.speechSynthesis; if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = LOC[LANG] || 'fr-FR'; const { v, ok } = voixPour(id, f); if (v) try { u.voice = v; } catch (e) {}
    dire.voix = v ? v.name : '';   // pour les essais
    const g0 = v ? genreVoix(v.name) : '';
    // pas de voix du bon sexe : on force la hauteur seulement si la voix est (ou est sans doute) de l'autre sexe
    u.pitch = ok ? pitch : f ? (g0 === 'f' ? pitch : 1.35) : (g0 === 'm' ? pitch : 0.68); u.rate = rate; u.volume = Math.min(1, vol);
    ss.cancel(); ss.speak(u);
  } catch (e) {}
}
