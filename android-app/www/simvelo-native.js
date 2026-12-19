// Appli Android du simulateur vélo : pont entre la page web (GitHub Pages) et Android.
// Injecté par l'appli avant le chargement de la page (SimVeloPlugin.java).
//  1. navigator.bluetooth : la WebView Android n'a pas de Web Bluetooth ; on l'imite avec le
//     plugin natif @capacitor-community/bluetooth-le, pour que bluetooth.js et zwiftride.js marchent tels quels.
//  2. Téléchargements (export .tcx) : la WebView ne sait pas enregistrer un blob ; on passe par le
//     partage Android (Enregistrer dans Fichiers, Drive, mail…).
(function () {
  if (window.top !== window || window.__simveloNative) return;
  window.__simveloNative = true;
  const cap = window.Capacitor;
  if (!cap || !cap.Plugins) return;
  const P = () => cap.Plugins.BluetoothLe;
  window.SIMVELO_APP = 'android';

  // ---------- UUID ----------
  const NAMES = {
    battery_service: 0x180f, battery_level: 0x2a19, heart_rate: 0x180d, heart_rate_measurement: 0x2a37,
    fitness_machine: 0x1826, cycling_power: 0x1818, cycling_speed_and_cadence: 0x1816, device_information: 0x180a,
    generic_access: 0x1800, generic_attribute: 0x1801,
  };
  const full = (n) => '0000' + n.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb';
  function uuid(u) {
    if (typeof u === 'number') return full(u);
    u = String(u).toLowerCase();
    if (NAMES[u] != null) return full(NAMES[u]);
    if (/^[0-9a-f]{4}$/.test(u)) return full(parseInt(u, 16));
    if (/^[0-9a-f]{8}$/.test(u)) return u + '-0000-1000-8000-00805f9b34fb';
    return u;
  }
  const hexToDV = (h) => {
    if (!h) return new DataView(new ArrayBuffer(0));
    if (typeof h !== 'string') return h;
    const s = h.replace(/[^0-9a-fA-F]/g, ''), b = new Uint8Array(s.length >> 1);
    for (let i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16);
    return new DataView(b.buffer);
  };
  const toHex = (v) => {
    const b = v instanceof ArrayBuffer ? new Uint8Array(v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : Uint8Array.from(v);
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  };
  const err = (name, msg) => { try { return new DOMException(msg, name); } catch (e) { const x = new Error(msg); x.name = name; return x; } };

  // une seule opération Bluetooth à la fois (Android n'aime pas les demandes en parallèle)
  let queue = Promise.resolve();
  const q = (fn) => { const r = queue.then(fn, fn); queue = r.catch(() => {}); return r; };

  let ready = null;
  function init() {
    if (!ready) ready = (async () => {
      await P().initialize({ androidNeverForLocation: true });
      try { const { value } = await P().isEnabled(); if (!value) await P().requestEnable(); } catch (e) {}
    })().catch((e) => { ready = null; throw err('SecurityError', 'Bluetooth refusé : autorisez « Appareils à proximité » pour l\'appli BRIKO-RIDE ULTRA (' + (e.message || e) + ')'); });
    return ready;
  }

  // ---------- objets imitant Web Bluetooth ----------
  class Characteristic extends EventTarget {
    constructor(service, c) {
      super(); this.service = service; this.uuid = c.uuid; this.value = null; this._listener = null;
      const p = c.properties || {};
      this.properties = { read: !!p.read, write: !!p.write, writeWithoutResponse: !!p.writeWithoutResponse, notify: !!p.notify, indicate: !!p.indicate };
    }
    get _a() { return { deviceId: this.service.device.id, service: this.service.uuid, characteristic: this.uuid }; }
    async readValue() { const r = await q(() => P().read(this._a)); this.value = hexToDV(r.value); return this.value; }
    writeValue(v) { return q(() => P().write({ ...this._a, value: toHex(v) })).then(() => {}); }
    writeValueWithResponse(v) { return this.writeValue(v); }
    writeValueWithoutResponse(v) { return q(() => P().writeWithoutResponse({ ...this._a, value: toHex(v) })).then(() => {}); }
    async startNotifications() {
      const a = this._a, key = `notification|${a.deviceId}|${a.service}|${a.characteristic}`;
      await q(async () => {
        if (this._listener) { try { (await this._listener).remove(); } catch (e) {} }
        this._listener = P().addListener(key, (ev) => {
          this.value = hexToDV(ev && ev.value);
          this.dispatchEvent(new Event('characteristicvaluechanged'));
        });
        await this._listener;
        await P().startNotifications(a);
      });
      return this;
    }
    async stopNotifications() {
      await q(async () => { try { await P().stopNotifications(this._a); } catch (e) {} if (this._listener) { try { (await this._listener).remove(); } catch (e) {} this._listener = null; } });
      return this;
    }
  }
  class Service {
    constructor(device, s) { this.device = device; this.uuid = s.uuid; this.isPrimary = true; this._chars = s.characteristics || []; }
    async getCharacteristic(u) {
      u = uuid(u); const c = this._chars.find((x) => x.uuid.toLowerCase() === u);
      if (!c) throw err('NotFoundError', 'Caractéristique absente : ' + u);
      const k = this.device._cache, key = this.uuid + '/' + u;
      return k[key] || (k[key] = new Characteristic(this, c));
    }
    async getCharacteristics(u) { return Promise.all(this._chars.filter((c) => !u || c.uuid.toLowerCase() === uuid(u)).map((c) => this.getCharacteristic(c.uuid))); }
  }
  class Gatt {
    constructor(device) { this.device = device; this.connected = false; this._services = null; }
    async connect() {
      await init();
      const id = this.device.id;
      await q(async () => {
        if (!this._disc) this._disc = P().addListener(`disconnected|${id}`, () => {
          if (!this.connected) return;
          this.connected = false; this._services = null; this.device._cache = {};
          this.device.dispatchEvent(new Event('gattserverdisconnected'));
        });
        await this._disc;
        await P().connect({ deviceId: id, timeout: 15000 });
        const r = await P().getServices({ deviceId: id });
        this._services = (r && r.services) || [];
      });
      this.connected = true;
      return this;
    }
    disconnect() {
      if (!this.connected) return;
      q(() => P().disconnect({ deviceId: this.device.id })).catch(() => {});
      // Web Bluetooth prévient aussi quand c'est nous qui coupons
      this.connected = false; this.device._cache = {};
      setTimeout(() => this.device.dispatchEvent(new Event('gattserverdisconnected')), 0);
    }
    async getPrimaryService(u) {
      if (!this.connected) throw err('NetworkError', 'Appareil non connecté');
      u = uuid(u); const s = (this._services || []).find((x) => x.uuid.toLowerCase() === u);
      if (!s) throw err('NotFoundError', 'Service absent : ' + u);
      return new Service(this.device, s);
    }
    async getPrimaryServices(u) { return (this._services || []).filter((s) => !u || s.uuid.toLowerCase() === uuid(u)).map((s) => new Service(this.device, s)); }
  }
  class Device extends EventTarget {
    constructor(id, name) { super(); this.id = id; this.name = name || ''; this._cache = {}; this.gatt = new Gatt(this); }
  }

  // ---------- appareils déjà choisis : relistés par getDevices() pour se reconnecter sans fenêtre ----------
  // (Android se connecte directement à une adresse connue, sans recherche)
  const KNOWN = 'simvelo:nativeKnown', devs = new Map();
  const knownList = () => { try { return JSON.parse(localStorage.getItem(KNOWN)) || []; } catch (e) { return []; } };
  function remember(id, name) {
    const l = knownList().filter((x) => x.id !== id); l.unshift({ id, name: name || '' });
    try { localStorage.setItem(KNOWN, JSON.stringify(l.slice(0, 12))); } catch (e) {}
  }
  const known = (id, name) => { let d = devs.get(id); if (!d) devs.set(id, d = new Device(id, name)); return d; };

  // ---------- choix de l'appareil (fenêtre comme dans Chrome) ----------
  function matches(r, filters) {
    if (!filters || !filters.length) return true;
    const name = (r.localName || (r.device && r.device.name) || '');
    const uu = (r.uuids || []).map((x) => x.toLowerCase());
    const md = r.manufacturerData || {};
    return filters.some((f) => {
      if (f.services && !f.services.every((s) => uu.includes(uuid(s)))) return false;
      if (f.name && name !== f.name) return false;
      if (f.namePrefix && !name.startsWith(f.namePrefix)) return false;
      // dataPrefix : ex. Zwift Ride, seule la manette gauche (1er octet 0x08) est proposée
      if (f.manufacturerData && !f.manufacturerData.every((m) => {
        const v = md[String(m.companyIdentifier)]; if (v == null) return false;
        if (!m.dataPrefix) return true;
        const dv = hexToDV(v), pre = m.dataPrefix instanceof Uint8Array ? m.dataPrefix : new Uint8Array(m.dataPrefix.buffer || m.dataPrefix);
        if (dv.byteLength < pre.length) return false;
        for (let i = 0; i < pre.length; i++) if (dv.getUint8(i) !== pre[i]) return false;
        return true;
      })) return false;
      return true;
    });
  }
  function picker(options) {
    return new Promise((resolve, reject) => {
      const found = new Map();
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif';
      box.innerHTML = '<div style="background:#fff;color:#111;border-radius:14px;width:min(92vw,420px);max-height:80vh;display:flex;flex-direction:column;box-shadow:0 8px 30px rgba(0,0,0,.4)">'
        + '<div style="padding:16px 18px 6px;font-size:18px;font-weight:600">Choisissez l\'appareil</div>'
        + '<div class="sv-st" style="padding:0 18px 8px;font-size:13px;color:#666">Recherche en cours…</div>'
        + '<div class="sv-list" style="overflow:auto;flex:1;min-height:80px"></div>'
        + '<div style="padding:10px 18px;text-align:right"><button class="sv-x" style="font-size:16px;padding:8px 16px;border:0;background:none;color:#e65c00;font-weight:600">Annuler</button></div></div>';
      const list = box.querySelector('.sv-list'), st = box.querySelector('.sv-st');
      let done = false, scanning = false, listener = null;
      const finish = async (dev, e) => {
        if (done) return; done = true; clearTimeout(tmo);
        box.remove();
        try { if (listener) (await listener).remove(); } catch (x) {}
        if (scanning) { try { await P().stopLEScan(); } catch (x) {} }
        dev ? resolve(dev) : reject(e || err('NotFoundError', 'User cancelled the requestDevice() chooser.'));
      };
      box.querySelector('.sv-x').onclick = () => finish(null);
      const draw = () => {
        list.innerHTML = '';
        for (const [id, d] of found) {
          const b = document.createElement('button');
          b.style.cssText = 'display:block;width:100%;text-align:left;padding:14px 18px;border:0;border-top:1px solid #eee;background:none;font-size:16px;color:#111';
          b.textContent = (d.name || 'Appareil sans nom') + '  ';
          const s = document.createElement('span'); s.style.cssText = 'color:#999;font-size:12px'; s.textContent = d.rssi ? d.rssi + ' dBm' : ''; b.appendChild(s);
          b.onclick = () => { remember(id, d.name); finish(known(id, d.name)); };
          list.appendChild(b);
        }
        st.textContent = found.size ? 'Touchez votre appareil (la recherche continue)' : 'Recherche en cours… réveillez l\'appareil (pédalez, mouillez la ceinture)';
      };
      const tmo = setTimeout(() => { if (!found.size) st.textContent = 'Toujours rien : vérifiez que l\'appareil est allumé et qu\'il n\'est pas déjà connecté à une autre appli (Zwift, Tacx…)'; }, 20000);
      (document.body || document.documentElement).appendChild(box);
      (async () => {
        try {
          await init();
          listener = P().addListener('onScanResult', (r) => {
            if (done || !r || !r.device) return;
            const id = r.device.deviceId, name = r.localName || r.device.name || '';
            const old = found.get(id);
            if (!old && !(options.acceptAllDevices || matches(r, options.filters))) return;
            if (!old || (name && old.name !== name)) { found.set(id, { name: name || (old && old.name), rssi: r.rssi }); draw(); }
          });
          await listener;
          await P().requestLEScan({ allowDuplicates: true });
          scanning = true;
        } catch (e) { finish(null, e.name ? e : err('NotFoundError', 'Bluetooth : ' + (e.message || e))); }
      })();
    });
  }

  const bluetooth = {
    getAvailability: async () => { try { await init(); return true; } catch (e) { return false; } },
    requestDevice: (options = {}) => picker(options),
    getDevices: async () => knownList().map((x) => known(x.id, x.name)),
    remembers: true,   // la page sait que getDevices() donne vraiment les appareils déjà choisis
    addEventListener() {}, removeEventListener() {},
  };
  try { Object.defineProperty(navigator, 'bluetooth', { value: bluetooth, configurable: true }); } catch (e) { navigator.bluetooth = bluetooth; }

  // ---------- téléchargements (blob) → partage Android ----------
  const blobs = new Map(), create = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (o) => { const u = create(o); if (o instanceof Blob) blobs.set(u, o); return u; };
  const toB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
  async function save(href, name) {
    try {
      const blob = blobs.get(href) || await (await fetch(href)).blob();
      const { uri } = await cap.Plugins.Filesystem.writeFile({ path: name, data: await toB64(blob), directory: 'CACHE' });
      await cap.Plugins.Share.share({ title: name, files: [uri], dialogTitle: 'Enregistrer ou envoyer ' + name });
    } catch (e) { if (!/cancel/i.test(String(e && e.message))) alert('Enregistrement impossible : ' + (e.message || e)); }
  }
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[download]');
    if (!a || !/^(blob|data):/.test(a.href)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    save(a.href, a.getAttribute('download') || 'fichier');
  }, true);
})();

// ---------- Box TV Android : télécommande ----------
// Flèches : si un bouton ou un champ a le focus, elles le déplacent vers l'élément visible le plus proche
// dans cette direction (comme un menu de TV). Sinon elles restent au simulateur (puissance + / −).
// OK (Entrée) sans focus = premier bouton visible. Le focus clavier est entouré de jaune.
(function () {
  if (window.top !== window || window.__simveloTv) return;
  window.__simveloTv = true;
  const FOC = 'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
  const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const visible = (el) => {
    if (el.disabled || !el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05;
  };
  const style = () => {
    const st = document.createElement('style');
    st.textContent = ':focus-visible{outline:4px solid #ffcc00 !important;outline-offset:2px !important;box-shadow:0 0 0 7px rgba(0,0,0,.45) !important}';
    (document.head || document.documentElement).appendChild(st);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', style); else style();
  document.addEventListener('keydown', (e) => {
    const a = document.activeElement;
    const inUi = a && a !== document.body && a.matches && a.matches(FOC) && visible(a);
    const d = DIRS[e.key];
    if (d && inUi) {
      if (a.tagName === 'SELECT') return;
      if (a.tagName === 'INPUT' && /^(range|text|number|email|password|search|tel)$/.test(a.type) && d[0] !== 0) return;  // régler / écrire
      const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let best = null, bs = Infinity;
      for (const el of document.querySelectorAll(FOC)) {
        if (el === a || !visible(el)) continue;
        const q = el.getBoundingClientRect();
        const x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy;
        const along = x * d[0] + y * d[1];
        if (along <= 4) continue;
        const score = along + Math.abs(x * d[1] - y * d[0]) * 2.5;
        if (score < bs) { bs = score; best = el; }
      }
      if (best) { best.focus({ focusVisible: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      e.preventDefault(); e.stopImmediatePropagation();
      return;
    }
    if (e.key === 'Enter' && !inUi) {
      const first = Array.from(document.querySelectorAll(FOC)).find(visible);
      if (first) { first.focus({ focusVisible: true }); e.preventDefault(); e.stopImmediatePropagation(); }
    }
  }, true);
})();
