# Essai sans Internet de la liste d'attente (simvelo/lot.py) : échecs, nouvel essai, coupure, annulation, ajout en route, reprise.
import os, sys, tempfile, threading, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from simvelo import lot
from simvelo.compte import CompteErreur
from simvelo.licence import DroitErreur

d = tempfile.mkdtemp()
for n in ('col 10.gpx', 'col 2.gpx', 'col 1.GPX', 'col 1.fit', 'note.txt', 'sous/col 3.gpx'):
    os.makedirs(os.path.dirname(os.path.join(d, n)), exist_ok=True); open(os.path.join(d, n), 'w').close()
f, _ = lot.chercher([d, os.path.join(d, 'col 2.gpx')])
assert [os.path.basename(x) for x in f] == ['col 1.fit', 'col 1.GPX', 'col 2.gpx', 'col 3.gpx', 'col 10.gpx'], f
o = []
for x in f: o.append(lot.sortie(x, None, o))
assert len(set(o)) == 5 and o[1].endswith('col 1 (2).simvelo'), o
mk = lambda *noms: [lot.Parcours(os.path.join(d, n), n, 5) for n in noms]
muet = lambda *a: None

# 80 parcours : un échec passager (réussi au 2e essai), un échec définitif, un fichier illisible ; tout le reste passe
L = mk(*map(str, range(80))); L[7] = lot.Parcours('x', 'x', erreur='illisible'); ordre = []


def faire(p, annule):
    assert not annule.is_set(), 'le signal d\'arrêt d\'un parcours en échec a débordé sur le suivant'
    ordre.append(p.nom)
    if p.nom == '3' and ordre.count('3') == 1 or p.nom == '5':
        annule.set(); raise RuntimeError('serveur en panne')      # comme Builder.run_pool
    if p.nom == '10': L.extend(mk('ajouté'))
    return {'files': []}


assert lot.rouler(L, faire, threading.Event(), log=muet) is None
assert sum(p.etat == lot.FAIT for p in L) == 79 and L[5].etat == lot.ECHEC and L[80].etat == lot.FAIT
assert ordre[-2:] == ['3', '5'] and ordre.count('5') == 2, ordre

# Internet coupé : on attend, sans mettre les parcours en échec ; puis abandon clair si ça dure
L = mk('a', 'b'); n = []


def coupure(p, annule):
    n.append(p.nom)
    if len(n) < 4: raise CompteErreur('serveur injoignable')
    return {}


assert lot.rouler(L, coupure, threading.Event(), log=muet, pause=0.01) is None and n == ['a'] * 4 + ['b']


def refuse(e):
    def g(p, annule): raise e
    return g


L = mk('a', 'b'); assert lot.rouler(L, refuse(CompteErreur('injoignable')), threading.Event(), log=muet, pause=0, pauses=3) == 'injoignable' and L[0].etat == L[1].etat == lot.ATTENTE
L = mk('a', 'b'); assert lot.rouler(L, refuse(DroitErreur('connectez-vous', 'compte')), threading.Event(), log=muet) == 'connectez-vous' and L[1].etat == lot.ATTENTE
L = mk('a', 'b'); assert lot.rouler(L, refuse(DroitErreur('plus d\'import', 'droit')), threading.Event(), log=muet) is None and L[0].etat == L[1].etat == lot.ECHEC and L[0].essais == 2

# Annuler : le parcours en cours redevient « en attente », le reste n'est pas touché, et on peut continuer
L = mk('a', 'b', 'c'); arret = threading.Event()


def long(p, annule):
    if p.nom == 'b':
        threading.Timer(0.1, arret.set).start()
        assert annule.wait(3); raise RuntimeError('annulé')
    return {}


t = time.time(); assert lot.rouler(L, long, arret, log=muet) == 'annule' and time.time() - t < 2
assert [p.etat for p in L] == [lot.FAIT, lot.ATTENTE, lot.ATTENTE]
for p in L: p.gpx = f[0]; p.out = 'z'
c = os.path.join(d, 'file.json'); lot.enregistrer(c, L, 'dossier')
R, dos = lot.reprendre(c); assert [p.nom for p in R] == ['b', 'c'] and dos == 'dossier'
for p in L: p.etat = lot.FAIT
lot.enregistrer(c, L, None); assert not os.path.exists(c) and lot.reprendre(c) == ([], None)
print('liste d\'attente : tout est bon')
