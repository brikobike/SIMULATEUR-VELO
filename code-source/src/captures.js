// Photos (📷) et petites vidéos (🎥) prises pendant la sortie, à ajouter ensuite à la sortie dans Strava.
// Strava ne laisse pas les applis ordinaires envoyer des photos (réservé à ses partenaires, comme Zwift) :
// les captures sont gardées dans l'appareil (IndexedDB) puis proposées à la fin : Partager / Enregistrer.
const DB = 'simvelo-captures', ST = 'c', VIDEO_MAX = 30, GARDER = 40;
let dbP = null;
const db = () => dbP || (dbP = new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => { dbP = null; rej(r.error); };
}));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(ST, mode); const out = fn(t.objectStore(ST)); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };

export const captures = {
  pending: null,        // photo demandée : prise juste après le prochain rendu (l'image du canvas n'est lisible qu'à ce moment-là)
  rec: null,            // enregistrement vidéo en cours
  // appelé par la boucle de rendu, juste après renderer.render()
  overlay: null,         // (ctx, largeur, hauteur) : dessine les compteurs sur l'image (fourni par main.js)
  // copie de l'image 3D + compteurs dans un canvas 2D
  // max : plus grand côté (vidéo : 1280 px, assez pour Strava et bien plus léger à mélanger 30 fois par seconde)
  compose(src, dst, max = 0) {
    const k = max && Math.max(src.width, src.height) > max ? max / Math.max(src.width, src.height) : 1;
    const w = Math.round(src.width * k / 2) * 2, h = Math.round(src.height * k / 2) * 2;
    if (dst.width !== w || dst.height !== h) { dst.width = w; dst.height = h; }
    const ctx = dst.getContext('2d', { alpha: false }); ctx.drawImage(src, 0, 0, w, h);
    try { this.overlay?.(ctx, dst.width, dst.height); } catch (e) {}
    return dst;
  },
  // appelé par la boucle de rendu, juste après renderer.render() (l'image 3D n'est lisible qu'à ce moment-là)
  afterRender(canvas) {
    // vidéo : une image toutes les 33 ms au plus (30 i/s), réduite à 1280 px
    if (this.rec) { const n = performance.now(); if (n - this.rec.last >= 30) { this.rec.last = n; this.compose(canvas, this.rec.cv, 1280); } }
    const p = this.pending; if (!p) return; this.pending = null;
    try { this.compose(canvas, document.createElement('canvas')).toBlob((b) => b ? this.add('photo', b, p.info).then(p.done, p.fail) : p.fail(new Error('image vide')), 'image/jpeg', 0.92); }
    catch (e) { p.fail(e); }
  },
  photo(info) { return new Promise((done, fail) => { this.pending = { info, done, fail }; }); },
  get filming() { return !!this.rec; },
  // vidéo : flux du canvas 3D (sans les compteurs), 30 s au plus
  // son : piste audio de l'appli (nature, musique), facultative
  startVideo(canvas, info, onStop, son = null, { max = VIDEO_MAX, debit = 5_000_000 } = {}) {
    if (this.rec || !canvas.captureStream || !window.MediaRecorder) return false;
    const types = son ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const type = types.find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return false;
    const cv = document.createElement('canvas'); this.compose(canvas, cv, 1280);   // image 3D + compteurs, redessinée à chaque image
    if (!cv.captureStream) return false;
    const stream = cv.captureStream(30), parts = [];
    if (son) stream.addTrack(son);
    const mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: debit, audioBitsPerSecond: 128_000 });
    mr.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop()); clearTimeout(this.rec?.tm); this.rec = null;
      const blob = new Blob(parts, { type: type.split(';')[0] });
      (blob.size ? this.add('video', blob, info) : Promise.resolve(null)).then(onStop, () => onStop(null));
    };
    mr.start(1000);
    this.rec = { mr, cv, last: 0, t0: Date.now(), tm: setTimeout(() => this.stopVideo(), max * 1000) };
    return true;
  },
  stopVideo() { if (this.rec && this.rec.mr.state !== 'inactive') this.rec.mr.stop(); },
  async add(kind, blob, info = {}) {
    const c = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), kind, t: Date.now(), km: info.km ?? null, route: info.route || '', type: blob.type, blob };
    await tx('readwrite', (s) => s.put(c));
    this.tidy();
    return c;
  },
  // captures prises entre deux instants (début et fin de la sortie, en ms)
  async list(from, to) {
    try { const all = await tx('readonly', (s) => s.getAll()); return (all || []).filter((c) => c.t >= from && c.t <= to).sort((a, b) => a.t - b.t); } catch (e) { return []; }
  },
  async remove(id) { try { await tx('readwrite', (s) => s.delete(id)); } catch (e) {} },
  // place : seulement les GARDER captures les plus récentes
  async tidy() {
    try { const all = await tx('readonly', (s) => s.getAllKeys()); if (all.length > GARDER) { const old = all.sort((a, b) => parseInt(a) - parseInt(b)).slice(0, all.length - GARDER); await tx('readwrite', (s) => old.forEach((k) => s.delete(k))); } } catch (e) {}
  },
  fileName(c) {
    const d = new Date(c.t), p = (n) => String(n).padStart(2, '0');
    const ext = c.kind === 'photo' ? 'jpg' : (/mp4/.test(c.type) ? 'mp4' : 'webm');
    return `briko-ride-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
  },
  file(c) { return new File([c.blob], this.fileName(c), { type: c.type }); },
  // appli Android (Capacitor) : un seul partage avec tous les fichiers (Android refuse un 2e partage
  // tant que le 1er est ouvert : « Can't share while sharing is in progress »)
  get native() { const P = window.Capacitor?.Plugins; return !!(P && P.Share && P.Filesystem); },
  // appli Android 1.4 et plus : enregistrement direct dans la galerie (album BRIKO-RIDE ULTRA)
  get gallery() { const P = window.Capacitor?.Plugins; return !!(P && P.Filesystem && P.SimVelo && P.SimVelo.saveMedia); },
  async toCache(c) {
    if (c.blob.size > 12e6) {   // longue vidéo (vélodrome) : écrite par morceaux, un seul bloc ferait manquer de mémoire
      const F = window.Capacitor.Plugins.Filesystem, path = this.fileName(c), PAS = 3 * 1024 * 1024; let uri;
      for (let i = 0; i < c.blob.size; i += PAS) { const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(c.blob.slice(i, i + PAS)); });
        if (!i) uri = (await F.writeFile({ path, data, directory: 'CACHE' })).uri; else await F.appendFile({ path, data, directory: 'CACHE' }); }
      return uri;
    }
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(c.blob); });
    return (await window.Capacitor.Plugins.Filesystem.writeFile({ path: this.fileName(c), data: b64, directory: 'CACHE' })).uri;
  },
  async shareNative(list) {
    const uris = [];
    for (const c of list) uris.push(await this.toCache(c));
    try { await window.Capacitor.Plugins.Share.share({ files: uris, dialogTitle: 'Enregistrer ou envoyer' }); }
    catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
    return true;
  },
  // copie dans la galerie du téléphone ; renvoie le nombre de fichiers enregistrés (false : appli trop ancienne)
  async saveGallery(list) {
    if (!this.gallery) return false;
    let n = 0;
    for (const c of list) {
      const uri = await this.toCache(c);
      try { await window.Capacitor.Plugins.SimVelo.saveMedia({ uri, name: this.fileName(c), mime: c.type || (c.kind === 'photo' ? 'image/jpeg' : 'video/mp4') }); n++; }
      catch (e) { if (!n && /not implemented|unimplemented/i.test(String(e && (e.code || e.message)))) return false; throw e; }
    }
    return n;
  },
  // menu Partager du téléphone (galerie, Strava, WhatsApp…) ; renvoie false s'il n'existe pas ici
  async share(list) {
    if (this.native) return this.shareNative(list);
    const files = list.map((c) => this.file(c));
    if (!navigator.share || (navigator.canShare && !navigator.canShare({ files }))) return false;
    try { await navigator.share({ files }); } catch (e) { if (e.name !== 'AbortError') return false; }
    return true;
  },
  // enregistrer : galerie du téléphone dans l'appli Android (1.4+), sinon un téléchargement par fichier.
  // Renvoie { gallery: n } quand c'est allé dans la galerie, { shared: true } (ancienne appli : partage), sinon {}.
  async saveAll(list) {
    if (this.native) {
      const n = await this.saveGallery(list);
      if (n !== false) return { gallery: n };
      await this.shareNative(list); return { shared: true };
    }
    for (const c of list) { this.webDownload(c); await new Promise((r) => setTimeout(r, 400)); }
    return {};
  },
  download(c) { return this.saveAll([c]); },
  // ---------- enregistrement automatique, dès la prise (Patrick : « sans avoir à cliquer sur Enregistrer ») ----------
  // 'galerie' : appli Android 1.4+ ; 'dossier' : navigateur, dossier Téléchargements ; '' : impossible sans une question
  // à chaque fois (iPhone/iPad, appli installée PC/Mac, vieille appli Android) : les captures attendent la fin de la sortie.
  get autoMode() {
    if (this.native) return this.gallery ? 'galerie' : '';
    if (window.SIMVELO_APP || /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)) return '';
    return 'dossier';
  },
  attente: Promise.resolve(),   // une capture à la fois (deux photos dans la même seconde ont le même nom)
  // renvoie le mode utilisé, ou '' si rien n'a été enregistré (la capture reste dans l'appli dans tous les cas)
  autoSave(c) {
    const mode = this.autoMode; if (!mode || !c) return Promise.resolve('');
    const p = this.attente.then(async () => {
      if (mode === 'galerie') { if (!(await this.saveGallery([c]))) return ''; } else this.webDownload(c);
      await this.marquer([c], mode); return mode;
    }).catch(() => '');
    this.attente = p; return p;
  },
  // retenu avec la capture : « déjà enregistrée », pour ne pas la proposer une deuxième fois
  async marquer(list, mode) {
    for (const c of list) { c.auto = mode; try { await tx('readwrite', (s) => { const r = s.get(c.id); r.onsuccess = () => { if (r.result) s.put({ ...r.result, auto: mode }); }; }); } catch (e) {} }
  },
  webDownload(c) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(c.blob); a.download = this.fileName(c);
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
};
