# Fabrique les logos demandés par un paquet MSIX/AppX à partir de l'icône carrée de l'appli.
# Usage : python icones.py icone.png|icone.ico dossier_de_sortie
import os, sys
from PIL import Image

TAILLES = {  # nom : (largeur, hauteur)
    'StoreLogo.png': (50, 50),
    'Square44x44Logo.png': (44, 44),
    'Square150x150Logo.png': (150, 150),
    'Wide310x150Logo.png': (310, 150),
    'LargeTile.png': (310, 310),
    'SmallTile.png': (71, 71),
}
FOND = (12, 20, 24, 255)  # #0c1418, fond sombre de l'appli


def charger(chemin):
    im = Image.open(chemin)
    if getattr(im, 'n_frames', 1) > 1 or chemin.lower().endswith('.ico'):
        # .ico : prendre la plus grande image
        try:
            im.size = max(im.info.get('sizes', [im.size]))
        except Exception:
            pass
    return im.convert('RGBA')


def main(src, out):
    os.makedirs(out, exist_ok=True)
    ic = charger(src)
    for nom, (w, h) in TAILLES.items():
        c = min(w, h)
        if w == h and nom != 'StoreLogo.png':
            fond = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        else:
            fond = Image.new('RGBA', (w, h), FOND)
        logo = ic.resize((c, c), Image.LANCZOS)
        fond.alpha_composite(logo, ((w - c) // 2, (h - c) // 2))
        fond.save(os.path.join(out, nom))
        print(nom, w, h)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
