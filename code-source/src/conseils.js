// Conseils de santé pendant la sortie (Patrick, 2026-12-26 : « juste des bulles, pas des pavés au milieu », « comme s'il s'agissait
// d'un ami qui lui a envoyé un conseil », « pas toujours la même phrase, de manière aléatoire ») : une petite bulle de conversation
// à gauche, avec celles du café. L'expéditeur est « Coach » (choix de Patrick).
// Toutes les 12 à 18 min roulées, au hasard ; boire une fois sur deux ; une phrase ne revient qu'une fois toutes les autres de son
// sujet dites ; manger seulement après une heure. Case « Conseils pendant la sortie » dans Réglages > Affichage.
export const PHRASES = {
  boire: [
    "Pense à boire un coup ! 💧",
    "Allez, une petite gorgée ! 💧",
    "Ton bidon ne va pas se vider tout seul 😄",
    "C'est l'heure de boire, même sans soif 💧",
    "Hydrate-toi bien, la route est belle 🚴",
    "Tu as bu récemment ? 💧",
    "Bidon à la main, on boit ! 💧",
  ],
  air: [
    "Mets le ventilo, ça fait du bien 🌀",
    "Un peu d'air dans la pièce ? 🌀",
    "Ça chauffe ? Ouvre la fenêtre ! 😅",
    "Attention à la surchauffe, lève le pied si besoin 🌡️",
    "Un coup de serviette et ça repart ! 😅",
    "Trop chaud ? Fais une petite pause 🌡️",
    "Écoute ton corps, rien ne presse 😉",
  ],
  manger: [
    "Pense à manger un petit truc 🍌",
    "Une barre ou une banane ? 🍌",
  ],
};
const MIN = 12 * 60, MAX = 18 * 60, HEURE = 3600;
export const ECART = 120;   // secondes au moins entre deux bulles du Coach, tous sujets confondus

export class Conseils {
  // montrer(phrase, vars) : affiche la bulle ; actif() : case des réglages cochée et sortie en cours
  constructor({ montrer = () => {}, actif = () => true, hasard = Math.random } = {}) {
    this.montrer = montrer; this.actif = actif; this.h = hasard;
    this.t = 0; this.sacs = new Map(); this.derniere = ''; this.bu = false; this.quand = -Infinity; this.prio = 1; this.attendre();
  }
  attendre() { this.reste = MIN + this.h() * (MAX - MIN); }
  // à chaque pas de la simulation : t = temps roulé en secondes (la pause ne compte pas).
  // Un saut du chrono (nouvelle sortie, sortie reprise, départ de course) ne déclenche rien.
  pas(t) {
    const d = t - this.t; this.t = t;
    if (d < 0 || d > 60) { this.bu = false; this.quand = -Infinity; this.attendre(); return; }
    if ((this.reste -= d) > 0) return;
    const sujet = !this.bu ? 'boire' : t > HEURE && this.h() < 0.4 ? 'manger' : 'air';
    if (this.actif() && !this.dire(PHRASES[sujet])) { this.reste = ECART; return; }   // une autre bulle vient de passer : un peu plus tard
    this.bu = !this.bu; this.attendre();
  }
  // Seule porte d'entrée des bulles du Coach (rappels ci-dessus, conseils d'effort d'un autre module). phrases : textes français, traduits
  // à l'affichage ; une est tirée au hasard. vars : valeurs des {…} de la phrase.
  // false si refusé : case décochée, ou bulle il y a moins de 2 min. prio : 0 encouragement, 1 normal (les rappels), 2 important ;
  // 2 passe devant une bulle récente de priorité 0 ou 1 (et la remplace à l'écran), jamais devant un autre conseil important.
  dire(phrases, { vars, prio = 1 } = {}) {
    if (!phrases?.length || !this.actif()) return false;
    if (this.t - this.quand < ECART && !(prio >= 2 && this.prio < 2)) return false;
    this.quand = this.t; this.prio = prio; this.montrer(this.tirer(phrases), vars); return true;
  }
  // au hasard ; une phrase ne revient qu'une fois toutes celles de sa liste dites, et jamais deux fois de suite
  tirer(phrases) {
    const k = phrases.join('|'); let s = this.sacs.get(k); if (!s?.length) this.sacs.set(k, s = [...phrases]);
    let i = Math.floor(this.h() * s.length); if (s[i] === this.derniere && s.length > 1) i = (i + 1) % s.length;
    return (this.derniere = s.splice(i, 1)[0]);
  }
}
