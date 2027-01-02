# Plusieurs parcours à la suite (1.18) : liste d'attente, sans la fenêtre pour pouvoir être essayée seule.
# Un parcours en échec n'arrête pas les suivants ; il est retenté une fois quand tous les autres sont passés.
import json, os, re, threading

from .compte import CompteErreur
from .licence import DroitErreur

EXT = ('.gpx', '.tcx', '.fit')
ATTENTE, ENCOURS, FAIT, ECHEC = 'attente', 'encours', 'fait', 'echec'


def cle_tri(p):
    """« col 2 » avant « col 10 »."""
    return [(0, int(x), '') if x.isdigit() else (1, 0, x) for x in re.split(r'(\d+)', os.path.basename(p).lower()) if x]


def chercher(chemins):
    """Fichiers GPS parmi les chemins donnés (les dossiers sont parcourus), triés, sans double ; et nombre de fichiers ignorés."""
    vus, bons, autres = set(), [], 0
    for c in chemins:
        c = os.path.normpath(c)
        if os.path.isdir(c):
            trouves = [os.path.join(r, f) for r, _, fs in os.walk(c) for f in fs if f.lower().endswith(EXT) and not f.startswith('.')]
        elif c.lower().endswith(EXT) or len(chemins) == 1:      # un fichier seul au nom inconnu : la lecture dira ce qu'il est
            trouves = [c]
        else:
            trouves, autres = [], autres + 1
        for f in trouves:
            k = os.path.normcase(os.path.abspath(f))
            if k not in vus:
                vus.add(k); bons.append(f)
    return sorted(bons, key=cle_tri), autres


def sortie(gpx, dossier, prises):
    """Pack à écrire : à côté du GPX, ou dans le dossier choisi ; jamais le même nom que celui d'un autre parcours de la liste."""
    base = os.path.splitext(gpx)[0]
    if dossier:
        base = os.path.join(dossier, os.path.basename(base))
    pris = {os.path.normcase(os.path.abspath(p)) for p in prises if p}
    o, k = base + '.simvelo', 2
    while os.path.normcase(os.path.abspath(o)) in pris:
        o, k = f'{base} ({k}).simvelo', k + 1
    return o


class Parcours:
    def __init__(self, gpx, nom='', km=0.0, troncons=1, erreur=''):
        self.gpx, self.nom, self.km, self.troncons = gpx, nom, km, troncons
        self.points = 0
        self.illisible = bool(erreur)          # le fichier lui-même ne va pas : inutile de le retenter
        self.etat, self.erreur = (ECHEC if erreur else ATTENTE), erreur
        self.out = None
        self.partie = (None, None)             # du km … au km … (un seul parcours dans la liste)
        self.avance, self.essais, self.resultat, self.duree = 0.0, 0, None, 0.0

    def a_faire(self):
        return self.etat in (ATTENTE, ENCOURS) or (self.etat == ECHEC and not self.illisible)


def rouler(liste, faire, arret, change=lambda p: None, log=print, pause=60, pauses=15):
    """Fait un par un les parcours en attente de « liste » (on peut en ajouter ou en retirer pendant ce temps).
    faire(p, annule) convertit p et lève une erreur en cas d'échec ; annule est un signal neuf pour chaque parcours, car une
    conversion en échec l'allume elle-même pour arrêter ses téléchargements. arret : « Annuler », pour toute la liste.
    Rend None quand tout est passé, 'annule', ou l'erreur qui empêche de continuer (compte déconnecté, serveur injoignable)."""
    for p in list(liste):
        p.essais = 0
    attentes = 0
    while not arret.is_set():
        p = next((x for x in list(liste) if x.etat == ATTENTE), None)
        plusieurs = len(liste) > 1
        if p is None and plusieurs:            # tous les autres sont passés : on retente ceux qui ont échoué
            p = next((x for x in list(liste) if x.etat == ECHEC and not x.illisible and x.essais == 1), None)
            if p: log(f'Nouvel essai : {p.nom}')
        if p is None:
            return None
        annule = threading.Event(); fini = threading.Event()

        def relais():
            while not fini.wait(0.2):
                if arret.is_set():
                    annule.set(); return
        threading.Thread(target=relais, daemon=True).start()
        p.etat, p.erreur, p.avance = ENCOURS, '', 0.0; p.essais += 1
        change(p)
        try:
            p.resultat = faire(p, annule)
            p.etat, p.avance, attentes = FAIT, 1.0, 0
        except Exception as e:
            p.erreur = str(e) or type(e).__name__
            if arret.is_set():
                p.etat, p.erreur = ATTENTE, ''
            elif isinstance(e, DroitErreur):
                if e.quoi == 'compte':         # plus de compte : les suivants échoueraient tous
                    p.etat = ATTENTE; change(p); return p.erreur
                p.etat, p.essais = ECHEC, 2    # plus assez d'imports pour celui-ci : un plus court peut encore passer
            elif isinstance(e, CompteErreur) and e.status is None and plusieurs:
                p.etat = ATTENTE; p.essais -= 1; attentes += 1       # Internet coupé : on attend au lieu de tout mettre en échec
                if attentes > pauses:
                    change(p); return p.erreur
                log(f'{p.erreur} : nouvel essai dans {pause:.0f} s')
                change(p); arret.wait(pause); continue
            else:
                p.etat = ECHEC
                if plusieurs: log(f'ÉCHEC : {p.nom} : {p.erreur}. On passe au suivant.')
        finally:
            fini.set()
        change(p)
    return 'annule'


def enregistrer(chemin, liste, dossier):
    """Garde sur le disque ce qu'il reste à faire (PC redémarré, fenêtre fermée). Un parcours seul n'est pas gardé."""
    reste = [p for p in list(liste) if p.a_faire()]
    try:
        if len(liste) < 2 or not reste:
            if os.path.exists(chemin): os.remove(chemin)
            return
        tmp = chemin + '.part'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump({'dossier': dossier, 'parcours': [dict(gpx=p.gpx, nom=p.nom, km=p.km, troncons=p.troncons, out=p.out) for p in reste]}, f, ensure_ascii=False)
        os.replace(tmp, chemin)
    except OSError:
        pass


def reprendre(chemin):
    """Rend (liste, dossier) de la fois précédente ; les GPX disparus sont oubliés."""
    try:
        with open(chemin, encoding='utf-8') as f:
            d = json.load(f)
        liste = []
        for x in d['parcours']:
            if os.path.isfile(x['gpx']):
                p = Parcours(x['gpx'], x['nom'], float(x['km']), int(x['troncons'])); p.out = x['out']; liste.append(p)
        return liste, d.get('dossier')
    except (OSError, ValueError, KeyError, TypeError):
        return [], None
