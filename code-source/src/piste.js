// Section vélo de piste (essai réservé à l'administrateur, demande de Patrick du 2026-12-23). Page à part : piste.html.
// Elle partage avec l'appli le cycliste, la tenue, les réglages (poids, FTP) et les liaisons Bluetooth, sans rien changer aux parcours.
import './reseau.js';   // en premier : passe les envois au serveur en PUT
import * as THREE from 'three';
import { Anneau, CyclistePiste, Chrono, EPREUVES, PISTES, allure, vitesseMoyenne, H_CG } from './piste-physique.js';
import { makeDerny } from './piste-derny.js';
import { construireVelodrome } from './velodrome.js';
import { makeRider, JERSEYS } from './rider.js';
import { loadRider2, rider2 } from './riderglb.js';
import { surveillerImages } from './imagesperdues.js';
import * as TN from './tenue.js';
import { KeyboardSource } from './sim.js';
import { FtmsSource, HeartRate, btAvailable, btKnown, knownDevices, seen, canAutoConnect } from './bluetooth.js';
import { zoneOf } from './workouts.js';
import { Recorder } from './recorder.js';
import { SERVEUR_PAR_DEFAUT } from './convert.js';
import { CHAMPIONS, ALLURES, RELEVE, adversaire } from './piste-champions.js';
import { Keirin, NIVEAUX } from './piste-keirin.js';
import { captures } from './captures.js';
import { Voix, voixPossible } from './piste-voix.js';

const $ = (id) => document.getElementById(id);
const lire = (k, d = null) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const nb = (v, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const tps = (t, d = 2) => { if (t == null) return '–'; const k = 10 ** d, c = Math.floor(t * k + 1e-6), m = Math.floor(c / k / 60), s = c / k - m * 60; return (m ? m + ':' + s.toFixed(d).padStart(d ? 3 + d : 2, '0') : s.toFixed(d)).replace('.', ','); };
const Q = new URLSearchParams(location.search), APERCU = !!window.PISTE_APERCU;

function demarrer() {
  const ftp0 = parseInt(lire('simvelo:ftp', ''), 10) || 0;
  const an = new Anneau(PISTES[0]), piste = PISTES[0], phys = new CyclistePiste(an), mobile = /Android|iPhone|iPad/i.test(navigator.userAgent) || navigator.maxTouchPoints > 2 && innerWidth < 1100;
  const reg = Object.assign({ public: 0.6, qualite: mobile ? 'moyenne' : 'haute', plateau: 52, pignon: 14, son: true, voix: false, filmer: false, niveau: ftp0 >= 300 ? 'champions' : ftp0 >= 220 ? 'confirme' : 'decouverte', champ: 'h', advs: { poursuite: '300' }, ep: 'libre' }, (() => { try { return JSON.parse(lire('simvelo:piste', '{}')); } catch (e) { return {}; } })());
  const garder = () => ecrire('simvelo:piste', JSON.stringify(reg));
  if (Q.get('q')) reg.qualite = Q.get('q');
  const leger = reg.qualite !== 'haute';

  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  surveillerImages($('view'));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.1, 260);
  const V = construireVelodrome(scene, renderer, an, { public: +reg.public, leger });
  function taille() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, reg.qualite === 'haute' ? 2 : reg.qualite === 'moyenne' ? 1.25 : 0.8)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 72 : 55; camera.updateProjectionMatrix(); }
  addEventListener('resize', taille); taille();

  // ---------- cycliste : ta tenue de l'appli, sur un vélo de piste ----------
  const ui = (() => { try { return JSON.parse(lire('simvelo:ui', '{}')) || {}; } catch (e) { return {}; } })();
  const poids = Math.max(30, Math.min(170, parseFloat(ui.mass) || 75)); phys.masse = poids + 7;   // vélo de piste ≈ 7 kg
  const ftp = parseInt(lire('simvelo:ftp', ''), 10) || 0;
  let moi = null, adv = null, advQui = null, advF = null;
  function look(sexe, perso) {
    const t = perso ? TN.charger() : null, j = perso ? parseInt(lire('simvelo:jersey', '0'), 10) || 0 : 1;
    const J = t?.perso ? TN.versJersey(t) : JERSEYS[j % JERSEYS.length];
    return makeRider(j, { sex: sexe, tenue: { J, velo: 'piste', logo: t?.perso ? TN.logoPret(t.logo, SERVEUR_PAR_DEFAUT) : null, sur: t?.perso ? t.sur : 0 } });
  }
  function habiller() {
    if (moi) scene.remove(moi); if (adv) scene.remove(adv);
    moi = look(lire('simvelo:sex', 'm') === 'f' ? 'f' : 'm', true); adv = look(advQui?.f ? 'f' : 'm', false); adv.userData.f = !!advQui?.f; adv.visible = !!advF;
    for (const r of [moi, adv]) { r.userData.setAero(true); r.userData.ftp = ftp || 200; scene.add(r); }
  }
  habiller(); TN.surLogoPret(habiller);
  loadRider2('rider2.bin?v=12.02').then(d => { if (d) habiller(); }); loadRider2('rider2f.bin?v=12.02', 'f').then(d => { if (d) habiller(); });
  const pp = {}, up = new THREE.Vector3(), av = new THREE.Vector3(), lat = new THREE.Vector3(), mat = new THREE.Matrix4();
  function poser(r, s, d, phi) {
    an.point(s, d, pp);
    av.set(pp.dx, 0, pp.dz);
    // pente dans le sens de la marche (raccords de la piste)
    const y2 = d * Math.sin(an.inclinaison(s + 0.5)), y1 = d * Math.sin(an.inclinaison(s - 0.5)); av.y = y2 - y1; av.normalize();
    up.set(-pp.nx * Math.sin(phi), Math.cos(phi), -pp.nz * Math.sin(phi)); lat.crossVectors(up, av).normalize(); up.crossVectors(av, lat);
    mat.makeBasis(lat, up, av); r.quaternion.setFromRotationMatrix(mat); r.position.set(pp.x, pp.y + 0.005, pp.z);
    const c = r.getObjectByName('contactRoues'); if (c) c.rotation.z = phi - pp.b;   // l'ombre des pneus reste à plat sur le bois
  }

  // ---------- appareils ----------
  const clavier = new KeyboardSource(), trainer = new FtmsSource(), cardio = new HeartRate(); clavier.power = 0;
  let src = clavier;
  const dire = (id, t, c = '') => { $(id).textContent = t; $(id).className = 'st ' + c; };
  const source = () => { src = trainer.connected || trainer.retrying ? trainer : clavier; $('simu').hidden = src !== clavier; };
  trainer.onchange = (e) => { dire('stTrainer', e === 'reconnexion' ? 'Liaison coupée, reconnexion…' : e === 'déconnecté' ? 'Home-trainer déconnecté' : trainer.label + ' connecté', trainer.connected ? 'ok' : 'err'); source(); };
  cardio.onchange = (e) => dire('stHr', 'Ceinture cardio ' + e, cardio.connected ? 'ok' : 'err');
  const relier = async (quoi, id, nom, dev) => { dire(id, 'Connexion…'); try { const n = await quoi.connect(dev); dire(id, (n || nom) + (quoi === cardio ? ' connectée' : ' connecté'), 'ok'); } catch (e) { dire(id, e?.name === 'NotFoundError' ? 'Aucun appareil choisi' : 'Connexion impossible : ' + (e?.message || e), 'err'); } source(); };
  $('btTrainer').onclick = () => relier(trainer, 'stTrainer', 'Home-trainer'); $('btHr').onclick = () => relier(cardio, 'stHr', 'Ceinture cardio');
  if (!btAvailable()) { $('btRow').hidden = true; $('btNon').hidden = false; }
  (async () => { if (!canAutoConnect()) return; const l = await knownDevices(), K = btKnown.all(); for (const [k, q, id, n] of [['trainer', trainer, 'stTrainer', 'Home-trainer'], ['hr', cardio, 'stHr', 'Ceinture cardio']]) { const d = K[k] && l.find(x => x.id === K[k].id); if (d && !q.connected && await seen(d)) await relier(q, id, n, d); } })().catch(() => {});

  // ---------- sons ----------
  let ac = null, roulG = null, roulF = null, sortieSon = null, flux = null;
  const audio = () => { if (!reg.son) return; try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); sortieSon = ac.createGain(); sortieSon.connect(ac.destination); flux = ac.createMediaStreamDestination(); sortieSon.connect(flux); const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + 0.04 * (Math.random() * 2 - 1)) / 1.04; a[i] = l * 4; } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; roulF = ac.createBiquadFilter(); roulF.type = 'lowpass'; roulG = ac.createGain(); roulG.gain.value = 0; s.connect(roulF).connect(roulG).connect(sortieSon); s.start(); } ac.resume(); } catch (e) { ac = null; } };
  const note = (f, d, v = 0.15, type = 'sine', q = 0) => { if (!ac || !reg.son) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + q; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g).connect(sortieSon); o.start(t); o.stop(t + d); };
  const cloche = () => { for (let k = 0; k < 5; k++) for (const [f, v] of [[1180, 0.1], [2370, 0.06], [3560, 0.03]]) note(f, 0.7, v, 'sine', k * 0.22); };

  // ---------- déroulement ----------
  let etat = 'menu', ep = EPREUVES[0], chrono = null, compte = 0, bip = 0, advD = 0, advd = 0.35, advFini = false, vue = parseInt(lire('simvelo:pisteVue', '0'), 10) || 0, msgT = 0, pMoy = 0, cumul = { t: 0, w: 0, max: 0, hr: 0, hrT: 0, v: 0 }, wake = null;
  const rec = new Recorder(); rec.save = () => null;   // ne touche pas à la dernière sortie sur route gardée par l'appli
  const DEV = () => reg.plateau / reg.pignon * 2.096;
  const message = (t, s = 2.5) => { $('msg').textContent = t; $('msg').hidden = false; msgT = s; };
  const REC = () => { try { return JSON.parse(lire('simvelo:pisteRecords', '{}')) || {}; } catch (e) { return {}; } };
  const cleRec = () => piste.id + ':' + ep.id;

  function menuEpreuves() {
    $('eps').replaceChildren(...EPREUVES.map(e => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ep'; b.setAttribute('aria-pressed', String(e.id === reg.ep)); const n = document.createElement('b'), a = document.createElement('span'); n.textContent = e.nom; a.textContent = e.aide; b.append(n, a);
      const r = REC()[piste.id + ':' + e.id]; if (r) { const x = document.createElement('em'); x.textContent = 'Ton record : ' + (e.duree ? nb(r / 1000, 3) + ' km' : e.id === 'keirin' ? (r === 1 ? 'victoire' : r + 'e place') : tps(r) + (e.dist ? ' s'.repeat(r < 60) : '')); b.append(x); }
      b.onclick = () => { reg.ep = e.id; garder(); menuEpreuves(); }; return b; }));
    menuAdversaires();
  }
  const marque = (c, e = reg.ep) => e === 'heure' ? nb(c.t / 1000, c.nom ? 3 : 0) + ' km' : tps(c.t, c.nom ? 3 : c.t % 1 ? 1 : 0) + (c.t < 60 ? ' s' : '');
  const detail = (c) => `${c.nom} (${c.pays}), ${c.quoi}, ${c.date}, ${c.ici ? 'dans ce vélodrome' : c.lieu}.`;
  function menuAdversaires() {
    $('kerBox').hidden = reg.ep !== 'keirin'; const e = reg.ep, L = CHAMPIONS[e]; $('advBox').hidden = !L; if (!L) return;
    const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }, groupe = (t, l) => { const g = document.createElement('optgroup'); g.label = t; g.append(...l); return g; }, ligne = (c) => opt(c.id, `${c.nom} · ${marque(c)}` + (c.ici ? ' · ici' : ''));
    $('advT').replaceChildren(opt('0', 'Aucun'), groupe('Champions', L.filter(c => !c.f).map(ligne)), groupe('Championnes', L.filter(c => c.f).map(ligne)), groupe(e === 'heure' ? 'Distance au choix' : 'Temps au choix', ALLURES[e].map(t => opt(String(t), marque({ t })))));
    $('advT').value = reg.advs[e] || '0'; if ($('advT').selectedIndex < 0) $('advT').selectedIndex = 0; const c = adversaire(e, $('advT').value);
    $('advInfo').textContent = c?.nom ? detail(c) + ` Temps relevé le ${RELEVE}.` : '';
  }
  $('advT').onchange = () => { reg.advs = { ...reg.advs, [reg.ep]: $('advT').value }; garder(); menuAdversaires(); };
  // nom au-dessus de l'adversaire
  const etiquette = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const e = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })); e.visible = false; scene.add(e); return e; };
  const nomAdv = etiquette();
  function etiqueter(t, e = nomAdv) { const etiqT = e.material.map, etiq = etiqT.image, g = etiq.getContext('2d'); g.clearRect(0, 0, 512, 96); g.font = '700 46px "Segoe UI",Arial,sans-serif'; const w = Math.min(500, g.measureText(t).width + 44); g.fillStyle = 'rgba(10,18,22,.72)'; g.beginPath(); g.roundRect(256 - w / 2, 12, w, 72, 18); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 50, 470); etiqT.needsUpdate = true; }
  const lierSelect = (id, k, f) => { $(id).value = String(reg[k]); if ($(id).selectedIndex < 0) $(id).selectedIndex = 0; $(id).onchange = () => { reg[k] = isNaN($(id).value) ? $(id).value : +$(id).value; garder(); f?.(); }; };
  const devUi = () => { $('dev').textContent = `${nb(DEV(), 2)} m par tour de pédale, soit ${nb(50 / 3.6 / DEV() * 60)} tr/min à 50 km/h`; };
  for (const [k, n] of Object.entries(NIVEAUX)) $('niv').append(new Option(n.nom, k)); lierSelect('niv', 'niveau'); lierSelect('champ', 'champ'); lierSelect('plateau', 'plateau', devUi); lierSelect('pignon', 'pignon', devUi); lierSelect('publ', 'public', () => location.reload()); lierSelect('qual', 'qualite', () => location.reload());
  $('son').checked = !!reg.son; $('son').onchange = () => { reg.son = $('son').checked; garder(); if (!reg.son && roulG) roulG.gain.value = 0; }; devUi(); menuEpreuves();

  function lancer() {
    audio(); ep = EPREUVES.find(e => e.id === reg.ep) || EPREUVES[0]; chrono = new Chrono(ep, an.L); enveloppe.liste = []; montrerKeirin(false); phys.abri = 1;
    phys.raz(ep.ligne === 'arrivee' || ep.id === 'libre' ? an.arrivee : an.poursuite[0]); phys.cible = phys.d;
    cumul = { t: 0, w: 0, max: 0, hr: 0, hrT: 0, v: 0 }; advQui = adversaire(ep.id, reg.advs[ep.id]); advD = 0; advd = 1.35; advFini = false;
    advF = !advQui ? null : ep.elan ? (t) => ep.elan + ep.dist / advQui.t * t : ep.duree ? allure(advQui.t, ep.duree) : allure(ep.dist, advQui.t); if (!ep.elan) { advD = 0; advd = 0.35; }
    if (advF && !!adv.userData.f !== !!advQui.f) habiller(); adv.visible = nomAdv.visible = !!advF; adv.userData.D = advD; if (advF) etiqueter(advQui.nom || marque(advQui, ep.id)); tourVu = -1;
    if (src === clavier) clavier.power = ep.arrete ? 0 : 200; trainer.sentGrade = null; trainer.crr = 0.0025; trainer.wind = 0;
    rec.start({ name: 'Vélodrome · ' + ep.nom, lat0: piste.lat, lon0: piste.lon });
    $('menu').hidden = $('fin').hidden = true; $('hud').hidden = false; $('tours').replaceChildren(); $('meil').textContent = $('dern').textContent = '–'; 
    if (ep.id === 'keirin') { preparerKeirin(); phys.cible = phys.d; }
    $('advLig').hidden = !advF && !K; $('advNom').textContent = K ? 'place' : advQui?.nom ? advQui.nom.split(' ').pop() : 'écart'; $('ecart').style.color = '';
    if (reg.filmer && filmable) filmerOn(true);
    if (ep.arrete) { etat = 'depart'; compte = 10; bip = advQui?.nom ? 8 : 11; if (K) { bip = 8; message(`Tu pars en ${K.place0}${K.place0 === 1 ? 're' : 'e'} position derrière le derny`, 3); } else if (advQui?.nom) message(`Face à toi : ${advQui.nom}, ${marque(advQui, ep.id)}`, 3); } else { etat = 'roule'; message(ep.elan ? '3 tours : lance-toi, le chrono part aux 200 derniers mètres' : 'Bonne séance !', 4); }
    if (reg.voix && !$('mic').hidden) voix.demarrer();
    navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {});
  }
  function terminer(arret) {
    if (etat === 'menu') return; etat = 'fin'; wake?.release?.().catch(() => {}); wake = null;
    const f = chrono.fini, t = f ? f.temps : chrono.temps, D = f ? f.distance : Math.max(0, phys.D - (chrono.t0 == null ? phys.D : chrono.D0)), v = vitesseMoyenne(D, t), lig = [];
    let titre = f ? ep.duree ? nb(D / 1000, 3) + ' km' : tps(t, 3) : ep.id === 'libre' ? nb(D / 1000, 2) + ' km' : 'Épreuve arrêtée', record = false;
    if (f) { const R = REC(), a = R[cleRec()], x = ep.duree ? D : t; if (!K) record = a == null || (ep.duree ? x > a : x < a); if (!K && record) { R[cleRec()] = x; ecrire('simvelo:pisteRecords', JSON.stringify(R)); } }
    if (K) { const c = K.classement, rg = c.findIndex(o => o.moi) + 1; if (f) { titre = rg === 1 ? 'Victoire !' : rg + 'e sur 6'; const R = REC(), a = R[cleRec()]; record = a == null || rg < a; if (record) { R[cleRec()] = rg; ecrire('simvelo:pisteRecords', JSON.stringify(R)); } } c.forEach((o, i) => lig.push([`${i + 1}. ${o.moi ? 'Toi' : o.nom}`, i ? (o.moi ? f ? tps(t) : '' : o.fini ? tps(o.fini) : '') : o.moi ? tps(t) : o.fini ? tps(o.fini) : ''])); }
    lig.push(['Temps', tps(t, f ? 3 : 1)], ['Distance', nb(D / 1000, 3) + ' km'], ['Vitesse moyenne', nb(v, 1) + ' km/h']);
    if (chrono.tours.length) lig.push(['Tours', String(chrono.tours.length)], ['Meilleur tour', tps(chrono.meilleur)]);
    if (cumul.t > 1) lig.push(['Puissance moyenne', nb(cumul.w / cumul.t) + ' W'], ['Puissance maximale', nb(cumul.max) + ' W']);
    if (cumul.hrT > 5) lig.push(['Cardio moyen', nb(cumul.hr / cumul.hrT) + ' bpm']);
    if (advF && f) { const e = ep.duree ? D - advQui.t : advQui.t - t, u = ep.duree ? nb(Math.abs(e)) + ' m' : tps(Math.abs(e)) + (Math.abs(e) < 60 ? ' s' : ''); lig.push([advQui.nom ? `${advQui.nom} (${marque(advQui, ep.id)})` : "Face à l'adversaire", e >= 0 ? `gagné, ${u} d'avance` : `${u} de retard`]); }
    $('finT').textContent = titre; $('finS').textContent = ep.nom + (record ? ' : ton nouveau record !' : ''); $('finL').replaceChildren(...lig.flatMap(([a, b]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; return [x, y]; }));
    $('fit').hidden = APERCU || rec.pts.length < 30; setTimeout(() => { if (etat === 'fin') { $('fin').hidden = false; $('capSt').textContent = ''; filmerOn(false); montrerCaptures(); } }, f && !arret ? 3500 : 0);
    if (f) { message(K ? (K.rang === 1 ? 'Victoire !' : `Tu finis ${K.rang}e`) : ep.duree ? 'Terminé !' : tps(t, 3), 4); cloche(); }
  }
  const auMenu = () => { etat = 'menu'; montrerKeirin(false); phys.abri = 1; filmerOn(false); voix.arreter(); $('hud').hidden = $('fin').hidden = true; $('menu').hidden = false; adv.visible = nomAdv.visible = false; advF = null; menuEpreuves(); };
  $('go').onclick = lancer; $('stop').onclick = () => terminer(true); $('refaire').onclick = lancer; $('retour').onclick = auMenu; $('fit').onclick = () => rec.download();
  // hauteur sur la piste
  const COULOIRS = [0.35, 1.2, 2.9, 4.8, 7.0], NOMS = ['Ligne noire', 'Au-dessus de la rouge', 'Ligne bleue', 'Milieu de piste', 'En haut, à la balustrade'];
  const couloir = () => { let b = 0; COULOIRS.forEach((c, i) => { if (Math.abs(c - phys.cible) < Math.abs(COULOIRS[b] - phys.cible)) b = i; }); return b; };
  const aller = (i) => { if (etat !== 'roule') return; i = Math.max(0, Math.min(4, i)); if (i > couloir() && i > 1 && phys.vr < 7.5) { message('Il faut plus de 27 km/h pour tenir en haut du virage'); return; } phys.cible = COULOIRS[i]; message(NOMS[i], 1.4); };
  const monter = (k) => aller(couloir() + k);
  const details = () => { $('plusInfo').hidden = !reg.details; $('det').setAttribute('aria-expanded', String(!!reg.details)); }; details(); $('det').onclick = () => { reg.details = !reg.details; garder(); details(); };
  $('haut').onclick = () => monter(1); $('bas').onclick = () => monter(-1);
  const VUES = ['Derrière', 'Yeux du cycliste', 'Bord de piste', 'Tribune', 'De face'], changerVue = () => { vue = (vue + 1) % VUES.length; ecrire('simvelo:pisteVue', vue); message('Vue : ' + VUES[vue], 1.2); camInit = false; };
  $('cam').onclick = changerVue; const watts = (k) => { clavier.power = Math.max(0, Math.min(1500, clavier.power + k)); };
  $('plus').onclick = () => watts(25); $('moins').onclick = () => watts(-25);
  addEventListener('keydown', (e) => { if (/INPUT|SELECT/.test(e.target.tagName)) return; const k = e.key; if (k === 'ArrowUp') watts(e.shiftKey ? 100 : 10); else if (k === 'ArrowDown') watts(e.shiftKey ? -100 : -10); else if (k === 'ArrowRight') monter(1); else if (k === 'ArrowLeft') monter(-1); else if (k === 'c' || k === 'C') changerVue(); else if (k === 'Escape') { if (etat === 'roule' || etat === 'depart') terminer(true); } else return; e.preventDefault(); });

  // ---------- commande vocale ----------
  let ouieT = 0, finOuie = 0;
  const voix = new Voix({
    ordre: (o) => { if (o.action) { if (o.action === 'photo') { if (!$('photo').hidden && etat !== 'menu') photo(); } else if (filmable && etat !== 'menu') filmerOn(o.action === 'film'); return; } note(990, 0.09, 0.08); $('mic').classList.add('compris'); clearTimeout(ouieT); ouieT = setTimeout(() => $('mic').classList.remove('compris'), 700); if (typeof o === 'number') monter(o); else aller(o.ligne); },
    entendu: (t, ok) => { if (etat === 'menu') dire('stVoix', `Entendu : « ${t} »` + (ok ? ', compris' : ''), ok ? 'ok' : ''); else { $('ouie').textContent = '« ' + t.slice(-48) + ' »'; $('ouie').className = ok ? 'ok' : ''; $('ouie').hidden = false; clearTimeout(finOuie); finOuie = setTimeout(() => { $('ouie').hidden = true; }, 2200); } },
    etat: (on, raison) => { $('mic').setAttribute('aria-pressed', String(on)); if (raison) { reg.voix = $('voix').checked = false; garder(); dire('stVoix', raison, 'err'); if (etat !== 'menu') message(raison, 4); } else dire('stVoix', on ? 'Micro ouvert, essaie : « monte », « descends », « corde », « bleue »' : ''); },
  });
  const voixRegler = (on) => { reg.voix = $('voix').checked = on; garder(); if (on) voix.demarrer(); else voix.arreter(); };
  $('voixBox').hidden = $('mic').hidden = APERCU || !voixPossible(); $('voixNon').hidden = APERCU || voixPossible(); $('voix').checked = !!reg.voix;
  $('voix').onchange = () => voixRegler($('voix').checked); $('mic').onclick = () => { voixRegler(!voix.actif); if (voix.actif) message('Micro ouvert', 1.4); else message('Micro fermé', 1.4); };

  // ---------- caméras ----------
  let camInit = false; const cible = new THREE.Vector3(), cp = new THREE.Vector3(), cl = new THREE.Vector3(), cu = new THREE.Vector3(), q1 = {}, q2 = {};
  function filmer(dt) {
    const s = etat === 'menu' ? (performance.now() / 1000 * 4) % an.L : phys.s, d = phys.d, a = an.point(s, d, q1); let roulis = 0, k = 7;
    if (etat === 'menu') { an.point(s + 14, 5, q2); an.point(s, 7.2, q1); cp.set(q1.x, q1.y + 1.7, q1.z); cl.set(q2.x * 0.8, 1.5, q2.z * 0.8); k = 3; }
    else if (vue === 0) { const p = moi.position, h = K ? 3.7 : 1.9; an.point(s - (K ? 6.4 : 4.6), d + 0.1, q2); cp.set(q2.x, q2.y + h * Math.cos(phys.phi * 0.45), q2.z); cp.addScaledVector(lat.set(-a.nx, 0, -a.nz), h * Math.sin(phys.phi * 0.45)); an.point(s + 6, d, q2); cl.set(q2.x, q2.y + 0.95, q2.z).lerp(p, 0.35); cl.y += 0.25; roulis = phys.phi * 0.4; k = 14; }
    else if (vue === 1) { an.point(s, d, q1); const h = 1.42; cp.set(q1.x - q1.nx * Math.sin(phys.phi) * h + q1.dx * 0.55, q1.y + Math.cos(phys.phi) * h, q1.z - q1.nz * Math.sin(phys.phi) * h + q1.dz * 0.55); an.point(s + 12, d, q2); cl.set(q2.x, q2.y + 0.9, q2.z); roulis = phys.phi * 0.75; k = 40; }
    else if (vue === 2) { an.point(s + 1.5, d, q2); cp.set(q2.x - q2.nx * 4.4, Math.max(1.3, q2.y + 0.5), q2.z - q2.nz * 4.4); cl.set(a.x, a.y + 0.85, a.z); k = 12; }
    else if (vue === 3) { cp.set(-40, 12, Math.max(-16, Math.min(16, a.z * 0.5))); cl.set(a.x, a.y + 0.8, a.z); k = 5; }
    else { an.point(s + (K ? 9 : 5.2), d, q2); cp.set(q2.x - q2.nx * 0.9, q2.y + (K ? 3.6 : 1.3), q2.z - q2.nz * 0.9); cl.set(a.x, a.y + 0.95, a.z).addScaledVector(lat.set(-a.nx, 0, -a.nz), 0.7 * Math.sin(phys.phi)); roulis = -phys.phi * 0.3; k = 14; }
    const f = camInit ? 1 - Math.exp(-dt * k) : 1; camInit = true;
    // la caméra suit le mouvement du coureur (pas de retard à grande vitesse), le lissage ne joue que sur l'écart
    camera.userData.o ||= new THREE.Vector3(); const o = camera.userData.o, ref = etat === 'menu' || vue === 3 ? lat.set(0, 0, 0) : moi.position;
    o.lerp(cu.copy(cp).sub(ref), f); camera.position.copy(o).add(ref); cible.lerp(cu.copy(cl).sub(ref), f); cu.copy(cible).add(ref);
    const fov = innerWidth < innerHeight ? 72 : vue === 3 && etat !== 'menu' ? 32 : 55; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.up.set(0, 1, 0); camera.lookAt(cu); camera.rotateZ(roulis);
    moi.visible = !(vue === 1 && etat !== 'menu');
  }

  const advS = () => (ep.elan ? an.arrivee : an.poursuite[1]) + advD;
  // ---------- keirin : derny et peloton ----------
  let K = null, derny = null, peloton = [];
  function preparerKeirin() {
    K = new Keirin(an, phys, { niveau: reg.niveau, champ: reg.champ });
    if (!derny) { derny = makeDerny(); scene.add(derny); }
    const f = reg.champ === 'f', cle = (f ? 'f' : 'h') + (rider2(f) ? 1 : 0); if (peloton.cle !== cle) { for (const r of peloton) { scene.remove(r, r.userData.nom); r.userData.nom.material.map.dispose(); } peloton = K.bots.map((b, i) => { const r = makeRider(i + 1, { sex: f ? 'f' : 'm', tenue: { J: JERSEYS[i + 1], velo: 'piste', logo: null, sur: 0 } }); r.userData.setAero(false); r.userData.ftp = 260; r.userData.nom = etiquette(); scene.add(r); return r; }); peloton.cle = cle; }
    K.bots.forEach((b, i) => { b.vue = peloton[i]; etiqueter(b.nom, peloton[i].userData.nom); });
    montrerKeirin(true);
  }
  function montrerKeirin(on) { if (derny) derny.visible = on; for (const r of peloton) r.visible = r.userData.nom.visible = on; if (!on) K = null; }
  function poserNom(e, r, zoom = 1) { e.position.copy(r.position).addScaledVector(up, 2.0); const D = camera.position.distanceTo(e.position), l = Math.max(0.12, D / 11) * zoom; e.material.opacity = Math.min(1, Math.max(0, (D - 2) / 2)); e.scale.set(1.9 * l, 0.356 * l, 1); }
  function poserKeirin(dt) {
    const dn = K.derny, s = an.arrivee + dn.D; derny.visible = dn.la || dn.d > -4.5;
    if (derny.visible) { poser(derny, s, dn.d, Math.atan(dn.v * dn.v * an.courbure(s) / 9.81)); derny.userData.roues.forEach(r => { r.rotation.x += dn.v * dt / 0.3; }); }
    K.bots.forEach((b) => { const r = b.vue, q = an.arrivee + b.D; r.userData.animate(dt, b.v, b.v / DEV() * 60, 0, b.effort > 0 && !b.fini ? 330 : 200); poser(r, q, b.d, b.phi); poserNom(r.userData.nom, r, 0.8); });
  }

  // ---------- caméra : photos et vidéos ----------
  const enveloppe = { filme: false, liste: [], partie: 0 }, NATIF = !!window.Capacitor?.isNativePlatform?.(), PARTIE = NATIF ? 180 : 600;   // une longue séance est rangée en plusieurs vidéos : 3 min dans l'appli Android, 10 min ailleurs
  const capInfo = () => ({ km: Math.round(Math.max(0, phys.D) / 10) / 100, route: 'Vélodrome · ' + ep.nom });
  // même réglage que l'appli (Affichage) : enregistrée dès la prise quand l'appareil le permet, sinon à la fin
  const garde = async (c) => { if (c) enveloppe.liste.push(c); if (etat === 'fin') montrerCaptures(); const m = c && ui.capAuto !== false ? await captures.autoSave(c) : ''; if (m && etat === 'fin') montrerCaptures(); return m; };
  function filmUi() { const r = captures.rec, s = enveloppe.t0 ? Math.floor((Date.now() - enveloppe.t0) / 1000) : 0; $('film').setAttribute('aria-pressed', String(!!r)); $('film').textContent = enveloppe.filme ? 'Arrêter ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'Filmer'; }
  async function filmer1() {   // une partie de vidéo ; la suivante s'enchaîne toute seule
    try { const q = await navigator.storage?.estimate?.(); if (q?.quota && q.quota - q.usage < 400e6) { enveloppe.filme = false; filmUi(); message("Plus assez de place dans l'appareil pour filmer", 4); return; } } catch (e) {}
    if (!enveloppe.filme || captures.filming) return;
    let son = null; try { audio(); son = flux?.stream.getAudioTracks()[0]?.clone() || null; } catch (e) {}
    const ok = captures.startVideo(renderer.domElement, capInfo(), (c) => { garde(c); if (!c && enveloppe.filme) { enveloppe.filme = false; message("La vidéo n'a pas pu être gardée", 4); } if (enveloppe.filme) filmer1(); else filmUi(); }, son, { max: PARTIE, debit: 3_000_000 });
    if (!ok) { enveloppe.filme = false; message('Vidéo impossible sur cet appareil', 3); } filmUi();
  }
  function filmerOn(on) { if (on === enveloppe.filme) return; enveloppe.filme = on; if (on) { enveloppe.t0 = Date.now(); filmer1(); message('Vidéo en cours', 1.4); } else { captures.stopVideo(); if (etat !== 'fin') message('Vidéo gardée', 1.6); } filmUi(); }
  const photo = async () => { try { const m = await garde(await captures.photo(capInfo())); message(m ? 'Photo enregistrée' : 'Photo gardée', 1.2); } catch (e) { message('Photo impossible', 2); } };
  $('film').onclick = () => filmerOn(!enveloppe.filme); $('photo').onclick = photo; setInterval(() => { if (enveloppe.filme) filmUi(); }, 1000);
  $('filmer').checked = !!reg.filmer; $('filmer').onchange = () => { reg.filmer = $('filmer').checked; garder(); };
  const filmable = !APERCU && !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream); $('film').hidden = $('filmerBox').hidden = !filmable; $('photo').hidden = APERCU;
  function montrerCaptures() {
    const L = enveloppe.liste; $('caps').hidden = !L.length; if (!L.length) return;
    for (const m of $('capG').querySelectorAll('img,video')) URL.revokeObjectURL(m.dataset.u);
    $('capG').replaceChildren(...L.map((c) => { const m = document.createElement(c.kind === 'photo' ? 'img' : 'video'); m.dataset.u = URL.createObjectURL(c.blob); m.src = m.dataset.u + (c.kind === 'video' ? '#t=0.5' : ''); if (c.kind === 'video') { m.controls = m.playsInline = true; m.preload = 'metadata'; } else m.alt = 'Photo de la séance'; return m; }));
    $('capPart').hidden = !navigator.share && !captures.native;
    const deja = L.filter((c) => c.auto); $('capEnr').hidden = deja.length === L.length;
    if (deja.length) $('capSt').textContent = deja[0].auto === 'galerie' ? 'Déjà enregistré dans la galerie (album BRIKO-RIDE ULTRA)' : 'Déjà enregistré dans tes téléchargements';
  }
  $('capEnr').onclick = async () => { const s = $('capSt'); s.textContent = 'Enregistrement…'; try { const r = await captures.saveAll(enveloppe.liste.filter((c) => !c.auto)); s.textContent = r.gallery ? 'Enregistré dans la galerie du téléphone (album BRIKO-RIDE ULTRA)' : r.shared ? '' : 'Enregistré dans tes téléchargements'; } catch (e) { s.textContent = 'Enregistrement impossible : ' + (e?.message || e); } };
  $('capPart').onclick = async () => { try { if (!(await captures.share(enveloppe.liste))) $('capSt').textContent = 'Partage impossible ici, utilise Enregistrer'; } catch (e) { $('capSt').textContent = 'Partage impossible : ' + (e?.message || e); } };
  // compteurs dessinés dans l'image (les vrais sont en HTML, hors de la 3D) ; même réglage que l'appli : Affichage > « Écrire les compteurs »
  captures.overlay = (g, W, H) => {
    if (ui.capHud === false) return; const k = Math.max(0.55, Math.min(H / 720, W / 760)), txt = (i) => ($(i)?.textContent || '').trim(), P = (px, w = 700) => `${w} ${Math.round(px * k)}px "Segoe UI",system-ui,Roboto,sans-serif`; g.textBaseline = 'alphabetic';
    const bande = (x, y, L, droite) => { g.textAlign = 'left'; let w = 0; for (const [t, px, , p] of L) { g.font = P(px, p); w += g.measureText(t).width + 7 * k; } w += 17 * k; const X = droite ? x - w : x; g.fillStyle = 'rgba(10,18,22,.55)'; g.beginPath(); g.roundRect(X, y, w, 42 * k, 10 * k); g.fill(); let q = X + 12 * k; for (const [t, px, c, p] of L) { g.font = P(px, p); g.fillStyle = c; g.fillText(t, q, y + 30 * k); q += g.measureText(t).width + 7 * k; } return w; };
    const gris = '#d3dbdc', L = [[txt('vit'), 28, '#fff'], ['km/h', 13, gris, 500], [txt('pui'), 23, '#f4d35e'], ['W', 13, gris, 500]]; if (!$('hrB').hidden) L.push([txt('hr'), 23, '#fff'], ['bpm', 13, gris, 500]); if (!$('cadB').hidden) L.push([txt('cad'), 23, '#fff'], ['tr/min', 13, gris, 500]);
    const D = [[txt('chr'), 28, '#fff'], ['tour', 13, gris, 500], [txt('tourN'), 19, '#fff']]; if (!$('advLig').hidden) D.push([txt('advNom'), 13, gris, 500], [txt('ecart'), 19, '#fff']);
    const w = bande(12 * k, 12 * k, L); if (W > H) bande(W - 12 * k, 12 * k, D, true); else bande(12 * k, 60 * k, D);
    if (!$('msg').hidden) { g.font = P(30); g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 8 * k; g.fillText(txt('msg'), W / 2, (W > H ? 100 : 150) * k, W * 0.9); g.shadowBlur = 0; }
    g.font = P(16, 800); g.textAlign = 'right'; g.fillStyle = '#f4d35e'; g.fillText('BRIKO-RIDE ULTRA', W - 14 * k, H - 14 * k);
  };

  // ---------- compteurs ----------
  let hudT = 0, tourVu = -1; const carte = $('carte').getContext('2d');
  function dessinerCarte() {
    const W = 150, H = 96, e = 1.13, g = carte; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, H); const X = (p) => W / 2 + p.z * e, Y = (p) => H / 2 - p.x * e;
    for (const [d0, c, l] of [[4, '#d9b27c', 8.5], [0.2, '#15171a', 1.2]]) { g.beginPath(); for (let i = 0; i <= 100; i++) { const p = an.point(i * 2.5, d0, q2); i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p)); } g.strokeStyle = c; g.lineWidth = l; g.stroke(); }
    { const a = an.point(an.arrivee, 0, {}), b = an.point(an.arrivee, 8, {}); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke(); }
    const pt = (s, d, c) => { const p = an.point(s, d, q2); g.fillStyle = c; g.strokeStyle = '#0c1418'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(p), Y(p), 4.5, 0, 7); g.fill(); g.stroke(); };
    if (advF) pt(advS(), advd, '#e74c3c'); if (K) { for (const b of K.bots) pt(an.arrivee + b.D, b.d, '#e74c3c'); if (K.derny.la) pt(an.arrivee + K.derny.D, 0.4, '#ffffff'); } pt(phys.s, phys.d, '#f4d35e');
  }
  function compteurs(w, cad, hr) {
    const v = phys.vr * 3.6, t = chrono.temps; $('vit').textContent = nb(v, 1); $('pui').textContent = nb(w); $('hr').textContent = hr ? nb(hr) : '–'; $('cad').textContent = cad == null ? '–' : nb(cad); $('hrB').hidden = !hr; $('cadB').hidden = cad == null; $('cadP').textContent = nb(phys.vr / DEV() * 60);
    const z = $('zone'); if (ftp && w > 0) { const Z = zoneOf(w / ftp); z.hidden = false; z.textContent = Z.name.slice(0, 2); z.style.background = Z.color; } else z.hidden = true;
    const el = chrono.t0 == null, n = chrono.tours.length;
    $('chr').textContent = etat === 'depart' ? '0,0' : el ? 'élan' : tps(ep.duree ? Math.max(0, ep.duree - t) : t, chrono.fini ? 3 : 1);
    $('chrL').textContent = el ? `encore ${nb(Math.max(0, chrono.D0 - phys.D))} m` : ep.duree ? 'restant' : ''; $('chrL').hidden = !$('chrL').textContent;
    const tot = ep.dist && !ep.elan ? ep.dist / an.L : 0; $('tourN').textContent = ep.elan ? `${Math.min(3, Math.floor(phys.D / an.L) + 1)} / 3` : tot ? `${Math.min(tot, n + 1)} / ${tot}` : String(n + 1);
    $('distK').textContent = nb(Math.max(0, phys.D) / 1000, 2); $('tourT').textContent = el || etat === 'depart' ? '–' : tps(chrono.fini ? 0 : chrono.tour, 1);
    const m = t > 5 && !el ? vitesseMoyenne(phys.D - chrono.D0, t) : 0; $('moy').textContent = m ? nb(m, 1) : '–';
    if (n !== tourVu) { tourVu = n; $('dern').textContent = n ? tps(chrono.tours[n - 1]) : '–'; $('meil').textContent = n ? tps(chrono.meilleur) : '–';
      $('tours').replaceChildren(...chrono.tours.slice(-5).reverse().map((x, i) => { const l = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b'), k = n - i; a.textContent = 'Tour ' + k; b.textContent = tps(x); if (x === chrono.meilleur) l.className = 'best'; l.append(a, b); return l; })); }
    if (K) $('ecart').textContent = `${K.place} / 6`;
    if (advF) { const e = phys.D - advD; $('ecart').textContent = etat === 'depart' ? '–' : (e >= 0 ? '+' : '−') + nb(Math.abs(e), 1) + ' m'; $('ecart').style.color = e >= 0 ? '#7ddc8a' : '#ff8a7a'; }
    $('jauge').style.bottom = Math.max(0, Math.min(100, phys.d / an.largeur * 100)) + '%'; $('simuW').textContent = nb(clavier.power) + ' W'; dessinerCarte();
    V.afficher({ titre: ep.nom.toUpperCase(), temps: el ? 'ÉLAN' : tps(t, chrono.fini ? 3 : 1), ligne1: n ? `Tour ${n} : ${tps(chrono.tours[n - 1])}` : `Tour ${$('tourN').textContent}`, ligne2: nb(v, 1) + ' km/h' });
  }

  // ---------- boucle ----------
  const LOIN = new THREE.Vector3(0, -99, 0);
  function pas(dt) {
    src.update(dt); if (src === clavier) { clavier.cadence = 0; }
    const w = Math.max(0, src.power || 0), hr = cardio.value || trainer.hr || 0; pMoy += (w - pMoy) * Math.min(1, dt * 1.2);
    if (etat === 'depart') { compte -= dt; const c = Math.ceil(compte); if (c < bip) { bip = c; if (c <= 5 && c > 0) { message(String(c), 1); note(880, 0.15); } else if (c > 5) message('Départ dans ' + c + ' s', 1.1); } if (compte <= 0) { etat = 'roule'; message('Partez !', 1.5); note(1320, 0.6, 0.2); if (src === clavier && !clavier.power) clavier.power = 300; } }
    if (etat === 'roule' || etat === 'fin') {
      const gl = phys.glisse; if (K) phys.abri = K.abri(); phys.pas(dt, etat === 'fin' && src === clavier ? 0 : w);
      if (K) for (const e of K.pas(dt)) if (e.type === 'derny' && etat === 'roule') { message("Le derny s'écarte : plus que 3 tours !", 2.5); note(1320, 0.5, 0.2); }
      if (K && etat === 'roule' && msgT <= 0 && K.bloque && clavierOuFort(w)) { if (K.bloque === 2) message('Reste derrière le derny', 1.2); else if (!K.derny.la) message('Bloqué : monte pour doubler', 1.2); }
      if (phys.glisse && !gl && etat === 'roule') message('Trop lent pour tenir en haut : on redescend');
      if (etat === 'roule') {
        for (const e of chrono.avance(dt, phys.D)) {
          if (e.type === 'top') { message('Top chrono !', 1.5); note(1320, 0.5, 0.2); } else if (e.type === 'elan' && e.reste <= an.L + 1) { cloche(); message('Dernier tour !'); }
          else if (e.type === 'tour') { if (!K) message(tps(e.t), 1.6); if (ep.dist && ep.dist - e.n * an.L === an.L) { cloche(); message(K ? 'Dernier tour !' : 'Dernier tour ! ' + tps(e.t), 2.5); } }
          else if (e.type === 'fin') terminer(false);
        }
        if (chrono.t0 != null && !chrono.fini) { cumul.t += dt; cumul.w += w * dt; cumul.max = Math.max(cumul.max, w); if (hr) { cumul.hr += hr * dt; cumul.hrT += dt; } }
        an.point(phys.s, phys.d, q1); rec.tick(dt, { x: q1.x, z: q1.z, e: 165 + q1.y }, phys.roule, phys.vr, w, src === trainer ? trainer.cadence : 0, hr, src === trainer);
      }
      if (advF && chrono.t0 == null) advD = phys.D;   // 200 m lancé : il prend l'élan avec toi et passe la ligne en même temps
      else if (advF) advD = advF(chrono.fini ? chrono.fini.temps + (advApres += dt) : (advApres = 0, chrono.temps));
      if (advF && ep.dist && !advFini && !chrono.fini && chrono.t0 != null && chrono.temps >= advQui.t) { advFini = true; message(`${advQui.nom || 'Ton adversaire'} a fini : ${marque(advQui, ep.id)}`, 3); }
    }
    if (src === trainer) trainer.setGrade(0);
    const roule = etat !== 'menu' && etat !== 'depart', cadA = phys.vr / DEV() * 60;   // pignon fixe : les jambes tournent toujours avec la roue
    moi.userData.animate(dt, roule ? phys.vr : 0, roule ? cadA : 0, 0, Math.min(w, (ftp || 200) * 1.4)); if (etat !== 'menu' && phys.vr < 6 && w > 50) moi.userData.ftp = 40; else moi.userData.ftp = ftp || 200;   // danseuse au démarrage
    poser(moi, phys.s, phys.d, phys.phi); if (K) poserKeirin(dt);
    if (advF) { const s = advS(), va = Math.max(0, (advD - (adv.userData.D || 0)) / Math.max(dt, 1e-3)), k = an.courbure(s); adv.userData.D = advD; adv.userData.animate(dt, va, va / DEV() * 60, 0, 200); // quand il est à ta hauteur, il prend l'autre ligne au lieu de te traverser
      const ec = ((s - phys.s) % an.L + an.L * 1.5) % an.L - an.L / 2, dv = Math.abs(ec) < 9 && phys.d < 0.85 ? 1.35 : 0.35; advd += (dv - advd) * Math.min(1, dt * 2.5); const phiA = Math.atan(va * va * k / 9.81); poser(adv, s, advd, phiA);
      poserNom(nomAdv, adv); nomAdv.visible = etat !== 'menu'; }
    V.suivre(moi.position.x, moi.position.y, moi.position.z); V.animer(dt, etat === 'menu' ? LOIN : moi.position, etat === 'fin' && chrono?.fini ? 0.9 : etat === 'roule' && ep.dist && chrono && ep.dist + chrono.D0 - phys.D < an.L ? 0.55 : 0); filmer(dt);
    if (roulG && ac) { const v = etat === 'menu' ? 0 : phys.vr; roulG.gain.setTargetAtTime(reg.son ? Math.min(0.22, v * v / 1100) : 0, ac.currentTime, 0.15); roulF.frequency.setTargetAtTime(180 + v * 45, ac.currentTime, 0.15); }
    if (msgT > 0 && (msgT -= dt) <= 0) $('msg').hidden = true;
    hudT += dt; if (etat !== 'menu' && hudT > 0.1) { hudT = 0; compteurs(Math.round(pMoy), src === trainer ? (trainer.noCad ? null : Math.round(trainer.cadence)) : null, hr); }
  }
  const clavierOuFort = (w) => w > 120;
  let advApres = 0, t0 = 0, manuel = false;
  function image(now) {
    if (!manuel) requestAnimationFrame(image); let dt = Math.max(0, (now - t0) / 1000); t0 = now;
    if (document.hidden || dt > 30) dt = Math.min(dt, 0.1);
    for (; dt > 0.1; dt -= 0.1) pas(0.1); pas(dt); renderer.render(scene, camera); if (captures.pending || captures.rec) captures.afterRender(renderer.domElement);
  }
  source(); $('chargement').hidden = true; $('menu').hidden = false; $('places').textContent = nb(V.places); requestAnimationFrame((n) => { t0 = n; image(n); });
  window.__piste = { an, phys, V, scene, camera, renderer, clavier, reg, pas, lancer, get etat() { return etat; }, get chrono() { return chrono; }, get K() { return K; }, captures, enveloppe, get moi() { return moi; }, vue: (k) => { vue = k; camInit = false; }, arret: () => { manuel = true; }, rendre: () => renderer.render(scene, camera), hud: () => { hudT = 1; } };
}

// page réservée à l'administrateur tant que Patrick n'a pas décidé de l'ouvrir
if (lire('simvelo:isAdmin') === '1' || APERCU || navigator.webdriver) {
  setTimeout(() => { try { demarrer(); } catch (e) { console.error(e); $('chargement').textContent = 'La 3D ne démarre pas sur cet appareil : ' + (e?.message || e); } }, 30);
} else $('chargement').textContent = "Cette section est en cours d'essai et n'est pas encore ouverte.";
