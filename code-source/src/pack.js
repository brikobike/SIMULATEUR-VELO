// « Pack de parcours » (.simvelo) : un seul fichier qui contient le parcours et son décor réel.
// Format (voir FORMAT-PACK.md) :
//   8 octets  « SIMVELO1 »
//   uint32 LE longueur L de l'en-tête JSON, puis L octets JSON (UTF-8)
//   puis les sections binaires, aux positions données dans l'en-tête (relatives au début du fichier)
// En-tête : { version: 1, name, route: { name, pts: [[lat, lon, alt], ...] },
//             sections: { terrain: { offset, length }, ortho?: { offset, length } } }
// terrain = fichier « terrain.bin » (gzip) de tools/prep/build.py ; ortho = « ortho.bin » de tools/prep/ortho.py.
const MAGIC = 'SIMVELO1';
// ---- packs protégés « SIMVELO2 » : seul le convertisseur officiel sait les fabriquer ----
// 8 octets « SIMVELO2 », 12 octets nonce, puis le pack SIMVELO1 complet chiffré en AES-256-GCM
// (étiquette de 16 octets à la fin, sans données associées). Format défini avec le convertisseur 1.6.
// Transition : ACCEPT_PLAIN = true accepte encore les anciens packs SIMVELO1 (mettre false pour les refuser).
export const ACCEPT_PLAIN = true;
const KM = 'afda0f8a02c8912b52b0a979e4796fe6ccafa99206e251f6b6b71fd38f420649', KA = '57aaa5cea071e3013d9223d8a86354051e92ce9e919204804effa334df2d3b94';
const hex = (h) => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
function keyBytes() { const m = hex(KM), x = hex(KA); return m.map((v, i) => v ^ x[i]); }
export const packMagic = (buf) => new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(8, buf.byteLength)));
export const isPack = (buf) => { const m = packMagic(buf); return m === 'SIMVELO2' || m === 'SIMVELO1'; };
// ---- packs signés « SIMVELO3 » (version payante) : fabriqués et signés par le serveur de conversion ----
// 8 octets « SIMVELO3 » | 64 octets signature ECDSA P-256 / SHA-256 (r||s) | uint32 LE L | L octets JSON (licence) | pack SIMVELO2/1
// La signature couvre tout après les 72 premiers octets ; seule la clé publique est dans l'appli (la clé privée reste sur le serveur).
const PUB = '3059301306072a8648ce3d020106082a8648ce3d030107034200040aaffbc6a1062dd97f6fafa1b12e6acac0065fea8b09e5b261951fe86fd3b740fe26728d9617e031164e3fafcf0f4f974b562934abdb9ec704bb2fff02ee4d6a';
export const isSigned = (buf) => packMagic(buf) === 'SIMVELO3';
async function verifySigned(buf) {
  const u8 = new Uint8Array(buf);
  if (!crypto?.subtle) throw new Error('Ce navigateur ne sait pas ouvrir les packs protégés (ouvrez la page en https).');
  const key = await crypto.subtle.importKey('spki', hex(PUB), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, u8.subarray(8, 72), u8.subarray(72));
  if (!ok) throw new Error('Pack abîmé ou non officiel : impossible de l\'ouvrir.');
  const L = new DataView(buf).getUint32(72, true);
  return u8.slice(76 + L).buffer;
}
// rend le pack SIMVELO1 en clair (ou lève une erreur compréhensible)
export async function unwrapPack(buf) {
  if (packMagic(buf) === 'SIMVELO3') buf = await verifySigned(buf);
  const m = packMagic(buf);
  if (m === 'SIMVELO1') { if (ACCEPT_PLAIN) return buf; throw new Error("Ce pack n'a pas été fabriqué par le convertisseur officiel : refaites-le avec la dernière version du convertisseur."); }
  if (m !== 'SIMVELO2') throw new Error("Ce fichier n'est pas un pack de parcours (.simvelo).");
  const u8 = new Uint8Array(buf);
  if (!crypto?.subtle) throw new Error('Ce navigateur ne sait pas ouvrir les packs protégés (ouvrez la page en https).');
  const key = await crypto.subtle.importKey('raw', keyBytes(), 'AES-GCM', false, ['decrypt']);
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(8, 20) }, key, u8.subarray(20));
  } catch (e) { throw new Error('Pack abîmé ou non officiel : impossible de l\'ouvrir.'); }
}


export function parsePack(buf) {
  const u8 = new Uint8Array(buf);
  if (new TextDecoder().decode(u8.subarray(0, 8)) !== MAGIC) throw new Error("Ce fichier n'est pas un pack de parcours (.simvelo).");
  const dv = new DataView(buf), L = dv.getUint32(8, true);
  const H = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + L)));
  if (!H.route || !H.route.pts || !H.sections || !H.sections.terrain) throw new Error('Pack incomplet (parcours ou terrain manquant).');
  const sec = (s) => s ? u8.subarray(s.offset, s.offset + s.length) : null;
  return { header: H, route: H.route, terrain: sec(H.sections.terrain), ortho: sec(H.sections.ortho) };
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
export async function libAdd(name, kind, data, km) {
  const list = await libList();
  const old = list.find(e => e.name === name && e.kind === kind);
  const id = old ? old.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await idbPut('lib:' + id, data);
  const meta = { id, name, kind, km, size: data.byteLength || data.length || 0, date: Date.now() };
  await idbPut('libindex', [meta, ...list.filter(e => e.id !== id)]);
  return id;
}
export async function libGet(id) { try { return await idbGet('lib:' + id); } catch (e) { return null; } }
export async function libDel(id) { try { await idbDel('lib:' + id); await idbPut('libindex', (await libList()).filter(e => e.id !== id)); } catch (e) {} }
export async function libTouch(id) { const list = await libList(); const e = list.find(x => x.id === id); if (e) { e.date = Date.now(); await idbPut('libindex', [e, ...list.filter(x => x.id !== id)]); } }
