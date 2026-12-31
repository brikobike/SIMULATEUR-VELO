import { t } from './i18n.js';
// « Pack de parcours » (.simvelo) : un seul fichier qui contient le parcours et son décor réel.
// Format (voir FORMAT-PACK.md) :
//   8 octets  « SIMVELO1 »
//   uint32 LE longueur L de l'en-tête JSON, puis L octets JSON (UTF-8)
//   puis les sections binaires, aux positions données dans l'en-tête (relatives au début du fichier)
// En-tête : { version: 1, name, route: { name, pts: [[lat, lon, alt], ...] },
//             sections: { terrain: { offset, length }, ortho?: { offset, length } } }
// terrain = fichier « terrain.bin » (gzip) de tools/prep/build.py ; ortho = « ortho.bin » de tools/prep/ortho.py.
// facades (facultatif, convertisseur 1.17) = vraies façades photographiées, voir lireFacades (facadesphoto.js).
const MAGIC = 'SIMVELO1';
// ---- packs protégés « SIMVELO2 » : seul le convertisseur officiel sait les fabriquer ----
// 8 octets « SIMVELO2 », 12 octets nonce, puis le pack SIMVELO1 complet chiffré en AES-256-GCM
// (étiquette de 16 octets à la fin, sans données associées). Format défini avec le convertisseur 1.6.
// Transition : ACCEPT_PLAIN = true accepte encore les anciens packs SIMVELO1 (mettre false pour les refuser).
export const ACCEPT_PLAIN = false;   // décision de Patrick (2026-12-14) : seulement les packs chiffrés
const KM = 'afda0f8a02c8912b52b0a979e4796fe6ccafa99206e251f6b6b71fd38f420649', KA = '57aaa5cea071e3013d9223d8a86354051e92ce9e919204804effa334df2d3b94';
const hex = (h) => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
function keyBytes() { const m = hex(KM), x = hex(KA); return m.map((v, i) => v ^ x[i]); }
// autre ressource protégée avec la même clé (cycliste « BRRIDER2 » : magic 8 + nonce 12 + AES-GCM)
export async function decryptAsset(buf) {
  const u8 = new Uint8Array(buf);
  const key = await crypto.subtle.importKey('raw', keyBytes(), 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(8, 20) }, key, u8.subarray(20));
}
export const packMagic = (buf) => new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(8, buf.byteLength)));
export const isPack = (buf) => /^SIMVELO[123]$/.test(packMagic(buf));
// ---- packs signés « SIMVELO3 » (verrou de la conversion, 11.51) : licence donnée par le serveur BRIKO-RIDE ----
// 8 octets « SIMVELO3 » | 64 octets signature ECDSA P-256 / SHA-256 (r||s) | uint32 LE L | L octets JSON (licence) | pack SIMVELO2
// licence = { v, h: SHA-256 du pack SIMVELO2, km: longueur autorisée, c, d } ; signature sur la longueur L et la licence.
const PUB = '3059301306072a8648ce3d020106082a8648ce3d030107034200040aaffbc6a1062dd97f6fafa1b12e6acac0065fea8b09e5b261951fe86fd3b740fe26728d9617e031164e3fafcf0f4f974b562934abdb9ec704bb2fff02ee4d6a';
// Un parcours sans licence n'est accepté que s'il a été fabriqué avant l'allumage du verrou (date donnée par le serveur,
// gardée ici ; '' = verrou éteint). Serveur jamais joint : date de secours.
const CLE_VERROU = 'simvelo:verrou', VERROU_SECOURS = '2027-01-15T00:00:00';
export function noterVerrou(sante) { if (sante?.ok) try { localStorage.setItem(CLE_VERROU, sante.verrou_depuis || ''); } catch (e) {} }
const verrouDepuis = () => { try { return localStorage.getItem(CLE_VERROU) ?? VERROU_SECOURS; } catch (e) { return VERROU_SECOURS; } };
const ABIME = 'Pack abîmé ou non officiel : impossible de l\'ouvrir.';
async function ouvrirSigne(buf) {   // vérifie la licence, rend [licence, pack SIMVELO2]
  if (!crypto?.subtle) throw new Error('Ce navigateur ne sait pas ouvrir les packs protégés (ouvrez la page en https).');
  try {
    const u8 = new Uint8Array(buf), fin = 76 + new DataView(buf).getUint32(72, true);
    const key = await crypto.subtle.importKey('spki', hex(PUB), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, u8.subarray(8, 72), u8.subarray(72, fin))) throw 0;
    const lic = JSON.parse(new TextDecoder().decode(u8.subarray(76, fin))), pack = buf.slice(fin);
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', pack))].map(x => x.toString(16).padStart(2, '0')).join('');
    if (h !== lic.h) throw 0;
    return [lic, pack];
  } catch (e) { throw new Error(ABIME); }
}
function verifierLicence(clair, lic) {
  const { header: H, route } = parsePack(clair);
  if (!lic) {
    const v = verrouDepuis();
    if (v && H.created && String(H.created) >= v) throw new Error(t('ce parcours vient d\'un ancien convertisseur : installez la dernière version et refaites-le avec votre code testeur'));
    return;
  }
  let d = 0; const P = route.pts;
  for (let i = 1; i < P.length; i++) d += Math.hypot((P[i][0] - P[i - 1][0]) * 110540, (P[i][1] - P[i - 1][1]) * 111320 * Math.cos(P[i][0] * Math.PI / 180));
  if (d / 1000 > lic.km * 1.05 + 1) throw new Error(ABIME);
}
// rend le pack SIMVELO1 en clair (ou lève une erreur compréhensible)
export async function unwrapPack(buf) {
  let lic = null;
  if (packMagic(buf) === 'SIMVELO3') [lic, buf] = await ouvrirSigne(buf);
  const m = packMagic(buf);
  if (m === 'SIMVELO1') { if (ACCEPT_PLAIN) return buf; throw new Error("Ce pack n'a pas été fabriqué par le convertisseur officiel : refaites-le avec la dernière version du convertisseur."); }
  if (m !== 'SIMVELO2') throw new Error("Ce fichier n'est pas un pack de parcours (.simvelo).");
  const u8 = new Uint8Array(buf);
  if (!crypto?.subtle) throw new Error('Ce navigateur ne sait pas ouvrir les packs protégés (ouvrez la page en https).');
  const key = await crypto.subtle.importKey('raw', keyBytes(), 'AES-GCM', false, ['decrypt']);
  let clair;
  try { clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(8, 20) }, key, u8.subarray(20)); } catch (e) { throw new Error(ABIME); }
  verifierLicence(clair, lic);
  return clair;
}


export function parsePack(buf) {
  const u8 = new Uint8Array(buf);
  if (new TextDecoder().decode(u8.subarray(0, 8)) !== MAGIC) throw new Error("Ce fichier n'est pas un pack de parcours (.simvelo).");
  const dv = new DataView(buf), L = dv.getUint32(8, true);
  const H = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + L)));
  if (!H.route || !H.route.pts || !H.sections || !H.sections.terrain) throw new Error('Pack incomplet (parcours ou terrain manquant).');
  const sec = (s) => s ? u8.subarray(s.offset, s.offset + s.length) : null;
  return { header: H, route: H.route, terrain: sec(H.sections.terrain), ortho: sec(H.sections.ortho), facades: sec(H.sections.facades) };
}

// mémorisation du dernier pack chargé (IndexedDB), pour le retrouver à la prochaine ouverture
const DB = 'simvelo', ST = 'packs';
const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export async function savePack(buf) { try { const db = await open(); await new Promise((res, rej) => { const t = db.transaction(ST, 'readwrite'); t.objectStore(ST).put(buf, 'last'); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch (e) { console.warn('pack non mémorisé', e); } }
export async function loadSavedPack() { try { const db = await open(); return await new Promise((res) => { const r = db.transaction(ST).objectStore(ST).get('last'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } }
export async function forgetPack() { try { const db = await open(); db.transaction(ST, 'readwrite').objectStore(ST).delete('last'); } catch (e) {} }

// ---------- « Mes parcours » : packs et GPX gardés sur l'appareil ----------
// index (métadonnées) sous la clé 'libindex' ; contenu sous 'lib:<id>' (ArrayBuffer du pack, ou texte du GPX)
const idbGet = async (k) => { const db = await open(); return new Promise((res) => { const r = db.transaction(ST).objectStore(ST).get(k); r.onsuccess = () => res(r.result ?? null); r.onerror = () => res(null); }); };
const idbPut = async (k, v) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(ST, 'readwrite'); t.objectStore(ST).put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
const idbDel = async (k) => { const db = await open(); return new Promise((res) => { const t = db.transaction(ST, 'readwrite'); t.objectStore(ST).delete(k); t.oncomplete = res; t.onerror = res; }); };
export async function libList() { try { return (await idbGet('libindex')) || []; } catch (e) { return []; } }
async function memeContenu(e, data) {
  const n = data?.byteLength; if (!n || e.size !== n) return false;
  const b = await idbGet('lib:' + e.id); if (!b || b.byteLength !== n) return false;
  const x = new Uint8Array(b), y = new Uint8Array(data);
  for (let i = 0; i < n; i++) if (x[i] !== y[i]) return false;
  return true;
}
async function _libAdd(name, kind, data, km, extra = null) {
  const list = await libList();
  // 11.63 : un parcours renommé puis ajouté à nouveau (même fichier) garde le nom choisi ; un AUTRE parcours qui porte
  // par hasard ce nom choisi ne l'écrase plus
  let old = null;
  if (!extra?.trainId && !extra?.offId && !extra?.pretFin) for (const e of list) if (e.nomT && !e.serie && !e.pretFin && e.kind === kind && await memeContenu(e, data)) { old = e; name = e.name; break; }
  const garde = old ? { nomT: old.nomT, nom0: old.nom0 } : {};
  old ||= list.find(e => e.name === name && e.kind === kind && (!e.nomT || e.serie));
  // tronçon ajouté (ou refait) d'un parcours déjà renommé : il prend le nom choisi, sinon toute la série reprenait l'ancien
  if (extra?.serie) { const f = list.find(e => e.nomT && e.serie?.id === extra.serie.id); if (f) { extra = { ...extra, serie: { ...extra.serie, nom: f.serie.nom } }; garde.nomT = f.nomT; } }
  const id = old ? old.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await putPlace('lib:' + id, data);
  const meta = { id, name, kind, km, size: data.byteLength || data.length || 0, date: Date.now(), nomVu: 1, ...garde, ...(extra || {}) };
  await idbPut('libindex', [meta, ...list.filter(e => e.id !== id)]);
  // le même fichier était à la corbeille : il n'y est plus
  const bis = []; for (const e of await corbList()) if (e.id !== id && await memeContenu(e, data)) bis.push(e.id);
  if (bis.length) await _corbEffacer(bis);
  return id;
}
// ---------- corbeille (13.10 ; Patrick, 2026-12-29 : BikingMan 555 supprimé par erreur) : 30 jours sur l'appareil ----------
// index 'corbindex' = mêmes fiches que 'libindex' + supprime (ms), h (empreinte sur le compte), attente (suppression pas
// encore faite sur le compte). Le pack reste à sa place ('lib:<id>') : supprimer et récupérer sont immédiats.
export const CORB_JOURS = 30;
export async function corbList() { try { return (await idbGet('corbindex')) || []; } catch (e) { return []; } }
export const corbFin = (e) => Math.min(e.supprime + CORB_JOURS * 86400000, e.pretFin ? e.pretFin * 1000 : Infinity);
async function _libJeter(ids, plus = {}) {
  const list = await libList(), now = Date.now(), jetes = list.filter(e => ids.includes(e.id));
  if (!jetes.length) return;
  await idbPut('corbindex', [...jetes.map(e => ({ ...e, supprime: now, ...(plus[e.id] || {}) })), ...(await corbList()).filter(e => !ids.includes(e.id))]);
  await idbPut('libindex', list.filter(e => !ids.includes(e.id)));
}
async function _libReprendre(ids) {
  const corb = await corbList(), list = await libList(), n = [];
  for (const { supprime, h, attente, ...e } of corb.filter(e => ids.includes(e.id))) if (!list.some(x => x.id === e.id) && await idbGet('lib:' + e.id)) n.push(e);
  await idbPut('libindex', [...n, ...list]);
  await idbPut('corbindex', corb.filter(e => !ids.includes(e.id)));
  return n.length;
}
async function _corbEffacer(ids) {
  const corb = await corbList(), vifs = new Set((await libList()).map(e => e.id));
  await idbPut('corbindex', corb.filter(e => !ids.includes(e.id)));
  for (const e of corb) if (ids.includes(e.id) && !vifs.has(e.id)) { await idbDel('lib:' + e.id); await idbDel('trace:' + e.id); }
}
async function _corbPurge() { const now = Date.now(), v = (await corbList()).filter(e => corbFin(e) < now).map(e => e.id); if (v.length) await _corbEffacer(v); return v.length; }
async function _corbPatch(ids, o) { const l = await corbList(); let n = 0; for (const e of l) if (!ids || ids.includes(e.id)) { Object.assign(e, o); n++; } if (n) await idbPut('corbindex', l); }
// plus de place sur l'appareil : la corbeille laisse la sienne au parcours qu'on ajoute, le plus ancien d'abord
async function putPlace(k, data) {
  for (;;) {
    try { return await idbPut(k, data); }
    catch (err) { const v = (await corbList()).sort((a, b) => a.supprime - b.supprime)[0]; if (!v) throw err; await _corbEffacer([v.id]); }
  }
}
export async function libGet(id) { try { return await idbGet('lib:' + id); } catch (e) { return null; } }
// tracé allégé de chaque tronçon, gardé à côté du pack : la grande carte de la sortie montre un parcours de 50 tronçons sans
// rouvrir tous les packs à chaque fois (refait si le pack change)
const sigTrace = (e) => (e.size || 0) + ':' + (e.date || 0);
export async function traceGet(e) { try { const r = await idbGet('trace:' + e.id); return r && r.sig === sigTrace(e) ? r : null; } catch (err) { return null; } }
export async function tracePut(e, r) { try { await idbPut('trace:' + e.id, { ...r, sig: sigTrace(e) }); } catch (err) {} }
async function _libDel(id) { try { await idbDel('lib:' + id); await idbDel('trace:' + id); await idbPut('libindex', (await libList()).filter(e => e.id !== id)); } catch (e) {} }
// renommer (Patrick, 10.79) : pour un parcours en tronçons, le nom de la série change sur tous les tronçons
async function _libRename(ids, name) {
  const list = await libList();
  // nomT = moment du renommage : c'est lui qui départage deux appareils (11.63)
  const t = Math.max(Date.now(), ...list.filter(e => ids.includes(e.id)).map(e => (e.nomT || 0) + 1));
  for (const e of list) if (ids.includes(e.id)) nommer(e, name, t);
  await idbPut('libindex', list);
}
function nommer(e, name, t) {
  if (e.serie) e.serie = { ...e.serie, nom: name }; else { e.nom0 ??= e.name; e.name = name; }
  e.nomT = t;
}
// noms choisis sur un autre appareil du compte : [{ ids, v, t }], appliqués seulement s'ils sont plus récents que le nôtre
async function _libNoms(noms) {
  const list = await libList(); let n = 0;
  for (const x of noms) for (const e of list) if (x.ids.includes(e.id) && (e.nomT || 0) < x.t) {
    if ((e.serie ? e.serie.nom : e.name) !== x.v) n++;
    nommer(e, x.v, x.t);
  }
  if (noms.length) await idbPut('libindex', list);
  return n;
}
// parcours prêtés par un ami (10.89) : dans « Mes parcours » avec pretFin (secondes), effacés après cette date
async function _libPurgeAmi(keep = null) {
  const now = Date.now() / 1000, list = await libList(), gone = list.filter(e => e.pretFin && e.pretFin < now && e.id !== keep);
  for (const e of gone) await idbDel('lib:' + e.id);
  if (gone.length) await idbPut('libindex', list.filter(e => !gone.includes(e)));
  return gone.length;
}
async function _libPatch(id, o) { const list = await libList(); const e = list.find(x => x.id === id); if (e) { Object.assign(e, o); await idbPut('libindex', list); } }
async function _libTouch(id) { const list = await libList(); const e = list.find(x => x.id === id); if (e) { e.date = Date.now(); await idbPut('libindex', [e, ...list.filter(x => x.id !== id)]); } }

// ---------- parcours prêtés (course, invitation de groupe) : gardés à part de « Mes parcours », jamais synchronisés,
// effacés à l'expiration. index 'pretindex' = [{id:'p_…', name, km, src:'course'|'groupe', ref, expire}], contenu 'pret:<id>'
export const isPret = (id) => typeof id === 'string' && id.startsWith('p_');
export async function pretList() { try { return (await idbGet('pretindex')) || []; } catch (e) { return []; } }
// un changement de la liste à la fois : un prêt ajouté pendant qu'un autre s'efface faisait revenir l'effacé
let indexFile = Promise.resolve();
const indexSeul = (f) => { const p = indexFile.then(f); indexFile = p.catch(() => {}); return p; };
export async function pretAdd(name, data, km, src, ref, expire, extra = null) {
  const list = await pretList();
  const old = list.find(e => e.src === src && e.ref === ref);
  const id = old ? old.id : 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await idbPut('pret:' + id, data);
  await indexSeul(async () => { const l = await pretList(); await idbPut('pretindex', [{ id, name, km, src, ref, expire, size: data.byteLength || 0, ...(extra || {}) }, ...l.filter(e => e.id !== id)]); });
  return id;
}
export async function pretGet(id) { try { return await idbGet('pret:' + id); } catch (e) { return null; } }
export async function pretDel(id) { try { await idbDel('pret:' + id); await indexSeul(async () => idbPut('pretindex', (await pretList()).filter(e => e.id !== id))); } catch (e) {} }
export async function pretPurge(keep = null) {   // efface les prêts expirés (sauf celui en cours d'utilisation)
  const now = Date.now() / 1000;
  for (const e of await pretList()) if (e.expire < now && e.id !== keep) await pretDel(e.id);
}

// écritures de l'index « Mes parcours » l'une après l'autre (10.89) : une synchro et un parcours reçu d'un ami
// en même temps s'écrasaient l'index (lire, modifier, réécrire), et le parcours reçu disparaissait de la liste.
let libQ = Promise.resolve();
const serial = (fn) => (...a) => { const r = libQ.then(() => fn(...a)); libQ = r.catch(() => {}); return r; };
export const libJeter = serial(_libJeter), libReprendre = serial(_libReprendre), corbEffacer = serial(_corbEffacer), corbPurge = serial(_corbPurge), corbPatch = serial(_corbPatch);
export const libAdd = serial(_libAdd), libDel = serial(_libDel), libRename = serial(_libRename),
  libPurgeAmi = serial(_libPurgeAmi), libPatch = serial(_libPatch), libNoms = serial(_libNoms), libTouch = serial(_libTouch);

// décor de la région (lieux connus, églises, rivage) gardé par parcours ; les plus anciens sont oubliés au-delà de 160
export async function regionGet(k) { try { return await idbGet('region:' + k); } catch (e) { return null; } }
export async function regionPut(k, v) {
  try {
    await idbPut('region:' + k, v); const l = ((await idbGet('regionidx')) || []).filter(x => x !== k); l.push(k);
    while (l.length > 160) await idbDel('region:' + l.shift()); await idbPut('regionidx', l);
  } catch (e) { /* stockage plein : on redemandera */ }
}
