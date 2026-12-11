// « Pack de parcours » (.simvelo) : un seul fichier qui contient le parcours et son décor réel.
// Format (voir FORMAT-PACK.md) :
//   8 octets  « SIMVELO1 »
//   uint32 LE longueur L de l'en-tête JSON, puis L octets JSON (UTF-8)
//   puis les sections binaires, aux positions données dans l'en-tête (relatives au début du fichier)
// En-tête : { version: 1, name, route: { name, pts: [[lat, lon, alt], ...] },
//             sections: { terrain: { offset, length }, ortho?: { offset, length } } }
// terrain = fichier « terrain.bin » (gzip) de tools/prep/build.py ; ortho = « ortho.bin » de tools/prep/ortho.py.
const MAGIC = 'SIMVELO1';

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
