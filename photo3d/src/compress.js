// Compression d'un objet 3D (GLB) dans le navigateur de l'appli : moins de faces, textures plus petites (WebP),
// géométrie compressée (meshopt, lue par three.js), objet posé au sol, centré et mis à l'échelle réelle.
import { WebIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, weld, simplify, prune, quantize, reorder, getBounds, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

let io = null;
async function getIO() {
  if (io) return io;
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
  io = new WebIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}

export function compterFaces(doc) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      if (p.getMode() !== 4) continue; // TRIANGLES seulement
      const idx = p.getIndices();
      const pos = p.getAttribute('POSITION');
      n += Math.floor((idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3);
    }
  }
  return n;
}

export async function lireInfos(octets) {
  const doc = await (await getIO()).readBinary(new Uint8Array(octets));
  const textures = doc.getRoot().listTextures().map((t) => {
    const s = t.getSize();
    return { taille: s ? Math.max(s[0], s[1]) : 0, mime: t.getMimeType() };
  });
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  const b = scene ? getBounds(scene) : null;
  const extras = scene ? scene.getExtras() : {};
  return {
    faces: compterFaces(doc),
    textures,
    texMax: textures.reduce((m, t) => Math.max(m, t.taille), 0),
    octets: octets.byteLength,
    taille: b ? [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]] : null,
    briko: extras && extras.briko ? extras.briko : null,
  };
}

async function redimensionnerTexture(tex, cote, qualite) {
  const img = tex.getImage();
  if (!img) return;
  const blob = new Blob([img], { type: tex.getMimeType() || 'image/png' });
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, cote / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const out = await c.convertToBlob({ type: 'image/webp', quality: qualite });
  tex.setImage(new Uint8Array(await out.arrayBuffer()));
  tex.setMimeType('image/webp');
  if (tex.getURI()) tex.setURI(tex.getURI().replace(/\.[a-z0-9]+$/i, '.webp'));
}

/**
 * octets : GLB d'origine. options :
 *  faces      : nombre de faces visé (0 = ne pas réduire)
 *  texture    : côté maximum des textures en pixels (0 = garder)
 *  qualiteWebp: 0..1
 *  meshopt    : compresser la géométrie
 *  hauteur    : hauteur réelle de l'objet en mètres (0 = garder l'échelle)
 *  nom, categorie : rangés dans le fichier pour l'appli
 *  progres(txt)
 */
export async function compresser(octets, options) {
  const o = { faces: 50000, texture: 1024, qualiteWebp: 0.85, meshopt: true, hauteur: 0, nom: '', categorie: 'decor', progres: () => {}, ...options };
  const t0 = performance.now();
  const doc = await (await getIO()).readBinary(new Uint8Array(octets));
  const root = doc.getRoot();
  const facesAvant = compterFaces(doc);

  o.progres('Nettoyage…');
  await doc.transform(dedup(), flatten(), join({ keepNamed: false }), weld());

  if (o.faces > 0 && facesAvant > o.faces) {
    o.progres('Réduction des faces…');
    const ratio = Math.max(0.001, o.faces / compterFaces(doc));
    // error = 1 : on laisse l'outil aller jusqu'au nombre de faces demandé.
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 1, lockBorder: false }));
    // Les coutures de texture freinent la réduction (objets IA : beaucoup de morceaux de texture) :
    // une 2e passe gagne encore un peu. On ne traverse jamais les coutures (sinon la texture bave).
    const reste = compterFaces(doc);
    if (reste > o.faces * 1.15) {
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: o.faces / reste, error: 1, lockBorder: false }));
    }
  }

  if (o.texture > 0 || o.qualiteWebp < 1) {
    o.progres('Textures…');
    for (const tex of root.listTextures()) {
      const s = tex.getSize();
      const cote = o.texture > 0 ? Math.min(o.texture, s ? Math.max(s[0], s[1]) : o.texture) : (s ? Math.max(s[0], s[1]) : 1024);
      await redimensionnerTexture(tex, cote, o.qualiteWebp);
    }
    if (root.listTextures().length) doc.createExtension(EXTTextureWebP).setRequired(true);
  }

  // Pose au sol, centre et échelle réelle : un nœud racine porte la transformation.
  o.progres('Mise à l\'échelle…');
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const b = getBounds(scene);
  const hauteurModele = b.max[1] - b.min[1];
  const k = o.hauteur > 0 && hauteurModele > 0 ? o.hauteur / hauteurModele : 1;
  const cx = (b.min[0] + b.max[0]) / 2;
  const cz = (b.min[2] + b.max[2]) / 2;
  const pivot = doc.createNode('briko-objet')
    .setScale([k, k, k])
    .setTranslation([-cx * k, -b.min[1] * k, -cz * k]);
  for (const enfant of scene.listChildren()) { scene.removeChild(enfant); pivot.addChild(enfant); }
  scene.addChild(pivot);

  await doc.transform(prune());
  const facesApres = compterFaces(doc);

  if (o.meshopt) {
    o.progres('Compression de la géométrie…');
    await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize());
    doc.createExtension(EXTMeshoptCompression).setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  }

  const taille = [(b.max[0] - b.min[0]) * k, hauteurModele * k, (b.max[2] - b.min[2]) * k];
  scene.setExtras({
    ...(scene.getExtras() || {}),
    briko: {
      v: 1,
      nom: o.nom || '',
      categorie: o.categorie || 'decor',
      hauteur: Math.round(taille[1] * 100) / 100,
      largeur: Math.round(taille[0] * 100) / 100,
      profondeur: Math.round(taille[2] * 100) / 100,
      faces: facesApres,
      outil: 'BRIKO Photo 3D',
    },
  });
  root.getAsset().generator = 'BRIKO Photo 3D';

  o.progres('Écriture…');
  const sortie = await (await getIO()).writeBinary(doc);
  return { octets: sortie, facesAvant, facesApres, taille, ms: Math.round(performance.now() - t0) };
}
