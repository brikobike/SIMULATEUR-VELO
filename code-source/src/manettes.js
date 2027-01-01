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

// Dessin (Patrick, 01/2027 : « les deux manettes complètes telles que sur la photo », « la croix et les boutons séparés »,
// « deux petits boutons ronds dessinés sur la palette noire un au-dessus de l'autre ») : en haut, les deux cocottes de route
// en miroir (corps en caoutchouc grainé, tête arrondie vers le milieu, long levier brillant, palette noire derrière le levier
// avec les 2 boutons de vitesses) ; en dessous, à part, la croix (gauche) et Y Z A B (droite). Dessin fait pour l'appli, sans marque.
// La manette gauche est dessinée dans un repère « photo » (≈ 500 px), mis à l'échelle ; la droite en est le miroir.
const DY = 290;   // décalage vertical de la croix et des boutons de couleur (sous les manettes)
const POS = { up: [100, 73 + DY], left: [73, 100 + DY], right: [127, 100 + DY], down: [100, 127 + DY], y: [300, 71 + DY], z: [271, 100 + DY], a: [329, 100 + DY], b: [300, 129 + DY],
  shiftUpL: [113.4, 187], shiftDnL: [109.1, 247.6], shiftUpR: [286.6, 187], shiftDnR: [290.9, 247.6] };
const TRI = { up: 'M0-7 7 5H-7Z', down: 'M0 7 7-5H-7Z', left: 'M-7 0 5-7V7Z', right: 'M7 0-5-7V7Z' };
const LEVIER = 'M150 140C158 190 160 250 152 300C145 350 138 400 140 440C142 458 152 466 162 462C176 456 180 440 182 410C186 360 200 300 208 240C214 190 216 160 212 140Z';
const CORPS = 'M210 142C190 150 170 168 140 188C110 196 70 192 45 184C25 176 18 140 24 112C30 92 50 88 80 88C110 88 140 84 160 76C170 60 190 52 208 56C226 62 234 90 230 118C228 130 220 138 210 142Z';
const TETE = 'M160 76C170 60 190 52 208 56C226 62 234 90 230 118C224 124 214 124 204 118C190 104 174 90 160 76Z';
const PALETTE = 'M152 226C120 234 94 262 86 296C80 322 82 356 90 390C98 416 118 436 142 446C139 400 142 350 150 300C154 276 154 250 152 226Z';
const DEFS = `<defs>
<linearGradient id="mnCorps" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#44565f"/><stop offset="1" stop-color="#26343b"/></linearGradient>
<linearGradient id="mnCaou" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a5257"/><stop offset=".45" stop-color="#2a2f33"/><stop offset="1" stop-color="#121517"/></linearGradient>
<radialGradient id="mnTete" cx=".45" cy=".3" r=".8"><stop offset="0" stop-color="#5a6268"/><stop offset=".6" stop-color="#25292c"/><stop offset="1" stop-color="#0f1113"/></radialGradient>
<linearGradient id="mnLev" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0b0d0f"/><stop offset=".35" stop-color="#2b3136"/><stop offset=".55" stop-color="#8c969d"/><stop offset=".7" stop-color="#2a3035"/><stop offset="1" stop-color="#0c0e10"/></linearGradient>
<linearGradient id="mnPal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2c3236"/><stop offset="1" stop-color="#0d0f11"/></linearGradient>
<pattern id="mnGrain" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="2" cy="2" r="1.1" fill="#000" fill-opacity=".35"/><circle cx="5.5" cy="5.5" r=".8" fill="#fff" fill-opacity=".06"/></pattern>
<pattern id="mnLos" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="1"/></pattern>
</defs>`;
// une cocotte entière (repère photo) ; attr(k) = attributs du bouton k (data-mn pour le réglage, data-st pour l'état)
const cocotte = (c, attr) => `<path class="mnpal" ${attr('pal' + c)} d="${LEVIER}" fill="url(#mnLev)" stroke="#5d6a72" stroke-width="2"/>
<path d="M176 150C184 220 176 330 168 440" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>
<path d="${PALETTE}" fill="url(#mnPal)" stroke="#3b444a" stroke-width="2"/><path d="${PALETTE}" fill="url(#mnLos)"/>
<path class="mncorps" d="${CORPS}" fill="url(#mnCaou)" stroke="#5a656c" stroke-width="3"/><path d="${CORPS}" fill="url(#mnGrain)"/>
<path d="M36 118C60 104 110 102 160 92" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="5" stroke-linecap="round"/>
<path d="${TETE}" fill="url(#mnTete)" stroke="#5a656c" stroke-width="2"/><ellipse cx="200" cy="74" rx="14" ry="7" fill="#fff" fill-opacity=".14" transform="rotate(-20 200 74)"/>
${[['shiftUp', 122, 296, '+'], ['shiftDn', 116, 380, '−']].map(([k, x, y, n]) => `<g class="mnb mnrond mnb-${k}${c}" ${attr(k + c)}><circle cx="${x}" cy="${y}" r="17"/></g>`).join('')}`;
const MANETTES = (attr) => `<g transform="translate(40 10) scale(.72) translate(-20 -50)">${cocotte('L', attr)}</g>
<g transform="translate(400 0) scale(-1 1) translate(40 10) scale(.72) translate(-20 -50)">${cocotte('R', attr)}</g>
${['shiftUpL', 'shiftDnL', 'shiftUpR', 'shiftDnR'].map((k) => `<text x="${POS[k][0]}" y="${POS[k][1] + 4}" class="mnrt">${k.includes('Up') ? '+' : '−'}</text>`).join('')}`;
const PAVES = `${[100, 300].map((cx) => `<rect x="${cx - 58}" y="${30 + DY}" width="116" height="140" rx="50" fill="url(#mnCorps)" stroke="#50646e" stroke-width="2.5"/><rect x="${cx - 47}" y="${50 + DY}" width="94" height="100" rx="42" fill="#1b262c" stroke="#33444c" stroke-width="1.5"/>`).join('')}
<path transform="translate(0 ${DY})" d="M88 62h24a5 5 0 0 1 5 5v16h16a5 5 0 0 1 5 5v24a5 5 0 0 1-5 5h-16v16a5 5 0 0 1-5 5H88a5 5 0 0 1-5-5v-16H67a5 5 0 0 1-5-5V88a5 5 0 0 1 5-5h16V67a5 5 0 0 1 5-5Z" fill="#0c1215" stroke="#5d727c" stroke-width="1.5"/>`;
const bouton = (k, x, y, attr) => `<g class="mnb mnb-${k}" ${attr} transform="translate(${x} ${y})">${TRI[k]
    ? `<rect x="-15" y="-15" width="30" height="30" rx="6" fill="transparent"/><path d="${TRI[k]}"/>`
    : `<circle r="16"/><text y="6">${NOMS[k]}</text>`}</g>`;
const CROIX_BOUTONS = (attr) => Object.entries(POS).filter(([k]) => !VITESSES.includes(k)).map(([k, [x, y]]) => bouton(k, x, y, attr(k))).join('');
const DESSIN = () => `<svg viewBox="0 0 400 470" role="group" aria-label="${t('Boutons des manettes')}">${DEFS}
<text x="100" y="12" class="mncote">${t('Manette gauche')}</text><text x="300" y="12" class="mncote">${t('Manette droite')}</text>
${MANETTES((k) => VITESSES.includes(k) ? `data-mn="${k}"` : '')}${PAVES}${CROIX_BOUTONS((k) => `data-mn="${k}"`)}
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
// même dessin ; un bouton (ou le levier de frein) s'allume tant qu'on appuie dessus. Le contour de chaque cocotte et le mot
// dessous disent si ce côté a déjà répondu : vert = un de ses boutons est arrivé, orange = connectée sans preuve, gris = rien.
export function etatManettes(boite, st) {   // st = { gauche: 'off'|'att'|'ok'|'perdu', droite: … }
  const mot = { off: t('non connectée'), att: t('appuyez sur un bouton'), ok: t('répond'), perdu: t('reconnexion…') };
  const cle = JSON.stringify(st);
  if (boite.dataset.st === cle) return; boite.dataset.st = cle;   // pas de dessin refait à chaque message (les boutons allumés s'éteindraient)
  const at = (k) => `data-st="${k}"`;
  boite.innerHTML = `<svg viewBox="0 0 400 494" role="img" aria-label="${t('Manette gauche')} : ${mot[st.gauche]} · ${t('Manette droite')} : ${mot[st.droite]}">${DEFS.replaceAll('id="mn', 'id="mne').replaceAll('url(#mn', 'url(#mne')}
<text x="100" y="12" class="mncote">${t('Manette gauche')}</text><text x="300" y="12" class="mncote">${t('Manette droite')}</text>
${(MANETTES(at).replace('<g transform', `<g class="mnet mnet-${st.gauche}" transform`).replace(/<g transform="translate\(400/, `<g class="mnet mnet-${st.droite}" transform="translate(400`) + PAVES + CROIX_BOUTONS(at)).replaceAll('url(#mn', 'url(#mne').replaceAll('class="mnb ', 'class="mnb mns ')}
<text x="100" y="486" class="mnetx mnet-${st.gauche}">${mot[st.gauche]}</text><text x="300" y="486" class="mnetx mnet-${st.droite}">${mot[st.droite]}</text></svg>`;
}
// un bouton appuyé (ou lâché) s'allume sur le dessin de l'état
export function allumer(boite, k, on) { boite?.querySelector(`[data-st="${k}"]`)?.classList.toggle('on', on); }
