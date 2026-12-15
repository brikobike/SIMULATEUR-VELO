// Textures photo « scannées » de Poly Haven (polyhaven.com, licence CC0 : libres pour tout usage, même commercial,
// sans attribution obligatoire). Réduites en WebP 1024 px (couleurs) / 512 px (relief) et intégrées à app.js.
import * as THREE from 'three';
import grassD from './assets/ph/leafy_grass_diff.webp';
import soilD from './assets/ph/dry_ground_01_diff.webp';
import rockD from './assets/ph/rock_boulder_dry_diff.webp';
import rockN from './assets/ph/rock_boulder_dry_nor.webp';
import asphD from './assets/ph/asphalt_02_diff.webp';
import gravD from './assets/ph/rocky_gravel_diff.webp';
import gravN from './assets/ph/rocky_gravel_nor.webp';
import barkD from './assets/ph/pine_bark_diff.webp';
import barkN from './assets/ph/pine_bark_nor.webp';
import roofD from './assets/ph/clay_roof_tiles_diff.webp';
import roofN from './assets/ph/clay_roof_tiles_nor.webp';

const loader = new THREE.TextureLoader();
function load(url, srgb = true) {
  const t = loader.load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
export const PH = {
  grass: load(grassD), soil: load(soilD), rock: load(rockD), rockN: load(rockN, false),
  gravel: load(gravD), gravelN: load(gravN, false), bark: load(barkD), barkN: load(barkN, false),
  roof: load(roofD), roofN: load(roofN, false),
};
// image brute de l'asphalte (dessinée sous les marquages de la route)
export function asphaltImage(cb) { const im = new Image(); im.onload = () => cb(im); im.src = asphD; }
