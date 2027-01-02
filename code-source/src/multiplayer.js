// Rouler à plusieurs : chaque simulateur publie sa position 1 fois par seconde sur un relais MQTT public
// (sans compte), dans un « salon » = parcours + nom de groupe. Les autres positions sont reçues et
// extrapolées entre deux messages (position + vitesse × temps écoulé).
import mqtt from 'mqtt';
import { paysOk } from './drapeaux.js';

export const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const TIMEOUT = 12000;   // un cycliste sans nouvelles depuis 12 s disparaît

const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'groupe';
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

export class Group {
  constructor() {
    this.id = Math.random().toString(36).slice(2, 10);
    this.client = null; this.connected = false; this.peers = new Map(); this.lastPub = 0;
    this.onstatus = null; this.onpeers = null; this.name = ''; this.jersey = 0;
  }
  get active() { return !!this.client; }
  join(name, group, routeKey, jersey, brokerUrl) {
    this.leave();
    this.name = String(name || 'Cycliste').slice(0, 20); this.jersey = jersey;
    this.room = `simvelo/v1/${hash(routeKey)}/${slug(group)}`;
    this.topic = `${this.room}/${this.id}`;
    const urls = brokerUrl ? [brokerUrl] : BROKERS;
    let k = 0;
    const tryNext = () => {
      const url = urls[k % urls.length]; k++;
      this.onstatus?.('connexion…', '');
      const c = mqtt.connect(url, {
        clientId: 'simvelo-' + this.id + '-' + k, clean: true, connectTimeout: 8000, reconnectPeriod: 0,
        will: { topic: this.topic, payload: '', qos: 0, retain: false },
      });
      this.client = c;
      c.on('connect', () => {
        this.connected = true; this.url = url;
        c.subscribe(this.room + '/+');
        this.onstatus?.('connecté au groupe', 'ok');
      });
      c.on('message', (topic, buf) => this.receive(topic, buf));
      const fail = () => {
        if (this.client !== c) return;
        this.connected = false; c.end(true);
        if (k < urls.length * 3) { this.onstatus?.('relais injoignable, nouvel essai…', 'err'); setTimeout(() => { if (this.client === c) tryNext(); }, 1500); }
        else { this.client = null; this.onstatus?.('impossible de joindre le relais (réseau ?)', 'err'); }
      };
      c.on('error', fail); c.on('close', () => { if (this.connected) fail(); else if (this.client === c) fail(); });
    };
    tryNext();
  }
  leave() {
    const c = this.client; this.client = null; this.connected = false;
    if (c) { try { c.publish(this.topic, '', { qos: 0 }); c.end(); } catch (e) {} }
    this.peers.clear(); this.onpeers?.(this.peers);
  }
  receive(topic, buf) {
    const id = topic.slice(topic.lastIndexOf('/') + 1);
    if (id === this.id) return;
    if (!buf.length) { if (this.peers.delete(id)) this.onpeers?.(this.peers); return; }
    let m; try { m = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return; }
    if (typeof m.s !== 'number') return;
    let p = this.peers.get(id);
    const isNew = !p;
    if (!p) { p = { id, s: m.s, shown: m.s }; this.peers.set(id, p); }
    p.name = String(m.n || 'Cycliste').slice(0, 20); p.s = m.s; p.v = +m.v || 0; p.power = +m.p || 0; p.cad = +m.c || 0; p.hr = +m.h || 0;
    p.wkg = m.g != null && +m.g >= 0 ? Math.min(30, +m.g) : null; p.pays = paysOk(m.y); p.jersey = (+m.j || 1); p.sex = m.x === 'f' ? 'f' : 'm'; p.paused = !!m.z; p.k = typeof m.k === 'string' ? m.k.slice(0, 100) : ''; p.r = typeof m.r === 'string' ? m.r.slice(0, 12) : ''; p.rn = typeof m.rn === 'string' ? m.rn.slice(0, 30) : ''; p.at = performance.now();
    if (isNew) this.onpeers?.(this.peers);
  }
  // à chaque image : publier (1/s) et mettre à jour les positions estimées
  tick(dt, me) {
    const now = performance.now();
    if (this.connected && now - this.lastPub > 1000) {
      this.lastPub = now;
      const msg = { n: this.name, s: Math.round(me.s * 10) / 10, v: Math.round(me.v * 100) / 100, p: Math.round(me.power), c: Math.round(me.cad), h: me.hr || 0, j: this.jersey, x: this.sex === 'f' ? 'f' : 'm', z: me.paused ? 1 : 0 };
      if (this.pays) msg.y = this.pays;   // drapeau (drapeaux.js) ; les versions plus anciennes l'ignorent
      if (me.kg > 0) msg.g = Math.round(me.power / me.kg * 10) / 10;   // W/kg pour la liste des participants (le poids lui-même ne part pas)
      if (this.tenue) msg.k = this.tenue;   // tenue et vélo personnalisés (tenue.js)
      if (me.r) { msg.r = me.r; msg.rn = String(me.rn || '').slice(0, 30); }   // parcours roulé (pour signaler un parcours différent)
      try { this.client.publish(this.topic, JSON.stringify(msg), { qos: 0 }); } catch (e) {}
    }
    let changed = false;
    for (const [id, p] of this.peers) {
      if (now - p.at > TIMEOUT) { this.peers.delete(id); changed = true; continue; }
      const target = p.s + (p.paused ? 0 : p.v * Math.min(3, (now - p.at) / 1000));
      // rattrapage doux pour éviter les sauts
      p.shown += (target - p.shown) * Math.min(1, dt * 3);
    }
    if (changed) this.onpeers?.(this.peers);
  }
}
