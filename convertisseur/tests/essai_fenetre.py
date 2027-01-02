# Essai de la fenêtre avec plusieurs parcours : ajout, conversion à la suite, échec, ajout en route, annulation, reprise.
# La conversion et le serveur sont remplacés par des faux (rapides, sans Internet). Usage : essai_fenetre.py [dossier_captures]
import os, sys, tempfile, threading, time, traceback
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
d = tempfile.mkdtemp()
for v in ('HOME', 'LOCALAPPDATA', 'USERPROFILE'): os.environ[v] = d
import tkinter as tk
from tkinter import ttk, filedialog
import ConvertisseurGPX as C
from simvelo.net import Cancelled

CAP = sys.argv[1] if len(sys.argv) > 1 else None
C.L.droit = lambda *a: {'verrou': False}
C.guess_lang = lambda: 'fr'
lent, faits, rate = [0.02], [], {'Col 05': 1}


def convert(gpx, out, progress, log, cancel, *a, km_from=None, km_to=None, **k):
    nom = os.path.splitext(os.path.basename(gpx))[0]
    log(f'Parcours {nom}')
    for i in range(10):
        progress(i / 10, f'Photo aérienne : {i * 12}/120')
        if cancel.wait(lent[0]): raise Cancelled()
    if rate.get(nom, 0):
        rate[nom] -= 1; cancel.set(); raise RuntimeError('serveur en panne')
    with open(out, 'wb') as f: f.write(b'x')
    faits.append(nom)
    return dict(km=12.0, dplus=800.0, mb=9.0, name=nom, files=[out], warn=False)


C.convert = convert


def gpx(nom, casse=False):
    p = os.path.join(d, 'cols', nom + '.gpx'); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        f.write('<gpx><trk><name>' + nom + '</name><trkseg>' + ('' if casse else ''.join(f'<trkpt lat="{45 + i / 1000}" lon="6.1"/>' for i in range(100))) + '</trkseg></trk></gpx>')
    return p


def tous(w):
    yield w
    for c in w.winfo_children(): yield from tous(c)


def bouton(txt): return next(b for b in tous(R) if isinstance(b, ttk.Button) and str(b['text']).startswith(txt))
def textes(): return ' | '.join(str(w['text']) for w in tous(R) if isinstance(w, (ttk.Label, tk.Label)) and w.winfo_ismapped())
def arbre(): return next(w for w in tous(R) if isinstance(w, ttk.Treeview))
def etats(): return [arbre().item(i, 'values')[1] for i in arbre().get_children()]


def attends(quoi, cond, s=30):
    t = time.time()
    while not cond():
        if time.time() - t > s: raise AssertionError(f'{quoi} : {textes()} {etats()}')
        yield 50
    print('OK ', quoi, flush=True)


def photo(nom):
    if CAP:
        os.makedirs(CAP, exist_ok=True); R.update()
        from PIL import ImageGrab
        x, y = R.winfo_rootx(), R.winfo_rooty()
        ImageGrab.grab((x, y, x + R.winfo_width(), y + R.winfo_height())).save(os.path.join(CAP, nom + '.png'))


def choisir(ps):
    filedialog.askopenfilenames = lambda **k: ps
    next(w for w in tous(R) if isinstance(w, tk.Label) and not isinstance(w, ttk.Label) and w['cursor']).event_generate('<Button-1>')


def essai1():
    yield 300
    yield from attends('fenêtre vide', lambda: 'Glissez ici un ou plusieurs' in textes() and not arbre().winfo_ismapped()); photo('1-vide')
    choisir([gpx('Seul')])
    yield from attends('un seul parcours : « du km … au km … » visible, pas de liste', lambda: 'Partie du parcours' in textes() and 'Seul.gpx' in textes() and not arbre().winfo_ismapped()); photo('2-un-seul')
    bouton('Créer le pack').invoke()
    yield from attends('un seul parcours converti', lambda: 'Terminé ! 12 km' in textes())
    choisir([gpx(f'Col {k:02d}') for k in range(1, 31)] + [gpx('Vide', True)])
    yield from attends('31 fichiers dans la liste, celui déjà fait est parti', lambda: len(etats()) == 31 and arbre().winfo_ismapped() and '31 parcours' in textes())
    assert 'Partie du parcours' not in textes() and bouton('Créer les 30 packs')
    photo('3-liste'); lent[0] = 0.04; bouton('Créer les').invoke()
    yield from attends('10e parcours en cours', lambda: 'Parcours 10 sur 31' in textes()); photo('4-en-cours')
    assert 'reste environ' in textes() and any('Échec' in e for e in etats())
    choisir([gpx('Ajouté')])
    yield from attends('ajout pendant la conversion', lambda: len(etats()) == 32)
    bouton('Annuler').invoke()
    yield from attends('annulé, le reste attend', lambda: 'en attente : cliquez' in textes()); photo('5-arrete')
    n = len(faits); assert n < 20 and not any('En cours' in e for e in etats())
    assert os.path.exists(os.path.join(os.path.dirname(C.default_cache_dir()), 'file-attente.json'))
    R.destroy()


def essai2():
    yield from attends('fenêtre rouverte : le reste est toujours là', lambda: 'restent à convertir' in textes()); photo('6-reprise')
    lent[0] = 0.005; bouton('Créer les').invoke()
    yield from attends('tout est fait', lambda: 'Terminé :' in textes(), 60); photo('7-fin')
    assert sorted(faits) == sorted(set(faits)) and len(faits) == 32, faits      # Seul + 30 cols + Ajouté, chacun une seule fois
    assert not os.path.exists(os.path.join(os.path.dirname(C.default_cache_dir()), 'file-attente.json'))
    R.destroy()


ko = []


def lancer(scenario):
    """Ouvre la vraie fenêtre et déroule le scénario entre deux tours de sa boucle."""
    vrai = tk.Misc.mainloop

    def boucle(self, n=0):
        global R
        R = self; g = scenario()

        def tour():
            try: R.after(next(g), tour)
            except StopIteration: pass
            except Exception: ko.append(1); traceback.print_exc(); R.destroy()
        R.report_callback_exception = lambda *e: (ko.append(1), traceback.print_exception(*e))
        self.after(50, tour); vrai(self, n)
    tk.Misc.mainloop = boucle
    try: C.gui()
    finally: tk.Misc.mainloop = vrai


lancer(essai1)
if not ko: lancer(essai2)
if ko: sys.exit(1)
print('fenêtre : tout est bon')
