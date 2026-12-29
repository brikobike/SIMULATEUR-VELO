// Synchronisation avec le compte (serveur ≥ 1.4.0) : packs de « Mes parcours » et réglages, entre PC, Android et iPhone.
// Sans compte, rien ne change. Le serveur est mutualisé : on ne synchronise qu'à l'ouverture, en fin de sortie
// et après un ajout ou une suppression de parcours (jamais en boucle, jamais onglet caché).
import { jeton } from './compte.js';
import { Synchro, empreinte } from './synchro.js';
import { synchroniser as syncFantomes } from './fantome.js';
import { libList, libGet, libDel, libPatch, libNoms, parsePack, unwrapPack } from './pack.js';

// réglages suivis (localStorage) ; la dernière modification gagne, clé par clé
export const SYNC_KEYS = ['simvelo:ui', 'simvelo:ftp', 'simvelo:ftphist', 'simvelo:lang', 'simvelo:name', 'simvelo:pays', 'simvelo:sex', 'simvelo:jersey',
  'simvelo:bags', 'simvelo:frontal', 'simvelo:sos', 'simvelo:sosKin', 'simvelo:sosAddr', 'simvelo:sosMail', 'simvelo:snd', 'simvelo:tod', 'simvelo:group',
  'simvelo:gcode', 'simvelo:relay', 'simvelo:mpAll', 'simvelo:prog', 'simvelo:tenue', 'simvelo:secu', 'simvelo:zrBtn',
  'simvelo:sess'];   // 11.28 : sortie en cours, pour la reprendre sur un autre appareil (Patrick : PC puis téléphone)
const SNAP = 'simvelo:syncsnap', LIBH = 'simvelo:libh', LAST = 'simvelo:synclast';
const getJ = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (e) { return d; } };
const setJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

export const versionOk = (v) => { const [a, b] = String(v || '0').split('.').map(Number); return a > 1 || (a === 1 && b >= 4); };

// réglages : envoie ce qui a changé ici depuis la dernière fois, applique ce qui est plus récent ailleurs
async function syncData(s) {
  // premier passage sur cet appareil : ce qui est sur le compte l'emporte (sinon un téléphone neuf écraserait les réglages du PC)
  let first = true; try { first = !localStorage.getItem(SNAP); } catch (e) {}
  const snap = getJ(SNAP, {}), now = first ? 1 : Date.now(), sent = {};
  for (const k of SYNC_KEYS) {
    let v = null; try { v = localStorage.getItem(k); } catch (e) {}
    if (v != null && (!snap[k] || snap[k].v !== v)) sent[k] = { v, t: now };
  }
  const r = await s.envoyerDonnees(sent);
  const d = r.donnees || {};
  let changed = false;
  for (const k of SYNC_KEYS) {
    const x = d[k];
    if (!x) { if (sent[k]) snap[k] = sent[k]; continue; }
    const mine = sent[k] || snap[k];
    if (!mine || x.t > mine.t) {
      let cur = null; try { cur = localStorage.getItem(k); } catch (e) {}
      if (x.v != null && cur !== x.v) { try { localStorage.setItem(k, x.v); } catch (e) {} changed = true; }
      snap[k] = { v: x.v, t: x.t };
    } else snap[k] = mine;
  }
  setJ(SNAP, snap);
  return { changed, donnees: d };
}

// noms choisis dans « Mes parcours » (11.63, Patrick : « il revient dans l'ancien nom ») : le nom d'origine est écrit dans
// le pack, donc l'autre appareil l'affichait toujours. Chaque nom est gardé sur le compte sous sa propre clé (empreinte
// du pack, ou identifiant de la série pour un parcours en tronçons) ; le renommage le plus récent gagne.
const cleNom = (e, map) => e.serie ? 'nom:s:' + String(e.serie.id).slice(0, 90) : map[e.id]?.h ? 'nom:' + map[e.id].h : null;
async function syncNoms(s, d = null) {
  const map = getJ(LIBH, {}), par = new Map();
  for (const e of await libList()) {
    if (e.kind !== 'pack' || e.pretFin) continue;
    const c = cleNom(e, map); if (!c) continue;
    const g = par.get(c) || { ids: [], v: null, t: 0 }; par.set(c, g); g.ids.push(e.id);
    if ((e.nomT || 0) > g.t) { g.t = e.nomT; g.v = e.serie ? e.serie.nom : e.name; }
  }
  const envoi = {};
  for (const [c, g] of par) if (g.t && !(d && d[c] && d[c].t >= g.t)) envoi[c] = { v: g.v, t: g.t };
  if (!d || Object.keys(envoi).length) d = (await s.envoyerDonnees(envoi)).donnees || {};
  const noms = [];
  for (const [c, g] of par) {
    const x = d[c]?.v && d[c].t >= g.t ? d[c] : g.t ? g : null;   // le nôtre aussi : un tronçon arrivé après le renommage le prend
    if (x) noms.push({ ids: g.ids, v: x.v, t: x.t });
  }
  return libNoms(noms);
}
// parcours renommés avant la 11.63 (moment du renommage inconnu) : reconnus une seule fois, en comparant au nom écrit dans le pack
async function anciensNoms() {
  const vus = new Map();
  for (const e of await libList()) {
    if (e.nomVu || e.nomT || e.kind !== 'pack' || e.pretFin) continue;
    const o = { nomVu: 1 };
    try {
      if (!e.trainId && !e.offId) {
        let nom = e.serie && vus.get(e.serie.id);
        if (!nom) { const H = parsePack(await unwrapPack(await libGet(e.id))).header; nom = e.serie ? H.serie?.nom : H.name || H.route?.name; if (e.serie) vus.set(e.serie.id, nom); }
        if (nom && nom !== (e.serie ? e.serie.nom : e.name)) { o.nomT = 1; if (!e.serie) o.nom0 = nom; }
      }
    } catch (x) {}
    // renommé pendant la vérification : on ne touche pas à ce nom plus récent
    if (!(await libList()).find(x => x.id === e.id)?.nomT) await libPatch(e.id, o);
    await new Promise(r => setTimeout(r, 20));
  }
}
// tout de suite après un renommage (sans attendre la prochaine synchro complète)
export async function pushNoms(serveur) { if (jeton()) try { await syncNoms(new Synchro(serveur, jeton())); } catch (e) {} }

// parcours : packs envoyés s'ils manquent sur le compte, téléchargés s'ils manquent ici
async function syncLib(s, st, { add, current, onProgress }) {
  const map = getJ(LIBH, {}), server = new Map((st.parcours || []).map(p => [p.h, p]));
  const list = (await libList()).filter(e => e.kind === 'pack' && !e.pretFin);   // parcours prêtés par un ami : jamais sur le compte
  const localH = new Set();
  let up = 0, down = 0, gone = 0, fail = 0, err = '';
  const todo = list.filter(e => { const m = map[e.id]; return !m || !m.synced; }).length; let k = 0;
  for (const e of list) {
    let m = map[e.id];
    if (!m) { const buf = await libGet(e.id); if (!buf || !buf.byteLength) continue; m = map[e.id] = { h: await empreinte(buf), synced: false }; }
    localH.add(m.h);
    if (server.has(m.h)) { m.synced = true; continue; }
    if (m.synced) {   // supprimé du compte depuis un autre appareil
      if (e.id !== current()) { await libDel(e.id); delete map[e.id]; gone++; }
      continue;
    }
    const buf = await libGet(e.id);
    onProgress?.(`↑ ${++k}/${todo} ${e.name} (${(buf.byteLength / 1048576).toFixed(1)} Mo)`);
    try { await s.envoyerParcours(buf, (e.name || 'Parcours') + '.simvelo'); m.synced = true; up++; setJ(LIBH, map); }
    catch (x) { if (x.status === 507) { setJ(LIBH, map); throw x; } fail++; err = ('envoi ' + (e.name || '') + ' : ' + String(x.status || x.message || x)).slice(0, 120); }
  }
  for (const [h, p] of server) {
    if (localH.has(h)) continue;
    onProgress?.(`↓ ${p.nom || ''}${p.octets ? ' (' + (p.octets / 1048576).toFixed(1) + ' Mo)' : ''}`);
    try {
      const buf = await s.telechargerParcours(h, p.octets);
      const id = await add(buf, String(p.nom || 'Parcours').replace(/\.simvelo$/i, ''));
      if (id) { map[id] = { h, synced: true }; down++; setJ(LIBH, map); }
    } catch (x) { fail++; err = String(x.status || x.message || x).slice(0, 80); }
  }
  // entrées disparues de la bibliothèque
  const ids = new Set((await libList()).map(e => e.id));
  for (const id of Object.keys(map)) if (!ids.has(id)) delete map[id];
  setJ(LIBH, map);
  return { up, down, gone, fail, err };
}

// réglages seuls, sans les parcours (première connexion, 11.86) ; true si des réglages du compte ont été reçus
export const syncReglages = async (serveur) => (await syncData(new Synchro(serveur, jeton()))).changed;

let busy = null, busyAt = 0;
export function syncNow(serveur, hooks) {
  if (!jeton() || document.hidden) return Promise.resolve(null);
  if (busy && Date.now() - busyAt < 15 * 60000) return busy;   // une synchro coincée depuis 15 min ne bloque plus les suivantes
  const t0 = busyAt = Date.now();
  busy = (async () => {
    const s = new Synchro(serveur, jeton());
    const etape = async (nom, f) => { hooks.onProgress?.('· ' + nom); try { return await f(); } catch (e) { e.etape = e.etape || nom; throw e; } };
    // 11.54 : si les réglages ne passent pas, les parcours se synchronisent quand même (un ami ne recevait pas un parcours donné)
    let changed = false, donnees = null, errReg = null;
    try { ({ changed, donnees } = await etape('réglages', () => syncData(s))); } catch (e) { if (!jeton()) throw e; errReg = e; }
    const st = await etape('liste des parcours', () => s.etat());
    const lib = await syncLib(s, st, hooks);
    let noms = 0;
    try { await anciensNoms(); noms = await etape('noms', () => syncNoms(s, donnees)); } catch (e) { console.warn('noms des parcours non synchronisés', e); }
    if (donnees) try { await etape('chronos', () => syncFantomes(s, donnees)); } catch (e) { console.warn('chronos non synchronisés', e); }
    const res = { changed, noms, ...lib, place: st.place, n: (st.parcours || []).length + lib.up, at: Date.now() };
    if (errReg) { res.fail = (res.fail || 0); res.err = ('réglages : ' + String(errReg.status || errReg.message || errReg)).slice(0, 120) + (res.err ? ' · ' + res.err : ''); res.regFail = true; }
    setJ(LAST, res);
    return res;
  })().finally(() => { if (busyAt === t0) busy = null; });
  return busy;
}
export const lastSync = () => getJ(LAST, null);
// 11.28 : pendant une sortie, seuls les réglages (dont la sortie en cours) partent sur le compte, toutes les 3 min
// au plus et à la pause : une requête légère, pas la synchro complète des parcours.
let pushT = 0;
export function pushSettings(serveur, force = false) {
  if (!jeton() || busy) return;
  const now = Date.now(); if (!force && now - pushT < 180000) return; pushT = now;
  syncData(new Synchro(serveur, jeton())).catch(() => {});
}
// empreinte (h) d'un parcours de Mes parcours, et l'inverse : retrouver le parcours d'une empreinte sur cet appareil
export const libHash = (id) => getJ(LIBH, {})[id]?.h || null;
export const libIdForHash = (h) => { if (!h) return null; const m = getJ(LIBH, {}); for (const id in m) if (m[id].h === h) return id; return null; };

// suppression d'un parcours ici : retiré aussi du compte
export async function forgetOnAccount(serveur, id) {
  const map = getJ(LIBH, {}), m = map[id];
  delete map[id]; setJ(LIBH, map);
  if (!m || !m.synced || !jeton()) return;
  if (Object.values(map).some(x => x.h === m.h)) return;   // encore présent sous un autre nom
  try { await new Synchro(serveur, jeton()).supprimerParcours(m.h); } catch (e) {}
}
export function resetSync() { for (const k of [SNAP, LIBH, LAST]) try { localStorage.removeItem(k); } catch (e) {} }
