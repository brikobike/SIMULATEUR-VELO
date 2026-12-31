# Travailleur lancé par une tâche planifiée (cron) toutes les minutes :
#   cd ~/simvelo/serveur && flock -n ~/simvelo-serveur.verrou <python du virtualenv> travailleur.py >/dev/null 2>&1
# Journal : ~/simvelo-serveur/journal.txt
# Il convertit les GPX en attente, un par un, puis s'arrête avant DUREE_MAX pour laisser la main
# au cron suivant (o2switch n'accepte pas de programme qui tourne en permanence).
# Si l'hébergeur coupe le processus, le travail repasse « en attente » au tour suivant et reprend
# vite grâce au cache des téléchargements (au plus ESSAIS_MAX fois).
import os
# Ménager l'hébergement mutualisé : un seul cœur pour les calculs numpy, et priorité la plus basse
# pour que les pages du site (groupe, présence, statistiques) restent rapides pendant une conversion.
for _v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'NUMEXPR_NUM_THREADS'):
    os.environ.setdefault(_v, '1')
try:
    os.nice(19)
except OSError:
    pass
import shutil, sys, threading, time, traceback
import commun as C

FILS = int(os.environ.get('SIMVELO_FILS', 3))       # téléchargements en parallèle (6 sur PC)
NETTOYAGE_TOUTES = 3600                             # le grand ménage (cache) au plus une fois par heure

DUREE_MAX = float(os.environ.get('SIMVELO_DUREE_MAX', 50 * 60))   # secondes par passage du cron


JOURNAL = os.path.join(C.DONNEES, 'journal.txt')


def log(*a):
    ligne = ' '.join([time.strftime('%Y-%m-%d %H:%M:%S')] + [str(x) for x in a])
    print(ligne, flush=True)
    try:
        if os.path.exists(JOURNAL) and os.path.getsize(JOURNAL) > 2_000_000:
            os.replace(JOURNAL, JOURNAL + '.ancien')
        with open(JOURNAL, 'a', encoding='utf-8') as f:
            f.write(ligne + '\n')
    except OSError:
        pass


def nettoyer():
    maintenant = time.time()
    for job, e in C.tous_les_travaux():
        if e['etat'] in ('fini', 'erreur') and maintenant - e.get('maj', 0) > C.GARDER_JOURS * 86400:
            shutil.rmtree(C.dossier(job), ignore_errors=True)
            log('effacé', job)
    # dossiers sans état (dépôt interrompu)
    try:
        for d in os.listdir(C.TRAVAUX):
            p = os.path.join(C.TRAVAUX, d)
            if not os.path.exists(os.path.join(p, 'etat.json')) and maintenant - os.path.getmtime(p) > 3600:
                shutil.rmtree(p, ignore_errors=True)
    except OSError:
        pass
    try:   # parcours supprimés depuis plus de 30 jours (1.17.0)
        import synchro
        synchro.nettoyer_corbeilles()
    except Exception:
        log('corbeilles', traceback.format_exc())
    # cache des téléchargements : fichiers non relus depuis CACHE_JOURS
    limite = maintenant - C.CACHE_JOURS * 86400
    for racine, _, fichiers in os.walk(C.CACHE):
        for f in fichiers:
            p = os.path.join(racine, f)
            try:
                if os.path.getmtime(p) < limite:
                    os.remove(p)
            except OSError:
                pass


def _km_pack(data, route_km):
    """Longueur du tracé contenu dans un pack SIMVELO2."""
    import json, struct
    from simvelo.packcrypt import decrypt_pack
    b = decrypt_pack(data)
    n = struct.unpack('<I', b[8:12])[0]
    return route_km(json.loads(b[12:12 + n])['route']['pts'])


def convertir(job, e):
    from ConvertisseurGPX import convert
    import simvelo.builder as B
    if not getattr(B.Builder, '_fils_limites', False):
        init = B.Builder.__init__
        def init_limite(self, *a, **k):
            k['workers'] = min(k.get('workers', FILS), FILS)
            init(self, *a, **k)
        B.Builder.__init__ = init_limite
        B.Builder._fils_limites = True
    d = C.dossier(job)
    e.update(etat='encours', essais=e.get('essais', 0) + 1, texte='Démarrage', erreur=None)
    C.ecrire_etat(job, e)
    dernier = [0.0]

    def progress(f, txt=''):
        if time.time() - dernier[0] > 3:
            dernier[0] = time.time()
            e.update(avancement=round(max(0.0, min(1.0, f)), 3), texte=txt)
            C.ecrire_etat(job, e)

    from simvelo import net as N
    N.default_cache_dir = lambda: C.CACHE          # cache partagé entre tous les parcours
    sortie = os.path.join(d, 'pack.simvelo')
    r = convert(os.path.join(d, 'parcours.gpx'), sortie, progress, lambda m: m and log(job[:8], m), fmt=2)
    base = ''.join(c for c in e.get('nom', 'Parcours') if c not in '\\/:*?"<>|').strip() or 'Parcours'
    fichiers = []
    n = len(r['files'])
    for k, p in enumerate(r['files'], 1):
        nom = base + (f' - troncon {k:02d} sur {n}' if n > 1 else '') + '.simvelo'
        fichiers.append(dict(nom=nom, disque=os.path.basename(p), octets=os.path.getsize(p)))
    if e.get('autorisation'):      # verrou : chaque tronçon reçoit sa licence signée (droits.py)
        import base64, hashlib
        import comptes as K, droits
        from ConvertisseurGPX import route_km
        compte = K.lire(e['compte'])
        for k, f in enumerate(fichiers, 1):
            p = os.path.join(d, f['disque'])
            with open(p, 'rb') as fh:
                data = fh.read()
            if data[:8] != b'SIMVELO3':
                code, rep = droits.signer(compte, e['autorisation'], k, hashlib.sha256(data).hexdigest(), _km_pack(data, route_km))
                if 'licence' not in rep:
                    raise RuntimeError(rep.get('erreur') or code)
                with open(p + '.tmp', 'wb') as fh:
                    fh.write(base64.b64decode(rep['licence']) + data)
                os.replace(p + '.tmp', p)
            f['octets'] = os.path.getsize(p)

    if e.get('synchro'):   # compte connecté : le parcours rejoint sa bibliothèque (tous ses appareils)
        try:
            import synchro
            for f in fichiers:
                f['h'] = synchro.ajouter_fichier(e['synchro'], os.path.join(d, f['disque']), f['nom'])
        except Exception:
            log('synchro impossible', job, traceback.format_exc())
    e.update(etat='fini', avancement=1.0, texte='Terminé', fichiers=fichiers,
             km=round(r['km'], 1), dplus=round(r['dplus']), alerte=bool(r.get('warn')))
    C.ecrire_etat(job, e)


def rendre(job, e):
    """Conversion ratée : les imports sont rendus au compte (une seule fois)."""
    if e.get('autorisation'):
        try:
            import droits
            n = droits.rendre(e['autorisation'])
            if n:
                e['rendu'] = True
                log('imports rendus', job, 'compte', e['compte'], n)
        except Exception:
            log('rendu impossible', job, traceback.format_exc())


def prevenir():
    try:   # inscrits d'une course : confirmation, rappels, changement d'horaire, annulation (1.21.0)
        import rappels
        n = rappels.entretien()
        if n:
            log('courses : messages aux inscrits', n)
    except Exception:
        log('rappels', traceback.format_exc())


def prevenir_pendant_conversion():
    """Une conversion peut occuper ce travailleur 50 min : les rappels « une heure avant » partent quand même à l'heure."""
    while True:
        time.sleep(60)
        prevenir()


def main():
    os.makedirs(C.TRAVAUX, exist_ok=True)
    os.makedirs(C.CACHE, exist_ok=True)
    t0 = time.time()
    repere = os.path.join(C.DONNEES, 'dernier-nettoyage')
    try:
        dernier = os.path.getmtime(repere)
    except OSError:
        dernier = 0
    if t0 - dernier > NETTOYAGE_TOUTES:
        open(repere, 'w').close()
        nettoyer()
        try:
            import stats
            stats.nettoyer()
        except Exception:
            log('nettoyage des statistiques', traceback.format_exc())
        try:
            import comptes as K
            K.nettoyer()
        except Exception:
            log('nettoyage des comptes', traceback.format_exc())
    try:   # courses en ligne : clôture des courses finies (classement définitif, points)
        import courses
        courses.entretien()
    except Exception:
        log('courses', traceback.format_exc())
    try:   # courses longue distance finies : tronçons prêtés effacés
        import raid
        raid.entretien()
    except Exception:
        log('raid', traceback.format_exc())
    prevenir()
    try:   # invitations de groupe expirées (parcours prêtés 24 h)
        import partage
        partage.entretien()
    except Exception:
        log('partage', traceback.format_exc())
    try:   # partages entre amis expirés (prêts 30 jours / dons)
        import amis
        amis.entretien()
    except Exception:
        log('amis', traceback.format_exc())
    # Rien en attente : on s'arrête tout de suite (c'est le cas presque à chaque minute)
    if not any(e['etat'] in ('attente', 'encours') for _, e in C.tous_les_travaux()):
        return
    threading.Thread(target=prevenir_pendant_conversion, daemon=True).start()
    while time.time() - t0 < DUREE_MAX:
        travaux = C.tous_les_travaux()
        # Un travail « en cours » ici veut dire que le passage précédent a été coupé (on tient le verrou).
        for job, e in travaux:
            if e['etat'] == 'encours':
                if e.get('essais', 0) >= C.ESSAIS_MAX:
                    e.update(etat='erreur', erreur='conversion trop longue pour le serveur')
                    rendre(job, e)
                else:
                    e['etat'] = 'attente'
                C.ecrire_etat(job, e)
        suivant = next(((j, e) for j, e in C.tous_les_travaux() if e['etat'] == 'attente'), None)
        if not suivant:
            return
        job, e = suivant
        log('début', job, e.get('nom'), e.get('km'), 'km')
        try:
            convertir(job, e)
            log('fini', job)
        except Exception as ex:
            log('erreur', job, traceback.format_exc())
            e.update(etat='erreur', erreur=str(ex)[:300] or ex.__class__.__name__)
            rendre(job, e)
            C.ecrire_etat(job, e)


if __name__ == '__main__':
    main()
