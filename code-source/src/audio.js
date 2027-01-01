// Ambiance sonore : bruits de nature fabriqués sur place (vent, vagues, chants d'oiseaux, mouettes,
// grognement de sanglier), et musique de fond choisie par l'utilisateur (fichiers du téléphone / PC,
// gardés dans le navigateur pour les prochaines sorties).
import { Crickets, cricketLevel } from './crickets.js';
import { BIRDS, BirdPicker, awake, playPhrase } from './birdsong.js';
const DB = 'simvelo-music', STORE = 'tracks';

function idb() {
  return new Promise((ok, ko) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
}
async function tx(mode, fn) { const db = await idb(); return new Promise((ok, ko) => { const t = db.transaction(STORE, mode), st = t.objectStore(STORE); const r = fn(st); t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); }); }

function noiseBuffer(ctx, sec, brown) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; } }
  return b;
}

export class Ambience {
  constructor() {
    this.ctx = null; this.mode = 'nature'; this.natureVol = 0.6; this.roadVol = 0.6; this.musicVol = 0.6; this.muted = false;
    this.tracks = []; this.ti = -1; this.audio = null; this.url = null; this.active = false;
    this.nextSong = 25; this.picker = new BirdPicker(); this.singers = []; this.nextGull = 60; this.wavePh = 0; this.onTracks = null;
    this.tryK = ''; this.tryT = 0; this.env = {};   // essai d'un volume depuis le menu
    try { const s = JSON.parse(localStorage.getItem('simvelo:snd') || '{}'); if (s.mode) this.mode = s.mode; if (s.nv != null) this.natureVol = this.roadVol = s.nv; if (s.rv != null) this.roadVol = s.rv; if (s.mv != null) this.musicVol = s.mv; if (s.mute) this.muted = true; } catch (e) {}
  }
  save() { try { localStorage.setItem('simvelo:snd', JSON.stringify({ mode: this.mode, nv: this.natureVol, rv: this.roadVol, mv: this.musicVol, mute: this.muted })); } catch (e) {} }
  get natureOn() { return !this.muted && (this.mode === 'nature' || this.mode === 'both' || (this.mode === 'music' && !this.tracks.length)); }
  get musicOn() { return !this.muted && (this.mode === 'music' || this.mode === 'both') && this.tracks.length > 0; }

  // à appeler sur un clic (les navigateurs n'autorisent le son qu'après un geste)
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.connect(c.destination);
      this.nat = c.createGain(); this.nat.gain.value = 0; this.nat.connect(this.master);
      this.road = c.createGain(); this.road.gain.value = 0; this.road.connect(this.master);   // la route a son propre volume
      const white = noiseBuffer(c, 4, false), brown = noiseBuffer(c, 6, true);
      // route (roulement et vent de la vitesse) : bruit blanc filtré, plus fort et plus aigu avec la vitesse
      this.wind = c.createBufferSource(); this.wind.buffer = white; this.wind.loop = true;
      this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 400; this.windF.Q.value = 0.6;
      this.windG = c.createGain(); this.windG.gain.value = 0;
      this.wind.connect(this.windF).connect(this.windG).connect(this.road); this.wind.start();
      // brise dans les feuilles : souffle doux, toujours un peu présent
      this.leaf = c.createBufferSource(); this.leaf.buffer = white; this.leaf.loop = true; this.leaf.playbackRate.value = 0.7;
      this.leafF = c.createBiquadFilter(); this.leafF.type = 'highpass'; this.leafF.frequency.value = 2500;
      this.leafG = c.createGain(); this.leafG.gain.value = 0;
      this.leaf.connect(this.leafF).connect(this.leafG).connect(this.nat); this.leaf.start();
      // vagues : bruit brun, gonfle et retombe
      this.wave = c.createBufferSource(); this.wave.buffer = brown; this.wave.loop = true;
      this.waveF = c.createBiquadFilter(); this.waveF.type = 'lowpass'; this.waveF.frequency.value = 600;
      this.waveG = c.createGain(); this.waveG.gain.value = 0;
      this.wave.connect(this.waveF).connect(this.waveG).connect(this.nat); this.wave.start();
      this.white = white; this.brown = brown;
      this.crickets = new Crickets(c, this.nat);
      // pluie : bruit blanc filtré (crépitement) + couche grave
      this.rainS = c.createBufferSource(); this.rainS.buffer = white; this.rainS.loop = true;
      const rh = c.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 700;
      const rl = c.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 7000;
      this.rainG = c.createGain(); this.rainG.gain.value = 0;
      this.rainS.connect(rh).connect(rl).connect(this.rainG).connect(this.nat); this.rainS.start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  // à chaque image : v = vitesse (m/s), sea = part d'eau autour (0..1), going = sortie en cours (pas en pause)
  update(dt, { v = 0, sea = 0, night = 0, winter = 0, alt = 200, forest = 0, going = false, nature = true, music = true }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, natOn = nature && this.natureOn && going;
    this.env = { night, winter, alt };
    const essai = !going && this.natureOn && t < this.tryT ? this.tryK : '', tc = going ? 0.6 : 0.12;
    this.nat.gain.setTargetAtTime(natOn || essai === 'nature' ? this.natureVol : 0, t, tc);
    this.road.gain.setTargetAtTime(natOn || essai === 'route' ? this.roadVol : 0, t, tc);
    if (essai === 'route') { this.windG.gain.setTargetAtTime(0.08, t, 0.1); this.windF.frequency.setTargetAtTime(670, t, 0.1); }   // comme à 30 km/h
    if (natOn) {
      const sp = Math.min(1, v / 14);
      this.windG.gain.setTargetAtTime(0.015 + 0.18 * sp * sp, t, 0.4);   // Patrick (10.77) : bruit du roulage plus discret pour mieux entendre la nature
      this.windF.frequency.setTargetAtTime(250 + 700 * sp, t, 0.5);
      this.leafG.gain.setTargetAtTime(0.008 * (1 - sea * 0.7), t, 1);
      this.rainG.gain.setTargetAtTime(Math.min(1.6, this.rain || 0) * 0.16, t, 0.8);
      this.wavePh += dt * (0.13 + 0.03 * Math.sin(t * 0.07));
      const swell = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(this.wavePh * Math.PI * 2), 2.2);
      this.waveG.gain.setTargetAtTime(sea * 0.5 * swell, t, 0.25);
      this.waveF.frequency.setTargetAtTime(350 + 700 * swell, t, 0.3);
      // chants d'oiseaux (moins au bord de la mer), cris de mouettes près de l'eau
      // Patrick (11.59, « on les entend constamment ») : un seul oiseau à la fois, puis un long silence de 1 min à 2 min 30 (11.62, « il faut plus espacer »)
      if (!this.singers.length && (this.nextSong -= dt) < 0) { this.song(null, { night, winter, alt }); this.nextSong = (60 + Math.random() * 90) * (1 + Math.min(1, this.rain || 0)); }
      this.singers = this.singers.filter((b) => { const ok = awake(b.id, night); if (!ok) b.out?.disconnect(); return ok; });   // le jour se lève ou la nuit tombe (ou heure changée) : il se tait aussitôt
      for (const b of this.singers) if ((b.wait -= dt) < 0) this.phrase(b);
      this.singers = this.singers.filter((b) => b.left > 0);
      if (sea > 0.3 && night <= 0.4) { this.nextGull -= dt; if (this.nextGull < 0) { this.gull(); this.nextGull = 120 + Math.random() * 180; } }
      // grillons : la nuit en forêt, en bruit de fond de temps en temps (crickets.js)
      this.crickets.update(dt, cricketLevel({ night, forest, winter, rain: this.rain || 0, alt }));
    }
    // musique
    const want = music && this.musicOn && going;
    if (want && !this.audio) this.playNext();
    if (this.audio) {
      if (!want && !this.audio.paused) this.audio.pause();
      else if (want && this.audio.paused) this.audio.play().catch(() => {});
      this.audio.volume = Math.max(0, Math.min(1, this.musicVol));
    }
  }
  // curseur de volume bougé dans le menu : court extrait (route à 30 km/h, ou un oiseau) pour régler à l'oreille
  tryVol(k) {
    this.unlock(); if (!this.ctx || !this.natureOn) return;
    const t = this.ctx.currentTime, again = this.tryK === k && t < this.tryT;
    this.tryK = k; if (k === 'route' || !again) this.tryT = t + (k === 'route' ? 2.5 : 5);
    if (k === 'nature' && !again) { const n = this.singers.length; this.song(null, this.env); this.singers.length = n; }
  }
  stopAll() { if (this.ctx) for (const g of [this.nat, this.road]) g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2); if (this.audio) this.audio.pause(); }

  // ---- petits sons fabriqués ----
  pan(p) { const n = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.ctx.createGain(); if (n.pan) n.pan.value = p; n.connect(this.nat); return n; }
  // un oiseau se met à chanter : espèce tirée au sort (birdsong.js), à une place et une distance à lui, puis il reprend son chant quelques fois
  song(id, env) {
    id = id || this.picker.next(env); const B = BIRDS[id]; if (!B) return;
    const b = { id, B, far: Math.random(), left: Math.min(B.same ? 4 : 2, B.rep[0] + Math.floor(Math.random() * (B.rep[1] - B.rep[0] + 1))), wait: 0 };
    b.p = Math.random() * 1.6 - 0.8;
    this.singers.push(b); this.phrase(b); return id;
  }
  phrase(b) {
    const m = b.B.same && b.m ? b.m : (b.m = b.B.make()), out = b.out = this.pan(b.p);
    const len = playPhrase(this.ctx, out, m, this.ctx.currentTime + 0.05, b.B.vol, b.far, this.white);
    setTimeout(() => out.disconnect(), (len + 1) * 1000);
    b.left--; b.wait = len + b.B.gap[0] + Math.random() * (b.B.gap[1] - b.B.gap[0]);
  }
  gull() {      // mouette : « kya-kya-kya » descendant
    const c = this.ctx, out = this.pan(Math.random() * 1.4 - 0.7), n = 2 + Math.floor(Math.random() * 3);
    let t = c.currentTime + 0.05;
    for (let k = 0; k < n; k++) {
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), d = 0.28 + Math.random() * 0.12;
      o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 2.5;
      const f0 = 700 + Math.random() * 150;
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.45, t + d * 0.3); o.frequency.linearRampToValueAtTime(f0 * 0.9, t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
      o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
      t += d + 0.08;
    }
  }
  hawk() {      // buse : long « piiiou » descendant
    if (!this.ctx || !this.natureOn) return;
    const c = this.ctx, out = this.pan(Math.random() - 0.5), t = c.currentTime + 0.05;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(2300, t); o.frequency.exponentialRampToValueAtTime(1300, t + 1.1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0005, t + 1.2);
    o.connect(g).connect(out); o.start(t); o.stop(t + 1.3);
  }
  thunder() {   // tonnerre : grondement grave qui roule
    if (!this.ctx || !this.natureOn) return;
    const c = this.ctx, t = c.currentTime + 0.02, s = c.createBufferSource(); s.buffer = this.brown; s.playbackRate.value = 0.35;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.4, t + 0.08); g.gain.linearRampToValueAtTime(0.5, t + 0.6);
    g.gain.linearRampToValueAtTime(0.9, t + 1.1); g.gain.exponentialRampToValueAtTime(0.001, t + 4.5);
    s.connect(f).connect(g).connect(this.pan(Math.random() - 0.5)); s.start(t, Math.random() * 3); s.stop(t + 4.6);
  }
  boom(force = 1, cote = 0) {   // feu d'artifice : détonation sourde au loin, puis crépitement
    if (!this.ctx || !this.natureOn) return;
    const c = this.ctx, t = c.currentTime + 0.02, out = this.pan(Math.max(-1, Math.min(1, cote))), s = c.createBufferSource(); s.buffer = this.brown; s.playbackRate.value = 0.5 + Math.random() * 0.25;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.5);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * force, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 3); s.stop(t + 1.6);
    if (Math.random() < 0.4) for (let k = 0; k < 9; k++) { const a = t + 0.5 + Math.random() * 1.1, b = c.createBufferSource(), h = c.createBiquadFilter(), v = c.createGain(); b.buffer = this.white; h.type = 'highpass'; h.frequency.value = 2500; v.gain.setValueAtTime(0.035 * force, a); v.gain.exponentialRampToValueAtTime(0.0005, a + 0.04); b.connect(h).connect(v).connect(out); b.start(a, Math.random()); b.stop(a + 0.05); }
  }
  // train : avertisseur deux tons + roulement
  train() {
    if (!this.ctx || !this.natureOn) return;
    const c = this.ctx, out = this.pan(Math.random() - 0.5); let t = c.currentTime + 0.05;
    for (const [f, d] of [[330, 0.55], [262, 0.9]]) {
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.05); g.gain.setValueAtTime(0.07, t + d - 0.1); g.gain.linearRampToValueAtTime(0, t + d);
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800; fl.connect(g).connect(out);
      for (const m of [1, 1.26]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * m; o.connect(fl); o.start(t); o.stop(t + d); }
      t += d + 0.08;
    }
    const s = c.createBufferSource(); s.buffer = this.brown; s.playbackRate.value = 0.6;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
    const g = c.createGain(); g.gain.setValueAtTime(0, t - 1.4); g.gain.linearRampToValueAtTime(0.5, t + 2); g.gain.linearRampToValueAtTime(0, t + 9);
    s.connect(f).connect(g).connect(out); s.start(t - 1.4, Math.random() * 3); s.stop(t + 9.1);
  }
  // cri de l'animal qui traverse
  call(kind) {
    if (kind === 'boar') return this.grunt();
    if (!this.ctx || !this.natureOn) return;
    const c = this.ctx, out = this.pan(Math.random() - 0.5), t = c.currentTime + 0.05;
    const voice = (type, f0, f1, d, vol, vib = 0, form = 0) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type;
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + d);
      let src = o;
      if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * 0.06; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d + 0.1); }
      if (form) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = form; f.Q.value = 1.5; o.connect(f); src = f; }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.12); g.gain.setValueAtTime(vol, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      src.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
    };
    if (/cow|zebu|buffalo|bison/.test(kind)) voice('sawtooth', 120, 95, 1.6, 0.12, 0, 500);                 // meuh
    else if (kind === 'goat' || kind === 'sheep') voice('sawtooth', kind === 'goat' ? 520 : 380, kind === 'goat' ? 480 : 350, 0.7, 0.06, 7, 1400);   // bêlement
    else if (kind === 'donkey') { voice('sawtooth', 600, 250, 0.5, 0.08, 0, 1200); setTimeout(() => voice('sawtooth', 200, 520, 0.6, 0.08, 0, 900), 550); }    // hi-han
    else if (kind === 'dromedary') { voice('sawtooth', 95, 150, 1.1, 0.10, 9, 420); setTimeout(() => voice('sawtooth', 140, 80, 0.9, 0.08, 12, 380), 1000); }   // blatèrement
    else if (kind === 'fox' || kind === 'fennec') voice('triangle', 900, 620, 0.22, 0.04, 0, 1500);        // jappement
    else if (kind === 'horse' || kind === 'zebra') voice('sawtooth', 900, 400, 1.0, 0.05, 11, 1800);       // hennissement
    else if (kind === 'elephant') voice('sawtooth', 380, 720, 1.2, 0.1, 5, 900);                          // barrissement
  }
  grunt() {     // sanglier : grognements graves
    if (!this.ctx || !this.natureOn) return;
    const c = this.ctx, out = this.pan(Math.random() - 0.5); let t = c.currentTime + 0.05;
    for (let k = 0; k < 3 + Math.floor(Math.random() * 3); k++) {
      const s = c.createBufferSource(); s.buffer = this.white; s.playbackRate.value = 0.5;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260 + Math.random() * 120;
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 70 + Math.random() * 25;
      const og = c.createGain(); og.gain.value = 0.25;
      const g = c.createGain(), d = 0.18 + Math.random() * 0.2;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(f); o.connect(og).connect(f); f.connect(g).connect(out);
      s.start(t, Math.random() * 2); s.stop(t + d + 0.05); o.start(t); o.stop(t + d + 0.05);
      t += d + 0.06 + Math.random() * 0.15;
    }
  }

  // ---- musique de l'utilisateur ----
  async loadTracks() { try { this.tracks = (await tx('readonly', st => st.getAll())) || []; } catch (e) { this.tracks = []; } this.onTracks?.(); return this.tracks; }
  async addFiles(files) {
    for (const f of files) { if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name)) continue; try { await tx('readwrite', st => st.add({ name: f.name.replace(/\.[^.]+$/, ''), blob: f })); } catch (e) { this.tracks.push({ id: 'm' + Math.random(), name: f.name, blob: f }); } }
    await this.loadTracks();
  }
  async clearTracks() { try { await tx('readwrite', st => st.clear()); } catch (e) {} if (this.audio) { this.audio.pause(); this.audio = null; } this.tracks = []; this.onTracks?.(); }
  playNext() {
    if (!this.tracks.length) return;
    let i = Math.floor(Math.random() * this.tracks.length);
    if (this.tracks.length > 1 && i === this.ti) i = (i + 1) % this.tracks.length;
    this.ti = i;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(this.tracks[i].blob);
    if (!this.audio) { this.audio = new Audio(); this.audio.addEventListener('ended', () => this.playNext()); }
    this.audio.src = this.url; this.audio.volume = this.musicVol;
    this.audio.play().catch(() => {});
    this.onTracks?.(); this.onPlay?.(this.tracks[i].name);
  }
  // son de l'appli (nature + musique) pour les vidéos 🎥 : piste audio à joindre au film (null si pas de son)
  recTrack() {
    const c = this.ctx; if (!c || !c.createMediaStreamDestination) return null;
    if (!this.recDest) { this.recDest = c.createMediaStreamDestination(); this.master.connect(this.recDest); }
    // musique : passée elle aussi par le mélangeur (une fois pour toutes ; elle sort toujours dans les haut-parleurs)
    if (this.audio && !this.audio._src) { try { this.audio._src = c.createMediaElementSource(this.audio); this.audio._src.connect(this.master); } catch (e) {} }
    const tr = this.recDest.stream.getAudioTracks()[0];
    return tr ? tr.clone() : null;
  }
  get current() { return this.ti >= 0 && this.tracks[this.ti] ? this.tracks[this.ti].name : ''; }
}
