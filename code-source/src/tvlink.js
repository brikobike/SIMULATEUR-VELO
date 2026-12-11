// Écran TV : le téléphone garde le Bluetooth et la simulation, et envoie l'état ~5 fois par seconde
// à la TV par le même relais MQTT public que « Rouler à plusieurs ». La TV ne fait que dessiner.
// Appairage : un code à 4 chiffres affiché sur le téléphone, tapé sur la TV.
import mqtt from 'mqtt';
import { BROKERS } from './multiplayer.js';

const topicOf = (code) => `simvelo/tv1/${code}`;
export const newCode = () => String(1000 + Math.floor(Math.random() * 9000));

class Link {
  constructor(role) { this.role = role; this.client = null; this.connected = false; this.onstatus = null; this.onmsg = null; this.peerAt = 0; }
  get active() { return !!this.client; }
  start(code, brokerUrl) {
    this.stop();
    this.code = code; this.base = topicOf(code);
    const urls = brokerUrl ? [brokerUrl] : BROKERS; let k = 0;
    const id = Math.random().toString(36).slice(2, 10);
    const tryNext = () => {
      const url = urls[k % urls.length]; k++;
      this.onstatus?.('connexion');
      const c = mqtt.connect(url, { clientId: `simvelo-${this.role}-${id}-${k}`, clean: true, connectTimeout: 8000, reconnectPeriod: 0 });
      this.client = c;
      c.on('connect', () => { this.connected = true; c.subscribe(this.base + (this.role === 'tv' ? '/s' : '/t')); this.onstatus?.('relais'); this.hello?.(); });
      c.on('message', (tp, buf) => { if (!buf.length) return; let m; try { m = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return; } this.peerAt = performance.now(); this.onmsg?.(m); });
      const fail = () => {
        if (this.client !== c) return;
        this.connected = false; c.end(true);
        if (k < urls.length * 4) setTimeout(() => { if (this.client === c) tryNext(); }, 1500);
        else { this.client = null; this.onstatus?.('echec'); }
      };
      c.on('error', fail); c.on('close', fail);
    };
    tryNext();
  }
  stop() { const c = this.client; this.client = null; this.connected = false; if (c) { try { c.end(); } catch (e) {} } }
  send(sub, obj) { if (this.connected) { try { this.client.publish(this.base + sub, JSON.stringify(obj), { qos: 0 }); } catch (e) {} } }
  get peerAlive() { return performance.now() - this.peerAt < 5000; }
}

// côté téléphone : publie l'état, écoute la présence de la TV
export class TvSender extends Link {
  constructor() { super('phone'); this.lastPub = 0; }
  tick(state) {
    const now = performance.now();
    if (!this.connected || now - this.lastPub < 200) return;
    this.lastPub = now; this.send('/s', state);
  }
}
// côté TV : reçoit l'état, signale sa présence toutes les 2 s
export class TvReceiver extends Link {
  constructor() { super('tv'); this.hb = 0; }
  start(code, url) { super.start(code, url); clearInterval(this.hb); this.hb = setInterval(() => this.send('/t', { tv: 1 }), 2000); this.hello = () => this.send('/t', { tv: 1 }); }
  stop() { clearInterval(this.hb); super.stop(); }
}
