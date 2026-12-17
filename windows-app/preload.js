// Pont minimal entre les fenêtres de l'appli et le programme (Windows ou Mac).
const { contextBridge, ipcRenderer } = require('electron');
const MAC = process.platform === 'darwin';
contextBridge.exposeInMainWorld('SIMVELO_APP', MAC ? 'mac' : 'windows');
contextBridge.exposeInMainWorld('brikoWin', {
  mac: MAC,
  choisirBT: (id) => ipcRenderer.send('bt-choix', id || ''),
  surListeBT: (f) => ipcRenderer.on('bt-liste', (_e, l) => f(l)),
  surEtat: (f) => ipcRenderer.on('etat', (_e, s) => f(s)),
});

// ---------- Appareils Bluetooth mémorisés ----------
// Electron ne garde pas les autorisations Bluetooth d'un lancement à l'autre : navigator.bluetooth.getDevices()
// y rend toujours une liste vide et l'identifiant d'un appareil change à chaque fois. La page (10.92 et suivantes)
// s'en sert pour reconnecter toute seule le home-trainer, la ceinture et les manettes. On le refait ici :
// - chaque appareil choisi est retenu avec son adresse et la demande d'origine (filtres, services) ;
// - son identifiant devient stable (« briko-… », dérivé de l'adresse) ;
// - getDevices() rend les appareils retenus : ceux de la séance en cours tout de suite, les autres après une
//   courte recherche faite par le programme (sans fenêtre de choix).
contextBridge.exposeInMainWorld('brikoBT', {
  dernierChoix: () => ipcRenderer.invoke('bt-dernier'),
  retrouver: (adrs) => ipcRenderer.invoke('bt-retrouver', adrs),
  annuler: () => ipcRenderer.invoke('bt-annuler'),
});

contextBridge.executeInMainWorld({ func: function () {
  if (location.protocol !== 'briko:') return;
  const bt = navigator.bluetooth, api = window.brikoBT;
  if (!bt || !bt.requestDevice || !api) return;
  const CLE = 'briko:btMemo', MAX = 5;
  const orig = bt.requestDevice.bind(bt);
  const parAdr = new Map(); // adresse -> BluetoothDevice de cette séance
  const lire = () => { try { const l = JSON.parse(localStorage.getItem(CLE)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const ecrire = (l) => { try { localStorage.setItem(CLE, JSON.stringify(l.slice(0, MAX))); } catch (e) {} };
  const enc = (v) => {
    if (v instanceof ArrayBuffer) return { __u8: Array.from(new Uint8Array(v)) };
    if (ArrayBuffer.isView(v)) return { __u8: Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (Array.isArray(v)) return v.map(enc);
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = enc(v[k]); return o; }
    return v;
  };
  const dec = (v) => {
    if (Array.isArray(v)) return v.map(dec);
    if (v && typeof v === 'object') {
      if (Array.isArray(v.__u8)) return new Uint8Array(v.__u8);
      const o = {}; for (const k of Object.keys(v)) o[k] = dec(v[k]); return o;
    }
    return v;
  };
  const idStable = (adr) => { let h = 5381; for (const c of adr) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return 'briko-' + h.toString(36) + '-' + adr.replace(/[^A-Za-z0-9]/g, '').slice(-12); };
  const marquer = (d, adr) => {
    try { Object.defineProperty(d, 'id', { value: idStable(adr), configurable: true, enumerable: true }); } catch (e) {}
    parAdr.set(adr, d);
    return d;
  };

  bt.requestDevice = async function (opts) {
    await api.annuler().catch(() => {}); // une recherche automatique en cours laisse la place au choix de la personne
    const d = await orig(opts);
    const adr = await api.dernierChoix().catch(() => '');
    if (adr) {
      marquer(d, adr);
      const l = lire().filter((e) => e.adr !== adr);
      l.unshift({ adr, nom: d.name || '', opts: enc(opts || {}) });
      ecrire(l);
    }
    return d;
  };

  bt.getDevices = async function () {
    const l = lire(), res = [], chercher = [];
    for (const e of l) {
      const d = parAdr.get(e.adr);
      if (d && d.gatt && d.gatt.connected) res.push(d);
      else chercher.push(e.adr);
    }
    if (chercher.length) {
      const trouves = await api.retrouver(chercher).catch(() => []);
      for (const a of trouves || []) { const d = parAdr.get(a); if (d && !res.includes(d)) res.push(d); }
    }
    return res;
  };

  // Appelés par le programme (avec un geste simulé, sans quoi Chrome refuse requestDevice).
  Object.defineProperty(window, '__brikoBT', { value: Object.freeze({
    presence: () => orig({ acceptAllDevices: true }).then(() => true, () => false),
    cible: async (adr) => {
      const e = lire().find((x) => x.adr === adr);
      if (!e) return false;
      try {
        const d = marquer(await orig(dec(e.opts)), adr);
        // L'appareil vient d'être vu : inutile que la page attende encore ses annonces avant de s'y connecter.
        try { Object.defineProperty(d, 'watchAdvertisements', { value: undefined, configurable: true }); } catch (x) {}
        return true;
      } catch (x) { return false; }
    },
  }) });
} });
