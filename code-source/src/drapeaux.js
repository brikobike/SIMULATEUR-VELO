// Drapeau de nationalité à côté des noms (demande de Patrick, 2026-12-28 : « utile lorsque l'on roulera à plusieurs »).
// Le pays est choisi par le cycliste (ou aucun), jamais deviné. Gardé dans simvelo:pays : code de 2 lettres, '' = aucun drapeau,
// absent = jamais choisi. Images et non émoji : Chrome et Edge sous Windows affichent « FR » à la place des drapeaux.
// Partagé par l'appli qui roule et le café. Dessins : flag-icons (licence MIT), planche faite par tools/drapeaux/build.cjs.
import PLANCHE from './assets/drapeaux.webp';
import { CODES, COL, W, H } from './drapeaux-codes.js';
// pas d'import d'i18n.js : le café, en français, n'embarque pas les traductions
let LOCALE = 'fr-FR', noms = null;
export const langueNoms = (l) => { LOCALE = l; noms = null; };   // appelé par main.js avec la langue de l'appli

const CLE = 'simvelo:pays', RANG = new Map(CODES.map((c, i) => [c, i])), LIGNES = Math.ceil(CODES.length / COL);
export const paysOk = (c) => { c = typeof c === 'string' ? c.toLowerCase() : ''; return RANG.has(c) ? c : ''; };
export const monPays = () => { try { return paysOk(localStorage.getItem(CLE)); } catch (e) { return ''; } };
export const paysChoisi = () => { try { return localStorage.getItem(CLE) != null; } catch (e) { return false; } };
export const garderPays = (c) => { try { localStorage.setItem(CLE, paysOk(c)); } catch (e) {} };

export const nomPays = (c) => { try { noms = noms || new Intl.DisplayNames([LOCALE], { type: 'region' }); return noms.of(c.toUpperCase()) || c.toUpperCase(); } catch (e) { return c.toUpperCase(); } };

let style = false;
function poserStyle() {
  if (style) return; style = true;
  const s = document.createElement('style');
  s.textContent = `.drap{display:inline-block;width:1.34em;height:1em;vertical-align:-.12em;margin-right:.35em;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.28);background:url(${PLANCHE}) 0 0/${COL * 100}% ${LIGNES * 100}% no-repeat;flex:none}`;
  document.head.append(s);
}
const place = (c) => { const i = RANG.get(c); return `${(i % COL) / (COL - 1) * 100}% ${Math.floor(i / COL) / (LIGNES - 1) * 100}%`; };
// pour innerHTML ; '' si pas de pays (balise bdi : les listes de l'appli mettent déjà en forme les span et les i)
export function drapeauHtml(c) {
  c = paysOk(c); if (!c) return ''; poserStyle();
  const n = nomPays(c).replace(/[<>&"]/g, '');
  return `<bdi class="drap" role="img" aria-label="${n}" title="${n}" style="background-position:${place(c)}"></bdi>`;
}
export function drapeauEl(c) {
  c = paysOk(c); if (!c) return null;
  const m = document.createElement('template'); m.innerHTML = drapeauHtml(c); return m.content.firstChild;
}
// sur un canvas ; false si la planche n'est pas encore décodée
let img = null;
function planche() { if (!img) { img = new Image(); img.src = PLANCHE; } return img; }
export const planchePrete = () => { const i = planche(); return i.decode ? i.decode().catch(() => {}) : Promise.resolve(); };
export function dessineDrapeau(g, c, x, y, h) {
  c = paysOk(c); const im = planche(); if (!c || !im.complete || !im.naturalWidth) return false;
  const i = RANG.get(c), w = h * W / H;
  g.drawImage(im, i % COL * W, Math.floor(i / COL) * H, W, H, x, y, w, h);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = Math.max(1, h / 24); g.strokeRect(x, y, w, h);
  return true;
}
// liste déroulante : « Aucun drapeau », puis les pays par ordre alphabétique dans la langue de l'appli
export function remplirPays(sel, aucun = 'Aucun drapeau') {
  const o = (v, n) => { const e = document.createElement('option'); e.value = v; e.textContent = n; return e; };
  sel.replaceChildren(o('', aucun), ...CODES.map(k => [k, nomPays(k)]).sort((a, b) => a[1].localeCompare(b[1], LOCALE)).map(([k, n]) => o(k, n)));
  sel.value = monPays();
}
// café (serveur ≥ 1.15) : chaque réponse donne le pays des pseudos qu'elle cite ; un serveur plus ancien n'en donne pas = pas de drapeau
const PAYS = new Map();
export function noterDrapeaux(d) { if (d && typeof d === 'object') for (const p in d) PAYS.set(p, paysOk(d[p])); }
export const paysDe = (pseudo) => PAYS.get(pseudo) || '';
