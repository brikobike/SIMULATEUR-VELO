// 12.86 (Patrick : « un menu pour attribuer la fonction des petits boutons colorés à droite et la croix à gauche sur Zwift Ride »,
// « si tu peux afficher l'image des manettes c'est encore mieux ») : page Matériel > Boutons des manettes.
// Dessin fait pour l'appli (pas la photo de Zwift). Les « power-up » (pause) et les palettes (frein) ne se règlent pas ; les boutons de vitesses se règlent depuis le 1er janvier 2027.
import { t } from './i18n.js';

// réglages d'usine = ce que faisaient les boutons avant ce menu
export const USINE = { up: 'plus', left: 'camPrev', right: 'cam', down: 'moins', y: 'cam', z: 'etape', a: 'pause', b: 'menu',
  shiftUpL: 'auto', shiftDnL: 'auto', shiftUpR: 'auto', shiftDnR: 'auto' };   // 'auto' = boutons de vitesses comme avant (gauche plus facile, droite plus dur)
export const VITESSES = ['shiftUpL', 'shiftDnL', 'shiftUpR', 'shiftDnR'];
export const NOMS = { up: '▲', left: '◀', right: '▶', down: '▼', y: 'Y', z: 'Z', a: 'A', b: 'B', shiftUpL: 'G+', shiftDnL: 'G−', shiftUpR: 'D+', shiftDnR: 'D−' };
// [clé, texte] ; les actions « maintenir » durent tant que le bouton est tenu
export const ACTIONS = [
  ['pause', 'Pause / reprendre'],
  ['menu', 'Revenir au menu (2 appuis)'],
  ['cam', 'Caméra suivante'],
  ['camPrev', 'Caméra précédente'],
  ['regG', 'Regarder à gauche (tenir)'],
  ['regD', 'Regarder à droite (tenir)'],
  ['plus', 'Vitesse + / intensité +'],
  ['moins', 'Vitesse − / intensité −'],
  ['etape', 'Son / étape suivante'],
  ['son', 'Couper / remettre le son'],
  ['photo', 'Prendre une photo'],
  ['video', 'Filmer / arrêter le film'],
  ['carte', 'Grande carte'],
  ['compteurs', 'Compteurs oui / non'],
  ['sacoches', 'Sacoches'],
  ['feux', 'Allumer / éteindre les feux'],
  ['voix', 'Répondre en parlant'],
  ['frein', 'Freiner (tenir)'],
  ['rien', 'Ne rien faire'],
];
// boutons de vitesses (2026-01-01, Patrick : « choisir soi-même monter vitesse ou descendre vitesse ») : mêmes actions, plus celles des rapports
export const ACTIONS_V = [
  ['auto', 'D\'usine'],
  ['dur', 'Rapport plus dur'],
  ['facile', 'Rapport plus facile'],
  ['platDur', 'Plateau plus grand'],
  ['platFacile', 'Plateau plus petit'],
  ...ACTIONS,
];
// SRAM AXS : palette droite = pignon plus petit (plus dur), gauche = plus grand (plus facile).
// Shimano Di2 : levier droit = les deux sens du dérailleur arrière, levier gauche = plateaux (sans plateaux : gauche = comme le droit).
export const PRESETS = {
  sram: { shiftUpR: 'dur', shiftDnR: 'dur', shiftUpL: 'facile', shiftDnL: 'facile' },
  shimano: { shiftUpR: 'dur', shiftDnR: 'facile', shiftUpL: 'platDur', shiftDnL: 'platFacile' },
};
const CLE = 'simvelo:zrBtn', connue = (a) => ACTIONS_V.some(([k]) => k === a);
let choix = {};
export const actionDe = (k) => choix[k] || USINE[k];
function lire() {
  choix = {};
  try { const o = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; for (const k in USINE) if (connue(o[k])) choix[k] = o[k]; } catch (e) {}
}
function garder() { try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch (e) {} }   // « {} » après une remise d'usine : la synchro l'emporte aussi

// Dessin (Patrick, 01/2027 : « la forme complète de la manette comme une manette SRAM à droite et à gauche », puis photos
// de leviers de route) : chaque manette vue de côté comme une cocotte de route, dessin fait pour l'appli : corps allongé
// vers l'arrière (où sont la croix ou Y Z A B), tête arrondie vers le milieu, long levier de frein courbé qui descend,
// et les deux commandes de vitesses derrière le levier, côté intérieur. Centre de la croix / des boutons : x = 100 (gauche)
// et x = 300 (droite), y = 100 ; v > 0 = vers l'extérieur (tête de la cocotte).
const INCL = 6;                           // inclinaison des commandes de vitesses (degrés)
const POS = { up: [100, 73], left: [73, 100], right: [127, 100], down: [100, 127], y: [300, 71], z: [271, 100], a: [329, 100], b: [300, 129],
  shiftUpL: [100 + 32, 208], shiftDnL: [100 + 32, 260], shiftUpR: [300 - 32, 208], shiftDnR: [300 - 32, 260] };
const TRI = { up: 'M0-7 7 5H-7Z', down: 'M0 7 7-5H-7Z', left: 'M-7 0 5-7V7Z', right: 'M7 0-5-7V7Z' };
function manette(cx, s) {   // s = −1 à gauche, 1 à droite : têtes des cocottes vers le milieu, corps vers l'extérieur (comme deux manettes posées face à face)
  const P = (d) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (m, v, y) => ` ${Math.round((cx - s * 0.8 * v) * 10) / 10} ${y}`);
  return `<path d="${P('M112 92C128 160 104 220 108 270C110 300 96 322 80 322C66 322 62 298 64 272C66 228 70 178 44 134Z')}" fill="#161f24" stroke="#5d727c" stroke-width="2.5"/>
  <path d="${P('M58 166C36 176 18 206 16 244C14 274 26 296 46 300L66 284C64 236 70 196 58 166Z')}" fill="#0e1417" stroke="#3f525b" stroke-width="1.5"/>
  <path class="mncorps" d="${P('M-66 62C-40 52 10 50 44 48C52 26 82 18 106 28C118 34 122 68 112 92C100 118 74 138 52 144C14 154-30 160-56 158C-80 156-84 76-66 62Z')}" fill="url(#mnCorps)" stroke="#50646e" stroke-width="2.5"/>
  <path d="${P('M48 46C56 28 82 22 104 30C114 36 117 60 109 82C92 76 70 64 48 46Z')}" fill="#1b262c" stroke="#33444c" stroke-width="1.5"/>
  <rect x="${cx - 46}" y="54" width="92" height="92" rx="32" fill="#1b262c" stroke="#33444c" stroke-width="1.5"/>`;
}
const GUIDON = '';
const CROIX = '<path d="M88 62h24a5 5 0 0 1 5 5v16h16a5 5 0 0 1 5 5v24a5 5 0 0 1-5 5h-16v16a5 5 0 0 1-5 5H88a5 5 0 0 1-5-5v-16H67a5 5 0 0 1-5-5V88a5 5 0 0 1 5-5h16V67a5 5 0 0 1 5-5Z" fill="#0c1215" stroke="#5d727c" stroke-width="1.5"/>';
// un bouton du dessin ; les commandes de vitesses suivent l'inclinaison du levier
const bouton = (k, x, y, attr) => `<g class="mnb mnb-${k}" ${attr} transform="translate(${x} ${y})${VITESSES.includes(k) ? ` rotate(${k.endsWith('L') ? -INCL : INCL})` : ''}">${TRI[k]
    ? `<rect x="-15" y="-15" width="30" height="30" rx="6" fill="transparent"/><path d="${TRI[k]}"/>`
    : VITESSES.includes(k) ? `<path class="mnpv" d="M-11-24H11Q15-24 15-20V20Q15 26 9 26H-9Q-15 26-15 20V-20Q-15-24-11-24Z"/><text y="7">${NOMS[k].slice(1)}</text>`
    : k.startsWith('power') ? `<circle r="8"/>`
    : `<circle r="16"/><text y="6">${NOMS[k]}</text>`}</g>`;
const DESSIN = () => `<svg viewBox="-26 0 452 334" role="group" aria-label="${t('Boutons des manettes')}">
<defs><linearGradient id="mnCorps" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#44565f"/><stop offset="1" stop-color="#26343b"/></linearGradient></defs>
${GUIDON}${manette(100, -1)}${manette(300, 1)}${CROIX}
<text x="100" y="12" class="mncote">${t('Manette gauche')}</text><text x="300" y="12" class="mncote">${t('Manette droite')}</text>
${Object.entries(POS).map(([k, [x, y]]) => bouton(k, x, y, `data-mn="${k}"`)).join('')}
</svg>`;

export function installer(boite) {
  lire();
  const ligne = (k) => `<div class="mnl" data-mnl="${k}"><b class="mnp mnp-${k}">${NOMS[k]}</b><select data-mns="${k}" aria-label="${t('Bouton {b}', { b: NOMS[k] })}">${(VITESSES.includes(k) ? ACTIONS_V : ACTIONS).map(([a, n]) => `<option value="${a}">${t(n)}</option>`).join('')}</select></div>`;
  boite.innerHTML = `<div class="mndes">${DESSIN()}</div><p class="note mnaide">${t('Touchez un bouton du dessin, ou appuyez dessus sur vos manettes, puis choisissez ce qu\'il fait.')}</p>
    <div class="mncols"><div>${['up', 'left', 'right', 'down'].map(ligne).join('')}</div><div>${['y', 'z', 'a', 'b'].map(ligne).join('')}</div></div>
    <b class="mnvt">${t('Boutons de vitesses')}</b><p class="mnnote">${t('D\'usine : gauche plus facile, droite plus dur.')}</p><div class="mncols"><div>${['shiftUpL', 'shiftDnL'].map(ligne).join('')}</div><div>${['shiftUpR', 'shiftDnR'].map(ligne).join('')}</div></div>
    <div class="mnpre"><button type="button" class="dev" data-mnpre="sram">${t('Façon SRAM AXS : droite plus dur, gauche plus facile')}</button><button type="button" class="dev" data-mnpre="shimano">${t('Façon Shimano Di2 : droite pignons, gauche plateaux')}</button></div>
    <button type="button" class="dev" data-mnusine>${t('Remettre les réglages d\'usine')}</button>`;
  const Q = (s) => boite.querySelector(s);
  const maj = () => { for (const k in USINE) Q(`[data-mns=${k}]`).value = actionDe(k); Q('[data-mnusine]').disabled = !Object.keys(choix).length; };
  const montrer = (k) => {
    for (const e of boite.querySelectorAll('.vu')) e.classList.remove('vu');
    Q(`[data-mn=${k}]`).classList.add('vu'); const l = Q(`[data-mnl=${k}]`); l.classList.add('vu'); l.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  boite.addEventListener('change', (e) => {
    const k = e.target.dataset.mns; if (!k) return;
    if (e.target.value === USINE[k]) delete choix[k]; else choix[k] = e.target.value;
    garder(); maj(); montrer(k);
  });
  boite.addEventListener('focusin', (e) => { if (e.target.dataset.mns) montrer(e.target.dataset.mns); });
  boite.addEventListener('click', (e) => {
    const g = e.target.closest('[data-mn]');
    if (g) { const s = Q(`[data-mns=${g.dataset.mn}]`); s.focus({ preventScroll: true }); try { s.showPicker(); } catch (er) {} }
    if (e.target.closest('[data-mnusine]')) { choix = {}; garder(); maj(); }
    const pre = e.target.closest('[data-mnpre]')?.dataset.mnpre;   // réglages tout prêts des 4 boutons de vitesses (modifiables ensuite un par un)
    if (pre) { Object.assign(choix, PRESETS[pre]); garder(); maj(); }
  });
  maj();
  return { montrer: (k) => { if (k in USINE) montrer(k); }, relire() { lire(); maj(); } };
}

// État des manettes dans Matériel (Patrick : « les manettes dessinées totalement avec les boutons qui changent de couleur ») :
// les deux manettes en entier, tous les boutons gris au repos ; un bouton prend sa couleur tant qu'on appuie dessus.
// Le contour et le mot sous chaque manette disent si ce côté a déjà répondu : vert = un de ses boutons est arrivé,
// orange = connectée mais pas encore de preuve (la gauche relaie la droite), gris = rien.
const POS_ETAT = { ...POS, powerL: [100 + 64, 44], powerR: [300 - 64, 44] };
export function etatManettes(boite, st) {   // st = { gauche: 'off'|'att'|'ok'|'perdu', droite: … }
  const mot = { off: t('non connectée'), att: t('appuyez sur un bouton'), ok: t('répond'), perdu: t('reconnexion…') };
  const cle = JSON.stringify(st);
  if (boite.dataset.st === cle) return; boite.dataset.st = cle;   // pas de dessin refait à chaque message (les boutons allumés s'éteindraient)
  const cote = (cx, s, c) => `<g class="mnet mnet-${st[c]}">${manette(cx, s).replace('<path ', `<path class="mnpal" data-st="pal${c === 'gauche' ? 'L' : 'R'}" `)}<text x="${cx}" y="12" class="mncote">${t(c === 'gauche' ? 'Manette gauche' : 'Manette droite')}</text><text x="${cx}" y="354" class="mnetx">${mot[st[c]]}</text></g>`;
  const btn = Object.entries(POS_ETAT).map(([k, [x, y]]) => bouton(k, x, y, `data-st="${k}"`).replace('class="mnb ', 'class="mnb mns ')).join('');
  boite.innerHTML = `<svg viewBox="-26 0 452 364" role="img" aria-label="${t('Manette gauche')} : ${mot[st.gauche]} · ${t('Manette droite')} : ${mot[st.droite]}"><defs><linearGradient id="mnCorps2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#44565f"/><stop offset="1" stop-color="#26343b"/></linearGradient></defs>${GUIDON}${(cote(100, -1, 'gauche') + cote(300, 1, 'droite')).replaceAll('url(#mnCorps)', 'url(#mnCorps2)')}${CROIX}${btn}</svg>`;
}
// un bouton appuyé (ou lâché) s'allume sur le dessin de l'état
export function allumer(boite, k, on) { boite?.querySelector(`[data-st="${k}"]`)?.classList.toggle('on', on); }
