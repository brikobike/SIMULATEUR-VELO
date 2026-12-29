// Rouler à plusieurs : par le serveur de Patrick (GroupeServeur, privé) quand il le permet (version ≥ 1.2.0),
// sinon, ou sur demande, par le relais MQTT public (Group). Même interface que les deux.
import { Group } from './multiplayer.js';
import { GroupeServeur } from './groupe-serveur.js';

const verOK = (v) => { const [a, b] = String(v || '0').split('.').map(n => parseInt(n, 10) || 0); return a > 1 || (a === 1 && b >= 2); };

export class GroupHub {
  constructor() {
    this.mq = new Group(); this.sv = new GroupeServeur(); this.cur = this.sv; this.openRoom = false; this.via = '';
    for (const g of [this.mq, this.sv]) {
      g.onstatus = (m, c) => { if (g === this.cur) this.onstatus?.(m, c); };
      g.onpeers = (p) => { if (g === this.cur) this.onpeers?.(p); };
    }
  }
  get active() { return this.cur.active; }
  get connected() { return this.cur.connected; }
  get peers() { return this.cur.peers; }
  get id() { return this.cur.id; }
  get name() { return this.cur.name; }
  get jersey() { return this.cur.jersey; }
  set jersey(v) { this.mq.jersey = this.sv.jersey = v; }
  set sex(v) { this.mq.sex = this.sv.sex = v; }
  set tenue(v) { this.mq.tenue = this.sv.tenue = v; }   // code de tenue.js (vide = tenue par défaut)
  get tenue() { return this.cur.tenue; }
  set pays(v) { this.mq.pays = this.sv.pays = v; }   // drapeau (drapeaux.js), '' = aucun
  get pays() { return this.cur.pays || ''; }
  get sex() { return this.cur.sex; }
  // serveur : adresse du serveur de Patrick ; relay : true = relais public imposé ; mqttUrl : relais local (tests)
  async join(name, group, routeKey, jersey, { serveur, code = '', relay = false, mqttUrl = null } = {}) {
    this.leave();
    let useSrv = !relay && !mqttUrl;
    if (useSrv) {
      try {
        const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 5000);
        const r = await fetch(serveur.replace(/\/$/, '') + '/api/sante', { cache: 'no-store', signal: ctl.signal }); clearTimeout(tm);
        useSrv = r.ok && verOK((await r.json()).version);
      } catch (e) { useSrv = false; }
    }
    this.cur = useSrv ? this.sv : this.mq; this.via = useSrv ? 'serveur' : 'relais';
    if (useSrv) await this.sv.join(name, group, routeKey, jersey, serveur, code);
    else this.mq.join(name, code ? `${group}#${code}` : group, routeKey, jersey, mqttUrl);   // le code entre dans le nom du salon
    return this.via;
  }
  // course en ligne (courses.js, CourseLive) : remplace le groupe le temps de la course
  useCourse(live) {
    this.leave(); this.openRoom = false;
    this.cr = live; this.cur = live; this.via = 'course';
    live.onstatus = (m, c) => { if (this.cur === live) this.onstatus?.(m, c); };
    live.onpeers = (p) => { if (this.cur === live) this.onpeers?.(p); };
  }
  get course() { return this.via === 'course' ? this.cr : null; }
  leave() { this.mq.leave(); this.sv.leave(); if (this.cr) { this.cr.leave(); this.cr = null; this.cur = this.sv; this.via = ''; } }
  tick(dt, me) { if (this.via === 'serveur' && document.hidden) return; this.cur.tick(dt, me); }   // onglet caché : aucune requête au serveur (il est mutualisé)
}
