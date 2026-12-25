// Cycliste détaillé (modèle acheté sur CGTrader, licence « Royalty Free ») : fichier rider2.bin protégé,
// préparé par tools/prep/make_rider_glb.py (maillage, squelette greffé, poids, textures webp).
// Chargé en arrière-plan ; tant qu'il n'est pas prêt (ou si le chargement échoue) on garde le cycliste MakeHuman.
import { decryptAsset } from './pack.js';
// Cycliste femme : rider2f.bin (tools/prep/make_rider_glb_f.py), qui reprend de l'homme les textures identiques (chaussures, gants, lunettes).
// iPhone / iPad (12.09) : textures du cycliste réduites à 1024 px. iOS ferme la page quand elle prend trop de mémoire
// (retour au menu, Bluetooth coupé) ; en 2048 px, elles étaient le plus gros poste. ?texpleine = taille d'origine (essais).
const PETIT = (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !new URLSearchParams(location.search).has('texpleine');
async function reduite(blob) {
  const im = await createImageBitmap(blob), k = 1024 / Math.max(im.width, im.height);
  if (!PETIT || k >= 1) return im;
  const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
  const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, cv.width, cv.height); im.close?.();
  const r = await createImageBitmap(cv); cv.width = cv.height = 0;   // Safari garde sinon la mémoire du canevas
  return r;
}
const DATA = { m: null, f: null }, PROMISE = {};
export const rider2 = (fem = false) => DATA[fem ? 'f' : 'm'];
export function loadRider2(url = 'rider2.bin?v=1', sex = 'm') {
  if (PROMISE[sex]) return PROMISE[sex];
  return PROMISE[sex] = (async () => {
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
    const homme = meta.tex.some(t => t[0] < 0) ? await PROMISE.m : null;
    const imgs = await Promise.all(meta.tex.map(async ([off, len]) => {
      if (off < 0) { if (!homme) throw new Error('textures communes absentes'); return homme.imgs[len]; }
      const blob = new Blob([new Uint8Array(b, off, len)], { type: 'image/webp' });
      if (self.createImageBitmap) return reduite(blob);
      const im = new Image(); im.src = URL.createObjectURL(blob); await im.decode(); return im;
    }));
    return DATA[sex] = { meta, A, imgs };
  })().catch(e => { console.warn('cycliste détaillé indisponible', e); return null; });
}
