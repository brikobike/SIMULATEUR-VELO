# Convertisseur GPX -> pack de parcours (.simvelo) pour le Simulateur vélo.
# Fenêtre : python ConvertisseurGPX.py   |   Ligne de commande : python ConvertisseurGPX.py --cli parcours.gpx [sortie.simvelo]
import locale, os, queue, re, shutil, subprocess, sys, threading, time, traceback, webbrowser

from simvelo import VERSION
from simvelo.gpxread import read_track
from simvelo.builder import Builder
from simvelo.net import Net, Cancelled, default_cache_dir
from simvelo.packcrypt import encrypt_pack, decrypt_pack
from simvelo import compte, licence as L

PACK_FORMAT = 2   # 2 = pack chiffré (SIMVELO2) ; 1 = ancien format lisible (retour en arrière)

SIM_URL = 'https://brikobike.github.io/SIMULATEUR-VELO/'

T = {
    'fr': dict(title='BRIKO-RIDE ULTRA – Convertisseur GPX', drop='Glissez un fichier GPX ici\nou cliquez pour le choisir',
               choose='Choisir un fichier GPX…', out='Pack enregistré dans :', change='Changer…', photo='Photo aérienne détaillée près de la route (fichier plus gros)',
               go='Créer le pack', cancel='Annuler', open_folder='Ouvrir le dossier', open_sim='Ouvrir le simulateur',
               clear='Vider le cache', ready='Prêt.', done='Terminé ! {km:.0f} km, {dplus:.0f} m D+, {mb:.1f} Mo. Dans le simulateur : menu « Charger un autre parcours ».',
               cancelled='Annulé.', error='Erreur : ', working='Création du pack en cours (laissez la fenêtre ouverte)…',
               read='Parcours « {name} » : {km:.1f} km, {n} points.{st}', cache_cleared='Cache vidé ({mb:.0f} Mo libérés).',
               lang='Langue', elapsed='Durée : {m} min {s} s', key='Clé MapTiler ou Mapbox (facultatif, photo hors Europe/USA) :', stages=' Il sera découpé en {n} tronçons d\'environ 50 km, enchaînés automatiquement en roulant.', gpxfiles='Fichiers GPS', allfiles='Tous les fichiers', warn=' ⚠ Photo détaillée incomplète (serveur lent) : relancez plus tard pour compléter.'),
    'en': dict(title='BRIKO-RIDE ULTRA – GPX converter', drop='Drop a GPX file here\nor click to choose one',
               choose='Choose a GPX file…', out='Pack saved to:', change='Change…', photo='Detailed aerial photo near the road (bigger file)',
               go='Create pack', cancel='Cancel', open_folder='Open folder', open_sim='Open the simulator',
               clear='Clear cache', ready='Ready.', done='Done! {km:.0f} km, {dplus:.0f} m climbing, {mb:.1f} MB. In the simulator: "Load another route".',
               cancelled='Cancelled.', error='Error: ', working='Creating the pack (keep this window open)…',
               read='Route "{name}": {km:.1f} km, {n} points.{st}', cache_cleared='Cache cleared ({mb:.0f} MB freed).',
               lang='Language', elapsed='Time: {m} min {s} s', key='MapTiler or Mapbox key (optional, imagery outside Europe/USA):', stages=' It will be split into {n} legs of about 50 km, chained automatically while riding.', gpxfiles='GPS files', allfiles='All files', warn=' ⚠ Detailed imagery incomplete (slow server): run again later to complete it.'),
    'de': dict(title='BRIKO-RIDE ULTRA – GPX-Konverter', drop='GPX-Datei hierher ziehen\noder klicken zum Auswählen',
               choose='GPX-Datei wählen…', out='Paket gespeichert in:', change='Ändern…', photo='Detailliertes Luftbild an der Strecke (größere Datei)',
               go='Paket erstellen', cancel='Abbrechen', open_folder='Ordner öffnen', open_sim='Simulator öffnen',
               clear='Cache leeren', ready='Bereit.', done='Fertig! {km:.0f} km, {dplus:.0f} Hm, {mb:.1f} MB. Im Simulator: „Andere Strecke laden“.',
               cancelled='Abgebrochen.', error='Fehler: ', working='Paket wird erstellt (Fenster offen lassen)…',
               read='Strecke „{name}“: {km:.1f} km, {n} Punkte.{st}', cache_cleared='Cache geleert ({mb:.0f} MB frei).',
               lang='Sprache', elapsed='Dauer: {m} min {s} s', key='MapTiler- oder Mapbox-Schlüssel (optional, Luftbild außerhalb Europas/USA):', stages=' Sie wird in {n} Abschnitte von etwa 50 km geteilt, die beim Fahren automatisch aufeinander folgen.', gpxfiles='GPS-Dateien', allfiles='Alle Dateien', warn=' ⚠ Detailfoto unvollständig (Server langsam): später erneut starten.'),
    'it': dict(title='BRIKO-RIDE ULTRA – Convertitore GPX', drop='Trascina qui un file GPX\no clicca per sceglierlo',
               choose='Scegli un file GPX…', out='Pacchetto salvato in:', change='Cambia…', photo='Foto aerea dettagliata lungo la strada (file più grande)',
               go='Crea il pacchetto', cancel='Annulla', open_folder='Apri la cartella', open_sim='Apri il simulatore',
               clear='Svuota la cache', ready='Pronto.', done='Fatto! {km:.0f} km, {dplus:.0f} m D+, {mb:.1f} MB. Nel simulatore: «Carica un altro percorso».',
               cancelled='Annullato.', error='Errore: ', working='Creazione del pacchetto (lascia aperta la finestra)…',
               read='Percorso «{name}»: {km:.1f} km, {n} punti.{st}', cache_cleared='Cache svuotata ({mb:.0f} MB liberati).',
               lang='Lingua', elapsed='Durata: {m} min {s} s', key='Chiave MapTiler o Mapbox (facoltativa, foto fuori Europa/USA):', stages=' Sarà diviso in {n} tratti di circa 50 km, concatenati automaticamente mentre pedali.', gpxfiles='File GPS', allfiles='Tutti i file', warn=' ⚠ Foto dettagliata incompleta (server lento): riprova più tardi.'),
    'es': dict(title='BRIKO-RIDE ULTRA – Conversor GPX', drop='Arrastra aquí un archivo GPX\no haz clic para elegirlo',
               choose='Elegir un archivo GPX…', out='Paquete guardado en:', change='Cambiar…', photo='Foto aérea detallada junto a la carretera (archivo más grande)',
               go='Crear el paquete', cancel='Cancelar', open_folder='Abrir la carpeta', open_sim='Abrir el simulador',
               clear='Vaciar la caché', ready='Listo.', done='¡Hecho! {km:.0f} km, {dplus:.0f} m de desnivel, {mb:.1f} MB. En el simulador: «Cargar otro recorrido».',
               cancelled='Cancelado.', error='Error: ', working='Creando el paquete (deja la ventana abierta)…',
               read='Recorrido «{name}»: {km:.1f} km, {n} puntos.{st}', cache_cleared='Caché vaciada ({mb:.0f} MB liberados).',
               lang='Idioma', elapsed='Duración: {m} min {s} s', key='Clave MapTiler o Mapbox (opcional, foto fuera de Europa/EE. UU.):', stages=' Se dividirá en {n} tramos de unos 50 km, encadenados automáticamente mientras pedaleas.', gpxfiles='Archivos GPS', allfiles='Todos los archivos', warn=' ⚠ Foto detallada incompleta (servidor lento): vuelve a intentarlo más tarde.'),
}
ACC = {
    'fr': dict(part='Partie du parcours : du km', part_to='au km', part_all='vide = tout le parcours ({km:.1f} km)', part_err='Kilomètres invalides : ', upd_new='Nouvelle version {v} disponible.', upd_btn='Mettre à jour', upd_run='Mise à jour en cours… le convertisseur va se fermer puis se rouvrir.', sent_msg='  ✓ Envoyé dans l\'appli : {n} fichier(s).', acc_off='Compte BRIKO-RIDE : non connecté (les parcours restent sur ce PC)', acc_on='Compte BRIKO-RIDE : {email}',
               login='Se connecter…', logout='Se déconnecter', send='Envoyer les parcours dans l\'appli (Mes parcours, sur tous vos appareils)',
               ask_email='Adresse e-mail de votre compte BRIKO-RIDE (la même que dans l\'appli) :', ask_code='Code à 6 chiffres reçu par e-mail à {email} :',
               login_err='Connexion impossible : '),
    'en': dict(part='Part of the route: from km', part_to='to km', part_all='empty = whole route ({km:.1f} km)', part_err='Invalid kilometres: ', upd_new='New version {v} available.', upd_btn='Update', upd_run='Updating… the converter will close and reopen.', sent_msg='  ✓ Sent to the app: {n} file(s).', acc_off='BRIKO-RIDE account: not signed in (routes stay on this PC)', acc_on='BRIKO-RIDE account: {email}',
               login='Sign in…', logout='Sign out', send='Send routes to the app (My routes, on all your devices)',
               ask_email='E-mail address of your BRIKO-RIDE account (same as in the app):', ask_code='6-digit code sent to {email}:',
               login_err='Sign-in failed: '),
    'de': dict(part='Teil der Strecke: von km', part_to='bis km', part_all='leer = ganze Strecke ({km:.1f} km)', part_err='Ungültige Kilometer: ', upd_new='Neue Version {v} verfügbar.', upd_btn='Aktualisieren', upd_run='Aktualisierung… der Konverter wird geschlossen und wieder geöffnet.', sent_msg='  ✓ An die App gesendet: {n} Datei(en).', acc_off='BRIKO-RIDE-Konto: nicht angemeldet (Strecken bleiben auf diesem PC)', acc_on='BRIKO-RIDE-Konto: {email}',
               login='Anmelden…', logout='Abmelden', send='Strecken an die App senden (Meine Strecken, auf allen Geräten)',
               ask_email='E-Mail-Adresse Ihres BRIKO-RIDE-Kontos (wie in der App):', ask_code='6-stelliger Code, gesendet an {email}:',
               login_err='Anmeldung fehlgeschlagen: '),
    'it': dict(part='Parte del percorso: dal km', part_to='al km', part_all='vuoto = tutto il percorso ({km:.1f} km)', part_err='Chilometri non validi: ', upd_new='Nuova versione {v} disponibile.', upd_btn='Aggiorna', upd_run='Aggiornamento… il convertitore si chiuderà e si riaprirà.', sent_msg='  ✓ Inviato all\'app: {n} file.', acc_off='Account BRIKO-RIDE: non connesso (i percorsi restano su questo PC)', acc_on='Account BRIKO-RIDE: {email}',
               login='Accedi…', logout='Esci', send='Invia i percorsi all\'app (I miei percorsi, su tutti i dispositivi)',
               ask_email='Indirizzo e-mail del tuo account BRIKO-RIDE (lo stesso dell\'app):', ask_code='Codice a 6 cifre inviato a {email}:',
               login_err='Accesso non riuscito: '),
    'es': dict(part='Parte del recorrido: del km', part_to='al km', part_all='vacío = todo el recorrido ({km:.1f} km)', part_err='Kilómetros no válidos: ', upd_new='Nueva versión {v} disponible.', upd_btn='Actualizar', upd_run='Actualizando… el conversor se cerrará y se volverá a abrir.', sent_msg='  ✓ Enviado a la app: {n} archivo(s).', acc_off='Cuenta BRIKO-RIDE: sin conectar (los recorridos se quedan en este PC)', acc_on='Cuenta BRIKO-RIDE: {email}',
               login='Conectarse…', logout='Desconectarse', send='Enviar los recorridos a la app (Mis recorridos, en todos tus dispositivos)',
               ask_email='Correo de tu cuenta BRIKO-RIDE (el mismo que en la app):', ask_code='Código de 6 cifras enviado a {email}:',
               login_err='No se pudo conectar: '),
}
for _k in ACC:
    T[_k].update(ACC[_k])

# Verrou de la conversion (1.16) : compte, code testeur, imports restants
DROIT = {
    'fr': {'acc_need': 'connectez-vous pour convertir', 'r_admin': 'conversions illimitées', 'r_testeur': 'testeur, {n} import(s) restant(s){d}', 'r_testeur_inf': 'testeur, conversions illimitées{d}', 'r_imports': '{n} import(s) disponible(s)', 'r_aucun': 'code testeur nécessaire pour convertir', 'r_epuise': "plus d'import sur votre code testeur", 'r_libre': 'conversion libre', 'until': " jusqu'au {d}", 'tcode': 'Code testeur…', 'ask_tcode': 'Code testeur reçu de BRIKO-RIDE :', 'tcode_ok': 'Code accepté : vous pouvez convertir.', 'tcode_err': 'Code refusé : ', 'need': 'Pour convertir un parcours, connectez-vous à votre compte BRIKO-RIDE puis saisissez votre code testeur.'},
    'en': {'acc_need': 'sign in to convert', 'r_admin': 'unlimited conversions', 'r_testeur': 'tester, {n} import(s) left{d}', 'r_testeur_inf': 'tester, unlimited conversions{d}', 'r_imports': '{n} import(s) available', 'r_aucun': 'tester code needed to convert', 'r_epuise': 'no imports left on your tester code', 'r_libre': 'free conversion', 'until': ' until {d}', 'tcode': 'Tester code…', 'ask_tcode': 'Tester code received from BRIKO-RIDE:', 'tcode_ok': 'Code accepted: you can convert.', 'tcode_err': 'Code refused: ', 'need': 'To convert a route, sign in to your BRIKO-RIDE account, then enter your tester code.'},
    'de': {'acc_need': 'zum Umwandeln anmelden', 'r_admin': 'unbegrenzte Umwandlungen', 'r_testeur': 'Tester, noch {n} Import(e){d}', 'r_testeur_inf': 'Tester, unbegrenzte Umwandlungen{d}', 'r_imports': '{n} Import(e) verfügbar', 'r_aucun': 'Tester-Code zum Umwandeln nötig', 'r_epuise': 'keine Importe mehr auf Ihrem Tester-Code', 'r_libre': 'freie Umwandlung', 'until': ' bis {d}', 'tcode': 'Tester-Code…', 'ask_tcode': 'Tester-Code von BRIKO-RIDE:', 'tcode_ok': 'Code angenommen: Sie können umwandeln.', 'tcode_err': 'Code abgelehnt: ', 'need': 'Um eine Strecke umzuwandeln, melden Sie sich bei Ihrem BRIKO-RIDE-Konto an und geben Sie Ihren Tester-Code ein.'},
    'it': {'acc_need': 'accedi per convertire', 'r_admin': 'conversioni illimitate', 'r_testeur': 'tester, {n} importazioni rimaste{d}', 'r_testeur_inf': 'tester, conversioni illimitate{d}', 'r_imports': '{n} importazioni disponibili', 'r_aucun': 'codice tester necessario per convertire', 'r_epuise': 'nessuna importazione rimasta sul codice tester', 'r_libre': 'conversione libera', 'until': ' fino al {d}', 'tcode': 'Codice tester…', 'ask_tcode': 'Codice tester ricevuto da BRIKO-RIDE:', 'tcode_ok': 'Codice accettato: puoi convertire.', 'tcode_err': 'Codice rifiutato: ', 'need': 'Per convertire un percorso, accedi al tuo account BRIKO-RIDE e inserisci il codice tester.'},
    'es': {'acc_need': 'inicia sesión para convertir', 'r_admin': 'conversiones ilimitadas', 'r_testeur': 'tester, quedan {n} importaciones{d}', 'r_testeur_inf': 'tester, conversiones ilimitadas{d}', 'r_imports': '{n} importaciones disponibles', 'r_aucun': 'se necesita un código de tester para convertir', 'r_epuise': 'no quedan importaciones en tu código de tester', 'r_libre': 'conversión libre', 'until': ' hasta el {d}', 'tcode': 'Código de tester…', 'ask_tcode': 'Código de tester recibido de BRIKO-RIDE:', 'tcode_ok': 'Código aceptado: ya puedes convertir.', 'tcode_err': 'Código rechazado: ', 'need': 'Para convertir un recorrido, inicia sesión en tu cuenta BRIKO-RIDE e introduce tu código de tester.'},
}
for _k in DROIT:
    T[_k].update(DROIT[_k])

MAC = sys.platform == 'darwin'
if MAC:
    MAJ_MAC = {
        'fr': "Téléchargement ouvert dans le navigateur : fermez le convertisseur, ouvrez le fichier .dmg puis glissez le convertisseur dans Applications (Remplacer).",
        'en': 'Download opened in your browser: quit the converter, open the .dmg file, then drag the converter into Applications (Replace).',
        'de': 'Download im Browser geöffnet: Konverter beenden, .dmg-Datei öffnen und den Konverter in „Programme“ ziehen (Ersetzen).',
        'it': 'Download aperto nel browser: chiudi il convertitore, apri il file .dmg e trascina il convertitore in Applicazioni (Sostituisci).',
        'es': 'Descarga abierta en el navegador: cierra el conversor, abre el archivo .dmg y arrastra el conversor a Aplicaciones (Reemplazar).',
    }
    for _k in T:
        T[_k]['upd_run'] = MAJ_MAC[_k]
        T[_k]['acc_off'] = re.sub(r'\bPC\b', 'Mac', T[_k]['acc_off'])

LANGS = [('fr', 'Français'), ('en', 'English'), ('de', 'Deutsch'), ('it', 'Italiano'), ('es', 'Español')]


def guess_lang():
    try:
        code = (locale.getlocale()[0] or '') + ' ' + (os.environ.get('LANG') or '')
        if sys.platform == 'win32':
            import ctypes
            code = locale.windows_locale.get(ctypes.windll.kernel32.GetUserDefaultUILanguage(), code)
        elif MAC:       # lancée depuis le Finder, l'appli n'a pas de variable LANG
            r = subprocess.run(['/usr/bin/defaults', 'read', '-g', 'AppleLanguages'], capture_output=True, text=True, timeout=5)
            m = re.search(r'[a-z]{2,3}(?:-\w+)*', r.stdout)
            code = m.group(0) if m else code
        code = code.lower()
        for k, _ in LANGS:
            if code.startswith(k) or code.startswith(dict(fr='french', en='english', de='german', it='italian', es='spanish')[k]):
                return k
    except Exception:
        pass
    return 'fr'


def route_km(pts):
    import math
    d = 0
    for a, b in zip(pts, pts[1:]):
        kx = math.cos(math.radians(a[0])) * 111320
        d += math.hypot((b[1] - a[1]) * kx, (b[0] - a[0]) * 110540)
    return d / 1000


def config_path():
    return os.path.join(os.path.dirname(default_cache_dir()), 'reglages.json')


def load_config():
    try:
        import json
        return json.load(open(config_path(), encoding='utf-8'))
    except Exception:
        return {}


def save_config(c):
    import json
    os.makedirs(os.path.dirname(config_path()), exist_ok=True)
    json.dump(c, open(config_path(), 'w', encoding='utf-8'))


def default_out(gpx):
    return os.path.splitext(gpx)[0] + '.simvelo'


STAGE_MAX_KM = 250   # au-delà, découpage en étapes
STAGE_KM = 200


def split_stages(pts):
    """Découpe un long tracé en étapes de longueur à peu près égale (~200 km)."""
    import math
    total = route_km(pts)
    if total <= STAGE_MAX_KM:
        return [pts]
    n = math.ceil(total / STAGE_KM)
    target = total / n
    stages, cur, d = [], [pts[0]], 0.0
    for a, b in zip(pts, pts[1:]):
        kx = math.cos(math.radians(a[0])) * 111320
        d += math.hypot((b[1] - a[1]) * kx, (b[0] - a[0]) * 110540) / 1000
        cur.append(b)
        if d >= target and len(stages) < n - 1:
            stages.append(cur); cur = [b]; d = 0.0
    if len(cur) >= 2:
        stages.append(cur)
    elif stages:
        stages[-1].append(cur[-1])
    return stages


def billing_units(pts):
    """Nombre d'imports facturés : un par tranche d'environ 200 km (inchangé, indépendant des tronçons)."""
    return len(split_stages(pts))


LEG_MAX_KM = 60      # au-delà, découpage en tronçons enchaînés par le simulateur (≥ 10.21)
LEG_KM = 50
LEG_OVERLAP_KM = 1.0


def split_legs(pts):
    """Découpe en tronçons d'environ 50 km. Renvoie [(points, km0, nb_points_avant_recouvrement)].
    Le tronçon n se prolonge d'environ 1 km après le point de coupure ; le tronçon n+1 commence
    exactement à ce point (champ « serie » de FORMAT-PACK.md)."""
    import math
    total = route_km(pts)
    if total <= LEG_MAX_KM:
        return [(pts, 0.0, len(pts))]
    n = math.ceil(total / LEG_KM)
    target = total / n
    cum = [0.0]
    for a, b in zip(pts, pts[1:]):
        kx = math.cos(math.radians(a[0])) * 111320
        cum.append(cum[-1] + math.hypot((b[1] - a[1]) * kx, (b[0] - a[0]) * 110540) / 1000)
    cuts, k = [0], 1
    for i, c in enumerate(cum):
        if k < n and c >= k * target and i > cuts[-1] and i < len(pts) - 1:
            cuts.append(i); k += 1
    cuts.append(len(pts) - 1)
    legs = []
    for a, b in zip(cuts, cuts[1:]):
        e = b
        if b < len(pts) - 1:
            while e < len(pts) - 1 and cum[e] - cum[b] < LEG_OVERLAP_KM:
                e += 1
        legs.append((pts[a:e + 1], cum[a], b - a + 1))
    return legs


def leg_done(path, sid, k, n):
    """Tronçon déjà fabriqué par une conversion précédente du même GPX (reprise après arrêt) ?"""
    import json, struct
    try:
        with open(path, 'rb') as f:
            b = f.read()
        b = L.sans_licence(b)
        if b[:8] == b'SIMVELO2':
            b = decrypt_pack(b)
        hl = struct.unpack('<I', b[8:12])[0]
        h = json.loads(b[12:12 + hl])
        se = h.get('serie') or {}
        return se.get('id') == sid and se.get('n') == k and se.get('total') == n, h
    except Exception:
        return False, None


def cut_km(pts, km_from=None, km_to=None):
    """Garde seulement la partie du tracé entre deux km (bornes interpolées entre deux points)."""
    import math
    total = route_km(pts)
    a = max(0.0, float(km_from or 0)); b = min(total, float(km_to)) if km_to not in (None, '') else total
    if a <= 0 and b >= total:
        return pts
    if b - a < 0.5:
        raise ValueError(f'Partie trop courte : du km {a:g} au km {b:g} (le parcours fait {total:.1f} km).')
    out, d = [], 0.0

    def lerp(p, q, f):
        return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f] + ([p[2] + (q[2] - p[2]) * f] if len(p) > 2 and len(q) > 2 and p[2] is not None and q[2] is not None else ([p[2]] if len(p) > 2 else []))
    for p, q in zip(pts, pts[1:]):
        kx = math.cos(math.radians(p[0])) * 111320
        l = math.hypot((q[1] - p[1]) * kx, (q[0] - p[0]) * 110540) / 1000
        d0, d1 = d, d + l
        if d1 >= a and d0 <= b and l > 0:
            if not out:
                out.append(lerp(p, q, max(0.0, (a - d0) / l)))
            if d1 <= b:
                out.append(list(q))
            else:
                out.append(lerp(p, q, (b - d0) / l)); break
        d = d1
    return out


def km_label(km_from, km_to):
    if km_from in (None, '') and km_to in (None, ''):
        return ''
    f = lambda v: f'{float(v):g}'
    return f'km {f(km_from or 0)}-{f(km_to) if km_to not in (None, "") else "fin"}'


def file_id(path):
    import hashlib
    with open(path, 'rb') as f:
        return hashlib.sha1(f.read()).hexdigest()[:12]


def stage_out(out, k, n):
    if n == 1:
        return out
    base = out[:-8] if out.lower().endswith('.simvelo') else out
    w = max(2, len(str(n)))
    return f'{base} - troncon {k:0{w}d} sur {n}.simvelo'


def write_file(o, data):
    tmp = o + '.part'
    with open(tmp, 'wb') as f:
        f.write(data)
    for t in range(10):   # sous Windows, un fichier ouvert (antivirus, aperçu) refuse d'être remplacé un instant
        try:
            os.replace(tmp, o); break
        except PermissionError:
            if t == 9: raise PermissionError(f'Impossible d\'écrire {o} : fermez le programme qui l\'utilise puis relancez.')
            time.sleep(1)


def sign_file(o, licence, k, km):
    """Ajoute (ou renouvelle) la licence d'un tronçon déjà fabriqué."""
    with open(o, 'rb') as f:
        data = f.read()
    if data[:8] == L.ENTETE or data[:8] != b'SIMVELO2':
        return
    new = licence.signer(data, k, km)
    if new != data:
        write_file(o, new)


def convert(gpx, out, progress, log, cancel=None, ortho=True, photo_key=None, fmt=None, on_file=None, km_from=None, km_to=None, licence=None):
    name, pts = read_track(gpx)
    lab = km_label(km_from, km_to)
    if lab:
        full = route_km(pts)
        pts = cut_km(pts, km_from, km_to)
        name = f'{name} ({lab})'
        log(f'Partie choisie : {lab} sur {full:.1f} km, soit {route_km(pts):.1f} km')
    legs = split_legs(pts)
    n = len(legs)
    total_km = route_km(pts)
    if n > 1:
        log(f'Parcours de {total_km:.0f} km : découpé en {n} tronçons d\'environ {total_km / n:.0f} km, enchaînés en roulant')
    sid = file_id(gpx)
    if lab:
        import hashlib
        sid = hashlib.sha1((sid + lab).encode()).hexdigest()[:12]
    if licence:
        licence.ouvrir(sid, name, total_km)     # refuse tout de suite si le compte n'a pas le droit de convertir
    net = Net(cancel=cancel, log=log)
    tot = dict(km=0.0, dplus=0.0, mb=0.0, name=name, n=len(pts), files=[], imports=billing_units(pts), stages=n, warn=False)
    try:
        convert_legs(legs, n, name, sid, total_km, out, net, tot, progress, log, ortho, photo_key, fmt, on_file, licence)
    except Cancelled:
        raise
    except Exception as e:
        if n > 1 and tot['files']:
            d = len(tot['files'])
            raise RuntimeError(f'{e}\nLes tronçons 1 à {d} sont prêts et utilisables. Relancez la conversion du même fichier : '
                               f'elle reprendra au tronçon {d + 1}.') from e
        raise
    return tot


def convert_legs(legs, n, name, sid, total_km, out, net, tot, progress, log, ortho, photo_key, fmt, on_file=None, licence=None):
    warn = False
    for k, (sp, km0, nmain) in enumerate(legs, 1):
        sname = name if n == 1 else f'{name} - tronçon {k}/{n}'
        if n > 1:
            log(f'--- Tronçon {k}/{n} (km {km0:.1f} à {km0 + route_km(sp[:nmain]):.1f})')
        o = stage_out(out, k, n)
        if n > 1:
            done, h = leg_done(o, sid, k, n)
            if done:
                if licence:
                    sign_file(o, licence, k, route_km(sp))
                log(f'Tronçon {k}/{n} déjà prêt (conversion précédente) : on passe au suivant')
                part = route_km(sp[:nmain]) / max(1e-6, route_km(sp))
                tot['km'] += float(h.get('km') or 0) * part; tot['dplus'] += float(h.get('dplus') or 0) * part
                tot['mb'] += os.path.getsize(o) / 1e6; tot['files'].append(o)
                progress(k / n, f'Tronçon {k}/{n} déjà prêt')
                if on_file: on_file(o)
                continue
        t_leg = time.time()
        prog = (lambda f, t='', k=k: progress(((k - 1) + f) / n, (f'Tronçon {k}/{n} - ' if n > 1 else '') + t))
        b = Builder(sname, sp, net=net, progress=prog, log=log, ortho=ortho, photo_key=photo_key)
        if n > 1:
            b.extra_header = dict(serie=dict(id=sid, n=k, total=n, km0=round(km0, 2), km_total=round(total_km, 1), nom=name))
        data = b.build()
        if (fmt or int(load_config().get('format', PACK_FORMAT))) >= 2:
            data = encrypt_pack(data)
        write_file(o, data)          # gardé même si la signature échoue (réseau) : relancer ne refait pas le tronçon
        if licence:
            sign_file(o, licence, k, route_km(sp))
        warn = warn or b.ortho_warn
        if n > 1:
            dt = time.time() - t_leg; left = n - k
            log(f'Tronçon {k}/{n} terminé en {dt / 60:.0f} min : {os.path.basename(o)} est déjà utilisable dans l\'appli.'
                + (f' Reste {left} tronçon(s), environ {dt * left / 3600:.1f} h si le serveur IGN garde ce rythme.' if left else ''))
        part = route_km(sp[:nmain]) / max(1e-6, route_km(sp))   # sans le km de recouvrement
        tot['km'] += b.km * part; tot['dplus'] += b.dplus * part; tot['mb'] += len(data) / 1e6; tot['files'].append(o)
        if on_file: on_file(o)
        tot['warn'] = warn


def cli(args):
    fmt = None
    if '--format' in args:
        i = args.index('--format'); fmt = int(args[i + 1]); args = args[:i] + args[i + 2:]
    km_from = km_to = None
    if '--km' in args:
        i = args.index('--km'); a, _, b = args[i + 1].partition('-'); km_from, km_to = (a or None), (b or None); args = args[:i] + args[i + 2:]
    envoi = '--envoyer' in args
    args = [a for a in args if a != '--envoyer']
    gpx = args[0]
    out = args[1] if len(args) > 1 else default_out(gpx)
    t0 = time.time()
    jeton = load_config().get('jeton')
    if envoi and not jeton:
        print('--envoyer : connectez-vous d\'abord au compte dans la fenêtre du convertisseur'); envoi = False
    env = compte.Envoyeur(jeton, lambda m: print(m, flush=True)) if envoi else None
    last = [0]

    def progress(f, txt=''):
        if time.time() - last[0] > 2 or f >= 0.99:
            last[0] = time.time()
            print(f'{f * 100:5.1f} %  {txt}', flush=True)
    with PasDeVeille() as v:
        if v.ok: print('Mise en veille automatique bloquée pendant la conversion', flush=True)
        r = convert(gpx, out, progress, lambda m: m and print(m, flush=True), photo_key=os.environ.get('SIMVELO_KEY') or load_config().get('key'), fmt=fmt,
                    on_file=env.ajouter if env else None, km_from=km_from, km_to=km_to, licence=L.Licence(jeton, lambda m: print(m, flush=True)))
    if env:
        ok, ko = env.finir(); print(f'Envoyé dans l\'appli : {len(ok)} fichier(s), échecs : {len(ko)}')
    print(T['fr']['done'].format(**r), f'({time.time() - t0:.0f} s)', '->', ', '.join(r['files']))


# ---------------------------------------------------------------------------------------------- fenêtre
def gui(initial=None):
    import tkinter as tk
    from tkinter import ttk, filedialog
    try:
        from tkinterdnd2 import TkinterDnD, DND_FILES
        root = TkinterDnD.Tk()
    except Exception:
        DND_FILES = None
        root = tk.Tk()
    lang = tk.StringVar(value=guess_lang())
    tr = lambda k: T[lang.get()][k]
    root.title(tr('title') + f'  v{VERSION}')
    root.geometry('760x720' if MAC else '700x690')
    root.minsize(580, 520)
    try:
        here = getattr(sys, '_MEIPASS', os.path.dirname(os.path.abspath(__file__)))
        root.iconbitmap(os.path.join(here, 'icone.ico'))
    except Exception:
        pass
    style = ttk.Style()
    try:
        style.theme_use('vista' if sys.platform == 'win32' else 'aqua' if MAC else 'clam')
    except Exception:
        pass
    police, police_fixe = ('Helvetica Neue', 'Menlo') if MAC else ('Segoe UI', 'Consolas')
    style.configure('Big.TButton', font=(police, 14 if MAC else 12, 'bold'), padding=8)

    st = dict(gpx=None, out=None, worker=None, cancel=None, t0=0, result=None)
    q = queue.Queue()

    top = ttk.Frame(root, padding=12); top.pack(fill='both', expand=True)
    bar = ttk.Frame(top); bar.pack(fill='x')
    upd = dict(v=None, url=None)
    updbtn = ttk.Button(bar); updlbl = ttk.Label(bar, foreground='#b00020')
    ttk.Label(bar, text='🌍').pack(side='left')
    langbox = ttk.Combobox(bar, state='readonly', width=10, values=[n for _, n in LANGS])
    langbox.current([k for k, _ in LANGS].index(lang.get()))
    langbox.pack(side='left', padx=4)
    drop = tk.Label(top, relief='groove', bd=2, bg='#eef4fb', fg='#1d3557', font=(police, 16 if MAC else 13), height=5, cursor='hand2')
    drop.pack(fill='x', pady=10)
    outrow = ttk.Frame(top); outrow.pack(fill='x')
    outlbl = ttk.Label(outrow); outlbl.pack(side='left')
    outbtn = ttk.Button(outrow); outbtn.pack(side='right')
    outpath = ttk.Label(top, foreground='#555', wraplength=600); outpath.pack(fill='x', pady=(2, 6))
    partrow = ttk.Frame(top); partrow.pack(fill='x', pady=(0, 6))
    partlbl = ttk.Label(partrow); partlbl.pack(side='left')
    kmfrom = tk.StringVar(); kmto = tk.StringVar()
    ttk.Entry(partrow, textvariable=kmfrom, width=7, justify='right').pack(side='left', padx=4)
    parttolbl = ttk.Label(partrow); parttolbl.pack(side='left')
    ttk.Entry(partrow, textvariable=kmto, width=7, justify='right').pack(side='left', padx=4)
    partall = ttk.Label(partrow, foreground='#555'); partall.pack(side='left', padx=6)
    photo = tk.BooleanVar(value=True)
    photochk = ttk.Checkbutton(top, variable=photo); photochk.pack(anchor='w')
    keyrow = ttk.Frame(top); keyrow.pack(fill='x', pady=(4, 0))
    keylbl = ttk.Label(keyrow); keylbl.pack(side='left')
    cfg = load_config()
    keyvar = tk.StringVar(value=cfg.get('key', ''))
    ttk.Entry(keyrow, textvariable=keyvar, width=28, show='•').pack(side='left', padx=6, fill='x', expand=True)
    accrow = ttk.Frame(top); accrow.pack(fill='x', pady=(6, 0))
    acclbl = ttk.Label(accrow); acclbl.pack(side='left')
    accbtn = ttk.Button(accrow); accbtn.pack(side='right')
    codebtn = ttk.Button(accrow)
    dr = dict(v=None)          # droit de convertir donné par le serveur (None : pas encore lu)
    sendvar = tk.BooleanVar(value=bool(cfg.get('envoyer', True)))
    sendchk = ttk.Checkbutton(top, variable=sendvar); sendchk.pack(anchor='w')
    btns = ttk.Frame(top); btns.pack(fill='x', pady=8)
    gobtn = ttk.Button(btns, style='Big.TButton'); gobtn.pack(side='left')
    cancelbtn = ttk.Button(btns); cancelbtn.pack(side='left', padx=8)
    pbar = ttk.Progressbar(top, maximum=1000); pbar.pack(fill='x', pady=4)
    status = ttk.Label(top, wraplength=600); status.pack(fill='x')
    bottom = ttk.Frame(top); bottom.pack(side='bottom', fill='x')
    logbox = tk.Text(top, height=5, font=(police_fixe, 11 if MAC else 9), fg='#444', bg='#fafafa', relief='flat'); logbox.pack(fill='both', expand=True, pady=6)
    openbtn = ttk.Button(bottom); openbtn.pack(side='left')
    simbtn = ttk.Button(bottom); simbtn.pack(side='left', padx=8)
    clearbtn = ttk.Button(bottom); clearbtn.pack(side='right')

    def log(m):
        if m: q.put(('log', m))

    def droit_txt():
        d = dr['v']
        if not d or not d.get('verrou'): return ''
        if not cfg.get('jeton'): return '\n' + tr('acc_need')
        k, u = d.get('droit'), ''
        if d.get('expire'): u = tr('until').format(d=time.strftime('%d/%m/%Y', time.localtime(d['expire'])))
        if k == 'testeur' and d.get('restant') is None: k = 'testeur_inf'
        return '\n' + tr('r_' + (k or 'aucun')).format(n=d.get('restant') or 0, d=u)

    def droit_check():
        jeton = cfg.get('jeton')

        def w():
            try: q.put(('droit', jeton, L.droit(jeton)))
            except L.DroitErreur: q.put(('droit', jeton, None))      # connexion expirée
            except Exception: pass                                      # serveur injoignable : vérifié au lancement
        threading.Thread(target=w, daemon=True).start()

    def refresh():
        root.title(tr('title') + f'  v{VERSION}')
        drop.config(text=(os.path.basename(st['gpx']) if st['gpx'] else tr('drop')))
        outlbl.config(text=tr('out')); outbtn.config(text=tr('change'))
        outpath.config(text=out_path() or '—')
        partlbl.config(text=tr('part')); parttolbl.config(text=tr('part_to'))
        partall.config(text=tr('part_all').format(km=st.get('km', 0)) if st['gpx'] else '')
        photochk.config(text=tr('photo')); keylbl.config(text=tr('key'))
        connected = bool(cfg.get('jeton'))
        acclbl.config(text=(tr('acc_on').format(email=cfg.get('email', '')) if connected else tr('acc_off')) + droit_txt())
        if connected and (dr['v'] or {}).get('verrou') and dr['v'].get('droit') in ('aucun', 'epuise', 'imports', 'testeur'):
            codebtn.config(text=tr('tcode'), state='disabled' if st['worker'] else 'normal')
            if not codebtn.winfo_ismapped(): codebtn.pack(side='right', padx=6)
        else:
            codebtn.pack_forget()
        accbtn.config(text=tr('logout') if connected else tr('login'), state='disabled' if st['worker'] else 'normal')
        sendchk.config(text=tr('send'), state='normal' if connected and not st['worker'] else 'disabled')
        gobtn.config(text=tr('go')); cancelbtn.config(text=tr('cancel'))
        openbtn.config(text=tr('open_folder')); simbtn.config(text=tr('open_sim')); clearbtn.config(text=tr('clear'))
        busy = st['worker'] is not None
        gobtn.config(state='disabled' if busy or not st['gpx'] else 'normal')
        cancelbtn.config(state='normal' if busy else 'disabled')
        outbtn.config(state='disabled' if busy else 'normal')
        clearbtn.config(state='disabled' if busy else 'normal')
        openbtn.config(state='normal' if st.get('last') and os.path.exists(st['last']) else 'disabled')

    def upd_show():
        if not upd['v']: return
        updlbl.config(text=tr('upd_new').format(v=upd['v'])); updbtn.config(text=tr('upd_btn'), state='disabled' if st['worker'] else 'normal')
        if not updbtn.winfo_ismapped():
            updbtn.pack(side='right'); updlbl.pack(side='right', padx=8)

    def upd_check():
        def w():
            try:
                from simvelo import maj
                r = maj.derniere(VERSION)
                if r: q.put(('upd', r))
            except Exception:
                pass   # pas de réseau ou GitHub injoignable : on réessaiera au prochain démarrage
        threading.Thread(target=w, daemon=True).start()

    def upd_go():
        if st['worker']: return
        updbtn.config(state='disabled'); status.config(text=tr('upd_run'))

        def w():
            try:
                from simvelo import maj
                if MAC:         # remplacement à la main : ouvrir le .dmg, glisser dans Applications
                    webbrowser.open(upd['url']); q.put(('maj_mac',)); return
                maj.installer(upd['url'], lambda f: q.put(('p', f, '')))
                q.put(('quit',))
            except Exception as e:
                q.put(('err', str(e)))
        st['worker'] = threading.Thread(target=w, daemon=True); st['worker'].start()
    updbtn.config(command=upd_go)

    def km_range():
        def num(v):
            v = v.strip().replace(',', '.')
            return float(v) if v else None
        a, b = num(kmfrom.get()), num(kmto.get())
        if a is not None and b is not None and b <= a:
            raise ValueError(f'{a:g} → {b:g}')
        return a, b

    def out_path():
        o = st['out']
        if not o or st.get('out_custom'): return o
        try:
            lab = km_label(*km_range())
        except ValueError:
            lab = ''
        return o[:-8] + f' ({lab}).simvelo' if lab else o
    for v in (kmfrom, kmto): v.trace_add('write', lambda *_: refresh())

    def set_lang(_=None):
        lang.set(LANGS[langbox.current()][0]); refresh(); upd_show()
    langbox.bind('<<ComboboxSelected>>', set_lang)

    def set_gpx(p):
        if st['worker'] or not p: return
        p = p.strip().strip('{}').strip('"')
        try:
            name, pts = read_track(p)
        except Exception as e:
            status.config(text=tr('error') + str(e)); return
        st['gpx'] = p; st['out'] = default_out(p); st['out_custom'] = False; st['km'] = route_km(pts)
        kmfrom.set(''); kmto.set('')
        ns = len(split_legs(pts))
        status.config(text=tr('read').format(name=name, km=route_km(pts), n=len(pts), st=tr('stages').format(n=ns) if ns > 1 else ''))
        pbar['value'] = 0
        refresh()

    def choose(_=None):
        p = filedialog.askopenfilename(filetypes=[(tr('gpxfiles'), '*.gpx *.tcx *.fit'), (tr('allfiles'), '*.*')])
        if p: set_gpx(os.path.normpath(p))
    drop.bind('<Button-1>', choose)
    if DND_FILES:
        drop.drop_target_register(DND_FILES)
        drop.dnd_bind('<<Drop>>', lambda e: set_gpx(root.tk.splitlist(e.data)[0]))

    def change_out():
        p = filedialog.asksaveasfilename(defaultextension='.simvelo', initialfile=os.path.basename(st['out'] or 'parcours.simvelo'),
                                         initialdir=os.path.dirname(st['out'] or os.path.expanduser('~')),
                                         filetypes=[('BRIKO-RIDE ULTRA', '*.simvelo')])
        if p: st['out'] = os.path.normpath(p); st['out_custom'] = True; refresh()
    outbtn.config(command=change_out)

    def go():
        try:
            kf, kt = km_range()
        except ValueError as e:
            status.config(text=tr('part_err') + str(e)); return
        out = out_path()
        st['cancel'] = threading.Event(); st['t0'] = time.time()
        cfg['key'] = keyvar.get().strip()
        try: save_config(cfg)
        except OSError: pass
        key = cfg['key']
        cfg['envoyer'] = sendvar.get()
        try: save_config(cfg)
        except OSError: pass
        logbox.delete('1.0', 'end'); status.config(text=tr('working'))
        env = compte.Envoyeur(cfg['jeton'], log) if cfg.get('jeton') and sendvar.get() else None

        def work():
            veille = PasDeVeille().__enter__()
            try:
                r = convert(st['gpx'], out, lambda f, t='': q.put(('p', f, t)), log, st['cancel'], photo.get(), key,
                            on_file=env.ajouter if env else None, km_from=kf, km_to=kt, licence=L.Licence(cfg.get('jeton'), log))
                if env:
                    q.put(('p', 1.0, '…'))
                    ok, ko = env.finir()
                    r['sent'] = len(ok); r['notsent'] = len(ko)
                q.put(('done', r))
            except Cancelled:
                q.put(('cancelled',))
            except Exception as e:
                if st['cancel'].is_set() and 'Cancelled' in traceback.format_exc():
                    q.put(('cancelled',)); return
                log(traceback.format_exc())
                if env: env.finir()   # les tronçons déjà finis partent quand même dans l'appli
                q.put(('err', str(e)))
            finally:
                veille.__exit__()
        st['worker'] = threading.Thread(target=work, daemon=True); st['worker'].start()
        refresh()

    def go_check():
        """Compte ou code manquant : on le demande tout de suite, puis la conversion part."""
        d = dr['v']
        if d and d.get('verrou'):
            if not cfg.get('jeton'):
                status.config(text=tr('need')); account()
                if not cfg.get('jeton'): return
            if (dr['v'] or {}).get('droit') in ('aucun', 'epuise'):
                status.config(text=tr('need')); tester_code()
                if (dr['v'] or {}).get('droit') in ('aucun', 'epuise'): return
        go()
    gobtn.config(command=go_check)

    def account():
        from tkinter import simpledialog, messagebox
        if cfg.get('jeton'):
            cfg.pop('jeton', None)
            try: save_config(cfg)
            except OSError: pass
            refresh(); droit_check(); return
        email = simpledialog.askstring(tr('title'), tr('ask_email'), initialvalue=cfg.get('email', ''), parent=root)
        if not email: return
        email = email.strip()
        try:
            compte.demander_code(email, lang.get())
            code = simpledialog.askstring(tr('title'), tr('ask_code').format(email=email), parent=root)
            if not code: return
            jeton, _ = compte.connexion(email, code.strip())
        except Exception as e:
            messagebox.showerror(tr('title'), tr('login_err') + str(e), parent=root); return
        cfg['jeton'] = jeton; cfg['email'] = email; cfg['envoyer'] = True; sendvar.set(True)
        try: save_config(cfg)
        except OSError: pass
        try: dr['v'] = L.droit(jeton)
        except Exception: pass
        refresh()
    accbtn.config(command=account)

    def tester_code():
        from tkinter import simpledialog, messagebox
        code = simpledialog.askstring(tr('title'), tr('ask_tcode'), parent=root)
        if not code or not code.strip(): return
        try:
            dr['v'] = L.activer_code(cfg.get('jeton'), code.strip())
        except Exception as e:
            messagebox.showerror(tr('title'), tr('tcode_err') + str(e), parent=root); return
        status.config(text=tr('tcode_ok')); refresh()
    codebtn.config(command=tester_code)
    cancelbtn.config(command=lambda: st['cancel'] and st['cancel'].set())

    def open_folder():
        p = st.get('last') or out_path()
        if sys.platform == 'win32':
            subprocess.Popen(['explorer', '/select,', p])
        elif MAC:
            subprocess.Popen(['/usr/bin/open', '-R', p] if os.path.exists(p) else ['/usr/bin/open', os.path.dirname(p)])
        else:
            webbrowser.open('file://' + os.path.dirname(p))
    openbtn.config(command=open_folder)
    simbtn.config(command=lambda: webbrowser.open(SIM_URL))

    def clear_cache():
        d = default_cache_dir(); tot = 0
        for r, _, fs in os.walk(d):
            for f in fs:
                try: tot += os.path.getsize(os.path.join(r, f))
                except OSError: pass
        shutil.rmtree(d, ignore_errors=True)
        status.config(text=tr('cache_cleared').format(mb=tot / 1e6))
    clearbtn.config(command=clear_cache)

    def poll():
        try:
            while True:
                m = q.get_nowait()
                if m[0] == 'p':
                    pbar['value'] = m[1] * 1000
                    el = int(time.time() - st['t0'])
                    status.config(text=f'{m[2]}   ({tr("elapsed").format(m=el // 60, s=el % 60)})')
                elif m[0] == 'log':
                    logbox.insert('end', m[1] + '\n'); logbox.see('end')
                elif m[0] == 'droit':
                    if m[1] == cfg.get('jeton'):
                        if m[1] and m[2] is None:
                            cfg.pop('jeton', None); droit_check()
                        else:
                            dr['v'] = m[2]
                        refresh()
                elif m[0] == 'upd':
                    upd['v'], upd['url'] = m[1]; upd_show()
                elif m[0] == 'maj_mac':
                    st['worker'] = None; refresh(); upd_show(); status.config(text=tr('upd_run'))
                elif m[0] == 'quit':
                    root.destroy(); return
                else:
                    st['worker'] = None
                    if m[0] == 'done':
                        st['last'] = m[1]['files'][0]
                        pbar['value'] = 1000
                        el = int(time.time() - st['t0'])
                        status.config(text=tr('done').format(**m[1]) + '  ' + tr('elapsed').format(m=el // 60, s=el % 60) + (tr('warn') if m[1].get('warn') else '') + (tr('sent_msg').format(n=m[1]['sent']) if m[1].get('sent') else ''))
                    elif m[0] == 'cancelled':
                        pbar['value'] = 0; status.config(text=tr('cancelled'))
                    else:
                        status.config(text=tr('error') + m[1])
                    refresh(); upd_show(); droit_check()
        except queue.Empty:
            pass
        root.after(150, poll)

    refresh()
    status.config(text=tr('ready'))
    if initial:
        set_gpx(initial)
    if MAC:     # GPX déposé sur l'icône, ou « Ouvrir avec » dans le Finder
        root.createcommand('::tk::mac::OpenDocument', lambda *f: f and set_gpx(f[0]))
    poll()
    droit_check()
    if getattr(sys, 'frozen', False) or os.environ.get('SIMVELO_MAJ_TEST'):
        upd_check()
    root.mainloop()


class PasDeVeille:
    """Pas de mise en veille automatique pendant une conversion (Windows et Mac). L'écran peut s'éteindre. À utiliser dans le fil
    qui convertit : Windows rattache la demande à ce fil. Fermer le capot ou choisir « Mettre en veille » endort quand même le PC."""

    @staticmethod
    def _windows(etat):
        import ctypes
        f = ctypes.windll.kernel32.SetThreadExecutionState
        f.argtypes, f.restype = [ctypes.c_uint32], ctypes.c_uint32
        return f(etat)

    def __enter__(self):
        self.p, self.ok = None, False
        try:
            if sys.platform == 'win32':
                self.ok = bool(self._windows(0x80000001))    # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
            elif MAC:
                self.p = subprocess.Popen(['/usr/bin/caffeinate', '-i', '-w', str(os.getpid())]); self.ok = True
        except (OSError, AttributeError):
            pass
        return self

    def __exit__(self, *_):
        try:
            if sys.platform == 'win32':
                self._windows(0x80000000)                    # ES_CONTINUOUS : comportement normal
            elif self.p:
                self.p.terminate()
        except (OSError, AttributeError):
            pass


def log_path():
    d = os.path.dirname(default_cache_dir())
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, 'journal.txt')


if __name__ == '__main__':
    # programme Windows sans console, ou appli Mac ouverte depuis le Finder
    if sys.stdout is None or sys.stderr is None or (MAC and getattr(sys, 'frozen', False) and '--cli' not in sys.argv):
        sys.stdout = sys.stderr = open(log_path(), 'w', encoding='utf-8', buffering=1)
    a = sys.argv[1:]
    if a and a[0] == '--cli':
        try:
            cli(a[1:])
        except Exception as e:       # sinon Windows affiche une fenêtre d'erreur qui bloque la commande
            traceback.print_exc()
            print('Erreur :', e, flush=True)
            sys.exit(1)
    else:
        gui(a[0] if a else None)
