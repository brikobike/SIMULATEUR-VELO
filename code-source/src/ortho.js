// Photo aérienne IGN fine (tuiles WebP de 480 m à 2 m/pixel) près de la route.
// Fournie par data-ortho.js (window.ORTHO_B64). Décodage à la demande, en tâche de fond.
import * as THREE from 'three';

export class Ortho {
  static load(maxAniso) {
    const b64 = window.ORTHO_B64; if (!b64) return null;
    const bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    window.ORTHO_B64 = null;
    return new Ortho(u8, maxAniso);
  }
  constructor(u8, maxAniso) {
    const dv = new DataView(u8.buffer), hl = dv.getUint32(0, true);
    this.H = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl)));
    const n = this.H.n; let o = 4 + hl;
    const idx = new Int16Array(u8.buffer.slice(o, o + n * 4)); o += n * 4;
    const lens = new Uint32Array(u8.buffer.slice(o, o + n * 4)); o += n * 4;
    this.u8 = u8; this.map = new Map(); this.OT = this.H.OT; this.aniso = maxAniso;
    for (let k = 0; k < n; k++) { this.map.set(idx[2 * k] * 65536 + idx[2 * k + 1], { o, len: lens[k], tex: null, loading: false, fail: 0, bad: false }); o += lens[k]; }
    this.pending = 0;
  }
  // utilisable seulement si le parcours a le même repère que les données (parcours d'origine)
  matches(route) { return Math.abs(route.lat0 - this.H.lat0) < 1e-6 && Math.abs(route.lon0 - this.H.lon0) < 1e-6; }
  keyOf(x, z) { return Math.floor(x / this.OT) * 65536 + Math.floor(z / this.OT); }
  has(x, z) { const e = this.map.get(this.keyOf(x, z)); return !!e && !e.bad; }
  // libère les textures qui ne servent plus (mémoire graphique)
  release(used) {
    for (const [k, e] of this.map) if (e.tex && !used.has(k)) { e.tex.image.close?.(); e.tex.dispose(); e.tex = null; e.loading = false; }
  }
  // renvoie la texture si prête ; sinon lance le décodage et renvoie null
  get(x, z) {
    const e = this.map.get(this.keyOf(x, z)); if (!e) return null;
    if (e.tex) return e.tex;
    // 11.32 (Patrick, sommet du Ventoux : route enterrée, plaque dans le vide, cycliste qui vole) : une photo qui ne se
    // décodait pas (mémoire du téléphone / de la puce graphique) restait « en cours » pour toujours : la tuile de sol
    // l'attendait sans fin et on voyait le paysage lointain grossier à sa place. Et 6 décodages bloqués = plus aucune
    // photo. Maintenant : échec ou plus de 8 s = abandon, nouvel essai, et après 2 échecs la tuile se passe de photo.
    if (!e.loading && this.pending < 6) {
      e.loading = true; this.pending++;
      let done = false;
      const end = (ok) => { if (done) return; done = true; this.pending--; e.loading = false; if (!ok && ++e.fail >= 2) e.bad = true; };
      const timer = setTimeout(() => end(false), 8000);
      createImageBitmap(new Blob([this.u8.subarray(e.o, e.o + e.len)], { type: 'image/webp' })).then((bmp) => {
        const t = new THREE.Texture(bmp);
        t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = this.aniso;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
        e.tex = t; e.bad = false;
      }).then(() => end(true), () => end(false)).finally(() => clearTimeout(timer));
    }
    return null;
  }
}
