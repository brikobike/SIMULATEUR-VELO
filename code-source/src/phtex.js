// Textures photo « scannées » de Poly Haven (polyhaven.com, licence CC0 : libres pour tout usage, même commercial,
// sans attribution obligatoire). Réduites en WebP 1024 px (couleurs) / 512 px (relief) et intégrées à app.js. Seul l'asphalte est gardé (choix de Patrick, 2026-12-16).
import * as THREE from 'three';
import asphD from './assets/ph/asphalt_02_diff.webp';

// image brute de l'asphalte (dessinée sous les marquages de la route)
export function asphaltImage(cb) { const im = new Image(); im.onload = () => cb(im); im.src = asphD; }
