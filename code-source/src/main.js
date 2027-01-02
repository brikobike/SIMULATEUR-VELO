import { Helico, capGeneral, versCap, PORTEE, PRES } from './helico.js';
import { initCircuits } from './circuits.js';
import { ecartees } from './cadence.js';
import { anglePour, vers } from './penche.js';
import './reseau.js';   // en premier : passe les envois au serveur en PUT
import * as THREE from 'three';
import { parseGPX, buildRoute, sampleAt } from './route.js';
import { Raids } from './raid.js';
import { arriveeAuSommet, allerRetour } from './redescente.js';
import { enGPX } from './trace.js';
import { leafLight } from './leaflight.js';
import { Terrain, buildTileG, dehaze, dryGround, scatterTreesG, scatterClumpsG, TREE_KINDS } from './terrain.js';
import { avance } from './etale.js';
import { loadRealData } from './realdata.js';
import { parsePack, savePack, loadSavedPack, forgetPack, unwrapPack, isPack, libList, libAdd, libGet, libDel, libTouch, libRename, libPatch, libPurgeAmi, corbPurge, corbFin, regionGet, regionPut, traceGet, tracePut, isPret, pretList, pretAdd, pretGet, pretPurge, noterVerrou } from './pack.js';
import { buildBuildings, buildBuildingsG, makeBuildingMaterial, setBuildingMask } from './buildings.js';
import { Road, ROAD_HALF, TRACK_W } from './road.js';
import { natural, rutPos, reliefAt } from './gravel.js';
import { petitesRoutes } from './montagne.js';
import { KeyboardSource, BikePhysics } from './sim.js';
import { FtmsSource, HeartRate, CadenceSensor, PowerMeter, ClimbMast, btAvailable, btKnown, knownDevices, seen, canAutoConnect } from './bluetooth.js';
import { makeRider, JERSEYS, SHADOW_ONLY } from './rider.js';
import { createBots } from './bots.js';
import * as REP from './repere.js';
import * as TN from './tenue.js';
import { loadRider2 } from './riderglb.js';
import { surveillerImages } from './imagesperdues.js';
import { Group } from './multiplayer.js';
import { GroupHub } from './grouphub.js';
import { CoursesUI } from './courses.js';
import { TvSender, TvReceiver, newCode } from './tvlink.js';
import { WORKOUTS, WorkoutRun, totalDur, stepPct, zoneOf } from './workouts.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { Clouds } from './clouds.js';
import { Post } from './post.js';
import { VOLUME, RAYON, images, matiereVolume, enVolume, horsVolume, ombre, ArbresProches, LARGE, HAUT } from './arbres.js';
import { groundDetail, waterNormals, foliage, groundSplats, grassTuft, flowerTuft } from './textures.js';
import { Ortho } from './ortho.js';
import { GroundCover } from './groundcover.js';
import { Boars } from './boars.js';
import { Nomades } from './nomades.js';
import { pietonsLoading } from './pietons.js';
import { Trottoirs } from './trottoirs.js';
import { Palmiers } from './palmiers.js';
import { Passants } from './passants.js';
import { makeAnimal, animalsLoading, animalsReady } from './animals.js';
import { Boats, Birds, lakesFor, lakeMeshes, waterNear } from './wildlife.js';
import { Ambience } from './audio.js';
import { forestNear } from './crickets.js';
import { Daylight, NIGHT, sunEvent } from './daylight.js';
import { bikeLights, StreetLamps } from './nightlights.js';
import { Banners } from './banners.js';
import { langueNoms, drapeauHtml, drapeauEl, dessineDrapeau, planchePrete, remplirPays, monPays, garderPays, devinerPays, paysDe } from './drapeaux.js';
import { MARQUE, BAN_MAX, lireBanderole, pourBanderole, encouragements, MARQUE_ROUTE, ROUTE_MAX, lireRoute, pourRoute } from './banderole.js';
import { Peinture } from './peinture.js';
import { Fumee } from './fumee.js';
import { presence } from './presence.js';
import { CafeRide } from './cafe-ride.js';
import { entretenirAlertes } from './cafe-alertes.js';
import { Rappels } from './rappels.js';
import { api as cafeApi, appareil as cafeAppareil, estTelephone, plateforme as cafePlateforme } from './cafe-api.js';
import { ouvrirCafe, cafeOuvert, fermerCafe } from './cafe-cadre.js';
import { jeton, lireDroit, activerCodeTesteur, demanderCode, connexion, deconnexion } from './compte.js';
import { lienWhatsApp, sosEnvoyerEmail } from './sos-commun.js';
import { Bienvenue, bienvenueUtile, secuUtile } from './bienvenue.js';
import { Conseils } from './conseils.js';
import { pushNoms, syncReglages, syncNow, lastSync, jeter, corbeille, recuperer, effacer, resetSync, versionOk, pushSettings, libHash, libIdForHash } from './sync.js';
import { empreinte } from './synchro.js';
import { TownSigns } from './townsigns.js';
import { KmPosts, findClimbs } from './kmposts.js';
import { VGear, FRONTS, CASSETTES, WHEEL } from './vgear.js';
import { Regard, tourne, orbite } from './regard.js';
import { fetchLiveWeather, CODE_FR } from './liveweather.js';
import { fuseauAppareil, fuseauValide, fuseauConnu, fuseauEstime, retenirFuseau, heureLa, decalage } from './fuseau.js';
import { groundShift } from './relief-route.js';
import { SEASON_U, SEA_GLSL, seasonize, seasonFromDate, SEASONS, seasonKey, setSeason, SNOW_MIN } from './season.js';
import { meteoA, Rain, Snow } from './weather.js';
import { setOrigin, regionAt } from './regions.js';
import { Recorder } from './recorder.js';
import * as FAN from './fantome.js';
import { enFantome, matiere as matiereFantome } from './fantome3d.js';
import { analyse, renderSummary, enRoulant, V_ARRET } from './summary.js';
import { Coast } from './coast.js';
import { CORSE_COAST } from './coastCorse.js';
import { Churches } from './churches.js';
import { OLD_CADRE, retenir, recadre } from './cadrage.js';
import { CORSE_CHURCHES } from './churchesCorse.js';
import { Landmarks } from './landmarks.js';
import { Sights } from './sights.js';
import { Forts } from './forts.js';
import { fetchForts, FORT_V } from './fortsdata.js';
import { CORSE_FORTS } from './fortsCorse.js';
import { CORSE_SIGHTS } from './sightsCorse.js';
import { fetchRegion, regionV } from './region.js';
import { fetchWater, WATER_V } from './waterdata.js';
import { fetchRue, RUE_V } from './ruedata.js';
import { Rue, dessinGoutte } from './rue.js';
import { BulleEau } from './bulleeau.js';
import { CORSE_RUE } from './rueCorse.js';
import { fetchNationales, surNationale, largeursRoute, NAT_V } from './nationales.js';
import { CORSE_NAT } from './nationalesCorse.js';
import { Rivers } from './rivers.js';
import { Calanques, loadCalanques, PIANA_SIGHT } from './calanques.js';
import { Bridges } from './bridges.js';
import { CORSE_WATER } from './waterCorse.js';
import { CORSE_LANDMARKS } from './landmarksCorse.js';
import { CORSE_PLACES } from './placesCorse.js';
import { SideRoads, decodeRoads, setRailClear } from './roads.js';
import { Rails, railClear } from './rails.js';
import { CORSE_RAILS } from './railsCorse.js';
import { convertirEnLigne, reprendreConversion, conversionEnCours, adresseServeur as convSrv } from './convert.js';
import { proposerConvertisseur } from './convertisseur-pc.js';
import { CORSE_ROADS } from './roadsCorse.js';
import { strava, stravaServeur } from './strava.js';
import { STRAVA_BOUTON } from './stravabouton.js';
import { captures } from './captures.js';
import { zoneBar } from './zonebar.js';
import { CoachEffort } from './coach-effort.js';
import { Bandeau, Choix, Moyennes, lirePlaces, dessiner, DEPART, EXEMPLE } from './bandeau.js';
import { initPanels, resetPanels, applyPanels, placeBulles } from './floating.js';
import { ZwiftRideCtl } from './zwiftride.js';
import { installer as manettesInstaller, actionDe, NOMS as ZR_NOMS, VITESSES as ZR_VITESSES, etatManettes as manettesEtat, allumer as manetteAllumer } from './manettes.js';
import { openStravaHelp } from './stravahelp.js';
import { DEFAULT_GPX as CORSE_FULL } from './defaultRoute.js';
// Patrick (10.79) : le Cap Corse intégré démarre après Bastia et Pietranera (ancien km 14,5), centre-ville évité
const DEFAULT_GPX = ((g, cut) => {
  const R = 6371000, rad = Math.PI / 180; let d = 0, i = 1;
  for (; i < g.pts.length && d < cut; i++) { const [a, b] = g.pts[i - 1], [c, e] = g.pts[i]; d += 2 * R * Math.asin(Math.sqrt(Math.sin((c - a) * rad / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin((e - b) * rad / 2) ** 2)); }
  return new URLSearchParams(location.search).has('corse0') ? g : { name: g.name, pts: g.pts.slice(i - 1) };
})(CORSE_FULL, 14500);
import { NA_ID, NA_NOM, NA_MINUIT, naOffert, naTrace, FeuArtifice } from './nouvelan.js';
const NA_GPX = naTrace(DEFAULT_GPX), estNA = () => !!route && route.name === NA_NOM;   // 13.60 : parcours du Nouvel An
import { t, tl, translateDom, LANG, LANGS, LOCALE, setLang } from './i18n.js';
import { KIT_ICONS, BAG_ICON } from './kiticons.js';
import { showRouteMap, routeMapOpen, closeRouteMap, rideMapOpen, rideMapTick, rideMapPts, routeMapJournal, routeMapRefaire } from './routemap.js';
import { jlog, journalText, journalClear, journalCount, alive, checkCrash, hookErrors } from './journal.js';

const $ = (id) => document.getElementById(id);
translateDom();
$('lang').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${k === LANG ? ' selected' : ''}>${v}</option>`).join('');
$('lang').addEventListener('change', (e) => { setLang(e.target.value); location.reload(); });
const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
const QUALITY = {
  basse:   { vol: 30, radius: 600,  far: 3500, pr: 0.75, shadows: false, shadowSize: 1024, trees: 0.6, treeDist: 320, bldDist: 350, aa: false, cover: 0, coverD: 0, clumpDist: 1200 },
  moyenne: { vol: 45, radius: 900,  far: 5500, pr: 1,    shadows: true,  shadowSize: 2048, trees: 1.0, treeDist: 480, bldDist: 600, aa: true, cover: 70, coverD: 1.4, clumpDist: 2200 },
  haute:   { vol: 60, radius: 1300, far: 7500, pr: 1.5,  shadows: true,  shadowSize: 4096, trees: 1.5, treeDist: 700, bldDist: 900, aa: true, cover: 100, coverD: 2.0, clumpDist: 3500 },
  ultra:   { vol: 85, radius: 1700, far: 9500, pr: 2,    shadows: true,  shadowSize: 4096, trees: 2.2, treeDist: 950, bldDist: 1200, aa: true, cover: 130, coverD: 2.6, clumpDist: 5000 },
  extreme: { vol: 110, radius: 2200, far: 12000, pr: 2, shadows: true, shadowSize: 4096, trees: 3.0, treeDist: 1300, bldDist: 1800, aa: true, cover: 180, coverD: 3.4, clumpDist: 8000, nearSeg: 64, shadowBox: 32 },
  cinema:  { vol: 130, radius: 2600, far: 14000, pr: 2, shadows: true, shadowSize: 8192, trees: 3.4, treeDist: 1500, bldDist: 2200, aa: true, cover: 220, coverD: 3.8, clumpDist: 10000, nearSeg: 64, shadowBox: 30, post: true },
};
const FTILE = 800, FSEG = 20;
const TILE = 160, LANE = 1.6;
let lane = LANE;   // écart au centre : voie de droite sur route, milieu de la piste en gravel / VTT
const CRR = [0.0045, 0.008, 0.011, 0.014, 0.009];          // résistance au roulement par revêtement
const FEEL = [0, 7, 6, 6, 3];                                // motif Road Feel du Neo : gravier, tout-terrain, tout-terrain, pavés durs
const FEEL_I = [0, 35, 45, 55, 50];                          // intensité de base (%)
// place sur la largeur de la chaussée au point s. rank = rang dans le groupe (même ordre sur tous les écrans) :
// 0 = voie habituelle (droite sur route, milieu de piste), puis côte à côte vers la gauche, toujours sur le revêtement
function laneInfo(s) {
  const r = route, i = Math.min(r.n - 1, Math.max(0, Math.round(s / r.step))), c = r.surf[i], w = r.surfW[i];
  let base, half, gap;
  if (!c) { base = w > 2 && w < 6.4 ? Math.min(LANE, w / 4) : LANE; half = (w > 2 && w < 2 * ROAD_HALF ? w / 2 : ROAD_HALF) - 0.45; gap = 0.9; }
  else { base = natural(c) ? rutPos(c) : c === 3 ? 0 : Math.min(0.6, (w || 3) / 5); half = Math.max(0.15, Math.max(w > 0.4 && w < 12 ? w : 0, TRACK_W[c] || 3) / 2 - 0.35); gap = 0.75; }
  base = Math.min(base, half);
  return { base, half, gap, track: !!c };
}
function laneAt(s, rank = 0) {
  const { base, half, gap } = laneInfo(s);
  if (!rank) return base;
  const n = Math.floor((base + half) / gap) + 1;          // places de la voie habituelle jusqu'au bord gauche
  if (n <= 1) return base;
  const k = rank % n;
  return k * gap <= base + half ? base - k * gap : base;
}
let myRank = 0;   // mis à jour par updateGroup
function laneFor() { return laneAt(bike.s, myRank); }

// ---------- moteur ----------
const canvas = $('view');
// ---------- journal des plantages ----------
const APPV = (document.querySelector('script[src*="app.js"]')?.src.match(/v=([\d.]+)/) || [])[1] || '?';
hookErrors(canvas);
const lastCrash = checkCrash();
jlog('LANCEMENT', `version ${APPV} · ${window.SIMVELO_APP ? 'appli ' + window.SIMVELO_APP : 'navigateur'} · ${navigator.userAgent.replace(/^Mozilla\/5\.0 /, '')} · écran ${screen.width}×${screen.height} ×${devicePixelRatio}${navigator.deviceMemory ? ' · RAM ' + navigator.deviceMemory + ' Go' : ''}`);
// couleurs plus vives (Patrick, 11.33) : saturation ajoutée à la sortie du tone mapping, pour tout le décor, le ciel et les cyclistes.
// Aucun objet, aucune texture ne change ; ?sat=1 = couleurs d'avant (essais).
const SAT = Math.max(0.5, Math.min(2, parseFloat(new URLSearchParams(location.search).get('sat')) || 1.15));
if (SAT !== 1) THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  /(vec3 ACESFilmicToneMapping\( vec3 color \) \{[\s\S]*?)return saturate\( color \);/,
  `$1color = saturate( color ); return saturate( mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, ${SAT.toFixed(3)} ) );`);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
// puce graphique réellement utilisée : notée dans le journal ; sans elle (rendu logiciel), tout rame même en Basse → on prévient
const GPU_NAME = (() => { try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) { return '?'; } })();
const GPU_SOFT = /SwiftShader|llvmpipe|softpipe|Basic Render|Software/i.test(GPU_NAME);
jlog('CARTE GRAPHIQUE', GPU_NAME + (GPU_SOFT ? ' · RENDU LOGICIEL (sans puce graphique)' : ''));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.5;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// maillages « ombre seulement » (vélos des cyclistes virtuels) : visibles uniquement pendant le calcul des ombres,
// qui a lieu après le tri des objets à afficher (ils ne sont donc jamais dessinés à l'image)
{ const smr = renderer.shadowMap.render.bind(renderer.shadowMap);
  renderer.shadowMap.render = (...a) => { for (const m of SHADOW_ONLY) m.visible = true; try { smr(...a); } finally { for (const m of SHADOW_ONLY) m.visible = false; } }; }
const scene = new THREE.Scene();
const HORIZON = new THREE.Color(0xa9c0d6);
scene.fog = new THREE.Fog(HORIZON, 250, 9000);
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 20000);

// ciel physique (diffusion atmosphérique) + éclairage d'ambiance tiré du ciel
const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(215));
const sky = new Sky(); sky.scale.setScalar(15000);
Object.assign(sky.material.uniforms, {});
sky.material.uniforms.turbidity.value = 1.2; sky.material.uniforms.rayleigh.value = 3.2;
sky.material.uniforms.mieCoefficient.value = 0.003; sky.material.uniforms.mieDirectionalG.value = 0.8;
sky.material.uniforms.sunPosition.value.copy(SUN_DIR);
sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * vec3(0.5, 0.56, 0.66), 1.0 );');
scene.add(sky);
const clouds = new Clouds(SUN_DIR, HORIZON); scene.add(clouds.mesh);
const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envSky = new Sky();
envSky.scale.setScalar(1000); envSky.material.uniforms.sunPosition.value.copy(SUN_DIR);
for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = sky.material.uniforms[k].value;
envScene.add(envSky);
scene.environment = pmrem.fromScene(envScene, 0, 0.1, 2000).texture;
scene.environmentIntensity = 0.3;
const hemi = new THREE.HemisphereLight(0xdfe9f5, 0x5a4a30, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 4.8);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 500 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// mer : surface réfléchissante animée
// 11.68 (Patrick : « le bord de mer tremble ») : les vagues étaient accrochées au cycliste et glissaient avec lui sur l'eau.
// Elles sont maintenant fixées au monde (positions relatives à la caméra, précises même loin du départ), avec deux
// tailles de vagues croisées : le quadrillage répété ne se voit plus.
const WAVES = [[33.3, 0.35, 0.13, 0.22, 0.14], [20.7, 1.25, 0.12, -0.2, 0.17], [173, 0.8, 0, 0.3, 0.2]];   // longueur du motif (m), angle, force, dérive (m/s)
const waterU = { uWn: { value: waterNormals() }, uWo: { value: new THREE.Vector4() }, uWp: { value: new THREE.Vector2() } };
const waterMat = new THREE.MeshStandardMaterial({
  color: 0x0f3d57, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.0,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });   // au loin, l'eau passe devant un sol au même niveau (sinon elle clignote)
waterMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, waterU);
  sh.vertexShader = 'varying vec3 vWr;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWr = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;');
  const layer = ([L, a, k], c) => { const C = Math.cos(a).toFixed(5), S = Math.sin(a).toFixed(5), K = k.toFixed(3);
    return `{ vec2 n = texture2D(uWn, vec2(${C} * p.x + ${S} * p.y, ${C} * p.y - ${S} * p.x) / ${L.toFixed(3)} + uWo.${c}).xy * 2.0 - 1.0; w += ${K} * vec2(${C} * n.x - ${S} * n.y, ${S} * n.x + ${C} * n.y); }`; };
  sh.fragmentShader = 'varying vec3 vWr; uniform sampler2D uWn; uniform vec4 uWo; uniform vec2 uWp;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
    { vec2 p = vWr.xz, w = vec2(0.0);
      p += 9.0 * (texture2D(uWn, vec2(${Math.cos(0.8).toFixed(5)} * p.x + ${Math.sin(0.8).toFixed(5)} * p.y, ${Math.cos(0.8).toFixed(5)} * p.y - ${Math.sin(0.8).toFixed(5)} * p.x) / 173.0 + uWp).xy * 2.0 - 1.0);   // grandes ondulations : casse l'alignement des vagues
      ${layer(WAVES[0], 'xy')} ${layer(WAVES[1], 'zw')}
      w *= 1.0 - 0.8 * smoothstep(80.0, 900.0, length(vWr));   // au loin, eau plus lisse : pas de scintillement
      normal = normalize((viewMatrix * vec4(normalize(vec3(w.x, 1.0, w.y)), 0.0)).xyz); }`);
};
waterMat.customProgramCacheKey = () => 'water2';
const waterWaves = (cam) => {   // décalage des motifs sous la caméra, ramené à un seul motif (calcul en double précision)
  const e = cam.matrixWorld.elements, t = performance.now() / 1000, o = [];
  for (const [L, a, , vx, vz] of WAVES) { const c = Math.cos(a), s = Math.sin(a), x = e[12] + vx * t, z = e[14] + vz * t; for (const v of [(c * x + s * z) / L, (c * z - s * x) / L]) o.push(v - Math.floor(v)); }
  waterU.uWo.value.fromArray(o); waterU.uWp.value.fromArray(o, 4);
};
// 11.80 (Patrick : « le bord de mer tremble ») : deux triangles de 30 km n'étaient pas calculés assez finement, la limite de l'eau
// sautait d'un mètre ou deux d'une image à l'autre. Mailles serrées autour du cycliste (4 m), de plus en plus larges au loin.
const seaGeo = new THREE.PlaneGeometry(2, 2, 32, 32);
if (new URLSearchParams(location.search).has('oldsea')) seaGeo.copy(new THREE.PlaneGeometry(30000, 30000));   // essais : ancienne nappe
else { const P = seaGeo.attributes.position, f = (u) => Math.sign(u) * 15000 * Math.abs(u) ** 3; for (let i = 0; i < P.count; i++) P.setXY(i, f(P.getX(i)), f(P.getY(i))); seaGeo.computeBoundingSphere(); }
const water = new THREE.Mesh(seaGeo, waterMat);
water.onBeforeRender = (r, s, cam) => waterWaves(cam);
water.rotation.x = -Math.PI / 2; water.position.y = 0.2; water.receiveShadow = true; scene.add(water);

// sol : couleurs de sommet (loin) ou photo aérienne fine (près), + grain de détail en coordonnées monde
const detailTex = groundDetail();
const SPL = groundSplats();
// 12.05 (Patrick : « moins marquer un quadrillage au niveau des collines en herbe ») : les petites images d'herbe et de terre
// (3,5 m et 2,5 m) et le grain large (23 m), tous alignés, se répétaient en damier. Chacune est maintenant lue deux fois, tournée
// et à une autre échelle, et un bruit sans répétition passe de l'une à l'autre. Essais : ?oldgrid, ?oldstain.
const OLD_GRID = new URLSearchParams(location.search).has('oldgrid'), OLD_STAIN = new URLSearchParams(location.search).has('oldstain');
const GRID_GLSL = `
vec2 gRot(vec2 p, float c, float s) { return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec3 gTwo(sampler2D t, vec2 p, float L, float k) { return mix(texture2D(t, gRot(p, 0.857, 0.515) / L).rgb, texture2D(t, gRot(p, 0.454, -0.891) / (L * 1.37) + 0.41).rgb, k); }
`;
function groundShader(mat, withMap) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uDetail: { value: detailTex }, uG: { value: SPL.grass }, uR: { value: SPL.rock }, uS: { value: SPL.soil },
      ...SEASON_U, uGa: { value: new THREE.Vector3(...SPL.avg[0]) }, uRa: { value: new THREE.Vector3(...SPL.avg[1]) }, uSa: { value: new THREE.Vector3(...SPL.avg[2]) },
    });
    sh.vertexShader = 'varying vec3 vWp; varying float vWn; attribute float ow; varying float vOw;\n' + sh.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz).y;' + (withMap ? 'vOw = ow;' : ''));
    sh.fragmentShader = 'varying vec3 vWp; varying float vWn; varying float vOw; uniform sampler2D uDetail, uG, uR, uS; uniform vec3 uGa, uRa, uSa;\n' + SEA_GLSL + GRID_GLSL + sh.fragmentShader
      .replace('#include <color_fragment>', withMap ? 'diffuseColor.rgb = mix(vColor.rgb, diffuseColor.rgb, vOw);' : '#include <color_fragment>')
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      { float camD = distance(vWp, cameraPosition), fade = 1.0 - smoothstep(70.0, 450.0, camD);
        vec3 base = diffuseColor.rgb;
        float slope = 1.0 - vWn, wr = smoothstep(0.22, 0.5, slope);
        ${withMap ? 'base = mix(base, vColor.rgb, smoothstep(0.18, 0.4, slope));   // pente raide : la photo vue d\'en haut s\'étire en traînées → couleur du relief + texture de roche' : ''}
        base = seaGround(base, vWp);
        float green = clamp((base.g - max(base.r, base.b)) * 30.0 + 0.45, 0.0, 1.0);
        ${OLD_GRID ? `vec3 G = texture2D(uG, vWp.xz / 3.5).rgb / uGa;
        vec3 S = texture2D(uS, vWp.xz / 2.5).rgb / uSa;` : `float gk = smoothstep(0.3, 0.7, seaN(vWp.xz / 4.3) * 0.6 + seaN(vWp.zx / 1.9 + 3.7) * 0.4);
        vec3 G = gTwo(uG, vWp.xz, 3.5, gk) / uGa;
        vec3 S = gTwo(uS, vWp.xz, 2.5, gk) / uSa;`}
        vec3 Rk = 0.5 * (texture2D(uR, vWp.xy / 5.0).rgb + texture2D(uR, vWp.zy / 5.0).rgb) / uRa;
        vec3 det = mix(mix(S, G, green), Rk, wr);
        ${OLD_GRID ? 'float macro = texture2D(uDetail, vWp.xz / 23.0 + 0.37).r * 1.45;' : `float macro = gTwo(uDetail, vWp.xz, 23.0, smoothstep(0.25, 0.75, seaN(vWp.xz / 31.0 + 9.1))).r * 1.45;`}
        base = mix(base, base * 0.55 + vec3(0.05, 0.047, 0.042), wr * 0.55);
        diffuseColor.rgb = base * mix(vec3(macro), det * macro, fade);
        float sn = seaSnow(vWp, slope); if (sn > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, SEA_SNOW * mix(1.0, 0.8 + 0.2 * macro, fade), sn); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      ${withMap ? '{ vec3 c = max(diffuseColor.rgb - vec3(0.012, 0.013, 0.024), vec3(0.0)) * vec3(1.75, 1.8, 1.55); float l = dot(c, vec3(0.3, 0.55, 0.15)); c = max(vec3(0.0), mix(vec3(l), c, 1.7)); ' + (OLD_STAIN ? '' : 'c = mix(c, vec3(1.02, 1.06, 0.78) * (l * 1.15 + 0.006), max(smoothstep(0.0, 0.25, (c.b - c.g) / max(c.b, 0.001)), smoothstep(0.0, 0.25, (c.b - 0.75 * c.g) / max(c.b, 0.001)) * (1.0 - smoothstep(0.12, 0.32, l)))); c.g += 0.9 * max(0.0, min(c.r, c.b) - c.g); c.b = max(c.b, 0.4 * min(c.r, c.g)); c.r = max(c.r, 0.6 * c.g); c = mix(c, vec3(1.02, 1.06, 0.78) * l, 0.7 * (1.0 - smoothstep(0.06, 0.22, l)) * (1.0 - smoothstep(0.0, 0.3, (c.g - max(c.r, 1.6 * c.b)) / max(c.g, 0.001)))); ') + 'diffuseColor.rgb = c * 1.3 / (vec3(1.0) + c * 1.1); }' : ''}`);
  };
  mat.customProgramCacheKey = () => 'ground5s' + withMap;
  return mat;
}
const terrainMat = groundShader(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.25 }), false);
// couleur du sol au pied du talus de la route (road.js)
function bankColor(x, z, c) { c.set(0x5d6b3a); if (terrain.real) { terrain.wantCol = c; terrain.sample(x, z); terrain.wantCol = null; dryGround(dehaze(c), route.dry); } return c; }
const orthoMats = new Map();
function orthoMat(tex) {
  let m = orthoMats.get(tex);
  if (!m) { m = groundShader(new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 1, envMapIntensity: 0.25 }), true); orthoMats.set(tex, m); }
  return m;
}
// relief lointain : grandes tuiles grossières, masquées là où les tuiles détaillées existent
const farUni = { uC: { value: new THREE.Vector2() }, uR: { value: 0 } };
const terrainFarMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.4 });
terrainFarMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, farUni, SEASON_U);
  sh.vertexShader = 'varying vec3 vWp; varying float vWn;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz).y;');
  sh.fragmentShader = 'varying vec3 vWp; varying float vWn; uniform vec2 uC; uniform float uR;\n' + SEA_GLSL + sh.fragmentShader.replace('void main() {', 'void main() {\n if (distance(vWp.xz, uC) < uR) discard;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = seaGround(diffuseColor.rgb, vWp); diffuseColor.rgb = mix(diffuseColor.rgb, SEA_SNOW, seaSnow(vWp, 1.0 - vWn));');
};
terrainFarMat.customProgramCacheKey = () => 'farGround_s';
const farTiles = new Map();
const FOL = VOLUME ? images() : foliage();
const treeMats = FOL.map((t) => new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, roughness: 0.9, side: THREE.FrontSide }));
const bldMat = makeBuildingMaterial();   // un seul matériau pour tout le bâti (batitex.js), fenêtres de nuit comprises
// apparition en fondu (pointillés qui se remplissent) au lieu de « pop » : arbres et bâtiments nouveaux
const fadeU = { uNow: { value: 0 } };
let bornAt = -100;   // pendant le chargement initial : pas de fondu
function addFade(mt, key) {
  const prev = mt.onBeforeCompile;
  mt.onBeforeCompile = (sh, r) => {
    prev?.call(mt, sh, r);
    Object.assign(sh.uniforms, fadeU);
    sh.vertexShader = 'attribute float aBorn; varying float vBorn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBorn = aBorn;');
    sh.fragmentShader = 'uniform float uNow; varying float vBorn;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n { float fd = clamp((uNow - vBorn) / 1.2, 0.0, 1.0); if (fd < 1.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > fd) discard; }');
  };
  const pk = mt.customProgramCacheKey?.bind(mt);
  mt.customProgramCacheKey = () => (pk ? pk() : '') + 'fade' + key;
  return mt;
}
const SEA_KIND = ['pine', 'broad', 'bush', 'pine', 'larch'];
treeMats.forEach((m, i) => addFade(leafLight(seasonize(m, SEA_KIND[i])), 't' + i));
// 11.84 : les plans croisés d'un arbre se faisaient de l'ombre entre eux (triangle sombre net dans le feuillage).
// L'ombre est lue hors du feuillage, côté soleil : l'arbre garde l'ombre des autres (maisons, relief), pas la sienne.
const horsOmbre = (mt, i) => {
  const prev = mt.onBeforeCompile, pk = mt.customProgramCacheKey.bind(mt), R = LARGE[i] / 2, H = HAUT[i];
  mt.onBeforeCompile = (sh, r) => {
    prev.call(mt, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    { mat4 M = directionalShadowMatrix[0]; vec3 L = -normalize(vec3(M[0].z, M[1].z, M[2].z)); float k = length(instanceMatrix[0].xyz);
      worldPosition.xyz += L * min(${(R * 2).toFixed(2)} * k / max(length(L.xz), 0.05), (${H.toFixed(2)} - position.y) * length(instanceMatrix[1].xyz) / max(L.y, 0.05) + 0.4); }
    #endif
    #include <shadowmap_vertex>`);
  };
  mt.customProgramCacheKey = () => pk() + 'soi' + i;
  return mt;
};
if (!new URLSearchParams(location.search).has('oldtree')) treeMats.forEach(horsOmbre);
// arbres en volume autour de la caméra (arbres.js) ; les plans croisés s'y effacent
let proches = null, profHors = null;
if (VOLUME) {
  treeMats.forEach(horsVolume); profHors = horsVolume(ombre());
  proches = new ArbresProches(scene, SEA_KIND.map((k, i) => enVolume(horsOmbre(leafLight(seasonize(matiereVolume(), k, HAUT[i])), i), true)));
}
const rayonVolume = () => enHelico() ? 0 : RAYON || q.vol * (PETIT ? 0.75 : 1), PETIT = /Android|iPhone|iPad/i.test(navigator.userAgent);
addFade(bldMat, 'b');
const bornAttr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(n).fill(bornAt), 1);
// bosquets des tuiles lointaines : masqués là où les tuiles détaillées prennent le relais
const treeFarMats = FOL.map((t) => {
  const mt = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, roughness: 0.9 });
  mt.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, farUni);
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWp; uniform vec2 uC; uniform float uR;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (distance(vWp.xz, uC) < uR) discard;');
  };
  mt.customProgramCacheKey = () => 'farTree';
  return mt;
}).map((mt, i) => {
  return leafLight(seasonize(mt, SEA_KIND[i]));
});
function instTrees(lists, mats, shadow) {
  const out = [], col = new THREE.Color();
  const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  lists.forEach((list, kind) => {
    const n = list.length / 5;
    if (!n) return;
    const im = new THREE.InstancedMesh(TREE_KINDS[kind], mats[kind], n);
    for (let k = 0; k < n; k++) {
      p.set(list[k * 5], list[k * 5 + 1], list[k * 5 + 2]);
      const s = list[k * 5 + 3]; sc.set(s, s * (0.85 + (k % 5) * 0.08), s);
      qq.setFromAxisAngle(up, list[k * 5 + 4]);
      im.setMatrixAt(k, m.compose(p, qq, sc));
      const v = 0.8 + ((k * 2654435761) >>> 0) % 1000 / 2500;
      im.setColorAt(k, col.setRGB(v * (0.95 + (k % 3) * 0.04), v, v * 0.92));
    }
    im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere();
    scene.add(im); out.push(im);
  });
  return out;
}
let real = null, realOn = false, ortho = null, orthoOn = false, releaseN = 0;
let rider = makeRider(); scene.add(rider);
const cover = new GroundCover(scene, FOL[2]);
const boars = new Boars(scene), nomades = new Nomades(scene);
// matière des animaux compilée au départ, pas à la première rencontre (sinon petit à-coup en roulant)
let animalsWarm = false;
function warmAnimals() { if (animalsWarm) return; animalsWarm = true; animalsLoading.then(() => { if (!animalsReady()) return; const o = makeAnimal('cow'); const fin = () => o.userData.dispose(); renderer.compileAsync(o, camera, scene).then(fin, fin); }); }
function warmNomades() { if (!nomades.on) return; Promise.all([animalsLoading, pietonsLoading]).then(() => { const o = nomades.preparer(); if (!o) return; o.castShadow = o.receiveShadow = true; const rien = () => {}; renderer.compileAsync(o, camera, scene).then(rien, rien); renderer.compileAsync(nomades.foule.group, camera, scene).then(rien, rien); }); }
const boats = new Boats(scene), birds = new Birds(scene), amb = new Ambience();
// ---------- heure, jour / nuit, météo ----------
let ctrlImages = () => {};
const daylight = new Daylight({ scene, renderer, sky, envSky, pmrem, envScene, sun, hemi, clouds, sunDir: SUN_DIR, horizon: HORIZON });
const IS_MOB = /Android|iPhone|iPad/i.test(navigator.userAgent);
const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const lamps = new StreetLamps(scene, IS_MOB ? 2 : 6);
const banners = new Banners(scene); banners.sansPlace = (m) => cafeBulle({ de: m.de, texte: m.txt });
const vuePeinture = { cam: camera, get h() { return canvas.height; }, sol: (x, z) => terrain.sample(x, z).h };
const fumee = new URLSearchParams(location.search).has('nofumee') ? null : new Fumee(scene, /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 60 : 130);   // fumée des cheminées en hiver
const peinture = new Peinture(scene); peinture.sansPlace = (m) => banners.encourage(m.txt, m.de);   // 13.05 : pas de bout de goudron assez droit devant → banderole
const feu = new FeuArtifice(scene, { mobile: IS_MOB || IOS, langue: LANG, son: (f, c) => { if (running && !tvMode) amb.boom(f, c); } });   // Nouvel An
const towns = new TownSigns(scene); let curTown = null;
const kmPosts = new KmPosts(scene);
const rain = new Rain(scene, IS_MOB ? 2500 : 7000), snow = new Snow(scene, IS_MOB ? 7000 : 16000);
const sideRoads = new SideRoads(scene, 250);   // au-delà, le relief affiché est trop grossier : les routes y flotteraient
let corseRoads = null, packRoads = null, corseRails = null, packRails = null;
const rails = new Rails(scene); setRailClear(railClear);
const riverMat = new THREE.MeshStandardMaterial({ color: 0x1b4442, roughness: 0.09, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
riverMat.onBeforeCompile = waterMat.onBeforeCompile; riverMat.customProgramCacheKey = waterMat.customProgramCacheKey;
const rivers = new Rivers(scene, riverMat, (r, s, cam) => waterWaves(cam), 250), bridges = new Bridges(scene);
let bikeLightFn = null, rideClock0 = null, dayT = 0, wxKey = 'sun', thunderT = 20, flash = 0;
let remoteLigne = null, remoteClock = null, remoteWx = null;   // écran TV : heure et météo envoyées par le téléphone
function routeLatLon(x, z) { const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; return [route.lat0 - z / 110540, route.lon0 + x / kx]; }
// fuseau horaire du lieu du parcours : retenu d'une fois sur l'autre, estimé en attendant la réponse du réseau
let fuseau = fuseauAppareil();
function poserFuseau(lat, lon, tz) {
  if (tz) retenirFuseau(lat, lon, tz);
  const z = fuseauValide(tz) ? tz : fuseauConnu(lat, lon) || fuseauEstime(lon);
  if (z === fuseau) return; fuseau = z; rideClock0 = null; dayT = 0; todNote();
}
async function chercherFuseau() {
  const [lat, lon] = lieuRoute(), r = route; poserFuseau(lat, lon);
  if (fuseauConnu(lat, lon)) return;
  try { const w = await fetchLiveWeather(lat, lon); if (r === route) poserFuseau(lat, lon, w.tz); } catch (e) {}
}
function todBase() {
  const mode = $('tod').value, now = new Date();
  if (mode === 'real' || !route) return now;
  const [lat, lon] = routeLatLon(0, 0), at = (h, m) => heureLa(fuseau, now, h, m), nuit0 = at(0, 0);   // heures du lieu du parcours, pas de l'appareil
  if (mode === 'custom') { const [h, m] = ($('todTime').value || '20:00').split(':').map(Number); return at(h || 0, m || 0); }
  if (mode === 'dawn') { const r = sunEvent(nuit0, lat, lon, 'rise'); return r ? new Date(r.getTime() - 20 * 60000) : at(7, 0); }
  if (mode === 'morning') return at(9, 30);
  if (mode === 'noon') return at(13, 30);
  if (mode === 'evening') { const r = sunEvent(nuit0, lat, lon, 'set'); return r ? new Date(r.getTime() - 110 * 60000) : at(17, 0); }
  if (mode === 'sunset') { const r = sunEvent(nuit0, lat, lon, 'set'); return r ? new Date(r.getTime() - 40 * 60000) : at(18, 0); }
  if (mode === 'night') return at(22, 30);
  return now;
}
// heure de la sortie : heure de départ (réelle ou choisie) + temps roulé
function simDate() {
  if (tvMode && remoteClock) return new Date(remoteClock);
  if (estNA()) return new Date(NA_MINUIT + (running ? elapsed : 0) * 1000);   // toujours la nuit du 31 décembre
  if ($('tod').value === 'real') return new Date();
  if (!rideClock0) rideClock0 = todBase();
  return new Date(rideClock0.getTime() + (running ? elapsed : 0) * 1000);
}
// ---------- « Météo du jour » : la météo réelle à l'endroit du parcours où l'on roule, remise à jour toutes les 15 min ou tous les 5 km ----------
let liveWx = null, liveSeq = 0, liveAt = 0;
// endroit du parcours où l'on est (au menu : là où l'on va partir)
function lieuRoute() {
  const p = sampleAt(route, Math.max(0, Math.min(route.length, running ? bike.s : (+$('startkm').value || 0) * 1000)));
  return routeLatLon(p.x, p.z);
}
const kmEntre = (a, b, c, d) => Math.hypot((a - c) * 110.54, (b - d) * 111.32 * Math.cos(a * Math.PI / 180));
async function liveWeather(force = false) {
  if (!route) return;   // relancée par loadRoute
  const seq = ++liveSeq; liveAt = Date.now();
  const [lat, lon] = lieuRoute(), note = $('wxNote'); note.hidden = false;
  if (liveWx && kmEntre(lat, lon, liveWx.lat, liveWx.lon) > 50) { liveWx = null; wxKey = 'sun'; }   // autre parcours : l'ancienne météo ne vaut plus rien
  if (!liveWx) note.textContent = t('Météo du jour : recherche de la météo du parcours…');
  try {
    const w = await fetchLiveWeather(lat, lon, force);
    if (seq !== liveSeq || $('wx').value !== 'live') return;
    liveWx = w; wxKey = w.key; dayT = 0; poserFuseau(lat, lon, w.tz);
    note.textContent = t('Sur le parcours en ce moment : {c}, {temp} °C, vent {v} km/h.', { c: t(CODE_FR(w.code)), temp: fmt(w.temp ?? 0), v: fmt(w.wind * 3.6) });
    applySeason();
  } catch (e) { if (seq !== liveSeq || $('wx').value !== 'live') return; note.textContent = t('Météo du jour indisponible (pas de réseau ?) : beau temps en attendant.'); wxKey = liveWx?.key || 'sun'; liveAt -= 13 * 60e3; }
}
function liveSuivre() {
  if (!route || $('wx').value !== 'live') return;
  if (Date.now() - liveAt > 15 * 60e3 || liveWx && kmEntre(...lieuRoute(), liveWx.lat, liveWx.lon) > 5) liveWeather();
}
setInterval(liveSuivre, 60e3);
// vent réel de face (+) ou de dos (−) le long du parcours, à hauteur de cycliste (≈ 60 % du vent à 10 m)
function liveHeadwind(head) {
  if (!liveWx || $('wx').value !== 'live' || !liveWx.wind) return 0;
  const bearing = Math.PI - head, from = liveWx.dir * Math.PI / 180;
  return liveWx.wind * 0.6 * Math.cos(from - bearing);
}
// ---------- saisons : selon la date (et l'hémisphère du parcours) ou au choix ----------
const SEA_NAME = { spring: 'printemps', summer: 'été', autumn: 'automne', winter: 'hiver' };
const meteoCle = () => estNA() ? 'sun' : (tvMode && remoteWx) || wxKey;   // Nouvel An : ciel dégagé, sinon on ne verrait rien
// altitude à partir de laquelle il neige au lieu de pleuvoir : celle du sol enneigé ; météo du jour : pas s'il fait trop doux là-haut (−6,5 °C par 1 000 m)
function ligneNeige() {
  if (tvMode && remoteLigne != null) return remoteLigne;
  const l = SEASON_U.uSea.value.w, w = $('wx').value === 'live' ? liveWx : null;
  return w && w.key !== 'snow' && w.elev != null && w.temp != null ? Math.max(l, w.elev + (w.temp - 1) / 0.0065) : l;
}
const meteoIci = (st) => meteoA(meteoCle(), st.e, ligneNeige());
function applySeason() {
  const v = $('sea').value, lat = route ? route.lat0 : 45;
  let s = v === 'auto' ? seasonFromDate(simDate(), lat) : SEASONS[v] || SEASONS.summer;
  if (meteoCle() === 'snow') s = { ...s, winter: v === 'auto' ? Math.max(s.winter, 0.8) : s.winter, line: SNOW_MIN };   // il neige dehors : neige plus bas, mais seulement sur les hauteurs
  const ql = new URLSearchParams(location.search).get('sealine'); if (ql) s = { ...s, line: +ql };   // essais : limite de la neige imposée
  setSeason(s); SEASON_U.uDry.value = route?.dry || 0;
  const k = seasonKey(s), note = $('seaNote');
  let txt = v === 'auto' ? t('Aujourd\'hui : {s}.', { s: t(SEA_NAME[k]) }) : '';
  const line = Math.max(SNOW_MIN, s.line);
  if (s.line < 3600) txt += ' ' + t('Neige au-dessus de {h} m environ.', { h: Math.round(line / 100) * 100 });
  note.textContent = txt.trim(); note.hidden = !note.textContent;
}
setInterval(() => { if ($('sea').value === 'auto') applySeason(); }, 60e3);
function todNote() {
  if (!route) return;
  const [lat, lon] = routeLatLon(0, 0), now = new Date(), nuit0 = heureLa(fuseau, now, 0), f = (d) => d ? d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: fuseau }) : '—';
  $('todNote').textContent = t('Aujourd\'hui sur ce parcours : lever {r}, coucher {s}. Départ à {d}.', { r: f(sunEvent(nuit0, lat, lon, 'rise')), s: f(sunEvent(nuit0, lat, lon, 'set')), d: f(simDate()) })
    + (decalage(fuseau, now) !== decalage(fuseauAppareil(), now) ? ' ' + t('Heures du lieu du parcours : il y est {h} en ce moment.', { h: f(now) }) : '');
}
function applyDayWeather(st, dt) {
  const W = meteoIci(st);
  const [lat, lon] = routeLatLon(st.x, st.z);
  sky.material.uniforms.turbidity.value = envSky.material.uniforms.turbidity.value = 1.2 + 9 * W.grey;
  sky.material.uniforms.rayleigh.value = envSky.material.uniforms.rayleigh.value = 3.2 * (1 - 0.55 * W.grey);
  const d = daylight.update(simDate(), lat, lon, camera);
  sun.intensity *= W.sun; hemi.intensity *= W.sky;
  const g = HORIZON.r * 0.3 + HORIZON.g * 0.55 + HORIZON.b * 0.15;
  HORIZON.lerp(new THREE.Color(g, g, g * 1.02), W.grey); scene.fog.color.copy(HORIZON);
  clouds.uniforms.uHorizon.value.copy(HORIZON).multiplyScalar(1.6);
  clouds.uniforms.uCover.value = W.cover; clouds.uniforms.uLit.value.multiplyScalar(0.45 + 0.55 * W.sun);
  const far = q.far * 1.6;
  if (W.fog) { scene.fog.far = Math.min(far, W.fog * (1 - 0.4 * d.night)); scene.fog.near = W.fog < 1000 ? 8 : 150; } else { scene.fog.far = far; scene.fog.near = 300; }
  if (enHelico()) { hemi.color.lerp(LUNE, 0.8 * d.night); hemi.intensity += 1.1 * d.night;   // clair de lune, sinon le relief est tout noir la nuit
    // de si haut : jamais dans la purée de pois, et le bord du paysage fondu dans la brume
    const but = Math.min(helico.libre || 1e9, W.fog ? Math.max(W.fog, 6500) : 1e9); helico.vu = helico.vu ? helico.vu + (but - helico.vu) * Math.min(1, dt * 1.5) : but;
    scene.fog.far = helico.vu; scene.fog.near = helico.vu * (W.fog ? 0.3 : 0.47);
  } else helico.vu = 0;
  const thick = W.fog && W.fog < 1000 && !enHelico(); sky.visible = !thick; clouds.mesh.visible = !thick; daylight.stars.visible = !thick; scene.background = thick ? scene.fog.color : null;
  renderer.toneMappingExposure = 0.5 + 0.4 * d.night + 0.08 * W.grey;
  for (const m of road.mats) { m.roughness = 0.88 - 0.62 * W.wet; m.color.setScalar(1 - 0.38 * W.wet); m.envMapIntensity = 1 + 1.5 * W.wet; }
  if (landmarks.mats?.[3]) landmarks.mats[3].emissiveIntensity = 1 + 6 * d.night;
  if (feu.on && feu.lueur > 0.01) { hemi.color.lerp(feu.teinte.clone().multiplyScalar(1 / feu.lueur), Math.min(0.75, feu.lueur)); hemi.intensity += Math.min(0.9, feu.lueur * 0.45); }   // le feu d'artifice éclaire le décor
  // orage : éclairs et tonnerre
  if (W.thunder) { thunderT -= dt; if (thunderT < 0) { thunderT = 15 + Math.random() * 40; flash = 0.35; setTimeout(() => amb.thunder?.(), 600 + Math.random() * 2500); } }
  if (flash > 0) { flash -= dt; hemi.intensity += (Math.sin(flash * 60) > 0 ? 3 : 0.5) * (flash / 0.35); }
  return { night: d.night, W };
}
const drawnGround = (x, z) => sideRoads.ground(x, z);   // sol tel qu'il est dessiné autour du cycliste
boars.onNear = nomades.onNear = (k) => amb.call(k);
boars.autres = (s) => nomades.G.some(g => Math.abs(g.s - s) < 60) || nomades.camps.some(c => Math.abs(c.s - s) < 60);
nomades.autres = (s) => boars.herds.some(h => Math.abs(h.at - s) < 110);
// journal : première harde de chaque sortie, et programme graphique refusé par la puce (animaux invisibles sur un appareil précis)
boars.onSpawn = (k, n, at) => { if (!boars.noted) { boars.noted = true; jlog('ANIMAUX', `première harde : ${n} × ${k} au km ${fmt(at / 1000, 1)}`); } };
renderer.debug.onShaderError = (gl, prog, vs, fs) => {
  const m = [gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(' | ').trim();
  const nom = /uFur/.test(gl.getShaderSource(fs) || '') ? 'animaux' : 'décor';
  console.error('programme graphique refusé', nom, m); jlog('3D', `programme graphique refusé (${nom}) : ${m}`);
};
let packLakes = null, lakeGroup = null, seaNear = 0, seaT = 0, forestK = 0;
const landmarks = new Landmarks(scene);
const churches = new Churches(scene);
const sights = new Sights(scene), rue = new Rue(scene), bulleEau = new BulleEau(scene), forts = new Forts(scene);
const trottoirs = new Trottoirs(scene), passants = new Passants(scene, trottoirs), palmiers = new Palmiers(scene), NO_TROTTOIR = new URLSearchParams(location.search).has('notrottoir');   // essais : ?notrottoir, ?nopassants
const calanques = new Calanques(scene, SPL);
let packLandmarks = null, packPlaces = null;   // repères du pack chargé (sinon ceux du Cap Corse avec le décor d'origine)
// ---------- état ----------
let route, terrain, road, q = QUALITY.moyenne;
const tiles = new Map();
const kbd = new KeyboardSource();
let src = kbd;                           // remplacé par le home-trainer une fois connecté
// écran TV : la puissance vient du téléphone
const remote = { power: 0, cadence: 0, hr: 0, grade: 0, label: 'Téléphone', setGrade() {}, update() {}, setTarget() {} };
let tvMode = false, tvState = null, tvStarting = false;
const rec = new Recorder();
const trainer = new FtmsSource(), hrm = new HeartRate(), cadS = new CadenceSensor(), pm = new PowerMeter(), climb = new ClimbMast(); trainer.ext = pm.ext = cadS; trainer.pm = pm;       // étape 3 : remplacé par FTMS / ANT+
// puissance mesurée (home-trainer ou pédales à capteur de puissance), et non donnée au clavier
const realPower = () => src === trainer ? trainer.connected || pm.connected : src === pm && pm.connected;
// home-trainer perdu ou déconnecté : les pédales prennent le relais si elles sont là, sinon le clavier
const fallbackSrc = () => pm.connected || pm.retrying ? pm : kbd;
const bike = new BikePhysics();
let running = false, paused = false, elapsed = 0, camMode = 0, finished = false;
Object.defineProperty(window, '__riding', { get: () => running || !$('loading').hidden });   // lu par le contrôle de version d'index.html : pas de rechargement en pleine sortie
let raids = null, rappels = null;   // courses longue distance (raid.js) ; raids.en = sortie de course en cours
let race = null, coursesUI = null, libCache = [];   // course en ligne en cours : { c: course, live: CourseLive, fin }
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

// ---------- fluidité automatique (Réglages > Affichage) ----------
// Si l'image saccade pendant la sortie, on calcule l'image avec un peu moins de pixels (jusqu'à −40 %), puis on remonte
// dès que ça redevient fluide. Le niveau de qualité choisi (arbres, ombres, distance…) ne change pas : seulement la netteté.
// Un écran bridé à 30 images/s (économie d'énergie) ne gagne rien à baisser : dans ce cas on remet la netteté et on n'insiste pas.
const DYNRES_ON = new URLSearchParams(location.search).has('autores');
const dynRes = {
  k: 1, n: 0, t: 0, good: 0, lastFps: 0, tried: null, lock: 0, lockN: 60, cool: 0, justUp: 0, ban: 0, banN: 30,
  reset() { this.k = 1; this.n = 0; this.t = 0; this.good = 0; this.tried = null; this.lock = 0; this.lockN = 60; this.cool = 4; this.justUp = 0; this.ban = 0; this.banN = 30; },
  apply(k, why) {
    this.k = k; const base = Math.min(devicePixelRatio, q.pr);
    renderer.setPixelRatio(Math.max(0.5, base * k)); resize();
    jlog('FLUIDITÉ', `${why} : netteté ${Math.round(k * 100)} % (${fmt(this.lastFps, 0)} images/s)`);
  },
  tick(rdt, on) {
    if (!DYNRES_ON) return;   // 11.28 : coupé (Patrick : flashs noirs, chaque changement de netteté redimensionne le canevas) ; ?autores pour les essais
    if (!on || !$('autoRes')?.checked || window.__camOv) { if (this.k !== 1 && !$('autoRes')?.checked) this.apply(1, 'réglage coupé'); this.n = this.t = 0; return; }
    if (rdt > 0.25) return;   // gros à-coup isolé (construction du décor, appli en fond) : pas compté
    this.n++; this.t += rdt;
    if (this.t < 2) return;
    const fps = this.n / this.t; this.lastFps = fps; this.n = this.t = 0;
    if (this.ban > 0) this.ban--;
    if (this.lock > 0) this.lock--;
    if (this.cool > 0) { this.cool--; return; }   // le temps que la nouvelle taille se stabilise
    if (this.tried) {   // a-t-on gagné quelque chose en baissant ?
      const gain = fps / this.tried.fps;   // pas de gain (écran bridé, autre cause) : nouvel essai dans 2 min, puis 4, 8…
      if (gain < 1.06) { this.lock = this.lockN; this.lockN *= 2; this.apply(this.tried.k, 'aucun gain (écran bridé ?)'); this.cool = 2; }
      this.tried = null; return;
    }
    if (this.justUp > 0) this.justUp--;
    if (fps < 42 && this.k > 0.6 && !this.lock) { if (this.justUp > 0) { this.ban = this.banN; this.banN *= 2; }   // remonté trop tôt : on reste en dessous 1 min, puis 2, 4… (pas de va-et-vient)
      this.tried = { k: this.k, fps }; this.apply(Math.max(0.6, +(this.k * 0.85).toFixed(3)), 'image qui saccade'); this.cool = 1; this.good = 0; return; }
    if (fps > 56 && this.k < 1 && !this.ban) { if (++this.good >= 3) { this.good = 0; this.apply(Math.min(1, +(this.k / 0.85).toFixed(3)), 'de nouveau fluide'); this.cool = 1; this.justUp = 3; } }
    else this.good = 0;
  },
};
function setQuality(name) {
  q = QUALITY[name] || QUALITY.moyenne;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pr)); dynRes.reset();
  renderer.shadowMap.enabled = q.shadows; sun.castShadow = q.shadows; if (landmarks.mesh) landmarks.mesh.castShadow = q.shadows; churches.setShadows(q.shadows); sights.setShadows(q.shadows); forts.setShadows(q.shadows); rue.setShadows(q.shadows);
  clouds.visible = name !== 'basse';
  { const c = TILE / (q.nearSeg || 40); if (c !== sideRoads.cell) { sideRoads.setCell(c); road?.refresh(); } }
  const shSize = Math.min(q.shadowSize, IOS ? 2048 : 1e9, renderer.capabilities.maxTextureSize, parseInt(new URLSearchParams(location.search).get('sh'), 10) || 1e9);
  if (sun.shadow.mapSize.x !== shSize) { sun.shadow.mapSize.set(shSize, shSize); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  for (const m of proches ? [...treeMats, ...proches.mats] : treeMats) { m.alphaToCoverage = q.aa; m.needsUpdate = true; }
  cover.setAA(q.aa); cover.clear();
  scene.fog.far = q.far * 1.6; scene.fog.near = 300;
  { const B = q.shadowBox || 45; Object.assign(sun.shadow.camera, { left: -B, right: B, top: B, bottom: -B }); sun.shadow.camera.updateProjectionMatrix(); }
  for (const t of tiles.values()) disposeTile(t);
  tiles.clear(); chantier = null;
  for (const t of farTiles.values()) disposeTile(t);
  farTiles.clear(); resize();
}

function disposeTile(t) {
  if (proches && t.trees && t.pres) proches.sale = true;
  scene.remove(t.mesh); t.mesh.geometry.dispose();
  if (t.trees) for (const m of t.trees) { scene.remove(m); m.dispose(); if (m.geometry.attributes.aBorn) m.geometry.dispose(); }
  if (t.blds) { scene.remove(t.blds); t.blds.geometry.dispose(); }
}

// terre-pleins des ronds-points de demi-tour (aller-retour)
let turnGroup = null;
function drawTurns() {
  if (turnGroup) { scene.remove(turnGroup); turnGroup.traverse(o => o.geometry?.dispose()); }
  turnGroup = new THREE.Group(); scene.add(turnGroup);
  const grass = new THREE.MeshStandardMaterial({ color: 0x5f7d3a, roughness: 0.95 }), curb = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.7 });
  for (const tn of route.turns || []) {
    const y = tn.e;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(tn.r + 0.3, tn.r + 0.35, 1.2, 40), curb); c.position.set(tn.x, y - 0.45, tn.z); c.receiveShadow = true; turnGroup.add(c);
    const g = new THREE.Mesh(new THREE.CylinderGeometry(tn.r, tn.r, 1.2, 40), grass); g.position.set(tn.x, y - 0.38, tn.z); g.receiveShadow = true; turnGroup.add(g);
    const tr = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshStandardMaterial({ color: 0x3f5f2a, roughness: 1 })); tr.position.set(tn.x, y + 0.9, tn.z); tr.scale.y = 0.8; tr.castShadow = true; turnGroup.add(tr);
  }
}
let aheadPts = [];
// plus on va vite, plus on prépare loin devant (descente à 60 km/h : environ 12 s d'avance en plus)
function setAhead() {
  const D = q.treeDist, L = Math.min(q.radius / 1.5, D + Math.min(30, Math.max(0, bike.v || 0)) * 12), n = 3 + Math.round((L - D) / 200);
  aheadPts = [];
  for (let k = 1; k <= n; k++) { const f = k / n, a = sampleAt(route, Math.min(route.length, bike.s + f * L * 1.5)); aheadPts.push([a.x, a.z, f * 0.8 * D / L * (L / D) ** 0.5]); }
}
// vue hélicoptère : maisons, photo aérienne et lacets visibles bien plus loin autour, même en qualité basse
const rayonProche = () => enHelico() ? Math.max(q.radius, 1100) : q.radius, rayonBati = () => enHelico() ? Math.max(q.bldDist, 1000) : q.bldDist;
function wantedTiles(x, z) {
  const R = rayonProche(), out = [], D = q.treeDist;
  const i0 = Math.floor((x - R) / TILE), i1 = Math.floor((x + R) / TILE);
  const j0 = Math.floor((z - R) / TILE), j1 = Math.floor((z + R) / TILE);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const cx = (i + 0.5) * TILE, cz = (j + 0.5) * TILE; let d = Math.max(0, Math.hypot(cx - x, cz - z) - TILE * 0.7);
    if (d > R) continue;   // (au-delà, c'est le paysage lointain)
    for (const [ax, az, k] of aheadPts) d = Math.min(d, Math.max(0, Math.hypot(cx - ax, cz - az) - TILE * 0.7) + k * D);
    const seg = d < 260 ? (q.nearSeg || 40) : d < 650 ? (q.nearSeg ? 24 : 16) : d < 1200 && q.nearSeg ? 12 : 8;
    out.push({ key: i + ',' + j, i, j, d, seg });
  }
  return out.sort((a, b) => a.d - b.d);
}

let chantier = null;   // tuile en cours de fabrication, étalée sur plusieurs images (etale.js) : { key, far, g }
function* makeTile(w, otex) {
  const ox = w.i * TILE, oz = w.j * TILE;
  const OT = ortho ? ortho.OT : 1;
  const oinfo = otex ? { x0: Math.floor((ox + 1) / OT) * OT, z0: Math.floor((oz + 1) / OT) * OT, size: OT } : null;
  const t = yield* buildTileG(terrain, ox, oz, TILE, w.seg, oinfo), pret = [];   // pret : ajouté à l'image d'un coup, à la fin
  const mesh = new THREE.Mesh(t.geo, otex ? orthoMat(otex) : terrainMat);
  mesh.receiveShadow = true; pret.push(mesh);
  let trees = null, blds = null;
  const clumps = !(w.d < q.treeDist) && w.d < q.clumpDist && realOn;
  if (w.d < q.treeDist || clumps) {
    trees = [];
    const lists = clumps ? yield* scatterClumpsG(t, ox, oz, TILE, 12, terrain) : yield* scatterTreesG(t, ox, oz, TILE, q.trees, terrain);
    const col = new THREE.Color();
    for (let kind = 0; kind < lists.length; kind++) {
      const list = lists[kind], n = list.length / 5;
      if (!n) continue;
      yield;
      const tg = TREE_KINDS[kind].clone(); tg.setAttribute('aBorn', bornAttr(n));
      const im = new THREE.InstancedMesh(tg, treeMats[kind], n);
      const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      for (let k = 0; k < n; k++) {
        p.set(list[k * 5], list[k * 5 + 1], list[k * 5 + 2]);
        const s = list[k * 5 + 3]; sc.set(s, s * (0.85 + (k % 5) * 0.08), s);
        qq.setFromAxisAngle(up, list[k * 5 + 4]);
        im.setMatrixAt(k, m.compose(p, qq, sc));
        const v = 0.8 + ((k * 2654435761) >>> 0) % 1000 / 2500;
        im.setColorAt(k, col.setRGB(v * (0.95 + (k % 3) * 0.04), v, v * 0.92));
      }
      im.castShadow = q.shadows && w.d < 260; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.kind = kind; if (profHors) im.customDepthMaterial = profHors;
      pret.push(im); trees.push(im);
    }
  }
  if (realOn && w.d < rayonBati()) {
    yield; const photo = otex ? ortho.reader(otex) : null; yield;
    const g = yield* buildBuildingsG(terrain, real.buildingsIn(ox, oz), photo, w.seg >= 24);
    if (g) { g.setAttribute('aBorn', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(bornAt), 1)); blds = new THREE.Mesh(g, bldMat); blds.castShadow = q.shadows; blds.receiveShadow = true; pret.push(blds); }
  }
  scene.add(...pret); if (proches && trees && w.d < 200) proches.sale = true;   // seulement autour de la caméra : rien à renvoyer à la carte graphique pour une tuile lointaine
  return { mesh, trees, blds, pres: w.d < 200, seg: w.seg, otex, treesWanted: w.d < q.treeDist, bldWanted: realOn && w.d < rayonBati() };
}

// au départ (ou après un saut sur le profil) on n'attend que le décor proche ; le reste se construit en roulant
function* makeFar(w) {
  const x = w.i * FTILE, z = w.j * FTILE, t = yield* buildTileG(terrain, x, z, FTILE, FSEG);
  const lists = realOn && w.d - FTILE * 0.7 < q.clumpDist ? yield* scatterClumpsG(t, x, z, FTILE, 16, terrain) : null; if (lists) yield;
  const mesh = new THREE.Mesh(t.geo, terrainFarMat); scene.add(mesh);
  return { mesh, trees: lists ? instTrees(lists, treeFarMats, false) : null };
}
const NEAR_START = 450, WAIT_ALL_MS = 2500, WAIT_MAX_MS = 15000;
function startReady(r, rc, t0) { const el = performance.now() - t0; return !r.pending || (!r.near && !rc && el > WAIT_ALL_MS) || el > WAIT_MAX_MS; }
const orthoWait = new Map();   // tuile -> début de l'attente de sa photo
function updateTiles(x, z, budgetMs) {
  const want = wantedTiles(x, z), keep = new Set(), t0 = performance.now(), usedO = new Set();
  const fin = t0 + budgetMs;
  let pending = 0, near = 0;   // near : tuiles proches du cycliste encore à faire (le départ n'attend qu'elles)
  for (const w of want) keep.add(w.key);
  // chantier commencé à l'image précédente : on le finit d'abord (sauf s'il ne sert plus)
  const suite = () => {
    const r = avance(chantier.g, fin); if (!r) return false;
    const { key, far } = chantier, M = far ? farTiles : tiles, old = M.get(key); chantier = null;
    if (old) disposeTile(old); M.set(key, r.v); return true;
  };
  if (chantier && !chantier.far && !keep.has(chantier.key)) chantier = null;
  if (chantier) suite();
  for (const w of want) {
    const cur = tiles.get(w.key);
    // photo aérienne fine disponible pour cette tuile ?
    let otex = null, waitO = false;
    if (orthoOn) {
      const cx = w.i * TILE + 1, cz = w.j * TILE + 1;
      if (ortho.has(cx, cz)) { usedO.add(ortho.keyOf(cx, cz)); otex = ortho.get(cx, cz); waitO = !otex; }
      // 11.32 : jamais plus de 3 s sans sol détaillé en attendant la photo (le sol se refait avec la photo quand elle arrive)
      if (waitO) { const t = orthoWait.get(w.key) ?? orthoWait.set(w.key, performance.now()).get(w.key); if (performance.now() - t > 3000 && !(cur && cur.seg >= w.seg)) waitO = false; }
      else orthoWait.delete(w.key);
    }
    const ok = cur && cur.seg >= w.seg && (cur.treesWanted || !(w.d < q.treeDist)) && (cur.bldWanted || !(realOn && w.d < rayonBati())) && (cur.otex === otex || waitO);
    if (ok) continue;
    const isNear = !(w.d > NEAR_START);
    if (waitO && !cur) { pending++; if (isNear) near++; continue; }
    if (waitO) continue;
    if (!chantier && performance.now() < fin) { chantier = { key: w.key, far: false, g: makeTile(w, otex) }; if (suite()) continue; }
    pending++; if (isNear) near++;
  }
  for (const [k, t] of tiles) if (!keep.has(k)) { disposeTile(t); tiles.delete(k); }
  for (const k of orthoWait.keys()) if (!keep.has(k)) orthoWait.delete(k);
  if (orthoOn) {
    if (++releaseN % 60 === 0) { for (const [tex, m] of orthoMats) if (![...tiles.values()].some(t => t.otex === tex)) { m.dispose(); orthoMats.delete(tex); } ortho.release(usedO); }
  }
  // tuiles lointaines
  farUni.uC.value.set(x, z); farUni.uR.value = rayonProche() - 220;
  const R = enHelico() ? Math.max(q.far, PORTEE) : q.far, keepF = new Set(), fw = [];
  for (let i = Math.floor((x - R) / FTILE); i <= Math.floor((x + R) / FTILE); i++)
    for (let j = Math.floor((z - R) / FTILE); j <= Math.floor((z + R) / FTILE); j++) {
      const d = Math.hypot((i + 0.5) * FTILE - x, (j + 0.5) * FTILE - z);
      if (d - FTILE * 0.71 > R || d + FTILE * 0.71 < rayonProche() - 220) continue;
      keepF.add(i + ',' + j); if (!farTiles.has(i + ',' + j)) fw.push({ i, j, d });
    }
  fw.sort((a, b) => a.d - b.d);
  for (const w of fw) {
    if (!chantier && performance.now() < fin) { chantier = { key: w.i + ',' + w.j, far: true, g: makeFar(w) }; if (suite()) continue; }
    pending++;
  }
  // vue hélicoptère : la brume s'arrête là où le paysage n'est pas encore fabriqué (sinon on voyait des trous, puis la mer partout)
  { let v = R; for (const w of fw) if (!farTiles.has(w.i + ',' + w.j)) { v = w.d - FTILE * 0.71; break; } helico.libre = Math.max(2600, v); }
  for (const [k, t] of farTiles) if (!keepF.has(k)) { disposeTile(t); farTiles.delete(k); }
  return { pending, near, total: want.length + keepF.size };
}

// ---------- chargement d'un parcours ----------
const OLD_COAST = new URLSearchParams(location.search).has('oldcoast');   // essais : rivage d’avant la 11.68
// 11.72 : décor de la région (lieux connus, églises, tours, rivage) cherché en ligne pour tous les parcours, même convertis il y a longtemps
const NO_REGION = new URLSearchParams(location.search).has('noregion');   // essais : sans recherche de la région
let region = null, regPts = null, curGpx = null;
// 12.63 : cours d'eau et ponts du parcours, cherchés et gardés de la même façon, à part (une mise à jour n'oblige pas à tout redemander)
const NO_WATER = NO_REGION || new URLSearchParams(location.search).has('norivers');
let eau = null; const eauJobs = new Map();
async function eauFor(pts, ms) {
  if (NO_WATER || !pts || pts.length < 2) return null;
  const k = 'eau|' + regKey(pts).slice(LANG.length), old = await regionGet(k), keep = old && old.v === WATER_V ? old : null;
  if (keep && (keep.ok || Date.now() - keep.at < 6 * 3600e3)) return keep;
  if (navigator.onLine === false) return keep;
  let job = eauJobs.get(k);
  if (!job) {
    job = fetchWater(pts, { log: (m) => jlog('EAU', m) }).then(async (r) => {
      if (r && !(keep && !r.ok)) { r.at = Date.now(); await regionPut(k, r); jlog('EAU', `${r.L.length} cours d'eau, ${r.B.length} ponts autour${r.ok ? '' : ' (incomplet)'}`); return r; }
      return keep;
    }).catch(e => { jlog('EAU', 'échec : ' + (e?.message || e)); return keep; }).finally(() => eauJobs.delete(k));
    eauJobs.set(k, job); job.then(r => { if (r && regPts === pts && r !== eau && real !== defaultReal) { eau = r; recharger(); } });   // réponse tardive : au menu seulement (en roulant, la route ne doit pas bouger)
  }
  return Promise.race([job, new Promise(res => setTimeout(() => res(keep), ms))]);
}
// 12.77 : commerces, terrasses, cimetières et points d'eau, cherchés et gardés de la même façon. Une réponse tardive s'ajoute
// tout de suite : au menu avec tout le décor (arbres retirés des cimetières), en roulant sans toucher au reste.
const NO_RUE = NO_REGION || new URLSearchParams(location.search).has('norue');
let vie = null; const vieJobs = new Map();
async function vieFor(pts, ms, essai = 0) {
  if (NO_RUE || !pts || pts.length < 2) return null;
  const k = 'rue|' + regKey(pts).slice(LANG.length), old = await regionGet(k), keep = old && old.v === RUE_V ? old : null;
  if (keep && (keep.ok || (!essai && Date.now() - keep.at < 3600e3))) return keep;
  if (navigator.onLine === false) return keep;
  let job = vieJobs.get(k);
  if (!job) {
    job = fetchRue(pts, { log: (m) => jlog('RUE', m) }).then(async (r) => {
      if (r && !(keep && !r.ok)) { r.at = Date.now(); await regionPut(k, r); jlog('RUE', `${r.S.length} commerces, ${r.C.length} cimetières, ${r.W.length} points d'eau${r.ok ? '' : ' (incomplet)'}`); return r; }
      return keep;
    }).catch(e => { jlog('RUE', 'échec : ' + (e?.message || e)); return keep; }).finally(() => vieJobs.delete(k));
    vieJobs.set(k, job);
    // serveurs publics souvent saturés quelques minutes : redemandé tout seul, trois fois au plus, tant que ce parcours est ouvert
    job.then(r => { if (!r?.ok && essai < 3) setTimeout(() => { if (regPts === pts) vieFor(pts, 0, essai + 1); }, 90e3 * (essai + 1)); });
    job.then(r => { if (r && regPts === pts && r !== vie && real !== defaultReal) { vie = r; if (!recharger()) { placeRue(); trottoirsReperes(); drawProfile(true); drawMap(true); } } });
  }
  return Promise.race([job, new Promise(res => setTimeout(() => res(keep), ms))]);
}
// ce qu'il y a déjà au bord de la route : ni meuble ni passant dedans
function velosProches() { const L = [{ s: bike.s, v: bike.v, me: 1 }]; for (const b of bots.list) if (b.active) L.push({ s: b.s, v: b.v }); if (repVu()) L.push({ s: rep.r.s, v: rep.r.v }); if (group.active) for (const p of group.peers.values()) L.push({ s: p.shown, v: p.v || 8 }); return L; }   // personne ne traverse devant un cycliste
function trottoirsReperes() {
  trottoirs.obstacles = [...(towns.list || []).map(b => b.s), ...(kmPosts.list || []).map(b => b.s), ...rue.pass.map(p => p.at), ...sights.pass.map(p => sights.signAt(p)), ...(sideRoads.signs || []).filter(p => p.t === 'prio').map(p => p.i * route.step)].filter(s => s != null);
  trottoirs.carrefours = (sideRoads.mouths || []).map(m => ({ s: (m.f.i + m.f.t) * route.step, d: Math.min(20, m.hw / m.sin + m.r) }));   // pas de passage clouté dans une ouverture
  trottoirs.gene = (x, z, type) => type !== 'potelet' && (rue.shops.some(o => Math.hypot(o.x - x, o.z - z) < (o.t ? 9 : 4.5)) || rue.eaux.some(o => Math.hypot(o.x - x, o.z - z) < 3));
  trottoirs.clear(); passants.vider(); palmiers.clear();
}
function placeRue() { rue.setRoute(NO_RUE || !realOn ? null : real === defaultReal ? CORSE_RUE : vie, route, terrain, [...sights.pass.map(p => sights.signAt(p)), ...(towns.list || []).map(b => b.s)]); }
// 2026-12-29 : balises blanches seulement sur les routes nationales, cherchées et gardées de la même façon. Une réponse tardive
// pose les balises sans toucher au reste, même en roulant.
const NO_NAT = NO_REGION || new URLSearchParams(location.search).has('nonat');
let nat = null; const natJobs = new Map();
async function natFor(pts, ms, essai = 0) {
  if (NO_NAT || !pts || pts.length < 2) return null;
  const k = 'nat|' + regKey(pts).slice(LANG.length), old = await regionGet(k), keep = old && old.v <= NAT_V ? old : null;   // v 1 : balises seules, sert en attendant les largeurs
  if (keep && keep.v === NAT_V && (keep.ok || (!essai && Date.now() - keep.at < 3600e3))) return keep;
  if (navigator.onLine === false) return keep;
  let job = natJobs.get(k);
  if (!job) {
    job = fetchNationales(pts, { log: (m) => jlog('NATIONALES', m) }).then(async (r) => {
      if (r && !(keep && !r.ok)) { r.at = Date.now(); await regionPut(k, r); jlog('NATIONALES', `${r.N?.length ?? '?'} tronçons de route nationale, ${r.L?.length ?? '?'} largeurs${r.ok ? '' : ' (incomplet)'}`); return r; }
      return keep;
    }).catch(e => { jlog('NATIONALES', 'échec : ' + (e?.message || e)); return keep; }).finally(() => natJobs.delete(k));
    natJobs.set(k, job);
    job.then(r => { if (!r?.ok && essai < 3) setTimeout(() => { if (regPts === pts) natFor(pts, 0, essai + 1); }, 90e3 * (essai + 1)); });
    job.then(r => { if (r && regPts === pts && r !== nat && real !== defaultReal) { nat = r; if (!(aspectChange() && recharger())) placeNat(); } });
  }
  return Promise.race([job, new Promise(res => setTimeout(() => res(keep), ms))]);
}
const NO_LARGE = new URLSearchParams(location.search).has('nolargeurs');   // essais : sans les largeurs réelles
const NO_MONT = new URLSearchParams(location.search).has('nomont');   // essais : routes de montagne larges et peintes, comme avant
const natData = () => NO_NAT ? null : real && real === defaultReal ? CORSE_NAT : nat;
const monter = (r) => NO_MONT ? r : petitesRoutes(r, surNationale(natData(), r), NO_LARGE ? null : largeursRoute(natData(), r));
// largeurs reçues après l'ouverture : la route est-elle à refaire ? (petites routes devenues belles ou l'inverse, ou largeur différente)
function aspectChange() {
  const r = monter({ ...route, surfW: Float32Array.from(route.surfW), mont: null }); for (let i = 0; i < r.n; i++) if (!!r.mont?.[i] !== !!route.mont?.[i] || Math.abs(r.surfW[i] - route.surfW[i]) > 0.3) return true;
  return false;
}
function placeNat() { route.nat = surNationale(natData(), route); road.balises(); }
// points d'eau du parcours chargé, pour la grande carte
function eauxCarte() { const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; return rue.eaux.map(o => ({ k: o.k, la: route.lat0 - o.z / 110540, lo: route.lon0 + o.x / kx })); }
// cours d'eau et ponts du parcours chargé, pour la grande carte
function eauCarte() {
  if (!rivers.on) return null; const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, lines = rivers.map.lines;
  return { lignes: lines.map(l => ({ w: l.w, name: l.name, p: l.p.map(([x, z]) => [route.lat0 - z / 110540, route.lon0 + x / kx]) })), ponts: bridges.carte(lines) };
}
// tout le décor refait, au menu ; rend faux en roulant
function recharger() {
  if (running || $('menu').hidden) return false;
  const km = $('startkm').value, S = route.serie; loadRoute(curGpx); route.serie = S; $('startkm').value = km; return true;   // sans S : parcours en tronçons oublié, pas d'enchaînement
}
const regKey = (p) => LANG + [p[0], p[p.length >> 1], p[p.length - 1]].map(q => (+q[0]).toFixed(4) + ',' + (+q[1]).toFixed(4)).join('|') + '|' + p.length;
const regJobs = new Map();
// rend vite : le décor gardé sur l'appareil, sinon la réponse en ligne si elle arrive en moins de « ms » ; après, il s'ajoute tout seul
async function regionFor(pts, ms) {
  if (NO_REGION || !pts || pts.length < 2) return null;
  const k = regKey(pts), old = await regionGet(k), keep = old && old.v === regionV(pts) ? old : null;
  if (keep && (keep.ok || Date.now() - keep.at < 6 * 3600e3)) return keep;
  if (navigator.onLine === false) return keep;
  let part = null, job = regJobs.get(k);
  if (!job) {
    job = fetchRegion(pts, { lang: LANG, log: (m) => jlog('REGION', m), part: (r) => { part = r; regionLate(pts, r); } }).then(async (r) => {
      if (r && !(keep && !r.ok)) { r.at = Date.now(); await regionPut(k, r); jlog('REGION', `${r.sights.length} lieux, ${r.ch.length} églises, ${r.co ? 'rivage' : 'pas de rivage'}${r.ok ? '' : ' (incomplet)'}`); return r; }
      return keep;
    }).catch(e => { jlog('REGION', 'échec : ' + (e?.message || e)); return keep; }).finally(() => regJobs.delete(k));
    regJobs.set(k, job); job.then(r => regionLate(pts, r));
  }
  return Promise.race([job, new Promise(res => setTimeout(() => res(part || keep), ms))]);
}
// réponse arrivée après l'ouverture : tout le décor si l'on est au menu ; en roulant, seulement les lieux (sans à-coup)
function regionLate(pts, r) {
  if (!r || regPts !== pts || r === region || real === defaultReal) return;
  region = r;
  if (!recharger()) { placeSights(); drawProfile(true); }
}
// roches des calanques autour de la caméra 
function calanquesNear(budget) { return calanques.update(camera.position.x, camera.position.z, { far: Math.min(3200, q.far * 0.5), shadows: q.shadows, budget }) || 0; }
// forts militaires (Patrick, 2026-12-30), cherchés et gardés de la même façon, à part ; une réponse tardive s'ajoute aussi en roulant
const NO_FORT = new URLSearchParams(location.search).has('noforts');
let fortsD = null; const fortJobs = new Map();
async function fortsFor(pts, ms, essai = 0) {
  if (NO_FORT || NO_REGION || !pts || pts.length < 2) return null;
  const k = 'forts|' + regKey(pts).slice(LANG.length), old = await regionGet(k), keep = old && old.v === FORT_V ? old : null;
  if (keep && (keep.ok || (!essai && Date.now() - keep.at < 3600e3))) return keep;
  if (navigator.onLine === false) return keep;
  let job = fortJobs.get(k);
  if (!job) {
    job = fetchForts(pts, { log: (m) => jlog('FORTS', m) }).then(async (r) => {
      if (r && !(keep && !r.ok)) { r.at = Date.now(); await regionPut(k, r); jlog('FORTS', `${r.F.length} forts autour${r.ok ? '' : ' (incomplet)'}`); return r; }
      return keep;
    }).catch(e => { jlog('FORTS', 'échec : ' + (e?.message || e)); return keep; }).finally(() => fortJobs.delete(k));
    fortJobs.set(k, job);
    job.then(r => { if (!r?.ok && essai < 3) setTimeout(() => { if (regPts === pts) fortsFor(pts, 0, essai + 1); }, 90e3 * (essai + 1)); });
    job.then(r => { if (r && regPts === pts && r !== fortsD && real !== defaultReal) { fortsD = r; if (!recharger()) { placeForts(); placeSights(); drawProfile(true); } } });
  }
  return Promise.race([job, new Promise(res => setTimeout(() => res(keep), ms))]);
}
function placeForts() { forts.setRoute(NO_FORT || !realOn ? null : real === defaultReal ? CORSE_FORTS : fortsD, route, terrain, real); }
function placeSights() {
  let L = !realOn ? null : real === defaultReal ? CORSE_SIGHTS : region?.sights;
  if (calanques.on) L = (L || []).filter(s => !/calan\S* .*piana/i.test(s.n || '')).concat(PIANA_SIGHT);
  if (forts.list.length) L = forts.sansDouble(L || []).concat(forts.lieux(L || []));
  sights.setRoute(L, route, terrain, q.shadows); if (trottoirs.route === route) trottoirsReperes();
  const base = route.places.filter(p => p.typ !== 4), nn = (x) => x.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
  route.places = base.concat(sights.pass.filter(p => !base.some(b => Math.abs(b.s - p.s) < 1500 && nn(b.name) === nn(p.name))).map(p => ({ s: p.s, name: p.name, imp: p.sc >= 80 ? 1 : p.sc >= 58 ? 1.5 : 4, typ: 4, x: p.x, z: p.z }))).sort((a, b) => a.s - b.s);
}
function loadRoute(gpx) {
  curGpx = gpx;
  const W = NO_WATER ? null : real && real === defaultReal ? CORSE_WATER : eau;
  route = buildRoute(W ? { ...gpx, ponts: W } : gpx); monter(route); setOrigin(route.lat0, route.lon0); applySeason();
  realOn = !!(real && real.bind(route));
  orthoOn = !!(realOn && ortho && ortho.matches(route));
  if (real) real.shift = realOn ? groundShift(route) : null;   // le terrain suit la route corrigée
  terrain = new Terrain(route, realOn ? real : null, !realOn || OLD_COAST ? null : real === defaultReal ? new Coast(CORSE_COAST, route) : region?.co ? new Coast(region.co, route, (x, z) => real.sample(x, z, false)) : null);
  calanques.setRoute(route, realOn ? terrain : null);
  $('realnote').textContent = realOn
    ? t(real.coverage > 0.9 ? 'Décor réel : relief IGN, photo aérienne, forêts et bâtiments autour du parcours.' : 'Décor réel partiel : ce parcours sort en partie de la zone téléchargée ; le relief y est moins précis.')
    : t(real ? 'Ce parcours est hors de la zone téléchargée : décor généré (relief inventé).' : 'Décor généré (relief inventé).');
  { const list = !realOn ? null : real === defaultReal ? (corseRoads ||= decodeRoads(CORSE_ROADS)) : packRoads;
    sideRoads.setRoute(list, route, terrain);
    rails.setRoute(!realOn ? null : real === defaultReal ? (corseRails ||= decodeRoads(CORSE_RAILS)) : packRails, route, terrain); }
  rivers.setRoute(realOn ? W : null, route, terrain, sideRoads); sideRoads.nodes.clear(); bridges.setRoute(route, terrain);
  if (road) for (const g of road.chunks.values()) scene.remove(g);
  sideRoads.colAt = bankColor; sideRoads.groundMat = terrainMat;
  road = new Road(route, scene, { terrain, ground: (x, z) => sideRoads.ground(x, z), clear: (x, z) => sideRoads.clearance(x, z), colAt: bankColor, groundMat: terrainMat }); placeNat();
  { const lm = !realOn ? null : real === defaultReal ? CORSE_LANDMARKS : packLandmarks?.length ? packLandmarks : region?.tw || packLandmarks;
    placeForts();
    setBuildingMask([...forts.masque(), ...landmarks.maskFor(lm, route), ...churches.maskFor(!realOn ? null : real === defaultReal ? CORSE_CHURCHES : region?.ch, route, terrain), ...sights.maskFor(forts.sansDouble(!realOn ? null : real === defaultReal ? CORSE_SIGHTS : region?.sights), route)]); churches.build(terrain, q.shadows); landmarks.build(lm, route, terrain, q.shadows); }
  { const lakes = realOn && real !== defaultReal ? lakesFor(packLakes, route) : [];
    if (lakeGroup) { scene.remove(lakeGroup); lakeGroup.traverse(o => o.geometry?.dispose()); }
    lakeGroup = lakeMeshes(lakes, water); scene.add(lakeGroup); boats.setLakes(lakes); birds.clear(); }
  route.places = placesOnRoute(packPlaces && real !== defaultReal ? packPlaces : CORSE_PLACES); placeSights();
  trottoirs.setRoute(route, terrain, realOn && !NO_TROTTOIR, road);
  lamps.setRoute(route, terrain); banners.setRoute(route, terrain); peinture.setRoute(route); towns.setRoute(route, terrain); placeRue(); boars.towns = towns.towns; kmPosts.setRoute(route, terrain); trottoirsReperes(); nomades.setRoute(route, terrain, towns.towns); palmiers.setRoute(route, terrain, trottoirs, lamps); passants.setRoute(route, terrain); feu.setRoute(estNA(), route, terrain); drawTurns(); curTown = null; rideClock0 = null; daylight.lastEnv = null;
  for (const t of tiles.values()) disposeTile(t); tiles.clear(); chantier = null;
  for (const t of farTiles.values()) disposeTile(t); farTiles.clear();
  cover.clear();
  $('rname').textContent = route.name;
  $('rstats').textContent = t('{km} km · {up} m de dénivelé positif · altitude max {max} m', { km: fmt(route.length / 1000, 1), up: fmt(route.up), max: fmt(route.maxE) });
  $('startkm').max = Math.floor(route.length / 1000);
  drawProfile(true); drawMap(true); restorePos();
  chercherFuseau(); todNote(); if ($('wx').value === 'live') liveWeather();
}

// ---------- tableau de bord ----------
const prof = $('profile'), pctx = prof.getContext('2d'), mapc = $('map'), mctx = mapc.getContext('2d');
let profCache = null, mapCache = null;
const gradeColor = (g) => g < -0.02 ? '#6fa8c9' : g < 0.03 ? '#7cc06b' : g < 0.06 ? '#e8c547' : g < 0.09 ? '#ee8a35' : '#d94436';
// lieux traversés : [lat, lon, nom, importance 1..6, type 0 lieu / 1 col / 2 cap / 3 sommet] → position le long du parcours
const OLD_PLACES = new URLSearchParams(location.search).has('oldplaces');   // essais : un seul passage par lieu (avant 11.26)
function placesOnRoute(list) {
  if (!list || !list.length) return [];
  const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, kz = 110540, out = [];
  const stp = Math.max(1, Math.round(20 / route.step));
  for (const [lat, lon, name, imp, typ] of list) {
    const x = (lon - route.lon0) * kx, z = -(lat - route.lat0) * kz, lim = typ === 1 ? 250 : typ === 2 ? 700 : 400;
    // 11.26 : un lieu traversé plusieurs fois (aller-retour : Chalet Reynard à la montée ET à la descente) est placé à
    // chaque passage. Avant, seul le point le plus proche comptait : au km 20,6 de la montée, l'appli annonçait
    // « Chalet Reynard dans 6,4 km » (passage de la descente) et rien à la montée.
    const lim2 = lim * lim, gapI = Math.round(1500 / route.step), runs = [];
    let cur = null;
    for (let i = 0; i < route.n; i += stp) {
      const d = (route.x[i] - x) ** 2 + (route.z[i] - z) ** 2;
      if (d > lim2) { cur = null; continue; }
      if (!cur) { const prev = runs[runs.length - 1]; cur = prev && i - prev.last < gapI ? prev : { b: Infinity, bi: i }; if (cur !== prev) runs.push(cur); }
      cur.last = i; if (d < cur.b) { cur.b = d; cur.bi = i; }
    }
    if (OLD_PLACES && runs.length > 1) runs.splice(0, runs.length, runs.reduce((a, r) => r.b < a.b ? r : a));
    for (const r of runs) out.push({ s: r.bi * route.step, name: String(name).slice(0, 40), imp: imp || 6, typ: typ | 0 });
  }
  // 11.30 (Patrick, Ventoux km 20,6 : « Chalet Reynard dans 6,4 km » avant le sommet) : le sommet d'une montée
  // de 300 m et plus est annoncé et marqué sur le profil, s'il n'a pas déjà un nom (col, sommet) tout près.
  if (!OLD_PLACES) for (const c of findClimbs(route)) {
    if (c.b > route.length - 100 || out.some(p => (p.typ === 1 || p.typ === 3) && Math.abs(p.s - c.b) < 500)) continue;
    out.push({ s: c.b, name: t('Sommet') + ' (' + Math.round(c.top) + ' m)', imp: 3, typ: 3, auto: true });
  }
  return out.sort((a, b) => a.s - b.s);
}
const placeLabel = (p) => (p.typ === 1 || p.auto ? '▲ ' : p.typ === 4 ? '★ ' : '') + p.name;
let profDrag = null, profFriend = null;   // position visée en glissant le doigt / la souris sur le profil (m)
// 13.69 (Patrick) : le curseur lâché ne déplace plus le cycliste, il reste posé avec un bouton « Rouler ici ».
// { s, f : copain visé, route, fin : heure où le curseur s'efface tout seul }
let profPick = null;
const PICK_MS = 20000, pickBox = $('profIci');
function pickSuit() {   // curseur posé : suit le copain visé, disparaît s'il n'a plus de sens
  const k = profPick; if (!k) return;
  if (!running || tvMode || k.route !== route || performance.now() > k.fin) { profPick = null; return; }
  if (k.f && ![...group.peers.values()].includes(k.f)) k.f = null;   // copain parti : reste l'endroit
  if (k.f) k.s = Math.max(0, Math.min(route.length - 1, k.f.shown - 12));
}
function pickPlace() {   // bouton dans le graphique, à côté du curseur (à gauche quand la place manque à droite)
  const k = profDrag == null ? profPick : null;
  if (pickBox.hidden !== !k) pickBox.hidden = !k;
  if (!k) return;
  const txt = t(k.f ? 'Le rejoindre' : 'Rouler ici'); if ($('profGo').textContent !== txt) $('profGo').textContent = txt;
  const w = pickBox.offsetWidth, W = prof.clientWidth, x = k.s / route.length * W, g = 7;
  pickBox.style.left = prof.offsetLeft + Math.max(0, x + g + w <= W ? x + g : x - g - w) + 'px';
  pickBox.style.top = prof.offsetTop + PROF_BAND + 'px';
}
const PROF_BAND = 20;   // hauteur de la bande (px), comprise dans la hauteur de #profile (index.html)
function drawProfile(rebuild) {
  // bande réservée aux étiquettes au-dessus du relief : elles ne cachent plus ni la position ni les noms de lieux (Patrick, 11.93)
  const band = Math.round(PROF_BAND * devicePixelRatio);
  const W = Math.round(prof.clientWidth * devicePixelRatio), H = Math.round(prof.clientHeight * devicePixelRatio) - band;
  if (!W || H <= 0 || !route) return;
  pickSuit(); pickPlace();
  const vise = profDrag ?? profPick?.s ?? null, viseF = profDrag != null ? profFriend : profPick?.f;
  // (le cache garde le parcours dessiné : changé pendant que le profil était caché, il faut le refaire)
  if (rebuild || !profCache || profCache.width !== W || profCache.height !== H || profCache.route !== route) {
    prof.width = W; prof.height = H + band;
    profCache = document.createElement('canvas'); profCache.width = W; profCache.height = H; profCache.route = route;
    const c = profCache.getContext('2d'), pad = 6 * devicePixelRatio, span = route.maxE - route.minE || 1;
    const X = (i) => i / (route.n - 1) * W, Y = (e) => H - pad - (e - route.minE) / span * (H - 2 * pad);
    const stepI = Math.max(1, Math.floor(route.n / W));
    for (let i = 0; i < route.n - stepI; i += stepI) {
      c.fillStyle = gradeColor(route.grade[i]);
      c.fillRect(X(i), Y(route.e[i]), Math.max(1, X(i + stepI) - X(i)) + 0.5, H);
    }
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2 * devicePixelRatio; c.beginPath();
    for (let i = 0; i < route.n; i += stepI) i ? c.lineTo(X(i), Y(route.e[i])) : c.moveTo(X(i), Y(route.e[i]));
    c.stroke();
    // repères kilométriques
    const dpr = devicePixelRatio, km = route.length / 1000;
    let step = 1; for (const st of [1, 2, 5, 10, 20, 25, 50, 100]) { step = st; if (W / (km / st) >= 70 * dpr) break; }
    c.font = `${11 * dpr}px system-ui,sans-serif`; c.textBaseline = 'top';
    for (let k = step; k < km - step * 0.3; k += step) {
      const x = k / km * W;
      c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x, 0, Math.max(1, dpr * 0.8), H);
      c.fillStyle = 'rgba(255,255,255,.9)'; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 3 * dpr;
      c.fillText(K0() ? fmt(k + K0(), 1) : String(k), x + 3 * dpr, 3 * dpr); c.shadowBlur = 0;
    }
    // eau potable le long du parcours (12.77) : gouttes posées sur le relief, jamais serrées
    { let last = -1e9; for (const p of rue.pass) { if (p.k !== 2) continue; const x = p.s / route.length * W; if (x - last < 11 * dpr) continue; last = x; const y = Math.max(9 * dpr, Y(route.e[Math.min(route.n - 1, Math.round(p.s / route.step))]) - 7 * dpr); c.fillStyle = '#fff'; dessinGoutte(c, x, y, 4.2 * dpr); c.fillStyle = '#1b7fd6'; dessinGoutte(c, x, y, 3 * dpr); } }
    // noms des lieux : les plus importants d'abord, sans chevauchement (2 lignes)
    if (route.places?.length && H >= 40 * dpr) {
      const fs = (H >= 70 * dpr ? 11 : 10) * dpr, rows = H >= 70 * dpr ? [H - 4 * dpr, H - 4 * dpr - fs * 1.25] : [H - 4 * dpr];
      c.font = `600 ${fs}px system-ui,sans-serif`; c.textBaseline = 'bottom';
      const taken = rows.map(() => []), order = route.places.slice().sort((a, b) => (a.typ === 1 ? a.imp - 1.5 : a.imp) - (b.typ === 1 ? b.imp - 1.5 : b.imp));
      for (const p of order) {
        const x = p.s / route.length * W, txt = placeLabel(p), w = c.measureText(txt).width;
        const x0 = Math.min(W - w - 2 * dpr, Math.max(2 * dpr, x - w / 2)), x1 = x0 + w;
        const r = taken.findIndex(t => t.every(([a, b]) => x1 + 8 * dpr < a || x0 > b + 8 * dpr));
        if (r < 0) continue;
        taken[r].push([x0, x1]);
        const i = Math.min(route.n - 1, Math.round(p.s / route.step)), yl = Y(route.e[i]);
        c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x - 0.5 * dpr, yl, dpr, Math.max(0, rows[r] - fs - yl));
        c.beginPath(); c.arc(x, yl, 2.2 * dpr, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(10,18,22,.6)'; c.fillRect(x0 - 3 * dpr, rows[r] - fs - 1 * dpr, w + 6 * dpr, fs + 3 * dpr);
        c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 2 * dpr; c.fillStyle = p.typ === 1 ? '#ffe08a' : '#fff';
        c.fillText(txt, x0, rows[r]); c.shadowBlur = 0;
      }
    }
  }
  pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, W, H + band);
  pctx.setTransform(1, 0, 0, 1, 0, band); pctx.drawImage(profCache, 0, 0);
  const x = bike.s / route.length * W;
  pctx.fillStyle = 'rgba(8,14,20,.45)'; pctx.fillRect(0, 0, x, H);
  pctx.fillStyle = '#fff'; pctx.fillRect(x - devicePixelRatio, 0, 2 * devicePixelRatio, H);
  // étiquette « km actuel » + D+ fait au-dessus du curseur (Patrick : voir le dénivelé positif au fur et à mesure), point sur le relief
  const dpr = devicePixelRatio, txt = `km ${fmt(K0() + bike.s / 1000, 1)} · ${dplusProf(bike.s)}`;
  {
    const pad = 6 * dpr, e = route.e[Math.min(route.n - 1, Math.round(bike.s / route.step))];
    const py = H - pad - (e - route.minE) / (route.maxE - route.minE || 1) * (H - 2 * pad), px = Math.min(W - 5 * dpr, Math.max(5 * dpr, x));
    pctx.fillStyle = '#f4d35e'; pctx.strokeStyle = '#0c1418'; pctx.lineWidth = 1.5 * dpr;
    pctx.beginPath(); pctx.arc(px, py, 4 * dpr, 0, Math.PI * 2); pctx.fill(); pctx.stroke();
  }
  if (vise == null) {
    pctx.font = `600 ${12 * dpr}px system-ui,sans-serif`; pctx.textBaseline = 'middle';
    const tw = pctx.measureText(txt).width + 10 * dpr, tx = Math.min(W - tw, Math.max(0, x - tw / 2)), px = Math.min(W - 4 * dpr, Math.max(4 * dpr, x));
    pctx.fillStyle = '#f4d35e'; pctx.fillRect(tx, -band, tw, 16 * dpr);
    pctx.beginPath(); pctx.moveTo(px - 4 * dpr, 16 * dpr - band); pctx.lineTo(px + 4 * dpr, 16 * dpr - band); pctx.lineTo(px, 0); pctx.fill();
    pctx.fillStyle = '#0c1418'; pctx.fillText(txt, tx + 5 * dpr, 8.5 * dpr - band);
  }
  if (group.active && group.peers.size) {   // copains du groupe : pastille couleur maillot + pseudo
    pctx.font = `700 ${11 * dpr}px system-ui,sans-serif`; pctx.textBaseline = 'top';
    const pad = 6 * dpr, span = route.maxE - route.minE || 1, used = [];
    const myR = routeTag();
    for (const p of group.peers.values()) {
      if (p.r && myR && p.r !== myR) continue;   // autre parcours : pas sur ce profil
      const s = Math.max(0, Math.min(route.length, plie(p.shown, true))), gx = s / route.length * W;
      const e = route.e[Math.min(route.n - 1, Math.round(s / route.step))], gy = H - pad - (e - route.minE) / span * (H - 2 * pad);
      const col = (JERSEYS[p.jersey] || JERSEYS[0]).main;
      pctx.fillStyle = col; pctx.strokeStyle = '#fff'; pctx.lineWidth = 1.5 * dpr;
      pctx.beginPath(); pctx.arc(gx, gy, 4.5 * dpr, 0, Math.PI * 2); pctx.fill(); pctx.stroke();
      const df = p.pays ? 16 * dpr : 0, w = pctx.measureText(p.name).width + 8 * dpr + df; let y = 22 * dpr;   // df : place du drapeau
      const x0 = Math.min(W - w, Math.max(0, gx - w / 2));
      while (used.some(([a, b, yy]) => yy === y && !(x0 + w < a || x0 > b))) y += 15 * dpr;
      used.push([x0, x0 + w, y]);
      pctx.fillStyle = 'rgba(10,18,22,.8)'; pctx.fillRect(x0, y, w, 14 * dpr);
      pctx.fillStyle = col; pctx.fillRect(x0, y, 3 * dpr, 14 * dpr);
      if (df) dessineDrapeau(pctx, p.pays, x0 + 5 * dpr, y + 2.5 * dpr, 9 * dpr);
      pctx.fillStyle = '#fff'; pctx.fillText(p.name, x0 + 5 * dpr + df, y + 1.5 * dpr);
    }
  }
  if (fan.r && fan.ici != null && running) {   // fantôme du meilleur chrono
    const s = Math.max(0, Math.min(route.length, fan.ici)), gx = s / route.length * W, pad = 6 * dpr, span = route.maxE - route.minE || 1;
    const gy = H - pad - (route.e[Math.min(route.n - 1, Math.round(s / route.step))] - route.minE) / span * (H - 2 * pad);
    pctx.fillStyle = '#8fe3ff'; pctx.strokeStyle = '#0c1418'; pctx.lineWidth = 1.5 * dpr;
    pctx.beginPath(); pctx.arc(gx, gy, 4.5 * dpr, 0, Math.PI * 2); pctx.fill(); pctx.stroke();
  }
  if (repVu()) {   // cycliste repère
    const s = Math.max(0, Math.min(route.length, rep.r.s)), gx = s / route.length * W, pad = 6 * dpr, span = route.maxE - route.minE || 1;
    const gy = H - pad - (route.e[Math.min(route.n - 1, Math.round(s / route.step))] - route.minE) / span * (H - 2 * pad);
    pctx.fillStyle = REP.COULEUR; pctx.strokeStyle = '#0c1418'; pctx.lineWidth = 1.5 * dpr;
    pctx.beginPath(); pctx.arc(gx, gy, 4.5 * dpr, 0, Math.PI * 2); pctx.fill(); pctx.stroke();
  }
  if (vise != null) {   // curseur que l'on déplace, ou posé en attendant « Rouler ici »
    const dx = vise / route.length * W, near = nearestPlace(vise, 1500);
    const lab = viseF ? t('Rejoindre {n}', { n: viseF.name }) : `km ${fmt(K0() + vise / 1000, 1)} · ${dplusProf(vise)}` + (near ? ' · ' + placeLabel(near) : '');
    pctx.fillStyle = '#5fb4ff'; pctx.fillRect(dx - 1.5 * dpr, 0, 3 * dpr, H);
    pctx.font = `700 ${13 * dpr}px system-ui,sans-serif`; pctx.textBaseline = 'top';
    const w2 = pctx.measureText(lab).width + 12 * dpr, x2 = Math.min(W - w2, Math.max(0, dx - w2 / 2));
    pctx.fillStyle = 'rgba(20,90,170,.95)'; pctx.fillRect(x2, -band, w2, 18 * dpr);
    pctx.fillStyle = '#fff'; pctx.fillText(lab, x2 + 6 * dpr, 3 * dpr - band);
  }
}
function pickFin() { if (profPick) { profPick = null; drawProfile(false); drawMap(false); } }
function nearestPlace(s, maxD) { let b = null; for (const p of route.places || []) if (Math.abs(p.s - s) < maxD && (!b || Math.abs(p.s - s) < Math.abs(b.s - s))) b = p; return b; }
// carrefours : annonce du prochain changement de direction
const SHOW_TURNS = new URLSearchParams(location.search).has('turns');
function turnHint() {
  const box = $('turn');
  // Patrick (10.74) : on ne choisit pas sa route, les annonces de direction sont inutiles → bandeau toujours caché (?turns pour le revoir)
  if (!SHOW_TURNS) { box.hidden = true; return; }
  // demi-tour (aller-retour) : petit rond-point
  const ut = (route.turns || []).find(u => u.s1 > bike.s - 5 && u.s - bike.s < 300);
  if (ut) {
    const d = Math.max(0, ut.s - bike.s);
    $('turnArr').textContent = '⟲'; $('turnTxt').textContent = t('Rond-point : demi-tour');
    $('turnDist').textContent = d < 15 ? t('maintenant') : t('dans {d} m', { d: Math.round(d / 10) * 10 });
    box.hidden = false; box.classList.toggle('now', d < 60); return;
  }
  if ((route.turns || []).some(u => bike.s > u.s1 && bike.s < u.s1 + 120)) { box.hidden = true; return; }
  const e = sideRoads.nextEvent(bike.s, 400);
  if (!e) { box.hidden = true; return; }
  const a = Math.abs(e.dh), left = e.dh > 0;
  let arrow, txt;
  if (e.type === 'ring') {
    arrow = '⟲';
    txt = a < 0.6 ? t('Rond-point : {n}e sortie, tout droit', { n: e.exitN }) : a > 2.6 ? t('Rond-point : {n}e sortie, demi-tour', { n: e.exitN }) : t(left ? 'Rond-point : {n}e sortie, à gauche' : 'Rond-point : {n}e sortie, à droite', { n: e.exitN });
    if (e.exitN === 1) txt = txt.replace('1e', t('1re'));
  } else if (a < 0.8) { arrow = left ? '↖' : '↗'; txt = t(left ? 'Légèrement à gauche' : 'Légèrement à droite'); }
  else if (a > 2.4) { arrow = left ? '↶' : '↷'; txt = t(left ? 'Virage serré à gauche' : 'Virage serré à droite'); }
  else { arrow = left ? '↰' : '↱'; txt = t(left ? 'À gauche' : 'À droite'); }
  const d = Math.max(0, e.s - bike.s);
  $('turnArr').textContent = arrow; $('turnTxt').textContent = txt;
  $('turnDist').textContent = d < 15 ? t('maintenant') : t('dans {d} m', { d: Math.round(d / 10) * 10 });
  box.hidden = false; box.classList.toggle('now', d < 60);
  box.style.top = !$('wk').hidden && innerWidth > 1100 ? '175px' : '';
}
function nextPlace(s) { for (const p of route.places || []) if (p.s > s + 50 && p.imp <= 4) return p; return null; }
// glisser ou toucher le profil pour viser un endroit du parcours (souris, doigt), puis « Rouler ici » pour y aller
{
  let down = null;
  const sAt = (e) => { const r = prof.getBoundingClientRect(); return Math.max(0, Math.min(route.length - 1, (e.clientX - r.left) / r.width * route.length)); };
  prof.addEventListener('pointerdown', (e) => { if (!running || tvMode || !e.isPrimary) return; down = true; profDrag = snap(sAt(e)); prof.setPointerCapture(e.pointerId); drawProfile(false); e.preventDefault(); });
  const snap = (s) => { if (!group.active) return s; const tol = route.length * 0.015; let b = null; for (const p of group.peers.values()) if (!(p.r && p.r !== routeTag()) && Math.abs(p.shown - s) < tol && (!b || Math.abs(p.shown - s) < Math.abs(b.shown - s))) b = p; profFriend = b; return b ? Math.max(0, b.shown - 12) : s; };
  prof.addEventListener('pointermove', (e) => { if (down && e.isPrimary) { profDrag = snap(sAt(e)); drawProfile(false); } });
  const end = (e, cancel) => {
    if (!down || !e.isPrimary) return;
    const s = profDrag, f = profFriend; down = null; profDrag = null; profFriend = null;
    if (!cancel && (race || raids?.en)) toast(t('Pas de saut pendant une course'), 3);
    else if (!cancel) profPick = { s, f, route, fin: performance.now() + PICK_MS };
    drawProfile(false); drawMap(false);
  };
  prof.addEventListener('pointerup', (e) => end(e, false));
  prof.addEventListener('pointercancel', (e) => end(e, true));
  prof.addEventListener('lostpointercapture', (e) => end(e, true));   // doigt perdu par le système : le curseur bleu ne reste pas affiché
  $('profGo').addEventListener('click', () => { pickSuit(); const k = profPick; pickFin(); if (k) jumpTo(k.s, k.f); });
  $('profNon').addEventListener('click', () => pickFin());
}
// saut en cours : un second glissement pendant « Préparation du décor » remplace le premier. Avant la 12.04, il prenait la pause
// du chargement pour celle du cycliste : la sortie restait figée, sans rien afficher (Patrick : « le curseur du graph est bloqué »)
let jump = null;
async function jumpTo(s, friend) {
  pickFin();
  if (race || raids?.en) { toast(t('Pas de saut pendant une course'), 3); return; }
  if (!running || Math.abs(s - bike.s) < 20) return;
  sommetFerme();
  const j = jump = { was: jump ? jump.was : paused }; paused = true;
  try {
  { const d = sampleAt(route, s).up - sampleAt(route, bike.s).up; startUp += d; upSaute += d; }   // D+ : on garde ce qui a été grimpé
  fanFin(); rec.jump(s - bike.s); bike.s = s; bike.v = Math.min(bike.v, 8); finished = false; fanDepart(); repDepart();
  const st = sampleAt(route, s);
  placeRider(st); placeCamera(0, true); road.update(bike.s, q.radius + 300, 600);
  $('loadbar').style.width = '0%'; $('loading').hidden = false;
  const tj = performance.now();
  for (let k = 0; k < 600; k++) {
    bornAt = -100; setAhead();
    const r = updateTiles(st.x, st.z, 40), rc = (cover.update(terrain, st.x, st.z, q.cover, q.coverD, 12) || 0) + calanquesNear(25);
    r.pending += rc; r.total += rc;
    $('loadbar').style.width = Math.round(100 * (1 - r.pending / r.total)) + '%';
    if (startReady(r, rc, tj)) break;
    await new Promise(requestAnimationFrame);
    if (jump !== j) return;
  }
  boars.reset(bike.s); nomades.reset(bike.s); savePos(true);
  } finally { if (jump === j) { $('loading').hidden = true; paused = j.was; jump = null; } }
  const p = nearestPlace(s, 1500);
  toast(friend ? t('Vous êtes avec {n}', { n: friend.name }) : t('Vous êtes au km {k}', { k: fmt(K0() + s / 1000, 1) }) + (p ? ' · ' + placeLabel(p) : ''), 3);
}
// ---------- mémoire de la dernière position ----------
const posKey = () => 'simvelo:pos:' + route.name + ':' + longBase();
let lastSave = 0, visite = false, visiteT = null;   // visite : voir visiteReelle
function savePos(force) {
  if (route.ar || (visite && force !== 'oui')) return;   // redescente : la place sur le parcours n'a plus de sens   // visite : la place de la vraie sortie reste mémorisée
  const now = performance.now(); if (!force && now - lastSave < 5000) return; lastSave = now;
  try { localStorage.setItem(posKey(), Math.round(bike.s) + ';' + Math.round(upSaute)); if (route.serie && bike.s >= lireM(repKey())) localStorage.removeItem(repKey()); } catch (e) {}
}
// Tronçon refait depuis un endroit plus tôt (tronçon choisi dans la liste, ou enchaîné depuis le précédent) : l'endroit où l'on
// s'était arrêté reste proposé dans la liste des tronçons, jusqu'à ce qu'on le dépasse.
const repKey = () => posKey().replace(':pos:', ':repere:');
const lireM = (k) => { try { return parseFloat(localStorage.getItem(k)) || 0; } catch (e) { return 0; } };
function garderRepere(s) {
  if (!route.serie) return;
  const m = Math.max(lireM(posKey()), lireM(repKey()));
  if (m > s + 300 && m < route.length - 300) try { localStorage.setItem(repKey(), String(m)); } catch (e) {}
}
function oublierPos() { try { localStorage.removeItem(posKey()); localStorage.removeItem(repKey()); } catch (e) {} }
function restorePos() {
  let s = 0; try { s = parseFloat(localStorage.getItem(posKey())) || 0; } catch (e) {}
  const el = $('resume');
  if (s > 300 && s < route.length - 300) {
    const k = Math.floor(s / 100) / 10;
    $('startkm').value = k;
  } else $('startkm').value = 0;
  el.hidden = true;
  queueMicrotask(showSessBox);
}
function drawMap(rebuild) {
  // nombre entier de pixels : avec un écran à 2,81 px par point (Samsung), le fond de la mini-carte sortait rayé, gris et
  // décalé du tracé, et il était recalculé à chaque passage
  const S = Math.round(mapc.clientWidth * devicePixelRatio);
  if (!S || !route) return;
  const b = route.bounds, span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) || 1, pad = 10 * devicePixelRatio;
  const P = (x, z) => [pad + (x - b.minX) / span * (S - 2 * pad), pad + (z - b.minZ) / span * (S - 2 * pad)];
  if (rebuild || !mapCache || mapCache.width !== S || mapCache.route !== route) {
    mapc.width = mapc.height = S;
    mapCache = document.createElement("canvas"); mapCache.width = mapCache.height = S; mapCache.route = route;
    const c = mapCache.getContext('2d');
    if (realOn) { c.globalAlpha = 0.9; c.drawImage(real.mapImage(b.minX - pad / (S - 2 * pad) * span, b.minZ - pad / (S - 2 * pad) * span, span * S / (S - 2 * pad), Math.min(S, 360)), 0, 0, S, S); c.globalAlpha = 1; }
    // cours d'eau (12.63) : les rivières, et les ruisseaux quand la carte est assez grande pour eux
    const mpp = span / (S - 2 * pad), kd = devicePixelRatio, serre = mpp * kd > 60; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#5fb4e6';
    for (const l of rivers.map.lines || []) { if (serre && l.w < 9 && !(l.name && l.p.length > 60)) continue; c.lineWidth = Math.max((l.w < 9 ? 0.9 : 1.6) * kd, Math.min(12 * kd, l.w / mpp)); c.beginPath(); l.p.forEach(([x, z], i) => { const [u, v] = P(x, z); i ? c.lineTo(u, v) : c.moveTo(u, v); }); c.stroke(); }
    c.lineCap = 'butt';
    c.strokeStyle = '#f4d35e'; c.lineWidth = 2 * devicePixelRatio; c.lineJoin = 'round'; c.beginPath();
    for (let i = 0; i < route.n; i += 20) { const [u, v] = P(route.x[i], route.z[i]); i ? c.lineTo(u, v) : c.moveTo(u, v); }
    c.stroke();
    // ponts du parcours : trait blanc bordé de noir en travers de l'eau
    for (const b of bridges.list) { if (b.s1 - b.s0 < Math.min(40, mpp * kd * 0.6)) continue; const p = sampleAt(route, (b.s0 + b.s1) / 2), [u, v] = P(p.x, p.z), dx = Math.sin(p.head), dz = Math.cos(p.head), h = Math.max(2.2 * kd, (b.s1 - b.s0) / mpp / 2);
      for (const [w, col] of [[5.5, '#111'], [3.2, '#fff']]) { c.strokeStyle = col; c.lineWidth = w * kd; c.beginPath(); c.moveTo(u - dx * (h + (w > 4 ? kd : 0)), v - dz * (h + (w > 4 ? kd : 0))); c.lineTo(u + dx * (h + (w > 4 ? kd : 0)), v + dz * (h + (w > 4 ? kd : 0))); c.stroke(); } }
    const seen = new Set();   // lieux connus
    for (const p of route.places || []) if (p.typ === 4 && !seen.has(p.name)) { seen.add(p.name); const [u, v] = P(p.x, p.z), k = devicePixelRatio; c.fillStyle = '#fff'; c.strokeStyle = '#6b3f1d'; c.lineWidth = 1.5 * k; c.beginPath(); c.arc(u, v, 2.6 * k, 0, 7); c.fill(); c.stroke(); }
    // eau potable (12.77) : gouttes bleues, sans les serrer
    { const mis = [], k = devicePixelRatio; for (const o of rue.eaux) { if (o.k !== 2) continue; const [u, v] = P(o.x, o.z); if (mis.some(m => Math.hypot(m[0] - u, m[1] - v) < 7 * k)) continue; mis.push([u, v]); c.fillStyle = '#fff'; dessinGoutte(c, u, v, 3.6 * k); c.fillStyle = '#0d5eaf'; dessinGoutte(c, u, v, 2.5 * k); } }
  }
  mctx.clearRect(0, 0, S, S); mctx.drawImage(mapCache, 0, 0);
  const st = sampleAt(route, bike.s), [u, v] = P(st.x, st.z);
  mctx.fillStyle = '#ff4f6d'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 2 * devicePixelRatio;
  mctx.beginPath(); mctx.arc(u, v, 5 * devicePixelRatio, 0, 7); mctx.fill(); mctx.stroke();
  if (profPick && profPick.route === route) {   // endroit visé sur le graphique
    const p = sampleAt(route, profPick.s), [a, b] = P(p.x, p.z);
    mctx.fillStyle = '#5fb4ff'; mctx.beginPath(); mctx.arc(a, b, 5 * devicePixelRatio, 0, 7); mctx.fill(); mctx.stroke();
  }
}
function hms(t) { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t) % 60; return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }
let hudT = 0, startUp = 0;
// 13.17 (un utilisateur parti du tronçon 2 avait déjà 45 km au compteur) : seul ce qui a été roulé compte. upSaute = D+ du parcours
// chargé situé avant l'endroit du départ (ou sauté), à retirer du D+ affiché. Reprise à l'endroit gardé : ce qui y avait été grimpé
// reste compté (Patrick : « reprises comprises ») ; il est gardé avec l'endroit, après le « ; » (rien avant la 13.17 : tout compté).
let upSaute = 0;
const upFait = (st) => Math.max(0, st.up - upSaute);
function upAvant(s) {
  const up = sampleAt(route, s).up; if (race) return up;
  let v = null; try { v = localStorage.getItem(posKey()); } catch (e) {}
  const [p, u] = String(v || '').split(';').map(parseFloat);
  return p > 300 && Math.abs(p - s) < 300 ? u || 0 : up;
}
// 12.44 (Patrick) : vitesse moyenne de la sortie, sans les arrêts ni les pauses, comme un compteur (d en m, t en s)
const moy = { d: 0, t: 0 };
// ---------- coach : conseils d'effort (Patrick, 2026-12-26), règles et phrases dans coach-effort.js ----------
const coachE = new CoachEffort((phrases, o) => coachDire(phrases, o), monteeReste);
function monteeReste() {   // km de montée devant soi : la bosse finit quand 400 m de suite ne montent plus vraiment
  if (!route) return 0; const pas = 100; let fin = bike.s, e = sampleAt(route, bike.s).e;
  for (let s = bike.s + pas; s <= route.length && s - fin <= 400; s += pas) { const e1 = sampleAt(route, s).e; if ((e1 - e) / pas > 0.02) fin = s; e = e1; }
  return (fin - bike.s) / 1000;
}
const ftpDate = () => { const h = ftpHistory(); return h.length ? h[h.length - 1].date : null; };
let coachS = 0;
function coachTick(dt, pente) {
  if (tvMode || (coachS += dt) < 1) return;
  const d = coachS, sc = wk && !wk.done; coachS = 0;
  coachE.tick(d, { p: src.power, reel: realPower(), ftp: ftpEnregistree() ? getFtp() : null, fc: hrm.value || (src === trainer ? trainer.hr : 0), fcMax: fcMax(), cad: src.noCad ? null : src.cadence, g: pente,
    seance: !!sc, test: !!(sc && wk.step.test), course: !!race, ftpDate: coachE.t < 700 ? ftpDate() : null });
}
const fcMax = () => { const v = parseInt($('fcMax').value, 10); return v >= 100 && v <= 230 ? v : null; };
// boutons −/+ : au clavier (puissance), ou en séance ERG (intensité ±2 %) ; cachés avec le home-trainer en sortie libre
let pbKey = '';
function powerBtns() {
  const erg = !!(wk && !wk.done && wk.target() != null), gears = !erg && vgActive(), show = src === kbd || erg || gears, key = show + ':' + erg + ':' + gears;
  if (key === pbKey) return; pbKey = key;
  const [dn, up] = ['down', 'up'].map(a => document.querySelector(`[data-act=${a}]`));
  dn.hidden = up.hidden = !show;
  dn.textContent = erg ? '− 2 %' : gears ? t('Vitesse −') : '− 10 W'; up.textContent = erg ? '+ 2 %' : gears ? t('Vitesse +') : '+ 10 W';
}
const setZoneBar = zoneBar($('zbar'));
// bandeau de données au centre, à la place des compteurs de gauche et de droite (Réglages > Affichage)
let bdoF = null, bdoD = {}; const bdoMoy = new Moyennes();
const bdoActif = () => $('hudStyle').value === 'bandeau';
// texte agrandi dans les réglages d'Android : --te le compense là où la place est comptée (menu du bas, boutons de la sortie, nom du parcours)
const texteAgrandi = () => document.documentElement.style.setProperty('--te', Math.min(1, 100 / ($('sonde').getBoundingClientRect().width || 100)).toFixed(3));
texteAgrandi(); addEventListener('resize', texteAgrandi); addEventListener('visibilitychange', texteAgrandi);
const bdo = new Bandeau($('bdo'), (i) => { if (!tvMode) bdoOuvrir(i); });
const bdoChoix = new Choix($('bdoVue'), $('bdoListe'), (l) => { $('bdoCases').value = l.join(','); $('bdoCases').dispatchEvent(new Event('change')); });
function bdoOuvrir(i) { if (i != null) bdoChoix.place(i); bdoChoix.montrer(running ? bdoD : EXEMPLE, fmt); (bdoF ||= fenetre('bdo', 'bdoListe')).ouvrir(); }
function bdoPlaces() { const l = lirePlaces($('bdoCases').value); bdo.poser(l); bdoChoix.poser(l); bdo.montrer(bdoD, fmt); bdoChoix.montrer(running ? bdoD : EXEMPLE, fmt); }
// mesures du moment ; absente (pas de ceinture, pas de FTP…) = null, affichée « – »
function bdoMesures(m) {
  const s = bike.s, tot = route.totalUp, heure = new Date();
  bdoD = { ...m, ...bdoMoy.lire(rec.pts), sansZones: !$('zoneBar').checked, v: bike.v * 3.6, vm: moy.t ? moy.d / moy.t * 3.6 : 0, kg: Math.max(30, parseFloat($('mass').value) || 75), fait: moy.d / 1000,
    upr: Math.max(0, tot - m.upPos), t: hms(elapsed), h: heure.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: fuseau }), vent: (bike.wind || 0) * 3.6 || 0,
    erg: !!(wk && !wk.done && wk.target() != null), ride: zr.count > 0, rap: vgActive() ? vg.court() : zr.connected && src === trainer ? gear + '/' + GEARS : null };
  if (bdoActif()) bdo.montrer(bdoD, fmt);
  if (running && !$('bdoPanel').hidden) bdoChoix.montrer(bdoD, fmt);
}
$('bdoCases').addEventListener('change', bdoPlaces);
$('bdoOuvrir').addEventListener('click', () => bdoOuvrir());
{ const b = document.createElement('button'); b.id = 'bdoDepart'; b.type = 'button'; b.className = 'dev'; b.textContent = t('Remettre comme au départ'); $('bdoListe').append(b); b.addEventListener('click', () => { $('bdoCases').value = DEPART.join(','); $('bdoCases').dispatchEvent(new Event('change')); }); }
function hudStyleUi() { $('hud').classList.toggle('bdon', bdoActif()); $('bdoReg').hidden = !bdoActif(); applyPanels(); }
$('hudStyle').addEventListener('change', hudStyleUi);
const pwrHist = []; let ftpKnown = null;   // FTP réglée (test ou saisie) ? relu après un changement
const ftpEnregistree = () => ftpKnown ??= (() => { try { return !!localStorage.getItem('simvelo:ftp'); } catch (e) { return false; } })();
function updateHUD(st) {
  powerBtns();
  $('spd').textContent = fmt(bike.v * 3.6, 1);
  $('vmoy').textContent = fmt(moy.t ? moy.d / moy.t * 3.6 : 0, 1);
  let pAff = 0;
  { // puissance affichée : moyenne sur 3 s (comme les autres applis ; certains home-trainers, Zwift Hub/Ride, donnent des valeurs très irrégulières)
    const now = performance.now(), P = pwrHist; P.push([now, src.power || 0]); while (P.length && now - P[0][0] > 3000) P.shift();
    const pAvg = P.reduce((a, x) => a + x[1], 0) / P.length;
    $('pwr').textContent = fmt(pAvg); pAff = pAvg;
    // zone de puissance d'après la FTP (test FTP ou valeur saisie) : Z1 à Z6, couleurs des séances
    const pz = $('pzone'), hasFtp = ftpEnregistree();
    setZoneBar(hasFtp && $('zoneBar').checked && !bdoActif() ? (pAvg < 1 ? 0 : pAvg / getFtp()) : null);
    if (!hasFtp || pAvg < 1) pz.hidden = true;
    else { const ftp = getFtp(), z = zoneOf(pAvg / ftp); pz.hidden = false;
      const zn = t(z.name), sp = zn.indexOf(' ');
      pz.innerHTML = `${zn.slice(0, sp)}<span class="zn">${zn.slice(sp)}</span> · ${Math.round(pAvg / ftp * 100)} %`; pz.style.background = z.color;
      pz.title = t('Zone de puissance (FTP {f} W)', { f: ftp }); } }
  $('grd').textContent = (st.grade >= 0 ? '+' : '') + fmt(st.grade * 100, 1);
  const noCad = !!src.noCad;   // home-trainer sans capteur de cadence
  $('cad').textContent = noCad ? '–' : fmt(src.cadence);
  { const c = noCad ? 0 : src.cadence, el = $('cadv'); el.textContent = noCad ? '–' : fmt(c);
    el.parentElement.style.color = c <= 0 ? '' : c < 60 ? '#ff6b5a' : c < 75 ? '#ffa24a' : c <= 100 ? '#62d26f' : '#5fb4ff'; }
  const bpm = hrm.value || (src === trainer ? trainer.hr : src === remote ? remote.hr : 0);
  $('hrbox').hidden = !bpm; if (bpm) $('hr').textContent = bpm;
  let kmAff = 0, remAff = 0;
  { const S = route.serie, k0 = S ? S.km0 || 0 : 0;   // parcours en tronçons : km du parcours entier
    kmAff = k0 + bike.s / 1000; $('dist').textContent = fmt(moy.d / 1000, 2);   // 13.17 : distance roulée ; la position est sur le graphique
    if (running && src.power > 0) savePos();
    $('rem').textContent = fmt(remAff = Math.max(0, race ? (race.c.d1 - bike.s) / 1000 : S && S.km_total && !route.ar ? S.km_total - k0 - bike.s / 1000 : (route.length - bike.s) / 1000), 1); }
  $('alt').textContent = fmt(st.e);
  // Patrick : D+ total fait sur le parcours (reprises comprises, départ plus loin non compté) / D+ du parcours
  $('dplus').textContent = fmt(upFait(st)); route.totalUp ??= sampleAt(route, route.length).up;
  { const tot = UT(); $('dplusT').textContent = tot == null ? '' : ' / ' + fmt(tot); }
  $('time').textContent = hms(elapsed);
  const a = sampleAt(route, bike.s), b = sampleAt(route, Math.min(route.length, bike.s + 1000));
  const g = (b.e - a.e) / Math.max(1, Math.min(1000, route.length - bike.s));
  bdoMesures({ p: pAff, ftp: ftpKnown ? getFtp() : null, cad: noCad ? null : src.cadence, fc: bpm || null, g: st.grade * 100, g1: g * 100, km: kmAff, rem: remAff, up: upFait(st), upPos: st.up, alt: st.e });
  const np = nextPlace(bike.s);
  $('next').textContent = t('Prochain km : {g} %', { g: (g >= 0 ? '+' : '') + fmt(g * 100, 1) }) + (np ? ' · ' + t('{n} dans {d} km', { n: placeLabel(np), d: fmt((np.s - bike.s) / 1000, 1) }) : '');
  turnHint();
  $('src').textContent = src === remote ? t('Téléphone') : ergEtat() === 'on' ? t('{name} · mode ERG : {w} W', { name: src.label, w: trainer.sentTarget }) : src === trainer ? (vgActive() && !(wk && !wk.done && wk.target() != null) ? t('{name} · pente envoyée {g} %', { name: src.label + ' · ' + vg.label(fmt, t), g: fmt((trainer.sentGrade || 0) * 100, 1) }) : t('{name} · pente envoyée {g} %', { name: src.label, g: fmt((src.grade * trainer.difficulty + (trainer.gearOff || 0)) * 100, 1) }) + (zr.connected ? t(' · vitesse {g}', { g: gear }) : '')) : src === pm ? t('{name} · pédales, sans home-trainer', { name: pm.label }) : t('Clavier (pas de home-trainer)');
  if (src === trainer && pm.live) $('src').append(' · ' + t('puissance des pédales'));
  // rapport des vitesses virtuelles en gras dans la ligne du home-trainer (demande Patrick, à la place de l'encart)
  if (src === trainer && vgActive() && !(wk && !wk.done && wk.target() != null)) {
    const el = $('src'), lab = vg.label(fmt, t), tx = el.textContent, k = tx.indexOf(lab);
    if (k >= 0) { el.textContent = tx.slice(0, k); const b = document.createElement('b'); b.style.cssText = 'font-size:1.25em;color:#fff'; b.textContent = lab; el.append(b, tx.slice(k + lab.length)); }
  }
  { const w = bike.wind || 0; if (Math.abs(w) > 0.8) $('src').append(' · ' + t(w > 0 ? 'vent de face {v} km/h' : 'vent de dos {v} km/h', { v: fmt(Math.abs(w) * 3.6) })); }
}

// ---------- caméra ----------
let HELI_H = Math.max(100, +new URLSearchParams(location.search).get('hh') || 300);   // hauteur de l'hélicoptère (m), choisie par Patrick le 2026-12-30 (3 000 m : trop haut) ; essais : ?hh=600
const CAMS = [
  { name: 'Poursuite', back: 6, up: 2.1, look: 14, lookUp: 1.0 },
  { name: 'Vue cycliste', back: -0.45, up: 1.62, look: 30, lookUp: 1.2 },
  { name: 'Drone', back: 28, up: 15, look: 25, lookUp: 0, lookK: 0.35 },   // lookK : on vise près du cycliste (sinon il sortait de l'écran dans les virages / sous les boutons)
  { name: 'Vue de côté', back: -1.2, up: 1.3, look: 0, lookUp: 0.9, side: 4.2 },
  { name: 'Vue maillot', back: 1.55, up: 1.5, look: 2.2, lookUp: 1.2 },
  { name: 'Hélicoptère', get back() { return HELI_H * 1.5; }, get up() { return HELI_H; }, get look() { return HELI_H * 0.2; }, lookUp: 0, helico: true },   // toujours en dernier : le numéro de la vue est gardé sur l'appareil et envoyé à la TV
];
const LUNE = new THREE.Color(0x8fa6cc), helico = new Helico(scene), enHelico = () => !!CAMS[camMode].helico;
const tmpLook = new THREE.Vector3(), tmpPos = new THREE.Vector3();
const UP_Y = new THREE.Vector3(0, 1, 0);
let sansDessin = false;   // cyclistes virtuels en préparation (écran de chargement) : dessiner entre chacun rallongeait le départ de plus d'une minute sans carte graphique
let warmYaw = 0;   // pendant le chargement : on dessine aussi les côtés, sinon l'image accroche la première fois qu'on tourne la tête
const regard = new Regard();   // 12.14 : tête tournée vers le paysage (vue cycliste), caméra autour du cycliste (autres vues)
function placeCamera(dt, snap) {
  let c = CAMS[camMode];
  if (c.helico && camera.aspect < 1) c = { ...c, back: c.back * 1.4, up: c.up * 1.4, look: c.look * 1.4 };   // téléphone tenu debout : image étroite, on recule un peu pour garder les lacets
  { const n = c.helico ? PRES : 0.3; if (camera.near !== n) { camera.near = n; camera.far = c.helico ? 60000 : 20000; water.scale.setScalar(c.helico ? 4 : 1); camera.updateProjectionMatrix(); dayT = 0; } }   // dayT : brume réglée tout de suite pour la nouvelle vue
  const a = sampleAt(route, Math.max(0, bike.s - c.back)), b = sampleAt(route, Math.min(route.length, bike.s + c.look));
  const ra = [-Math.cos(a.head), Math.sin(a.head)], rb = [-Math.cos(b.head), Math.sin(b.head)];
  const tp = new THREE.Vector3(a.x + ra[0] * lane, a.e + c.up, a.z + ra[1] * lane);
  const tl = new THREE.Vector3(b.x + rb[0] * lane, b.e + c.lookUp, b.z + rb[1] * lane);
  if (c.side) { const sd = c.side * (camera.aspect < 1 ? 1.6 : 1); tp.x += ra[0] * sd; tp.z += ra[1] * sd; }
  if (c.helico) {   // derrière le cycliste par rapport au sens général du parcours, sans suivre les lacets
    const m = sampleAt(route, bike.s), cap = capGeneral(route, bike.s, helico.cap);
    helico.cap = snap ? cap : versCap(helico.cap, cap, 1 - Math.exp(-dt * 0.35));
    const vx = Math.sin(helico.cap), vz = Math.cos(helico.cap);
    // rien entre la caméra et le cycliste : on monte si une montagne ou un versant cache la route
    let y = m.e + c.up; for (const f of [0.15, 0.3, 0.45, 0.6, 0.8]) y = Math.max(y, m.e + (terrain.sample(m.x - vx * c.back * f, m.z - vz * c.back * f).h + 25 - m.e) / f);
    tp.set(m.x - vx * c.back, y, m.z - vz * c.back); tl.set(m.x + vx * c.look, m.e, m.z + vz * c.look);
  }
  const groundHere = terrain.sample(tp.x, tp.z).h + (c.helico ? HELI_H * 0.4 : 0.6);
  if (tp.y < groundHere) tp.y = groundHere;
  // lissage relatif au cycliste : la caméra ne « traîne » plus derrière quand on va vite
  const here = sampleAt(route, bike.s), hr = [-Math.cos(here.head), Math.sin(here.head)];
  const ref = new THREE.Vector3(here.x + hr[0] * lane, here.e, here.z + hr[1] * lane);
  tp.sub(ref); tl.sub(ref);
  if (c.lookK) tl.multiplyScalar(c.lookK);
  const k = snap ? 1 : 1 - Math.exp(-dt * (camMode === 1 ? 14 : camMode === 4 ? 9 : 4));
  camPos.lerp(tp, k); camLook.lerp(tl, k);
  if (snap) { camPos.copy(tp); camLook.copy(tl); }
  if (!OLD_CADRE && (camMode === 0 || camMode === 4)) retenir(camPos, tp, camMode ? 0.4 : 0.9);   // épingles : ne coupe plus par l'intérieur du lacet
  camera.position.copy(camPos).add(ref); 
  if (snap) regard.reset();
  const yaw = regard.update(dt);
  tmpLook.copy(camLook);
  if (!OLD_CADRE && camMode !== 1 && !c.side && !c.helico) {   // épingles : le cycliste reste à l'image, quelle que soit la largeur de l'écran
    const t = recadre(camPos, tmpLook, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * 0.5);
    if (t) tmpLook.sub(camPos).applyAxisAngle(UP_Y, t).add(camPos);
  }
  if (yaw && camMode === 1) { tmpLook.sub(camPos); tourne(tmpLook, yaw).add(camPos); }
  else if (yaw) {   // 12.29 : dans les autres vues, la caméra tourne autour du cycliste, qui reste à l'image
    orbite(tmpPos.copy(camPos), tmpLook, yaw, c.up, c.lookUp * (c.lookK || 1), !c.side && !c.helico);
    camera.position.copy(tmpPos).add(ref);
    camera.position.y = Math.max(camera.position.y, terrain.sample(camera.position.x, camera.position.z).h + (c.helico ? HELI_H * 0.4 : 0.6));
  } else if (!OLD_CADRE && camMode !== 1 && !c.helico) camera.position.y = Math.max(camera.position.y, terrain.sample(camera.position.x, camera.position.z).h + 1.1);   // ni sous la route, ni dans le talus
  camera.lookAt(tmpLook.add(ref));
  if (warmYaw) camera.rotateOnWorldAxis(UP_Y, -warmYaw);
  hideRider(camMode === 1 || c.helico);
  // d'aussi haut les arbres ne sont que des points noirs qui scintillent : la couleur des forêts est déjà dans le sol
  if (c.helico || helico.g.visible) for (const M of [tiles, farTiles]) for (const o of M.values()) if (o.trees) for (const m of o.trees) m.visible = !c.helico || HELI_H < 1500;
  if (c.helico !== helico.clair) { helico.clair = c.helico; for (const m of [...treeMats, ...treeFarMats]) m.color.setScalar(c.helico ? 1.9 : 1); }   // vus d'en haut, les feuillages viraient au noir
  helico.haut = c.helico ? HELI_H : 0; helico.update(!!c.helico, route, bike.s, ref.x, ref.y, ref.z, camera);
}
// 11.82 (Patrick : « l'image se fige quelques secondes » en passant en vue cycliste) : rider.visible = false retirait aussi
// de la scène les 3 lumières du vélo (phare, feu arrière, frontale) ; le nombre de lumières changeait et three.js
// recompilait d'un coup tous les matériaux du décor. On cache les pièces par calque, les lumières restent en place.
const RIDER_HIDDEN = 1;   // calque que la caméra (et les ombres, qui suivent la caméra) ne regarde pas
let riderHid = null;      // cycliste actuellement caché (il est recréé quand on change de tenue)
function hideRider(hide) {
  if (!hide && riderHid !== rider) { riderHid = null; return; }
  // à chaque image tant qu'il est caché : sacoches, veste… peuvent être ajoutées en route
  rider.traverse(o => { if (!o.isLight) o.layers.set(hide ? RIDER_HIDDEN : 0); });
  riderHid = hide ? rider : null;
}

// 11.10 (Patrick, « j'ai crevé de la roue avant ») : le vélo était incliné selon la pente moyenne sur 80 m de l'axe
// de la route. Dans un lacet, côté intérieur, la chaussée monte bien plus vite (Cap Corse km 177 : ~20 % au lieu de 12 %)
// et la roue avant s'enfonçait de 5 cm dans le bitume (l'arrière flottait). On pose maintenant chaque roue sur la
// chaussée : hauteur de route sous le point de contact avant et arrière, le vélo suit la droite qui les relie.
const OLD_PITCH = new URLSearchParams(location.search).has('oldpitch');   // essais : ancien calage
const WB_R = -0.405, WB_F = 0.635;   // moyeux arrière / avant (m, repère du vélo, rider.js)
function roadEAt(s0, x, z) {   // altitude de la chaussée au point (x, z) : projection sur l'axe près de s0 (chaussée plate en travers)
  let s = s0, st = null;
  for (let k = 0; k < 3; k++) {
    st = sampleAt(route, Math.max(0, Math.min(route.length, s)));
    const ds = (x - st.x) * Math.sin(st.head) + (z - st.z) * Math.cos(st.head);
    s += ds; if (Math.abs(ds) < 0.005) break;
  }
  return sampleAt(route, Math.max(0, Math.min(route.length, s))).e;
}
// 12.33 (Patrick) : penché dans les virages selon la vitesse et le rayon (penche.js) ; le vélo pivote sur ses pneus
const SANS_PENCHE = new URLSearchParams(location.search).has('sanspenche');   // essais : vélo toujours droit, comme avant
let dtPenche = 0;   // durée de l'image en cours (0 en pause : la pose reste figée)
function pencher(obj, s, v, lane, dir) {
  const u = obj.userData;
  u.penche = SANS_PENCHE ? 0 : vers(u.penche || 0, anglePour(route, s, v, lane, dir, sampleAt), dtPenche);
  obj.rotateZ(u.penche);
}
function seatOnRoad(obj, st, s, lane, v = 0) {
  const fx = Math.sin(st.head), fz = Math.cos(st.head), rx = -fz, rz = fx;
  const x = st.x + rx * lane, z = st.z + rz * lane;
  let e = st.e, pitch = Math.atan(st.grade);
  if (route && !OLD_PITCH) {
    const eR = roadEAt(s + WB_R, x + fx * WB_R, z + fz * WB_R) + reliefAt(route, s + WB_R, lane, x + fx * WB_R, z + fz * WB_R), eF = roadEAt(s + WB_F, x + fx * WB_F, z + fz * WB_F) + reliefAt(route, s + WB_F, lane, x + fx * WB_F, z + fz * WB_F);
    if (Number.isFinite(eR) && Number.isFinite(eF)) { pitch = Math.atan2(eF - eR, WB_F - WB_R); e = eR + (eF - eR) * (-WB_R / (WB_F - WB_R)) + 0.005; }   // +5 mm : la chaussée dessinée (spline) passe un peu au-dessus de l'altitude interpolée
  }
  obj.position.set(x, e + 0.06, z);
  obj.rotation.set(0, st.head, 0);
  obj.rotateX(-pitch); // inclinaison dans la pente, roues posées sur la chaussée
  if (route) pencher(obj, s, v, lane, 1);
}
// cycliste en sens inverse : même calage sur la chaussée, tourné de 180° (roue avant vers le début du parcours)
function seatBack(obj, st, s, lane, v = 0) {
  const fx = -Math.sin(st.head), fz = -Math.cos(st.head);
  const x = st.x + fz * lane, z = st.z - fx * lane;   // lane > 0 = à droite dans le sens du parcours
  let e = st.e, pitch = -Math.atan(st.grade);
  if (route && !OLD_PITCH) {
    const eR = roadEAt(s - WB_R, x + fx * WB_R, z + fz * WB_R) + reliefAt(route, s - WB_R, lane, x + fx * WB_R, z + fz * WB_R), eF = roadEAt(s - WB_F, x + fx * WB_F, z + fz * WB_F) + reliefAt(route, s - WB_F, lane, x + fx * WB_F, z + fz * WB_F);
    if (Number.isFinite(eR) && Number.isFinite(eF)) { pitch = Math.atan2(eF - eR, WB_F - WB_R); e = eR + (eF - eR) * (-WB_R / (WB_F - WB_R)) + 0.005; }
  }
  obj.position.set(x, e + 0.06, z);
  obj.rotation.set(0, st.head + Math.PI, 0);
  obj.rotateX(-pitch);
  if (route) pencher(obj, s, v, lane, -1);
}
function placeRider(st) {
  seatOnRoad(rider, st, bike.s, lane, running ? bike.v : 0);
  sun.position.copy(rider.position).addScaledVector(daylight.lightDir.lengthSq() ? daylight.lightDir : SUN_DIR, 200);
  sun.target.position.copy(rider.position);
  sky.position.copy(camera.position);
  water.position.x = rider.position.x; water.position.z = rider.position.z;
}

// ---------- boucle ----------
let last = performance.now(), fpsN = 0, fpsT = 0, frameNo = 0;
const NOCULL = new URLSearchParams(location.search).has('nocull');   // ?nocull = ancien comportement (mesures)
let menuDraw = 0, raidSans = -1e9;
// un pas de simulation (vélo, home-trainer, séance, enregistrement) ; at = heure réelle du pas
function simStep(dt, at = Date.now()) {
    if (race && raceWait()) { src.setGrade(0); climb.follow(0); src.update(dt); bike.s = race.c.d0; bike.v = 0; elapsed = 0; return; }   // sur la ligne : on attend le départ
    if (visite && mesuree()) visiteReelle();
    if (raids?.en && !realPower() && !REEL) {   // course longue distance : seuls les kilomètres faits avec le home-trainer comptent
      src.setGrade(0); src.update(dt); bike.v = 0; if (performance.now() - raidSans > 15000) { raidSans = performance.now(); toast(t('Home-trainer déconnecté : votre balise attend ici.'), 8); } return;
    }
    const st0 = sampleAt(route, bike.s), r0 = route, s0 = bike.s;
    let target = null;
    if (wk && !wk.done) {
      const ev = wk.tick(dt * WKX, src.power);
      if (ev) onWorkoutEvent(ev);
      target = wk && !wk.done ? wk.target() : null;
      if (target != null) target = Math.round(target * (1 + wkBias));
    }
    const vgOn = vgActive() && target == null;
    if (!vgOn) { src.setTarget?.(target); trainer.vgEff = null; } else src.setTarget?.(null);
    src.setGrade(wk && !wk.done && wk.step.free ? 0 : st0.grade); climb.follow(st0.grade); src.update(dt);
    bike.cda = 0.33 - 0.06 * (rider.userData.aeroW?.() || 0) + kitDrag();   // allongé sur les prolongateurs : moins de traînée ; vestes et sac 🎒 : un peu plus
    bike.wind = trainer.wind = liveHeadwind(st0.head);
    if (vgOn) vgStep(dt, st0.grade);
    else bike.step(dt, src.power, st0.grade);
    repPas(dt);
    elapsed = race ? Math.max(0, race.live.now() - race.c.depart) : elapsed + dt;   // course : chrono officiel depuis le départ groupé
    rec.tick(dt, sampleAt(route, bike.s), bike.s, bike.v, src.power, src.cadence, hrm.value || (src === trainer ? trainer.hr : 0), realPower(), at);
    fan.tr?.pas(dt, bike.s, elapsed, realPower(), src.power);
    coachTick(dt, st0.grade);
    conseils.pas(elapsed);
    if (chain) chainCheck();
    // distance vraiment faite pendant ce pas (0 si l'on attend au bout d'un tronçon ; changement de tronçon : autre repère)
    { const ds = route === r0 ? bike.s - s0 : bike.v * dt; if (ds > V_ARRET * dt) { moy.d += ds; moy.t += dt; } }
    if (race && !race.fin && bike.s >= race.c.d1) { const over = (bike.s - race.c.d1) / Math.max(1, bike.v); race.fin = race.live.fin = Math.max(1, elapsed - over); bike.s = race.c.d1; finished = true; showRaceFinish(); return; }
    if (bike.s >= route.length) {
      bike.s = route.length; if (!visite) try { localStorage.removeItem(posKey()); } catch (e) {}
      if (!race && !raids?.en && !tvMode && !route.ar && arriveeAuSommet(route)) { sommetOuvre(); return; }   // le demi-tour est proposé avant de finir
      finished = true; showFinish();
    }
}

// ---------- sortie en cours : survit au passage sur une autre appli (appel, musique) ----------
// la page continue de rouler en arrière-plan (pas de pause auto), et la sortie est sauvée
// toutes les 10 s : si le téléphone ferme la page, on la reprend là où elle en était.
const SESS = 'simvelo:sess';
// 12.96 (Patrick : « celle qui tourne toute seule n'a pas besoin d'être enregistrée, c'est juste pour visiter ») : sortie lancée sans
// aucun appareil (ni home-trainer, ni pédales, ni ceinture, ni capteur de cadence) = visite. Rien n'est gardé ni envoyé (sortie en cours,
// points, place sur le parcours, café) : elle ne peut plus gêner une vraie sortie du même compte sur un autre appareil.
// Dès qu'un appareil est là, la sortie devient vraie et le RESTE, même s'il se déconnecte ensuite ; une reprise est toujours vraie.
// Essai : ?reel = toujours une vraie sortie.
const REEL = new URLSearchParams(location.search).has('reel');
const mesuree = () => REEL || [trainer, pm, hrm, cadS].some(d => d.connected || d.retrying);
function visiteReelle() {   // appareil connecté en route (reconnexion automatique) : la sortie commence ici
  visite = rec.visite = false; rec.start(route); elapsed = 0; moy.d = moy.t = 0; startUp = upSaute = sampleAt(route, bike.s).up; coachE.depart(); fanDepart();
  cafeRide.debut(); saveSession(); jlog('SORTIE', `appareil connecté : la visite devient une sortie, km ${fmt(bike.s / 1000, 1)}`);
  toast(t('Appareil connecté : la sortie est enregistrée à partir d\'ici.'), 6);
}
// fin d'une visite : la dernière vraie sortie revient en mémoire (récapitulatif, Strava)
async function visiteFinie() {
  if (!visite) return;
  if (rec.pts.length) visiteT = [rec.pts[0][0], rec.pts[rec.pts.length - 1][0]];   // ses photos restent affichées dans le menu
  visite = rec.visite = false; rec.pts = []; rec.id = 0; await rec.load(); if (!running) { showRide(); showSessBox(); }
}
let sessT = 0, bgLast = 0;
const MOTS_MAX = 60; let motsRecus = [];   // encouragements reçus pendant la sortie, pour le récapitulatif de fin
function saveSession() {
  if (!running || tvMode || !route || finished || race || visite) return;
  try {
    localStorage.setItem(SESS, JSON.stringify({ cur: curLib, h: curLib ? libHash(curLib) : null, dev: DEV_ID, rid: rec.id, rn: route.name, len: longBase(), ...(route.ar ? { ar: Math.round(route.length) } : {}), ...(rep.parti && repOn() ? { rep: [Math.round(rep.r.s), Math.round(rep.r.dette)] } : {}), s: Math.round(bike.s), km0: parseFloat($('startkm').value) || 0,
      el: Math.round(elapsed), md: Math.round(moy.d), mt: Math.round(moy.t), up: startUp, ud: Math.round(upSaute), t: Date.now(), wk: wk && !wk.done ? { id: wk.w.id, t: wk.t, i: wk.i, ts: wk.testSum, tn: wk.testN, b: wkBias } : null, ...(motsRecus.length ? { mots: motsRecus } : {}), ...(raids?.en ? { raid: raids.en.id, raidn: raids.en.n } : {}) }));
    raids?.garder();
  } catch (e) { jlog('SAUVEGARDE', 'sortie en cours non mémorisée : ' + e.message); }
  rec.save(); savePos(true); fan.tr?.garder(rec.id);
  if (acctReady) pushSettings(convSrv());   // pour la reprendre sur un autre appareil (toutes les 3 min au plus)
}
// « null » plutôt qu'effacer : l'effacement part aussi sur le compte (sinon l'autre appareil proposerait une sortie finie)
function clearSession() { try { if (localStorage.getItem(SESS) && localStorage.getItem(SESS) !== 'null') localStorage.setItem(SESS, 'null'); } catch (e) {} $('sessBox').hidden = true; }
// identifiant de cet appareil (sortie commencée ici ou ailleurs)
const DEV_ID = (() => { try { let d = localStorage.getItem('simvelo:dev'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('simvelo:dev', d); } return d; } catch (e) { return 'x'; } })();
// le parcours de la sortie sur CET appareil : même id, sinon même empreinte (parcours récupéré par le compte)
function sessLib(o) { if (!o) return null; const h = o.h; if (o.cur && (!h || libHash(o.cur) === h)) return o.cur; return libIdForHash(h) || o.cur || null; }
// any = true : sortie en cours même si un autre parcours est chargé (on le rechargera avant de reprendre)
function sessRaw() { try { return JSON.parse(localStorage.getItem(SESS) || 'null'); } catch (e) { return null; } }
function sessWhyNot(o, any = false) {
  if (!o) return 'aucune sortie mémorisée';
  if (!route) return 'parcours pas encore chargé';
  if (Date.now() - o.t > 12 * 3600e3) return 'sortie de plus de 12 h';
  if (o.el < 30) return 'sortie de moins de 30 s';
  const same = o.rn === route.name && o.len === longBase();
  if (!same && !any) return `autre parcours chargé (« ${route.name} » au lieu de « ${o.rn} »)`;
  if (same && o.s > (o.ar || route.length) - 50 && !(route.serie && !o.ar)) return 'sortie arrivée au bout du parcours';
  return '';
}
function getSession(any = false) { const o = sessRaw(); return sessWhyNot(o, any) ? null : o; }
const sessSameRoute = (o) => !!o && !!route && o.rn === route.name && o.len === longBase();
let sessLogged = false;
function showSessBox() {
  // la sortie interrompue est proposée même si un autre parcours s'est chargé entre-temps (parcours prêté, groupe…)
  const raw = sessRaw(), o = !running && !tvMode && getSession(true) && (sessSameRoute(raw) || sessLib(raw)) ? raw : null;
  if (!sessLogged && route && !running && raw) { sessLogged = true; const w = sessWhyNot(raw, !!raw.cur); jlog('REPRISE', w ? 'pas proposée : ' + w : `proposée (km ${fmt(raw.s / 1000, 1)}, « ${raw.rn} »${sessSameRoute(raw) ? '' : ', parcours à recharger'})`); }
  $('sessBox').hidden = !o; if (!o) return; $('resume').hidden = true;
  $('sessTxt').textContent = t('Sortie en cours : km {km} · {t} de roulage', { km: fmt(o.s / 1000, 1), t: hms(o.el) })
    + (sessSameRoute(o) ? '' : ' · ' + (nomChoisi(sessLib(o)) || o.rn))
    + (trainer.connected || pm.connected || !rec.pts.some(q => q[9] === 1) ? '' : ' · ' + t('reconnectez d\'abord le home-trainer (page Matériel)'));
}
function bgTick() {
  if (!document.hidden || tvMode || !running || paused || finished || !route) { bgLast = 0; return; }
  const now = Date.now(); if (!bgLast) { bgLast = now; return; }
  // le téléphone peut ralentir les minuteries (1 fois par minute) : on rattrape, sans inventer plus de 75 s
  const gap = Math.min(75, (now - bgLast) / 1000); bgLast = now;
  const n = Math.max(1, Math.ceil(gap / 0.1)), h = gap / n;
  for (let k = 0; k < n && !finished; k++) simStep(h, now - (gap - (k + 1) * h) * 1000);
  if (race && group.course) updateGroup(gap, true);
  if ((sessT += gap) > 10) { sessT = 0; saveSession(); }
}
setInterval(bgTick, 1000);
setInterval(() => { if (running && !finished && !tvMode && route) alive(true, { km: fmt(bike.s / 1000, 1), ver: APPV, q: $('quality').value, fps: Math.round(window.__fps || 0), bt: (trainer.connected ? 'home-trainer connecté' : 'home-trainer non connecté') + (trainer.mode ? ' (' + trainer.mode + ')' : '') + (pm.connected ? ' · pédales de puissance' : '') }); }, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { bgLast = Date.now(); saveSession(); amb.ctx?.suspend?.(); }
  else { bgTick(); bgLast = 0; last = performance.now(); if (amb.ctx && running) amb.ctx.resume?.(); }
});
addEventListener('pagehide', saveSession);

function frame(now) {
  requestAnimationFrame(frame); frameNo++;
  // menu ouvert : décor en fond redessiné 4 fois par seconde seulement (boutons réactifs sur téléphone, batterie)
  if (!running && !tvMode && !$('menu').hidden) { if (typing || now - menuDraw < (cafeOuvert() ? 1000 : 250)) return; menuDraw = now; }   // pendant la saisie : rien (le clavier du téléphone reste fluide)
  const rdt = Math.min(1, Math.max(0, (now - last) / 1000)), dt = Math.min(0.1, rdt); last = now;
  if (!route) return;
  if (tvMode) tvFrame(dt);
  else if (running && !paused && !finished && !document.hidden) {
    // téléphone qui rame (musique, appli en fond) : le temps réel est rattrapé par petits pas, le chrono ne prend pas de retard
    const n = Math.ceil(rdt / 0.1 - 1e-6) || 1, h = rdt / n, t1 = Date.now();
    for (let k = 0; k < n && !finished; k++) simStep(h, t1 - (rdt - (k + 1) * h) * 1000);
    if ((sessT += rdt) > 10) { sessT = 0; saveSession(); }
  }
  const st = sampleAt(route, bike.s);
  { // écart pour éviter un animal, sans sortir de la chaussée ou de la piste
    const i = Math.min(route.n - 1, Math.round(bike.s / route.step)), c = route.surf[i], w = route.surfW[i];
    const maxLat = c ? Math.max(0.2, Math.max(w || 0, TRACK_W[c] || 3) / 2 - 0.5) : Math.min(ROAD_HALF, w > 2 ? w / 2 : ROAD_HALF) - 0.5;
    const av = boars.herds.length ? boars.avoid(st, lane, maxLat) : null;
    const bp = av == null && running ? bots.myPass({ s: bike.s, v: bike.v, lane }, laneFor(), maxLat) : null;   // doubler un cycliste virtuel plus lent
    lane += ((av ?? bp ?? laneFor()) - lane) * Math.min(1, dt * (av != null ? 2.2 : 0.8)); }
  bike.crr = CRR[st.surf] || CRR[0];
  if (src === trainer) {
    trainer.crr = bike.crr;
    const fi = parseFloat($('feel').value) || 0, moving = running && !paused && bike.v > 1;
    trainer.setRoadFeel(moving && fi > 0 ? FEEL[st.surf] : 0, FEEL_I[st.surf] * fi);
  }
  // vitesses virtuelles : à l'arrêt (pause, menu, arrivée), on rend la main au mode pente (plus de puissance imposée)
  if (src === trainer && vg.mode !== 'off' && trainer.ergOn && (!running || paused || finished) && !(wk && !wk.done && wk.target() != null)) { trainer.setTarget(null); vgNeed = 0; }
  if (tvTx.active) tvSend();
  const dash = document.body.classList.contains('dash');
  dtPenche = running && paused ? 0 : dt;
  placeRider(st); placeCamera(dt, false);
  if (window.__camOv) { const [p, l] = window.__camOv; camera.position.set(...p); camera.lookAt(...l); }
  rider.userData.animate(paused ? 0 : dt, running && !paused ? bike.v : 0, src.cadence || (src.noCad && src.power > 20 ? 85 : 0), st.grade, src.power);   // sans capteur de cadence : jambes animées à 85 tr/min quand on pousse
  if (!dash) {
  // temps donné au décor : un quart de l'image (4 ms à 60 images/s), 9 ms au moins tant qu'il reste beaucoup à faire (départ, saut)
  const tDecor = performance.now(), retard = window.__tp && (__tp.near || __tp.pending > 60), quart = Math.min(60, rdt * 250), part = Math.max(retard ? 9 : 2.5, quart), finDecor = tDecor + part;
  road.update(bike.s, rayonProche() + 300, enHelico() ? rayonProche() : 600, tDecor + 2);
  fadeU.uNow.value = performance.now() / 1000;
  setAhead();
  bornAt = performance.now() / 1000;
  window.__tp = updateTiles(st.x, st.z, Math.max(1, finDecor - performance.now() - 1.4));
  cover.update(terrain, st.x, st.z, q.cover, q.coverD, 0, Math.max(finDecor, performance.now() + 0.7));
  }
  proches?.maj(camera.position, tiles, TILE, rayonVolume(), q.shadows);
  boars.portrait = camera.aspect < 1; boars.drawn = sideRoads.terrain === terrain ? drawnGround : null;
  if (running && !paused) boars.update(dt, route, terrain, bike.s, { x: rider.position.x, z: rider.position.z, head: st.head, v: bike.v });
  nomades.drawn = passants.drawn = boars.drawn; if (running) nomades.update(paused ? 0 : dt, bike.s, camera);
  const going = running && !paused;
  if (!dash && running) {
    if ((seaT -= dt) < 0) { seaT = 0.5; seaNear = waterNear(terrain, boats.lakes, st.x, st.z); forestK = NIGHT.value >= 0.6 ? forestNear(terrain, st.x, st.z) : 0; }
    boats.enabled = birds.enabled = $('lifeOn').checked;
    churches.update(camera.position.x, camera.position.z); calanquesNear(4);
    forts.update(camera.position.x, camera.position.z, q.far, rayonProche(), (x, z, d) => d < rayonProche() - 300 || farTiles.has(Math.floor(x / FTILE) + ',' + Math.floor(z / FTILE))); sights.update(bike.s, camera.position.x, camera.position.z);   // Patrick (12.60) : plus de message à l'écran au passage d'un lieu, les panneaux du bord de route suffisent
    boats.update(going ? dt : 0, route, terrain, bike.s, camera.position, /Android|iPhone|iPad/i.test(navigator.userAgent) ? 4 : q.shadows ? 10 : 6);
    birds.update(going ? dt : 0, route, terrain, bike.s, seaNear);
    for (const c of birds.cries.splice(0)) if (amb.ctx && amb.natureOn && going && NIGHT.value <= 0.4) c === 'gull' ? amb.gull() : amb.hawk();
    { const ev = rails.tick(going ? dt : 0, st.x, st.z, $('lifeOn').checked); if (ev === 'klaxon' && amb.ctx && amb.natureOn) amb.train(); }
  }
  { const st1 = sampleAt(route, bike.s);
    if ((dayT -= dt) < 0 || flash > 0 || feu.lueur > 0.01) { dayT = 0.2; const r = applyDayWeather(st1, Math.max(dt, 0.2)); window.__night = r.night; }
    const night = NIGHT.value, W = meteoIci(st1);
    if (!bikeLightFn) bikeLightFn = bikeLights(rider, true);
    bikeLightFn(night, performance.now() / 1000, $('frontal').checked, kit.light, camMode === 1 ? regard.yaw : 0, tvMode || feuxAuto() ? null : feuxOn);
    kitHints(night, W);
    if (!dash) { sideRoads.update(st1.x, st1.z, performance.now() + 1.2); rails.update(st1.x, st1.z); rivers.update(st1.x, st1.z, q.radius); bridges.update(st1.x, st1.z, Math.min(1500, q.radius)); rue.update(bike.s, st1.x, st1.z, q.bldDist); bulleEau.update(dt, rue, bike.s, terrain, camera, canvas.clientHeight || innerHeight, canvas.clientWidth || innerWidth, running); trottoirs.update(bike.s, q.bldDist); palmiers.update(st1.x, st1.z, q.bldDist, q.shadows);
      passants.update(running && !paused ? dt : 0, bike.s, camera, { night, rain: Math.max(W.rain || 0, W.snow || 0), winter: SEASON_U.uSea.value.z, velos: velosProches() }); lamps.update(bike.s, camera.position, night); banners.update(bike.s, bike.v); peinture.update(bike.s, road, vuePeinture); towns.update(bike.s); kmPosts.update(bike.s); { const tw = towns.townAt(bike.s); if (tw !== curTown) { curTown = tw; } } rain.update(dt, camera, W.rain, running && !paused ? bike.v : 0, Math.sin(st1.head), Math.cos(st1.head), night);
      const wd = liveWx && $('wx').value === 'live' ? liveWx.dir * Math.PI / 180 : 0, wv = wd ? Math.min(6, liveWx.wind * 0.6) : 0.5;   // vent réel, sinon un souffle
      snow.update(paused ? 0 : dt, camera, W.snow || 0, canvas.height, HORIZON, night, -Math.sin(wd) * wv, Math.cos(wd) * wv); }
    if (!dash && fumee) {
      const w = $('wx').value === 'live' && liveWx, v = w ? w.wind * 0.35 : 0.8, d = (w ? w.dir : 290) * Math.PI / 180;   // vent réel (ralenti près des toits), sinon brise d'ouest
      fumee.update(paused ? 0 : dt, { tiles, x: st1.x, z: st1.z, hiver: SEASON_U.uSea.value.z, portee: Math.min(q.bldDist, 700), vent: [-Math.sin(d) * v, Math.cos(d) * v], ciel: scene.fog.color, soleil: sun.color, force: sun.intensity, pluie: W.rain, nuit: night });
    }
    amb.rain = W.rain;
  }
  if (!dash) feu.update(Date.now() / 1000 % 86400, bike.s, camera, canvas.height);
  amb.update(dt, { v: bike.v, sea: seaNear, night: NIGHT.value, winter: SEASON_U.uSea.value.z, alt: st.e, forest: forestK, going, nature: !dash });
  if (group.active) updateGroup(dt); else myRank = 0;
  cafeCopUpdate(dt);
  if (!dash) bots.update(dt, { rdt, s: bike.s, v: bike.v, grade: st.grade, lane, running: running && !finished, paused, autres: repVu() ? [{ s: rep.r.s, v: rep.r.v, lane: rep.lane ?? LANE, id: 0 }] : [], t: elapsed, night: NIGHT.value > 0.5, rain: ((w) => w.rain > 0.05 || w.snow > 0.05)(meteoIci(st)) });
  repUpdate(dt, dash); fanUpdate(dt, dash);
  if (race) raceHud();
  updateWorkoutHud(dt);
  clouds.update(paused ? 0 : dt, camera);
  const carte = rideMapOpen() && !captures.pending && !captures.rec;   // grande carte par-dessus : inutile de dessiner le décor caché
  if (dash || carte || sansDessin) {}
  else if (q.post) (post ||= new Post(renderer, scene, camera), post.size !== sizeKey() && (post.setSize(innerWidth, innerHeight), post.size = sizeKey()), post.render(dt));
  else renderer.render(scene, camera);
  if (captures.pending || captures.rec) captures.afterRender(canvas);
  hudT += dt; fpsN++; fpsT += dt;
  dynRes.tick(rdt, (running && !paused && !finished && !document.hidden && !carte) || tvMode);
  if (hudT > 0.12) { hudT = 0; rideMapSuit(); updateHUD(st); drawProfile(false); drawMap(false); }
  if (fpsT > 1) { window.__fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
}

async function prepareAndStart(resume = null) {
  sommetFerme(); chronoMontee = null;
  if (resume?.ar && !route.ar) redescenteTrace(); else if (!resume?.ar) redescenteFin();
  $('grpStart').hidden = true;
  if (resume) $('prog').value = resume.wk ? resume.wk.id : '';
  visite = rec.visite = !resume && !race && !tvMode && !mesuree(); visiteT = null;
  if (!resume && !visite) clearSession();   // visite : la vraie sortie en cours reste à reprendre
  if (race) { chain = null; $('prog').value = ''; }
  if (raids?.en || (chain && chain.state !== 'missing')) chainInit();
  const km = race ? race.c.d0 / 1000 : resume ? resume.s / 1000 : Math.max(0, Math.min(route.length / 1000, parseFloat($('startkm').value) || 0));
  setQuality($('quality').value);
  if (!resume) { banners.videMots(); peinture.vide(); } motsRecus = resume && Array.isArray(resume.mots) ? resume.mots.slice(-MOTS_MAX) : []; banOrdre = null;
  if (race) banners.setRace(race.c.d0, race.c.d1, [t('DÉPART'), t('ARRIVÉE')]);
  if (!race && !raids?.en && !resume && !tvMode && !visite) garderRepere(km * 1000);
  bike.s = km * 1000; bike.v = 0; elapsed = 0; moy.d = moy.t = 0; finished = false; paused = false; jump = null; rideClock0 = null; daylight.lastEnv = null; liveSuivre();
  const garde = resume && (!resume.dev || resume.dev === DEV_ID) && await rec.reprendre(resume, route, bike.s);
  rec.vieille = false; if (!garde) rec.start(route);   // sortie commencée sur un autre appareil : ses points sont restés là-bas, on enregistre la suite à neuf ici
  fanDepart(garde); repDepart(resume?.rep);
  coachE.depart();
  startWorkout();
  startUp = sampleAt(route, bike.s).up; upSaute = resume ? resume.ud ?? 0 : upAvant(bike.s);
  if (resume) {
    // reprise de la sortie interrompue : temps, D+, points enregistrés et séance
    Object.assign(moy, resume.mt != null ? { d: resume.md || 0, t: resume.mt } : enRoulant(rec.pts));   // sortie commencée avant la 12.44 : d'après ses points
    elapsed = resume.el || 0; coachE.depart(elapsed); startUp = resume.up ?? startUp; $('startkm').value = resume.km0 || 0;
    if (wk && resume.wk) { Object.assign(wk, { t: resume.wk.t, i: resume.wk.i, testSum: resume.wk.ts, testN: resume.wk.tn }); wkBias = resume.wk.b || 0; }
    $('sessBox').hidden = true;
  }
  $('menu').hidden = true; $('loading').hidden = false; $('finish').hidden = true;
  const st = sampleAt(route, bike.s);
  lane = laneFor();
  placeRider(st); placeCamera(0, true);
  passants.enabled = $('passOn').checked; passants.prepare(); for (const o of passants.aCompiler()) renderer.compileAsync(o, camera, scene).catch(() => {});   // programmes graphiques préparés pendant que le décor se construit
  road.update(bike.s, q.radius + 300, 600);
  const ts = performance.now();
  for (;;) {
    bornAt = -100; setAhead();
    const r = updateTiles(st.x, st.z, 40);
    const rc = (cover.update(terrain, st.x, st.z, q.cover, q.coverD, 12) || 0) + calanquesNear(25); r.pending += rc; r.total += rc;
    $('loadbar').style.width = Math.round(100 * (1 - r.pending / r.total)) + '%';
    if (startReady(r, rc, ts)) break;
    await new Promise(requestAnimationFrame);
  }
  botsApply(); bots.reset();
  // cyclistes virtuels fabriqués pendant le chargement (0,2 à 0,4 s chacun) : en roulant, chacun arrêtait l'image une fois
  sansDessin = true;
  try { for (let ms = 0, t = performance.now(); ms < 6000 && bots.prepare(); t = performance.now()) { ms += performance.now() - t; updateTiles(st.x, st.z, 60); await new Promise(requestAnimationFrame); } } finally { sansDessin = false; }   // le décor lointain avance en même temps ; appareil lent : 6 s au plus, le reste en roulant
  passants.enabled = $('passOn').checked; passants.reset(bike.s); { const t0 = performance.now(); while (trottoirs.update(bike.s, q.bldDist, 30) && performance.now() - t0 < 2500) await new Promise(requestAnimationFrame); } { const t0 = performance.now(); while (palmiers.update(st.x, st.z, q.bldDist, q.shadows, 30) && performance.now() - t0 < 1500) await new Promise(requestAnimationFrame); } if (!passants.chauffe) passants.prepare(); boars.enabled = $('boarsOn').checked; boars.noted = false; boars.reset(bike.s); nomades.enabled = boars.enabled; nomades.reset(bike.s); warmNomades(); if (!boars.enabled) jlog('ANIMAUX', 'case décochée'); warmAnimals(); boats.clear(); birds.clear(); birds.next = 8 + Math.random() * 10; if (new URLSearchParams(location.search).has('boar')) boars.nextAt = bike.s; boars.force = new URLSearchParams(location.search).get('animal') || null;
  if (!tvMode) try { canvas.style.visibility = 'hidden'; for (warmYaw of [Math.PI / 2, -Math.PI / 2]) for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); } finally { warmYaw = 0; if (!GPU_SOFT) { bots.essai = rider.position; for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); bots.essai = null; } await new Promise(requestAnimationFrame); passants.pret(); await new Promise(requestAnimationFrame); canvas.style.visibility = ''; }   // essai : cyclistes virtuels dessinés une fois sous l'écran de chargement, sinon la carte graphique s'arrêtait au premier croisé
  passants.pret();
  $('loading').hidden = true; $('hud').hidden = false; feelApply(false); if ($('nohud').checked) toast(t('Compteurs cachés : roulez au feeling. 👁 (ou H) pour les revoir.'), 5); $('sos').hidden = false; $('ctrls').hidden = false; if (!tvMode) { presence.serveur = convSrv(); presence.version = (document.querySelector('script[src*="app.js"]')?.src.match(/v=([\d.]+)/) || [])[1] || ''; presence.debut(); if (!visite) cafeRide.debut(); $('voixbtn').hidden = false; jlog('CAFÉ', 'bouton 🎤 : ' + (visite ? 'visite, non suivie' : cafeRide.actif ? 'sortie suivie par le café' : jeton() ? 'café injoignable' : 'pas de compte connecté'));   /* 12.10 : toujours visible, il explique s'il ne peut pas servir */ if (cafeRide.actif && !estTelephone() && !window.__cafeAstuce && (window.__cafeAstuce = 1)) setTimeout(() => { if (running) toast(t('☕ Briko-ride café : sur votre téléphone, vos copains et vous suivez la sortie (carte, messages)'), 5); }, 7000); }
  if (GPU_SOFT && !window.__gpuWarn && !new URLSearchParams(location.search).has('test')) { window.__gpuWarn = 1; setTimeout(() => toast(t('⚠️ La carte graphique n\'est pas utilisée (rendu logiciel) : tout sera lent. Activez l\'accélération graphique dans les paramètres du navigateur.'), 10), 1500); }
  document.activeElement?.blur?.(); window.focus();
  powerBtns(); rider.userData.ftp = getFtp();
  applyMass();
  running = true; feuxOn = false; feuxFerme(); kitHint.night = 0;
  jlog('SORTIE', `${resume ? 'reprise' : visite ? 'visite (rien n\'est enregistré), départ' : 'départ'} km ${fmt(bike.s / 1000, 1)}${resume ? garde ? ` · ${rec.pts.length} points gardés` : ' · enregistrement repris à zéro' : ''} · ${route.name} · qualité ${$('quality').value} · ${src === trainer && trainer.connected ? 'home-trainer ' + trainer.label + ' (' + trainer.mode + ')' : src === pm ? 'sans home-trainer' : 'clavier'}${pm.connected ? ' · pédales ' + pm.label : ''}`);
  alive(true, { km: fmt(bike.s / 1000, 1), ver: APPV, q: $('quality').value, fps: 0 });
  keepAwake();
  if (visite) toast(t('Visite sans home-trainer : cette sortie n\'est pas enregistrée.'), 7);
  // salon ouvert du parcours : on voit tous ceux qui roulent ici, sans organiser de groupe
  if (race) { group.useCourse(race.live); raceHudOn(); }
  else if ($('mpAll').checked && !group.active && !tvMode) {
    group.join($('mpName').value.trim() || 'Cycliste', 'tous', route.name + ':' + longBase(), parseInt($('mpJersey').value, 10) || 0, { serveur: convSrv(), relay: $('mpRelay').checked, mqttUrl: MP_URL });
    group.openRoom = true;
  }
}

function showRide() {
  const ok = rec.pts.length >= 30 && !visite;
  $('ride').hidden = !ok; $('exp2').hidden = !ok; stvLabel?.();
  $('rideDet').open = innerWidth > 700 && innerHeight > 600;   // téléphone : replié (une ligne), le menu reste lisible
  // Strava : seulement pour une vraie sortie au home-trainer (pas au clavier)
  const tr = rec.trainerOK;
  for (const id of ['exp', 'exp2', 'stv', 'stv2']) { $(id).disabled = !tr; $(id).title = tr ? '' : t('Disponible après une sortie avec le home-trainer connecté'); }
  for (const id of ['stvNote', 'stvNote2']) $(id).hidden = !ok || tr;
  capShow(); showPrec();
  if (ok) $('ridetxt').textContent = t('Dernière sortie : {km} km en {t}', { km: fmt(rec.meters / 1000, 1), t: hms(rec.seconds) });
}
// 12.83 : les 5 sorties d'avant restent sur l'appareil ; un appui remet celle choisie à la place de la dernière (récapitulatif, Strava)
async function showPrec() {
  const l = tvMode ? [] : await rec.precedentes(), box = $('precBox'), d2 = (n) => String(n).padStart(2, '0');
  box.hidden = !l.length || running; $('precTxt').textContent = t('Sorties précédentes ({n})', { n: l.length });
  $('precList').replaceChildren(...l.map(o => {
    const b = document.createElement('button'), d = new Date(o.id); b.type = 'button'; b.className = 'dev';
    b.textContent = `${d2(d.getDate())}/${d2(d.getMonth() + 1)} ${d2(d.getHours())}:${d2(d.getMinutes())} · ${fmt(o.m / 1000, 1)} km · ${hms(o.sec)}`; b.title = o.name;
    b.addEventListener('click', async () => {
      if (running || !await rec.load(o.k)) return;
      rec.vieille = true; await rec.save(); jlog('SORTIE', `sortie précédente reprise · ${rec.pts.length} points`);
      for (const id of ['expmsg', 'expmsg2']) $(id).hidden = true;
      box.open = false; showRide(); $('rideDet').open = true;
    });
    return b;
  }));
}
async function exportRide() {
  if (!rec.trainerOK) return;
  // iPhone / iPad (Safari, Bluefy) : le téléchargement direct ne marche pas toujours → menu « Partager »
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && navigator.share && rec.pts.length) {
    const file = new File([rec.toFIT()], rec.fileName(), { type: 'application/octet-stream' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: t('Sortie vélo') }); for (const id of ['expmsg', 'expmsg2']) { $(id).textContent = t("Choisissez « Enregistrer dans Fichiers », puis suivez « Comment importer sur Strava ? »."); $(id).hidden = false; } return; } catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const fn = rec.download();
  if (fn) for (const id of ['expmsg', 'expmsg2']) { $(id).textContent = t('Fichier « {fn} » enregistré dans Téléchargements. Sur strava.com : « + » puis « Importer une activité » > « Fichier ».', { fn }); $(id).hidden = false; }
}
$('exp').addEventListener('click', exportRide); $('exp2').addEventListener('click', exportRide);
for (const id of ['stvHow', 'stvHow2']) $(id).addEventListener('click', () => openStravaHelp(LANG));   // mode d'emploi de l'import à la main
// ---------- envoi direct sur Strava ----------
const stvRet = strava.catchReturn();
function stvLabel() {
  const on = strava.available && rec.pts.length >= 30 && !visite;
  // pas encore connecté : bouton officiel « Connect with Strava », jamais redessiné ni traduit (règles de marque de Strava)
  for (const id of ['stv', 'stv2']) {
    const b = $(id), off = !strava.connected; b.hidden = !on; b.classList.toggle('stvoff', off);
    if (off) { b.innerHTML = STRAVA_BOUTON; b.setAttribute('aria-label', 'Connect with Strava'); } else { b.textContent = t('Envoyer sur Strava'); b.removeAttribute('aria-label'); }
  }
}
// 12.82 (Patrick : Strava à la place de « Terminer » dans la barre du bas) : seulement si l'envoi direct est possible tout de suite
// (Strava connecté, sortie au home-trainer d'une minute au moins) ; sinon le bouton reste « Terminer ».
const stvPret = () => strava.available && strava.connected && rec.pts.length >= 30 && rec.trainerOK;
function stopUi() {
  const on = stvPret(), b = $('stopbtn');
  if (b.classList.contains('stv') === on) return;
  b.classList.toggle('stv', on); b.textContent = t(on ? '■ Strava' : '■ Terminer');
  if (on) b.setAttribute('aria-label', t('Terminer et envoyer sur Strava')); else b.removeAttribute('aria-label');
}
setInterval(() => { if (running && !finished && !tvMode) stopUi(); }, 2000);
async function sendStrava() {
  if (!rec.trainerOK) return;
  const msg = (txt) => { for (const id of ['expmsg', 'expmsg2']) { $(id).textContent = txt; $(id).hidden = false; } };
  if (!strava.connected) {
    rec.save();
    if (strava.inApp) { msg(t('Strava s\'ouvre dans votre navigateur : autorisez l\'accès, puis revenez ici.')); strava.connectApp(stvDone); return; }
    strava.connect(); return;
  }
  for (const id of ['stv', 'stv2']) $(id).disabled = true;
  try {
    const url = await strava.upload(rec.toFIT(), rec.fileName(), t('Sortie virtuelle : {r}', { r: rec.vieille ? rec.name : nomChoisi(curLib) || route.name }), (s) => msg(t(s === 'envoi' ? 'Envoi sur Strava…' : 'Strava traite la sortie…')));
    for (const id of ['expmsg', 'expmsg2']) { const e = $(id); e.textContent = t('Sortie envoyée sur Strava !') + ' '; const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.textContent = 'View on Strava'; e.append(a); e.hidden = false; }
  } catch (e) { msg(/duplicate/i.test(e.message) ? t('Cette sortie est déjà sur Strava.') : t('Échec : {m}', { m: e.message })); }
  for (const id of ['stv', 'stv2']) $(id).disabled = !rec.trainerOK;
  stvLabel();
}
// résultat de la connexion à Strava (retour dans la page, ou attente dans une appli installée)
function stvDone(r) {
  const txt = r === 'ok' ? t('Strava connecté : cliquez sur « Envoyer sur Strava ».')
    : r === 'delai' ? t("Strava n'a pas confirmé la connexion. Si Strava affiche « limite d'athlètes », l'envoi direct n'est pas encore ouvert à tous : utilisez « Enregistrer pour Strava » (fichier .fit).")
    : t("Accès à Strava refusé. Utilisez « Enregistrer pour Strava » (fichier .fit).");
  for (const id of ['expmsg', 'expmsg2']) { $(id).textContent = txt; $(id).hidden = false; }
  stvLabel();
}
if (stvRet) stvDone(stvRet);
strava.wait(stvDone);
stvLabel();
// envoi Strava par le serveur (qui garde le code secret de l'appli Strava) dès qu'il y est réglé
// (applis installées : connexion par le navigateur du système, voir strava.connectApp)
presence.ouverte(convSrv());   // 12.74 : appareils qui ouvrent l'appli, même sans rouler
setTimeout(() => { fetch(convSrv() + '/api/sante', { cache: 'no-store' }).then(r => r.json()).then(j => { stravaServeur(j.strava ? convSrv() : ''); stvLabel(); }).catch(() => {}); }, 0);
$('stv').addEventListener('click', sendStrava); $('stv2').addEventListener('click', sendStrava);
rec.load().then((ok) => { if (ok && !running) { showRide(); showSessBox(); } else showPrec(); });

// écran allumé pendant la sortie (téléphones, tablettes)
let wakeLock = null;
async function keepAwake() { try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && running) keepAwake(); });

function showSummary(el) {
  const a = analyse(rec.pts, getFtp());
  renderSummary(el, a, { t, fmt, hms, zoneName: (n) => t(n) });
  return !!a;
}
// Fenêtres à contenu long. Un utilisateur ne trouvait pas la sortie des Sacoches (« Fermer » était tout en bas de la liste) :
// bouton du bas et ✕ toujours visibles, « la suite plus bas » tant qu'il en reste ; Retour du téléphone, Échap et appui à côté ferment aussi
const fenetres = [];
function fenetre(nom, liste) {
  const p = $(nom + 'Panel'), l = $(liste), suite = $(nom + 'More'), x = $(nom + 'X');
  const maj = () => {   // en bas, l'indication s'efface mais garde sa place : le contenu ne change pas de hauteur sous le doigt
    if (p.hidden) return;
    const reste = l.scrollHeight - l.clientHeight; if (reste < 12 !== suite.hidden) { suite.hidden = false; suite.hidden = l.scrollHeight - l.clientHeight < 12; }
    suite.style.visibility = l.scrollHeight - l.clientHeight - l.scrollTop < 12 ? 'hidden' : '';
  };
  const taille = new ResizeObserver(maj);   // écran tourné, contenu qui change
  const f = {
    ouvrir() {
      if (!p.hidden) return;
      p.hidden = false; l.scrollTop = 0; suite.hidden = true; maj(); taille.disconnect(); taille.observe(l); for (const e of l.children) taille.observe(e);
      try { history.pushState({ fen: nom }, ''); } catch (e) {}
    },
    fermer() { if (p.hidden) return false; const h = history.state?.fen === nom; p.hidden = true; taille.disconnect(); if (h) history.back(); return true; },
  };
  x.title = t('Fermer'); x.setAttribute('aria-label', t('Fermer'));
  x.addEventListener('click', f.fermer); $(nom + 'Close').addEventListener('click', f.fermer);
  p.addEventListener('click', (e) => { if (e.target === p) f.fermer(); });
  suite.addEventListener('click', () => l.scrollBy({ top: l.clientHeight * 0.8, behavior: 'smooth' }));
  l.addEventListener('scroll', maj, { passive: true });
  addEventListener('popstate', () => { p.hidden = true; });   // bouton Retour du téléphone
  fenetres.push(f); return f;
}
const sumF = fenetre('sum', 'sumMenu');
$('sumOpen').addEventListener('click', () => { if (showSummary($('sumMenu'))) sumF.ouvrir(); });
// course longue distance : la trace du jour part au serveur, la balise attend ici jusqu'à la prochaine sortie
async function raidFin(e, arrivee) {
  const b = $('raidFin'); b.hidden = !e; if (!e) return;
  const S = route.serie, k = (S ? (S.km0 || 0) : 0) + bike.s / 1000, txt = $('raidFinTxt'), tot = $('raidFinStv');
  tot.hidden = $('raidFinNote').hidden = true; $('raidFinMap').onclick = () => raids.voir(e.id);
  const dire = (m) => { txt.textContent = (arrivee ? t('Vous avez terminé {n} !', { n: e.titre }) : t('Votre balise vous attend au km {k} : la prochaine sortie repartira exactement d\'ici.', { k: fmt(k, 1) })) + ' ' + m; };
  dire(t('Envoi de votre trace du jour…'));
  const f = await raids.finir(arrivee); if (!f) return;
  dire(f.etat === 'ok' ? t('Trace du jour enregistrée.') : t('Trace du jour gardée sur cet appareil : elle partira dès que le serveur répondra.'));
  if (arrivee && f.etat === 'ok') {
    tot.hidden = $('raidFinNote').hidden = false; tot.textContent = strava.available ? t('Envoyer la trace totale sur Strava') : t('Enregistrer la trace totale (.fit)');
    tot.onclick = async () => {
      tot.disabled = true; txt.textContent = t('Assemblage de toutes vos sorties…');
      try { const url = strava.available ? await raids.totalStrava(e.id) : await raids.totalFichier(e.id); txt.textContent = raids.msg + ' '; if (url) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.textContent = t('Voir la sortie'); txt.append(a); } }
      catch (err) { txt.textContent = /duplicate/i.test(err.message) ? t('Cette sortie est déjà sur Strava.') : t('Échec : {m}', { m: err.message }); }
      raids.occupe = ''; tot.disabled = false;
    };
  }
}
function showFinish(manual = false) {
  if (rideMapOpen()) closeRouteMap();
  climb.level();   // Wahoo CLIMB : vélo remis à plat
  $('finSmall').textContent = t(manual ? 'Sortie terminée' : 'Arrivée'); $('finBig').textContent = t(manual ? 'Bien roulé !' : 'Bravo !');
  presence.fin(); cafeRide.fin(cafeResume()); setTimeout(acctSync, 3000);
  alive(false); jlog('SORTIE', `${manual ? 'terminée' : 'arrivée'} au km ${fmt(bike.s / 1000, 1)} · ${rec.pts.length} points · Strava ${rec.trainerOK ? 'possible' : 'impossible (pas assez de home-trainer)'} · cadence max ${rec.pts.length ? rec.cadences.reduce((m, c) => Math.max(m, c), 0) : 0}${ecartees.max ? ` (relevé isolé à ${Math.round(ecartees.max)})` : ''}`); ecartees.max = 0;
  if (captures.filming) captures.stopVideo();
  if (!visite) { clearSession(); rec.save(); }
  const enRaid = raids?.en && !visite ? raids.en : null; raidFin(enRaid, !manual);
  sommetFerme(); showRide(); showSummary($('sumFin'));
  $('fintxt').textContent = t('{km} km en {t}', { km: fmt(moy.d / 1000, 1), t: hms(elapsed) }) + (visite ? ' · ' + t('Visite sans home-trainer : cette sortie n\'est pas enregistrée.') : '');
  fanBilan(fanFin() || chronoMontee); motsBilan();
  // sortie arrêtée en route : mémoriser l'endroit pour la prochaine fois ?
  { const sNow = bike.s, show = manual && !route.ar && sNow > 300 && sNow < route.length - 300;
    $('memBox').hidden = !show; $('memYes').parentElement.hidden = false;
    if (show) { savePos(true); $('memTxt').textContent = t('Mémoriser l\'endroit (km {km}) pour reprendre la suite la prochaine fois ?', { km: fmt(sNow / 1000, 1) }); }
    else if (!manual && !visite) { try { localStorage.removeItem(posKey()); } catch (e) {} }
    if (enRaid) $('memBox').hidden = true; }   // la place dans la course est tenue par le serveur
  $('finish').hidden = false; $('ctrls').hidden = true; $('sos').hidden = true;   // le récapitulatif passe devant tout
}

// ---------- arrivée au sommet : demi-tour et descente (Patrick, 2026-12-30 ; tracé : redescente.js) ----------
// Le parcours s'arrête en haut : on choisit de finir ou de redescendre par la même route. Même sortie : temps, km, D+ et Strava
// continuent. Mains sur le guidon : continuer à pédaler 10 s suffit (puissance mesurée seulement), le demi-tour part tout seul.
// route.ar = { gpx, l } pendant la descente : le parcours d'origine et sa longueur (nom de la sortie, du groupe, endroit gardé).
const longBase = () => Math.round(route.ar ? route.ar.l : route.length);
// endroit de la montée où se trouve quelqu'un qui redescend (même route) ; profil = vrai : place sur le graphique affiché
const plie = (s, profil) => { const L = route.ar ? route.length / 2 : route.length; return race || s <= L || (profil && route.ar) ? s : Math.max(0, 2 * L - s); };
const DEMI_TOUR_S = 10;
let sommet = null, chronoMontee = null;   // sommet : { reste, dit, vu, tm } tant que le choix est affiché
function sommetOuvre() {
  if (sommet) return;
  if (rideMapOpen()) closeRouteMap();
  paused = true; bike.v = 0; src.setTarget?.(null); src.setGrade(0); climb.level();   // résistance relâchée pendant le choix
  chronoMontee = fanFin(); saveSession(); rec.save();
  const st = sampleAt(route, bike.s);
  $('somTxt').textContent = t('{km} km en {t}', { km: fmt(moy.d / 1000, 1), t: hms(elapsed) }) + ' · ' + fmt(upFait(st)) + ' m D+';
  $('somBas').textContent = t('La descente fait {km} km. Vous pouvez terminer quand vous voulez.', { km: fmt(route.length / 1000, 1) });
  $('somAuto').textContent = ''; $('somPanel').hidden = false;
  jlog('SORTIE', `arrivée au sommet, km ${fmt(bike.s / 1000, 1)} : demi-tour proposé`);
  sommet = { reste: DEMI_TOUR_S, vu: performance.now(), tm: setInterval(sommetTic, 250) };
}
function sommetTic() {
  if (!sommet) return;
  const n = performance.now(), dt = Math.min(1, (n - sommet.vu) / 1000); sommet.vu = n;
  const mesure = realPower() && !document.hidden && $('sosPanel').hidden;
  if (mesure && src.power > 20) sommet.reste -= dt; else sommet.reste = Math.min(DEMI_TOUR_S, sommet.reste + dt * 2);   // on s'arrête de pédaler : le compte remonte
  const txt = mesure ? t('Continuez à pédaler : demi-tour dans {n} s', { n: Math.max(1, Math.ceil(sommet.reste)) }) : '';
  if ($('somAuto').textContent !== txt) $('somAuto').textContent = txt;
  if (sommet.reste <= 0) redescendre();
}
function sommetFerme() { if (!sommet) return; clearInterval(sommet.tm); sommet = null; paused = false; $('somPanel').hidden = true; }
function sommetFinir() { if (!sommet) return; sommetFerme(); finished = true; showFinish(); }
// parcours prolongé par la descente (rechargé avec le même décor) ; rend l'endroit du demi-tour
function redescenteTrace() {
  const g = curGpx, l = route.length, S = route.serie, km = $('startkm').value;
  // la fin d'une trace hésite souvent (GPS à l'arrêt) : on raccourcit un peu si le demi-tour n'est pas reconnu
  let g2 = null; const bout = (r) => r.turns.find(u => Math.abs(u.s - r.length / 2) < 60);
  for (const c of [0, 30, 60, 100]) { const e = allerRetour(g, c); if (bout(buildRoute(e))) { g2 = e; break; } }
  loadRoute(g2 || allerRetour(g)); route.serie = S; route.ar = { gpx: g, l }; $('startkm').value = km;
  return bout(route)?.s ?? route.length / 2;
}
function redescenteFin() {   // retour au parcours d'origine
  if (!route?.ar) return;
  const S = route.serie, km = $('startkm').value; loadRoute(route.ar.gpx); route.serie = S; $('startkm').value = km;
}
async function redescendre() {
  if (!sommet) return;
  sommetFerme(); const j = jump = { was: false }; paused = true;
  $('loadbar').style.width = '0%'; $('loading').hidden = false;
  try {
    await new Promise(r => setTimeout(r, 60));   // l'écran de chargement s'affiche avant le calcul
    if (jump !== j) return;
    const up0 = sampleAt(route, bike.s).up, s0 = bike.s, clock = rideClock0;
    const s = Math.max(0, redescenteTrace() - 20); rideClock0 = clock;   // juste avant le rond-point
    const d = sampleAt(route, s).up - up0; startUp += d; upSaute += d;   // D+ : celui de la montée, ni plus ni moins
    bike.s = s; bike.v = 4; rep.r.decaler(s - s0); rec.setRoute(route); rec.jump(s - s0);
    boars.reset(s); nomades.reset(s); boats.clear(); birds.clear(); bots.reset(); passants.reset(s);
    const st = sampleAt(route, s); lane = laneFor(); placeRider(st); placeCamera(0, true); road.update(s, q.radius + 300, 600);
    const t0 = performance.now();
    for (let k = 0; k < 600; k++) {
      bornAt = -100; setAhead();
      const r = updateTiles(st.x, st.z, 40), rc = (cover.update(terrain, st.x, st.z, q.cover, q.coverD, 12) || 0) + calanquesNear(25);
      r.pending += rc; r.total += rc; $('loadbar').style.width = Math.round(100 * (1 - r.pending / r.total)) + '%';
      if (startReady(r, rc, t0)) break;
      await new Promise(requestAnimationFrame);
      if (jump !== j) return;
    }
    jlog('SORTIE', `demi-tour au sommet : descente de ${fmt((route.length - s) / 1000, 1)} km`);
    toast(t('Demi-tour : bonne descente !'), 4);
  } finally { if (jump === j) { $('loading').hidden = true; paused = j.was; jump = null; if (running) saveSession(); } }
}
$('somOui').addEventListener('click', redescendre);
$('somNon').addEventListener('click', sommetFinir);

let post = null;
const sizeKey = () => `${innerWidth}x${innerHeight}@${renderer.getPixelRatio()}`;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  drawProfile(true); drawMap(true);
}
addEventListener('resize', resize);

// ---------- saisie sur téléphone : le clavier ne doit pas cacher le champ ----------
let typing = false;
{
  const isText = (el) => el && ((el.tagName === 'INPUT' && !/^(checkbox|radio|range|file|button|submit|color)$/.test(el.type)) || el.tagName === 'TEXTAREA');
  const scroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 2) return p; } return null; };
  let offT = 0;
  const reveal = (el) => {
    const vv = window.visualViewport, kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
    document.body.style.setProperty('--kbpad', Math.max(kb + 40, innerHeight * 0.55) + 'px');
    const sc = scroller(el), r = el.getBoundingClientRect();
    const top = (vv ? vv.offsetTop : 0) + Math.min(110, (vv ? vv.height : innerHeight) * 0.2);   // le champ juste sous le haut de l'écran
    if (sc) sc.scrollTop += r.top - top; else el.scrollIntoView({ block: 'start' });
  };
  addEventListener('focusin', (e) => {
    if (!isText(e.target)) return;
    clearTimeout(offT); typing = true;
    if (!phone) return;
    document.body.classList.add('kb');
    const el = e.target; reveal(el); setTimeout(() => document.activeElement === el && reveal(el), 350); setTimeout(() => document.activeElement === el && reveal(el), 800);
  });
  addEventListener('focusout', (e) => {
    if (!isText(e.target)) return;
    offT = setTimeout(() => { if (isText(document.activeElement)) return; typing = false; document.body.classList.remove('kb'); }, 200);
  });
  window.visualViewport?.addEventListener('resize', () => { if (phone && isText(document.activeElement)) reveal(document.activeElement); });
}

// ---------- commandes (clavier et boutons à l'écran) ----------
// ---------- bouton URGENCE : pause, résistance relâchée, appel du numéro choisi ----------
try { $('sosNum').value = localStorage.getItem('simvelo:sos') || '112'; } catch (e) {}
$('sosNum').addEventListener('change', () => { const v = $('sosNum').value.replace(/[^0-9+]/g, ''); $('sosNum').value = v || '112'; try { localStorage.setItem('simvelo:sos', $('sosNum').value); } catch (e) {} });
const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// bouton URGENCE flottant : on le fait glisser au doigt où il gêne le moins (position retenue) ; un simple appui l'ouvre
{
  const b = $('sos'); let st = null, moved = false;
  const place = (x, y) => { const w = b.offsetWidth || 62, h = b.offsetHeight || 62; x = Math.max(4, Math.min(innerWidth - w - 4, x)); y = Math.max(4, Math.min(innerHeight - h - 4, y)); b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.right = 'auto'; b.classList.add('placed'); return [x, y]; };
  const restore = () => { try { const p = JSON.parse(localStorage.getItem('simvelo:sosPos') || 'null'); if (p) place(p[0] * innerWidth, p[1] * innerHeight); } catch (e) {} };
  restore(); addEventListener('resize', restore);
  b.addEventListener('pointerdown', (e) => { const r = b.getBoundingClientRect(); st = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY }; moved = false; b.setPointerCapture(e.pointerId); });
  b.addEventListener('pointermove', (e) => { if (!st) return; if (!moved && Math.hypot(e.clientX - st.x0, e.clientY - st.y0) < 10) return; moved = true; b.classList.add('drag'); place(e.clientX - st.dx, e.clientY - st.dy); });
  b.addEventListener('pointerup', () => { if (moved) { const r = b.getBoundingClientRect(); try { localStorage.setItem('simvelo:sosPos', JSON.stringify([r.left / innerWidth, r.top / innerHeight])); } catch (e) {} } b.classList.remove('drag'); st = null; });
  b.addEventListener('click', (e) => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
}
// 11.03 : fenêtres flottantes (glisser à la souris ou au doigt pendant la sortie, Réglages > Affichage pour tout remettre)
initPanels(); bdoPlaces();
addEventListener('flpanels', () => { if (route) { drawProfile(true); drawMap(true); } });
$('flReset').addEventListener('click', () => { resetPanels(); toast(t('Fenêtres remises à leur place.'), 3); });
// URGENCE en 2 appuis : SOS, puis « Alerter maintenant » = SMS au proche (envoyé tout seul dans l'appli Android) + appel
const sosNative = () => window.Capacitor?.Plugins?.SimVelo;
const sosNum = () => ($('sosNum').value || '112').replace(/[^0-9+]/g, '') || '112';
const sosKinNum = () => ($('sosKin').value || '').replace(/[^0-9+]/g, '');
const sosMailVal = () => { const v = ($('sosMail').value || '').trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : ''; };
// 11.44 : e-mail automatique au proche par le serveur (en secours, sur tous les appareils) ; une fois par alerte
let sosMailEnvoye = false;
async function sosMailEnvoyer() {
  const email = sosMailVal(); if (!email || sosMailEnvoye) return null; sosMailEnvoye = true;
  const ok = await sosEnvoyerEmail(convSrv(), { email, adresse: ($('sosAddr').value || '').trim(), pos: sosPos, nom: $('mpName').value.trim() || $('crsName').value.trim(), langue: LANG });
  if (!ok) sosMailEnvoye = false;
  return ok;
}
let sosSansSms = false;   // appli Google Play : le SMS s'ouvre déjà écrit au lieu de partir tout seul
sosNative()?.sosStatus?.().then((r) => { sosSansSms = r?.smsPossible === false; }).catch(() => {});
let sosPos = null;   // dernière position connue (lien carte dans le SMS)
async function sosLocate() {
  sosPos = null;
  try { const P = sosNative(); if (P?.lastLocation) { const r = await P.lastLocation(); if (r && r.lat != null) { sosPos = r; return; } } } catch (e) {}
  try {   // navigateur : seulement si la localisation est déjà autorisée (jamais de question pendant une urgence)
    const st = await navigator.permissions?.query({ name: 'geolocation' });
    if (st?.state === 'granted') navigator.geolocation.getCurrentPosition((p) => { sosPos = { lat: p.coords.latitude, lon: p.coords.longitude }; }, () => {}, { maximumAge: 600000, timeout: 4000 });
  } catch (e) {}
}
function sosMsg() {
  const addr = ($('sosAddr').value || '').trim();
  return t('ALERTE : malaise pendant ma séance de vélo. J\'ai besoin d\'aide.') + (addr ? ' ' + t('Adresse : {a}', { a: addr.replace(/\s*\n\s*/g, ', ') }) : '')
    + (sosPos ? ' ' + t('Position : {u}', { u: `https://maps.google.com/?q=${(+sosPos.lat).toFixed(5)},${(+sosPos.lon).toFixed(5)}` }) : '');
}
function sosSmsHref() { const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); return 'sms:' + sosKinNum() + (ios ? '&' : '?') + 'body=' + encodeURIComponent(sosMsg()); }
function sosRelache() {
  if (running && !paused) ACT.pause();
  if (src === trainer && trainer.connected) { trainer.setTarget(0); trainer.setRoadFeel(0, 0); }   // plus aucune résistance
}
$('sos').addEventListener('click', () => {   // 11.57 (Patrick) : la sortie continue ; pause et résistance relâchée seulement si l'alerte part vraiment
  const n = sosNum(), kin = sosKinNum(), addr = ($('sosAddr').value || '').trim();
  $('sosShow').textContent = n;
  $('sosAddrBox').hidden = !addr; $('sosAddrShow').textContent = addr;
  const mail = sosMailVal(); sosMailEnvoye = false;
  // 11.44 : sur PC / Mac / Windows, « Alerter maintenant » aussi (WhatsApp pré-rempli + e-mail automatique), s'il y a un proche
  $('sosGo').hidden = !phone && !kin && !mail; $('sosPc').hidden = phone;
  $('sosTxt').textContent = phone ? (kin ? (sosSansSms ? t('Un appui : appel du {n}, puis SMS déjà écrit à envoyer à votre proche.', { n }) : t('Un appui : SMS à votre proche avec l\'adresse et la position, puis appel du {n}.', { n })) : t('Un appui : appel du {n}.', { n }))
    : (kin || mail) ? [kin ? t('Un appui : WhatsApp s\'ouvre avec le message et la position déjà écrits, appuyez sur Envoyer.') : '', mail ? t('Un e-mail part tout seul à votre proche.') : ''].filter(Boolean).join(' ') : t('Appeler le numéro d\'urgence ?');
  $('sosSms').hidden = true; $('sosWa').hidden = true; $('sosDone').hidden = true;
  $('sosKinPc').hidden = phone || !kin; $('sosKinPc').textContent = kin ? t('Proche à prévenir : {n}', { n: kin }) : '';
  $('sosPanel').hidden = false;
  sosLocate();
});
$('sosGo').addEventListener('click', async () => {
  sosRelache();
  const n = sosNum(), kin = sosKinNum(), P = sosNative(), done = $('sosDone');
  done.hidden = false; done.textContent = t('Alerte en cours…');
  const mailP = sosMailEnvoyer();   // e-mail au proche en même temps (si renseigné), sans attendre
  const mailFin = () => mailP.then((ok) => { if (ok === null) return; done.textContent += ' ' + (ok ? t('✓ E-mail envoyé au proche.') : t('E-mail non envoyé (pas de réseau ?).')); });
  if (!phone) {   // 11.44 : ordinateur (pas de carte SIM) → WhatsApp pré-rempli + e-mail, et le numéro à composer sur le téléphone
    if (kin) { const u = lienWhatsApp(kin, sosMsg(), LANG); $('sosWa').href = u; $('sosWa').hidden = false; window.open(u, '_blank', 'noopener'); }
    done.textContent = (kin ? t('WhatsApp s\'ouvre : appuyez sur Envoyer.') + ' ' : '') + t('Appelez le {n} avec votre téléphone.', { n });
    mailFin(); return;
  }
  if (P?.sos) {
    let r = {}, smsPossible;
    // autorisations manquantes : demandées tout de suite (une seule fois, ensuite tout part sans question)
    try { const st = await P.sosStatus(); smsPossible = st.smsPossible; if (!((st.sms || st.smsPossible === false) && st.call)) { done.textContent = st.smsPossible === false ? t('Autorisez Téléphone, l\'appel part juste après.') : t('Autorisez SMS et Téléphone, l\'alerte part juste après.'); await P.sosPrepare(); } } catch (e) {}
    try { r = await P.sos({ num: n, kin, text: sosMsg() }); } catch (e) { r = {}; }
    const sansSms = kin && !r.sms && smsPossible === false;   // version Google Play : SMS déjà écrit, à envoyer d'un appui
    done.textContent = (kin && !sansSms ? (r.sms ? t('✓ SMS envoyé à {k}.', { k: kin }) + ' ' : t('SMS non envoyé (autorisation manquante).') + (r.smsErr ? ' (' + r.smsErr + ')' : '') + ' ') : '') + (r.call === 'dialer' ? t('Appuyez sur le bouton vert pour appeler le {n}.', { n }) : t('Appel du {n}…', { n })) + (sansSms ? ' ' + t('Ensuite : « SMS à un proche » (message déjà écrit).') : '');
    if (kin && !r.sms) { $('sosSms').href = sosSmsHref(); $('sosSms').hidden = false; }
    mailFin(); return;
  }
  if (window.SIMVELO_APP === 'android') done.textContent = t('Appli Android trop ancienne : installez le nouvel APK pour l\'envoi direct du SMS.') + ' ';
  // navigateur : l'appel d'abord ; le SMS pré-rempli reste à un appui en revenant
  if (kin) { $('sosSms').href = sosSmsHref(); $('sosSms').hidden = false; }
  done.textContent = (window.SIMVELO_APP === 'android' ? done.textContent : '') + (kin ? t('Appel du {n}… Ensuite : « SMS à un proche » (message déjà écrit).', { n }) : t('Appel du {n}…', { n }));
  const mailO = sosMailVal() ? await Promise.race([mailP, new Promise((ok) => setTimeout(ok, 2500))]) : null;   // l'e-mail a le temps de partir avant l'appel
  if (mailO != null) done.textContent += ' ' + (mailO ? t('✓ E-mail envoyé au proche.') : t('E-mail non envoyé (pas de réseau ?).'));
  location.href = 'tel:' + n;
});
// appli Android : autorisations demandées à l'avance (SMS direct, appel, position), jamais pendant l'urgence
async function sosPrepUI(ask) {
  const P = sosNative(), box = $('sosAuto'); if (!box) return;
  box.hidden = !P?.sosPrepare; if (!P?.sosPrepare) return;
  let r = {}; try { r = ask ? await P.sosPrepare() : await P.sosStatus(); } catch (e) {}
  if (r.smsPossible === false) {   // version Google Play : pas d'envoi direct de SMS
    $('sosAutoSt').textContent = t('En cas d\'alerte : appel, e-mail envoyé tout seul (si l\'adresse est remplie), et SMS déjà écrit à envoyer d\'un appui.');
    $('sosAutoBtn').textContent = t('Autoriser l\'appel direct'); $('sosAutoBtn').hidden = !!r.call; return;
  }
  const ok = r.sms && r.call;
  $('sosAutoSt').textContent = ok ? t('✓ SMS envoyé automatiquement au proche, appel direct.') : t('Pas encore autorisé : le SMS ne partira pas tout seul.') + ' ' + t('Si Android refuse (« paramètres restreints ») : Paramètres > Applications > BRIKO-RIDE ULTRA > menu ⋮ en haut à droite > « Autoriser les paramètres restreints », puis Autorisations > SMS > Autoriser.');
  $('sosAutoBtn').hidden = ok;
}
$('sosAutoBtn')?.addEventListener('click', () => sosPrepUI(true));
setTimeout(async () => {
  await sosPrepUI(false);
  // appli Android : au premier lancement (proche déjà renseigné), on demande les autorisations une fois pour toutes
  const P = sosNative(); if (!P?.sosPrepare || !sosKinNum()) return;
  try { if (localStorage.getItem('simvelo:sosAsked')) return; localStorage.setItem('simvelo:sosAsked', '1'); } catch (e) { return; }
  sosPrepUI(true);
}, 2500);
$('sosKin').addEventListener('change', () => { if (sosKinNum() && sosNative()?.sosPrepare) sosPrepUI(true); });
for (const [id, key] of [['sosKin', 'simvelo:sosKin'], ['sosAddr', 'simvelo:sosAddr'], ['sosMail', 'simvelo:sosMail']]) {
  try { $(id).value = localStorage.getItem(key) || ''; } catch (e) {}
  $(id).addEventListener('change', () => { try { localStorage.setItem(key, $(id).value.trim()); } catch (e) {} });
}
// bouton SOS masquable (case dans Contacts d'urgence) : seuls les boutons disparaissent, la page garde l'alerte
$('sosBtn').addEventListener('change', () => { document.body.classList.toggle('sanssos', !$('sosBtn').checked); });
// ---------- menu : 5 pages et leurs sous-pages (Patrick, 2026-12-26) ----------
// Une page = <section class="tab" data-tab>, une sous-page a en plus data-parent. « Retour » (ou la touche Retour du téléphone)
// ramène à la page d'où l'on vient. L'appli s'ouvre toujours sur « Rouler ».
let pageAvant = null, pageCur = null;
function showTab(name) {
  const sec = document.querySelector(`section.tab[data-tab="${name}"]`);
  if (!sec) return name === 'rouler' ? undefined : showTab('rouler');
  const parent = sec.dataset.parent, avant = pageCur;
  if (parent && avant && avant !== name) { if (!document.querySelector(`section.tab[data-tab="${avant}"]`).dataset.parent) pageAvant = avant; } else if (!parent) pageAvant = null;
  pageCur = name; $('menu').dataset.page = name;
  for (const x of document.querySelectorAll('section.tab')) x.hidden = x !== sec;
  const barre = matchMedia('(min-width:1000px) and (min-height:600px) and (hover:hover) and (pointer:fine)').matches && $('sosBtn').checked;   // « Urgence » n'est dans la barre que sur ordinateur, et si le bouton SOS n'est pas masqué
  const on = name === 'urgence' && barre ? name : parent || name;
  for (const b of document.querySelectorAll('.mnav button')) { const o = b.dataset.tab === on; b.classList.toggle('on', o); b.setAttribute('aria-selected', o); }
  $('mTitre').textContent = t(sec.dataset.titre); $('mRetour').hidden = !parent;
  document.querySelector('#menu .mbody').scrollTop = 0;
  try { if (parent && !history.state?.sous) history.pushState({ sous: 1 }, ''); else if (!parent && history.state?.sous) history.back(); } catch (e) {}
  menuEtats();
  if (name === 'courses') { coursesUI?.charger(); raids?.charger(); rappels?.charger(); }
  if (name === 'parcours') circuits.verifier();
  if (name === 'parcours' && avant !== name) drawLib();   // endroit où l'on s'est arrêté dans chaque tronçon
}
function menuRetour() {
  if (pageCur === 'circuits' && circuits.retour()) return showTab(pageCur);   // d'un dossier de circuits à la liste des dossiers
  const sec = document.querySelector(`section.tab[data-tab="${pageCur}"]`); if (sec?.dataset.parent) showTab(pageAvant || sec.dataset.parent);
}
// après un choix fait dans « Parcours » : retour à la page de départ, où attend le bouton Rouler
const parcoursChoisi = () => { if (!running && pageCur === 'parcours') showTab('rouler'); };
// deuxième ligne des boutons du menu : ce qui est réglé en ce moment
function menuEtats() {
  { const S = route?.serie, el = $('rtronc'); el.hidden = !S;   // parcours en tronçons : lequel, et d'où l'on part
    if (S) el.textContent = t('Tronçon {n}/{tot} · départ au km {k}', { n: S.n, tot: S.total, k: fmt((S.km0 || 0) + (parseFloat($('startkm').value) || 0), 1) }); }
  if ($('menu').hidden) return;
  const choix = (id) => ($(id).selectedOptions[0]?.textContent || '').replace(/\s*\(.*\)/, '').trim(), kg = (id) => fmt(parseFloat($(id).value) || 0, (parseFloat($(id).value) || 0) % 1 ? 1 : 0) + ' kg';
  const app = [[trainer, 'Home-trainer'], [hrm, 'Ceinture cardio']], plus = [[pm, 'Pédales'], [cadS, 'Cadence'], [{ connected: zr.count > 0 }, 'Manettes'], [climb, 'CLIMB'], [{ connected: alpineSuit() }, 'Alpine']];
  const lies = (l) => l.filter(([a]) => a.connected).map(([, n]) => t(n)).join(' · '), tous = lies([...app, ...plus]), autres = lies(plus);
  let proche = false; try { proche = !!($('sosKin').value.trim() || $('sosMail').value.trim()); } catch (e) {}
  const E = {
    materiel: [tous ? '✓ ' + tous : t('Aucun appareil connecté'), !!tous],
    autres: [autres ? '✓ ' + autres : t('Pédales, cadence, manettes, pente'), !!autres],
    seance: [choix('prog')], decor: [[choix('tod'), choix('wx'), choix('sndMode')].join(' · ')],
    poids: [t('Vous : {c}, vélo : {v}', { c: kg('mass'), v: kg('bmass') }) + (parseFloat($('bags').value) > 0 ? ' · ' + t('sacoches : {s}', { s: kg('bags') }) : '')],
    vitesses: [t('Pentes ressenties') + ' : ' + choix('difficulty')],
    groupe: group.active && !group.openRoom ? ['✓ ' + $('mpGroup').value, true] : [t('Même nom de groupe, même parcours')],
    compte: jeton() ? ['✓ ' + ($('acctMail').textContent || t('Connecté')), true] : [t('Retrouver ses parcours partout')],
    urgence: proche ? ['✓ ' + t('Proche enregistré'), true] : [t('Proche à prévenir, adresse, bouton SOS')],
  };
  for (const el of document.querySelectorAll('#menu [data-etat]')) { const e = E[el.dataset.etat]; if (!e) continue; if (el.textContent !== e[0]) el.textContent = e[0]; el.classList.toggle('ok', !!e[1]); }
  $('rowCompte').hidden = $('acctBox').hidden;
}
for (const b of document.querySelectorAll('.mnav button[data-tab]')) b.addEventListener('click', () => showTab(b.dataset.tab));
const circuits = initCircuits({   // circuits Premium : bouton visible seulement si le serveur en propose
  serveur: () => convSrv(), jeton: () => jeton(), ouvrir: showTab, telecharger: (u, f) => dlPack(u, f, true), resume: (p) => ({ km: packKm(p), ...packMeta(p) }),
  importer: (F) => ajouterFichiers(F), retirer: (ids) => retirerLib(ids), enRoute: () => running, charger: async (id, nom) => { await openLib(id); showTab('rouler'); toast(t('« {n} » est prêt.', { n: nom }), 4); },
});
for (const b of document.querySelectorAll('#menu [data-aller]')) b.addEventListener('click', () => showTab(b.dataset.aller));
$('mRetour').addEventListener('click', menuRetour);
for (const b of [document.querySelector('.msos'), $('sosOuvrir')]) b.addEventListener('click', () => $('sos').click());   // même alerte en 2 appuis que pendant la sortie
addEventListener('popstate', () => { if (!history.state?.sous) menuRetour(); });
queueMicrotask(() => { showTab(new URLSearchParams(location.search).get('tab') || 'rouler'); setInterval(menuEtats, 1000); });   // après la création des appareils et du groupe
$('sosNo').addEventListener('click', () => { $('sosPanel').hidden = true; });
// rouler au feeling : tous les compteurs cachés (réglage #nohud retenu, bouton 👁 ou touche H pendant la sortie)
function feelApply(msg) {
  const on = $('nohud').checked; $('hud').classList.toggle('feel', on);
  $('feelbtn').setAttribute('aria-label', t(on ? 'Montrer les compteurs' : 'Cacher les compteurs'));
  if (msg && running) toast(t(on ? 'Compteurs cachés : roulez au feeling. 👁 (ou H) pour les revoir.' : 'Compteurs affichés.'), 3);
}
$('nohud').addEventListener('change', () => { feelApply(false); saveUI(); });
// ---------- photos et vidéos pendant la sortie (Strava ne permet pas de les envoyer : Partager / Enregistrer à la fin) ----------
const capInfo = () => ({ km: Math.round(bike.s / 100) / 10, route: route?.name || '' });
// compteurs dessinés sur la photo / la vidéo (les vrais compteurs sont en HTML, hors de l'image 3D) : choix Patrick, par défaut
captures.overlay = (ctx, W, H) => {
  if (!$('capHud').checked) return;
  const k = Math.max(0.5, Math.min(H / 720, W / 500)), txt = (id) => ($(id)?.textContent || '').trim();
  const box = (x, y, w, h) => { ctx.save(); ctx.fillStyle = 'rgba(12,20,24,0.62)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 14 * k); ctx.fill(); ctx.restore(); };
  const font = (px, w = 700) => `${w} ${Math.round(px * k)}px Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
  const put = (s, x, y, px, col = '#fff', w = 700, al = 'left') => { ctx.font = font(px, w); ctx.fillStyle = col; ctx.textAlign = al; ctx.fillText(s, x, y); return ctx.measureText(s).width; };
  ctx.textBaseline = 'alphabetic';
  if (bdoActif()) { dessiner(ctx, W, k, bdo.places, bdoD, fmt); ctx.textAlign = 'left'; ctx.globalAlpha = 0.85; put('BRIKO-RIDE ULTRA', W - 16 * k, H - 16 * k, 16, '#f6c945', 800, 'right'); ctx.globalAlpha = 1; return; }
  // à gauche : vitesse, puissance, cadence, pente, cardio
  const x0 = 14 * k, y0 = 14 * k, w0 = 250 * k, hr = !$('hrbox').hidden && txt('hr') !== '0';
  box(x0, y0, w0, 128 * k);
  let wx = put(txt('spd'), x0 + 16 * k, y0 + 56 * k, 50); put(t('km/h'), x0 + 18 * k, y0 + 76 * k, 14, '#cfd6d8', 500);
  wx = put(txt('pwr'), x0 + 150 * k, y0 + 40 * k, 28, '#f6c945'); put('W', x0 + 154 * k + wx, y0 + 40 * k, 14, '#f6c945', 500);
  wx = put(txt('grd'), x0 + 150 * k, y0 + 80 * k, 24); put('%', x0 + 153 * k + wx, y0 + 80 * k, 14, '#cfd6d8', 500);
  wx = put(txt('cadv'), x0 + 16 * k, y0 + 112 * k, 24, '#5ad17a'); put(t('tr/min'), x0 + 20 * k + wx, y0 + 112 * k, 14, '#cfd6d8', 500);
  if (hr) { wx = put('♥ ' + txt('hr'), x0 + 150 * k, y0 + 112 * k, 22, '#ff6b6b'); put('bpm', x0 + 154 * k + wx, y0 + 112 * k, 13, '#cfd6d8', 500); }
  // à droite : km, D+, altitude, temps
  const rows = [[t('Roulé'), txt('dist') + ' km'], ['D+', txt('dplus') + ' m'], [t('Altitude'), txt('alt') + ' m'], [t('Temps'), txt('time')]];
  const w1 = 200 * k, x1 = W - w1 - 14 * k; box(x1, y0, w1, 128 * k);
  rows.forEach(([l, v], i) => { put(l, x1 + 14 * k, y0 + (32 + i * 28) * k, 14, '#cfd6d8', 500); put(v, x1 + w1 - 14 * k, y0 + (32 + i * 28) * k, 19, '#fff', 700, 'right'); });
  // signature
  ctx.globalAlpha = 0.85; put('BRIKO-RIDE ULTRA', W - 16 * k, H - 16 * k, 16, '#f6c945', 800, 'right'); ctx.globalAlpha = 1;
};
// boutons 📷 / 🎥 masquables (Réglages > Affichage) ; un film en cours garde le sien jusqu'à la fin, pour pouvoir l'arrêter
function capBtnsUi() {
  const on = $('capBtns').checked;
  $('ctrls').querySelector('[data-act=photo]').hidden = !on; $('vidbtn').hidden = !on && !captures.rec;
}
$('capBtns').addEventListener('change', capBtnsUi);
$('capAuto').closest('label').hidden = !captures.autoMode;
// capture prise : enregistrée tout de suite dans l'appareil quand c'est possible, sinon gardée pour la fin de la sortie
async function capGarde(c) {
  const ph = c.kind === 'photo', mode = $('capAuto').checked ? await captures.autoSave(c) : '';
  toast(t(mode === 'galerie' ? (ph ? '📷 Photo enregistrée dans la galerie' : '🎥 Vidéo enregistrée dans la galerie')
    : mode ? (ph ? '📷 Photo enregistrée dans les téléchargements' : '🎥 Vidéo enregistrée dans les téléchargements')
    : ph ? '📷 Photo gardée pour la fin de la sortie' : '🎥 Vidéo gardée pour la fin de la sortie'), 2);
  if (!running || finished) capShow();   // film fini après l'arrivée : la liste de fin est déjà à l'écran
}
async function capPhoto() {
  const fl = $('capFlash'); fl.hidden = false; fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); setTimeout(() => { fl.hidden = true; }, 450);
  try { capGarde(await captures.photo(capInfo())); }
  catch (e) { toast(t('Photo impossible : {m}', { m: e.message }), 3); }
}
let capVidT = 0;
function capVidUi() {
  const b = $('vidbtn'), r = captures.rec;
  b.classList.toggle('filming', !!r);
  b.textContent = r ? '⏹ ' + Math.min(30, Math.floor((Date.now() - r.t0) / 1000)) + ' s' : '🎥';
  clearTimeout(capVidT); if (r) capVidT = setTimeout(capVidUi, 500);
  capBtnsUi();
}
function capVideo() {
  if (captures.filming) { captures.stopVideo(); return; }
  let son = null; try { son = amb.recTrack(); } catch (e) {}
  const ok = captures.startVideo(canvas, capInfo(), (c) => { capVidUi(); if (c) capGarde(c); }, son);
  if (!ok) { toast(t('Vidéo impossible sur cet appareil'), 3); return; }
  toast(t('🎥 Film en cours (30 s au plus) : appuyez encore pour arrêter'), 3); capVidUi();
  $('ctrls').classList.add('open'); clearTimeout(ctrlT);   // garder le bouton d'arrêt visible
}
// ⤓ / « Tout enregistrer » : appli Android = directement dans la galerie (album BRIKO-RIDE ULTRA)
async function capSave(list, box) {
  let st = box.querySelector('.capst');
  if (!st) { st = document.createElement('p'); st.className = 'lab capst'; st.style.cssText = 'color:#8be39a;font-weight:600'; box.querySelector('.devrow').after(st); }
  const say = (m) => { st.textContent = m; st.hidden = !m; };
  if (captures.gallery) say(t('Enregistrement…'));
  try {
    const r = await captures.saveAll(list);
    if (r.gallery) await captures.marquer(list, 'galerie');
    say(r.gallery ? (r.gallery > 1 ? t('✅ {n} fichiers enregistrés dans la galerie du téléphone (album BRIKO-RIDE ULTRA)', { n: r.gallery }) : t('✅ Enregistré dans la galerie du téléphone (album BRIKO-RIDE ULTRA)')) : '');
  } catch (e) { say(''); alert(t('Enregistrement impossible : {m}', { m: e.message || e })); }
}
// vignettes à la fin de la sortie et dans « Dernière sortie »
async function capShow() {
  const p = rec.pts, w = visiteT || (p.length ? [p[0][0], p[p.length - 1][0]] : null), list = w ? await captures.list(w[0] - 10000, w[1] + 120000) : [];
  if (visiteT && list.length && $('ride').hidden) { $('ride').hidden = false; $('ridetxt').textContent = '📷 ' + list.length; }   // photos d'une visite, sans sortie gardée
  for (const id of ['capBox', 'capBox2']) {
    const box = $(id); if (!box) continue;
    box.hidden = !list.length; if (!list.length) continue;
    const grid = box.querySelector('.capgrid'); grid.textContent = '';
    for (const c of list) {
      const d = document.createElement('div'); d.className = 'capit';
      const url = URL.createObjectURL(c.blob);
      const m = document.createElement(c.kind === 'photo' ? 'img' : 'video'); m.src = c.kind === 'video' ? url + '#t=0.5' : url;
      if (c.kind === 'video') {   // appui : lecture / pause (sans les commandes, trop serrées dans une vignette)
        m.muted = true; m.playsInline = true; m.preload = 'metadata'; m.loop = true;
        const pl = document.createElement('span'); pl.className = 'capplay'; pl.textContent = '▶'; d.append(pl);
        m.onclick = () => { if (m.paused) { m.play().catch(() => {}); pl.hidden = true; } else { m.pause(); pl.hidden = false; } };
      } else m.onclick = () => window.open(url, '_blank');
      const km = document.createElement('span'); km.className = 'capkm'; km.textContent = (c.kind === 'video' ? '🎥 ' : '') + (c.km != null ? 'km ' + fmt(c.km, 1) : '');
      const sv = document.createElement('button'); sv.type = 'button'; sv.className = 'capsv'; sv.textContent = '⤓'; sv.title = t('Enregistrer');
      sv.onclick = () => capSave([c], box);
      const del = document.createElement('button'); del.type = 'button'; del.className = 'capdel'; del.textContent = '✕'; del.title = t('Supprimer');
      del.onclick = async () => { if (!confirm(t('Supprimer cette capture ?'))) return; await captures.remove(c.id); capShow(); };
      d.append(m, km, sv, del); grid.append(d);
    }
    box.querySelector('.capn').textContent = t('📷 Vos captures ({n})', { n: list.length });
    const sh = box.querySelector('.capshare');
    sh.hidden = !navigator.share && !captures.native;
    const err = (e) => alert(t('Enregistrement impossible : {m}', { m: e.message || e }));
    sh.onclick = async () => { try { if (!(await captures.share(list))) await captures.saveAll(list); } catch (e) { err(e); } };
    // déjà enregistrées automatiquement : on le dit, et « Tout enregistrer » ne propose que le reste (⤓ reste sur chaque vignette)
    const reste = list.filter((c) => !c.auto), deja = list.filter((c) => c.auto), all = box.querySelector('.capall'), au = box.querySelector('.capauto');
    au.hidden = !deja.length;
    au.textContent = !deja.length ? '' : t(deja.some((c) => c.auto === 'galerie') ? '✅ Déjà enregistrées dans la galerie, album BRIKO-RIDE ULTRA ({n})' : '✅ Déjà enregistrées dans le dossier Téléchargements ({n})', { n: deja.length });
    all.hidden = !reste.length; all.onclick = () => capSave(reste, box);
  }
}
const ACT = {
  feel() { $('nohud').checked = !$('nohud').checked; feelApply(true); saveUI(); },
  tv() { openTvPanel(); },
  voix() { cafeVoix(); },
  ban() { banEnvoi(); },
  kit() { kitOpen(); },
  photo() { capPhoto(); },
  video() { capVideo(); },
  snd() { amb.unlock(); amb.muted = !amb.muted; amb.save(); sndUi(); },
  pause() {
    if (sommet) return;   // au sommet, on attend déjà le choix
    if (jump) { jump.was = !jump.was; $('pause').hidden = !jump.was; $('pausebtn').textContent = t(jump.was ? 'Reprendre' : 'Pause'); return; }   // pendant un saut : appliqué à la fin du chargement
    paused = !paused; $('pause').hidden = !paused; $('pausebtn').textContent = t(paused ? 'Reprendre' : 'Pause'); if (paused) { saveSession(); if (acctReady) pushSettings(convSrv(), true); } },
  cam() { camMode = (camMode + 1) % CAMS.length; $('cam').textContent = t(CAMS[camMode].name); placeCamera(0, true); lookHint(); saveUI(); },
  stop() {
    if (sommet) { sommetFinir(); return; }
    if (!paused) ACT.pause();
    stopUi(); const on = stvPret();
    $('stopStv').hidden = !on; $('stopYes').classList.toggle('sobre', on); $('stopYes').textContent = t(on ? 'Terminer sans envoyer' : 'Terminer');
    $('stopTxt').textContent = t(on ? 'Elle est enregistrée : vous verrez le résumé dans les deux cas.' : "Elle est enregistrée : vous verrez le résumé et pourrez l'envoyer sur Strava.");
    $('stopPanel').hidden = false; $('stopRace').hidden = !(race && !finished);
  },
  camPrev() { camMode = (camMode + CAMS.length - 1) % CAMS.length; $('cam').textContent = t(CAMS[camMode].name); placeCamera(0, true); lookHint(); saveUI(); },
  skip() { if (wk && !wk.done) { wk.skip(); } },
  up(big) { if (!(wk && !wk.done && wk.target() != null) && vgActive()) { shift(+1); return; } if (wk && !wk.done && wk.target() != null) { wkBias = Math.min(0.3, wkBias + 0.02); toast(t('Intensité {v} %', { v: (wkBias >= 0 ? '+' : '') + Math.round(wkBias * 100) })); return; } if (src === kbd) kbd.power = Math.min(1500, kbd.power + (big ? 50 : 10)); },
  down(big) { if (!(wk && !wk.done && wk.target() != null) && vgActive()) { shift(-1); return; } if (wk && !wk.done && wk.target() != null) { wkBias = Math.max(-0.3, wkBias - 0.02); toast(t('Intensité {v} %', { v: (wkBias >= 0 ? '+' : '') + Math.round(wkBias * 100) })); return; } if (src === kbd) kbd.power = Math.max(0, kbd.power - (big ? 50 : 10)); },
  menu() { sommetFerme(); if (race && running && !finished && !confirm(t('Quitter la course ? Vous serez classé à la distance parcourue.'))) return; raceEnd(); if (running) setTimeout(acctSync, 3000); presence.fin(); cafeRide.fin(cafeResume()); $('sos').hidden = true; if (running && visite) { restorePos(); $('startkm').value = Math.floor(bike.s / 100) / 10; visiteFinie(); } else if (running) { saveSession(); restorePos(); rec.save(); if (raids?.en && !finished) raids.finir(); showRide(); if (!tvMode && rec.pts.length >= 120 && showSummary($('sumMenu'))) sumF.ouvrir(); } if (running) jlog('SORTIE', `retour au menu au km ${fmt(bike.s / 1000, 1)}`); alive(false); running = false; paused = false; $('hud').hidden = true; $('pause').hidden = true; $('menu').hidden = false; redescenteFin(); showTab('rouler'); $('pausebtn').textContent = t('Pause'); },
};
let ctrlT = 0, mpOpen = false;
$('ctrls').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  clearTimeout(ctrlT);
  if (b.dataset.act === 'more') { $('ctrls').classList.toggle('open'); }
  else if (running) { ACT[b.dataset.act](e.shiftKey); b.blur(); }
  if ($('ctrls').classList.contains('open')) ctrlT = setTimeout(() => $('ctrls').classList.remove('open'), 6000);   // se replie tout seul
});
// le clavier ne compte que pendant la sortie (pas dans le menu), quel que soit l'élément qui a le focus
const onKey = (e) => {
  if (e.key === 'Escape' && fenetres.some((f) => f.fermer())) { e.preventDefault(); return; }   // avant : Échap quittait la sortie
  if (routeMapOpen() && (e.key === 'Escape' || (e.code === 'KeyM' && rideMapOpen()))) { closeRouteMap(); e.preventDefault(); return; }
  if (!running || !$('menu').hidden || tvMode) return;
  const k = e.code || e.key;
  if (k === 'Space' || e.key === ' ') { ACT.pause(); e.preventDefault(); }
  else if (k === 'KeyC' || e.key === 'c' || e.key === 'C') ACT.cam();
  else if (k === 'KeyS') ACT.snd();
  else if (k === 'KeyL') { if (!feuxAuto() && feuxPris()) feuxRegle(!feuxOn); }
  else if (k === 'ArrowUp') { ACT.up(e.shiftKey); e.preventDefault(); }
  else if (k === 'ArrowDown') { ACT.down(e.shiftKey); e.preventDefault(); }
  else if ((k === 'ArrowLeft' || k === 'ArrowRight') && canLook() && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { regard[k === 'ArrowLeft' ? 'left' : 'right'] = true; e.preventDefault(); }
  else if (k === 'KeyB') bike.brake = true;
  else if (k === 'KeyH') ACT.feel();
  else if (k === 'KeyF') document.documentElement.requestFullscreen?.().catch(() => {});
  else if (k === 'Escape' || k === 'KeyM') ACT.menu();
  else { const presets = { Digit0: 0, Digit1: 100, Digit2: 150, Digit3: 200, Digit4: 250, Digit5: 300, Digit6: 400, Digit7: 600, Numpad0: 0, Numpad1: 100, Numpad2: 150, Numpad3: 200, Numpad4: 250, Numpad5: 300, Numpad6: 400, Numpad7: 600 };
    if (k in presets && src === kbd) kbd.power = presets[k]; }
};
addEventListener('keydown', onKey, true);
canvas.addEventListener('pointerdown', () => { window.focus(); });
addEventListener('keyup', (e) => { if (e.code === 'KeyB') bike.brake = false; if (e.code === 'ArrowLeft') regard.left = false; if (e.code === 'ArrowRight') regard.right = false; });
// 12.14 : tourner la tête en vue cycliste ; 12.29 (Patrick) : dans toutes les vues. Seule l'image réagit : les fenêtres posées dessus gardent leur propre glissé (floating.js)
const canLook = () => running && !tvMode && $('menu').hidden;
canvas.addEventListener('pointerdown', (e) => { if (e.button > 0 || !e.isPrimary || !canLook()) return; regard.start(e.pointerId, e.clientX, innerWidth); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} });
canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) regard.end(e.pointerId); else regard.move(e.pointerId, e.clientX); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, (e) => regard.end(e.pointerId));
addEventListener('blur', () => regard.release());
// le geste est expliqué les 3 premières fois qu'on change de vue
function lookHint() {
  if (!running) return;
  try { const n = +localStorage.getItem('simvelo:regardAide2') || 0; if (n >= 3) return; localStorage.setItem('simvelo:regardAide2', n + 1); } catch (e) { return; }
  toast(t(matchMedia('(pointer:coarse)').matches ? 'Glissez le doigt sur l\'image pour regarder autour de vous' : 'Glissez l\'image à la souris, ou touches ← →, pour regarder autour de vous'), 5);
}

// en groupe : au départ, rejoindre directement un copain qui roule déjà sur ce parcours, ou partir du km choisi
function groupStartChoices() {
  if (!group.active || group.openRoom || race || !route) return [];
  const myR = routeTag();
  return [...group.peers.values()].filter(p => !(p.r && myR && p.r !== myR) && p.fin == null && p.shown > 20 && p.shown < route.length - 50)
    .sort((a, b) => (a.paused - b.paused) || b.shown - a.shown).slice(0, 3);
}
function showGroupStart(list) {
  const box = $('grpStart'), btns = $('grpStartBtns'), km0 = Math.max(0, parseFloat($('startkm').value) || 0);
  $('grpStartTxt').textContent = list.length > 1 ? t('Vos copains roulent déjà :') : t('{n} roule déjà :', { n: list[0].name });
  btns.textContent = '';
  for (const p of list) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sessgo';
    b.textContent = t('Rejoindre {n} (km {k})', { n: p.name, k: fmt(p.shown / 1000, 1) }); const dr = drapeauEl(p.pays); if (dr) b.prepend(dr);
    b.addEventListener('click', () => {
      const pp = group.peers.get(p.id) || p;   // position à jour au moment de l'appui, juste derrière le copain
      $('startkm').value = (Math.max(0, pp.shown - 8) / 1000).toFixed(3);
      jlog('GROUPE', `départ avec ${pp.name} au km ${fmt(pp.shown / 1000, 2)}`);
      box.hidden = true; amb.unlock(); prepareAndStart();
    });
    btns.appendChild(b);
  }
  const b = document.createElement('button'); b.type = 'button'; b.className = 'sessno';
  b.textContent = km0 > 0 ? t('Partir du km {k}', { k: fmt(km0, 1) }) : t('Partir du début');
  b.addEventListener('click', () => { box.hidden = true; amb.unlock(); prepareAndStart(); });
  btns.appendChild(b);
  showTab('rouler'); box.hidden = false; box.scrollIntoView({ block: 'nearest' });
}
// 12.83 : retour au menu puis « Rouler » au même endroit = la même sortie continue. Avant, l'enregistrement repartait de zéro
// (utilisateur sur iPad, 26 km perdus). Endroit, séance ou parcours changé, ou plus de 2 h après : nouvelle sortie.
function memeSortie() {
  const o = race ? null : getSession(), pr = $('prog').value;
  if (!o || $('sessBox').hidden || Date.now() - o.t > 2 * 3600e3 || (o.dev && o.dev !== DEV_ID)) return null;
  if (o.wk ? pr !== o.wk.id : pr && pr !== 'free') return null;
  return Math.abs((parseFloat($('startkm').value) || 0) * 1000 - o.s) < 300 ? o : null;
}
$('go').addEventListener('click', () => {
  { const p = isPret(curLib) && pretCache.find(x => x.id === curLib); if (p?.src === 'raid') { amb.unlock(); if (memeSortie()?.raid) { $('sessGo').click(); return; } showTab('courses'); raids.partir(p.ref.split(':')[0]); return; } }   // tronçon d'une course longue distance : on repart de sa place
  if (cafeCop.etape === 'charge') { cafeCop.veut = true; amb.unlock(); toast(t('On rejoint {n}…', { n: cafeCop.pseudo }), 6); return; }
  if (cafeCop.etape === 'pret' && cafeCop.route === route && !$('grpStart').hidden) { cafeCopPartir(); return; }
  const list = $('grpStart').hidden ? groupStartChoices() : [];
  if (list.length) { showGroupStart(list); return; }
  $('grpStart').hidden = true;
  const o = memeSortie(); if (o) { jlog('REPRISE', 'par le bouton Rouler'); $('sessGo').click(); return; }
  amb.unlock(); prepareAndStart();
});
$('sessGo').addEventListener('click', async () => {
  let o = getSession(true); if (!o) { showSessBox(); return; }
  amb.unlock();
  if (o.raid) { if (!await raids.reprendre(o)) toast(t('Course terminée ou injoignable pour le moment.'), 5); return; }
  if (!sessSameRoute(o)) {   // le parcours de la sortie n'est plus celui chargé : on le recharge d'abord
    try { await openLib(sessLib(o)); } catch (e) { jlog('REPRISE', 'parcours introuvable : ' + e.message); $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: e.message }); }
    o = getSession(); if (!o) { jlog('REPRISE', 'échec : ' + sessWhyNot(sessRaw())); showSessBox(); return; }
  }
  prepareAndStart(o);
});
$('sessNo').addEventListener('click', () => { if (confirm(t('Oublier la sortie en cours ? Elle reste enregistrée pour Strava jusqu’au prochain départ.'))) clearSession(); });
// ---------- son : nature et musique ----------
function sndUi() {
  $('sndbtn').textContent = amb.muted || amb.mode === 'off' ? '🔇' : '🔊';
  $('sndMode').value = amb.mode; $('sndNat').value = amb.natureVol; $('sndRoad').value = amb.roadVol; $('sndMus').value = amb.musicVol;
  const n = amb.tracks.length;
  $('sndNext').hidden = $('sndClear').hidden = !n;
  $('sndSt').textContent = n ? t('{n} morceau(x) enregistré(s) dans ce navigateur.', { n }) + (amb.current ? ' ' + t('En cours : {m}', { m: amb.current }) : '')
    : t('Route : roulement et vent de la vitesse. Nature : oiseaux, animaux, vagues, pluie, feuillage. Vos musiques restent dans ce navigateur, rien n\'est envoyé sur Internet.');
}
amb.onTracks = sndUi;
amb.onPlay = (name) => { if (running) toast('♪ ' + name, 3); };
$('sndMode').addEventListener('change', () => { amb.unlock(); amb.mode = $('sndMode').value; amb.muted = false; amb.save(); sndUi(); if ((amb.mode === 'music' || amb.mode === 'both') && !amb.tracks.length) $('sndFiles').click(); });
for (const [id, k, v] of [['sndNat', 'nature', 'natureVol'], ['sndRoad', 'route', 'roadVol']]) $(id).addEventListener('input', () => { amb[v] = +$(id).value; amb.save(); if (!running || paused) amb.tryVol(k); });
$('sndMus').addEventListener('input', () => { amb.musicVol = +$('sndMus').value; amb.save(); });
$('sndPick').addEventListener('click', () => { amb.unlock(); $('sndFiles').click(); });
// applis de musique installées : Android = intent (paquet), iPhone = lien de l'appli, PC = lecteur web
const MUSIC_APPS = {
  spotify: { pkg: 'com.spotify.music', ios: 'spotify://', web: 'https://open.spotify.com' },
  deezer: { pkg: 'deezer.android.app', ios: 'deezer://', web: 'https://www.deezer.com' },
  ytm: { pkg: 'com.google.android.apps.youtube.music', ios: 'youtubemusic://', web: 'https://music.youtube.com' },
  apple: { pkg: 'com.apple.android.music', ios: 'music://', web: 'https://music.apple.com' },
};
// retour depuis l'appli de musique : une page web ne peut pas se remettre seule au premier plan,
// alors on prépare tout pour repartir d'un geste (bouton Rouler mis en avant)
let musicAway = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !musicAway || Date.now() - musicAway > 20 * 60000) return;
  musicAway = 0;
  showTab('rouler'); const n = $('musBack'); n.hidden = false; $('go').classList.add('pulse');
  setTimeout(() => { n.hidden = true; $('go').classList.remove('pulse'); }, 15000);
});
for (const b of document.querySelectorAll('.mapp')) b.addEventListener('click', () => {
  const a = MUSIC_APPS[b.dataset.app]; if (!a) return;
  musicAway = Date.now(); try { localStorage.setItem('simvelo:mapp', b.dataset.app); } catch (e) {}
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) {
    location.href = `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${a.pkg};S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=' + a.pkg)};end`;
  } else if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    // si l'appli n'est pas installée, la page reste visible : on ouvre alors le lecteur web
    const t0 = Date.now(); location.href = a.ios;
    setTimeout(() => { if (!document.hidden && Date.now() - t0 < 2500) window.open(a.web, '_blank'); }, 1600);
  } else window.open(a.web, '_blank', 'noopener');
});
$('sndFiles').addEventListener('change', async () => {
  const f = [...$('sndFiles').files]; $('sndFiles').value = ''; if (!f.length) return;
  await amb.addFiles(f); if (amb.mode === 'nature' || amb.mode === 'off') amb.mode = 'both'; amb.muted = false; amb.save(); sndUi();
});
$('sndNext').addEventListener('click', () => { amb.unlock(); amb.playNext(); if (!running) amb.audio?.pause(); });
$('sndClear').addEventListener('click', () => amb.clearTracks());
amb.loadTracks().then(sndUi); sndUi();
{ let s0 = {}; try { s0 = JSON.parse(localStorage.getItem('simvelo:tod') || '{}'); } catch (e) {}
  const qs = new URLSearchParams(location.search);
  $('tod').value = qs.get('tod') || s0.tod || 'real'; $('todTime').value = qs.get('todTime') || s0.time || '21:00'; $('wx').value = qs.get('wx') || s0.wx || 'sun'; $('sea').value = qs.get('sea') || s0.sea || 'auto'; if ($('sea').selectedIndex < 0) $('sea').value = 'winter'; wxKey = $('wx').value === 'live' ? 'sun' : $('wx').value; applySeason(); if ($('wx').value === 'live') liveWeather();
  const saveTod = () => { try { localStorage.setItem('simvelo:tod', JSON.stringify({ tod: $('tod').value, time: $('todTime').value, wx: $('wx').value, sea: $('sea').value })); } catch (e) {} $('todTimeRow').hidden = $('tod').value !== 'custom'; rideClock0 = null; daylight.lastEnv = null; dayT = 0; todNote(); ctrlImages(); };
  for (const id of ['tod', 'todTime']) $(id).addEventListener('change', saveTod);
  $('sea').addEventListener('change', () => { applySeason(); saveTod(); });
  $('wx').addEventListener('change', () => { if ($('wx').value === 'live') liveWeather(true); else { wxKey = $('wx').value; liveWx = null; $('wxNote').hidden = true; applySeason(); } saveTod(); });
  $('todTimeRow').hidden = $('tod').value !== 'custom';
  setTimeout(todNote, 500);
}
// ---------- test FTP et séances d'entraînement ----------
let wk = null, wkBias = 0, wkT = 0, toastT = 0;
const WKX = parseFloat(new URLSearchParams(location.search).get('wkx')) || 1;   // tests : accélère la séance
const getFtp = () => Math.max(50, Math.min(600, parseInt($('ftp').value, 10) || 200));
try { const f = localStorage.getItem('simvelo:ftp'); if (f) $('ftp').value = f; } catch (e) {}
function ftpHistory() { try { return JSON.parse(localStorage.getItem('simvelo:ftphist') || '[]'); } catch (e) { return []; } }
function showFtpHist() {
  const h = ftpHistory();
  $('ftpHist').textContent = h.length ? t('Tests : ') + h.slice(-4).map(x => `${x.ftp} W (${new Date(x.date).toLocaleDateString(LOCALE)})`).join(' · ') : t('Pas encore de test FTP : faites-le en premier pour caler les séances.');
}
$('prog').innerHTML = `<option value="">${t('Sortie libre sur le parcours')}</option>` + WORKOUTS.map(w => `<option value="${w.id}">${t(w.name)}</option>`).join('');
try { $('prog').value = localStorage.getItem('simvelo:prog') || ''; } catch (e) {}
function drawWorkout(cv, w, ftp, tNow) {
  const dpr = devicePixelRatio, W = cv.clientWidth * dpr, H = cv.clientHeight * dpr; if (!W) return;
  if (cv.width !== W) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  const T = totalDur(w), maxP = 1.6; let t0 = 0;
  for (const st of w.steps) {
    const n = Math.max(1, Math.round(st.d / T * W / 3));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, pct = st.free ? 1.05 : stepPct(st, f), x = (t0 + st.d * k / n) / T * W, x2 = (t0 + st.d * (k + 1) / n) / T * W;
      const h = Math.min(1, pct / maxP) * (H - 2);
      g.fillStyle = st.free ? '#e8e8e8' : zoneOf(pct).color; g.fillRect(x, H - h, Math.max(1, x2 - x - 0.3), h);
    }
    t0 += st.d;
  }
  if (tNow != null) { g.fillStyle = 'rgba(8,14,20,.55)'; g.fillRect(0, 0, tNow / T * W, H); g.fillStyle = '#fff'; g.fillRect(tNow / T * W - dpr, 0, 2 * dpr, H); }
}
// ---------- parcours d'entraînement (gratuits, hébergés avec l'appli) ----------
// Test FTP et séances au seuil : longue montée régulière (pas de descente pendant l'effort) ; le reste : plat.
const TRAIN_BASE = new URLSearchParams(location.search).get('trainBase') || 'https://brikobike.github.io/SIMULATEUR-VELO/parcours-entrainement/';
const TRAIN = [
  { id: 'montee', ico: '⛰️', nom: "Montée régulière · Alpe d'Huez", info: '14 km · 8 % de moyenne · 1 100 m D+', files: ['montee-alpe-huez.simvelo'],
    pour: ['ftp', 'sweet', 'seuil', 'over', 'vo2'] },
  { id: 'plat', ico: '➖', nom: 'Plat · Camargue', info: '66 km aller-retour · tout plat', files: ['plat-camargue-1.simvelo', 'plat-camargue-2.simvelo'],
    pour: ['recup', 'endu', 'tempo', 'anaer'] },
];
let trainBusy = false;
// premier tronçon déjà dans Mes parcours (la liste est rangée du plus récent au plus ancien)
const trainFirst = (id) => libCache.filter(e => e.trainId === id).sort((a, b) => (a.serie?.n || 0) - (b.serie?.n || 0))[0];
function trainDraw() {
  try {
    const box = $('trainBox'), list = $('trainList'), w = $('prog').value;
    box.hidden = !WORKOUTS.some(x => x.id === w); if (box.hidden) return;
    list.textContent = '';
    for (const tr of [...TRAIN].sort((a, b) => b.pour.includes(w) - a.pour.includes(w))) {
      const conseil = tr.pour.includes(w), mine = libCache.filter(e => e.trainId === tr.id).length >= tr.files.length && trainFirst(tr.id);
      const row = document.createElement('div'); row.className = 'librow offrow' + (conseil ? ' trainbest' : '');
      const nm = document.createElement('span'); nm.className = 'libname'; nm.textContent = tr.ico + ' ' + t(tr.nom) + ' · ' + t(tr.info);
      if (conseil) { const sm = document.createElement('small'); sm.textContent = t('conseillé pour cette séance'); nm.append(sm); }
      const go = document.createElement('button'); go.type = 'button'; go.className = 'dev';
      const on = !!mine && libCache.some(e => e.trainId === tr.id && e.id === curLib);
      go.textContent = on ? t('chargé') : mine ? t('Charger') : t('Ajouter (gratuit)'); go.disabled = on || trainBusy;
      go.onclick = () => trainGo(tr, go);
      row.append(nm, go); list.append(row);
    }
  } catch (e) {}
}
async function trainGo(tr, go) {
  trainBusy = true; trainDraw(); go.disabled = true;
  try {
    let first = libCache.filter(e => e.trainId === tr.id).length >= tr.files.length ? trainFirst(tr.id)?.id : null;   // tronçon manquant : on reprend tout
    if (!first) {
      for (let i = 0; i < tr.files.length; i++) {
        const buf = await dlPack(TRAIN_BASE + encodeURIComponent(tr.files[i]), (x) => { go.textContent = Math.round((i + x) / tr.files.length * 100) + ' %'; });
        const p = parsePack(await unwrapPack(buf));
        const n = tr.files.length, id = await libAdd(t(tr.nom) + (n > 1 ? ` (${i + 1}/${n})` : ''), 'pack', buf, packKm(p), { ...packMeta(p), trainId: tr.id });
        if (!i) first = id;
      }
    }
    await openLib(first);
    // une séance part toujours du début (pas de reprise en haut de la montée)
    try { localStorage.removeItem(posKey()); } catch (e) {} $('startkm').value = 0; showSessBox();
    setSt('trainSt', t('« {n} » est chargé : appuyez sur Rouler.', { n: t(tr.nom) }), 'ok');
  } catch (e) { setSt('trainSt', t('Impossible de lire ce fichier : {m}', { m: e.message }), 'err'); }
  trainBusy = false; trainDraw();
}
function updateProg() {
  const w = WORKOUTS.find(x => x.id === $('prog').value);
  $('progChart').hidden = !w; trainDraw();
  if (!w) { $('progDesc').textContent = t('Roulez librement sur le parcours : la résistance suit les pentes.'); return; }
  const m = Math.round(totalDur(w) / 60);
  $('progDesc').textContent = `${m} min · ${t(w.desc)}` + (w.test ? '' : t(" Puissances calculées sur votre FTP ({ftp} W). Le home-trainer impose la puissance (mode ERG) : gardez une cadence régulière ; flèches ↑ ↓ = ±2 % d'intensité.", { ftp: getFtp() }));
  requestAnimationFrame(() => drawWorkout($('progChart'), w, getFtp()));
}
$('prog').addEventListener('change', () => { try { localStorage.setItem('simvelo:prog', $('prog').value); } catch (e) {} updateProg(); });
$('ftp').addEventListener('change', () => { ftpKnown = null; $('ftp').value = getFtp(); try { localStorage.setItem('simvelo:ftp', $('ftp').value); } catch (e) {} updateProg(); });
// graphique de la séance : dessiné quand il a une taille (onglet Entraînement caché au chargement, fenêtre agrandie…)
if (window.ResizeObserver) new ResizeObserver(() => { const w = WORKOUTS.find(x => x.id === $('prog').value); if (w && $('progChart').clientWidth) drawWorkout($('progChart'), w, getFtp()); }).observe($('progChart'));
updateProg(); showFtpHist();
// mode ERG pendant une séance, d'après ce que le home-trainer reçoit vraiment : 'on' puissance imposée, 'libre' étape où
// l'on dose soi-même (test FTP), 'sans' pas de home-trainer pilotable (clavier, pédales seules, liaison coupée), '' hors séance
const ERG = { on: ['ERG actif', 'Mode ERG activé : le home-trainer règle tout seul la résistance. Gardez une cadence régulière.'],
  libre: ['ERG en pause', "Mode ERG en pause : c'est vous qui dosez l'effort."],
  sans: ['Sans ERG', "Pas de mode ERG : la résistance n'est pas pilotée, suivez vous-même les watts affichés."] };
let ergVu = '';
function ergEtat() {
  if (!wk || wk.done) return '';
  if (src !== trainer || !trainer.connected || !trainer.cp) return 'sans';
  return wk.target() == null ? 'libre' : trainer.ergOn ? 'on' : '';
}
function ergPastille(e) { const el = $('wkErg'); el.hidden = !ERG[e]; if (ERG[e]) { el.textContent = t(ERG[e][0]); el.title = t(ERG[e][1]); el.dataset.e = e; } }
function startWorkout() {
  ergVu = ''; ergPastille('');
  const w = WORKOUTS.find(x => x.id === $('prog').value);
  wk = w ? new WorkoutRun(w, getFtp()) : null; wkBias = 0;
  $('wk').hidden = !wk; document.querySelector('[data-act=skip]').hidden = !wk;
  if (wk) requestAnimationFrame(() => drawWorkout($('wkChart'), wk.w, wk.ftp, 0));
}
const mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
function toast(msg, sec = 2) { $('toast').textContent = msg; $('toast').hidden = false; toastT = sec; }
function onWorkoutEvent(ev) {
  if (ev === 'step' && wk && !wk.done) toast(tl(wk.step.label) + (wk.target() != null ? ` · ${wk.target()} W` : ''), 3);
  if (ev === 'test' && wk.result) {
    const r = wk.result;
    $('ftpVal').textContent = r.ftp; $('ftpTxt').textContent = t('Puissance moyenne sur {min} min : {avg} W. FTP = 95 % de cette moyenne. Ancienne FTP : {old} W.', { min: Math.round(r.dur / 60), avg: r.avg, old: getFtp() });
    $('ftpres').hidden = false; wk.pendingFtp = r.ftp;
  }
  if (ev === 'done' || (ev === 'test' && wk.done)) { toast(t('Séance terminée ! Continuez librement, ou Menu > « Enregistrer pour Strava ».'), 5); $('wk').hidden = true; document.querySelector('[data-act=skip]').hidden = true; }
}
$('ftpSave').addEventListener('click', () => {
  const f = wk?.pendingFtp; $('ftpres').hidden = true; if (!f) return;
  $('ftp').value = f; try { localStorage.setItem('simvelo:ftp', String(f)); const h = ftpHistory(); h.push({ ftp: f, date: Date.now() }); localStorage.setItem('simvelo:ftphist', JSON.stringify(h.slice(-20))); } catch (e) {}
  ftpKnown = null; showFtpHist(); updateProg(); toast(t('FTP enregistrée : {f} W', { f }), 3);
});
$('ftpNo').addEventListener('click', () => { $('ftpres').hidden = true; });
function updateWorkoutHud(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').hidden = true; }
  if (!wk || wk.done || !running) return;
  wkT += dt; if (wkT < 0.25) return; wkT = 0;
  const st = wk.step, tg = wk.target();
  $('wkLabel').textContent = tl(st.label) + (wkBias ? t(' (intensité {v} %)', { v: (wkBias > 0 ? '+' : '') + Math.round(wkBias * 100) }) : '');
  if (tg == null) {
    $('wkTarget').textContent = st.test ? wk.testAvg() : '—';
    $('wkZone').textContent = t(st.test ? 'moyenne depuis le début du test' : 'effort libre');
    $('wkZone').style.color = '';
  } else {
    const z = zoneOf(tg / wk.ftp); $('wkTarget').textContent = tg; $('wkZone').textContent = `${Math.round(tg / wk.ftp * 100)} % FTP · ${t(z.name)}`; $('wkZone').style.color = z.color;
  }
  $('wkLeft').textContent = mmss(wk.left);
  const e = ergEtat(); ergPastille(e);
  if (e && e !== ergVu) { if (e !== 'sans' || (src === trainer && trainer.connected)) toast(t(ERG[e][1]), 6); ergVu = e; }   // clavier ou liaison coupée : la pastille suffit
  const nx = wk.w.steps[wk.i + 1];
  $('wkNext').textContent = nx ? t('Ensuite : {l}', { l: `${tl(nx.label)}${nx.free ? '' : ` · ${Math.round(stepPct(nx, 0) * wk.ftp * (1 + wkBias))} W`} (${mmss(nx.d)})` }) : t('Dernière étape');
  drawWorkout($('wkChart'), wk.w, wk.ftp, wk.t);
}

// ---------- rouler à plusieurs ----------
const group = new GroupHub(), ghosts = new Map();
// cyclistes virtuels (Réglages > Ambiance) : jamais en course
const bots = createBots({ scene, makeRider, nJerseys: JERSEYS.length, route: () => route, sampleAt, laneInfo,
  seat: (obj, st, s, ln, dir, v) => dir > 0 ? seatOnRoad(obj, st, s, ln, v) : seatBack(obj, st, s, ln, v), inView: botInView,
  // textures envoyées à la carte graphique dès la construction (pas d'à-coup quand il entre dans l'image)
  warm: (o) => o.traverse(m => { if (!m.material) return; for (const mt of [].concat(m.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (mt[k]) renderer.initTexture(mt[k]); }) });
// cycliste virtuel hors de l'écran (derrière nous, dans un virage) : ni dessiné ni animé.
// Marge de 6 m autour de lui pour garder son ombre quand il est juste au bord de l'image.
const botFr = new THREE.Frustum(), botM = new THREE.Matrix4(), botSph = new THREE.Sphere(new THREE.Vector3(), 6);
let botFrAt = -1;
function botInView(obj) {
  if (enHelico()) return false;   // d'aussi haut, un cycliste ne fait que deux ou trois points d'image, le rond le remplace
  if (NOCULL) return true;
  if (botFrAt !== frameNo) { botFrAt = frameNo; camera.updateMatrixWorld(); botM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); botFr.setFromProjectionMatrix(botM); }
  botSph.center.copy(obj.position); botSph.center.y += 1; return botFr.intersectsSphere(botSph);
}
bots.mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
bots.peloton = Math.min(60, parseInt(new URLSearchParams(location.search).get('peloton') || '0', 10) || 0);   // essais de fluidité uniquement
function botsApply() { const n = parseInt($('botsN')?.value ?? '2', 10); bots.density = Math.max(0, Math.min(3, Number.isFinite(n) ? n : 2)); bots.enabled = bots.density > 0 && !race; }
window.__bots = bots;
$('botsN')?.addEventListener('change', () => { const was = bots.enabled; botsApply(); if (!bots.enabled && was) bots.reset(); });
const GHOSTS_MAX = /Android|iPhone|iPad/i.test(navigator.userAgent) ? 8 : 16;
const MP_URL = new URLSearchParams(location.search).get('mqtt');   // tests : relais local
try { $('mpName').value = localStorage.getItem('simvelo:name') || ''; $('mpGroup').value = localStorage.getItem('simvelo:group') || ''; $('mpCode').value = localStorage.getItem('simvelo:gcode') || ''; $('mpRelay').checked = localStorage.getItem('simvelo:relay') === '1'; $('mpJersey').value = localStorage.getItem('simvelo:jersey') || '0'; $('sex').value = localStorage.getItem('simvelo:sex') || 'm'; } catch (e) {}
// tenue et vélo personnalisés (onglet Matériel) : voir tenue.js
let tenue = TN.charger();
// look passé à makeRider ; logo = image déjà chargée (sinon le cycliste est refait quand elle arrive)
function lookDe(sex, code) {
  const tn = TN.decode(code || '');
  if (!tn) return { look: { sex }, key: '' };
  const img = TN.logoPret(tn.logo, convSrv());
  return { look: { sex, tenue: { J: TN.versJersey(tn), velo: tn.velo, logo: img, sur: tn.sur } }, key: code + (img ? '+' : ''), main: tn.maillot };
}
const couleurDe = (j, code) => TN.decode(code || '')?.maillot || JERSEYS[j % JERSEYS.length].main;
function setJersey() {
  const j = parseInt($('mpJersey').value, 10) || 0, sx = $('sex').value === 'f' ? 'f' : 'm';
  const L = lookDe(sx, TN.encode(tenue));
  if (rider.userData.jersey === j && rider.userData.sex === sx && rider.userData.tkey === L.key) return;
  scene.remove(rider); rider = makeRider(j, L.look); rider.userData.jersey = j; rider.userData.sex = sx; rider.userData.tkey = L.key; scene.add(rider); group.sex = sx;
  group.tenue = TN.encode(tenue);
  bikeLightFn = bikeLights(rider, true); rider.userData.setBags?.(bagsKg()); rider.userData.setAero?.($('aero')?.checked); rider.userData.setKit?.(kit);
  if (route) { const st = sampleAt(route, bike.s); placeRider(st); }
}
rider.userData.jersey = 0; setJersey();
// cycliste détaillé : chargé en arrière-plan, remplace le corps simple dès qu'il est prêt
for (const [f, sx] of [['rider2.bin?v=12.02', 'm'], ['rider2f.bin?v=12.02', 'f']])
  loadRider2(f, sx).then(d => { if (d && ($('sex').value === 'f') === (sx === 'f')) { rider.userData.sex = ''; setJersey(); } });
$('sex').addEventListener('change', () => { setJersey(); try { localStorage.setItem('simvelo:sex', $('sex').value); } catch (e) {} });
$('mpJersey').addEventListener('change', () => { setJersey(); try { localStorage.setItem('simvelo:jersey', $('mpJersey').value); } catch (e) {} if (group.active) group.jersey = parseInt($('mpJersey').value, 10) || 0; });
// ---------- onglet Matériel : mon vélo et ma tenue ----------
const TN_COUL = { tnCadre: 'cadre', tnDeco: 'deco', tnMaillot: 'maillot', tnBande: 'bande', tnCuissard: 'cuissard', tnCasque: 'casque' };
function tenueVersForm() {
  $('tnOn').checked = tenue.perso; $('tnForm').hidden = !tenue.perso; $('tnVelo').value = tenue.velo;
  for (const [id, k] of Object.entries(TN_COUL)) $(id).value = tenue[k];
  $('tnSurM').checked = !!(tenue.sur & 1); $('tnSurC').checked = !!(tenue.sur & 2); $('tnSurV').checked = !!(tenue.sur & 4);
  const url = tenue.logo && localStorage.getItem('simvelo:logo:' + tenue.logo);
  $('tnLogoImg').hidden = $('tnLogoDel').hidden = !tenue.logo;
  if (tenue.logo) $('tnLogoImg').src = url || `${convSrv()}/api/logo/${tenue.logo}`;
}
function tenueDepuisForm() {
  const o = { ...tenue, perso: $('tnOn').checked, velo: $('tnVelo').value,
    sur: ($('tnSurM').checked ? 1 : 0) | ($('tnSurC').checked ? 2 : 0) | ($('tnSurV').checked ? 4 : 0) };
  for (const [id, k] of Object.entries(TN_COUL)) o[k] = $(id).value;
  appliquerTenue(o);
}
function appliquerTenue(o) {
  tenue = TN.nettoyer(o); TN.sauver(tenue); $('tnForm').hidden = !tenue.perso;
  if (tenue.velo === 'chrono' && tenue.perso && !$('aero').checked) { $('aero').checked = true; $('aero').dispatchEvent(new Event('change', { bubbles: true })); }   // vélo de chrono : prolongateurs
  setJersey(); envoyerLogoPlusTard();
}
// le logo doit être sur le serveur pour que les autres le voient ; s'il n'a pas pu partir, nouvel essai à la prochaine ouverture
async function envoyerLogoPlusTard() {
  const id = tenue.perso && tenue.logo; if (!id || localStorage.getItem('simvelo:logoEnvoye') === id) return;
  try { if (await TN.envoyerLogo(convSrv(), id)) { localStorage.setItem('simvelo:logoEnvoye', id); setSt('tnLogoSt', t('Logo enregistré : les autres le voient sur votre tenue.'), 'ok'); } }
  catch (e) { setSt('tnLogoSt', t('Logo gardé sur cet appareil : il sera envoyé dès que le serveur répondra.'), 'err'); }
}
tenueVersForm();
setTimeout(envoyerLogoPlusTard, 8000);
TN.surLogoPret((id) => { if (id === tenue.logo) { rider.userData.tkey = null; setJersey(); } });
for (const id of ['tnOn', 'tnVelo', 'tnSurM', 'tnSurC', 'tnSurV', ...Object.keys(TN_COUL)]) $(id).addEventListener('change', tenueDepuisForm);
for (const id of Object.keys(TN_COUL)) $(id).addEventListener('input', () => { clearTimeout($(id)._tt); $(id)._tt = setTimeout(tenueDepuisForm, 250); });
$('tnLogoBtn').addEventListener('click', () => $('tnLogoFile').click());
$('tnLogoFile').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  setSt('tnLogoSt', t('Préparation du logo…'));
  try {
    const L = await TN.preparerLogo(f);
    const o = { ...tenue, logo: L.id };
    if (!(o.sur & 7)) o.sur = 1;
    tenue = TN.nettoyer(o); tenueVersForm(); appliquerTenue(tenue);
    setSt('tnLogoSt', t('Logo prêt.'), 'ok');
  } catch (err) { setSt('tnLogoSt', t('Image illisible ou trop lourde : essayez un autre fichier (PNG ou JPG).'), 'err'); }
});
$('tnLogoDel').addEventListener('click', () => { appliquerTenue({ ...tenue, logo: '' }); tenueVersForm(); setSt('tnLogoSt', t('Logo retiré.')); });
$('tnPhotoBtn').addEventListener('click', () => $('tnPhotoFile').click());
$('tnPhotoFile').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  setSt('tnPhotoSt', t('Lecture des couleurs de la photo…'));
  try {
    const pal = (await TN.couleursPhoto(f)).slice(0, 6);
    if (!pal.length) throw new Error('vide');
    // la couleur la plus présente (vive en priorité) pour le cadre, la suivante pour les inscriptions
    appliquerTenue({ ...tenue, perso: true, cadre: pal[0].hex, deco: (pal[1] || pal[0]).hex }); tenueVersForm();
    const box = $('tnPal'); $('tnPalRow').hidden = false; box.innerHTML = '';
    for (const c of pal) {
      const d = document.createElement('button'); d.type = 'button'; d.style.background = c.hex; d.title = c.hex;
      d.addEventListener('click', () => { appliquerTenue({ ...tenue, perso: true, [$('tnPalK').value]: c.hex }); tenueVersForm(); });
      box.appendChild(d);
    }
    setSt('tnPhotoSt', t('Couleurs appliquées au cadre. Touchez une autre couleur pour changer.'), 'ok');
  } catch (err) { setSt('tnPhotoSt', t('Photo illisible : essayez une autre image.'), 'err'); }
});
const gName = () => group.openRoom ? t('cyclistes du parcours') : $('mpGroup').value.trim();
group.onstatus = (m, cls) => setSt('mpSt', (cls === 'ok' ? t('Groupe « {g} » : ', { g: gName() }) : '') + t(m), cls);
group.onpeers = () => { if (group.connected) setSt('mpSt', `Groupe « ${gName()} » : ${group.peers.size ? group.peers.size + ' autre(s) cycliste(s) connecté(s)' : 'en attente des autres…'}` + (group.via === 'serveur' ? t(' · par le serveur privé') : t(' · par le relais public')), 'ok'); };
$('mpRelay').addEventListener('change', () => { try { localStorage.setItem('simvelo:relay', $('mpRelay').checked ? '1' : '0'); } catch (e) {} });
try { $('mpAll').checked = localStorage.getItem('simvelo:mpAll') === '1'; } catch (e) {}
$('mpAll').addEventListener('change', () => { try { localStorage.setItem('simvelo:mpAll', $('mpAll').checked ? '1' : '0'); } catch (e) {} if (!$('mpAll').checked && group.openRoom) { group.leave(); group.openRoom = false; clearGhosts(); $('mplist').hidden = true; } });
$('mpJoin').addEventListener('click', () => {
  if (group.openRoom) { group.leave(); group.openRoom = false; clearGhosts(); }
  if (group.active) {
    group.leave(); clearGhosts(); $('mpJoin').textContent = t('Rejoindre le groupe'); $('mpJoin').classList.remove('on'); $('mplist').hidden = true;
    setSt('mpSt', 'Vous roulez seul.'); return;
  }
  const name = $('mpName').value.trim(), g = $('mpGroup').value.trim();
  if (!name || !g) { setSt('mpSt', 'Tapez un pseudo et un nom de groupe.', 'err'); return; }
  try { localStorage.setItem('simvelo:name', name); localStorage.setItem('simvelo:group', g); localStorage.setItem('simvelo:gcode', $('mpCode').value.trim()); } catch (e) {}
  group.join(name, g, route.name + ':' + longBase(), parseInt($('mpJersey').value, 10) || 0, { serveur: convSrv(), code: $('mpCode').value.trim(), relay: $('mpRelay').checked, mqttUrl: MP_URL })
    .then(via => { if (via === 'relais' && !$('mpRelay').checked && !MP_URL) toast(t('Serveur pas encore prêt pour les groupes : relais public utilisé'), 4); });
  $('mpJoin').textContent = t('Quitter le groupe'); $('mpJoin').classList.add('on');
});
// ---------- invitations de groupe (serveur ≥ 1.6) : le parcours du créateur est prêté aux invités pendant 24 h ----------
const partageOk = () => { const [a, b] = String(srvVersion || '0').split('.').map(Number); return a > 1 || (a === 1 && b >= 6); };
let srvVersion = '';
async function srvCheck() { try { const r = await fetch(convSrv() + '/api/sante', { cache: 'no-store' }); srvVersion = (await r.json()).version || ''; } catch (e) {} return partageOk(); }
async function dlPack(url, onProg, auth = false) {
  const r = await fetch(url, { cache: 'no-store', headers: auth && jeton() ? { Authorization: 'Bearer ' + jeton() } : {} });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.erreur || 'erreur ' + r.status); }
  const tot = +r.headers.get('Content-Length') || 0, rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (tot) onProg?.(n / tot); }
  const buf = new Uint8Array(n); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  return buf.buffer;
}
function upPack(url, buf, onProg) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('Authorization', 'Bearer ' + jeton());
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProg(e.loaded / e.total); };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} x.status === 200 ? res(j) : rej(new Error(j.erreur || 'erreur ' + x.status)); };
    x.onerror = () => rej(new Error(t('réseau indisponible'))); x.send(buf || null);
  });
}
const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[IO01]/g, c => ({ I: 'J', O: 'Q', 0: 'Q', 1: 'J' }[c])).slice(0, 8);
const heureFin = (ep) => new Date(ep * 1000).toLocaleString(LOCALE, { weekday: 'long', hour: '2-digit', minute: '2-digit' });
function joinInviteGroup(code) {
  if (group.openRoom) { group.leave(); group.openRoom = false; }
  if (group.active) group.leave();
  clearGhosts();
  if (!$('mpName').value.trim()) $('mpName').value = $('crsName').value.trim() || t('Cycliste');
  $('mpGroup').value = t('Invitation') + ' ' + code; $('mpCode').value = code;
  $('mpJoin').textContent = t('Rejoindre le groupe'); $('mpJoin').classList.remove('on');
  $('mpJoin').click();
}
function showInvite(code, expire) {
  $('mpInvOut').hidden = false; $('mpInvCode').textContent = code;
  setSt('mpInvSt', t('Invitation valable jusqu\'à {h}. Vous êtes déjà dans le groupe : vos invités tapent ce code puis « Rouler ».', { h: heureFin(expire) }), 'ok');
}
$('mpInvite').addEventListener('click', async () => {
  if (race) return;
  if (!jeton()) { setSt('mpInvSt', t('Connectez-vous à votre compte (onglet Réglages) pour créer une invitation.'), 'err'); acctPanel(true); return; }
  const b = $('mpInvite'); b.disabled = true;
  try {
    if (!await srvCheck()) throw new Error(t('le serveur doit être en version 1.6 ou plus'));
    const pa = coursesUI.h.parcoursActuel(); if (!pa) throw new Error(t('aucun parcours chargé'));
    const q = new URLSearchParams({ nom: pa.nom, km: (route.length / 1000).toFixed(2), pseudo: $('mpName').value.trim() || $('crsName').value.trim() });
    let buf = null;
    if (pa.kind === 'corse') q.set('corse', '1');
    else { buf = await pa.data(); if (!buf) throw new Error(t('parcours introuvable')); }
    setSt('mpInvSt', t('Envoi du parcours…'));
    const r = await upPack(convSrv() + '/api/pret?' + q, buf, (x) => setSt('mpInvSt', t('Envoi du parcours : {p} %', { p: Math.round(x * 100) })));
    try { localStorage.setItem('simvelo:invite', JSON.stringify({ code: r.code, expire: r.expire, k: routeKey() })); } catch (e) {}
    joinInviteGroup(r.code); showInvite(r.code, r.expire);
  } catch (e) { setSt('mpInvSt', t('Invitation impossible : {m}', { m: e.message }), 'err'); }
  b.disabled = false;
});
$('mpInvShare').addEventListener('click', async () => {
  const code = $('mpInvCode').textContent, txt = t('Viens rouler avec moi sur BRIKO-RIDE ULTRA : page Ensemble, « Inviter ou rejoindre », code d\'invitation {c}', { c: code }) + '\nhttps://brikobike.github.io/SIMULATEUR-VELO/?invit=' + code;
  try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { return; }
  try { await navigator.clipboard.writeText(txt); toast(t('Invitation copiée'), 2); } catch (e) {}
});
async function acceptInvite(raw) {
  const code = cleanCode(raw);
  if (code.length !== 8) { setSt('mpInvSt', t('Le code d\'invitation a 8 caractères.'), 'err'); return; }
  if (running) { setSt('mpInvSt', t('Terminez d\'abord la sortie en cours.'), 'err'); return; }
  const b = $('mpInvGo'); b.disabled = true;
  try {
    if (!await srvCheck()) throw new Error(t('le serveur doit être en version 1.6 ou plus'));
    setSt('mpInvSt', t('Recherche de l\'invitation…'));
    const r = await fetch(convSrv() + '/api/pret/' + code, { cache: 'no-store' }), inf = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(inf.erreur || 'erreur ' + r.status);
    if (inf.corse) await openLib(inf.nom === NA_NOM ? NA_ID : 'corse');
    else {
      let id = (await pretList()).find(e => e.src === 'groupe' && e.ref === code)?.id;
      if (!id) {
        const buf = await dlPack(convSrv() + '/api/pret/' + code + '/pack', (x) => setSt('mpInvSt', t('Téléchargement du parcours : {p} %', { p: Math.round(x * 100) })));
        const p = parsePack(await unwrapPack(buf));
        id = await pretAdd(inf.nom || p.header.name || 'Parcours', buf, inf.km || packKm(p), 'groupe', code, inf.expire, packMeta(p));
      }
      await openLib(id);
    }
    $('mpInvIn').value = code; joinInviteGroup(code);
    setSt('mpInvSt', t('Parcours « {n} » prêté par {p} jusqu\'à {h}. Vous êtes dans le groupe : appuyez sur Rouler.', { n: inf.nom, p: inf.cree_par || t('l\'organisateur'), h: heureFin(inf.expire) }), 'ok');
  } catch (e) { setSt('mpInvSt', t('Invitation impossible : {m}', { m: e.message }), 'err'); }
  b.disabled = false;
}
$('mpInvGo').addEventListener('click', () => acceptInvite($('mpInvIn').value));
$('mpInvIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') acceptInvite($('mpInvIn').value); });
// ---------- parcours officiels (publiés par l'organisateur, gratuits pour tous) ----------
let offData = null;
async function offLoad() {
  if (!await srvCheck()) { $('offList').innerHTML = '<p class="st">' + t('Bientôt disponible (serveur à mettre à jour).') + '</p>'; return; }
  try { const r = await fetch(convSrv() + '/api/officiels', { cache: 'no-store' }); offData = (await r.json()).officiels || []; } catch (e) { $('offList').innerHTML = '<p class="st err">' + t('réseau indisponible') + '</p>'; return; }
  offDraw();
}
function offDraw() {
  const box = $('offList'); box.textContent = '';
  const admin = !!coursesUI?.data?.admin; $('offAdmin').hidden = !admin;
  if (!offData?.length) { box.innerHTML = '<p class="st">' + t('Aucun parcours officiel pour l\'instant.') + '</p>'; return; }
  for (const o of offData) {
    const row = document.createElement('div'); row.className = 'librow offrow';
    const nm = document.createElement('span'); nm.className = 'libname';
    nm.textContent = o.nom + ' · ' + fmt(o.km, 1) + ' km' + (o.dplus ? ' · ' + fmt(o.dplus) + ' m D+' : '');
    if (o.texte) { const sm = document.createElement('small'); sm.textContent = o.texte; nm.append(sm); }
    const mine = libCache.find(e => e.offId === o.id || (e.name === o.nom && e.kind === 'pack'));
    const go = document.createElement('button'); go.type = 'button'; go.className = 'dev';
    go.textContent = mine ? (mine.id === curLib ? t('chargé') : t('Charger')) : t('Ajouter (gratuit)'); go.disabled = !!mine && mine.id === curLib;
    go.onclick = async () => {
      go.disabled = true;
      try {
        let id = mine?.id;
        if (!id) {
          const buf = await dlPack(convSrv() + '/api/officiels/' + o.id + '/pack', (x) => { go.textContent = Math.round(x * 100) + ' %'; });
          const p = parsePack(await unwrapPack(buf));
          id = await libAdd(o.nom, 'pack', buf, o.km || packKm(p), { ...packMeta(p), offId: o.id });
        }
        await openLib(id); offDraw(); setSt('offSt', t('« {n} » est dans Mes parcours et chargé.', { n: o.nom }), 'ok');
      } catch (e) { setSt('offSt', t('Impossible de lire ce fichier : {m}', { m: e.message }), 'err'); go.disabled = false; }
    };
    row.append(nm, go);
    if (admin) {
      const del = document.createElement('button'); del.type = 'button'; del.className = 'dev libdel'; del.textContent = '✕'; del.title = t('Retirer des parcours officiels');
      del.onclick = async () => {
        if (!confirm(t('Retirer « {n} » des parcours officiels ? (les cyclistes qui l\'ont déjà le gardent)', { n: o.nom }))) return;
        try { await upPack(convSrv() + '/api/officiels/' + o.id + '/retirer', null, () => {}); } catch (e) { setSt('offSt', e.message, 'err'); }
        offLoad();
      };
      row.append(del);
    }
    box.append(row);
  }
}
$('offBox').addEventListener('toggle', () => { if ($('offBox').open) offLoad(); });
$('offPub').addEventListener('click', async () => {
  const pa = coursesUI.h.parcoursActuel();
  if (!pa || pa.kind !== 'pack') { setSt('offSt', t('Chargez d\'abord un de vos parcours (pas le Cap Corse intégré, déjà commun à tous).'), 'err'); return; }
  const texte = prompt(t('Petite description du parcours « {n} » (facultatif) :', { n: pa.nom }), '');
  if (texte === null) return;
  const b = $('offPub'); b.disabled = true;
  try {
    const buf = await pa.data();
    const q = new URLSearchParams({ nom: pa.nom, texte, km: (route.length / 1000).toFixed(2), dplus: String(Math.round(sampleAt(route, route.length).up)) });
    await upPack(convSrv() + '/api/officiels?' + q, buf, (x) => setSt('offSt', t('Envoi du parcours : {p} %', { p: Math.round(x * 100) })));
    setSt('offSt', t('« {n} » est publié : tout le monde peut l\'ajouter gratuitement.', { n: pa.nom }), 'ok');
    offLoad();
  } catch (e) { setSt('offSt', e.message, 'err'); }
  b.disabled = false;
});
function clearGhosts() { for (const g of ghosts.values()) { scene.remove(g.obj); } ghosts.clear(); }
function nameLabel(text, color, pays = '') {
  // avec un drapeau : étiquette plus large, même taille de texte ; un pseudo très long est réduit pour tenir
  const CW = pays ? 320 : 256, df = pays ? 46 : 0, cv = document.createElement('canvas'); cv.width = CW; cv.height = 64;
  const g = cv.getContext('2d'); let px = 34; g.font = `bold ${px}px system-ui,sans-serif`;
  if (pays) { const m = g.measureText(text).width, max = CW - 6 - 28 - df; if (m > max) { px = Math.floor(px * max / m); g.font = `bold ${px}px system-ui,sans-serif`; } }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(CW - 6, g.measureText(text).width + 28 + df), x0 = CW / 2 - w / 2;
  g.fillStyle = 'rgba(10,18,22,.75)'; g.beginPath(); g.roundRect(x0, 8, w, 48, 14); g.fill();
  g.fillStyle = color; g.fillRect(x0 + 10, 26, 10, 12);
  g.fillStyle = '#fff'; g.fillText(text, CW / 2 + 6 + df / 2, 33);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  if (pays && !dessineDrapeau(g, pays, x0 + 25, 18, 28)) planchePrete().then(() => { if (dessineDrapeau(g, pays, x0 + 25, 18, 28)) t.needsUpdate = true; });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); sp.scale.set(CW / 160, 0.4, 1); sp.position.y = 2.25;
  return sp;
}
// ---------- Rejoindre un copain depuis le café (11.55, demande Patrick) ----------
// Le café note {pseudo, lib} puis ouvre cette page : on charge son parcours (on l'a forcément, sinon pas de bouton),
// on propose de partir juste derrière lui, puis on le voit rouler à côté de soi d'après sa position au café
// (envoyée toutes les 15 s par son appli, avancée à sa vitesse entre deux). Rien à faire de son côté.
const cafeCop = window.__cafeCop = { pseudo: null, s: 0, shown: 0, v: 0, p: 0, at: 0, g: null, t: 0, fini: false, parcours: '', perdu: false, etape: null, veut: false, route: null };   // etape (13.17) : 'charge' (parcours en cours d'ouverture), 'pret' (« Rouler » part à côté de lui)
async function cafeCopLire() {
  const c = cafeCop; if (!c.pseudo || !jeton()) return null;
  try {
    const r = await cafeApi('/fil/' + encodeURIComponent(c.pseudo)), s = r.seance; if (!s) return null;
    const neuf = !c.at, ici = cafeCopCale(s); c.ailleurs = ici == null; c.s = ici ?? (s.km || 0) * 1000; c.v = s.en_cours ? (s.kmh || 0) / 3.6 : 0; c.p = s.watts || 0;
    c.at = performance.now() - (s.il_y_a_s || 0) * 1000; c.fini = !s.en_cours; c.parcours = s.parcours || '';
    if (neuf) c.shown = c.s;
    return s;
  } catch (e) { return null; }
}
// Son endroit (m) sur NOTRE route, null s'il est ailleurs. Même nom et même longueur : son km. Sinon (parcours renommé, converti de
// son côté, tronçon voisin) sa position GPS, à moins de 150 m de la route, d'abord cherchée autour du km annoncé (aller-retour).
function cafeCopCale(s) {
  if (!route || !s) return null;
  const m = (s.km || 0) * 1000;
  if ((!s.parcours || s.parcours === route.name) && (!s.km_total || Math.abs(s.km_total * 1000 - route.length) < 50)) return Math.min(route.length, m);
  if (s.lat == null || s.lon == null) return s.parcours === route.name ? Math.min(route.length, m) : null;
  const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, x = (s.lon - route.lon0) * kx, z = -(s.lat - route.lat0) * 110540;
  for (const [a, b] of [[m - 2000, m + 2000], [0, route.length]]) {
    if (a > route.length) continue;
    const d = nearestS(route, s.lat, s.lon, Math.max(0, a), Math.min(route.length, b)), q = sampleAt(route, d);
    if (Math.hypot(q.x - x, q.z - z) < 150) return d;
  }
  return null;
}
const cafeCopIci = () => cafeCop.s + cafeCop.v * Math.min(40, (performance.now() - cafeCop.at) / 1000);
function cafeCopUpdate(dt) {
  const c = cafeCop; if (!c.pseudo || !route) return;
  if (!running) { if (c.g) c.g.visible = false; return; }
  const now = performance.now();
  if (now - c.t > 5000) { c.t = now; cafeCopLire(); }
  if (!c.at) return;
  const ok = !c.fini && !c.ailleurs;
  if (!ok && !c.perdu) { c.perdu = true; toast(c.fini ? t('{n} a terminé sa sortie.', { n: c.pseudo }) : t('{n} roule maintenant sur un autre parcours.', { n: c.pseudo }), 6); }
  if (ok) c.perdu = false;
  c.shown += (cafeCopIci() - c.shown) * Math.min(1, dt * 0.5);   // rattrapage doux entre deux nouvelles
  if (!ok || Math.abs(c.shown - bike.s) > 450) { if (c.g) c.g.visible = false; return; }
  if (!c.g) { c.g = makeRider(2, lookDe('m', '').look); c.g.add(nameLabel(c.pseudo, couleurDe(2, ''), paysDe(c.pseudo))); c.g.userData.setAero?.(false); scene.add(c.g); }
  const ss = Math.max(0, Math.min(route.length, c.shown)), st = sampleAt(route, ss);
  c.g.visible = true; seatOnRoad(c.g, st, ss, laneAt(ss, myRank === 1 ? 0 : 1), c.v);
  c.g.userData.animate(dt, c.v, c.v > 0.5 ? 85 : 0, st.grade, c.p);
}
// 13.17 (Patrick : « ne devrait-elle pas m'envoyer à côté de mon ami ? Je l'ai rejoint au début de la map ») : il restait un second
// choix à faire dans le menu, et le gros bouton « Rouler » partait du début. Maintenant : appareil connecté = départ direct à côté
// de lui ; sinon « Rouler » fait la même chose, même appuyé pendant que le parcours s'ouvre encore.
function cafeCopOublie(msg, sec) { const c = cafeCop; c.etape = null; c.veut = false; if (msg) { jlog('CAFÉ', 'rejoindre impossible : ' + msg); toast(msg, sec || 8); } }
async function cafeRejoindreBoot() {
  let o = null; try { o = JSON.parse(localStorage.getItem('simvelo:rejoindre') || 'null'); localStorage.removeItem('simvelo:rejoindre'); } catch (e) {}
  if (!o || !o.pseudo || Date.now() - (o.t || 0) > 10 * 60000 || running) return;
  const c = cafeCop, n = String(o.pseudo).slice(0, 20), gen = c.gen = (c.gen || 0) + 1;
  Object.assign(c, { pseudo: n, at: 0, perdu: false, fini: false, etape: 'charge', veut: false });
  toast(t('On rejoint {n}…', { n }), 6);
  let s = null, panne = null;
  for (let i = 0; i < 3 && !s; i++) {
    if (i) await new Promise(ok => setTimeout(ok, 1500));
    panne = null; try { s = (await cafeApi('/fil/' + encodeURIComponent(n))).seance; if (!s) break; } catch (e) { panne = e; }
    if (c.gen !== gen) return;
  }
  if (panne) return cafeCopOublie(t('Le café ne répond pas : impossible de rejoindre {n} pour le moment.', { n }));
  if (!s || !s.en_cours) return cafeCopOublie(t('{n} ne roule plus en ce moment.', { n }), 6);
  // le bon parcours, et le bon tronçon : reconnu au point de départ de son tracé (il a pu changer de tronçon depuis)
  let lib = o.lib;
  try {
    const p0 = (await cafeApi('/trace/' + encodeURIComponent(n))).trace?.[0], ec = (e) => Math.hypot((e.p0[0] - p0[0]) * 110.54, (e.p0[1] - p0[1]) * 111.32 * Math.cos(p0[0] * Math.PI / 180));
    const l = p0 ? (await libList()).filter(e => e.kind === 'pack' && e.p0 && ec(e) < 0.35 && (!s.km_total || !e.km || Math.abs(e.km - s.km_total) < Math.max(0.5, s.km_total * 0.02))) : [];
    if (l.length && !l.some(e => e.id === lib)) lib = l.sort((a, b) => ec(a) - ec(b))[0].id;
  } catch (e) {}
  if (c.gen !== gen || running) return;
  if (lib && lib !== curLib) { try { await openLib(lib); } catch (e) { cafeCopOublie(); $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: e.message }); return; } }
  if (c.gen !== gen || running) return;
  if (cafeCopCale(s) == null) return cafeCopOublie(t('{n} roule sur un autre parcours (« {r} »).', { n, r: s.parcours }));
  await cafeCopLire();
  if (c.gen !== gen || running) return;
  jlog('CAFÉ', `rejoindre ${n} au km ${fmt(cafeCopIci() / 1000, 2)} (${s.parcours})`);
  c.etape = 'pret'; c.route = route;
  if (c.veut || mesuree()) return cafeCopPartir();
  const box = $('grpStart'), btns = $('grpStartBtns');
  $('grpStartTxt').textContent = t('{n} roule déjà :', { n }); btns.textContent = '';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'sessgo';
  b.textContent = t('Rejoindre {n} (km {k})', { n, k: fmt(K0() + cafeCopIci() / 1000, 1) });
  b.addEventListener('click', () => cafeCopPartir());
  const d = document.createElement('button'); d.type = 'button'; d.className = 'sessno'; d.textContent = t('Partir du début');
  d.addEventListener('click', () => { cafeCopOublie(); $('startkm').value = 0; box.hidden = true; amb.unlock(); prepareAndStart(); });
  btns.append(b, d); showTab('rouler'); box.hidden = false; box.scrollIntoView({ block: 'nearest' });
}
const cafeCopDerriere = () => Math.max(0, Math.min(route.length - 60, cafeCopIci() - 8));   // juste derrière lui
async function cafeCopPartir() {
  const c = cafeCop, n = c.pseudo; c.etape = null; c.veut = false; $('grpStart').hidden = true; amb.unlock();
  await cafeCopLire();
  if (running) return;
  if (c.fini || c.ailleurs) { cafeCopOublie(c.fini ? t('{n} ne roule plus en ce moment.', { n }) : t('{n} roule sur un autre parcours (« {r} »).', { n, r: c.parcours })); return; }
  $('startkm').value = (cafeCopDerriere() / 1000).toFixed(3);
  jlog('CAFÉ', `départ avec ${n} au km ${$('startkm').value}`);
  await prepareAndStart();
  // il a roulé pendant la préparation du décor : on se remet à côté de lui (rien de ce saut ne compte dans la sortie)
  for (let i = 0; i < 2 && running && !paused; i++) {
    await cafeCopLire(); if (c.fini || c.ailleurs || !running || Math.abs(cafeCopDerriere() - bike.s) < 25) break;
    await jumpTo(cafeCopDerriere(), { name: n });
  }
  c.shown = cafeCopIci();
  jlog('CAFÉ', `à côté de ${n} : lui km ${fmt(c.shown / 1000, 2)}, vous km ${fmt(bike.s / 1000, 2)}`);
  toast(t('Vous êtes avec {n}', { n }), 4);
}
let listT = 0;
function updateGroup(dt, bgOnly = false) {
  const hrNow = hrm.value || (src === trainer ? trainer.hr : 0);
  const myR = routeTag();
  group.tick(dt, { s: bike.s, v: running && !paused ? bike.v : 0, power: src.power, cad: src.cadence, hr: hrNow, paused: paused || !running, ht: realPower(), r: myR, rn: route?.name || '' });
  if (bgOnly) return;
  let k = 0;
  // course : jusqu'à 100 coureurs, on ne dessine que les plus proches ; sur la ligne, ils sont rangés en grille derrière soi
  const crs = group.course, wait = !!(crs && crs.waiting);
  // rangs côte à côte : tri des identifiants, identique chez chacun (sinon chacun se voyait à droite de l'autre)
  const ids = [group.id, ...[...group.peers].filter(([, p]) => !(p.r && myR && p.r !== myR)).map(e => e[0])].sort(), rankOf = (id) => ids.indexOf(id);
  myRank = group.peers.size && !wait ? rankOf(group.id) : 0;
  const vis = group.peers.size > GHOSTS_MAX ? [...group.peers.entries()].sort((a, b) => Math.abs(a[1].shown - bike.s) - Math.abs(b[1].shown - bike.s)).slice(0, GHOSTS_MAX).map(e => e[0]) : [...group.peers.keys()];
  for (const [id, p] of group.peers) {
    k++;
    let g = ghosts.get(id);
    const slot = vis.indexOf(id);
    const other = !!(p.r && myR && p.r !== myR);   // ce cycliste roule sur un autre parcours : on ne le dessine pas
    if (other && !p.warned && running) { p.warned = true; toast(t('{n} roule sur un autre parcours (« {r} ») : choisissez tous le même parcours pour rouler ensemble.', { n: p.name, r: p.rn || '?' }), 7); }
    const near = !other && Math.abs(plie(p.shown) - plie(bike.s)) < 450 && slot >= 0 && !enHelico();
    if (!near) { if (g) g.obj.visible = false; continue; }
    const L = lookDe(p.sex, p.k);
    if (!g || g.jersey !== p.jersey || g.name !== p.name || g.sex !== p.sex || g.tkey !== L.key || g.pays !== p.pays) {
      if (g) scene.remove(g.obj);
      const obj = makeRider(p.jersey, L.look); obj.add(nameLabel(p.name, couleurDe(p.jersey, p.k), p.pays)); scene.add(obj);
      obj.userData.setAero?.(false);
      g = { obj, jersey: p.jersey, sex: p.sex, name: p.name, pays: p.pays, tkey: L.key, lane: null }; ghosts.set(id, g);
    }
    const gs = wait ? p.shown + 3 * (1 + Math.floor(slot / 4)) : p.shown;   // sur la ligne : les autres en grille devant soi
    const retour = !route.ar && !race && gs > route.length + 1, sr = retour ? plie(gs) : Math.max(0, Math.min(route.length, gs));   // il redescend, moi pas encore : je le croise
    const st = sampleAt(route, sr);
    const want = wait ? LANE + ((slot % 4) - 1.5) * 0.85 : laneAt(gs, rankOf(id));
    g.lane = g.lane == null ? want : g.lane + (want - g.lane) * Math.min(1, dt * 0.8);   // glisse doucement d'une place à l'autre
    const rx = -Math.cos(st.head), rz = Math.sin(st.head), lane = g.lane;
    g.obj.visible = true;
    if (retour) seatBack(g.obj, st, sr, -Math.abs(lane), p.paused ? 0 : p.v); else seatOnRoad(g.obj, st, sr, lane, p.paused ? 0 : p.v);
    g.obj.userData.animate(dt, p.paused ? 0 : p.v, p.paused ? 0 : p.cad, retour ? -st.grade : st.grade, p.power);
  }
  for (const [id, g] of ghosts) if (!group.peers.has(id)) { scene.remove(g.obj); ghosts.delete(id); }
  // liste des écarts (2 fois par seconde)
  listT += dt; if (listT < 0.5) return; listT = 0;
  const el = $('mplist');
  if (!running) { el.hidden = true; return; }
  if (!el.dataset.on) { el.dataset.on = 1; el.addEventListener('click', () => { mpOpen = !mpOpen; listT = 1; }); }
  const rows = [{ me: true, name: group.name, y: group.pays, d: 0, w: src.power, j: group.jersey, k: TN.encode(tenue) }];
  for (const p of group.peers.values()) rows.push({ name: p.name, y: p.pays, d: p.r && myR && p.r !== myR ? -1e9 : p.shown - bike.s, other: !!(p.r && myR && p.r !== myR), w: p.power, j: p.jersey, k: p.k, paused: p.paused, fin: p.fin != null });
  rows.sort((a, b) => b.d - a.d);
  const esc = (t) => t.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const dist = (d) => Math.abs(d) >= 1000 ? `${d > 0 ? '+' : '−'}${fmt(Math.abs(d) / 1000, 1)} km` : `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmt(Math.abs(d))} m`;
  // liste compacte : replié = soi + les 2 plus proches ; un appui sur l'en-tête déroule tout (défile au-delà)
  let shown = rows;
  if (!mpOpen && rows.length > 3) { const mi = rows.findIndex(r => r.me); const keep = rows.map((r, i) => [Math.abs(r.d), i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]); shown = rows.filter((r, i) => keep.includes(i) || i === mi); }
  const head = crs ? `<div class="mph"><span>🏁 ${t('Course')} · ${!wait && raceRank() ? placeTxt(raceRank()) : '–'} / ${Math.max(crs.total, rows.length)}</span><span>${rows.length > 3 ? (mpOpen ? '▴' : '▾') : ''}</span></div>` : `<div class="mph"><span>👥 ${t('Groupe')} (${rows.length})</span><span>${rows.length > 3 ? (mpOpen ? '▴' : '▾') : ''}</span></div>`;
  el.classList.remove('seul');
  el.innerHTML = head + (group.connected ? '' : `<div>${t('relais déconnecté…')}</div>`) + '<div class="mpb">' + shown.map(r => `<div class="${r.me ? 'me' : ''}"><span><i style="background:${couleurDe(r.j, r.k)}"></i>${drapeauHtml(r.y)}${esc(r.name)}</span><span>${r.me ? t('vous') : r.other ? t('autre parcours') : r.fin ? t('arrivé') : dist(r.d)}${r.paused && !r.fin && !wait ? ' · ' + t('pause') : ''}</span><b class="mpw">${r.paused ? '–' : Math.round(r.w || 0) + ' W'}</b></div>`).join('') + '</div>' + repLigne() + fanLigne();
  el.hidden = false;
  // sa place (sous les compteurs ou le bandeau, ou là où on l'a posée) : degageGroupe, floating.js
}

// ---------- cycliste repère à W/kg constants (voir repere.js) ----------
// Part à côté de nous au premier tour de roue, puis roule sa vie. Un saut le remet à côté ; « Reprendre » le retrouve où il était.
const rep = window.__rep = { r: new REP.Repere(), corps: 75, parti: false, obj: null, cle: '', etq: null, etqW: 0, lane: null };
const repOn = () => $('repOn').checked && !race && !tvMode;
const repVu = () => repOn() && running && !finished && !!route;
const repW = () => REP.borne($('repW').value);
const repNom = () => t('{w} W/kg', { w: fmt(repW(), 1) });
function repTexte() { $('repVal').textContent = repNom(); $('repInfo').textContent = t('{p} W pour vos {k} kg', { p: fmt(repW() * rep.corps), k: fmt(rep.corps, rep.corps % 1 ? 1 : 0) }); }
function repDepart(garde) {
  rep.lane = null;
  if (garde && Number.isFinite(garde[0])) { rep.r.placer(garde[0], 0, garde[1] || 0); rep.parti = true; } else { rep.r.placer(bike.s, bike.v); rep.parti = false; }
}
function repPas(dt) {
  if (!repOn()) { rep.parti = false; return; }
  if (!rep.parti) { if (bike.v < 0.1) { rep.r.placer(bike.s); return; } rep.r.placer(bike.s, bike.v); rep.parti = true; return; }
  rep.r.pas(dt, { wkg: repW(), corps: rep.corps, masse: bike.mass, cda: bike.cda, longueur: route.length, sampleAt: (s) => sampleAt(route, s), crr: (c) => CRR[c] || CRR[0], vent: liveHeadwind });
}
function repLigne() {
  if (!repVu()) return '';
  const d = Math.round(rep.r.s - bike.s), a = Math.abs(d), m = a >= 1000 ? fmt(a / 1000, 1) + '\u00a0km' : a + '\u00a0m';
  const txt = rep.r.dette > 1 ? t('arrivé') : a < 3 ? t('à côté de vous') : t(d > 0 ? '{d} devant' : '{d} derrière', { d: m });
  return `<div class="rep" title="${t('Cycliste repère')}"><span><i style="background:${REP.COULEUR}"></i>${repNom()}</span><b>${txt}</b>${a >= 3 ? `<button type="button" class="repR" aria-label="${t('Ramener le repère à côté de moi')}" title="${t('Ramener le repère à côté de moi')}">↺</button>` : ''}</div>`;
}
// dès l'appui (et non au relâcher) : la ligne est réécrite deux fois par seconde
$('mplist').addEventListener('pointerdown', (e) => { if (!e.target.closest('.repR')) return; e.preventDefault(); e.stopImmediatePropagation(); rep.r.placer(bike.s, bike.v); rep.lane = null; fan.hud = 0; listT = 1; }, true);
$('mplist').addEventListener('click', (e) => { if (e.target.closest('.rep')) e.stopImmediatePropagation(); }, true);
$('repW').addEventListener('input', repTexte); $('repW').addEventListener('change', repTexte);
function repUpdate(dt, dash) {
  const d = rep.r.s - bike.s;
  if (!repVu() || dash || rep.r.s < 0 || Math.abs(d) > 750) { if (rep.obj) rep.obj.visible = false; rep.lane = null; return; }
  const sx = $('sex').value === 'f' ? 'f' : 'm';
  if (!rep.obj || rep.cle !== sx) {
    if (rep.obj) scene.remove(rep.obj);
    rep.obj = makeRider(0, { sex: sx, tenue: REP.TENUE, shadowProxy: true }); rep.obj.userData.setAero?.(false); rep.cle = sx; rep.etq = null; scene.add(rep.obj);
  }
  if (!rep.etq || rep.etqW !== repW()) {
    if (rep.etq) { rep.obj.remove(rep.etq); rep.etq.material.map.dispose(); rep.etq.material.dispose(); }
    rep.etqW = repW(); rep.etq = nameLabel(repNom(), REP.COULEUR); rep.obj.add(rep.etq);
  }
  // voie habituelle ; à côté de nous ou pour doubler un cycliste virtuel, il passe à gauche
  const s = Math.min(route.length, rep.r.s), v = rep.r.v, st = sampleAt(route, s);
  const gene = Math.abs(d) < 8 || bots.list.some(b => b.active && b.dir > 0 && b.s - s > -2.5 && b.s - s < 14 && v > b.v + 0.2);
  const want = laneAt(s, gene ? (group.active ? group.peers.size + 1 : 1) : 0);
  rep.lane = rep.lane == null ? want : rep.lane + Math.max(-0.9 * dt, Math.min(0.9 * dt, want - rep.lane));
  seatOnRoad(rep.obj, st, s, rep.lane, v);
  rep.obj.visible = camera.position.distanceTo(rep.obj.position) > 1.7 && botInView(rep.obj);   // jamais collé à la caméra
  if (rep.obj.visible) rep.obj.userData.animate(paused ? 0 : dt, paused ? 0 : v, paused || v < 0.3 ? 0 : 85, st.grade, rep.r.w);
}

// ---------- fantôme du meilleur chrono (12.84, voir fantome.js) ----------
// tr = passages de la sortie en cours ; r = chrono suivi ; T0 = son temps à l'endroit où l'on est parti ; ici = où il est ; ecart = avance (+) ou retard (−) en secondes
const fan = window.__fan = { tr: null, r: null, T0: 0, ici: null, ecart: null, obj: null, mat: null, sex: '', hud: 0 };
function fanDepart(reprise = false) {
  fan.r = fan.ici = fan.ecart = null; fan.tr = null;
  if (race || tvMode || visite || route.ar) return;   // visite, redescente : aucun chrono, et celui de la vraie sortie à reprendre reste gardé
  const k = FAN.cle(route);
  fan.tr = reprise ? FAN.reprendre(rec.id, k) : null;
  if (!fan.tr) { FAN.solder(); fan.tr = new FAN.Trace(k, route.length, bike.s); }
  fan.r = FAN.choisir(FAN.lire(k), fan.tr.a);
  if (fan.r) { fan.T0 = FAN.temps(fan.r, fan.tr.a); jlog('FANTÔME', `chrono du km ${fmt(fan.r.a / 1000, 1)} au km ${fmt(fan.r.b / 1000, 1)} en ${hms(FAN.total(fan.r))}`); }
}
function fanFin() {
  const tr = fan.tr; fan.tr = fan.r = fan.ici = fan.ecart = null; if (!tr) return null;
  FAN.oublier(); const b = tr.finir();
  if (b) jlog('FANTÔME', `${b.garde ? 'chrono gardé' : 'chrono non gardé'} : ${hms(b.temps)}` + (b.gain != null ? ` (${fmt(b.gain, 1)} s)` : ''));
  return b;
}
const duree = (s) => { s = Math.round(Math.abs(s)); return s < 60 ? s + '\u00a0s' : s < 3600 ? `${Math.floor(s / 60)}\u00a0min\u00a0${String(s % 60).padStart(2, '0')}` : hms(s); };
function fanBilan(b) {
  const el = $('finFan'); el.hidden = true; if (!b || !$('ghostOn').checked) return;
  if (b.gain != null) el.textContent = b.garde ? t('👻 Nouveau meilleur chrono : {t}, {d} de mieux !', { t: hms(b.temps), d: duree(b.gain) }) : t('👻 À {d} de votre meilleur chrono', { d: duree(b.gain) });
  else if (b.garde) el.textContent = t('👻 Chrono enregistré : votre fantôme roulera avec vous la prochaine fois.');
  else return;
  el.hidden = false;
}
const fanVu = () => !!fan.r && running && !finished && fan.ici != null && $('ghostOn').checked && !race;
function fanTexte() {
  if (fan.ecart == null) return t('Fantôme arrivé');
  const s = Math.round(fan.ecart); return !s ? t('à égalité') : t(s > 0 ? '{d} d\'avance' : '{d} de retard', { d: duree(s) });
}
const fanLigne = () => fanVu() ? `<div class="fan ${fan.ecart < -0.5 ? 'ret' : 'av'}" title="${t('Votre meilleur chrono')}"><span>👻</span><b>${fanTexte()}</b></div>` : '';
function fanUpdate(dt, dash) {
  if (fan.r && fan.tr) {
    const c = fan.tr.chrono(elapsed), T = FAN.temps(fan.r, bike.s);
    fan.ici = FAN.position(fan.r, fan.T0 + c); fan.ecart = T == null ? null : T - fan.T0 - c;
    if (T == null && bike.s > fan.r.b + 50) fan.ici = null;   // son enregistrement s'arrête là
  }
  const vu = fanVu();
  if (performance.now() - fan.hud >= 500) {   // en temps réel : à l'heure aussi sur un appareil lent
    fan.hud = performance.now(); const el = $('mplist');
    const l = group.active ? '' : repLigne() + fanLigne();
    if (!group.active) { if (l) { el.classList.add('seul'); el.innerHTML = l; el.hidden = false; } else if (el.classList.contains('seul')) { el.classList.remove('seul'); el.hidden = true; } }
  }
  const d = vu ? fan.ici - bike.s : 1e9;
  if (dash || Math.abs(d) > 450) { if (fan.obj) fan.obj.visible = false; return; }
  const sx = $('sex').value === 'f' ? 'f' : 'm';
  if (!fan.obj || fan.sex !== sx) {
    if (fan.obj) scene.remove(fan.obj);
    fan.mat ||= matiereFantome(); fan.obj = enFantome(makeRider(0, { sex: sx }), fan.mat); fan.obj.userData.setAero?.(false); fan.sex = sx; scene.add(fan.obj);
  }
  const s = Math.max(0, Math.min(route.length, fan.ici)), st = sampleAt(route, s), c = fan.tr.chrono(elapsed);
  const v = c > 0 && !paused ? Math.max(0, FAN.position(fan.r, fan.T0 + c + 1) - fan.ici) : 0;
  seatOnRoad(fan.obj, st, s, laneAt(s, (group.active ? group.peers.size + 1 : 1) + (repVu() ? 1 : 0)), v);
  // tout près de la caméra il s'efface, pour ne jamais boucher la vue
  const loin = camera.position.distanceTo(fan.obj.position); fan.mat.userData.op.value = Math.max(0, Math.min(1, (loin - 1.6) / 2));
  fan.obj.visible = loin > 1.7 && botInView(fan.obj);
  if (fan.obj.visible) fan.obj.userData.animate(paused ? 0 : dt, v, v > 0.5 ? 85 : 0, st.grade, 180);
}

// ---------- courses en ligne (serveur ≥ 1.5.0) : départ groupé, classement en direct, points ----------
const raceWait = () => race.live.waiting;
// place en direct : calculée sur l'appareil (positions estimées des autres), plus réactive que celle du serveur ; après l'arrivée, celle du serveur
function raceRank() {
  if (!race || race.fin) return race?.live.rank || 0;
  let n = 1; for (const p of group.peers.values()) if (p.fin != null || p.shown > bike.s) n++;
  return n;
}
let raceT = 0, raceWas = true;
function raceHudOn() {
  raceWas = true; $('raceHud').hidden = false;
  race.live.onfinal = async () => {
    try {
      const d = await (await fetch(`${convSrv()}/api/courses/${race.c.id}`, { cache: 'no-store' })).json();
      const me = (d.resultats || []).find(r => r.dossard === race.live.dossard);
      race.final = me || { place: 0 };
      if (me && !$('finish').hidden) $('finBig').textContent = placeTxt(me.place) + ' / ' + d.resultats.length;
      if (me && !$('finish').hidden) $('fintxt').textContent = me.statut === 'fini' ? t('Classement définitif : {p} sur {n} en {t}', { p: placeTxt(me.place), n: d.resultats.length, t: hms(me.temps) }) + ' · ' + (me.clavier ? t('roulé sans home-trainer : pas de points') : t('+{pts} points', { pts: me.points })) : t('Classement définitif : {p} sur {n} (abandon)', { p: placeTxt(me.place), n: d.resultats.length });
      toast(t('Course terminée : classement définitif disponible'), 4);
      coursesUI?.charger();
    } catch (e) {}
  };
}
const placeTxt = (n) => LANG === 'fr' ? n + (n === 1 ? 'er' : 'e') : n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th';
function raceHud() {
  if ((raceT += 1) % 8 && !raceWait()) return;   // 7 à 8 fois par seconde suffit
  const L = race.live, el = $('raceHud'), now = L.now();
  if (L.etat === 'annulee') { toast(t('Course annulée par l\'organisateur'), 5); raceEnd(); return; }
  const n = Math.max(L.total, group.peers.size + 1);
  if (raceWait()) {
    const dt = race.c.depart - now;
    el.innerHTML = `<div class="rcbig">${dt > 3600 ? t('Départ à {h}', { h: new Date(race.c.depart * 1000).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) }) : dt <= 10 ? Math.ceil(dt) : t('Départ dans {t}', { t: mmss(dt) })}</div><div>${t('{n} coureur(s) sur la ligne', { n })} · ${fmt((race.c.d1 - race.c.d0) / 1000, 1)} km</div><div class="lab">${t('Échauffez-vous : vous restez sur la ligne jusqu\'au départ.')}</div>` + (src === trainer && trainer.connected ? '' : `<div class="rcwarn">${t('Sans home-trainer connecté : classé, mais sans points.')}</div>`);
    el.classList.toggle('go', dt <= 10);
  } else {
    if (raceWas) { raceWas = false; el.classList.remove('go'); toast(t('C\'est parti !'), 2.5); }
    const rest = Math.max(0, race.c.d1 - bike.s);
    el.innerHTML = race.fin
      ? `<div class="rcbig">🏁 ${L.rank ? placeTxt(L.rank) : '…'} <small>/ ${n}</small></div><div>${t('Arrivé en {t}', { t: hms(race.fin) })}${L.etat === 'finie' ? '' : ' · ' + t('classement provisoire')}</div>`
      : `<div class="rcbig">${placeTxt(raceRank())} <small>/ ${n}</small></div><div>${t('reste {km} km', { km: fmt(rest / 1000, rest < 10000 ? 2 : 1) })} · ${hms(elapsed)}</div>` + (L.connected ? '' : `<div class="rcwarn">${t('connexion à la course perdue, nouvel essai…')}</div>`);
    if (race.fin && L.rank && !$('finish').hidden && !race.final) $('finBig').textContent = placeTxt(L.rank) + ' / ' + n;
  }
}
function showRaceFinish() {
  if (src === trainer && trainer.connected) { trainer.setTarget(null); trainer.setRoadFeel(0, 0); }
  showFinish(false); $('memBox').hidden = true;
  $('finSmall').textContent = t('Arrivée de la course · {n}', { n: race.c.titre });
  $('finBig').textContent = race.live.rank ? placeTxt(race.live.rank) : t('Bravo !');
  $('fintxt').textContent = t('{t} · classement provisoire : les points sont donnés quand tous les coureurs sont arrivés.', { t: hms(race.fin) });
}
function raceAbandon() {
  race.live.leave(); finished = true;
  showFinish(true); $('memBox').hidden = true;
  $('finSmall').textContent = t('Course abandonnée'); $('finBig').textContent = race.c.titre;
  raceEnd();
}
function raceEnd() {
  if (!race) return;
  if (group.course) group.leave();
  race = null; banners.setRace(null); $('raceHud').hidden = true; clearGhosts(); $('mplist').hidden = true;
}
try { $('crsName').value = localStorage.getItem('simvelo:name') || ''; } catch (e) {}
$('crsName').addEventListener('change', () => { const v = $('crsName').value.trim(); $('mpName').value = v; try { localStorage.setItem('simvelo:name', v); } catch (e) {} });
// drapeau à côté du nom (12.92) : un seul choix, montré près du pseudo de groupe et de celui de course ; suit le compte (sync.js)
langueNoms(LOCALE);
function drapeauMaj() {
  for (const id of ['mpPays', 'crsPays']) remplirPays($(id), t('Aucun drapeau'), t('Automatique'));
  group.pays = monPays(); if (group.course) group.course.pays = monPays();
}
const drapeauAuto = () => devinerPays(convSrv()).then(oui => { if (oui) drapeauMaj(); });   // pays de la connexion, si rien n'est choisi
drapeauMaj(); drapeauAuto();
for (const id of ['mpPays', 'crsPays']) {
  $(id).addEventListener('change', () => {
    const v = $(id).value; garderPays(v); drapeauMaj(); if (v === 'auto') drapeauAuto();
    if (jeton()) cafeApi('/pays', { methode: 'POST', corps: { pays: v } }).catch(() => {});   // serveur < 1.15 : rien
  });
}
$('mpName').addEventListener('change', () => { $('crsName').value = $('mpName').value.trim(); });
coursesUI = new CoursesUI({
  serveur: () => convSrv(), box: $('crsBox'), ban: $('crsBan'), tabBtn: { classList: { toggle: (c, on) => { for (const b of [$('crsRow'), document.querySelector('.mnav [data-tab=ensemble]')]) b.classList.toggle(c, on); } } },
  compteOk: () => !!jeton(), ouvrirCompte: () => acctPanel(true), montrer: () => showTab('courses'), inscrit: () => rappels.proposer(),
  pseudo: () => $('crsName').value.trim() || $('mpName').value.trim() || 'Cycliste',
  maillot: () => parseInt($('mpJersey').value, 10) || 0, sexe: () => $('sex').value === 'f' ? 'f' : 'm', tenue: () => TN.encode(tenue), pays: monPays,
  parcoursActuel: () => {
    if (!route) return null;
    if (curLib === 'corse') return { kind: 'corse', nom: t('Cap Corse (parcours de départ)'), km: route.length / 1000, longueur: route.length };
    if (curLib === NA_ID) return { kind: 'corse', nom: NA_NOM, km: route.length / 1000, longueur: route.length };
    if (isPret(curLib)) { const e = pretCache.find(x => x.id === curLib); return e ? { kind: 'pret', nom: e.name, km: route.length / 1000, longueur: route.length, libId: curLib, data: () => pretGet(curLib) } : null; }
    const e = libCache.find(x => x.id === curLib); if (!e) return null;
    return { kind: e.kind, nom: e.serie ? (e.serie.nom || e.name) + ' · ' + t('tronçon {n}', { n: e.serie.n }) : e.name, km: route.length / 1000, longueur: route.length, libId: curLib, data: () => libGet(curLib) };
  },
  troncon: (d0, d1) => {
    if (!route || !(d0 >= 0) || !(d1 - d0 >= 500) || d1 > route.length + 1) return null;
    return { dist: d1 - d0, dplus: Math.max(0, sampleAt(route, Math.min(d1, route.length)).up - sampleAt(route, d0).up) };
  },
  libExiste: async (id) => id === 'corse' || id === NA_ID || !!(await (isPret(id) ? pretList() : libList())).find(e => e.id === id),
  pretAjout: async (buf, c) => { const p = parsePack(await unwrapPack(buf)); return pretAdd(c.parcours || p.header.name || 'Course', buf, packKm(p), 'course', c.id, c.depart + (c.limite_min || 240) * 60 + 3600, packMeta(p)); },
  libAjout: async (buf, c) => { const p = parsePack(await unwrapPack(buf)); const id = await libAdd(c.parcours || p.header.name || 'Course', 'pack', buf, packKm(p), packMeta(p)); drawLib(); return id; },
  courir: async (c, live, libId) => {
    if (running) return;
    if (curLib !== libId) await openLib(libId);
    // course « Cap Corse » créée avant la 10.79 (parcours complet depuis Bastia) : même fin, début coupé de ~14,5 km
    if (c.pack === 'corse' && c.longueur_route && c.longueur_route - route.length > 10000 && c.longueur_route - route.length < 20000) {
      const off = c.longueur_route - route.length;
      if (c.d0 - off < 0) { alert(t('Cette course se court dans Bastia, qui n\'est plus dans le Cap Corse intégré.')); return; }
      live.c.d0 = c.d0 - off; live.c.d1 = c.d1 - off; live.c.longueur_route = route.length;
    }
    if (live.c.longueur_route && Math.abs(route.length - live.c.longueur_route) > 5 && !confirm(t('Votre parcours diffère un peu de celui de l\'organisateur ({a} km au lieu de {b} km). Courir quand même ?', { a: fmt(route.length / 1000, 2), b: fmt(live.c.longueur_route / 1000, 2) }))) return;
    race = { c: live.c, live };
    await prepareAndStart();
  },
});
rappels = new Rappels({ box: $('rapBox'), ask: $('rapAsk'), oui: $('rapOui'), non: $('rapNon'), serveur: () => convSrv(), cafe: cafeApi, toast });   // prévenir les inscrits avant une course
raids = new Raids({
  serveur: () => convSrv(), box: $('raidBox'), inscrit: () => rappels.proposer(), compteOk: () => !!jeton(), ouvrirCompte: () => acctPanel(true), toast,
  pseudo: () => coursesUI.h.pseudo(), maillot: () => coursesUI.h.maillot(), sexe: () => coursesUI.h.sexe(), pays: monPays,
  appareil: () => REEL || trainer.connected || pm.connected, materiel: () => showTab('appareils'), enregistreur: rec,
  etat: () => ({ roule: running && !finished && !tvMode && !visite, s: bike.s, v: paused ? 0 : bike.v }),
  relire: async (id) => { const r = new Recorder(); return (rec.id === id && rec.pts.length ? rec.pts : (await r.load() && r.id === id) || await r.load('a' + id) ? r.pts : null); },
  preparer: async (buf) => { const p = parsePack(await unwrapPack(buf)), S = p.header.serie; return { nom: S?.nom ? S.nom + ' · ' + t('tronçon {n}', { n: S.n }) : p.header.name || p.route.name, km: packKm(p), extra: packMeta(p) }; },
  // organisateur : tous ses parcours, d'un seul morceau ou en tronçons (parcours prêtés exclus)
  parcours: async () => {
    const G = new Map(), L = [{ cle: 'corse', nom: t('Cap Corse (parcours de départ)'), km: 190.1, manque: 0, tr: [{ id: 'corse' }] }];
    for (const e of await libList()) {
      if (e.kind !== 'pack' || e.pretFin) continue;
      if (!e.serie) { L.push({ cle: e.id, nom: e.name, km: e.km, manque: 0, tr: [{ id: e.id }] }); continue; }
      let g = G.get(e.serie.id); if (!g) { g = { cle: e.serie.id, nom: e.serie.nom || e.name, km: e.serie.km_total || 0, total: e.serie.total, tr: [] }; G.set(e.serie.id, g); L.push(g); }
      if (!g.tr.some(x => x.n === e.serie.n)) g.tr.push({ id: e.id, n: e.serie.n, km0: e.serie.km0 });
    }
    for (const g of G.values()) { g.tr.sort((a, b) => a.n - b.n); g.manque = g.total - g.tr.length; g.km ||= 0; }
    return L;
  },
  lire: async (e, donnees) => {
    const buf = e.id === 'corse' ? null : await libGet(e.id), g = buf ? parsePack(await unwrapPack(buf)).route : DEFAULT_GPX, r = buildRoute(g), kx = Math.cos(r.lat0 * Math.PI / 180) * 111320, pts = [];
    if (donnees) for (let i = 0; i < r.n; i++) pts.push([r.lat0 - r.z[i] / 110540, r.lon0 + r.x[i] / kx, Math.min(r.length, i * 5)]);
    return { m: r.length, dplus: Math.round(sampleAt(r, r.length).up), pts, data: donnees ? buf : null };
  },
  rouler: async (lib, s, reprise) => {
    if (curLib !== lib) await openLib(lib);
    $('prog').value = reprise ? $('prog').value : ''; $('startkm').value = (s / 1000).toFixed(4); if (reprise) reprise = { ...reprise, s };
    await prepareAndStart(reprise);
  },
});
// alertes pendant une sortie libre : course où l'on est inscrit qui part bientôt (30, 10 et 5 min avant, puis au départ)
let crsPoll = 0, crsAt = 0, crsSeen = {}, crsShown = null;
const mesCourses = () => { const ids = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('simvelo:course:')) ids.push(k.slice(15)); } } catch (e) {} return ids; };
async function crsAlertTick() {
  if (!running || race || tvMode || finished || !jeton() || !coursesUI.ok) { if (crsShown && (!running || race)) { $('crsAlert').hidden = true; crsShown = null; } return; }
  if (!mesCourses().length) return;
  if (Date.now() - crsPoll > 180000 && !document.hidden) { crsPoll = Date.now(); const d = await coursesUI.charger(); if (d) crsAt = Date.now(); }
  const D = coursesUI.data; if (!D || !crsAt) return;
  const now = D.maintenant + (Date.now() - crsAt) / 1000, mes = new Set(D.mes_inscriptions || []);
  for (const c of D.courses || []) {
    if (!mes.has(c.id) || c.etat === 'annulee' || c.etat === 'sans_pack') continue;
    const dt = c.depart - now; if (dt > 30 * 60 + 5 || now > c.depart + c.limite_min * 60) continue;
    const palier = dt <= 0 ? 'go' : dt <= 5 * 60 ? 5 : dt <= 10 * 60 ? 10 : 30;
    if (crsSeen[c.id + ':' + palier]) { if (crsShown === c.id) crsAlertTxt(c, dt); continue; }
    crsSeen[c.id + ':' + palier] = 1; crsShown = c.id; $('crsAlert').hidden = false; crsAlertTxt(c, dt);
    try { navigator.vibrate?.([200, 100, 200]); } catch (e) {}
    $('crsAlertGo').onclick = () => crsJoin(c);
    break;
  }
}
function crsAlertTxt(c, dt) {
  $('crsAlertTxt').textContent = dt <= 0 ? t('🏁 « {n} » a commencé : vous pouvez encore partir !', { n: c.titre }) : t('🏁 « {n} » : départ dans {m} min', { n: c.titre, m: Math.max(1, Math.ceil(dt / 60)) });
}
async function crsJoin(c) {
  $('crsAlert').hidden = true; crsShown = null;
  // la sortie en cours est gardée : fichier .tcx pour Strava (si home-trainer), et « Reprendre la sortie » plus tard
  if (rec.trainerOK && rec.pts.length >= 30) { try { await exportRide(); } catch (e) {} }
  ACT.menu(); sumF.fermer(); showTab('courses');
  try { await coursesUI.partir(c); } catch (e) { toast(t('Impossible de rejoindre la course : {m}', { m: e.message }), 5); }
}
$('crsAlertNo').addEventListener('click', () => { $('crsAlert').hidden = true; crsShown = null; });
setInterval(crsAlertTick, 5000);
setInterval(() => { if (!running && !$('menu').hidden && coursesUI.data) { coursesUI.annonce(); if (!document.querySelector('section.tab[data-tab="courses"]').hidden && !document.activeElement?.closest?.('#crsBox')) coursesUI.dessiner(); } }, 30000);
setInterval(() => { if (!running && !document.hidden && coursesUI.ok) coursesUI.charger(); }, 5 * 60000);

// ---------- home-trainer et ceinture cardio ----------
const setSt = (id, txt, cls) => { const e = $(id); e.textContent = txt; e.className = 'st ' + (cls || ''); };
function btHelp() {
  return t(window.top !== window.self
    ? "Le Bluetooth n'est pas autorisé dans l'aperçu en ligne. Pour brancher le home-trainer, ouvrez la version téléchargée (zip) dans Chrome ou Edge."
    : IOS
      ? (/Bluefy/i.test(navigator.userAgent) ? "Bluefy n'a pas donné accès au Bluetooth. Sur l'iPhone : Réglages > Bluefy > activez Bluetooth ; vérifiez aussi que le Bluetooth de l'iPhone est allumé, puis rechargez la page."
        : "Sur iPhone et iPad, Safari et Chrome ne gèrent pas le Bluetooth. Installez l'appli gratuite « Bluefy – Web BLE Browser » (App Store) et ouvrez le simulateur dedans.")
      : "Ce navigateur ne gère pas le Bluetooth. Ouvrez le simulateur dans Google Chrome ou Microsoft Edge, Bluetooth activé.");
}
// Bluefy (iPhone) ajoute le Bluetooth à la page un peu après son ouverture : on ne grise jamais les boutons,
// on vérifie au moment du clic (en attendant jusqu'à 3 s), et on explique sinon.
async function btReady() { const t0 = performance.now(); while (!btAvailable() && performance.now() - t0 < 3000) await new Promise(r => setTimeout(r, 150)); return btAvailable(); }
function btNoteUpdate() {
  const ok = btAvailable(), ua = navigator.userAgent, iosV = (/OS (\d+)_(\d+)/.exec(ua) || []).slice(1).join('.');
  $('btNote').hidden = ok; if (!ok) $('btNote').textContent = btHelp(); $('btBluefy').hidden = ok || !IOS;
  $('btDiag').textContent = t('Bluetooth du navigateur : {s}', { s: t(ok ? 'disponible' : 'absent') }) + (/Bluefy/i.test(ua) ? ' · Bluefy' : '') + (iosV ? ' · iOS ' + iosV : '') + (trainer.connected ? '\n' + trainer.cadInfo + ' · ' + fmt(trainer.cadence) + ' tr/min' : '') + (cadS.connected ? '\n' + cadS.label + ' · ' + fmt(cadS.fresh ? cadS.cadence : 0) + ' tr/min' : '')
    + (pm.connected ? '\n' + pm.label + ' · ' + fmt(pm.power) + ' W' + (pm.hasCad ? ' · ' + fmt(pm.cadence) + ' tr/min' : '') + (trainer.connected ? ' (' + t('home-trainer : {w} W', { w: fmt(trainer._power || 0) }) + ')' : '') : '');
}
setInterval(() => { if (trainer.connected || cadS.connected || pm.connected || climb.connected) btNoteUpdate(); }, 2000);
btNoteUpdate(); setTimeout(btNoteUpdate, 1500); setTimeout(btNoteUpdate, 4000);
// erreurs inattendues : affichées dans l'onglet Appareils pour pouvoir nous les envoyer (capture d'écran)
const diagErr = (m) => { const e = $('btErr'); if (!e) return; e.hidden = false; e.textContent = (e.textContent ? e.textContent + '\n' : '') + t('Erreur : {m}', { m: String(m).slice(0, 200) }); };
addEventListener('error', (e) => diagErr(e.message || e.error));
addEventListener('unhandledrejection', (e) => diagErr(e.reason && (e.reason.message || e.reason)));
const btErrTxt = (e) => e.message === 'PEDALES' ? t('Ce sont vos pédales, déjà connectées : elles donnent la puissance et la cadence.')
  : e.message === 'TRAINER' ? t('C\'est le home-trainer : choisissez les pédales dans la liste (ou connectez-le avec son propre bouton).')
  : t('Échec : {m}', { m: (e.name ? e.name + ' – ' : '') + (e.message || e) });
$('btTrainer').addEventListener('click', async () => {
  if (trainer.connected) { trainer.disconnect(); src = fallbackSrc(); setSt('stTrainer', t(src === pm ? 'Non connecté' : 'Non connecté : puissance au clavier')); $('btTrainer').classList.remove('on'); $('btTrainer').textContent = t('Connecter le home-trainer'); return; }
  if (!btAvailable() && !await btReady()) { btNoteUpdate(); setSt('stTrainer', btHelp(), 'err'); return; }
  setSt('stTrainer', t('Recherche… choisissez votre home-trainer dans la fenêtre'));
  try { await connectTrainer(); }
  catch (e) { setSt('stTrainer', e.name === 'NotFoundError' ? t('Aucun appareil choisi') : btErrTxt(e), 'err'); }
});
// known : appareil mémorisé (reconnexion à l'ouverture, sans fenêtre de choix)
async function connectTrainer(known) {
  const name = await trainer.connect(known);
  jlog('BLUETOOTH', `home-trainer connecté${known ? ' tout seul' : ''} : ${name} (${trainer.mode})`);
  src = trainer; trainer.difficulty = parseFloat($('difficulty').value);
  setSt('stTrainer', t('{name} connecté', { name }) + (trainer.mode === 'fec' ? t(' (mode Tacx)') : '') + t(trainer.cp ? ' : puissance, cadence et pente' : ' (lecture seule, pente non pilotée)'), 'ok');
  $('btTrainer').classList.add('on'); $('btTrainer').textContent = t('Déconnecter');
  vgAuto();
}
// liaison perdue : reconnexion automatique (bluetooth.js) ; la sortie continue d'être enregistrée comme sortie au home-trainer
trainer.onchange = (s) => {
  jlog('BLUETOOTH', `home-trainer : ${s}${running ? ' (en sortie, km ' + fmt(bike.s / 1000, 1) + ')' : ''}`);
  if (s === 'reconnexion') { setSt('stTrainer', t('Liaison perdue : reconnexion automatique…'), 'err'); if (running) toast(t('Home-trainer déconnecté : reconnexion automatique…'), 8); }
  else if (s === 'reconnecté') { src = trainer; setSt('stTrainer', t('{name} reconnecté', { name: trainer.label }), 'ok'); $('btTrainer').classList.add('on'); $('btTrainer').textContent = t('Déconnecter'); if (running) toast(t('Home-trainer reconnecté'), 3); }
  else if (s === 'déconnecté') { src = fallbackSrc(); kbd.power = 0; setSt('stTrainer', t(src === pm ? 'Liaison perdue' : 'Liaison perdue : reconnectez-le (puissance au clavier en attendant)'), 'err'); $('btTrainer').classList.remove('on'); $('btTrainer').textContent = t('Connecter le home-trainer'); if (running) toast(t('Home-trainer introuvable : reconnectez-le dans Menu > Matériel. La sortie est gardée.'), 10); }
};
$('btHr').addEventListener('click', async () => {
  if (hrm.connected) { hrm.disconnect(); setSt('stHr', t('Non connectée')); $('btHr').classList.remove('on'); $('btHr').textContent = t('Connecter la ceinture cardio'); return; }
  if (!btAvailable() && !await btReady()) { btNoteUpdate(); setSt('stHr', btHelp(), 'err'); return; }
  setSt('stHr', t('Recherche… mouillez la ceinture et choisissez-la dans la fenêtre'));
  try { await connectHr(); }
  catch (e) { setSt('stHr', e.name === 'NotFoundError' ? t('Aucune ceinture choisie') : t('Échec : {m}', { m: (e.name ? e.name + ' – ' : '') + (e.message || e) }), 'err'); }
});
async function connectHr(known) { const n = await hrm.connect(known); setSt('stHr', t('{name} connectée', { name: n }), 'ok'); $('btHr').classList.add('on'); $('btHr').textContent = t('Déconnecter'); }
hrm.onchange = (s) => {
  jlog('BLUETOOTH', `ceinture cardio : ${s}`);
  if (s === 'reconnexion') setSt('stHr', t('Liaison perdue : reconnexion automatique…'), 'err');
  else if (s === 'reconnectée') setSt('stHr', t('{name} connectée', { name: hrm.device?.name || t('Ceinture cardio') }), 'ok');
  else if (s === 'déconnectée') { setSt('stHr', t('Liaison perdue'), 'err'); $('btHr').classList.remove('on'); $('btHr').textContent = t('Connecter la ceinture cardio'); }
};
// ---------- pédales à capteur de puissance (ASSIOMA…, demande Patrick) : leur puissance passe avant celle du home-trainer ----------
const pmOff = (txt, cls) => { setSt('stPm', txt, cls); $('btPm').classList.remove('on'); $('btPm').textContent = t('Connecter les pédales de puissance'); if (src === pm) { src = kbd; kbd.power = 0; } };
$('btPm').addEventListener('click', async () => {
  if (pm.connected || pm.retrying) { pm.disconnect(); btKnown.forget('pm'); pmOff(t('Non connectées')); return; }
  if (!btAvailable() && !await btReady()) { btNoteUpdate(); setSt('stPm', btHelp(), 'err'); return; }
  setSt('stPm', t('Recherche… faites tourner les pédales et choisissez-les dans la fenêtre'));
  try { await connectPm(); }
  catch (e) { setSt('stPm', e.name === 'NotFoundError' ? t('Aucun appareil choisi') : btErrTxt(e), 'err'); }
});
async function connectPm(known) {
  const name = await pm.connect(known, { trainer });
  jlog('BLUETOOTH', `pédales de puissance connectées${known ? ' toutes seules' : ''} : ${name}`);
  pmOn();
}
function pmOn() {
  if (src === kbd) src = pm;
  setSt('stPm', t('{name} connectées : puissance et cadence', { name: pm.label }), 'ok'); $('btPm').classList.add('on'); $('btPm').textContent = t('Déconnecter');
}
pm.onchange = (s) => {
  jlog('BLUETOOTH', `pédales de puissance : ${s}${running ? ' (en sortie, km ' + fmt(bike.s / 1000, 1) + ')' : ''}`);
  if (s === 'reconnexion') { setSt('stPm', t('Liaison perdue : reconnexion automatique…'), 'err'); if (running) toast(t('Pédales déconnectées : reconnexion automatique…'), 6); }
  else if (s === 'reconnecté') { pmOn(); if (running) toast(t('Pédales reconnectées'), 3); }
  else if (s === 'déconnecté') { pmOff(t('Liaison perdue'), 'err'); if (running) toast(t('Pédales introuvables : reconnectez-les dans Menu > Matériel. La sortie est gardée.'), 10); }
};
// ---------- capteur de cadence séparé (Xplova Noza S : ce home-trainer n'envoie pas la cadence) ----------
const cadOff = (txt, cls) => { setSt('stCad', txt, cls); $('btCad').classList.remove('on'); $('btCad').textContent = t('Connecter un capteur de cadence'); };
const cadOn = () => { setSt('stCad', t('{name} connecté : la cadence vient de ce capteur', { name: cadS.label }), 'ok'); $('btCad').classList.add('on'); $('btCad').textContent = t('Déconnecter'); };
$('btCad').addEventListener('click', async () => {
  if (cadS.connected || cadS.retrying) { cadS.disconnect(); btKnown.forget('cad'); cadOff(t('Non connecté')); return; }
  if (!btAvailable() && !await btReady()) { btNoteUpdate(); setSt('stCad', btHelp(), 'err'); return; }
  setSt('stCad', t('Recherche… faites tourner les pédales et choisissez le capteur dans la fenêtre'));
  try { await connectCad(); }
  catch (e) { setSt('stCad', e.name === 'NotFoundError' ? t('Aucun appareil choisi') : btErrTxt(e), 'err'); }
});
async function connectCad(known) {
  const name = await cadS.connect(known, { trainer, pm });
  jlog('BLUETOOTH', `capteur de cadence connecté${known ? ' tout seul' : ''} : ${name}`); cadOn();
}
cadS.onchange = (s) => {
  if (s !== 'connecté') jlog('BLUETOOTH', `capteur de cadence : ${s}${running ? ' (en sortie, km ' + fmt(bike.s / 1000, 1) + ')' : ''}`);
  if (s === 'reconnexion') setSt('stCad', t('Liaison perdue : reconnexion automatique…'), 'err');
  else if (s === 'reconnecté') cadOn();
  else if (s === 'déconnecté') cadOff(t('Liaison perdue'), 'err');
};
// ---------- simulateurs de pente (12.80, Patrick) : Wahoo CLIMB et Tacx Alpine ----------
const climbOff = (txt, cls) => { setSt('stClimb', txt, cls); $('btClimb').classList.remove('on'); $('btClimb').textContent = t('Connecter le Wahoo CLIMB'); };
const climbOn = () => { setSt('stClimb', t('{name} connecté : il suit la pente de la route', { name: climb.label }), 'ok'); $('btClimb').classList.add('on'); $('btClimb').textContent = t('Déconnecter'); };
$('btClimb').addEventListener('click', async () => {
  if (climb.connected || climb.retrying) { climb.disconnect(); btKnown.forget('climb'); climbOff(t('Non connecté')); return; }
  if (!btAvailable() && !await btReady()) { btNoteUpdate(); setSt('stClimb', btHelp(), 'err'); return; }
  setSt('stClimb', t('Recherche… choisissez « KICKR CLIMB » dans la fenêtre'));
  try { await connectClimb(); }
  catch (e) { setSt('stClimb', e.name === 'NotFoundError' ? t('Aucun appareil choisi') : btErrTxt(e), 'err'); }
});
window.__climb = climb;
async function connectClimb(known) {
  const name = await climb.connect(known);
  jlog('BLUETOOTH', `simulateur de pente connecté${known ? ' tout seul' : ''} : ${name}`); climbOn();
}
climb.onchange = (s) => {
  if (s !== 'connecté') jlog('BLUETOOTH', `simulateur de pente : ${s}${running ? ' (en sortie, km ' + fmt(bike.s / 1000, 1) + ')' : ''}`);
  if (s === 'reconnexion') setSt('stClimb', t('Liaison perdue : reconnexion automatique…'), 'err');
  else if (s === 'reconnecté') climbOn();
  else if (s === 'déconnecté') climbOff(t('Liaison perdue'), 'err');
};
// Tacx Alpine : Garmin ne publie pas de commande Bluetooth. C'est le home-trainer (NEO 2T ou NEO 3M) qui l'incline, d'après la
// pente que l'appli lui envoie déjà. Rien à connecter : on note qu'il est là, et on dit si la pente lui arrive vraiment.
let alpine = false; try { alpine = localStorage.getItem('simvelo:alpine') === '1'; } catch (e) {}
const alpineOkHt = () => trainer.connected && !!trainer.cp && /tacx|neo/i.test(trainer.label);
function alpineSuit() { return alpine && alpineOkHt(); }
function alpineUI() {
  const b = $('btAlpine'), txt = t(alpine ? "Je n'ai plus de Tacx Alpine" : "J'ai un Tacx Alpine"); if (b.textContent !== txt) b.textContent = txt; b.classList.toggle('on', alpine);
  const [s, c] = !alpine ? [t('Non utilisé'), ''] : alpineOkHt() ? [t('{name} lui transmet la pente de la route', { name: trainer.label }), 'ok']
    : trainer.connected ? [t("L'Alpine demande un home-trainer Tacx NEO 2T ou NEO 3M"), 'err'] : [t("Connectez votre home-trainer Tacx : c'est lui qui incline l'Alpine"), ''];
  if ($('stAlpine').textContent !== s) setSt('stAlpine', s, c);
}
$('btAlpine').addEventListener('click', () => { alpine = !alpine; try { alpine ? localStorage.setItem('simvelo:alpine', '1') : localStorage.removeItem('simvelo:alpine'); } catch (e) {} alpineUI(); });
alpineUI(); setInterval(alpineUI, 1000);
// ---------- vitesses virtuelles (pignon unique ou plateaux + cassette) ----------
const vg = new VGear(); window.__vg = vg;
let vgNeed = 0, vgCad = 0;
const vgActive = () => vg.mode !== 'off' && src === trainer && trainer.connected;
// puissance qu'il faut pour rouler à v (m/s) sur cette pente (pente ressentie réglable), vent compris
function powerAt(v, grade) {
  const g = grade * trainer.difficulty, th = Math.atan(g), w = v + (bike.wind || 0);
  return (bike.mass * 9.81 * (bike.crr * Math.cos(th) + Math.sin(th)) + 0.5 * bike.rho * bike.cda * w * Math.abs(w)) * v / bike.eff;
}
// Vitesses virtuelles en mode PENTE (« track resistance », comme BikeControl / SHIFTR), plus en mode ERG :
// en ERG, la consigne dépendait de la cadence et le home-trainer corrigeait lui aussi la cadence → deux régulations
// qui se répondent = puissance qui oscille (constaté avec Zwift Ride + KICKR CORE 2). Ici le home-trainer reste en
// simulation : on lui envoie la pente qui donne, sur son vrai pignon, la même force aux pédales que sur le rapport
// choisi. Il régule lui-même, vite et en douceur ; la vitesse vient de la puissance mesurée.
let vgK = 1, vgCadT = 0, vgLogT = 0;
// vrai rapport de la chaîne sur le home-trainer (réglage) : on ne se fie PLUS à la vitesse annoncée par le home-trainer,
// qui chez certains (essai Patrick 11.40) suit déjà la sortie et annulait l'effet des vitesses
// Essai « façon Zwift » (adresse d'essai ?vgzwift=1, retenue dans l'appareil ; ?vgzwift=0 pour revenir) : effet proportionnel au rapport,
// dureté à la vitesse cadence × rapport, vitesse d'après la puissance, descentes divisées par deux. Avec l'effet proportionnel,
// la puissance mesurée vaut celle de la route à cadence × rapport : vitesse et effort coïncident (pas de vitesse gratuite).
const VG_ZWIFT = (() => { try { const q = new URLSearchParams(location.search).get('vgzwift'); if (q === '1') localStorage.setItem('simvelo:vgzwift', '1'); else if (q === '0') localStorage.removeItem('simvelo:vgzwift'); return localStorage.getItem('simvelo:vgzwift') === '1'; } catch (e) { return false; } })();
const VG_GAIN = VG_ZWIFT ? 1 : 2;
trainer.descMoitie = VG_ZWIFT;   // essai façon Zwift : descentes à moitié aussi sans vitesses virtuelles (tout home-trainer)
// VG_GAIN hors essai : rapport^2 : passer de 46 à 30 = pente envoyée −58 % au lieu de −35 % (essai Patrick 11.47 sur KICKR CORE)
const vgReal = () => (parseFloat($('vgRealF').value) || 50) / (parseFloat($('vgRealC').value) || 17);
function vgStep(dt, grade) {
  // Comme sur un vrai vélo à roues de 700 (2,105 m) : vitesse = cadence × développement du rapport choisi.
  // La résistance envoyée est celle de la route virtuelle À CETTE VITESSE, ramenée au vrai rapport de la chaîne :
  // force au home-trainer = force de la route × (rapport choisi / vrai rapport) → même effort aux pédales que dehors.
  const now = performance.now(), c = src.cadence || 0;
  if (c > 0) { vgCadT = now; vgCad += (c - vgCad) * Math.min(1, dt * 3); }
  else if (now - vgCadT > 2500) vgCad = 0;                  // trous de cadence < 2,5 s ignorés (trames perdues)
  bike.step(dt, src.power || 0, grade);
  const pedal = vgCad > 20, vCad = vgCad / 60 * vg.dev();
  // on pédale : le vélo suit cadence × développement (roue libre seulement si on descend plus vite que le rapport)
  if (!VG_ZWIFT && pedal && vCad > bike.v) bike.v += (vCad - bike.v) * Math.min(1, dt * 3);
  const v = pedal ? vCad : bike.v;   // dureté toujours calculée à cadence × rapport (en roue libre : vitesse du vélo)
  vgK = Math.max(0.1, Math.min(5, Math.pow(vg.ratio() / vgReal(), VG_GAIN)));   // effet très marqué (choix Patrick) : le home-trainer a une résistance minimale qui écrase les petits rapports
  const g = (VG_ZWIFT && grade < 0 ? grade / 2 : grade) * trainer.difficulty * (trainer.load || 1), th = Math.atan(g), w = v + (bike.wind || 0);   // façon Zwift : descentes à moitié
  const m = bike.mass * 9.81, crr = trainer.crr || 0.004;
  const F = m * (crr * Math.cos(th) + Math.sin(th)) + 0.5 * bike.rho * bike.cda * w * Math.abs(w);   // force de la route virtuelle à la vitesse v
  // vitesses virtuelles arrivées en pleine sortie : on part de la dureté de la route (k = 1) et on va en douceur vers celle du rapport
  const doux = vgDouxT ? Math.min(1, (now - vgDouxT) / VG_DOUX) : 1; if (doux >= 1) vgDouxT = 0;
  trainer.vgEff = Math.max(-0.1, Math.min(0.2, (1 + (vgK - 1) * doux) * F / m - crr));   // pente qui donne k × F sur le home-trainer (sa résistance au roulement comprise)
  vgNeed = 0;
  if (now - vgLogT > 15000 || (vgShiftAt && vgShiftAt > vgLogT && now - vgShiftAt > 2500)) {   // journal : 15 s et 2,5 s après chaque changement
    vgLogT = now;
    jlog('VITESSES', `${VG_ZWIFT ? 'essai façon Zwift · ' : ''}${vg.label(fmt, t)} · cadence ${Math.round(vgCad)} · cadence × développement ${fmt(vCad * 3.6, 1)} km/h · vélo ${fmt(bike.v * 3.6, 1)} km/h · home-trainer ${fmt(trainer.speedKmh || 0, 1)} km/h · k ${fmt(vgK, 2)} (effet ×${VG_GAIN}) · pente route ${fmt(grade * 100, 1)} % · envoyée ${fmt((trainer.vgEff || 0) * 100, 1)} % · ${Math.round(src.power || 0)} W · ${trainer.mode} · écriture ${Math.round(trainer.wLag || 0)} ms, ${trainer.wq?.size || 0} en attente`);
  }
}
let vgShiftAt = 0, vgDouxT = 0; const VG_DOUX = 12000;
function vgUI() {
  vg.mode = $('vgMode').value; vg.front = $('vgFront').value; vg.cass = $('vgCass').value;
  $('vgCassRow').hidden = vg.mode !== 'cass'; $('vgNote').hidden = vg.mode === 'off'; $('vgRealRow').hidden = vg.mode === 'off';
  const rk = $('vgRealKind').value; if (rk !== 'bike') $('vgRealC').value = '14'; if (rk === 'zr') $('vgRealF').value = '42';
  $('vgRealFL').hidden = rk === 'zr'; $('vgRealCL').hidden = rk !== 'bike';
  trainer.gearOff = 0; trainer.sentGrade = null; trainer.vgEff = null; if (vg.mode === 'off' && !(wk && !wk.done && wk.target() != null)) trainer.setTarget(null);
  pbKey = '';
}
$('vgFront').innerHTML = Object.keys(FRONTS).map(k => `<option value="${k}">${k.includes('/') ? k : t('mono-plateau {n}', { n: k })}</option>`).join('');
$('vgCass').innerHTML = Object.keys(CASSETTES).map(k => `<option value="${k}">${k}</option>`).join('');
$('vgFront').value = '50/34'; $('vgCass').value = '11-30';
$('vgRealF').innerHTML = [30, 34, 36, 38, 39, 40, 42, 44, 46, 48, 50, 52, 53, 54].map(n => `<option>${n}</option>`).join(''); $('vgRealF').value = '50';
$('vgRealC').innerHTML = Array.from({ length: 25 }, (_, k) => 10 + k).map(n => `<option>${n}</option>`).join(''); $('vgRealC').value = '17';
$('vgRealKind').value = 'bike';
for (const id of ['vgMode', 'vgFront', 'vgCass', 'vgRealKind', 'vgRealF', 'vgRealC']) $(id).addEventListener('change', () => { if (id === 'vgMode' && !restaure) vgChoisi(); vgUI(); saveUI(); });
// Vraies vitesses ou vitesses virtuelles, choisies toutes seules selon le home-trainer (Patrick, 2026-12-29 : elles restaient virtuelles sur
// son Neo 2T après un essai du Zwift Ride). Virtuelles si les manettes sont là, ou si ce home-trainer a déjà servi avec elles (manettes
// endormies au départ) ; sinon vraies vitesses, sauf choix fait à la main (Zwift Cog et boutons à l'écran), retenu pour ce home-trainer.
// Retenu par NOM (« KICKR CORE 1A2B ») : l'identifiant Bluetooth change d'une fois à l'autre dans Chrome.
const VG_CLE = 'simvelo:vgTrainers'; let vgAttente = null;
const vgLus = () => { try { return JSON.parse(localStorage.getItem(VG_CLE)) || {}; } catch (e) { return {}; } };
const vgNom = () => (trainer.connected && (trainer.device?.name || trainer.device?.id)) || '';
function vgRetenir(mode, cle = vgNom()) { if (!cle) return; try { localStorage.setItem(VG_CLE, JSON.stringify({ ...vgLus(), [cle]: mode })); } catch (e) {} }
function vgChoisi() { const m = $('vgMode').value; vgDouxT = 0; if (vgNom()) vgRetenir(m); else vgAttente = m; }   // choisi avant de connecter : vaut pour le prochain home-trainer
function vgAuto() {
  if (!vgNom()) return;
  const avant = $('vgMode').value, lus = vgLus(), virt = avant !== 'off' ? avant : lus['*'] || 'cog';
  const m = zr.count ? virt : vgAttente || lus[vgNom()] || ($('vgRealKind').value === 'cog' ? avant : 'off');
  if (zr.count || vgAttente) vgRetenir(m); vgAttente = null;
  if (m === avant) return;
  if (avant !== 'off') vgRetenir(avant, '*');   // pignon unique ou cassette : retrouvé avec les manettes
  $('vgMode').value = m; vgUI(); saveUI();
  jlog('VITESSES', `${vgNom()} : ${m === 'off' ? 'vraies vitesses du vélo' : 'vitesses virtuelles'} (choix automatique)`);
  if (m === 'off') toast(t('Pas de Zwift Ride : les vraies vitesses de votre vélo sont utilisées.'), 6);
}
// ---------- manettes Zwift Ride : vitesses virtuelles, pause, menu, caméra ----------
const zr = new ZwiftRideCtl(); window.__zr = zr;
const GEARS = 12, GEAR0 = 6; let gear = GEAR0;
function shift(d, front = false) {
  if (src === kbd && running) { kbd.power = Math.max(0, Math.min(1500, kbd.power + 10 * d)); toast(t('{w} W', { w: kbd.power })); return; }
  if (vg.mode !== 'off') { vg.shift(d, front && vg.mode === 'cass'); vgShiftAt = performance.now(); trainer.lastSend = 0; return; }   // rapport affiché en gras dans le panneau (plus de bulle, demande Patrick)
  gear = Math.max(1, Math.min(GEARS, gear + d)); trainer.gearOff = (gear - GEAR0) * 0.01; trainer.sentGrade = null;
  toast(t('Vitesse {g} / {n}', { g: gear, n: GEARS }));
}
zr.onpress = (k) => {
  manetteAllumer($('zrEtat'), k, true);   // dessin de l'état (Matériel) : le bouton prend sa couleur
  if (tvMode || cafeOuvert()) return;
  if (bienvenue.ouvert) { if (k === 'a' && bienvenue.etape === 2 && bienvenue.pret) bienvenue.fermer(); return; }   // l'appui qui réveille les manettes ne lance pas la sortie
  if (!$('menu').hidden && pageCur === 'manettes') { manettes.montrer(k); return; }   // page de réglage : le bouton appuyé s'éclaire, rien ne démarre
  if (!running || !$('menu').hidden) { if (k === 'a') ($('grpStart').hidden ? $('go') : $('grpStartBtns').firstChild).click(); return; }
  const av = ZR_VITESSES.includes(k) ? actionDe(k) : 'auto';   // boutons de vitesses réglés dans « Boutons des manettes »
  if (av !== 'auto') { zrAction(av, k); return; }
  switch (k) {
    case 'shiftUpR': shift(+1); break;
    case 'shiftDnR': shift(vg.mode === 'cass' ? -1 : +1); break;
    case 'shiftUpL': shift(vg.mode === 'cass' ? +1 : -1, true); break;
    case 'shiftDnL': shift(-1, true); break;
    case 'powerL': case 'powerR': ACT.pause(); break;
    default: if (ZR_NOMS[k]) zrAction(actionDe(k), k);   // croix et boutons de couleur : au choix (manettes.js)
  }
};
// 12.86 : fonctions attribuables ; celles qui durent tant que le bouton est tenu sont arrêtées par onrelease
const zrTenu = {};   // bouton tenu → action en cours
function zrTient(a, on) { if (a === 'regG') regard.left = on; else if (a === 'regD') regard.right = on; else if (a === 'frein') bike.brake = on; }
zr.onrelease = (k) => { manetteAllumer($('zrEtat'), k, false); const a = zrTenu[k]; if (!a) return; delete zrTenu[k]; if (!Object.values(zrTenu).includes(a)) zrTient(a, false); };
function zrAction(a, k) {
  switch (a) {
    case 'pause': ACT.pause(); break;
    case 'dur': shift(+1); break;
    case 'facile': shift(-1); break;
    case 'platDur': shift(+1, vg.mode === 'cass'); break;   // sans plateaux (Zwift Cog, vraies vitesses) : comme un pignon
    case 'platFacile': shift(-1, vg.mode === 'cass'); break;
    case 'menu':   // un seul appui par mégarde ne coupe pas la sortie
      if (performance.now() - (zr.menuAt || 0) < 3000) { zr.menuAt = 0; ACT.menu(); } else { zr.menuAt = performance.now(); toast(t('Appuyez encore sur {b} pour revenir au menu', { b: ZR_NOMS[k] }), 3); } break;
    case 'cam': ACT.cam(); break;
    case 'camPrev': ACT.camPrev(); break;
    case 'regG': case 'regD': case 'frein': zrTenu[k] = a; zrTient(a, true); break;
    case 'plus': ACT.up(false); break;
    case 'moins': ACT.down(false); break;
    case 'etape': if (wk && !wk.done) ACT.skip(); else ACT.snd(); break;
    case 'son': ACT.snd(); break;
    case 'photo': ACT.photo(); break;
    case 'video': ACT.video(); break;
    case 'carte': if (rideMapOpen()) closeRouteMap(); else if (!finished && route && !routeMapOpen()) rideMapCharge(true); break;
    case 'compteurs': ACT.feel(); break;
    case 'sacoches': if (!kitF.fermer()) kitOpen(); break;
    case 'feux': if (feuxAuto()) toast(t('Feux automatiques : ils s\'allument seuls à la nuit (réglage dans Matériel).'), 4); else if (!feuxPris()) kitOpen(); else { feuxRegle(!feuxOn); toast(t(feuxOn ? 'Feux allumés' : 'Feux éteints')); } break;
    case 'voix': if ($('voixBox').hidden) ACT.voix(); else voixFerme(); break;
  }
}
const manettes = manettesInstaller($('mnBox'));
const zrPad = {};   // dernière valeur de chaque palette (les deux manettes peuvent l'envoyer séparément)
zr.onpaddle = (ps) => { for (const p of ps) zrPad[p.loc] = p.val; const pal = Object.values(zrPad).some(v => Math.abs(v) >= 25); manetteAllumer($('zrEtat'), 'palL', pal); manetteAllumer($('zrEtat'), 'palR', pal); const on = Object.values(zrPad).filter(v => Math.abs(v) >= 25).length >= 2; if (on !== !!zr.braking) { zr.braking = on; bike.brake = on; } };
// manettes : la gauche et la droite peuvent être deux appareils Bluetooth séparés → on les connecte l'une après l'autre
function zrEtat() {   // dessin des deux manettes (Matériel) : vert seulement si un bouton de ce côté est arrivé
  const n = zr.count, c = (x) => !n ? 'off' : !zr.connected ? 'perdu' : zr.vus[x] ? 'ok' : 'att';
  $('zrEtat').hidden = !n; if (n) manettesEtat($('zrEtat'), { gauche: c('gauche'), droite: c('droite') });
}
function zrUI(err) {
  zrEtat();
  const n = zr.count, sides = zr.sides(), bat = zr.devs.map(d => d.battery).filter(b => b != null);
  $('btZr').hidden = n >= 1; $('btZrOff').hidden = n === 0; $('btZrAll').hidden = n >= 2;
  $('btZrAll').textContent = n === 0 ? t('Recherche élargie (si « Zwift Ride » n\'apparaît pas)') : t('Ajouter l\'autre manette (seulement si ses boutons ne répondent pas)');
  $('btZr').classList.toggle('on', n > 0);
  if (err) return;
  if (!n) { setSt('stZr', t('Non connectées')); return; }
  if (!zr.connected) { setSt('stZr', t('Liaison perdue : reconnexion automatique… (appuyez sur un bouton des manettes pour les réveiller)'), 'err'); return; }
  const name = (s) => s === 'gauche' ? t('gauche') : s === 'droite' ? t('droite') : t('côté inconnu (appuyez sur un bouton)');
  const txt = n >= 2 ? t('2 manettes connectées : {a} et {b}', { a: name(sides[0]), b: name(sides[1]) })
    : t('Manettes Zwift Ride connectées (les boutons de droite passent par la manette gauche)');
  setSt('stZr', txt + (bat.length ? t(' (batterie {b} %)', { b: bat.join(' / ') }) : '') + (zr.v2 ? '\n' + t('Zwift Ride V2 : si les boutons ne répondent plus après 1 minute, déverrouillez les manettes une fois dans l\'appli Zwift (compte gratuit), puis reconnectez-les ici.') : ''), 'ok');
}
async function zrConnect(broad) {
  if (!btAvailable() && !await btReady()) { btNoteUpdate(); setSt('stZr', btHelp(), 'err'); return; }
  setSt('stZr', broad ? t('Choisissez une manette « Zwift Ride » dans la fenêtre (appuyez sur un bouton de cette manette)') : t('Recherche… appuyez sur un bouton des manettes et choisissez « Zwift Ride » dans la fenêtre'));
  jlog('BLUETOOTH', `manettes Zwift Ride : recherche${broad ? ' élargie' : ''}`);
  try { await zr.connect(broad); zrConnected(); }
  catch (e) { jlog('BLUETOOTH', `manettes Zwift Ride : échec${broad ? ' (recherche élargie)' : ''} · ${e.name || '?'} : ${e.message || e}`); zrUI(true); setSt('stZr', e.message === 'SAME' ? t('Cette manette est déjà connectée : choisissez l\'autre « Zwift Ride » de la liste') : e.name === 'NotFoundError' ? t('Aucune manette choisie') + (broad ? '' : t(' — si « Zwift Ride » n\'apparaissait pas, essayez la recherche élargie')) : e.message === 'LOCKED' ? t('Manettes verrouillées : sur un Zwift Ride V2, déverrouillez-les d\'abord une fois dans Zwift, puis réessayez') : t('Échec : {m}', { m: (e.name ? e.name + ' – ' : '') + (e.message || e) }), 'err'); }
}
function zrConnected(auto) {
  if ($('vgMode').value === 'off') {
    $('vgMode').value = vgLus()['*'] || 'cog'; vgUI(); saveUI();
    // manettes arrivées en pleine sortie : rapport qui garde la vitesse du moment, dureté changée en douceur
    if (running && src === trainer && trainer.connected) { vgDouxT = performance.now(); vgCad = src.cadence || 0; vg.caler(vgCad > 20 && bike.v > 1 ? bike.v / (vgCad / 60 * WHEEL) : vgReal()); }
  }
  vgRetenir($('vgMode').value);
  // vraie chaîne jamais réglée (50 × 17 d'usine) : c'est le Zwift Ride complet (42 × Zwift Cog 14)
  if ($('vgRealKind').value === 'bike' && $('vgRealF').value === '50' && $('vgRealC').value === '17') { $('vgRealKind').value = 'zr'; vgUI(); saveUI(); }
  jlog('BLUETOOTH', `manettes Zwift Ride connectées${auto ? ' toutes seules' : ''} (${zr.count}${zr.devs[0]?.fw ? ', micrologiciel ' + zr.devs[0].fw : ''})`);
  zrUI();
}
$('btZr').addEventListener('click', () => zrConnect(false));
$('btZrAll').addEventListener('click', () => zrConnect(true));
$('btZrOff').addEventListener('click', () => { zr.disconnect(); btKnown.forget('zr'); zrUI(); });
zr.onchange = (s) => {
  if (s === 'reconnexion' || s === 'reconnectée' || s === 'déconnectée' || s === 'verrouillée') jlog('BLUETOOTH', `manettes Zwift Ride : ${s}${zr.devs[0]?.fw ? ' · micrologiciel ' + zr.devs[0].fw : ''}${running ? ' (en sortie, km ' + fmt(bike.s / 1000, 1) + ')' : ''}`);
  // seulement quand la manette répond mais cache son service Zwift (verrou des Zwift Ride 1.3 et plus), jamais pour une simple coupure Bluetooth
  if (s === 'verrouillée') { toast(t('Manettes Zwift Ride verrouillées par Zwift : ouvrez Zwift une fois aujourd\'hui et connectez-y le Ride, puis revenez'), 12); zrUI(true); setSt('stZr', t('Manettes Zwift Ride verrouillées par Zwift : ouvrez Zwift une fois aujourd\'hui et connectez-y le Ride (le déblocage dure environ 24 h), puis revenez ici'), 'err'); return; }
  if (s === 'reconnexion' && running) toast(t('Manettes Zwift Ride déconnectées : reconnexion automatique…'), 6);
  if (s === 'reconnectée' && running) toast(t('Manettes Zwift Ride reconnectées'), 3);
  if (s === 'déconnectée') { zrUI(true); setSt('stZr', t('Liaison perdue avec une manette'), 'err'); } else zrUI();
};
// ---------- reconnexion toute seule à l'ouverture (appareils déjà choisis une fois) ----------
// possible seulement si le navigateur sait relister les appareils autorisés (appli Android, appli Windows, Chrome avec option) ;
// on réessaie toutes les 15 s pendant 15 min : home-trainer allumé plus tard, manettes réveillées par un appui.
let autoBtBusy = false; const autoBtT0 = Date.now();
async function autoBt() {
  if (autoBtBusy || !canAutoConnect() || Date.now() - autoBtT0 > 15 * 60e3) return;
  const K = btKnown.all();
  const need = (K.trainer && !trainer.connected && !trainer.retrying && !trainer.manual) || (K.hr && !hrm.connected && !hrm.retrying && !hrm.manual) || ((K.zr || []).length && !zr.count) || (K.pm && !pm.connected && !pm.retrying && !pm.manual) || (K.cad && !cadS.connected && !cadS.retrying && !cadS.manual) || (K.climb && !climb.connected && !climb.retrying && !climb.manual);
  if (!need) return;
  autoBtBusy = true;
  try {
    const list = await knownDevices(), by = (id) => list.find(d => d.id === id);
    // l'un après l'autre : Android n'aime pas les connexions en parallèle
    if (K.trainer && !trainer.connected && !trainer.retrying && !trainer.manual && by(K.trainer.id)) {
      const d = by(K.trainer.id); setSt('stTrainer', t('Reconnexion à {name}…', { name: K.trainer.name || t('votre home-trainer') }));
      try { if (await seen(d)) await connectTrainer(d); } catch (e) { setSt('stTrainer', t('{name} pas trouvé : allumez-le ou pédalez un peu (nouvel essai dans 15 s)', { name: K.trainer.name || t('Home-trainer') }), 'err'); }
    }
    if ((K.zr || []).length && !zr.count) {
      for (const z of K.zr.slice(0, 1)) {   // la manette gauche suffit (la droite passe par elle)
        const d = by(z.id); if (!d) continue;
        setSt('stZr', t('Reconnexion aux manettes… appuyez sur un bouton pour les réveiller'));
        try { if (await seen(d)) { await zr.attach(d, 2); zrConnected(true); } } catch (e) { zrUI(true); setSt('stZr', t('Manettes endormies : appuyez sur un bouton (nouvel essai dans 15 s)'), 'err'); }
      }
    }
    if (K.hr && !hrm.connected && !hrm.retrying && !hrm.manual && by(K.hr.id)) {
      const d = by(K.hr.id);
      try { if (await seen(d, 5000)) await connectHr(d); } catch (e) {}
    }
    if (K.cad && !cadS.connected && !cadS.retrying && !cadS.manual && by(K.cad.id)) {
      try { const d = by(K.cad.id); if (await seen(d, 5000)) await connectCad(d); } catch (e) {}
    }
    if (K.pm && !pm.connected && !pm.retrying && !pm.manual && by(K.pm.id)) {
      try { const d = by(K.pm.id); if (await seen(d, 5000)) await connectPm(d); } catch (e) {}
    }
    if (K.climb && !climb.connected && !climb.retrying && !climb.manual && by(K.climb.id)) {
      try { const d = by(K.climb.id); if (await seen(d, 5000)) await connectClimb(d); } catch (e) {}
    }
  } finally { autoBtBusy = false; }
}
setTimeout(autoBt, 1200); setInterval(autoBt, 15000);
{ const n = $('btAuto'); n.hidden = (IOS || window.SIMVELO_APP === 'android') && !canAutoConnect();
  n.textContent = canAutoConnect() ? t('Les appareils déjà choisis une fois se reconnectent tout seuls à l\'ouverture (home-trainer allumé, manettes réveillées par un appui).')
    : t('Pour que les appareils se reconnectent tout seuls à l\'ouverture : appli Android ou Windows BRIKO-RIDE ULTRA, ou dans Chrome : tapez chrome://flags, cherchez « Experimental Web Platform features », choisissez Enabled et relancez Chrome.'); }
$('difficulty').addEventListener('change', () => { trainer.difficulty = parseFloat($('difficulty').value); trainer.sentGrade = null; });
// ---------- 🎒 Sacoches (équipement pendant la sortie) ----------
// lampe casque (= case du menu), feu avant, imperméable ou doudoune (frein à l'air), sac d'hydratation 2 L (+2,3 kg)
var CAMEL_KG = 2.3;   // var : lu par setJersey() avant cette ligne
var kit = { light: true, coat: 'none', camel: false };
try { Object.assign(kit, JSON.parse(localStorage.getItem('simvelo:kit') || '{}')); } catch (e) {}
const KIT_CDA = { aero: -0.06, lamp: 0, light: 0, rain: 0.012, puffy: 0.03, gloves: 0.002, camel: 0.006 };   // SCx ajouté (m²)
function kitDrag() { return (kit.coat === 'puffy' ? KIT_CDA.puffy : kit.coat === 'rain' ? KIT_CDA.rain : 0) + (kit.camel ? KIT_CDA.camel : 0) + (kit.gloves ? KIT_CDA.gloves : 0); }
// watts en plus : air à 30 km/h (½·ρ·ΔSCx·v³, ρ = 1,2) ; poids en montée à 5 % et 15 km/h
function kitWatts(k) {
  const v = 30 / 3.6, a = 0.5 * 1.2 * KIT_CDA[k] * v * v * v;
  const f = (x) => Math.abs(x) < 0.95 ? Math.abs(x).toFixed(1).replace('.', ',') : Math.round(Math.abs(x));
  let s = a < 0 ? t('SCx −{c} m²', { c: (-KIT_CDA[k]).toFixed(3).replace('.', ',') }) + ' · ' + t('≈ −{w} W à 30 km/h (sur le plat)', { w: f(a) })
    : t('SCx +{c} m²', { c: KIT_CDA[k].toFixed(3).replace('.', ',') }) + ' · ' + t('≈ +{w} W à 30 km/h', { w: f(a) });
  if (k === 'camel') s += ' · ' + t('+{w} W en montée à 5 %', { w: Math.round(CAMEL_KG * 9.81 * 0.05 * 15 / 3.6) });
  return s;
}
const KIT_ITEMS = [
  ['lamp', KIT_ICONS.lamp, 'Lampe frontale (casque)', 'Éclaire là où vous regardez, la nuit.'],
  ['light', KIT_ICONS.light, 'Feu avant', 'Éclaire la route devant le vélo, la nuit.'],
  ['feux', KIT_ICONS.feux, 'Allumer mes feux', 'Lampe frontale et feu avant.'],   // seulement si « Feux automatiques » est sur Non
  ['aero', KIT_ICONS.aero, 'Prolongateurs', 'Allongé sur le plat : moins de frein à l\'air.'],
  ['rain', KIT_ICONS.rain, 'Imperméable', 'Au sec sous la pluie. Léger frein à l\'air.'],
  ['puffy', KIT_ICONS.puffy, 'Doudoune', 'Au chaud la nuit. Frein à l\'air plus net.'],
  ['gloves', KIT_ICONS.gloves, 'Gants chauds', 'Doigts au chaud la nuit et par temps froid.'],
  ['camel', KIT_ICONS.camel, 'Sac d\'hydratation 2 L', '2,3 kg de plus sur le dos, un peu de frein.'],
];
const kitOn = (k) => k === 'feux' ? feuxOn : k === 'aero' ? $('aero').checked : k === 'lamp' ? $('frontal').checked : k === 'light' ? kit.light : k === 'rain' ? kit.coat === 'rain' : k === 'puffy' ? kit.coat === 'puffy' : k === 'gloves' ? !!kit.gloves : kit.camel;
function kitUI() {
  const l = $('kitList'), haut = l.scrollTop;
  l.innerHTML = KIT_ITEMS.filter(([k]) => k !== 'feux' || (!feuxAuto() && feuxPris())).map(([k, ic, name, d]) => `<button type="button" class="kititem${kitOn(k) ? ' on' : ''}" data-kit="${k}"><i>${ic}</i><span><b>${t(name)}</b><small>${t(d)}</small><small class="kitw"${k === 'feux' ? ' hidden' : ''}>${KIT_CDA[k] ? kitWatts(k) : t('Pas de frein : 0 W')}</small></span><em>${k === 'feux' ? t(feuxOn ? 'Allumés' : 'Éteints') : kitOn(k) ? t('Porté') : t('Prendre')}</em></button>`).join('');
  l.scrollTop = haut;   // la liste reste où elle était
}
function kitToggle(k) {
  if (k === 'feux') { feuxRegle(!feuxOn); return; }
  if (k === 'aero') { $('aero').checked = !$('aero').checked; $('aero').dispatchEvent(new Event('change', { bubbles: true })); kitUI(); return; }
  if (k === 'lamp') $('frontal').checked = !$('frontal').checked;
  else if (k === 'light') kit.light = !kit.light;
  else if (k === 'camel') kit.camel = !kit.camel;
  else if (k === 'gloves') kit.gloves = !kit.gloves;
  else kit.coat = kit.coat === k ? 'none' : k;
  try { localStorage.setItem('simvelo:kit', JSON.stringify(kit)); } catch (e) {}
  applyMass(); kitUI();
}
$('kitList').addEventListener('click', (e) => { const b = e.target.closest('[data-kit]'); if (b) kitToggle(b.dataset.kit); });
$('kitTitre').innerHTML = BAG_ICON;
const kitF = fenetre('kit', 'kitList');
function kitOpen() { kitUI(); kitF.ouvrir(); }
// suggestions : une fois par sortie, à la tombée de la nuit et quand la pluie arrive
const kitHint = { night: 0, rain: false, cold: false }; let kitHintT = 0;
// 12.75 (Patrick) : « Feux automatiques » (Matériel), oui d'office : la lampe frontale et le feu avant pris s'allument avec la nuit.
// Non : le cycliste les allume lui-même (message à la tombée de la nuit, 🎒 Sacoches, touche L). Sans aucune lampe, le message propose de les prendre.
var feuxOn = false, feuxT = 0;
function feuxAuto() { return $('feuxAuto').value !== 'non'; }
function feuxPris() { return kit.light || $('frontal').checked; }
function feuxRegle(on) { feuxOn = on; if (on) feuxFerme(); kitUI(); }
function feuxFerme() { feuxT = 0; $('feuxMsg').hidden = true; }
function feuxMessage() {
  const l = $('frontal').checked, f = kit.light;
  $('feuxTxt').textContent = l && f ? t('🌙 La nuit tombe : allumez votre lampe frontale et votre feu avant.') : l ? t('🌙 La nuit tombe : allumez votre lampe frontale.') : f ? t('🌙 La nuit tombe : allumez votre feu avant.') : t('🌙 La nuit tombe et vous n\'avez pas de lampe.');
  $('feuxGo').textContent = l || f ? t('Allumer') : t('Prendre et allumer');
  $('feuxMsg').hidden = false; feuxT = 25;
}
$('feuxGo').addEventListener('click', () => {
  if (!feuxPris()) { $('frontal').checked = kit.light = true; try { localStorage.setItem('simvelo:kit', JSON.stringify(kit)); } catch (e) {} applyMass(); }
  feuxRegle(true);
});
$('feuxNo').addEventListener('click', feuxFerme);
$('feuxAuto').addEventListener('change', () => { feuxFerme(); kitHint.night = 0; kitUI(); });
function kitHints(night, W) {
  if (!$('feuxMsg').hidden && (!running || finished || tvMode || night < 0.05 || (feuxAuto() && feuxPris()))) feuxFerme();
  if (!running || paused || (kitHintT -= 0.2) > 0) return; kitHintT = 2;
  if (feuxT > 0 && (feuxT -= 2) <= 0) feuxFerme();
  if (night < 0.05) kitHint.night = 0;   // nouveau jour : le message reviendra le soir suivant
  const noir = !feuxPris() || (!feuxAuto() && !feuxOn), n = night > 0.6 ? 2 : night > 0.12 ? 1 : 0;   // au crépuscule, puis une 2e fois quand il fait nuit
  if (noir && n > kitHint.night && !tvMode) { kitHint.night = n; feuxMessage(); }
  else if (W.rain > 0.3 && !kitHint.rain && kit.coat !== 'rain') { kitHint.rain = true; toast(t('Il pleut : 🎒 enfilez l\'imperméable.'), 6); }
  else if (W.snow > 0.3 && !kitHint.cold && kit.coat === 'none') { kitHint.cold = true; toast(t('Il neige : 🎒 enfilez la doudoune.'), 6); }
  else if (night > 0.6 && !kitHint.cold && kit.coat === 'none') { kitHint.cold = true; toast(t('Il fait frais la nuit : 🎒 une doudoune ?'), 6); }
}
// poids : cycliste + vélo, plus les sacoches de bikepacking (plus lourd = bosses plus dures, y compris sur le home-trainer)
function bagsKg() { const v = parseFloat($('bags')?.value); return v > 0 ? Math.min(40, v) : 0; }
function applyMass() {
  // poids du cycliste et du vélo séparés (avant la 10.18, un seul champ « cycliste + vélo »)
  const r = Math.max(30, Math.min(170, parseFloat($('mass').value) || 75)), v = Math.max(5, Math.min(40, parseFloat($('bmass').value) || 8.5)), m = r + v, b = bagsKg() + (kit.camel ? CAMEL_KG : 0);
  rep.corps = r; repTexte();
  bike.mass = m + b; trainer.load = (m + b) / m; trainer.sentGrade = null;
  rider.userData.setKit?.(kit);
  rider.userData.setAero?.($('aero').checked);
  rider.userData.setBags?.(bagsKg());
  try { localStorage.setItem('simvelo:bags', String(bagsKg())); localStorage.setItem('simvelo:frontal', $('frontal').checked ? '1' : '0'); } catch (e) {}
}
try { const b = localStorage.getItem('simvelo:bags'); if (b) $('bags').value = b; $('frontal').checked = localStorage.getItem('simvelo:frontal') !== '0'; } catch (e) {}
for (const id of ['mass', 'bmass', 'bags', 'frontal', 'aero']) $(id).addEventListener('change', applyMass);
$('frontal').addEventListener('change', kitUI);
applyMass();
$('stopNo').addEventListener('click', () => { $('stopPanel').hidden = true; if (paused) ACT.pause(); });
function finSortie() {
  $('stopPanel').hidden = true; savePos(true); finished = true; paused = false; if (jump) jump.was = false; $('pause').hidden = true; $('pausebtn').textContent = t('Pause');
  if (src === trainer && trainer.connected) { trainer.setTarget(null); trainer.setRoadFeel(0, 0); }
  if (race) { raceAbandon(); return; }
  showFinish(true);
}
$('stopYes').addEventListener('click', finSortie);
$('stopStv').addEventListener('click', () => { finSortie(); sendStrava(); $('expmsg2').scrollIntoView({ block: 'nearest' }); });
$('memYes').addEventListener('click', () => { savePos('oui'); $('memTxt').textContent = t('Endroit mémorisé : la prochaine sortie repartira de là.'); $('memYes').parentElement.hidden = true; });
$('memNo').addEventListener('click', () => { if (!visite) try { localStorage.removeItem(posKey()); } catch (e) {} $('startkm').value = 0; $('memBox').hidden = true; });
$('again').addEventListener('click', () => { raceEnd(); running = false; redescenteFin(); restorePos(); visiteFinie(); $('finish').hidden = true; $('sos').hidden = true; running = false; $('hud').hidden = true; $('menu').hidden = false; showTab('rouler'); showSessBox(); });
// ---------- packs de parcours (.simvelo) ----------

// ---------- télévision ----------
const TV_URL = new URLSearchParams(location.search).get('mqtt');   // tests : relais local
const tvTx = new TvSender(), tvRx = new TvReceiver();
const routeKey = () => route ? route.name + ':' + Math.round(route.length) : '';
// empreinte courte du parcours roulé, envoyée au groupe (nom + longueur au mètre près)
function routeTag() { const k = route ? route.name + ':' + longBase() : ''; if (!k) return ''; let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
function tvCode() { let c = null; try { c = localStorage.getItem('simvelo:tvcode'); } catch (e) {} if (!/^\d{4}$/.test(c || '')) { c = newCode(); try { localStorage.setItem('simvelo:tvcode', c); } catch (e) {} } return c; }
function tvTxStatus() {
  if (!tvTx.active) { setSt('tvTxSt', t('Envoi vers la TV arrêté.')); $('tvTxGo').textContent = t('Envoyer vers la TV'); return; }
  $('tvTxGo').textContent = t("Arrêter l'envoi vers la TV");
  if (!tvTx.connected) setSt('tvTxSt', t('Connexion au relais…'));
  else if (tvTx.peerAlive) setSt('tvTxSt', t('TV reliée'), 'ok');
  else setSt('tvTxSt', t('En attente de la TV…'));
}
function startTx() { tvTx.start(tvCode(), TV_URL); try { localStorage.setItem('simvelo:tvon', '1'); } catch (e) {} tvTxStatus(); }
// Afficher sur la TV = recopie d'écran du système (marche avec toutes les marques) ; appli Android : un bouton ouvre la liste des TV
function openTvPanel() {
  const P = window.Capacitor?.Plugins?.SimVelo, ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const os = /Android/i.test(navigator.userAgent) ? 'android' : ios ? 'ios' : 'pc';
  $('tvCastBox').hidden = !P?.castScreen; $('tvCastSt').textContent = '';
  for (const el of document.querySelectorAll('#tvPanel [data-os]')) el.hidden = el.dataset.os !== os;
  $('tvGuideT').textContent = P?.castScreen ? t('Si la liste ne s\'ouvre pas') : t('Recopie d\'écran (rien à installer sur la TV)');
  tvF.ouvrir();
}
async function tvCastGo(mode) {
  const P = window.Capacitor?.Plugins?.SimVelo; let r = {};
  try { r = await P.castScreen({ mode }); } catch (e) {}
  $('tvCastSt').textContent = r.ok ? t('Choisissez votre TV dans la liste (téléphone sur le même Wi-Fi que la TV).') : t('Ce téléphone n\'a pas ouvert la liste : suivez les étapes ci-dessous.');
}
$('tvCast').addEventListener('click', () => tvCastGo('cast'));
$('tvMirror').addEventListener('click', () => tvCastGo('mirror'));
tvTx.onstatus = (m) => { if (m === 'echec') setSt('tvTxSt', t('Impossible de joindre le relais (réseau ?)'), 'err'); else tvTxStatus(); };
$('tvOpen').addEventListener('click', openTvPanel);
const tvF = fenetre('tv', 'tvListe');
$('tvTxGo').addEventListener('click', () => { if (tvTx.active) { tvTx.stop(); try { localStorage.removeItem('simvelo:tvon'); } catch (e) {} document.body.classList.remove('dash'); $('tvBadge').hidden = true; } else startTx(); tvTxStatus(); });
try { $('tv3d').checked = localStorage.getItem('simvelo:tv3d') === '1'; localStorage.removeItem('simvelo:tvon'); } catch (e) {}   // ancien mode Écran TV (relais public) retiré du menu
$('tv3d').addEventListener('change', () => { try { localStorage.setItem('simvelo:tv3d', $('tv3d').checked ? '1' : '0'); } catch (e) {} });
let tvUiT = 0;
function tvSend() {
  const w = wk && !wk.done && running ? [$('wkLabel').textContent, $('wkTarget').textContent, $('wkLeft').textContent, $('wkZone').textContent, $('wkNext').textContent, ergEtat()] : 0;
  tvTx.tick({ k: routeKey(), r: running ? 1 : 0, s: Math.round(bike.s * 10) / 10, v: Math.round((running && !paused ? bike.v : 0) * 100) / 100,
    p: Math.round(src.power), c: Math.round(src.cadence), h: hrm.value || (src === trainer ? trainer.hr : 0), e: Math.round(elapsed), md: Math.round(moy.d), mt: Math.round(moy.t), ud: Math.round(upSaute), z: paused ? 1 : 0, f: finished ? 1 : 0,
    m: camMode, x: $('sex').value === 'f' ? 'f' : 'm', j: parseInt($('mpJersey').value, 10) || 0, g: Math.round(sampleAt(route, bike.s).grade * 1000) / 1000, w, tm: simDate().getTime(), wx: wxKey, wl: Math.round(ligneNeige()), bn: banOrdre || 0 });
  const now = performance.now();
  if (now - tvUiT > 500) {
    tvUiT = now;
    const on = running && tvTx.peerAlive && !$('tv3d').checked;
    document.body.classList.toggle('dash', on); $('tvBadge').hidden = !on;
    if (!$('tvPanel').hidden) tvTxStatus();
  }
}
// côté TV
function enterTv() {
  tvMode = true; document.body.classList.add('tvmode');
  $('menu').hidden = true; $('tvScreen').hidden = false;
  try { const c = localStorage.getItem('simvelo:tvlast'); if (c) $('tvCode').value = c; const tq = localStorage.getItem('simvelo:tvq'); if (tq) $('tvQ').value = tq; } catch (e) {}
  if (/^\d{4}$/.test($('tvCode').value)) linkTv(); else $('tvCode').focus();
}
function linkTv() {
  const c = $('tvCode').value.replace(/\D/g, '');
  if (!/^\d{4}$/.test(c)) { $('tvSt').textContent = t('Le code a 4 chiffres.'); return; }
  try { localStorage.setItem('simvelo:tvlast', c); localStorage.setItem('simvelo:tvq', $('tvQ').value); } catch (e) {}
  tvState = null; tvRx.start(c, TV_URL); $('tvSt').textContent = t('Connexion au relais…');
}
tvRx.onstatus = (m) => { $('tvSt').textContent = m === 'echec' ? t('Impossible de joindre le relais (réseau ?)') : m === 'relais' ? t('Relié. En attente du téléphone : appuyez sur « Rouler ».') : t('Connexion au relais…'); };
tvRx.onmsg = (m) => { if (typeof m.s !== 'number') return; m.at = performance.now(); tvState = m; };
$('tvBe').addEventListener('click', () => { amb.unlock(); enterTv(); });
$('tvGo').addEventListener('click', linkTv);
$('tvCode').addEventListener('input', () => { if (/^\d{4}$/.test($('tvCode').value)) linkTv(); });
$('tvQuit').addEventListener('click', () => { tvRx.stop(); tvMode = false; document.body.classList.remove('tvmode'); $('tvScreen').hidden = true; $('menu').hidden = false; showTab('rouler'); src = kbd; });
function tvStop(msg) {
  running = false; paused = false; $('hud').hidden = true; $('wk').hidden = true; $('pause').hidden = true;
  $('tvScreen').hidden = false; $('tvSt').textContent = msg;
}
function tvFrame(dt) {
  const m = tvState, now = performance.now();
  if (!m) return;
  const stale = now - m.at > 15000;
  if (!running) {
    if (tvStarting || !m.r || stale) return;
    if (m.k !== routeKey()) { $('tvSt').textContent = t('Le téléphone roule sur un autre parcours. La TV ne connaît que le parcours Cap Corse ou le dernier pack chargé sur elle.'); return; }
    tvStarting = true; src = remote;
    $('startkm').value = (m.s / 1000).toFixed(3); $('quality').value = $('tvQ').value; $('prog').value = 'free';
    $('tvScreen').hidden = true;
  prepareAndStart().then(() => { tvStarting = false; src = remote; });
    return;
  }
  if (!m.r) { tvStop(t('Le téléphone est revenu au menu. En attente…')); return; }
  if (stale) { tvStop(t('Plus de nouvelles du téléphone. En attente…')); return; }
  remote.power = m.p || 0; remote.cadence = m.c || 0; remote.hr = m.h || 0; remoteClock = m.tm || null; remoteLigne = m.wl ?? null; if (remoteWx !== (m.wx || null)) { remoteWx = m.wx || null; applySeason(); }
  paused = !!m.z; $('pause').hidden = !paused; elapsed = m.e || 0; moy.d = m.md || 0; moy.t = m.mt || 0; upSaute = m.ud || 0;
  if (m.bn && m.bn[0] !== banVu) { banVu = m.bn[0]; const de = String(m.bn[2] || '').slice(0, 20); if (m.bn[3]) peinture.ecrit(pourRoute(m.bn[1]), de); else banners.encourage(pourBanderole(m.bn[1]), de); }
  const target = m.s + (paused ? 0 : (m.v || 0) * Math.min(1, (now - m.at) / 1000));
  if (Math.abs(target - bike.s) > 300) bike.s = target;
  else bike.s = Math.max(0, Math.min(route.length, bike.s + (paused ? 0 : (m.v || 0) * dt) + (target - bike.s) * Math.min(1, dt * 2)));
  bike.v = m.v || 0;
  if ((m.m | 0) !== camMode && CAMS[m.m | 0]) { camMode = m.m | 0; $('cam').textContent = t(CAMS[camMode].name); placeCamera(0, true); }
  if ($('sex').value !== m.x || String(m.j | 0) !== $('mpJersey').value) { $('sex').value = m.x === 'f' ? 'f' : 'm'; $('mpJersey').value = String(m.j | 0); setJersey(); }
  if (m.w) { $('wk').hidden = false; $('wkChart').hidden = true; [$('wkLabel').textContent, $('wkTarget').textContent, $('wkLeft').textContent, $('wkZone').textContent, $('wkNext').textContent] = m.w; ergPastille(m.w[5]); }
  else $('wk').hidden = true;
}
let defaultReal = null, defaultOrtho = null;
const K0 = () => (route && route.serie && route.serie.km0) || 0;   // km du début du tronçon dans le parcours entier
// Patrick (2026-12-30) : l'étiquette du graphique donnait les km du parcours entier, mais un D+ qui repartait de 0 à chaque tronçon.
// D+ des tronçons situés avant S.n, sans compter deux fois le km commun à deux tronçons qui se suivent ; null s'il en manque un
function dplusAvant(S, list) {
  const par = new Map(); let up = 0;
  for (const e of list) if (e.kind === 'pack' && e.serie?.id === S.id && (!par.has(e.serie.n) || e.dfin?.length)) par.set(e.serie.n, e);
  for (let n = 1; n < S.n; n++) {
    const e = par.get(n), fin = n + 1 === S.n ? S.km0 : par.get(n + 1)?.serie.km0;
    if (!e?.dfin?.length || fin == null) return null;
    const x = Math.max(0, Math.min(e.dfin.length - 1, ((e.serie.km0 || 0) + e.km - fin) * 10)), i = Math.min(e.dfin.length - 2, Math.floor(x));
    up += e.dplus - (e.dfin[i] + (e.dfin[i + 1] - e.dfin[i]) * (x - i));
  }
  return up;
}
// relu quand le parcours chargé ou « Mes parcours » change (libCache est alors un nouveau tableau)
function U0() {
  if (!route.serie) return 0;
  if (route.up0L !== libCache) { route.up0L = libCache; route.up0 = dplusAvant(route.serie, libCache); }
  return route.up0;
}
// D+ du parcours entier (tous ses tronçons), null si l'un d'eux n'est pas sur l'appareil ; en course : le parcours chargé
function UT() {
  const S = route.serie; if (!S || race) return route.totalUp;
  if (S.n === S.total) { const u = U0(); return u == null ? null : u + route.totalUp; }   // dernier tronçon : tracé chargé, même prolongé
  if (route.upTL !== libCache) { route.upTL = libCache; const f = libCache.find(e => e.kind === 'pack' && e.serie?.id === S.id && e.serie.n === S.total && e.dfin?.length), u = f ? dplusAvant(f.serie, libCache) : null; route.upT = u == null ? null : u + f.dplus; }
  return route.upT;
}
function dplusProf(s) {
  const up = Math.max(0, sampleAt(route, s).up), u0 = U0();
  return u0 == null ? `D+ ${fmt(up)} m (${t('tronçon {n}', { n: route.serie.n })})` : `D+ ${fmt(u0 + up)} m`;   // un tronçon d'avant manque : on dit que c'est celui du tronçon
}
// ---------- parcours découpé en tronçons : le suivant est préparé pendant les derniers km, puis on bascule en roulant ----------
const PRELOAD_M = 8000;
let chain = null;
function chainBan(msg, sec) {
  const b = $('chainBan'); clearTimeout(chainBan.tm);
  if (!msg) { b.hidden = true; return; }
  b.textContent = msg; b.hidden = false; if (sec) chainBan.tm = setTimeout(() => { b.hidden = true; }, sec * 1000);
}
// point du tracé (repère local) le plus proche de lat/lon, cherché entre s0 et s1
function nearestS(r, lat, lon, s0, s1) {
  const kx = Math.cos(r.lat0 * Math.PI / 180) * 111320, x = (lon - r.lon0) * kx, z = -(lat - r.lat0) * 110540;
  let best = s0, bd = 1e18;
  for (let i = Math.max(0, Math.floor(s0 / 5)); i < Math.min(r.n, Math.ceil(s1 / 5) + 1); i++) { const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < bd) { bd = d; best = i * 5; } }
  return Math.min(best, r.length);
}
async function chainInit() {
  chain = null; chainBan(null);
  const S = route?.serie; if (!S || S.n >= S.total) return;
  const nx = raids?.en ? await raids.suivant(raids.en.n + 1) : (await libList()).find(e => e.serie && e.serie.id === S.id && e.serie.n === S.n + 1);
  // jonction = début du tronçon suivant retrouvé sur notre tracé ; à défaut, 1 km avant la fin (recouvrement)
  chain = { next: nx || null, state: nx ? 'idle' : 'missing', sj: nx?.p0 ? nearestS(route, nx.p0[0], nx.p0[1], Math.max(0, route.length - 6000), route.length) : Math.max(0, route.length - 1000), told: false };
}
async function chainPreload() {
  const c = chain; c.state = 'loading';
  chainBan(t('Carte suivante en préparation… (tronçon {n}/{tot})', { n: route.serie.n + 1, tot: route.serie.total }));
  try {
    const data = await (isPret(c.next.id) ? pretGet : libGet)(c.next.id); if (!data) throw new Error('absent');
    const pk = await readPack(data);
    if (chain !== c) { pk.o?.release?.(new Set()); return; }
    if (!c.next.p0) c.sj = nearestS(route, pk.p.route.pts[0][0], pk.p.route.pts[0][1], Math.max(0, route.length - 6000), route.length);
    c.ready = { ...pk, id: c.next.id }; c.state = 'ready';
    chainBan(t('Carte suivante prête'), 4);
  } catch (e) { console.warn('tronçon suivant illisible', e); if (chain === c) { c.state = 'missing'; chainBan(t('Le tronçon suivant n\'a pas pu être lu : la sortie s\'arrêtera à la fin de ce tronçon.'), 8); } }
}
// tronçon suivant pas encore importé (conversion encore en cours sur le PC) : on le cherche à nouveau dans Mes parcours
async function chainRefresh() {
  const c = chain, S = route?.serie; if (!c || !S || c.next) return;
  const nx = raids?.en ? await raids.suivant(raids.en.n + 1) : (await libList()).find(e => e.serie && e.serie.id === S.id && e.serie.n === S.n + 1);
  if (!nx || chain !== c) return;
  c.next = nx; c.state = 'idle'; c.told = false;
  c.sj = nx.p0 ? nearestS(route, nx.p0[0], nx.p0[1], Math.max(0, route.length - 6000), route.length) : Math.max(0, route.length - 1000);
  chainBan(t('Tronçon {n}/{tot} trouvé : on continue !', { n: S.n + 1, tot: S.total }), 5);
}
function chainCheck() {
  const c = chain;
  if (c.state === 'missing') {
    if (!c.next) {
      const now = performance.now();
      if (now - (c.look || 0) > 5000) { c.look = now; chainRefresh(); }
      // compte connecté : le convertisseur PC envoie chaque tronçon sur le compte dès qu'il est fini → on le récupère tout seul
      if (raids?.en) { if (bike.s > route.length - 30) { bike.s = route.length - 30; bike.v = Math.min(bike.v, 0.5); chainBan(t('Tronçon suivant en téléchargement… un instant'), 0); } return; }
      if (jeton() && bike.s > c.sj - PRELOAD_M && now - (c.sync || 0) > 45000) { c.sync = now; acctSync(); }
      if (!c.told && bike.s > c.sj - PRELOAD_M) { c.told = true; chainBan(t('Tronçon {n}/{tot} pas encore dans Mes parcours : ajoutez-le (Menu > Parcours > Ajouter) avant la fin de ce tronçon pour continuer sans arrêt.', { n: route.serie.n + 1, tot: route.serie.total }), 12); }
      // au bout du tracé : on attend sur place au lieu de terminer la sortie
      if (bike.s > route.length - 30) { bike.s = route.length - 30; bike.v = Math.min(bike.v, 0.5); chainBan(t(jeton() ? 'En attente du tronçon {n}/{tot} : il arrivera tout seul depuis votre compte dès qu\'il sera converti (ou ajoutez-le par le menu).' : 'En attente du tronçon {n}/{tot} : ajoutez-le dans Menu > Parcours > Ajouter un parcours, la sortie reprendra ici.', { n: route.serie.n + 1, tot: route.serie.total }), 0); }
    }
    return;
  }
  if (c.state === 'idle' && bike.s > c.sj - PRELOAD_M) chainPreload();
  if (c.state === 'ready' && bike.s >= c.sj) chainSwap();
  // pas encore prêt au bout du tracé : on attend sur place (rare : téléphone très lent)
  if ((c.state === 'loading' || c.state === 'idle') && bike.s > route.length - 30) { bike.s = route.length - 30; chainBan(t('Carte suivante en préparation… un instant'), 0); }
}
async function chainSwap() {
  const c = chain; c.state = 'swapping';
  const { p, r, o, g, w, v, n, f, id } = c.ready;
  const old = sampleAt(route, bike.s), oldS = bike.s, climbed = old.up - startUp, fait = upFait(old), clock = rideClock0;
  const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, lat = route.lat0 - old.z / 110540, lon = route.lon0 + old.x / kx;
  fanFin();
  if (!visite) oublierPos();   // tronçon fini : la prochaine fois, il repart de son début
  installPack(p, r, o, g, w, v, n, f);
  rideClock0 = clock;
  const ns = nearestS(route, lat, lon, 0, Math.min(route.length, 4000));
  bike.s = ns; { const up = sampleAt(route, ns).up; upSaute = up - fait; startUp = up - climbed; }   // D+ fait : continue d'un tronçon à l'autre, comme les km roulés (Patrick, 2026-12-30)
  rec.setRoute(route); rec.jump(ns - oldS); fanDepart(); rep.r.decaler(ns - oldS);
  setCur(id); libTouch(id); if (raids?.en) raids.change(raids.en.n + 1); else garderRepere(ns); savePos(true); boars.reset(bike.s); nomades.reset(bike.s); boats.clear(); birds.clear();
  const st = sampleAt(route, bike.s); lane = laneFor(); placeRider(st); placeCamera(0, true);
  road.update(bike.s, q.radius + 300, 600);
  chainBan(t('Tronçon {n}/{tot} : chargement du décor…', { n: route.serie?.n || '?', tot: route.serie?.total || '?' }));
  const t0 = performance.now();
  for (let k = 0; k < 900; k++) {
    const s1 = sampleAt(route, bike.s);
    bornAt = -100; setAhead();
    const rr = updateTiles(s1.x, s1.z, 40), rc = cover.update(terrain, s1.x, s1.z, q.cover, q.coverD, 12) || 0; rr.pending += rc; rr.total += rc;
    if (startReady(rr, rc, t0)) break;
    await new Promise(requestAnimationFrame);
  }
  chainBan(t('Tronçon {n}/{tot}', { n: route.serie?.n || '?', tot: route.serie?.total || '?' }), 4);
  drawLib(); await chainInit(); saveSession();
}
async function readPack(buf, wait = 6000) {
  const p = parsePack(await unwrapPack(buf)), rg = regionFor(p.route.pts, wait), rw = eauFor(p.route.pts, wait), rv = vieFor(p.route.pts, wait), rn = natFor(p.route.pts, wait), rf = fortsFor(p.route.pts, wait);
  const [r] = await Promise.all([loadRealData(p.terrain), Promise.race([loadCalanques(p.route.pts), new Promise(res => setTimeout(res, 15000))])]);
  const o = p.ortho ? new Ortho(new Uint8Array(p.ortho), renderer.capabilities.getMaxAnisotropy()) : null;
  return { p, r, o, g: await rg, w: await rw, v: await rv, n: await rn, f: await rf };
}
async function applyPack(buf, remember) {
  const { p, r, o, g, w, v, n, f } = await readPack(buf);
  installPack(p, r, o, g, w, v, n, f);
  if (remember) await savePack(buf);
}
function installPack(p, r, o, g, w, v, n, f) {
  region = g || null; eau = w || null; vie = v || null; nat = n || null; fortsD = f || null; regPts = p.route.pts;
  if (ortho && ortho !== defaultOrtho) ortho.release(new Set());
  real = r; ortho = o;
  packLandmarks = Array.isArray(p.header.landmarks) ? p.header.landmarks : null;
  packPlaces = Array.isArray(p.header.places) ? p.header.places : null;
  packLakes = Array.isArray(p.header.lakes) ? p.header.lakes : null;
  packRoads = Array.isArray(p.header.roads) ? p.header.roads : null;
  packRails = Array.isArray(p.header.rails) ? p.header.rails : null;
  loadRoute(p.header.surface ? { ...p.route, surface: p.header.surface } : p.route);
  route.serie = p.header.serie && p.header.serie.id ? p.header.serie : null;
  $('packSt').textContent = t('Pack chargé : {n}', { n: p.header.name || p.route.name }); $('packRow').hidden = false;
}
const packMeta = (p) => ({ ...packDplus(p), serie: p.header.serie && p.header.serie.id ? p.header.serie : null, p0: p.route.pts[0].slice(0, 2) });
// ---------- « Mes parcours » ----------
let pretCache = [];
let curLib = (() => { try { return localStorage.getItem('simvelo:cur') || 'corse'; } catch (e) { return 'corse'; } })();
function setCur(id) { curLib = id; try { localStorage.setItem('simvelo:cur', id); } catch (e) {} }
function backToCorse(load = true, gpx = DEFAULT_GPX) {
  if (ortho && ortho !== defaultOrtho) ortho.release(new Set());
  real = defaultReal; ortho = defaultOrtho; region = regPts = eau = vie = nat = fortsD = null; packLandmarks = packPlaces = packLakes = packRoads = packRails = null;
  if (load) loadRoute(gpx); $('packRow').hidden = true;
}
async function openLib(id, auto = false) {
  if (id === NA_ID && auto && !naOffert()) id = 'corse';   // après janvier : retour au Cap Corse
  if (id === 'corse') { backToCorse(); forgetPack(); }
  else if (id === NA_ID) backToCorse(true, NA_GPX);
  else if (isPret(id)) {   // parcours prêté (course ou invitation de groupe) : hors « Mes parcours »
    const e = (await pretList()).find(x => x.id === id), data = await pretGet(id);
    if (!e || !data) throw new Error(t('parcours prêté expiré'));
    $('err').textContent = t('Chargement du pack…'); await applyPack(data, false);
  }
  else {
    const e = (await libList()).find(x => x.id === id), data = await libGet(id);
    if (!e || !data) throw new Error(t('parcours introuvable'));
    if (e.kind === 'pack') { $('err').textContent = t('Chargement du pack…'); await applyPack(data, false); }
    else { if (auto) { backToCorse(); setCur('corse'); } else { $('err').textContent = t('Un fichier GPX doit d\'abord être converti en parcours 3D : conversion en ligne lancée (ou utilisez le convertisseur BRIKO-RIDE ULTRA pour PC).'); gpxToConvert(data, e.name); } drawLib(); return; }   // GPX brut : plus roulable tel quel, on le convertit
    libTouch(id);
  }
  setCur(id); $('err').textContent = ''; restorePos(); drawLib(); chainInit(); preparerTraces();
}
let drawGen = 0, naDplus = null;
// Nouvel An : proposé sur la page Rouler tant qu'on ne l'a ni choisi ni écarté
function naBandeau() {
  let vu = false; try { vu = !!localStorage.getItem('simvelo:na2027'); } catch (e) {}
  $('naBan').hidden = vu || !naOffert() || curLib === NA_ID;
}
const naVu = () => { try { localStorage.setItem('simvelo:na2027', '1'); } catch (e) {} naBandeau(); };
$('naNon').addEventListener('click', naVu);
$('naGo').addEventListener('click', async () => { if (running) return; try { await openLib(NA_ID); naVu(); parcoursChoisi(); } catch (e) { $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: e.message }); } });
async function retirerLib(ids) {
  const envoi = jeter(convSrv(), ids);   // corbeille (13.10) : l'appareil tout de suite, le compte ensuite
  await corbPrete(ids); if (ids.includes(curLib)) await openLib('corse'); else drawLib();
  await envoi; drawCorb();
}
// nom donné par le cycliste avec ✏️ (null s'il n'a pas renommé ce parcours)
const nomChoisi = (id) => { const e = libCache.find(x => x.id === id); return e?.nomT ? (e.serie ? e.serie.nom : e.name) : null; };
async function drawLib() {
  const box = $('lib'); if (!box) return;
  const gen = ++drawGen;   // deux dessins en même temps (démarrage + parcours reçu) : seul le dernier écrit la liste
  const list = await libList(); libCache = list; trainDraw(); if (coursesUI?.data?.admin && !running) coursesUI.dessiner(); if (raids) { raids.parc = null; if (raids.data?.admin && !running) raids.dessiner(); }
  if (await libPurgeAmi(curLib)) return drawLib();   // parcours prêtés par un ami arrivés à échéance
  await pretPurge(curLib); pretCache = await pretList();
  // tronçons d'un même parcours : une seule ligne
  const groups = new Map(), flat = [];
  for (const e of list) {
    if (!e.serie) { flat.push(e); continue; }
    let g = groups.get(e.serie.id);
    if (!g) { g = { ...e, members: [] }; groups.set(e.serie.id, g); flat.push(g); }
    g.members.push(e);
    if (e.serie.n < g.serie.n) Object.assign(g, { id: e.id, serie: e.serie });
  }
  for (const g of groups.values()) {
    const S = g.serie, ids = g.members.map(m => m.id);
    g.name = (S.nom || g.name) + ' · ' + t('{a}/{b} tronçons', { a: g.members.length, b: S.total });
    g.km = S.km_total || g.members.reduce((a, m) => a + (m.km || 0), 0);
    if (ids.includes(curLib)) { g.id = curLib; g.curName = t('tronçon {n}', { n: g.members.find(m => m.id === curLib).serie.n }); }
    g.ids = ids;
  }
  if (corseDplus == null) try { const r = buildRoute(DEFAULT_GPX); corseDplus = Math.round(sampleAt(r, r.length).up); } catch (e) { corseDplus = 0; }
  if (naDplus == null && (naOffert() || curLib === NA_ID)) try { const r = buildRoute(NA_GPX); naDplus = Math.round(sampleAt(r, r.length).up); } catch (e) { naDplus = 0; }
  for (const g of groups.values()) {
    const f = g.members.find(m => m.serie.n === m.serie.total), u = f && f.dplus != null ? dplusAvant(f.serie, g.members) : null;   // même total que la fin du graphique
    g.dplus = u != null ? Math.round(u + f.dplus) : g.members.every(m => m.dplus != null) ? g.members.reduce((a, m) => a + (m.dplus || 0), 0) : null;
  }
  const rows = [{ id: 'corse', name: t('Cap Corse (parcours de départ)'), km: 190.1, kind: 'pack', dplus: corseDplus }, ...flat];
  if (naOffert() || curLib === NA_ID) rows.unshift({ id: NA_ID, name: '🎆 ' + t('Nouvel An 2027 · Cap Corse, feu d\'artifice'), km: 20.27, kind: 'pack', dplus: naDplus }); naBandeau();
  if (list.some(dplusManque)) setTimeout(libFillDplus, 1500);
  const pr = isPret(curLib) && pretCache.find(x => x.id === curLib);
  if (pr) rows.unshift({ id: pr.id, name: pr.name, km: pr.km, kind: 'pack', pret: true, curName: t(pr.src !== 'groupe' ? 'prêté pour la course' : 'prêté pour le groupe') });
  if (gen !== drawGen) return;
  box.textContent = '';
  { const c = flat.find(e => e.id === curLib || (e.ids || []).includes(curLib));   // nom choisi dans Mes parcours (renommage) affiché en tête
    if (c) { const n = c.serie ? (c.serie.nom || c.name.split(' · ')[0]) : c.name; $('rname').textContent = n; if (!$('packRow').hidden) $('packSt').textContent = t('Pack chargé : {n}', { n }); } }
  for (const e of rows) {
    const row = document.createElement('div'); row.className = 'librow' + (e.id === curLib ? ' cur' : '');
    const nm = document.createElement('span'); nm.className = 'libname libmap'; nm.title = t('Voir le parcours sur la carte');
    nm.onclick = () => libMap(e, nm);
    nm.textContent = e.name + (e.km ? ' · ' + fmt(e.km, 1) + '\u00a0km' : '') + (e.dplus ? ' · ' + fmt(e.dplus) + '\u00a0m\u00a0D+' : '') + (e.kind === 'gpx' ? t(' · GPX à convertir') : '');
    row.append(nm);
    if (e.pretFin) { const c = document.createElement('span'); c.className = 'libpret'; c.textContent = e.premId ? '⛰️ ' + t('circuit Premium, jusqu\'au {d}', { d: jourFin(e.pretFin) }) : '⏳ ' + (e.pretDe ? t('prêté par {p} jusqu\'au {d}', { p: e.pretDe, d: jourFin(e.pretFin) }) : t('prêté jusqu\'au {d}', { d: jourFin(e.pretFin) })); row.append(c); }
    if (e.id === curLib) { const c = document.createElement('span'); c.className = 'libcur'; c.textContent = e.curName || t('chargé'); row.append(c); }
    else {
      const go = document.createElement('button'); go.type = 'button'; go.className = 'dev'; go.textContent = t('🗺️ Voir'); go.title = t('Voir le parcours sur la carte');
      go.onclick = () => libMap(e, go);   // Patrick (10.93) : d'abord la carte du parcours en plein écran, on valide ensuite
      row.append(go);
    }
    if (e.id !== 'corse' && e.id !== NA_ID && !e.pret) {
      const ren = document.createElement('button'); ren.type = 'button'; ren.className = 'dev libdel'; ren.textContent = '✏️'; ren.title = t('Renommer');
      ren.onclick = async () => {
        const old = e.serie ? (e.serie.nom || e.name.split(' · ')[0]) : e.name;
        const n = (prompt(t('Nouveau nom du parcours :'), old) || '').trim().slice(0, 80);
        if (!n || n === old) return;
        await libRename(e.ids || [e.id], n); drawLib(); if (acctReady) pushNoms(convSrv());
      };
      row.append(ren);
      if (e.kind === 'pack' && !e.pretFin && !e.members?.some(m => m.pretFin)) {   // 🎁 partager avec des amis (10.89)
        const sh = document.createElement('button'); sh.type = 'button'; sh.className = 'dev libdel'; sh.textContent = '🎁'; sh.title = t('Partager avec des amis');
        sh.onclick = () => shareOpen(e);
        row.append(sh);
      }
      const del = document.createElement('button'); del.type = 'button'; del.className = 'dev libdel'; del.textContent = '✕'; del.title = t('Retirer de la liste');
      del.onclick = async () => { if (!confirm(t('Retirer « {n} » de Mes parcours ?', { n: e.name }) + '\n\n' + t('Il restera 30 jours dans la corbeille, en bas de la liste.'))) return;
        await retirerLib(e.ids || [e.id]);
      };
      row.append(del);
    }
    const item = document.createElement('div'); item.className = 'libitem' + (e.id === curLib ? ' cur' : ''); item.append(row);   // une carte par parcours (12.95)
    if (e.id !== 'corse' && e.id !== NA_ID && !e.pret && e.kind === 'pack' && !e.pretFin && !e.members?.some(m => m.pretFin)) circuits.glissable(item, row, e);   // vers un dossier Premium (13.17, administrateur)
    if (e.members && e.serie.total > 1) { item.append(ligneTroncons(e)); if (troncOuvert === e.serie.id) item.classList.add('ouvert'); }
    box.append(item);
  }
  drawCorb();
}
// ---------- corbeille (13.10 ; Patrick, 2026-12-29 : BikingMan 555 supprimé par erreur) ----------
let corbOuverte = false, corbOccupe = false, corbGen = 0;
// attend que les parcours aient quitté la liste (l'envoi au compte continue derrière)
async function corbPrete(ids) { for (let i = 0; i < 100 && (await libList()).some(e => ids.includes(e.id)); i++) await new Promise(r => setTimeout(r, 30)); }
async function drawCorb() {
  const gen = ++corbGen; await corbPurge(); const L = await corbeille(); if (gen !== corbGen) return;
  // tronçons d'un même parcours : une seule ligne. Sans fiche (supprimé par une version d'avant la 13.10), le serveur n'a que
  // le nom du fichier, sans la barre : « Grand tour (14) » pour 1/4 ; on regroupe d'après ce qui précède
  const G = new Map();
  for (const e of L) {
    const m = !e.serie && e.compte && /^(.*) \(\d{2,}\)$/.exec(e.name || ''), S = e.serie || (m ? { id: 'nom:' + m[1], nom: m[1] } : null), k = S ? 's:' + S.id : 'p:' + (e.id || e.h);
    const g = G.get(k) || { nom: S ? S.nom || e.name : e.name, total: S?.total, km: 0, kmT: S?.km_total, sup: 0, fin: Infinity, L: [] }; G.set(k, g);
    g.L.push(e); g.km += e.km || 0; g.sup = Math.max(g.sup, e.supprime); g.fin = Math.min(g.fin, e.fin ?? corbFin(e));
  }
  $('corbBox').hidden = !G.size; $('corbBtn').textContent = (corbOuverte ? '▾ ' : '▸ ') + '🗑️ ' + t('Corbeille ({n})', { n: G.size }); $('corbBtn').setAttribute('aria-expanded', corbOuverte);
  $('corbIn').hidden = !corbOuverte; const box = $('corbList'); box.textContent = '';
  const jour = (ms) => jourFin(ms / 1000);
  for (const g of [...G.values()].sort((a, b) => b.sup - a.sup)) {
    const it = document.createElement('div'), nm = document.createElement('span'), det = document.createElement('small'), rep = document.createElement('button'), eff = document.createElement('button');
    it.className = 'corbitem'; nm.className = 'corbnom'; rep.type = eff.type = 'button'; rep.className = 'dev'; eff.className = 'dev libdel'; rep.disabled = eff.disabled = corbOccupe;
    const km = g.kmT && g.L.length >= g.total ? g.kmT : g.km;
    nm.textContent = g.nom + (g.total > 1 ? ' · ' + t('{a}/{b} tronçons', { a: g.L.length, b: g.total }) : g.L.length > 1 ? ' (' + g.L.length + ')' : '') + (km ? ' · ' + fmt(km, 1) + '\u00a0km' : '');
    det.textContent = t('Supprimé le {a} · récupérable jusqu\'au {b}', { a: jour(g.sup), b: jour(g.fin) }) + (jeton() && g.L.some(e => !e.compte) ? ' · ' + t('sur cet appareil') : '');
    rep.textContent = '↩ ' + t('Récupérer'); eff.textContent = '✕'; eff.title = t('Effacer définitivement'); eff.setAttribute('aria-label', eff.title);
    rep.onclick = () => corbFaire(async () => {
      $('corbSt').textContent = t('Récupération de « {n} »…', { n: g.nom });
      await recuperer(convSrv(), g.L); await drawLib();
      const res = await acctSync();   // parcours gardés sur le compte : téléchargés ici, puis sur les autres appareils à leur ouverture
      if (g.L.some(e => e.compte) && (!res || res.fail)) return t('« {n} » est récupéré sur votre compte : il arrivera ici à la prochaine synchronisation.', { n: g.nom });
      return t('« {n} » est de retour dans Mes parcours.', { n: g.nom });
    });
    eff.onclick = () => { if (confirm(t('Effacer définitivement « {n} » ? Il ne pourra plus être récupéré.', { n: g.nom }))) corbFaire(async () => { await effacer(convSrv(), g.L); return ''; }); };
    it.append(nm, det, rep, eff); box.append(it);
  }
}
async function corbFaire(f) {
  if (corbOccupe) return; corbOccupe = true; for (const b of $('corbList').querySelectorAll('button')) b.disabled = true;
  let msg = '';
  try { msg = await f(); }
  catch (e) {
    msg = e.status === 507 ? t('Plus de place sur votre compte ({m} Mo) : retirez des parcours de Mes parcours.', { m: fmtMo(lastSync()?.place?.maxi || 1e9) })
      : e.message === 'introuvable' ? t('Une partie de ce parcours n\'est plus sur le compte.') : t('Impossible pour le moment : vérifiez la connexion Internet, le parcours reste dans la corbeille.');
  }
  corbOccupe = false; await drawLib(); $('corbSt').textContent = msg; $('corbMsg').hidden = !msg;
}
$('corbBtn').addEventListener('click', () => { corbOuverte = !corbOuverte; $('corbSt').textContent = ''; $('corbMsg').hidden = true; drawCorb(); });
// ---------- choisir le tronçon à rouler (Patrick, « comment recommencer le tronçon 2 quand je suis dans le 3 ») ----------
let troncOuvert = null, troncChoix = null, troncOccupe = false;   // série dépliée, tronçon dont on choisit le départ
// endroits gardés pour un tronçon qui n'est pas chargé : même nom, longueur la plus proche (celle du tracé recalculé, à 2 % près)
function posTroncon(e) {
  const L = (e.km || 0) * 1000, lit = (type) => {
    const deb = `simvelo:${type}:${e.name}:`; let v = 0, ec = L * 0.02 + 50, fin = L;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k.startsWith(deb)) continue; const l = +k.slice(deb.length), d = Math.abs(l - L); if (d < ec) { ec = d; v = lireM(k); fin = l; } } } catch (err) {}
    return v > 300 && v < fin - 300 ? v : 0;
  };
  const s = lit('pos'), r = lit('repere');
  return r > s + 300 ? [r, s] : [s];   // le plus loin d'abord
}
function ligneTroncons(g) {
  const S = g.serie, ouvert = troncOuvert === S.id, bloc = document.createElement('div'); bloc.className = 'troncs';
  const par = new Map(); for (const m of g.members) if (!par.has(m.serie.n) || m.id === curLib) par.set(m.serie.n, m);
  const tete = document.createElement('button'); tete.type = 'button'; tete.className = 'dev trtete'; tete.setAttribute('aria-expanded', ouvert);
  tete.textContent = (ouvert ? '▾ ' : '▸ ') + t('Choisir le tronçon à rouler');
  tete.onclick = () => { troncOuvert = ouvert ? null : S.id; troncChoix = null; drawLib().then(() => troncOuvert && document.querySelector('.trliste')?.scrollIntoView({ block: 'nearest' })); };
  bloc.append(tete); if (!ouvert) return bloc;
  const liste = document.createElement('div'); liste.className = 'trliste'; bloc.append(liste);
  for (let n = 1; n <= S.total; n++) {
    const m = par.get(n), b = document.createElement('button'), nom = document.createElement('b'), det = document.createElement('small');
    b.type = 'button'; b.className = 'trong' + (m?.id === curLib ? ' cur' : ''); b.dataset.n = n;
    nom.textContent = t('Tronçon {n}', { n }); b.append(nom, det); liste.append(b);
    if (!m) { b.disabled = true; det.textContent = t('pas encore sur cet appareil'); continue; }
    const k0 = m.serie.km0 || 0, pos = posTroncon(m).filter(Boolean), km = (s) => fmt(k0 + s / 1000, 1);
    det.textContent = t('km {a} à {b}', { a: fmt(k0), b: fmt(par.get(n + 1)?.serie.km0 ?? k0 + (m.km || 0)) }) + (m.dplus ? ' · ' + fmt(m.dplus) + ' m D+' : '') + (pos.length ? ' · ' + t('arrêté au km {k}', { k: km(pos[0]) }) : '');
    if (m.id === curLib) { const c = document.createElement('span'); c.className = 'libcur'; c.textContent = t('chargé'); b.append(c); }
    b.onclick = () => { if (!posTroncon(m).some(Boolean)) return roulerTroncon(m, 0, b); troncChoix = troncChoix === m.id ? null : m.id; drawLib(); };
    if (troncChoix !== m.id || !pos.length) continue;
    const ch = document.createElement('div'); ch.className = 'trchoix';
    for (const s of [...pos, 0]) {
      const c = document.createElement('button'); c.type = 'button'; c.className = 'dev'; c.dataset.s = Math.round(s);
      c.textContent = s ? t('▶ Reprendre au km {k}', { k: km(s) }) : t('↺ Recommencer au début (km {k})', { k: km(0) });
      c.onclick = () => roulerTroncon(m, s, c); ch.append(c);
    }
    liste.append(ch);
  }
  // le tronçon ouvert ou chargé reste visible (parcours de 50 tronçons)
  requestAnimationFrame(() => { const v = liste.querySelector('.trchoix') || liste.querySelector('.cur'); if (v) liste.scrollTop = Math.max(0, v.offsetTop + v.offsetHeight / 2 - liste.clientHeight / 2); });
  return bloc;
}
async function roulerTroncon(e, s, btn) {
  if (troncOccupe) return; troncOccupe = true; btn.textContent = t('Chargement…');
  try {
    if (e.id !== curLib) await openLib(e.id);
    $('startkm').value = (s / 1000).toFixed(3); troncChoix = null; menuEtats();
    jlog('TRONÇON', `n° ${e.serie.n} choisi, départ au km ${fmt((e.serie.km0 || 0) + s / 1000, 1)}`);
    parcoursChoisi();
  } catch (err) { $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: err.message }); }
  troncOccupe = false; drawLib();
}
// carte plein écran d'un parcours de la liste, avant de le choisir (Patrick, 10.93)
const mapPts = new Map(), OLD_MAPLEGS = /[?&]oldmaplegs\b/.test(location.search);
async function libMapPts(e) {
  const key = (e.ids || [e.id]).join(','); if (mapPts.has(key)) return mapPts.get(key);
  let pts;
  if (e.id === 'corse') pts = DEFAULT_GPX.pts;
  else if (e.id === NA_ID) pts = NA_GPX.pts;
  else if (e.pret) { const b = await pretGet(e.id); if (!b) throw new Error(t('parcours prêté expiré')); pts = parsePack(await unwrapPack(b)).route.pts; }
  else {
    const all = await libList(), ids = e.ids || [e.id];
    const items = all.filter(x => ids.includes(x.id)).sort((a, b) => (a.serie?.n || 0) - (b.serie?.n || 0));
    // 11.35 (Patrick, carte du BikingMan Corsica en 11 tronçons pleine de lignes droites sur la version web) : les
    // tronçons sont rangés d'après le numéro écrit DANS le pack (pas seulement la liste de l'appareil), un tronçon en
    // double n'est pris qu'une fois, et le km de recouvrement en fin de tronçon est coupé au départ du suivant.
    const legs = [];
    for (const x of items) {
      const b = await libGet(x.id); if (!b) continue;
      if (x.kind === 'pack') { const p = parsePack(await unwrapPack(b)); legs.push({ n: +(p.header.serie?.n ?? x.serie?.n ?? 0) || 0, pts: p.route.pts }); }
      else legs.push({ n: +(x.serie?.n || 0), pts: parseGPX(typeof b === 'string' ? b : new TextDecoder().decode(b)).pts });
    }
    if (!OLD_MAPLEGS) legs.sort((a, b) => a.n - b.n);
    const use = OLD_MAPLEGS ? legs : legs.filter((l, i) => !i || !l.n || l.n !== legs[i - 1].n);
    const dm = (a, b) => Math.hypot((b[1] - a[1]) * 111320 * Math.cos(a[0] * Math.PI / 180), (b[0] - a[0]) * 110540);
    pts = [];
    for (let i = 0; i < use.length; i++) {
      let L = use[i].pts; const nx = use[i + 1]?.pts?.[0];
      if (nx && !OLD_MAPLEGS) { let bi = -1, bd = 150; for (let j = Math.max(1, L.length - 600); j < L.length; j++) { const d = dm(L[j], nx); if (d < bd) { bd = d; bi = j; } } if (bi > 0) L = L.slice(0, bi); }
      pts = pts.concat(L);
    }
    let jump = 0; for (let i = 1; i < pts.length; i++) jump = Math.max(jump, dm(pts[i - 1], pts[i]));
    jlog('CARTE', `${e.name} : tronçons ${legs.map(l => l.n).join(',')} (${items.length} dans la liste), ${pts.length} points, plus grand saut ${Math.round(jump)} m`);
  }
  if (mapPts.size > 6) mapPts.delete(mapPts.keys().next().value);
  mapPts.set(key, pts); return pts;
}
// ---------- grande carte pendant la sortie (Patrick, « zoomer sur la petite carte pour voir le parcours intégral ») ----------
// Appui sur la mini-carte. Le tronçon en cours s'affiche tout de suite ; les autres sont lus un par un en roulant.
// Tracé allégé : 3 m d'écart au plus, un point tous les 100 m au moins (profil). pts = [lat, lon, alt, m depuis le début]
function allegeTrace(pts) {
  if (pts.length < 3) return pts;
  const kx = Math.cos(pts[0][0] * Math.PI / 180) * 111320, X = (p) => p[1] * kx, Y = (p) => p[0] * 110540, keep = new Uint8Array(pts.length), pile = [];
  let a = 0; keep[0] = keep[pts.length - 1] = 1;
  for (let i = 1; i < pts.length; i++) if (pts[i][3] - pts[a][3] >= 100 || i === pts.length - 1) { keep[i] = 1; pile.push([a, i]); a = i; }
  while (pile.length) {
    const [i, j] = pile.pop(); if (j - i < 2) continue;
    const ax = X(pts[i]), ay = Y(pts[i]), dx = X(pts[j]) - ax, dy = Y(pts[j]) - ay, L = dx * dx + dy * dy; let bd = 9, b = -1;
    for (let m = i + 1; m < j; m++) { const px = X(pts[m]) - ax, py = Y(pts[m]) - ay, f = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0, d = (px - f * dx) ** 2 + (py - f * dy) ** 2; if (d > bd) { bd = d; b = m; } }
    if (b > 0) { keep[b] = 1; pile.push([i, b], [b, j]); }
  }
  return pts.filter((p, i) => keep[i]);
}
function traceEnCours() { const P = []; for (let i = 0; i < route.n; i++) { const [la, lo] = routeLatLon(route.x[i], route.z[i]); P.push([la, lo, sampleAt(route, i * 5).e, i * 5]); } return allegeTrace(P); }
// tronçon n° n d'un pack de Mes parcours : { n, km0, pts }
async function traceTroncon(e, seulementGarde = false) {
  const deja = await traceGet(e); if (deja || seulementGarde) return deja;
  const b = await libGet(e.id); if (!b) return null;
  const p = parsePack(await unwrapPack(b)), S = p.header.serie || e.serie; let d = 0;
  const pts = p.route.pts.map((q, i, A) => { if (i) { const a = A[i - 1]; d += Math.hypot((q[0] - a[0]) * 110540, (q[1] - a[1]) * 111320 * Math.cos(q[0] * Math.PI / 180)); } return [q[0], q[1], q[2], d]; });
  const r = { n: +S.n, km0: S.km0 || 0, pts: allegeTrace(pts) };
  if (!e.pretFin) await tracePut(e, r);
  return r;
}
// 12.83 : lire un tronçon pour la carte demande de déchiffrer tout son décor. Fait au menu, un par un, plutôt qu'en pleine sortie
// (sur un iPad en Ultra, ouvrir la grande carte pouvait saturer la mémoire).
let tracesEnCours = false;
async function preparerTraces() {
  if (tracesEnCours || tvMode) return; tracesEnCours = true;
  try {
    await new Promise(r => setTimeout(r, 4000));
    const S = route?.serie; if (!S) return;
    for (const e of (await libList()).filter(e => e.serie?.id === S.id && e.kind === 'pack' && e.serie.n !== S.n).sort((a, b) => Math.abs(a.serie.n - S.n) - Math.abs(b.serie.n - S.n))) {
      if (running || !$('loading').hidden || route?.serie?.id !== S.id) return;
      await traceTroncon(e).catch(() => {}); await new Promise(r => setTimeout(r, 300));
    }
  } catch (e) {} finally { tracesEnCours = false; }
}
let rideMap = null;   // { route, legs: Map n° → tracé }
function rideMapSuit() {
  if (!rideMapOpen()) return;
  const now = performance.now(); if (now - (rideMap?.vu || 0) < 500) return; rideMap.vu = now;
  if (rideMap.route !== route) rideMapCharge(false); else rideMapTick();   // tronçon suivant : la carte continue
}
function rideMapInfos() {
  const S = route.serie, L = [...rideMap.legs.values()].sort((a, b) => a.n - b.n), pts = [];
  L.forEach((l, i) => {
    // fin d'un tronçon = début du suivant (ils se recouvrent d'environ 1 km)
    const nx = L[i + 1]?.n === l.n + 1 ? L[i + 1] : null, fin = nx && nx.km0 > l.km0 ? (nx.km0 - l.km0) * 1000 : Infinity;
    let n = 0; for (const p of l.pts) if (p[3] < fin) { pts.push([p[0], p[1], p[2], l.km0 * 1000 + p[3], l.n]); n++; }
    if (nx && n) pts.push([nx.pts[0][0], nx.pts[0][1], nx.pts[0][2], nx.km0 * 1000, l.n]);   // raccord sans trou
  });
  const total = S?.km_total ? S.km_total * 1000 : route.length, { manque } = rideMap;
  return [pts, { total, premier: !S || L[0].n === 1, dernier: !S || L[L.length - 1].n >= S.total, boite: rideMap.boite,
    pos: () => {
      const st = sampleAt(route, bike.s), [lat, lon] = routeLatLon(st.x, st.z), d = K0() * 1000 + bike.s;
      const suite = rideMap.lit ? ' · ' + t('lecture des tronçons {a}/{b}', { a: rideMap.legs.size, b: S.total }) : manque ? ' · ' + t('{a}/{b} tronçons', { a: S.total - manque, b: S.total }) : '';
      return { lat, lon, d, e: st.e, txt: t('km {a} / {b}', { a: fmt(d / 1000, 1), b: fmt(total / 1000, 1) }) + ' · ' + fmt(bike.v * 3.6, 1) + ' km/h' + suite };
    } }];
}
async function rideMapCharge(ouvrir) {
  const S = route.serie, m = rideMap = { route, legs: new Map(), boite: [], lit: false, manque: 0, vu: performance.now() };
  m.legs.set(S?.n || 1, { n: S?.n || 1, km0: K0(), pts: traceEnCours() });
  let autres = [];
  if (S) {
    const vus = new Set([S.n]);
    autres = (await libList()).filter(e => e.serie?.id === S.id && e.kind === 'pack' && !vus.has(e.serie.n) && vus.add(e.serie.n)).sort((a, b) => a.serie.n - b.serie.n);
    if (rideMap !== m) return;
    m.boite = autres.map(e => e.p0).filter(Boolean); m.manque = S.total - 1 - autres.length; m.lit = autres.length > 0;
  }
  if (ouvrir) {
    if (!running || finished) return;
    const [pts, ride] = rideMapInfos(), sg = curLib === 'corse' || curLib === NA_ID ? CORSE_SIGHTS : region?.sights;
    jlog('CARTE', `grande carte ouverte au km ${fmt(bike.s / 1000, 1)}${S ? ` · tronçon ${S.n}/${S.total}` : ''}`);
    const vue = showRouteMap(pts, { name: $('rname').textContent || route.name, km: ride.total / 1000, sights: (sg || []).filter(x => x.n && x.sc >= 40).slice(0, 60), eau: eauCarte(), fontaines: eauxCarte(), current: true, ride });
    if (vue === false) { toast(t('Carte impossible à afficher pour le moment. Votre sortie continue et reste enregistrée.'), 6); return; }
  } else if (!autres.length) rideMapPts(...rideMapInfos());
  let dessin = performance.now();
  for (const e of autres) {
    try { const l = await traceTroncon(e, IOS); if (l) m.legs.set(e.serie.n, { ...l, n: e.serie.n }); else m.manque++; } catch (err) { console.warn('tronçon illisible pour la carte', err); m.manque++; }
    if (rideMap !== m || !rideMapOpen()) return;   // fermée : on reprendra à la prochaine ouverture (tracés déjà lus gardés)
    if (performance.now() - dessin > 700) { rideMapPts(...rideMapInfos()); await new Promise(r => setTimeout(r, 30)); dessin = performance.now(); }
  }
  if (autres.length) { m.lit = false; rideMapPts(...rideMapInfos()); }
}
document.querySelector('#hud .mapbox').addEventListener('click', (e) => { if (!e.defaultPrevented && running && !finished && route && !routeMapOpen()) rideMapCharge(true); });
async function libMap(e, btn) {
  if (btn.dataset.busy) return; btn.dataset.busy = '1'; const old = btn.textContent;
  if (btn.tagName === 'BUTTON') btn.textContent = '…';
  try {
    const pts = await libMapPts(e), cur = e.id === curLib || (e.ids || []).includes(curLib);
    const sg = e.id === 'corse' || e.id === NA_ID ? CORSE_SIGHTS : e.id === curLib ? region?.sights : e.km < 250 ? (await regionFor(pts, 2500))?.sights : region?.sights;
    showRouteMap(pts, { sights: (sg || []).filter(x => x.n && x.sc >= 40).slice(0, 60), eau: cur ? eauCarte() : null, fontaines: cur ? eauxCarte() : null, name: e.name, km: e.km, dplus: e.dplus, current: cur, onGo: async () => { await openLib(e.id); if ((e.ids || [e.id]).includes(curLib)) parcoursChoisi(); } });
  } catch (err) { $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: err.message }); }
  btn.textContent = old; delete btn.dataset.busy;
}
// ---------- partager ses parcours avec des amis (10.89, serveur ≥ 1.8 ; choix de Patrick : prêter 30 jours ou donner pour de bon) ----------
const amisOk = () => { const [a, b] = String(srvVersion || '0').split('.').map(Number); return a > 1 || (a === 1 && b >= 8); };
const jourFin = (ep) => new Date(ep * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
let shareCur = null;
function shareOpen(e) {
  shareCur = e; $('shName').textContent = e.serie ? (e.serie.nom || e.name.split(' · ')[0]) : e.name;
  $('shareBox').hidden = false; $('shOut').hidden = true; setSt('shSt', '');
  $('shareBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
$('shClose').addEventListener('click', () => { $('shareBox').hidden = true; shareCur = null; });
async function shareMake(mode) {
  const e = shareCur; if (!e) return;
  if (!jeton()) { setSt('shSt', t('Connectez-vous à votre compte (onglet Réglages) pour partager un parcours.'), 'err'); acctPanel(true); return; }
  const bs = [$('shPret'), $('shDon')]; bs.forEach(b => b.disabled = true);
  try {
    if (!await srvCheck() || !amisOk()) throw new Error(t('le serveur doit être en version 1.8 ou plus'));
    const all = await libList(), ids = e.ids || [e.id];
    const items = all.filter(x => ids.includes(x.id)).sort((a, b) => (a.serie?.n || 0) - (b.serie?.n || 0));
    const bufs = []; for (const x of items) { const b = await libGet(x.id); if (!b) throw new Error(t('parcours introuvable')); bufs.push(b); }
    const nom = $('shName').textContent, km = e.km || items.reduce((a, x) => a + (x.km || 0), 0);
    const q = new URLSearchParams({ mode, nom, km: (+km || 0).toFixed(2), dplus: Math.round(e.dplus || 0), n: bufs.length, sha: await empreinte(bufs[0]),
      pseudo: $('mpName').value.trim() || $('crsName').value.trim() });
    setSt('shSt', t('Préparation du partage…'));
    const r = await upPack(convSrv() + '/api/amis?' + q, null, () => {});
    for (const i of r.manque || []) {
      await upPack(convSrv() + '/api/amis/' + r.code + '/pack/' + i, bufs[i], (x) => setSt('shSt', t('Envoi du parcours : {p} %', { p: Math.round((i + x) / bufs.length * 100) })));
    }
    $('shOut').hidden = false; $('shCode').textContent = r.code; $('shCode').dataset.mode = mode; $('shCode').dataset.nom = nom; $('shCode').dataset.km = Math.round(km);
    $('shMode').textContent = mode === 'don' ? t('🎁 Don') : t('⏳ Prêt 30 jours');
    setSt('shSt', mode === 'don'
      ? t('Votre ami tape ce code (onglet Parcours, « Parcours entre amis ») en étant connecté à son compte : le parcours est à lui pour toujours. Code valable jusqu\'au {d}, pour 10 amis au plus.', { d: jourFin(r.expire) })
      : t('Votre ami tape ce code (onglet Parcours, « Parcours entre amis ») : il garde le parcours 30 jours. Code valable jusqu\'au {d}.', { d: jourFin(r.expire) }), 'ok');
    amiMineLoad();
  } catch (err) { setSt('shSt', t('Partage impossible : {m}', { m: err.message }), 'err'); }
  bs.forEach(b => b.disabled = false);
}
$('shPret').addEventListener('click', () => shareMake('pret'));
$('shDon').addEventListener('click', () => shareMake('don'));
$('shShare').addEventListener('click', async () => {
  const c = $('shCode'), code = c.textContent, d = { n: c.dataset.nom, k: c.dataset.km, c: code };
  const txt = (c.dataset.mode === 'don'
    ? t('Je te donne mon parcours « {n} » ({k} km) sur BRIKO-RIDE ULTRA : onglet Parcours, « Parcours entre amis », code {c}', d)
    : t('Je te prête mon parcours « {n} » ({k} km) pour 30 jours sur BRIKO-RIDE ULTRA : onglet Parcours, « Parcours entre amis », code {c}', d))
    + '\nhttps://brikobike.github.io/SIMULATEUR-VELO/?ami=' + code;
  try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { return; }
  try { await navigator.clipboard.writeText(txt); toast(t('Message copié : collez-le dans un SMS ou un e-mail'), 3); } catch (e) {}
});
async function amiReceive(raw) {
  const code = cleanCode(raw);
  if (code.length !== 8) { setSt('amiSt', t('Le code a 8 caractères.'), 'err'); return; }
  if (running) { setSt('amiSt', t('Terminez d\'abord la sortie en cours.'), 'err'); return; }
  const b = $('amiGo'); b.disabled = true;
  try {
    if (!await srvCheck() || !amisOk()) throw new Error(t('le serveur doit être en version 1.8 ou plus'));
    setSt('amiSt', t('Recherche du parcours…'));
    const r = await fetch(convSrv() + '/api/amis/' + code, { cache: 'no-store' }), inf = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(inf.erreur || 'erreur ' + r.status);
    const de = inf.cree_par || t('un ami');
    let first = null, firstN = 1e9;
    const keep = async (buf, nomDef, extra) => {
      const p = parsePack(await unwrapPack(buf)), name = p.header.name || p.route.name || nomDef, n = p.header.serie?.n || 1;
      const mine = (await libList()).find(x => (x.nom0 || x.name) === name && x.kind === 'pack' && !x.pretFin);
      const id = mine && extra ? mine.id : await libAdd(name, 'pack', buf, packKm(p), { ...packMeta(p), ...(extra || {}) });   // déjà à moi : le prêt ne l'écrase pas
      if (n < firstN) { first = id; firstN = n; }
    };
    if (inf.mode === 'don') {
      if (!jeton()) { setSt('amiSt', t('Ce parcours vous est donné : connectez-vous à votre compte (onglet Réglages), puis appuyez de nouveau sur « Recevoir le parcours ».'), 'err'); acctPanel(true); b.disabled = false; return; }
      const rr = await fetch(convSrv() + '/api/amis/' + code + '/recevoir', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton() } }), j = await rr.json().catch(() => ({}));
      if (!rr.ok) throw new Error(j.erreur || 'erreur ' + rr.status);
      for (const [k, x] of j.parcours.entries()) {
        const buf = await dlPack(convSrv() + '/api/synchro/parcours/' + x.h, (f) => setSt('amiSt', t('Téléchargement du parcours : {p} %', { p: Math.round((k + f) / j.parcours.length * 100) })), true);
        await keep(buf, inf.nom, null);
      }
    } else {
      for (let i = 0; i < inf.n; i++) {
        const buf = await dlPack(convSrv() + '/api/amis/' + code + '/pack/' + i, (f) => setSt('amiSt', t('Téléchargement du parcours : {p} %', { p: Math.round((i + f) / inf.n * 100) })));
        await keep(buf, inf.nom, { pretFin: inf.fin_pret, pretDe: inf.cree_par || '' });
      }
    }
    if (first) { await openLib(first); parcoursChoisi(); toast(t('« {n} » est prêt.', { n: route.name }), 4); }
    if (inf.mode === 'don') acctSync();
    $('amiIn').value = '';
    setSt('amiSt', inf.mode === 'don'
      ? t('« {n} » vous est donné par {p} : il est dans Mes parcours, pour toujours et sur tous vos appareils.', { n: inf.nom, p: de })
      : t('« {n} » vous est prêté par {p} jusqu\'au {d} : il est dans Mes parcours.', { n: inf.nom, p: de, d: jourFin(inf.fin_pret) }), 'ok');
  } catch (e) { setSt('amiSt', t('Réception impossible : {m}', { m: e.message }), 'err'); }
  b.disabled = false;
}
$('amiGo').addEventListener('click', () => amiReceive($('amiIn').value));
$('amiIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') amiReceive($('amiIn').value); });
async function amiMineLoad() {
  const box = $('amiMine'); box.textContent = '';
  if (!jeton()) return;
  try {
    const r = await fetch(convSrv() + '/api/amis', { cache: 'no-store', headers: { Authorization: 'Bearer ' + jeton() } });
    if (!r.ok) return;
    const L = ((await r.json()).partages || []).filter(x => x.complet);
    if (!L.length) return;
    const h = document.createElement('b'); h.className = 'mptitle'; h.textContent = t('Mes partages en cours'); box.append(h);
    for (const x of L) {
      const row = document.createElement('div'); row.className = 'librow';
      const nm = document.createElement('span'); nm.className = 'libname';
      nm.textContent = (x.mode === 'don' ? '🎁 ' : '⏳ ') + x.nom + ' · ' + x.code + ' · ' + (x.mode === 'don' ? t('reçu par {n} ami(s)', { n: x.recus }) + ' · ' : '') + t('jusqu\'au {d}', { d: jourFin(x.expire) });
      const del = document.createElement('button'); del.type = 'button'; del.className = 'dev libdel'; del.textContent = '✕'; del.title = t('Retirer ce code');
      del.onclick = async () => {
        if (!confirm(t('Retirer le code {c} ? Ceux qui ont déjà reçu le parcours le gardent.', { c: x.code }))) return;
        await fetch(convSrv() + '/api/amis/' + x.code + '/retirer', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton() } }).catch(() => {});
        amiMineLoad();
      };
      row.append(nm, del); box.append(row);
    }
  } catch (e) {}
}
$('amiBox').addEventListener('toggle', () => { if ($('amiBox').open) srvCheck().then(ok => ok && amisOk() && amiMineLoad()); });
$('packReset').addEventListener('click', async () => { await openLib('corse'); parcoursChoisi(); });
$('gpxfile').addEventListener('change', async (e) => { await ajouterFichiers([...e.target.files]); e.target.value = ''; });
async function ajouterFichiers(files) {
  if (!files.length) return;
  $('lienBox').hidden = true;
  try {
    let open = null, gpx = null, nGpx = 0;   // [buf ou texte, nom, type, n] du fichier à charger tout de suite (le 1er tronçon s'il y en a)
    for (const f of files) {
      const buf = await f.arrayBuffer();
      if (isPack(buf)) {
        $('err').textContent = t('Chargement du pack…');
        const p = parsePack(await unwrapPack(buf)), n = p.header.serie?.n || 1;
        const id = await libAdd(p.header.name || p.route.name || f.name.replace(/\.simvelo$/i, ''), 'pack', buf, packKm(p), packMeta(p));
        if (!open || n < open[1]) open = [id, n];
      } else { nGpx++; if (!gpx) { const g = await enGPX(buf, f.name, t); gpx = [g.texte, g.nom]; } }   // GPX, ou .fit/.tcx/.zip d'un compteur (12.11) : seulement la conversion en ligne
    }
    // tronçon suivant de la série en cours (sortie mise en pause par le menu) : rangé seulement, la sortie continue
    const sameSerie = open && route?.serie && (await libList()).find(x => x.id === open[0])?.serie?.id === route.serie.id && !!getSession();
    if (sameSerie) { drawLib(); showSessBox(); parcoursChoisi(); if (chain) chainRefresh(); else chainInit(); $('err').textContent = t('Tronçon ajouté à Mes parcours : appuyez sur « Reprendre la sortie » pour continuer.'); acctSync(); return; }
    if (open) { forgetPack(); $('startkm').value = 0; await openLib(open[0]); if (!gpx) parcoursChoisi(); }
    if (gpx) {   // le parcours chargé ne bouge pas : le nouveau arrive à la fin de la conversion
      $('err').textContent = nGpx > 1 ? t('Un seul fichier à la fois : conversion de « {n} » lancée, ajoutez les autres ensuite.', { n: gpx[1] }) : '';
      gpxToConvert(...gpx); return;
    }
    acctSync();
    $('err').textContent = files.length > 1 ? t('{n} fichiers ajoutés à Mes parcours.', { n: files.length }) : '';
  }
  catch (err) { $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: t(err.message) }); drawLib(); }
}
// 12.12 (Patrick : partager directement une sortie Strava) : Strava et Garmin Connect n'envoient qu'un lien. Le cycliste télécharge
// lui-même son fichier sur le site de la marque, où il est connecté, puis le choisit ici.
async function lienRecu({ site, id, lien, ouvert }) {
  if (running) toast(t('Fichier reçu : il sera ajouté à la fin de la sortie'), 6);
  while (running || $('menu').hidden) await new Promise((ok) => setTimeout(ok, 1500));
  showTab('parcours');
  if (!site) { $('err').textContent = t('Ce partage ne contient pas de sortie Strava ou Garmin.'); return; }
  const st = site === 'strava', direct = st && /^\d+$/.test(id || '');
  $('lienT').textContent = st ? t('Sortie Strava reçue') : t('Sortie Garmin reçue');
  $('lienTxt').textContent = direct && ouvert ? t('Le navigateur télécharge le tracé sur strava.com. À la fin du téléchargement, touchez « Ouvrir » : la conversion démarre toute seule. La première fois, connectez-vous à Strava dans le navigateur, puis partagez la sortie de nouveau.')
    : direct ? t('1. Téléchargez le tracé : le navigateur s\'ouvre sur strava.com (si on vous demande de vous connecter, faites-le puis touchez de nouveau ce bouton). 2. Revenez ici et choisissez le fichier téléchargé.')
    : st ? t('1. Ouvrez la sortie sur strava.com, puis menu « … » et « Exporter GPX » (version pour ordinateur). 2. Revenez ici et choisissez le fichier téléchargé.')
    : t('1. Ouvrez la sortie sur le site Garmin Connect, puis menu en haut à droite et « Exporter l\'original ». 2. Revenez ici et choisissez le fichier téléchargé.');
  $('lienTxt').textContent = $('lienTxt').textContent.replace(' 2. ', '\n2. ');
  $('lienWeb').textContent = direct ? t(ouvert ? 'Télécharger de nouveau' : 'Télécharger le tracé') : t('Ouvrir la sortie');
  $('lienWeb').onclick = () => window.Capacitor.Plugins.SimVelo.ouvrirWeb({ url: direct ? `https://www.strava.com/activities/${id}/export_gpx` : lien }).catch((e) => { $('err').textContent = e.message; });
  $('lienBox').hidden = false; $('lienBox').scrollIntoView({ block: 'center' });
}
$('lienFic').addEventListener('click', () => $('gpxfile').click());
$('lienNon').addEventListener('click', () => { $('lienBox').hidden = true; });
// Appli Android : sortie partagée par Garmin Connect, Wahoo, COROS… (Partager > BRIKO-RIDE ULTRA). Les anciennes APK n'ont pas cette fonction.
const partageRecu = window.Capacitor?.PluginHeaders?.find?.((x) => x.name === 'SimVelo')?.methods?.some((m) => m.name === 'fichierRecu');
async function prendrePartage() {
  const r = await window.Capacitor.Plugins.SimVelo.fichierRecu().catch(() => ({}));
  if (r.erreur) { $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: t(r.erreur) }); return; }
  if (r.site != null) { lienRecu(r); return; }
  if (!r.b64) return;
  const f = new File([Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0))], r.nom || 'parcours');
  if (running) toast(t('Fichier reçu : il sera ajouté à la fin de la sortie'), 6);
  while (running || $('menu').hidden) await new Promise((ok) => setTimeout(ok, 1500));   // jamais pendant une sortie, ni avant la fin du chargement
  showTab('parcours');
  await ajouterFichiers([f]);
}

// ---------- conversion en ligne (serveur de Patrick) : GPX → pack(s) .simvelo, rangés dans « Mes parcours » ----------
let convCtl = null;
// parcours trop long pour le serveur : la place de la barre est prise par le téléchargement du convertisseur (11.67, Patrick)
function convPC(err) {
  $('convBarBox').hidden = $('convInfo').hidden = !!err; $('convPc').hidden = !err; $('convPc').replaceChildren(); if (!err) return;
  const [txt, els] = proposerConvertisseur(err.km, t); $('convTxt').textContent = txt; $('convPc').append(...els); $('err').textContent = '';
  $('convStop').hidden = true; $('convBox').hidden = false; $('convBox').scrollIntoView({ block: 'nearest' });
}
function convShow(e, km) {
  $('convBox').hidden = false; convPC(null);
  $('convBar').style.width = Math.round((e.avancement || 0) * 100) + '%';
  // durée : celle du serveur (terrain réellement couvert : une boucle répétée ne compte qu'une fois), sinon estimation d'après les km
  const m = typeof e.estimation_min === 'number' ? Math.max(1, Math.round(e.estimation_min)) : km ? Math.round(4 + 0.22 * km) : 0;
  const eta = m ? t(' (compter environ {m} min)', { m }) : '';
  $('convTxt').textContent =
    e.etat === 'envoi' ? t('Envoi du fichier…') :
    e.etat === 'attente' ? t('En file d\'attente{p}', { p: e.place ? t(' : place {n}', { n: e.place }) : '' }) + eta :
    e.etat === 'encours' ? t('Préparation du décor : {p} %', { p: Math.round((e.avancement || 0) * 100) }) + (e.texte ? ' · ' + e.texte : '') + eta :
    e.etat === 'telechargement' ? t('Téléchargement du pack…') : e.etat === 'fini' ? t('Prêt !') : (e.texte || '');
}
// D+ d'un pack (Patrick, 10.80 : affiché à côté du nom dans Mes parcours), même calcul que le compteur D+ de la sortie
// dfin (tronçons) : D+ des 0, 100, 200 m… 3 km de la fin, pour retirer la partie commune avec le tronçon suivant (dplusAvant)
function packDplus(p) {
  try {
    const r = buildRoute({ name: '', pts: p.route.pts }), up = sampleAt(r, r.length).up, o = { dplus: Math.round(up) };
    if (p.header.serie?.id) o.dfin = Array.from({ length: 31 }, (_, i) => Math.round((up - sampleAt(r, Math.max(0, r.length - i * 100)).up) * 10) / 10);
    return o;
  } catch (e) { return {}; }
}
const dplusManque = (e) => e.kind === 'pack' && (e.dplus == null || (e.serie && !e.dfin));
let corseDplus = null, dplusFill = false;
async function libFillDplus() {   // parcours ajoutés avant la 10.80 : D+ calculé une fois, en tâche de fond
  if (dplusFill) return; dplusFill = true; let n = 0;
  for (const e of await libList()) {
    if (!dplusManque(e)) continue;
    if (running) break;   // lire un tronçon déchiffre tout son décor : jamais en pleine sortie, la suite au retour au menu
    let v = {}; try { const d = await libGet(e.id); if (d) v = packDplus(parsePack(await unwrapPack(d))); } catch (err) {}
    await libPatch(e.id, { dplus: v.dplus ?? e.dplus ?? 0, ...(e.serie ? { dfin: v.dfin || [] } : {}) }); n++;
    await new Promise(r => setTimeout(r, 50));
  }
  dplusFill = false;
  if (n) await drawLib();
}
const packKm = (p) => { let d = 0; const P = p.route.pts; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], la = (a[0] + b[0]) / 2 * Math.PI / 180; d += Math.hypot((b[0] - a[0]) * 110540, (b[1] - a[1]) * 111320 * Math.cos(la)); } return d / 1000; };
async function convFinish(packs) {
  let first = null;
  for (const pk of packs) {
    const p = parsePack(await unwrapPack(pk.donnees));
    const id = await libAdd(p.header.name || p.route.name || pk.nom, 'pack', pk.donnees, packKm(p), packMeta(p));
    if (!first || (p.header.serie?.n || 1) < first[1]) first = [id, p.header.serie?.n || 1];
  }
  // pendant une sortie on ne change pas de parcours : le nouveau attend dans « Mes parcours »
  const riding = running || tvMode;
  if (first && !riding) { await openLib(first[0]); parcoursChoisi(); toast(t('« {n} » est prêt.', { n: route.name }), 5); } else drawLib();
  if (riding) toast(t('Nouveau parcours prêt : il vous attend dans Mes parcours'), 6);
  acctSync();
  $('convTxt').textContent = riding ? t('Prêt ! Le parcours est dans Mes parcours (pas chargé pendant la sortie).') : packs.length > 1 ? t('Prêt ! {n} tronçons ajoutés à Mes parcours : ils s\'enchaînent tout seuls en roulant.', { n: packs.length }) : t('Prêt ! Le parcours est dans Mes parcours et chargé.');
  $('convBar').style.width = '100%'; $('convStop').hidden = true;
  if (packs[0]?.alerte) $('convTxt').textContent += ' ' + packs[0].alerte;
}
async function convRun(promiseFn, km) {
  convCtl?.abort(); convCtl = new AbortController(); $('convStop').hidden = false;
  try { const packs = await promiseFn(convCtl.signal, (e) => convShow(e, km)); if (packs) await convFinish(packs); }
  catch (err) { if (err.surPC) convPC(err); else if (!convCtl.signal.aborted) { $('convTxt').textContent = t('Conversion impossible : {m}', { m: /fetch|network|load failed/i.test(err.message) ? t('serveur injoignable pour le moment, réessayez plus tard') : err.message }); $('convStop').hidden = true; } }
}
// GPX brut (fichier déposé ou ancien parcours de « Mes parcours ») : on ne roule que sur des parcours convertis
async function gpxToConvert(txt, name) {
  let km = 0;
  try { km = buildRoute(parseGPX(txt)).length / 1000; } catch (err) { $('err').textContent = t('Impossible de lire ce fichier : {m}', { m: err.message }); return; }
  const f = new File([txt], /\.gpx$/i.test(name || '') ? name : (name || 'parcours') + '.gpx', { type: 'application/gpx+xml' });
  if (!await droitOk()) return;
  convShow({ etat: 'envoi', avancement: 0 }, km);
  convRun((signal, onEtat) => convertirEnLigne(f, { serveur: convSrv(), onEtat, signal }), km);
}
$('convStop').addEventListener('click', () => { convCtl?.abort(); try { localStorage.removeItem('simvelo-conversion-en-cours'); } catch (e) {} $('convBox').hidden = true; });
// conversion lancée avant la fermeture de l'appli : on la reprend
const convResume = () => { if (conversionEnCours()) convRun((signal, onEtat) => reprendreConversion({ onEtat, signal }), 0); };

// ---------- compte : parcours et réglages sur tous les appareils (serveur ≥ 1.4.0) ----------
let acctReady = false;
// ---------- verrou de la conversion (11.51, demande Patrick) : compte + code testeur ou imports ----------
let verrouOn = false;
async function droitUi() {
  const box = $('droitBox'); if (!verrouOn || !jeton()) { box.hidden = true; return null; }
  try {
    const d = await lireDroit(convSrv()); verrouOn = !!d.verrou; box.hidden = !verrouOn;
    const jour = d.expire ? new Date(d.expire * 1000).toLocaleDateString(LOCALE) : '';
    $('droitSt').textContent = d.droit === 'admin' ? t('Conversion de parcours : sans limite.')
      : d.droit === 'testeur' ? (d.restant == null ? t('Testeur : conversions sans limite.') : t('Testeur : {n} imports restants.', { n: d.restant })) + (jour ? ' ' + t('Valable jusqu\'au {d}.', { d: jour }) : '')
      : d.droit === 'imports' ? t('{n} imports disponibles.', { n: d.restant })
      : d.droit === 'epuise' ? t('Votre code testeur n\'a plus d\'import disponible.')
      : t('Pour convertir un parcours GPX, saisissez votre code testeur.');
    $('droitRow').hidden = d.droit === 'admin';
    return d;
  } catch (e) { box.hidden = true; return null; }
}
// avant une conversion en ligne : dit quoi faire si le compte ou le code manque (le serveur vérifie de toute façon)
async function droitOk() {
  if (!verrouOn) return true;
  if (jeton()) { const d = await droitUi(); if (!d || !['aucun', 'epuise'].includes(d.droit)) return true; }
  $('err').textContent = t('La conversion est réservée aux testeurs : dans Réglages, « Mon compte », connectez-vous puis saisissez votre code testeur.');
  return false;
}
$('droitBtn').addEventListener('click', async () => {
  const c = $('droitIn').value.trim(); if (!c) return;
  $('droitBtn').disabled = true;
  try { await activerCodeTesteur(convSrv(), c); $('droitIn').value = ''; await droitUi(); $('err').textContent = ''; }
  catch (e) { $('droitSt').textContent = t('Code refusé : {m}', { m: e.message }); }
  finally { $('droitBtn').disabled = false; }
});
const fmtMo = (b) => fmt(b / 1e6, b < 1e7 ? 1 : 0);   // 11.54 : Mo du serveur (1 Mo = 10⁶ octets), 1 Go s'affiche 1000 Mo
function acctUi() {
  const on = !!jeton();
  droitUi();
  $('acctBox').hidden = !acctReady; $('acctOff').hidden = on; $('acctOn').hidden = !on;
  try { $('acctMail').textContent = localStorage.getItem('simvelo:acctMail') || ''; } catch (e) {}
  const L = lastSync();
  if (on && L) $('acctSt').textContent = t('Synchronisé à {h} · {n} parcours sur le compte · {u} Mo sur {m} Mo', { h: new Date(L.at).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }), n: L.n, u: fmtMo(L.place?.utilise || 0), m: fmtMo(L.place?.maxi || 500000000) });
  if (on && L && L.regFail) $('acctSt').textContent += ' · ' + t('Synchronisation impossible pour le moment, nouvel essai plus tard.') + ' (' + (L.err || '?') + ')';
  else if (on && L && L.fail) $('acctSt').textContent += ' · ' + t('{n} parcours pas encore envoyés ({e}) : nouvel essai à la prochaine synchro', { n: L.fail, e: L.err || '?' });
}
async function addFromSync(buf, nom) {
  try { const p = parsePack(await unwrapPack(buf)); return await libAdd(p.header.name || p.route.name || nom, 'pack', buf, packKm(p), packMeta(p)); }
  catch (e) { console.warn('pack du compte illisible', e); return null; }
}
let sessAuto = false;
async function acctSync(manual = false) {   // rend le résultat de la synchro (null si elle n'a pas eu lieu)
  let r = null;
  if (!acctReady || !jeton() || tvMode) return r;
  if (manual) $('acctSt').textContent = t('Synchronisation…');
  try {
    r = await syncNow(convSrv(), { add: addFromSync, current: () => curLib, onProgress: (x) => { if (!$('menu').hidden) $('acctSt').textContent = t('Synchronisation…') + ' ' + x; if (corbOccupe) $('corbSt').textContent = x; } });
    if (!r) { if (manual) acctUi(); return r; }
    acctUi(); if (r.down || r.gone || r.noms) drawLib(); else drawCorb();
    if (r.down && running) toast(t('{n} parcours récupérés depuis votre compte', { n: r.down }), 4);
    // réglages changés sur un autre appareil : on recharge la page (hors sortie) pour tout appliquer
    // 11.28 : sortie commencée sur un autre appareil (PC → téléphone) : son parcours se charge tout seul ici
    if (!running && !$('menu').hidden && !sessAuto) {
      const o = getSession(true);
      if (o && o.dev && o.dev !== DEV_ID && !sessSameRoute(o) && sessLib(o)) {
        sessAuto = true; jlog('REPRISE', `sortie d'un autre appareil : « ${o.rn} » km ${fmt(o.s / 1000, 1)}, parcours chargé`);
        try { await openLib(sessLib(o)); toast(t('Sortie en cours sur un autre appareil : « {n} » est prêt, appuyez sur « Reprendre la sortie ».', { n: o.rn }), 6); } catch (e) {}
        showSessBox(); if (!r.changed) return r;
      }
    }
    // 13.37 (Patrick : « l'appli démarre en 2 ou 3 fois ») : plus de rechargement tout seul, les réglages sont lus avant l'ouverture
    // (entree.js). Reçus plus tard : appliqués sans recharger. Seul le bouton « Synchroniser » recharge, et jamais avec le
    // Bluetooth ou le café en cours (11.86).
    if (r.changed && !running && !$('menu').hidden) {
      const garder = () => !manual || running || trainer.connected || hrm.connected || pm.connected || cadS.connected || climb.connected || zr.count || bienvenue.occupe || cafeOuvert();
      const appliquer = () => { restoreUI(); showSessBox(); jlog('SYNCHRO', 'réglages du compte appliqués sans recharger'); };
      if (garder()) { appliquer(); return r; }
      if (bienvenue.etape === 2) bienvenue.retenirEtape2(); $('acctSt').textContent = t('Réglages récupérés depuis votre compte : rechargement…'); setTimeout(() => { if (garder()) appliquer(); else location.reload(); }, 900);
    }
  } catch (e) {
    if (!jeton()) { acctUi(); return null; }   // jeton refusé : déconnecté
    $('acctSt').textContent = e.status === 507 ? t('Plus de place sur votre compte ({m} Mo) : retirez des parcours de Mes parcours.', { m: fmtMo(lastSync()?.place?.maxi || 1e9) }) : t('Synchronisation impossible pour le moment, nouvel essai plus tard.') + ' (' + (e.etape ? e.etape + ' : ' : '') + (e.status || e.message || '?') + ')';
  }
  return r;
}
function acctPanel(show) { $('acctPanel').hidden = !show; if (show) { $('acctMsg').textContent = ''; $('acctCodeRow').hidden = true; } }
$('acctLogin').addEventListener('click', () => acctPanel(true));
$('credLink').addEventListener('click', (e) => { e.preventDefault(); $('credPanel').hidden = false; });
$('credClose').addEventListener('click', () => { $('credPanel').hidden = true; });
$('acctSkip').addEventListener('click', () => { try { localStorage.setItem('simvelo:noacct', '1'); } catch (e) {} acctPanel(false); });
// même formulaire (adresse, puis code) dans le panneau « Mon compte » et sur la page de bienvenue
async function acctDemander(mail, btn, msg, ligne, code) {
  const m = $(mail).value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { $(msg).textContent = t('Adresse e-mail invalide.'); return; }
  $(btn).disabled = true; $(msg).textContent = t('Envoi du code…');
  try { await demanderCode(convSrv(), m, LANG); $(msg).textContent = t('Code envoyé à {m} : regardez vos e-mails (et les indésirables).', { m }); $(ligne).hidden = false; $(code).focus(); }
  catch (e) { $(msg).textContent = t('Envoi impossible : {m}', { m: e.message }); }
  finally { $(btn).disabled = false; }
}
async function acctValider(mail, code, btn, msg, suite) {
  const m = $(mail).value.trim(), c = $(code).value.replace(/\D/g, '');
  if (c.length !== 6) { $(msg).textContent = t('Le code a 6 chiffres.'); return; }
  $(btn).disabled = true;
  try {
    await connexion(convSrv(), m, c);
    try { localStorage.setItem('simvelo:acctMail', m); localStorage.removeItem('simvelo:noacct'); } catch (e) {}
    resetSync(); await suite(); acctUi(); acctSync(true); coursesUI.charger(); raids.charger(); rappels.charger();
  } catch (e) { $(msg).textContent = t('Code refusé : {m}', { m: e.message }); }
  finally { $(btn).disabled = false; }
}
$('acctCodeBtn').addEventListener('click', () => acctDemander('acctMailIn', 'acctCodeBtn', 'acctMsg', 'acctCodeRow', 'acctCodeIn'));
$('acctOkBtn').addEventListener('click', () => acctValider('acctMailIn', 'acctCodeIn', 'acctOkBtn', 'acctMsg', () => acctPanel(false)));
// ---------- première connexion guidée (11.86, demande Patrick) : compte, puis appareils, puis menu ----------
const bienvenue = new Bienvenue({
  appareils: [
    { cle: 'trainer', bouton: 'btTrainer', etat: 'stTrainer', connecte: () => trainer.connected, mesure: () => trainer.power ? fmt(trainer.power) + ' W' : trainer.label },
    { cle: 'hr', bouton: 'btHr', etat: 'stHr', connecte: () => hrm.connected, mesure: () => hrm.bpm ? hrm.bpm + ' bpm' : hrm.device?.name },
    { cle: 'zr', bouton: 'btZr', large: 'btZrAll', etat: 'stZr', connecte: () => zr.connected, mesure: () => zr.devs[0]?.battery != null ? t('batterie {b} %', { b: zr.devs[0].battery }) : '' },
    { cle: 'cad', bouton: 'btCad', etat: 'stCad', facultatif: true, connecte: () => cadS.connected, mesure: () => cadS.fresh && cadS.cadence ? fmt(cadS.cadence) + ' ' + t('tr/min') : cadS.label },
    { cle: 'pm', bouton: 'btPm', etat: 'stPm', facultatif: true, connecte: () => pm.connected, mesure: () => pm.power ? fmt(pm.power) + ' W' : pm.label },
    // une seule icône pour les deux simulateurs de pente : elle ouvre le choix CLIMB / Alpine
    { cle: 'pente', bouton: 'btClimb', etat: 'stClimb', facultatif: true, choix: 'bvPente', connecte: () => climb.connected || alpineSuit(), mesure: () => climb.connected ? climb.label : 'Tacx Alpine', attente: () => alpine ? t("Connectez votre home-trainer Tacx : c'est lui qui incline l'Alpine") : '' },
  ],
  compteOk: () => { let non = false; try { non = localStorage.getItem('simvelo:noacct') === '1'; } catch (e) {} return non || !!jeton(); },
  bluetoothOk: () => { const ok = btAvailable(); if (!ok) $('bvBtTxt').textContent = btHelp(); return ok; },
});
window.__bienvenue = bienvenue;
$('bvLang').innerHTML = $('lang').innerHTML; $('bvLang').value = LANG;
$('bvLang').addEventListener('change', (e) => { setLang(e.target.value); if (bienvenue.etape === 2) bienvenue.retenirEtape2(); location.reload(); });
$('bvMailForm').addEventListener('submit', (e) => { e.preventDefault(); acctDemander('bvMail', 'bvCodeBtn', 'bvMsg', 'bvCodeForm', 'bvCode'); });
$('bvCodeForm').addEventListener('submit', (e) => {
  e.preventDefault();
  acctValider('bvMail', 'bvCode', 'bvOkBtn', 'bvMsg', async () => {
    // réglages du compte AVANT les appareils : le rechargement qu'ils demandent couperait le Bluetooth
    $('bvMsg').textContent = t('Connexion réussie, récupération de vos réglages…');
    let change = false; try { change = await syncReglages(convSrv()); } catch (err) { console.warn('réglages du compte', err); }
    if (change) { bienvenue.retenirEtape2(); location.reload(); await new Promise(() => {}); }
    bienvenue.appareils();
  });
});
$('bvSans').addEventListener('click', () => { try { localStorage.setItem('simvelo:noacct', '1'); } catch (e) {} bienvenue.appareils(); });
$('acctSyncBtn').addEventListener('click', () => acctSync(true));
// administrateur : page des statistiques en direct (le serveur ≥ 1.5.1 donne le lien seulement au compte admin)
// affichée DANS l'appli (cadre + bouton Fermer) : dans l'appli Android, ouvrir la page à la place du simulateur empêchait d'en revenir
function statsClose() { const b = $('statsView'); if (b.hidden) return; b.hidden = true; b.querySelector('iframe')?.remove(); }
$('statsClose').addEventListener('click', () => { const st = history.state?.stats; statsClose(); if (st) history.back(); });
addEventListener('popstate', () => statsClose());   // bouton Retour du téléphone
// 13.59 : un seul bouton ; on passe d'une page à l'autre (statistiques, codes testeurs, circuits Premium…) par les onglets du serveur
$('statsBtn').addEventListener('click', adminPage);
async function adminPage() {
  $('statsMsg').textContent = t('Ouverture…');
  try {
    const r = await fetch(convSrv() + '/api/compte/stats', { headers: { Authorization: 'Bearer ' + jeton() }, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.erreur || (r.ok || r.status === 404 ? t('mettez le serveur à jour ({v})', { v: '1.23' }) : 'erreur ' + r.status));
    // cadre neuf à chaque fois (src posé avant l'insertion : pas d'entrée en plus dans l'historique)
    $('statsView').querySelector('iframe')?.remove();
    const f = document.createElement('iframe'); f.title = t('Administration'); f.allow = 'clipboard-write'; f.style.cssText = 'flex:1;width:100%;border:0;background:#fff'; f.src = j.url;
    $('statsView').append(f); $('statsView').hidden = false;
    try { history.pushState({ stats: 1 }, ''); } catch (e) {}
    $('statsMsg').textContent = '';
  } catch (e) { $('statsMsg').textContent = t('Impossible : {m}', { m: e.message }); }
}
$('acctLogout').addEventListener('click', async () => {
  if (!confirm(t('Se déconnecter ? Vos parcours restent sur cet appareil et sur le compte.'))) return;
  await deconnexion(convSrv()); resetSync(); try { localStorage.removeItem('simvelo:acctMail'); } catch (e) {} acctUi(); coursesUI.charger(); raids.charger(); rappels.charger();
});
// ---------- Briko-ride café (11.13, demande Patrick) : le compagnon téléphone ----------
// Pendant une sortie avec un compte : l'état part au serveur (15 s) et les messages des copains s'affichent ici.
const cafeRide = new CafeRide({
  etat: () => { const P = pwrHist, w = P.length ? P.reduce((a, x) => a + x[1], 0) / P.length : (src.power || 0);
    return { parcours: route?.name || '', km: Math.round(bike.s / 10) / 100, km_total: Math.round((route?.length || 0) / 10) / 100,
      watts: Math.round(w), kmh: Math.round(bike.v * 36) / 10, fc: !$('hrbox').hidden ? parseInt($('hr').textContent, 10) || null : null,
      ...cafePos(bike.s), ...cafePente() }; },
  trace: () => {   // tracé simplifié (≤ 600 points [lat, lon, km]) pour suivre le cycliste sur la carte du café
    // points tous les 20 m puis simplification (Douglas-Peucker) : les lacets restent sur la route même zoomé, ≤ 800 points
    if (!route?.length) return null; const P = [];
    for (let sx = 0; ; sx = Math.min(route.length, sx + 20)) { const q = sampleAt(route, sx); P.push([q.x, q.z, sx]); if (sx >= route.length) break; }
    const garde = (tol) => { const k = new Uint8Array(P.length); k[0] = k[P.length - 1] = 1; const pile = [[0, P.length - 1]];
      while (pile.length) { const [a, b] = pile.pop(), A = P[a], B = P[b], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1; let m = -1, dm = tol;
        for (let i = a + 1; i < b; i++) { const d = Math.abs((P[i][0] - A[0]) * dz - (P[i][1] - A[1]) * dx) / L; if (d > dm) { dm = d; m = i; } }
        if (m > 0) { k[m] = 1; pile.push([a, m], [m, b]); } }
      return k; };
    let tol = 6, k = garde(tol); while (k.reduce((x, y) => x + y, 0) > 800) k = garde(tol *= 1.6);
    const out = []; for (let i = 0; i < P.length; i++) if (k[i]) { const [lat, lon] = routeLatLon(P[i][0], P[i][1]); out.push([Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5, Math.round(P[i][2]) / 1000]); }
    return out; },
  onEtat: (e, d) => {
    jlog('CAFÉ', e === 'ok' ? 'sortie de nouveau suivie' : e === 'deconnecte' ? 'compte déconnecté, les copains ne voient pas la sortie' : 'sortie non transmise : ' + d);
    if (e === 'deconnecte') toast(t('Compte déconnecté : vos copains ne voient pas cette sortie. Reconnectez-vous dans Réglages.'), 8);
  },
  cleTrace: () => route,   // l'objet parcours change à chaque chargement : le tracé envoyé suit
  onMessages: (list, anciens) => { for (const m of list) {
    const ban = lireBanderole(m.texte);   // encouragement à écrire sur une banderole de la route (pas de bulle)
    if (ban) { if (!anciens) { motRecu(ban, m); banderoleRecue(ban, m.moi ? cafeMoi || t('Vous') : m.de); } continue; }
    const sol = lireRoute(m.texte);   // 13.05 : à peindre sur la chaussée
    if (sol) { if (!anciens) { motRecu(sol, m); banderoleRecue(sol, m.moi ? cafeMoi || t('Vous') : m.de, true); } continue; }
    // 11.44 : URGENCE lancée depuis le café du téléphone (même compte) → pause et plus de résistance ici aussi
    if (m.moi && /^🚨 URGENCE/.test(m.texte || '') && running) { sosRelache(); toast(t('🚨 URGENCE lancée depuis votre téléphone : sortie en pause, résistance relâchée.'), 8); }
    cafeBulle(m); } },
});
// 11.55 : D+ fait (le même que le compteur) et pente où l'on roule, pour les copains qui suivent la sortie au café
function cafePente() { const st = sampleAt(route, bike.s); return { dplus: Math.round(upFait(st)), pente: Math.round(st.grade * 1000) / 10 }; }
function cafePos(sx) { const p = sampleAt(route, Math.max(0, Math.min(route.length, sx))), [lat, lon] = routeLatLon(p.x, p.z); return { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 }; }
function cafeResume() {
  try { const a = analyse(rec.pts, getFtp()); return a ? { parcours: route?.name || '', km: Math.round(a.km * 100) / 100, dplus: Math.round(a.up), duree: Math.round(a.sec), watts: Math.round(a.avgP) } : null; }
  catch (e) { return null; }
}
// ---------- 📣 encouragements écrits sur les banderoles (demande Patrick, 2026-12-26) ----------
let banOrdre = null, banVu = null, banN = 0, cafeMoi = '';   // banOrdre : dernier mot, transmis à l'écran TV
// Récapitulatif de fin de sortie (Patrick, 2026-12-30) : sur la route, le message seul ; qui l'a envoyé se lit à l'arrivée.
// La liste [pseudo, message] est gardée avec la sortie en cours (reprise après une coupure, ou sur un autre appareil).
function motRecu(txt, m) { if (m.moi) return; motsRecus.push([String(m.de || '').slice(0, 20), txt]); if (motsRecus.length > MOTS_MAX) motsRecus.shift(); }
function motsBilan() {
  $('finMots').hidden = !motsRecus.length;
  $('finMotsL').replaceChildren(...motsRecus.map(([de, txt]) => { const l = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = String(de); s.textContent = `« ${txt} »`; l.append(b, s); return l; }));
}
function banderoleRecue(txt, de, sol = false) {
  jlog('CAFÉ', sol ? 'message reçu, peint sur la route' : 'encouragement reçu sur une banderole');
  banOrdre = [Date.now() % 1e9 * 10 + (banN++ % 10), txt, de, ...(sol ? [1] : [])];
  if (!document.body.classList.contains('dash')) { if (sol) peinture.ecrit(txt, de); else banners.encourage(txt, de); }   // sinon l'image est sur la TV, qui reçoit banOrdre
}
// envoyer depuis la sortie : on choisit le copain qui roule, puis un mot tout prêt ou écrit
async function banEnvoi() {
  if (!jeton()) { voixMontre(t('Connectez-vous à votre compte BRIKO-RIDE pour encourager vos copains.'), [[t('Fermer'), voixFerme]]); return; }
  voixMontre(t('📣 Qui roule en ce moment ?'), [[t('Annuler'), voixFerme]]);
  const vue = banEnvoi.n = (banEnvoi.n || 0) + 1, encore = () => vue === banEnvoi.n && !$('voixBox').hidden;
  let L;
  try { const d = await cafeApi('/direct?appareil=' + cafeAppareil()); cafeMoi = d.pseudo || ''; L = (d.copains || []).filter((c) => c.seance?.en_cours).map((c) => c.pseudo); }
  catch (e) { if (encore()) voixMontre(t('Impossible : {m}', { m: voixEsc(e.message || e) }), [[t('Fermer'), voixFerme]]); return; }
  if (!encore()) return;
  if (!L.length) { voixMontre(t('Aucun de vos copains du café ne roule en ce moment.'), [[t('Fermer'), voixFerme]]); return; }
  if (L.length === 1) return banMot(L[0]);
  voixMontre(t('📣 Encourager qui ?'), [...L.slice(0, 8).map((p) => [p, () => banMot(p)]), [t('Annuler'), voixFerme]]);
}
function banMot(p) {
  // 13.05 (Patrick : « écrire à la peinture directement sur la route comme au Tour de France ») : banderole ou route, au choix
  let sol = false; try { sol = localStorage.getItem('simvelo:motSol') === '1'; } catch (e) {}
  const envoyer = (v) => { v = sol ? pourRoute(v) : pourBanderole(v); if (v) banPoste(p, v, sol); };
  voixMontre(`${t('Un mot pour {n}', { n: voixEsc(p) })}<div class="motOu" role="group"><button type="button" data-sol="">${t('📣 Banderole')}</button><button type="button" data-sol="1">${t('🖌️ Peint sur la route')}</button></div><small>${t('Touchez un mot tout prêt, ou écrivez le vôtre.')}</small><input maxlength="${BAN_MAX}" enterkeyhint="send">`,
    [...encouragements(p).map((x) => [x, () => envoyer(x)]), [t('Envoyer'), () => envoyer($('voixBox').querySelector('input').value), 'ok'], [t('Annuler'), voixFerme]]);
  const i = $('voixBox').querySelector('input'); i.placeholder = t('Votre encouragement');
  const ou = [...$('voixBox').querySelectorAll('.motOu button')], choix = (v) => { sol = v; try { localStorage.setItem('simvelo:motSol', v ? '1' : '0'); } catch (e) {}
    i.maxLength = v ? ROUTE_MAX : BAN_MAX; if (i.value.length > i.maxLength) i.value = i.value.slice(0, i.maxLength); for (const b of ou) b.setAttribute('aria-pressed', String(!!b.dataset.sol === v)); };
  for (const b of ou) b.addEventListener('click', (e) => { e.stopPropagation(); choix(!!b.dataset.sol); });
  choix(sol);
  i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') envoyer(i.value); });
}
async function banPoste(p, v, sol = false) {
  voixMontre(t('Envoi…'), []);
  try { await cafeApi('/fil/' + encodeURIComponent(p), { methode: 'POST', corps: { texte: (sol ? MARQUE_ROUTE : MARQUE) + v } }); voixFerme(); toast(sol ? t('🖌️ {n} le verra peint sur sa route', { n: p }) : t('📣 {n} le verra sur une prochaine banderole', { n: p }), 4); }
  catch (e) { voixMontre(t('Envoi impossible : {m}', { m: voixEsc(e.message || e) }), [[t('Réessayer'), () => banPoste(p, v, sol), 'ok'], [t('Fermer'), voixFerme]]); }
}
function cafeBulle(m) {
  const box = $('cafeMsgs'); if (!box || !running) return;
  const d = document.createElement('div'); d.className = 'cafemsg glass';
  const b = document.createElement('b'); b.textContent = (m.moi ? t('Vous') : m.de) + ' '; const dr = m.moi ? null : drapeauEl(paysDe(m.de)); if (dr) b.prepend(dr);
  const s = document.createElement('span'); s.textContent = m.texte;
  d.append('☕ ', b, s); bulleGauche(d, 14000);
  if (!m.moi && !$('voixbtn').hidden) { const v = $('voixbtn'); v.classList.add('bip'); clearTimeout(v.bipT); v.bipT = setTimeout(() => v.classList.remove('bip'), 15000); voixAstuce(); }
}
// conseils de santé (conseils.js) : comme un message de copain, même colonne à gauche, jamais au milieu
const conseils = new Conseils({ montrer: coachBulle, actif: () => running && $('conseilsOn').checked });
// à appeler pour tout conseil du Coach : une seule bulle à la fois, 2 min au moins entre deux ; false si refusé
const coachDire = (phrases, opts) => conseils.dire(phrases, opts);
function coachBulle(txt, vars) {
  for (const e of document.querySelectorAll('#cafeMsgs .conseil')) e.remove();
  const d = document.createElement('div'); d.className = 'cafemsg conseil glass';
  const b = document.createElement('b'); b.textContent = t('Coach') + ' '; d.append('🚴 ', b, t(txt, vars)); bulleGauche(d, 12000);
}
function bulleGauche(d, ms) {
  const box = $('cafeMsgs'); box.append(d); box.hidden = false;
  while (box.children.length > 3) box.firstChild.remove();
  placeBulles(); clearInterval(cafeBulle.t); cafeBulle.t = setInterval(() => (box.hidden ? clearInterval(cafeBulle.t) : placeBulles()), 500);   // un virage annoncé, la séance ou le groupe peut arriver au même endroit
  setTimeout(() => { d.classList.add('out'); setTimeout(() => { d.remove(); if (!box.children.length) box.hidden = true; }, 600); }, ms);
}
// ---------- 🎤 répondre aux copains du café en parlant (11.84, demande Patrick) ----------
// Écran recopié sur la TV : impossible d'ouvrir le café pour répondre aux bulles. Le bouton 🎤 de la barre de sortie
// écoute (dictée Google dans l'appli Android, dictée du navigateur dans Chrome), montre le texte reconnu et l'envoie
// dans le fil de la sortie après 5 s (ou tout de suite) : les copains le lisent au café. Sans dictée : case de texte
// (le micro du clavier du téléphone fait la dictée).
let voixT = 0, voixRec = null;
function voixMontre(html, btns) {
  clearInterval(voixT); $('voixTxt').innerHTML = html; const B = $('voixBtns'); B.textContent = '';
  for (const [txt, fn, cl] of btns) { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (cl) b.className = cl; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); B.append(b); }
  $('voixBox').hidden = false;
}
// Patrick : « une petite bulle avec une flèche vers le micro, au moins la première fois » (3 premières bulles reçues)
function voixAstuce() {
  let n = 0; try { n = +localStorage.getItem('simvelo:voixAstuce') || 0; } catch (e) {}
  const v = $('voixbtn'), r = v.getBoundingClientRect(); if (n >= 3 || !r.width || $('voixTip')) return;
  try { localStorage.setItem('simvelo:voixAstuce', n + 1); } catch (e) {}
  const d = document.createElement('div'); d.id = 'voixTip'; d.className = 'glass';
  d.textContent = t('🎤 Touchez le micro pour répondre en parlant');
  d.style.left = Math.max(8, Math.min(innerWidth - 268, r.left + r.width / 2 - 130)) + 'px'; d.style.bottom = (innerHeight - r.top + 12) + 'px';
  d.style.setProperty('--fx', (r.left + r.width / 2 - Math.max(8, Math.min(innerWidth - 268, r.left + r.width / 2 - 130))) + 'px');
  d.addEventListener('click', () => d.remove()); document.body.append(d);
  setTimeout(() => d.remove(), 9000);
}
function voixFerme() { clearInterval(voixT); try { voixRec?.abort(); } catch (e) {} voixRec = null; $('voixBox').hidden = true; }
const voixEsc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 12.10 (Patrick : « Il ne se passe rien » quand il touche le micro) : le bouton ne reste plus jamais muet. Il affiche
// tout de suite un cadre ; sans sortie suivie par le café, on explique. La dictée Google n'est appelée que si l'appli
// la connaît vraiment (liste des fonctions de l'appli : la version Google Play et les anciennes APK ne l'ont pas), et
// si sa fenêtre ne s'ouvre pas dans les 4 s, on passe à la case de texte. Chaque étape est notée au journal.
function voixNatifDispo(P) {
  const h = window.Capacitor?.PluginHeaders?.find?.((x) => x.name === 'SimVelo');
  if (h) return !!h.methods?.some((m) => m.name === 'ecouter');
  return typeof P?.ecouter === 'function' && window.SIMVELO_APP === 'android';
}
function voixNatifEcoute(P) {
  return new Promise((ok, ko) => {
    let parti = false, fini = false; const vu = () => { parti = true; };
    addEventListener('blur', vu, { once: true }); document.addEventListener('pause', vu, { once: true }); document.addEventListener('visibilitychange', vu, { once: true });
    const w = setTimeout(() => { if (!parti && !fini) { fini = true; ko(new Error('la fenêtre de dictée ne s\'est pas ouverte')); } }, 4000);
    P.ecouter({ lang: LOCALE, invite: t('Votre réponse aux copains') }).then((r) => {
      clearTimeout(w); const x = (r?.texte || '').trim();
      if (!fini) { fini = true; ok(x); }
      else if (x) { jlog('CAFÉ', 'dictée revenue en retard'); voixConfirme(x); }   // fenêtre lente : on reprend quand même le texte
    }, (e) => { clearTimeout(w); if (!fini) { fini = true; ko(e); } });
  });
}
async function cafeVoix() {
  $('voixTip')?.remove();
  $('voixbtn').classList.remove('bip');
  if (!jeton()) { voixMontre(t('Connectez-vous à votre compte BRIKO-RIDE pour répondre aux copains.'), [[t('Fermer'), voixFerme]]); return; }
  if (visite) { voixMontre(t('Visite sans home-trainer : cette sortie n\'est pas enregistrée.'), [[t('Fermer'), voixFerme]]); return; }
  if (!cafeRide.actif) { voixMontre(t('Le café ne suit pas cette sortie (serveur injoignable) : vos copains ne verraient pas la réponse.'), [[t('Fermer'), voixFerme]]); jlog('CAFÉ', 'micro touché, sortie non suivie par le café'); return; }
  const P = window.Capacitor?.Plugins?.SimVelo, SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const natif = voixNatifDispo(P);
  jlog('CAFÉ', 'micro touché : ' + (natif ? 'dictée de l\'appli' : SR && !window.SIMVELO_APP ? 'dictée du navigateur' : 'case de texte'));
  let texte = '';
  try {
    if (natif) { voixMontre(t('🎤 Parlez…'), [[t('Annuler'), voixFerme]]); texte = await voixNatifEcoute(P); }
    else if (SR && !window.SIMVELO_APP) texte = await voixNavigateur(SR);
    else return voixClavier();
  } catch (e) { jlog('CAFÉ', 'dictée impossible : ' + (e?.message || e?.error || e)); return voixClavier(); }
  if ($('voixBox').hidden && !texte) return;   // annulé
  texte = (texte || '').trim();
  if (!texte) { voixMontre(t('Je n\'ai rien entendu.'), [[t('🎤 Réessayer'), cafeVoix, 'ok'], [t('Fermer'), voixFerme]]); return; }
  voixConfirme(texte);
}
function voixNavigateur(SR) {
  return new Promise((ok, ko) => {
    const R = voixRec = new SR(); let fin = '', bout = '';
    R.lang = LOCALE; R.interimResults = true; R.maxAlternatives = 1; R.continuous = false;
    voixMontre(t('🎤 Parlez…'), [[t('Annuler'), voixFerme]]);
    R.onresult = (e) => { fin = ''; bout = ''; for (const r of e.results) (r.isFinal ? (fin += r[0].transcript) : (bout += r[0].transcript));
      $('voixTxt').innerHTML = t('🎤 Parlez…') + '<small>' + voixEsc(fin + bout) + '</small>'; };
    R.onerror = (e) => { voixRec = null; if (e.error === 'no-speech' || e.error === 'aborted') ok(''); else ko(e); };
    R.onend = () => { voixRec = null; ok((fin || bout).trim()); };
    try { R.start(); } catch (e) { ko(e); }
    setTimeout(() => { try { R.stop(); } catch (e) {} }, 15000);
  });
}
function voixConfirme(texte) {
  let n = 5;
  const go = () => voixEnvoie(texte);
  voixMontre(`<q>${voixEsc(texte)}</q><small class="vn">${t('Envoi dans {n} s', { n })}</small>`, [[t('Envoyer'), go, 'ok'], [t('🎤 Recommencer'), cafeVoix], [t('Annuler'), voixFerme]]);
  voixT = setInterval(() => { n--; const el = $('voixBox').querySelector('.vn'); if (el) el.textContent = t('Envoi dans {n} s', { n }); if (n <= 0) go(); }, 1000);
}
function voixClavier() {
  voixMontre(`${t('Votre réponse aux copains')}<small>${t('Touchez le micro du clavier pour dicter.')}</small><input maxlength="300" enterkeyhint="send">`,
    [[t('Envoyer'), () => { const v = $('voixBox').querySelector('input').value.trim(); if (v) voixEnvoie(v); }, 'ok'], [t('Annuler'), voixFerme]]);
  const i = $('voixBox').querySelector('input'); i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && i.value.trim()) voixEnvoie(i.value.trim()); }); i.focus();
}
async function voixEnvoie(texte) {
  clearInterval(voixT);
  voixMontre(t('Envoi…'), []);
  try {
    await cafeApi('/fil/moi', { methode: 'POST', corps: { texte: texte.slice(0, 300) } });
    jlog('CAFÉ', 'réponse dictée envoyée'); voixFerme(); toast(t('✓ Envoyé aux copains'), 3);
  } catch (e) { voixMontre(t('Envoi impossible : {m}', { m: voixEsc(e.message || e) }), [[t('Réessayer'), () => voixEnvoie(texte), 'ok'], [t('Fermer'), voixFerme]]); }
}
// Téléphone : si une sortie roule sur la TV ou le PC du même compte, on passe dans l'interface du café.
let cafeOff = false;
const resterIci = () => { try { return sessionStorage.getItem('simvelo:resterIci') === '1' || new URLSearchParams(location.search).has('nocafe'); } catch (e) { return false; } };
async function cafeGuet() {
  if (cafeOff || cafeOuvert() || tvMode || running || !jeton() || document.hidden || $('menu').hidden) return;
  try {
    const r = await cafeApi('/direct?leger=1&appareil=' + cafeAppareil());
    const s = r.ma_seance, n = r.copains_en_route || 0;
    // copains en route : pastille sur le bouton ☕ (on peut les suivre sans rouler soi-même)
    $('cafeSt').textContent = n; $('cafeSt').hidden = !n;
    $('cafeTab').title = n ? t('{n} copain(s) roulent en ce moment : suivez-les dans le Briko-ride café', { n }) : t('Briko-ride café : copains, messages, parcours');
    if (estTelephone() && !resterIci() && s && s.en_cours && !s.ici && !running) { jlog('CAFE', 'sortie en cours sur ' + s.plateforme + ' : passage au café'); allerCafe(true); }
  } catch (e) { if (e.status === 404) cafeOff = true; }
}
$('cafeTab').hidden = tvMode || cafePlateforme() === 'tv';
$('cafeTab').addEventListener('click', () => allerCafe());
// rappel de course touché : page Courses en ligne, sauf en pleine sortie (là, l'alerte de la course s'affiche déjà à l'écran)
function ouvrirCourses() { if (running || tvMode) return; if (cafeOuvert()) fermerCafe(); showTab('courses'); }
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.ouvrir === 'courses') ouvrirCourses(); });
// 12.76 : toucher l'alerte « un copain part rouler » dans l'appli Android ouvre le café (si on n'est pas en pleine sortie)
try { const PN = window.Capacitor?.isPluginAvailable?.('PushNotifications') && window.Capacitor.Plugins.PushNotifications;
  PN?.addListener('pushNotificationActionPerformed', (a) => { if (running || tvMode) return; if (/tab=courses/.test(a?.notification?.data?.url || '')) ouvrirCourses(); else allerCafe(); })?.catch?.(() => {}); } catch (e) {}
// 12.26 : le café s'ouvre par-dessus le menu, sans quitter la page (le home-trainer reste connecté). Au retour, on reprend
// ce que le rechargement de la page faisait : compte, parcours convertis ou ajoutés au café, « Rejoindre » un copain.
function allerCafe(auto = false) {
  const avant = jeton();
  if (conversionEnCours()) convCtl?.abort();   // le café suit la même conversion ; reprise au retour
  jlog('CAFÉ', 'ouvert depuis le menu');
  ouvrirCafe({ auto, echec: () => toast(t('Impossible : {m}', { m: t('serveur injoignable pour le moment, réessayez plus tard') }), 5), retour: () => {
    try { sessionStorage.setItem('simvelo:resterIci', '1'); } catch (e) {}
    jlog('CAFÉ', 'retour au menu' + (trainer.connected ? ', home-trainer toujours connecté' : ''));
    if (jeton() !== avant) { resetSync(); coursesUI.charger(); rappels.charger(); cafeGuetter(); }
    acctUi(); convResume(); acctSync(); cafeRejoindreBoot();
  } });
}
let guetT = 0;
function cafeGuetter() { cafeGuet(); if (!guetT) guetT = setInterval(cafeGuet, 20000); }
async function acctInit() {
  if (tvMode || new URLSearchParams(location.search).has('test')) return;
  try { const r = await fetch(convSrv() + '/api/sante', { cache: 'no-store' }); const j = await r.json(); acctReady = versionOk(j.version); noterVerrou(j); verrouOn = !!j.verrou; } catch (e) { acctReady = false; }
  acctUi(); if (!acctReady) { if (bienvenue.etape === 1) bienvenue.appareils(); return; }   // serveur injoignable : pas de page compte cette fois
  let skip = false; try { skip = localStorage.getItem('simvelo:noacct') === '1'; } catch (e) {}
  if (jeton()) { acctSync(); cafeGuetter(); entretenirAlertes(cafeApi); }
  else if (!skip && !bienvenue.ouvert) acctPanel(true);   // première ouverture : proposer le compte (on peut continuer sans)
}

// ---------- réglages retenus d'une sortie à l'autre ----------
const KEEP = ['passOn', 'feuxAuto', 'sosBtn', 'conseilsOn', 'autoRes', 'zoneBar', 'hudStyle', 'bdoCases', 'fcMax', 'nohud', 'capBtns', 'capHud', 'capAuto', 'boarsOn', 'lifeOn', 'botsN', 'repOn', 'repW', 'ghostOn', 'difficulty', 'feel', 'mass', 'bmass', 'aero', 'quality', 'vgFront', 'vgCass', 'vgMode', 'vgRealKind', 'vgRealF', 'vgRealC'];
function saveUI() {
  const o = {}; for (const id of KEEP) { const el = $(id); if (el) o[id] = el.type === 'checkbox' ? el.checked : el.value; }
  o.cam = camMode; o.bandeauOffice = o.kmRoules = 1;
  try { localStorage.setItem('simvelo:ui', JSON.stringify(o)); if (IOS) localStorage.setItem('simvelo:qualiteIci', o.quality); } catch (e) {}
}
let restaure = false;   // réglages relus : pas un choix fait à la main
function restoreUI() { restaure = true; try { restoreUI2(); } finally { restaure = false; } vgAuto(); }
function restoreUI2() {
  manettes.relire();
  let o = null; try { o = JSON.parse(localStorage.getItem('simvelo:ui') || 'null'); } catch (e) {}
  if (!o) { hudStyleUi(); return; }
  // 12.59 (Patrick : « le mettre par défaut pour tout le monde ») : réglages d'avant cette version → bandeau, une seule fois ; ensuite le choix de chacun est gardé
  if (!o.bandeauOffice) o.hudStyle = 'bandeau';
  // 13.17 : la position (« km ») laisse sa place à la distance roulée, une seule fois ; on peut la remettre ensuite
  if (!o.kmRoules && o.bdoCases) { const l = o.bdoCases.split(','); if (!l.includes('fait')) o.bdoCases = l.map(k => k === 'km' ? 'fait' : k).join(','); }
  if (o.mass != null && o.bmass == null) o.mass = String(Math.max(30, (parseFloat(o.mass) || 83) - 8.5));   // ancien champ = cycliste + vélo
  // iPhone / iPad : la qualité est propre à l'appareil. Celle du compte peut venir du PC (Ultra) et saturer la mémoire du téléphone.
  if (IOS) { let ici = null; try { ici = localStorage.getItem('simvelo:qualiteIci'); } catch (e) {} o.quality = QUALITY[ici] ? ici : o.quality === 'basse' ? 'basse' : 'moyenne'; }
  for (const id of KEEP) {
    const el = $(id); if (!el || !(id in o)) continue;
    if (el.type === 'checkbox') el.checked = !!o[id]; else el.value = o[id];
    el.dispatchEvent(new Event('change'));
  }
  if (CAMS[o.cam | 0]) { camMode = o.cam | 0; $('cam').textContent = t(CAMS[camMode].name); }
}
for (const id of KEEP) $(id).addEventListener('change', saveUI);

// ---------- démarrage ----------
// 13.37 : l'écran de chargement (par-dessus tout) ne s'enlève qu'une fois la page prête à répondre : décor du fond dessiné,
// plus de blocage, fenêtre à sa taille définitive (l'appli PC/Mac passe en plein écran juste après son ouverture).
function devoiler() {
  const fin = () => { $('boot').hidden = true; };
  if (new URLSearchParams(location.search).has('test')) return fin();
  const t0 = performance.now(), stable = window.SIMVELO_APP ? 900 : 500; let calme = t0, avant = t0, w = innerWidth, h = innerHeight, fait = false;
  let n0 = 0, max = setTimeout(() => clore(), 15000);   // onglet caché : aucune image, on n'attend pas sans fin
  const clore = () => { if (!fait) { fait = true; clearTimeout(max); fin(); } };
  requestAnimationFrame(function pas() {
    if (fait) return; const n = performance.now();
    if (++n0 === 2) { clearTimeout(max); max = setTimeout(clore, 3000); }   // la première image du décor (la plus longue) est dessinée : 3 s de plus au maximum
    if (n - avant > 150 || innerWidth !== w || innerHeight !== h) { calme = n; w = innerWidth; h = innerHeight; }
    avant = n;
    if (running || !$('loading').hidden || n - calme > stable) clore(); else requestAnimationFrame(pas);
  });
}
routeMapJournal((m) => jlog('CARTE', m));
ctrlImages = surveillerImages(canvas, () => { profCache = mapCache = null; routeMapRefaire(); daylight.lastEnv = null; dayT = 0; ortho?.recharger?.(); }, (m) => jlog('3D', m));   // 12.58
window.__rec = rec; window.__stopUi = stopUi; window.__captures = captures; window.__strava = strava; window.__stvDone = (r) => stvDone(r); window.__scene = scene; window.__cam = camera; window.__THREE = THREE; window.__renderer = renderer; window.__dbg = { feu, ouvrirNA: () => openLib(NA_ID), helico, proches, forts, fortsData: (d) => { fortsD = d; loadRoute(curGpx); }, set heliH(h) { HELI_H = h; placeCamera(0, true); }, fumee, trottoirs, palmiers, passants, deplacer: (f) => loadRoute(f(curGpx)), heure: () => ({ fuseau, sim: simDate().getTime(), wx: wxKey, live: liveWx, ligne: ligneNeige(), ici: meteoIci(sampleAt(route, bike.s)), alt: daylight.alt }), liveSuivre, lamps, coachE, sights, rue, bulleEau, calanques, bulle: cafeBulle, coachDire, conseils, get srcNow() { return src; }, post: () => post, get rider() { return rider; }, penche: (s, v, lane, dir = 1) => anglePour(route, s, v, lane, dir, sampleAt), regard, dynRes, bati: buildBuildings, ortho: () => ortho, tiles: () => tiles, farTiles: () => farTiles, wanted: (x, z) => wantedTiles(x, z), towns, kmPosts, boats, birds, amb, banners, peinture, trainer, useTrainer: () => { src = trainer; }, vgNeed: () => vgNeed, setLakes: (l) => { packLakes = l; const lakes = lakesFor(l, route); if (lakeGroup) scene.remove(lakeGroup); lakeGroup = lakeMeshes(lakes, water); scene.add(lakeGroup); boats.setLakes(lakes); }, boars, nomades, bike, src, rec, sideRoads, rails, rivers, bridges, eau: () => eau, route: () => route, get sommet() { return sommet; }, terrain: () => terrain, group, bots, landmarks, churches, road: () => road };
(async () => {
try { real = await loadRealData(); } catch (e) { console.warn('décor réel indisponible', e); real = null; }
try { ortho = Ortho.load(renderer.capabilities.getMaxAnisotropy()); } catch (e) { console.warn('photo aérienne indisponible', e); ortho = null; }
defaultReal = real; defaultOrtho = ortho;
loadRoute(DEFAULT_GPX);
// dernier pack chargé : on le reprend
if (!new URLSearchParams(location.search).has('test')) {
  await libPurgeAmi();   // parcours prêtés par un ami arrivés à échéance
  await pretPurge();   // prêts expirés effacés (si c'était le parcours chargé : retour au Cap Corse)
  if (curLib !== 'corse') { try { await openLib(curLib, true); } catch (e) { console.warn('parcours mémorisé illisible', e); setCur('corse'); } }
  else {
    // ancienne mémoire (un seul pack) : on la range dans « Mes parcours »
    const saved = await loadSavedPack();
    if (saved) { try { await applyPack(saved, false); setCur(await libAdd(route.name || 'Pack', 'pack', saved, route.length / 1000)); forgetPack(); } catch (e) { console.warn('pack mémorisé illisible', e); } }
  }
  const bvSuite = bienvenueUtile() ? () => bienvenue.demarrer() : null;
  if (secuUtile()) bienvenue.secu(bvSuite); else bvSuite?.();
  circuits.prolonger(); drawLib(); convResume(); acctInit(); coursesUI.charger(); raids.charger();
  { const b = new URLSearchParams(location.search).get('balises'); if (/^[0-9a-f]{12}$/.test(b || '')) raids.voir(b); }   // lien direct vers la carte d'une course
  cafeRejoindreBoot();
  if (new URLSearchParams(location.search).get('parcours') === NA_ID && naOffert()) { await openLib(NA_ID); naVu(); history.replaceState(null, '', location.pathname); }   // lien à partager : ?parcours=nouvelan
  const inv = new URLSearchParams(location.search).get('invit');
  const ami = new URLSearchParams(location.search).get('ami');
  if (ami) { showTab('parcours'); $('amiBox').open = true; $('amiIn').value = cleanCode(ami); amiReceive(ami); history.replaceState(null, '', location.pathname); }
  if (inv) { showTab('invitation'); $('mpInvIn').value = cleanCode(inv); acceptInvite(inv); history.replaceState(null, '', location.pathname); }
  else { try { const v = JSON.parse(localStorage.getItem('simvelo:invite') || 'null'); if (v && v.expire > Date.now() / 1000 && v.k === routeKey()) showInvite(v.code, v.expire); } catch (e) {} }
}
resize();
requestAnimationFrame(frame);
$('menu').hidden = false; menuEtats(); devoiler();
// téléphone / tablette : qualité basse par défaut
if (/Android|iPhone|iPad/i.test(navigator.userAgent) || matchMedia('(pointer:coarse)').matches) $('quality').value = 'basse';
if (!new URLSearchParams(location.search).has('test')) restoreUI();
// iPhone / iPad : page fermée brutalement en pleine sortie (le plus souvent faute de mémoire) → un cran de qualité en moins
if (IOS && lastCrash && !lastCrash.closed && lastCrash.vis === 'visible' && Date.now() - lastCrash.t < 180e3) {
  const N = Object.keys(QUALITY), k = N.indexOf($('quality').value);
  if (k > 0) {
    $('quality').value = N[k - 1]; $('quality').dispatchEvent(new Event('change'));
    jlog('QUALITÉ', `${N[k]} → ${N[k - 1]} après un arrêt brutal`);
    toast(t('L\'appli s\'est arrêtée pendant la sortie : qualité de l\'image baissée d\'un cran.'), 10);
  }
}
if (new URLSearchParams(location.search).has('tv')) { $('tvQ').value = /Android|iPhone|iPad/i.test(navigator.userAgent) ? 'basse' : $('tvQ').value; enterTv(); }
if (partageRecu) { window.Capacitor.Plugins.SimVelo.addListener('fichier', prendrePartage); prendrePartage(); }
// mode test automatique : ?test=KM (ignoré en usage normal)
const tq = new URLSearchParams(location.search);
if (tq.has('test')) {
  $('startkm').value = tq.get('test'); if (tq.has('q')) $('quality').value = tq.get('q'); if (tq.has('prog')) $('prog').value = tq.get('prog');
  camMode = parseInt(tq.get('cam') || '0', 10);
  prepareAndStart().then(() => { src.power = parseInt(tq.get('p') || '250', 10); window.__ready = true; });
}
})();

// ---------- journal des plantages : affichage et envoi ----------
function jrnHead() { return `BRIKO-RIDE ULTRA ${APPV} · journal du ${new Date().toLocaleString(LOCALE)}`; }
function jrnShow() { const n = journalCount(); $('jrnN').textContent = n ? `(${n})` : ''; $('jrnTxt').textContent = journalText().split('\n').slice(-80).reverse().join('\n'); }
$('jrnBox').addEventListener('toggle', () => { if ($('jrnBox').open) jrnShow(); });
const jrnMsg = (m) => { $('jrnSt').textContent = m; $('jrnSt').hidden = false; };
function jrnFile() { return new File([journalText(jrnHead())], `journal-briko-ride-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`, { type: 'text/plain' }); }
$('jrnSend').addEventListener('click', async () => {
  const f = jrnFile();
  try { if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [f] }))) { await navigator.share({ files: [f], title: t('Journal des plantages') }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(journalText(jrnHead())); jrnMsg(t('Journal copié : collez-le dans un e-mail ou un message.')); } catch (e) { jrnDl(); }
});
function jrnDl() { const a = document.createElement('a'); a.href = URL.createObjectURL(jrnFile()); a.download = jrnFile().name; document.body.append(a); a.click(); a.remove(); jrnMsg(t('Journal enregistré dans Téléchargements.')); }
$('jrnDl').addEventListener('click', jrnDl);
$('jrnClr').addEventListener('click', () => { journalClear(); jrnShow(); });
jrnShow();
if (lastCrash) { $('jrnBox').open = true; jrnShow(); }
