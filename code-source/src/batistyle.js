// Aspect du bâti selon le lieu réel (11.71) : murs, volets, toits, pente et débord par région.
// Une quarantaine de zones : régions de France, puis pays voisins, puis reste du monde (styles de regions.js).
import { toLatLon, regionAt } from './regions.js';
import { auMaroc } from './region.js';

// murs : [matière, couleurs, poids] ; plinthe et volets : couleurs ; toit : tuile (photo rouge) / gris (photo grise)
// pente en degrés ; gable : part de toits à deux pans (le reste à quatre pans) ; over / verge : débord à l'égout / au pignon (m)
const ENDUIT = ['#ead9ba', '#e2c9a0', '#efe3cc', '#d9b98c', '#e6cfae', '#dcc7a8'];
const CLAIR = ['#efeadf', '#e6dfd0', '#ddd5c4', '#f2efe8', '#e3d6c0'];
const PASTEL = ['#ecdcb8', '#e0b98a', '#d99f78', '#e8c9a0', '#efd9a5', '#e2b0a0', '#f0e6d2'];
const GRIS = ['#5f6468', '#7b8084', '#46525c'], BLANCS = ['#f3f1ea', '#eeeae0', '#e9e6dd'];
const S = {
  provence: { walls: [['enduit', ['#e8cfa6', '#e0bb90', '#eddcbc', '#dbb390', '#f0e4cc', '#e5c8ac'], 8], ['pierre', ['#d3c3a2', '#c9b896'], 2]], vol: ['#7f9a8c', '#8fa7b5', '#6f8a6a', '#a7825c', '#b9b6a4', '#56707f'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#c08a62', '#b67a55', '#c9986f'], ard: ['#a58a72'], pente: 17, gable: 0.7, over: 0.42, verge: 0.12, genoise: 1, chem: 0.6 },
  corse: { walls: [['enduit', ['#e6d2ac', '#dcbc96', '#ebdec4', '#d3ac8e', '#dfd4bc'], 5], ['pierre', ['#a49a88', '#b3a78f', '#968e80'], 4]], vol: ['#4f6b55', '#7a8f86', '#6a4a33', '#5b7488', '#8a8f8c'], ouv: 'volets', red: 'canal', grey: 'lauze', tuile: ['#b9795a', '#c08a68', '#ad6e50'], ard: ['#8b8779', '#98917f'], pente: 18, gable: 0.6, over: 0.35, verge: 0.12, genoise: 1, chem: 0.6 },
  languedoc: { walls: [['enduit', ENDUIT, 7], ['pierre', ['#cdbd9d', '#bfae8c'], 3]], vol: ['#7a5a40', '#6f8a7a', '#8296a3', '#a08a70', '#5a4636'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#be8560', '#b37650', '#c89468'], ard: ['#a58a72'], pente: 17, gable: 0.75, over: 0.4, verge: 0.12, genoise: 1, chem: 0.6 },
  camargue: { walls: [['enduit', ['#f4f1e8', '#efe9da', '#f2ead6', '#e9dcc0'], 1]], vol: ['#5f8fb0', '#6f9a8a', '#8a9aa0', '#f0eee6', '#3f6f90'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#c4875e', '#c99168', '#b87850'], ard: ['#b09a84'], pente: 17, gable: 0.75, over: 0.4, verge: 0.12, genoise: 1, chem: 0.6 },
  toulouse: { walls: [['brique', ['#c4775a', '#b86a50'], 4], ['enduit', ENDUIT, 6]], vol: ['#8fa3ad', '#7f9a8c', '#b8b4a6', '#6b4a36'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#c07a58', '#b86e4c'], ard: ['#a58a72'], pente: 18, gable: 0.6, over: 0.5, verge: 0.15, genoise: 1, chem: 0.6 },
  gascogne: { walls: [['pierre', ['#dccba6', '#d3c19a'], 4], ['enduit', CLAIR, 6]], vol: ['#7d6a58', '#8a9a90', '#a9acaa', '#5a3a30', '#6f8390'], ouv: 'volets', red: 'canal', grey: 'ardoise', tuile: ['#b97e5c', '#ad704e'], ard: ['#5a5f66'], pente: 21, gable: 0.55, over: 0.45, verge: 0.15, chem: 0.7 },
  basque: { walls: [['enduit', BLANCS, 6], ['colombage', BLANCS, 5]], vol: ['#8c2a24', '#7a2420', '#2f5a3f', '#8c2a24'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#b8694a', '#ad5f42'], ard: ['#8b7a6c'], pente: 23, gable: 0.95, over: 0.8, verge: 0.6, chem: 0.6 },
  pyrenees: { walls: [['enduit', CLAIR, 5], ['pierre', ['#a9a294', '#989285'], 5]], vol: ['#6a4630', '#7a3a2a', '#4f6b55', '#8a6a48'], ouv: 'volets', red: 'plate', grey: 'ardoise', tuile: ['#a5684c'], ard: ['#4e545c', '#585e66'], pente: 43, gable: 0.7, over: 0.4, verge: 0.2, chem: 1 },
  charente: { walls: [['enduit', ['#f5f2ea', '#efeadc', '#f0ead8'], 7], ['pierre', ['#e0d4b6', '#d6c8a6'], 3]], vol: ['#7fa0a8', '#8fb0a0', '#5f86a0', '#b8bdb8', '#6f8f78'], ouv: 'volets', red: 'canal', grey: 'ardoise', tuile: ['#c98d66', '#bf7e58'], ard: ['#62676e'], pente: 18, gable: 0.7, over: 0.3, verge: 0.1, chem: 0.8 },
  bretagne: { walls: [['enduit', ['#f3f0e8', '#ece7da', '#f5f3ee'], 6], ['granit', ['#a8a196', '#b5aa98', '#99948a'], 4]], vol: ['#3f6888', '#5f8aa5', '#f0eee8', '#7a2f2a', '#4a7a6a'], ouv: 'cadre', red: 'ardoise', grey: 'ardoise', tuile: ['#5a5f66'], ard: ['#4c525b', '#555b64'], pente: 45, gable: 0.95, over: 0.22, verge: 0.06, chem: 1, chemPignon: 1 },
  normandie: { walls: [['enduit', CLAIR, 4], ['colombage', ['#efe6d2', '#f2ecdc', '#e6d8bc'], 4], ['brique', ['#a85a44', '#b5654c'], 3]], vol: ['#5a3f2c', '#6a4a34', '#f0eee8', '#4f6b55'], ouv: 'volets', red: 'plate', grey: 'ardoise', tuile: ['#8d5a44', '#9a644c'], ard: ['#50565f'], pente: 46, gable: 0.65, over: 0.38, verge: 0.2, chem: 1 },
  nordfr: { walls: [['brique', ['#a4523c', '#944836', '#b0624a', '#8c4a3a'], 8], ['enduit', CLAIR, 2]], vol: ['#f0eee8', '#4f6b55', '#5a6f80', '#e6e2d6'], ouv: 'cadre', red: 'plate', grey: 'ardoise', tuile: ['#a85a42', '#9c5240'], ard: ['#565b63'], pente: 43, gable: 0.85, over: 0.28, verge: 0.08, chem: 1 },
  idf: { walls: [['enduit', ['#eae0cb', '#e3d5ba', '#efe9dc', '#dccdb2'], 7], ['meuliere', ['#c2a27c', '#b8966e'], 3], ['pierre', ['#ddd0b4'], 1]], vol: ['#f0eee8', '#8a9298', '#7d8f80', '#6a4c38'], ouv: 'volets', red: 'plate', grey: 'ardoise', tuile: ['#8f5b46', '#9b6850'], ard: ['#565c66', '#697079'], pente: 40, gable: 0.7, over: 0.32, verge: 0.12, chem: 1 },
  loire: { walls: [['enduit', ['#ece2cc', '#e6dac0', '#f1ebdd'], 6], ['pierre', ['#e4d9bd', '#dccfae'], 4]], vol: ['#f0eee8', '#a9b2b0', '#8a9a90', '#7a5f4a'], ouv: 'volets', red: 'plate', grey: 'ardoise', tuile: ['#8d5e48'], ard: ['#4f5660', '#59606a'], pente: 42, gable: 0.75, over: 0.28, verge: 0.08, chem: 1 },
  bourgogne: { walls: [['enduit', ENDUIT, 5], ['pierre', ['#d2c3a0', '#c6b592'], 5]], vol: ['#8a6a50', '#a3a89c', '#6f8390', '#7d5a42'], ouv: 'volets', red: 'plate', grey: 'plate', tuile: ['#8c5842', '#9a634a', '#7f5040'], ard: ['#6b5a50'], pente: 40, gable: 0.75, over: 0.35, verge: 0.12, chem: 1 },
  alsace: { walls: [['colombage', ['#f0e2c0', '#e8b980', '#d98f70', '#efe8d8', '#c9d3c4', '#e6cf8f'], 7], ['enduit', PASTEL, 4]], vol: ['#6a4028', '#5a3524', '#7a4a30', '#5f7a5a'], ouv: 'volets', red: 'plate', grey: 'plate', tuile: ['#9a5440', '#8c4c3a', '#a55f48'], ard: ['#6b5248'], pente: 50, gable: 0.95, over: 0.5, verge: 0.3, chem: 1 },
  lorraine: { walls: [['enduit', ['#e6d8bc', '#ddccae', '#efe6d4', '#d8c4a4'], 1]], vol: ['#7d5a42', '#8a9298', '#f0eee8', '#6f8a7a'], ouv: 'volets', red: 'plate', grey: 'plate', tuile: ['#a8634a', '#9c5a44'], ard: ['#6e625a'], pente: 32, gable: 0.85, over: 0.35, verge: 0.12, chem: 1 },
  jura: { walls: [['enduit', CLAIR, 7], ['pierre', ['#c9bea4'], 2], ['bardage', ['#8a6a4c', '#a08a70'], 2]], vol: ['#6a4630', '#7a5a42', '#5f7a5a', '#8a3a2a'], ouv: 'volets', red: 'plate', grey: 'metal', tuile: ['#98573f', '#a5634a'], ard: ['#6a6e72'], pente: 34, gable: 0.6, over: 0.7, verge: 0.5, chem: 1 },
  lyon: { walls: [['enduit', ['#e8c998', '#dcb684', '#e9d8b8', '#d6a87c', '#e5cfa8'], 8], ['pierre', ['#c9b58c'], 2]], vol: ['#8a6a50', '#7f9a8c', '#8a9298', '#a3a89c'], ouv: 'volets', red: 'canal', grey: 'plate', tuile: ['#b06a4c', '#bd7a58'], ard: ['#7a6a60'], pente: 22, gable: 0.5, over: 0.5, verge: 0.2, chem: 0.8 },
  auvergne: { walls: [['pierre', ['#8d877e', '#a39a8c', '#7d7972'], 5], ['enduit', ['#ddd0b8', '#cfc2aa', '#e6dcc8'], 5]], vol: ['#7a3f30', '#6a4c38', '#6f8390', '#8a9298'], ouv: 'volets', red: 'canal', grey: 'lauze', tuile: ['#a8664a', '#9e5e44'], ard: ['#5c6066', '#6a6c6e'], pente: 32, gable: 0.75, over: 0.35, verge: 0.12, chem: 1 },
  causses: { walls: [['pierre', ['#cbbd9c', '#bfb090', '#d3c7a8'], 7], ['enduit', ENDUIT, 3]], vol: ['#7a5a42', '#8a3f34', '#6f8390', '#8f9a90'], ouv: 'volets', red: 'plate', grey: 'lauze', tuile: ['#94604a', '#a06c52'], ard: ['#7d7a72'], pente: 40, gable: 0.7, over: 0.32, verge: 0.12, chem: 1 },
  savoie: { walls: [['chalet', ['#8a5c38', '#7a4e2e', '#9a6c46', '#6d4a32'], 6], ['enduit', BLANCS, 4]], vol: ['#6b4328', '#7a4e30', '#8a3a2a', '#4f6b4a'], ouv: 'volets', red: 'plate', grey: 'lauze', tuile: ['#8f5640', '#7d5040'], ard: ['#6b6b6a', '#5c5e62'], pente: 24, gable: 0.97, over: 1.0, verge: 0.95, chem: 1, bois: 1 },
  alpessud: { walls: [['enduit', ['#e6d4b2', '#dcc49c', '#efe4cc', '#d3b68e'], 5], ['pierre', ['#b5a88e', '#a89c84'], 4], ['chalet', ['#86603f', '#98704c'], 2]], vol: ['#7a5236', '#8a6a4a', '#6f8a6a', '#7f97a5'], ouv: 'volets', red: 'plate', grey: 'metal', tuile: ['#a5684c', '#94593f'], ard: ['#73716c', '#666a6c'], pente: 32, gable: 0.85, over: 0.6, verge: 0.4, chem: 1 },
  cabane: { walls: [['pierre', ['#a89d88', '#b8ac94'], 1]], vol: ['#6a4c34'], ouv: 'cadre', red: 'lauze', grey: 'lauze', tuile: ['#8f8776'], ard: ['#8f8776'], pente: 24, gable: 1, over: 0.25, verge: 0.12, chem: 0.3 },
  // ---- pays ----
  angleterre: { walls: [['brique', ['#a55a42', '#94503c', '#b87058'], 5], ['enduit', BLANCS, 3], ['pierre', ['#cbb98f', '#b0a68f'], 3]], vol: ['#f2f0ea', '#2f3f4a', '#3f5a48'], ouv: 'cadre', red: 'plate', grey: 'ardoise', tuile: ['#8c5440', '#7d4c3c'], ard: ['#565a62'], pente: 42, gable: 0.85, over: 0.28, verge: 0.12, chem: 1, chemPignon: 1 },
  irlande: { walls: [['enduit', ['#f4f2ec', '#efe6cf', '#e8d8b8', '#dfe5e2'], 8], ['pierre', ['#99948a'], 2]], vol: ['#8c2a24', '#2f5a3f', '#2f4a6a'], ouv: 'cadre', red: 'ardoise', grey: 'ardoise', tuile: ['#5a5f66'], ard: ['#4c525b', '#5a6068'], pente: 38, gable: 0.95, over: 0.2, verge: 0.06, chem: 1, chemPignon: 1 },
  benelux: { walls: [['brique', ['#9a4f3a', '#87473a', '#a96a52', '#75453a'], 8], ['enduit', BLANCS, 2]], vol: ['#f2f0ea', '#2f5a3f', '#e6e2d6'], ouv: 'cadre', red: 'plate', grey: 'ardoise', tuile: ['#a5533c', '#8f4a38'], ard: ['#4c5058'], pente: 45, gable: 0.9, over: 0.3, verge: 0.1, chem: 1 },
  allemagne: { walls: [['enduit', ['#f3f0e8', '#efe2c4', '#e9d3a8', '#e6e8e4', '#ecd9c4'], 7], ['colombage', ['#f2ecdf'], 2], ['brique', ['#9c5642'], 1]], vol: ['#7a4e30', '#4f6b4a', '#f2f0ea', '#5a6f80'], ouv: 'volets', red: 'plate', grey: 'ardoise', tuile: ['#a5553e', '#94493a', '#b0624a'], ard: ['#50545c'], pente: 42, gable: 0.9, over: 0.5, verge: 0.3, chem: 1 },
  allemagneN: { walls: [['brique', ['#9c4f3a', '#8a4636', '#ac6048'], 8], ['enduit', BLANCS, 3]], vol: ['#f2f0ea', '#2f5a3f'], ouv: 'cadre', red: 'plate', grey: 'ardoise', tuile: ['#a5503a', '#8f4635'], ard: ['#4c5058'], pente: 45, gable: 0.85, over: 0.35, verge: 0.15, chem: 1 },
  autriche: { walls: [['enduit', ['#f5f2ea', '#f0e4c6', '#eed9b0', '#f0ddd0'], 6], ['chalet', ['#7d5030', '#8f6240', '#6a4428'], 4]], vol: ['#3f6b45', '#6a4028', '#7a4e30', '#8a3a2a'], ouv: 'volets', red: 'plate', grey: 'plate', tuile: ['#8f4f3a', '#a05c44'], ard: ['#6a6260'], pente: 24, gable: 0.95, over: 1.0, verge: 0.95, chem: 1, bois: 1 },
  italieN: { walls: [['enduit', ['#e9c07a', '#dfa673', '#eed6a4', '#d98f6c', '#efe4cc'], 9], ['pierre', ['#b8ac94'], 1]], vol: ['#3f6b4c', '#4a7a58', '#6a4a34', '#7d8a86'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#b0674a', '#bd7a58'], ard: ['#8f8074'], pente: 20, gable: 0.35, over: 0.65, verge: 0.25, chem: 0.8 },
  italieC: { walls: [['pierre', ['#cbb48c', '#bfa77e', '#d3c09a'], 5], ['enduit', ['#e3b878', '#d99a6a', '#ecd2a0', '#e6c8a4'], 5]], vol: ['#5a4030', '#4a6b50', '#7a5a42'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#b5704e', '#c08460'], ard: ['#94867a'], pente: 18, gable: 0.55, over: 0.5, verge: 0.2, chem: 0.7 },
  italieS: { walls: [['enduit', ['#f2ecdc', '#ecdcb8', '#e8c9a0', '#efd0b0'], 9], ['pierre', ['#d3c3a2'], 1]], vol: ['#4a6b50', '#6a4a34', '#4f7a90'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#c08862'], ard: ['#a89a88'], pente: 15, gable: 0.6, over: 0.3, verge: 0.1, chem: 0.4, flat: 0.35 },
  espagneN: { walls: [['pierre', ['#b8aa8c', '#a89c84'], 4], ['enduit', BLANCS, 5], ['colombage', BLANCS, 1]], vol: ['#6a4028', '#3f6b4c', '#7a2f2a'], ouv: 'volets', red: 'canal', grey: 'ardoise', tuile: ['#b0664a', '#a55c42'], ard: ['#5a5f66'], pente: 22, gable: 0.7, over: 0.6, verge: 0.3, chem: 0.7 },
  espagne: { walls: [['enduit', ['#ecd9b4', '#e3c496', '#f2ead8', '#d9b088'], 6], ['brique', ['#b5694c', '#c07c5c'], 3], ['pierre', ['#ccb88e'], 2]], vol: ['#6a4a34', '#7a5a42', '#4f6b55'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#b8734f', '#c4855f'], ard: ['#9a8a7c'], pente: 17, gable: 0.6, over: 0.35, verge: 0.12, chem: 0.6, flat: 0.1 },
  andalousie: { walls: [['enduit', ['#f8f6f0', '#f5f2ea', '#f3eedf'], 1]], vol: ['#3f6b4c', '#4f7a9a', '#5a4030'], ouv: 'cadre', red: 'canal', grey: 'canal', tuile: ['#bd8058', '#c89068'], ard: ['#a89a88'], pente: 16, gable: 0.7, over: 0.28, verge: 0.08, chem: 0.5, flat: 0.3 },
  portugal: { walls: [['enduit', ['#f6f3ea', '#f2e8c8', '#f0d9c0', '#dfe8ea'], 9], ['granit', ['#a8a196'], 1]], vol: ['#2f5a3f', '#2f5a8a', '#7a2f2a', '#f0eee8'], ouv: 'cadre', red: 'canal', grey: 'canal', tuile: ['#c0683f', '#b86040'], ard: ['#8f8074'], pente: 22, gable: 0.4, over: 0.4, verge: 0.12, chem: 0.7 },
  grece: { walls: [['enduit', ['#f8f7f2', '#f3efe2', '#efe0c0'], 8], ['pierre', ['#c9bb9c'], 2]], vol: ['#2f6a9a', '#3f7a8a', '#3f6b4c', '#6a4a34'], ouv: 'volets', red: 'canal', grey: 'canal', tuile: ['#bd7652', '#b56c48'], ard: ['#a89a88'], pente: 18, gable: 0.3, over: 0.4, verge: 0.15, chem: 0.4, flat: 0.5 },
  est: { walls: [['enduit', ['#efe4c8', '#e9cf9c', '#dfe0cc', '#f0eadc', '#e3c0a0'], 8], ['brique', ['#a8604a'], 2]], vol: ['#6a4a34', '#4f6b4a', '#f0eee8'], ouv: 'cadre', red: 'plate', grey: 'metal', tuile: ['#a0533c', '#8d4a38'], ard: ['#6a6e72'], pente: 40, gable: 0.8, over: 0.5, verge: 0.3, chem: 1 },
  scandi: { walls: [['bardage', ['#8f3128', '#a03a2c', '#c9a050', '#ece9e0', '#5a6e7c', '#8f3128'], 1]], vol: ['#f4f2ec'], ouv: 'cadre', red: 'plate', grey: 'ardoise', tuile: ['#9a4f3a', '#8a4636'], ard: ['#3f444b', '#4c5056'], pente: 38, gable: 0.95, over: 0.45, verge: 0.35, chem: 1 },
  maghreb: { walls: [['enduit', ['#f0e2c8', '#e3c49c', '#d9a880', '#f5efe0', '#cf9470'], 1]], vol: ['#2f6a9a', '#3f6b4c', '#6a4a34'], ouv: 'cadre', red: 'metal', grey: 'metal', tuile: ['#b08060'], ard: ['#a09a90'], pente: 12, gable: 1, over: 0.3, verge: 0.2, chem: 0, flat: 0.95 },
  // Maroc : maisons basses en terre (pisé) ou en pierre et terre, toit plat de terre ; à côté, maisons récentes en ciment peint,
  // toit-terrasse à muret et liserés blancs. Couleurs relevées sur des photos prises près d'Amizmiz et d'Ouirgane (Al Haouz).
  // terre : part de maisons anciennes [en bas, au-dessus de 1500 m] ; tv : couleurs des portes et volets
  atlas: { terre: [0.55, 0.85], walls: [['enduit', ['#a66f62', '#a8776a', '#9f6d5e', '#b18473', '#bb9580', '#a26a5c'], 1]], sol: ['#a07060', '#a87967', '#936757', '#a07562', '#ae8571'], vol: ['#6a4a34', '#4f6b7a', '#3f5f4a', '#7a5a42', '#2f5f86'], ouv: 'cadre', red: 'metal', grey: 'metal', tuile: ['#b08060'], ard: ['#a09a90'], pente: 9, gable: 1, over: 0.2, verge: 0.1, chem: 0, flat: 2 },
  haouz: { terre: [0.3, 0.6], walls: [['enduit', ['#af7d6d', '#b98c7a', '#ab786e', '#c49b88', '#b38373'], 1]], sol: ['#ae8370', '#a37765', '#b78f7c'], vol: ['#6a4a34', '#3f5f4a', '#2f5f86', '#7a5a42'], ouv: 'cadre', red: 'metal', grey: 'metal', tuile: ['#b08060'], ard: ['#a09a90'], pente: 9, gable: 1, over: 0.2, verge: 0.1, chem: 0, flat: 2 },
  maroc: { terre: [0.15, 0.6], walls: [['enduit', ['#f2e8d7', '#e3d1b7', '#d7b9a0', '#fbf5ea', '#d0ad99'], 1]], sol: ['#bea389', '#b4947a', '#c8af96'], vol: ['#2f6a9a', '#3f6b4c', '#6a4a34', '#4f6b7a'], ouv: 'cadre', red: 'metal', grey: 'metal', tuile: ['#b08060'], ard: ['#a09a90'], pente: 9, gable: 1, over: 0.2, verge: 0.1, chem: 0, flat: 2 },
  afrique: { walls: [['enduit', ['#b9774a', '#c98d5a', '#a8643c', '#d9b48a', '#e6d3b0'], 1]], vol: ['#5a3a22', '#2f6a7a', '#6a6a60'], ouv: 'cadre', red: 'metal', grey: 'metal', tuile: ['#a86a4a'], ard: ['#a9aaa8', '#b8b4ac'], pente: 14, gable: 0.8, over: 0.55, verge: 0.4, chem: 0, flat: 0.4 },
  inde: { walls: [['enduit', ['#e7a0a8', '#9cc4dc', '#efd27a', '#e6e0d2', '#a8d0b4'], 1]], vol: ['#7a3a44', '#2f5a78', '#8a6a20'], ouv: 'cadre', red: 'plate', grey: 'metal', tuile: ['#a8604a'], ard: ['#9a9a96'], pente: 14, gable: 0.8, over: 0.4, verge: 0.3, chem: 0, flat: 0.75 },
  chine: { walls: [['enduit', ['#f0eee8', '#e6e0d4', '#dcd6cc'], 7], ['brique', ['#7c7c80', '#8a8784'], 3]], vol: ['#5a2f22', '#3a2a20', '#7a3a2a'], ouv: 'cadre', red: 'chinoise', grey: 'chinoise', tuile: ['#7a5a4c'], ard: ['#4c5054', '#585c60'], pente: 26, gable: 0.7, over: 0.8, verge: 0.3, chem: 0, flat: 0.25 },
  usa: { walls: [['clin', ['#f2f1ec', '#a9bccb', '#cfc6ac', '#98a698', '#d9cdb8', '#e6e3da'], 8], ['brique', ['#9a5442'], 2]], vol: ['#2f3f4a', '#3f4f3f', '#5a2a2a', '#f4f2ee'], ouv: 'cadre', red: 'bardeau', grey: 'bardeau', tuile: ['#7d6354'], ard: ['#5c5e62', '#6e6a64'], pente: 32, gable: 0.7, over: 0.5, verge: 0.35, chem: 0.7 },
  austral: { walls: [['brique', ['#b06a4a', '#a55c42', '#c08a64'], 5], ['clin', ['#f0ede2', '#dbe2da', '#e6dcc6'], 5]], vol: ['#f4f2ec', '#3f5a48'], ouv: 'cadre', red: 'plate', grey: 'metal', tuile: ['#a0563e'], ard: ['#a2a6a6', '#7f8a88', '#8c4a3c'], pente: 24, gable: 0.4, over: 0.65, verge: 0.3, chem: 0.4 },
  latino: { walls: [['enduit', ['#f2ead6', '#e9b870', '#d98a68', '#a8c4c0', '#e6cfa0', '#efe6dc'], 1]], vol: ['#6a4028', '#2f5a78', '#3f6b4c'], ouv: 'cadre', red: 'canal', grey: 'metal', tuile: ['#b5684a', '#a55c42'], ard: ['#a09a90'], pente: 18, gable: 0.6, over: 0.5, verge: 0.2, chem: 0, flat: 0.35 },
};
for (const k in S) S[k].nom = k;

const FORCE = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('bati') : null;   // essais : ?bati=bretagne
const inFrance = (la, lo) => la > 42.3 && la < 51.1 && lo > -5.3 && lo < 8.3
  && !(lo > 2.6 && la > 50.9) && !(lo > 3.2 && la > 50.55) && !(lo > 4.25 && la > 50.02) && !(lo > 5.9 && la > 49.53) && !(lo > 6.4 && la > 49.2 && lo < 7.0 && la > 49.47)
  && !(lo > 7.6 && la > 47.45 && la < 48.35) && !(lo > 7.85 && la > 48.35 && la < 48.9 && lo > 7.8 + (la - 48.35) * 0.75)
  && !(lo > 7.05 && la > 45.95 && la < 47.45) && !(lo > 6.0 && la > 46.15 && la < 46.32 && lo < 6.25) && !(lo > 6.45 + Math.max(0, 47.35 - la) * -0.1 && la > 46.42 && la < 47.35 && lo > 6.05 + (la - 46.42) * 1.05)
  && !(lo > 6.9 && la > 44.9 && la < 45.95) && !(lo > 7.05 && la > 44.2 && la < 44.9) && !(lo > 7.53 && la <= 44.2)
  && !(la < 42.75 && lo > -0.4 && lo < 1.4) && !(la < 43.0 && lo < -0.75) && !(la < 43.3 && lo < -1.8) && !(la < 42.42 && lo < 2.9 && lo > 1.4);

function france(la, lo, alt) {
  if (la < 43.6 && lo < -0.85) return S.basque;
  if (la < 43.25 && lo < 2.4 && (alt > 500 || la < 43.0 && lo < 2)) return S.pyrenees;
  if (la > 43.35 && la < 43.72 && lo > 4.2 && lo < 4.85 && alt < 12) return S.camargue;
  if (lo > 5.7 && la > 44.95 && la < 46.5 && alt > 450) return alt > 600 || lo > 6.3 ? S.savoie : S.lyon;
  if (lo > 5.4 && la > 44.0 && la <= 44.95 && alt > 700) return S.alpessud;
  if (lo > 6.6 && la <= 44.35 && alt > 900) return S.alpessud;
  if (lo > 4.25 && la <= 44.6) return S.provence;
  if (la > 45.9 && la < 47.6 && lo > 5.55 && (alt > 450 || lo > 6.3)) return S.jura;
  if (lo > 7.05 + Math.max(0, 48.6 - la) * 0.12 && la > 47.42) return S.alsace;
  if (la > 47.6 && lo > 5.1) return S.lorraine;
  if (la > 49.95 && lo > 1.55 || la > 50.3) return S.nordfr;
  if (la > 47.1 && lo < -1.05 && !(la > 48.62 && lo > -1.55) && !(la > 48.95)) return S.bretagne;
  if (la > 48.35 && lo < 1.75 && !(la < 49.2 && lo > 1.45)) return S.normandie;
  if (la > 48.0 && lo < 3.6) return S.idf;
  if (la > 49.2 && lo < 5.1) return la > 49.7 ? S.nordfr : S.idf;
  if (la > 47.6 && lo >= 3.6) return S.lorraine;
  if (la < 47.1 && la > 45.05 && lo < -0.05 + Math.max(0, 46.4 - la) * 0.3 && !(la > 46.95 && lo > -0.9)) return S.charente;
  if (la > 46.75 && lo < 2.6 || la > 47.3 && lo < 3.0) return S.loire;
  if (la > 46.2 && lo > 3.0) return la < 46.45 && lo > 4.3 ? S.lyon : S.bourgogne;
  if (la > 44.95 && lo > 3.95) return alt > 800 ? S.auvergne : S.lyon;
  if (la > 44.6 && lo > 3.95) return alt > 700 ? S.auvergne : S.provence;
  if (la > 44.7 && lo > 1.9) return S.auvergne;
  if (la > 45.45 && lo > 0.6) return S.auvergne;
  if (la > 44.25 && lo > 0.95 && lo < 3.9) return S.causses;
  if (la < 43.95 && lo > 2.2) return alt > 550 && la > 43.4 ? S.causses : S.languedoc;
  if (la > 43.95 && lo > 3.3) return S.causses;
  if (la < 44.25 && lo > 0.9) return S.toulouse;
  return S.gascogne;
}
// Haut Atlas et son piémont (terre rouge) ; plaine de Marrakech (Haouz, Chichaoua) ; reste du Maroc
const maroc = (la, lo, alt) => la > 30.55 && la < 32.1 && lo > -9.2 && lo < -6.9 && alt > 650 ? S.atlas : la > 31.1 && la < 32.15 && lo > -9.1 && lo < -7.1 ? S.haouz : S.maroc;
export function batiAt(la, lo, alt = 0) {
  if (FORCE && S[FORCE]) return S[FORCE];
  if (auMaroc(la, lo)) return maroc(la, lo, alt);
  if (la > 41.3 && la < 43.1 && lo > 8.5 && lo < 9.65) return S.corse;
  if (inFrance(la, lo)) return france(la, lo, alt);
  if (la > 34 && la < 72 && lo > -11 && lo < 40) {
    if (la > 54.5 && lo > 4) return S.scandi;
    if (lo < -5.4 && la > 51.3 && la < 55.4) return S.irlande;
    if (la > 49.8 && lo < 1.9) return S.angleterre;
    if (la < 37 && lo > -11 && lo < 11.6 && !(la > 35.95 && lo < -1.5)) return S.maghreb;
    if (lo < -6.2 && la > 36.9 && la < 42.15) return S.portugal;
    if (lo < 3.4 && la < 43.8) return la < 38.3 ? S.andalousie : la > 42.3 ? (alt > 700 && lo > -1 ? S.pyrenees : S.espagneN) : S.espagne;
    if (lo < 4.4 && la < 40.2) return S.espagne;                                   // Baléares
    if (la > 49.4 && lo < 7.1) return la > 49.4 && la < 50.6 && lo > 6.1 ? S.allemagne : S.benelux;
    if (la > 45.8 && la < 47.85 && lo < 10.5) return la < 46.25 && lo > 8.3 && lo < 9.4 && alt < 600 ? S.italieN : alt > 700 ? S.autriche : S.allemagne;   // Suisse
    if (la > 46.6 && la < 49 && lo >= 9.5 && lo < 17.2) return alt > 480 ? S.autriche : S.allemagne;
    if (la > 47.4 && lo < 15) return la > 52.2 && lo < 13 ? S.allemagneN : S.allemagne;
    if (la > 45.6 && la <= 47.1 && lo < 14 && alt > 700) return S.autriche;           // Dolomites, Haut-Adige
    if (la > 44 && lo < 13.9) return alt > 1100 ? S.alpessud : S.italieN;
    if (la > 41.8 && lo < 14.6) return S.italieC;
    if (lo < 18.6 && la < 41.8) return S.italieS;
    if (la < 41.9 && lo > 19.3 && lo < 28.4) return S.grece;
    if (la < 45.5 && lo < 20) return S.italieC;                                         // côte dalmate
    if (la < 42 && lo >= 28.4) return S.grece;
    return S.est;
  }
  const r = regionAt(la, lo, alt);
  if (r === 'afrique') return la > 18 ? S.maghreb : S.afrique;
  if (r === 'med' || r === 'corse') return S.latino;
  return S[r] || S.latino;
}
export const CABANE = S.cabane;
export function batiXZ(x, z, alt) { const [la, lo] = toLatLon(x, z); return batiAt(la, lo, alt); }
export const BATI_KEYS = Object.keys(S);
