// Cycliste détaillé (modèle acheté sur CGTrader, licence « Royalty Free ») : fichier rider2.bin protégé,
// préparé par tools/prep/make_rider_glb.py (maillage, squelette greffé, poids, textures webp).
// Chargé en arrière-plan ; tant qu'il n'est pas prêt (ou si le chargement échoue) on garde le cycliste MakeHuman.
import { decryptAsset } from './pack.js';
let DATA = null, PROMISE = null;
export const rider2 = () => DATA;
export function loadRider2(url = 'rider2.bin?v=1') {
  if (PROMISE) return PROMISE;
  PROMISE = (async () => {
    if (new URLSearchParams(location.search).has('oldrider')) return null;
    const r = await fetch(url); if (!r.ok) throw new Error('rider2 ' + r.status);
    const plain = await decryptAsset(await r.arrayBuffer());
    const u8 = new Uint8Array(plain);
    if (new TextDecoder().decode(u8.subarray(0, 8)) !== 'BRRIDER1') throw new Error('rider2 format');
    const L = new DataView(plain).getUint32(8, true), meta = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + L)));
    const b = plain.slice(12 + L), A = {};
    for (const [k, [off, dt, shape]] of Object.entries(meta.layout)) {
      const T = { '<i2': Int16Array, '<u2': Uint16Array, '|u1': Uint8Array, '|i1': Int8Array, '<f4': Float32Array }[dt];
      A[k] = new T(b, off, shape.reduce((x, y) => x * y, 1));
    }
    const imgs = await Promise.all(meta.tex.map(async ([off, len]) => {
      const blob = new Blob([new Uint8Array(b, off, len)], { type: 'image/webp' });
      if (self.createImageBitmap) return createImageBitmap(blob);
      const im = new Image(); im.src = URL.createObjectURL(blob); await im.decode(); return im;
    }));
    DATA = { meta, A, imgs };
    return DATA;
  })().catch(e => { console.warn('cycliste détaillé indisponible', e); return null; });
  return PROMISE;
}
