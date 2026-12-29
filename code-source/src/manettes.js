// 12.86 (Patrick : « un menu pour attribuer la fonction des petits boutons colorés à droite et la croix à gauche sur Zwift Ride »,
// « si tu peux afficher l'image des manettes c'est encore mieux ») : page Matériel > Boutons des manettes.
// Dessin fait pour l'appli (pas la photo de Zwift). Les boutons de vitesses, les « power-up » (pause) et les palettes (frein) ne se règlent pas.
import { t } from './i18n.js';

// réglages d'usine = ce que faisaient les boutons avant ce menu
export const USINE = { up: 'plus', left: 'camPrev', right: 'cam', down: 'moins', y: 'cam', z: 'etape', a: 'pause', b: 'menu' };
export const NOMS = { up: '▲', left: '◀', right: '▶', down: '▼', y: 'Y', z: 'Z', a: 'A', b: 'B' };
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
const CLE = 'simvelo:zrBtn', connue = (a) => ACTIONS.some(([k]) => k === a);
let choix = {};
export const actionDe = (k) => choix[k] || USINE[k];
function lire() {
  choix = {};
  try { const o = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; for (const k in USINE) if (connue(o[k])) choix[k] = o[k]; } catch (e) {}
}
function garder() { try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch (e) {} }   // « {} » après une remise d'usine : la synchro l'emporte aussi

// position des 8 boutons sur le dessin (manette gauche centrée en x = 100, droite en x = 300)
const POS = { up: [100, 73], left: [73, 100], right: [127, 100], down: [100, 127], y: [300, 71], z: [271, 100], a: [329, 100], b: [300, 129] };
const TRI = { up: 'M0-7 7 5H-7Z', down: 'M0 7 7-5H-7Z', left: 'M-7 0 5-7V7Z', right: 'M7 0-5-7V7Z' };
function manette(cx, s) {   // s = −1 à gauche, 1 à droite : le bord extérieur est du côté s
  const x = (v) => cx + s * v;
  return `<path d="M${x(-14)} 160C${x(-14)} 190 ${x(-2)} 206 ${x(14)} 224L${x(46)} 214C${x(38)} 196 ${x(36)} 180 ${x(38)} 158Z" fill="#11181c" stroke="#3a4c55" stroke-width="2"/>
  <rect x="${cx - 58}" y="30" width="116" height="140" rx="50" fill="url(#mnCorps)" stroke="#50646e" stroke-width="2.5"/>
  <rect x="${cx - 47}" y="50" width="94" height="100" rx="42" fill="#1b262c" stroke="#33444c" stroke-width="1.5"/>`;
}
const DESSIN = () => `<svg viewBox="0 0 400 232" role="group" aria-label="${t('Boutons des manettes')}">
<defs><linearGradient id="mnCorps" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#44565f"/><stop offset="1" stop-color="#26343b"/></linearGradient></defs>
${manette(100, -1)}${manette(300, 1)}
<path d="M88 62h24a5 5 0 0 1 5 5v16h16a5 5 0 0 1 5 5v24a5 5 0 0 1-5 5h-16v16a5 5 0 0 1-5 5H88a5 5 0 0 1-5-5v-16H67a5 5 0 0 1-5-5V88a5 5 0 0 1 5-5h16V67a5 5 0 0 1 5-5Z" fill="#0c1215" stroke="#5d727c" stroke-width="1.5"/>
<text x="100" y="19" class="mncote">${t('Manette gauche')}</text><text x="300" y="19" class="mncote">${t('Manette droite')}</text>
${Object.entries(POS).map(([k, [x, y]]) => `<g class="mnb mnb-${k}" data-mn="${k}" transform="translate(${x} ${y})">${TRI[k]
    ? `<rect x="-15" y="-15" width="30" height="30" rx="6" fill="transparent"/><path d="${TRI[k]}"/>`
    : `<circle r="16"/><text y="6">${NOMS[k]}</text>`}</g>`).join('')}
</svg>`;

export function installer(boite) {
  lire();
  const ligne = (k) => `<div class="mnl" data-mnl="${k}"><b class="mnp mnp-${k}">${NOMS[k]}</b><select data-mns="${k}" aria-label="${t('Bouton {b}', { b: NOMS[k] })}">${ACTIONS.map(([a, n]) => `<option value="${a}">${t(n)}</option>`).join('')}</select></div>`;
  boite.innerHTML = `<div class="mndes">${DESSIN()}</div><p class="note mnaide">${t('Touchez un bouton du dessin, ou appuyez dessus sur vos manettes, puis choisissez ce qu\'il fait.')}</p>
    <div class="mncols"><div>${['up', 'left', 'right', 'down'].map(ligne).join('')}</div><div>${['y', 'z', 'a', 'b'].map(ligne).join('')}</div></div>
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
  });
  maj();
  return { montrer: (k) => { if (k in USINE) montrer(k); }, relire() { lire(); maj(); } };
}
