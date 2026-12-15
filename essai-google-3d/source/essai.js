// Page d'essai : décor Google Photorealistic 3D Tiles le long du parcours Cap Corse.
// Indépendante de l'appli BRIKO-RIDE ULTRA. La clé API reste sur l'appareil (localStorage), jamais dans le dépôt.
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { TilesRenderer } from '3d-tiles-renderer';
import { GoogleCloudAuthPlugin } from '3d-tiles-renderer/core/plugins';
import { GLTFExtensionsPlugin, TileCompressionPlugin, ReorientationPlugin, UnloadTilesPlugin } from '3d-tiles-renderer/three/plugins';
import { DEFAULT_GPX } from './defaultRoute.js';

const $ = (id) => document.getElementById(id);
const rad = Math.PI / 180;
const KEY_STORE = 'essai3d:cle';

// ---------- parcours : distances cumulées ----------
const P = DEFAULT_GPX.pts;
const cum = [0];
for (let i = 1; i < P.length; i++) {
  const [a, b] = P[i - 1], [c, e] = P[i];
  cum.push(cum[i - 1] + 2 * 6371000 * Math.asin(Math.sqrt(Math.sin((c - a) * rad / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin((e - b) * rad / 2) ** 2)));
}
const TOTAL = cum[cum.length - 1];
function at(d) { // lat, lon, alt (IGN) à la distance d
  d = Math.max(0, Math.min(TOTAL, d));
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const t = (d - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]);
  const A = P[lo], B = P[hi];
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}

// ---------- interface ----------
$('total').textContent = (TOTAL / 1000).toFixed(1);
$('km').max = Math.floor(TOTAL / 1000);
const savedKey = localStorage.getItem(KEY_STORE) || '';
$('cle').value = savedKey;
const sessions = +(localStorage.getItem('essai3d:sessions') || 0);
$('nbSessions').textContent = sessions;

let dist = 0, playing = false, speedMul = 1, view = 'velo', camH = 1.7, tiles = null;
let renderer, scene, camera;
const fixed = !!new URLSearchParams(location.search).get('fige'); // captures : pas d'animation

$('go').onclick = () => {
  const k = $('cle').value.trim();
  if (!k) { $('cle').focus(); return; }
  if ($('retenir').checked) localStorage.setItem(KEY_STORE, k); else localStorage.removeItem(KEY_STORE);
  $('accueil').style.display = 'none';
  start(k);
};
$('oublier').onclick = () => { localStorage.removeItem(KEY_STORE); $('cle').value = ''; };
document.querySelectorAll('[data-km]').forEach((b) => b.onclick = () => { dist = +b.dataset.km * 1000; $('km').value = b.dataset.km; });
$('km').oninput = () => { dist = +$('km').value * 1000; };
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? '⏸ Pause' : '▶ Rouler'; };
$('vitesse').onchange = () => { speedMul = +$('vitesse').value; };
$('vue').onchange = () => { view = $('vue').value; };

// ---------- moteur ----------
function start(apiKey) {
  localStorage.setItem('essai3d:sessions', String(sessions + 1));
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: fixed });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc6ea);
  scene.fog = new THREE.Fog(0xb9d3ea, 4000, 30000);
  camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.5, 160000);

  const [lat0, lon0] = at(0);
  tiles = new TilesRenderer();
  tiles.registerPlugin(new GoogleCloudAuthPlugin({ apiToken: apiKey, autoRefreshToken: true }));
  tiles.registerPlugin(new TileCompressionPlugin());
  tiles.registerPlugin(new UnloadTilesPlugin());
  const draco = new DRACOLoader().setDecoderPath('./draco/');
  tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
  tiles.registerPlugin(new ReorientationPlugin({ lat: lat0 * rad, lon: lon0 * rad, recenter: true }));
  tiles.errorTarget = +($('detail')?.value || 12);
  tiles.addEventListener('load-error', (e) => {
    const msg = String(e?.error?.message || e?.error || '');
    const why = /\b400\b/.test(msg) ? 'clé refusée par Google (mal copiée ?)'
      : /\b403\b/.test(msg) ? 'accès refusé : Map Tiles API pas activée, facturation absente ou domaine non autorisé pour la clé'
      : /\b429\b/.test(msg) ? 'quota du jour atteint' : msg.slice(0, 120);
    $('etat').textContent = 'Le décor Google ne se charge pas : ' + why;
    $('etat').classList.add('err');
  });
  tiles.addEventListener('load-tile-set', () => { $('etat').textContent = 'Décor Google chargé'; });
  scene.add(tiles.group);
  tiles.setCamera(camera);
  tiles.setResolutionFromRenderer(camera, renderer);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); tiles.setResolutionFromRenderer(camera, renderer);
  });
  $('detail').onchange = () => { tiles.errorTarget = +$('detail').value; };
  $('hud').style.display = 'flex';
  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) dist = Math.min(TOTAL, dist + (25 / 3.6) * speedMul * dt);
    placeCamera(dt);
    camera.updateMatrixWorld();
    tiles.update();
    renderer.render(scene, camera);
    hud();
  });
}

// Position monde d'un point lat/lon/hauteur ellipsoïdale (repère recentré par ReorientationPlugin)
const tmp = new THREE.Vector3();
function world(lat, lon, h, target = new THREE.Vector3()) {
  tiles.ellipsoid.getCartographicToPosition(lat * rad, lon * rad, h, target);
  return target.applyMatrix4(tiles.group.matrixWorld);
}
// Hauteur du sol : altitude IGN du parcours + ondulation du géoïde (~50 m en Corse) ; corrigée
// visuellement par un lancer de rayon vers le bas (placement de la caméra seulement, aucune mesure gardée).
const GEOIDE = 50;
const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
let groundAdj = 0, rayClock = 0;
function placeCamera(dt) {
  const [la, lo, al] = at(dist);
  const ahead = at(dist + 30);
  const pos = world(la, lo, al + GEOIDE + groundAdj);
  const up = world(la, lo, al + GEOIDE + groundAdj + 1).sub(pos).normalize();
  // correction par rayon (toutes les 0,15 s)
  rayClock += dt;
  if (rayClock > 0.15) {
    rayClock = 0;
    ray.set(tmp.copy(pos).addScaledVector(up, 60), up.clone().negate());
    ray.far = 200;
    const hit = ray.intersectObject(tiles.group, true)[0];
    if (hit) {
      const delta = 60 - hit.distance; // sol trouvé par rapport à la hauteur supposée
      groundAdj += Math.max(-8, Math.min(8, delta)) * 0.5;
    }
  }
  const tgt = world(ahead[0], ahead[1], ahead[2] + GEOIDE + groundAdj);
  const fwd = tgt.clone().sub(pos); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
  let eye;
  if (view === 'velo') eye = pos.clone().addScaledVector(up, camH);
  else if (view === 'suivi') eye = pos.clone().addScaledVector(up, 4).addScaledVector(fwd, -9);
  else eye = pos.clone().addScaledVector(up, 70).addScaledVector(fwd, -90);
  camera.position.copy(eye);
  camera.up.copy(up);
  const look = view === 'velo' ? pos.clone().addScaledVector(up, camH - 1).addScaledVector(fwd, 40)
    : pos.clone().addScaledVector(fwd, view === 'suivi' ? 25 : 60);
  camera.lookAt(look);
}

let hudClock = 0;
function hud() {
  if (++hudClock % 10) return;
  $('kmTxt').textContent = (dist / 1000).toFixed(2);
  if (document.activeElement !== $('km')) $('km').value = Math.floor(dist / 1000);
  const att = tiles.getAttributions().filter((a) => a.type === 'string').map((a) => a.value).join(' ');
  $('attrib').textContent = att ? 'Google · ' + att : 'Google';
  const s = tiles.stats || {};
  $('charge').textContent = (s.downloading || 0) + (s.parsing || 0) > 0 ? 'chargement…' : '';
}
