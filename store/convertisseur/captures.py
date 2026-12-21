# Captures d'écran du convertisseur pour la fiche Microsoft Store (lancé sur la machine Windows de GitHub).
# Usage : python captures.py <dossier convertisseur> <fichier.gpx> <langue fr|en|...> <dossier de sortie>
# Ouvre la vraie fenêtre du convertisseur avec le GPX, puis prend 3 images : prêt, conversion en cours,
# conversion terminée. Chaque image est posée sur un fond de 1920 × 1080 (taille demandée par le Store).
import ctypes, os, sys, time
from ctypes import wintypes

src, gpx, LANG, out = sys.argv[1:5]
src, gpx, out = os.path.abspath(src), os.path.abspath(gpx), os.path.abspath(out)
sys.path.insert(0, src)
os.chdir(src)
os.makedirs(out, exist_ok=True)
ctypes.windll.shcore.SetProcessDpiAwareness(2)

import tkinter as tk
import tkinter.font
from PIL import Image, ImageDraw, ImageFont, ImageGrab
import ConvertisseurGPX as C
import shutil
from simvelo.net import default_cache_dir
shutil.rmtree(default_cache_dir(), ignore_errors=True)  # vraie conversion à chaque langue (sinon finie trop vite)

C.guess_lang = lambda: LANG
LEGENDES = {
    'fr': ['Glissez un fichier GPX : longueur et tronçons calculés tout de suite',
           'Relief, photos aériennes, routes et bâtiments réunis automatiquement',
           'Parcours prêt à rouler dans BRIKO-RIDE ULTRA'],
    'en': ['Drop a GPX file: distance and legs worked out instantly',
           'Elevation, aerial photos, roads and buildings gathered automatically',
           'Route ready to ride in BRIKO-RIDE ULTRA'],
}[LANG]

orig_mainloop = tk.Misc.mainloop
etat = {'n': 0, 't0': 0}


def cadre(root):
    hwnd = ctypes.windll.user32.GetParent(root.winfo_id())
    r = wintypes.RECT()
    ctypes.windll.dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(r), ctypes.sizeof(r))  # bords visibles
    return r.left, r.top, r.right, r.bottom


def photo(root, i):
    root.update(); time.sleep(0.4); root.update()
    fen = ImageGrab.grab(bbox=cadre(root), all_screens=True)
    W, H = 1920, 1080
    fond = Image.new('RGB', (W, H), (12, 20, 24))
    d = ImageDraw.Draw(fond)
    titre = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 46)
    texte = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 34)
    try:
        logo = Image.open(os.path.join(src, 'icone.ico')); logo.size = (256, 256)
        logo = logo.convert('RGBA').resize((96, 96), Image.LANCZOS)
        fond.paste(logo, (80, 60), logo)
    except Exception:
        pass
    d.text((200, 62), 'BRIKO-RIDE ULTRA', font=titre, fill=(244, 242, 234))
    d.text((200, 118), LEGENDES[i], font=texte, fill=(246, 201, 69))
    k = min(1.0, (H - 230) / fen.height, (W - 160) / fen.width)
    if k < 1:
        fen = fen.resize((round(fen.width * k), round(fen.height * k)), Image.LANCZOS)
    fond.paste(fen, ((W - fen.width) // 2, 200 + (H - 230 - fen.height) // 2))
    nom = os.path.join(out, f'convertisseur-{LANG}-{i + 1}.png')
    fond.save(nom)
    print('capture', nom, fen.size)


def bouton(root, texte):
    pile = [root]
    while pile:
        w = pile.pop()
        try:
            if w.winfo_class() == 'TButton' and w.cget('text') == texte:
                return w
        except tk.TclError:
            pass
        pile.extend(w.winfo_children())


def scenario(root):
    T = C.T[LANG]
    sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
    print('écran', sw, sh)
    if sw >= 1600 and sh >= 1000:
        root.tk.call('tk', 'scaling', 1.75)   # texte plus grand, lisible sur la fiche du Store
        for f in ('TkDefaultFont', 'TkTextFont', 'TkFixedFont', 'TkHeadingFont', 'TkMenuFont'):
            try:
                tk.font.nametofont(f).configure(size=abs(tk.font.nametofont(f).cget('size')) + 2)
            except Exception:
                pass
        root.geometry('1150x820+20+0')
    else:
        root.geometry('760x660+20+0')
    root.lift(); root.attributes('-topmost', True)
    def etape1():
        photo(root, 0)
        b = bouton(root, T['go'])
        if b is None:
            print('bouton Convertir introuvable'); root.destroy(); return
        b.invoke(); etat['t0'] = time.time()
        root.after(3000, etape2)
    def barre():
        pile = [root]
        while pile:
            w = pile.pop()
            if w.winfo_class() == 'TProgressbar':
                return w
            pile.extend(w.winfo_children())
    def etape2():
        b = barre()
        v = float(b.cget('value')) if b is not None else 100
        if v < 25 and time.time() - etat['t0'] < 600:
            root.after(500, etape2); return   # photo « en cours » quand la conversion est bien avancée
        photo(root, 1)
        attendre()
    def attendre():
        b = bouton(root, T['go'])
        fini = b is not None and str(b.cget('state')) != 'disabled'
        if fini:
            root.after(1500, lambda: (photo(root, 2), root.destroy()))
        elif time.time() - etat['t0'] > 1500:
            print('conversion trop longue'); root.destroy()
        else:
            root.after(2000, attendre)
    root.after(3000, etape1)


def mainloop(self, n=0):
    if etat['n'] == 0:
        etat['n'] = 1
        scenario(self)
    return orig_mainloop(self, n)


tk.Misc.mainloop = mainloop
C.gui(gpx)
