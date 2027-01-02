# Convertisseur GPX -> pack de parcours (.simvelo) pour le Simulateur vélo.
# Fenêtre : python ConvertisseurGPX.py   |   Ligne de commande : python ConvertisseurGPX.py --cli parcours.gpx [sortie.simvelo]
import locale, os, queue, re, shutil, subprocess, sys, threading, time, traceback, webbrowser

from simvelo import VERSION
from simvelo.gpxread import read_track
from simvelo.builder import Builder
from simvelo.frontiere import relief_faux
from simvelo.sources import intersects, USA
from simvelo.net import Net, Cancelled, Injoignable, default_cache_dir
from simvelo.packcrypt import encrypt_pack, decrypt_pack
from simvelo import compte, lot, licence as L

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

# Plusieurs parcours à la suite (1.18)
LOT = {
    'fr': dict(drop='Glissez ici un ou plusieurs fichiers GPX, ou un dossier\nou cliquez pour les choisir', drop_more='Glissez d\'autres fichiers ici pour les ajouter à la liste', choose='Choisir des fichiers GPX…',
               c_nom='Parcours', c_km='km', c_etat='État', e_attente='En attente', e_encours='En cours : {p} %', e_fait='✓ Terminé', e_echec='✗ Échec : {e}',
               total='{n} parcours, {km:.0f} km', rm='Retirer', rm_all='Vider la liste', go_n='Créer les {n} packs', beside='à côté de chaque fichier GPX', out_n='Packs enregistrés dans :',
               pos='Parcours {i} sur {n} : {nom}', left='reste environ {t}', reading='Lecture des fichiers…', end='Terminé : {ok} parcours sur {n}.', end_ko=' {ko} en échec : la raison est dans la liste. Cliquez sur « Créer » pour les retenter.',
               stopped='Arrêté. {n} parcours en attente : cliquez sur « Créer » pour continuer.', resume='{n} parcours restent à convertir depuis la dernière fois : cliquez sur « Créer » pour continuer.', none='Aucun fichier GPX, TCX ou FIT trouvé.'),
    'en': dict(drop='Drop one or more GPX files here, or a folder\nor click to choose them', drop_more='Drop more files here to add them to the list', choose='Choose GPX files…',
               c_nom='Route', c_km='km', c_etat='Status', e_attente='Waiting', e_encours='In progress: {p}%', e_fait='✓ Done', e_echec='✗ Failed: {e}',
               total='{n} routes, {km:.0f} km', rm='Remove', rm_all='Clear list', go_n='Create {n} packs', beside='next to each GPX file', out_n='Packs saved in:',
               pos='Route {i} of {n}: {nom}', left='about {t} left', reading='Reading files…', end='Done: {ok} of {n} routes.', end_ko=' {ko} failed: see the reason in the list. Click “Create” to retry.',
               stopped='Stopped. {n} routes waiting: click “Create” to continue.', resume='{n} routes left to convert from last time: click “Create” to continue.', none='No GPX, TCX or FIT file found.'),
    'de': dict(drop='Eine oder mehrere GPX-Dateien oder einen Ordner hierher ziehen\noder klicken zum Auswählen', drop_more='Weitere Dateien hierher ziehen, um sie hinzuzufügen', choose='GPX-Dateien wählen…',
               c_nom='Strecke', c_km='km', c_etat='Status', e_attente='Wartet', e_encours='Läuft: {p} %', e_fait='✓ Fertig', e_echec='✗ Fehlgeschlagen: {e}',
               total='{n} Strecken, {km:.0f} km', rm='Entfernen', rm_all='Liste leeren', go_n='{n} Pakete erstellen', beside='neben jeder GPX-Datei', out_n='Pakete gespeichert in:',
               pos='Strecke {i} von {n}: {nom}', left='noch etwa {t}', reading='Dateien werden gelesen…', end='Fertig: {ok} von {n} Strecken.', end_ko=' {ko} fehlgeschlagen: Grund in der Liste. Zum Wiederholen „Erstellen“ klicken.',
               stopped='Angehalten. {n} Strecken warten: zum Fortsetzen „Erstellen“ klicken.', resume='{n} Strecken vom letzten Mal sind noch offen: zum Fortsetzen „Erstellen“ klicken.', none='Keine GPX-, TCX- oder FIT-Datei gefunden.'),
    'it': dict(drop='Trascina qui uno o più file GPX, o una cartella\no clicca per sceglierli', drop_more='Trascina qui altri file per aggiungerli alla lista', choose='Scegli i file GPX…',
               c_nom='Percorso', c_km='km', c_etat='Stato', e_attente='In attesa', e_encours='In corso: {p}%', e_fait='✓ Finito', e_echec='✗ Non riuscito: {e}',
               total='{n} percorsi, {km:.0f} km', rm='Rimuovi', rm_all='Svuota la lista', go_n='Crea i {n} pacchetti', beside='accanto a ogni file GPX', out_n='Pacchetti salvati in:',
               pos='Percorso {i} di {n}: {nom}', left='restano circa {t}', reading='Lettura dei file…', end='Finito: {ok} percorsi su {n}.', end_ko=' {ko} non riusciti: il motivo è nella lista. Clicca «Crea» per riprovare.',
               stopped='Fermato. {n} percorsi in attesa: clicca «Crea» per continuare.', resume='{n} percorsi ancora da convertire dall\'ultima volta: clicca «Crea» per continuare.', none='Nessun file GPX, TCX o FIT trovato.'),
    'es': dict(drop='Arrastra aquí uno o varios archivos GPX, o una carpeta\no haz clic para elegirlos', drop_more='Arrastra aquí más archivos para añadirlos a la lista', choose='Elegir archivos GPX…',
               c_nom='Recorrido', c_km='km', c_etat='Estado', e_attente='En espera', e_encours='En curso: {p} %', e_fait='✓ Terminado', e_echec='✗ Error: {e}',
               total='{n} recorridos, {km:.0f} km', rm='Quitar', rm_all='Vaciar la lista', go_n='Crear los {n} paquetes', beside='junto a cada archivo GPX', out_n='Paquetes guardados en:',
               pos='Recorrido {i} de {n}: {nom}', left='quedan unos {t}', reading='Leyendo los archivos…', end='Terminado: {ok} de {n} recorridos.', end_ko=' {ko} con error: el motivo está en la lista. Haz clic en «Crear» para reintentar.',
               stopped='Detenido. {n} recorridos en espera: haz clic en «Crear» para continuar.', resume='Quedan {n} recorridos por convertir de la última vez: haz clic en «Crear» para continuar.', none='No se encontró ningún archivo GPX, TCX o FIT.'),
}
for _k in LOT:
    T[_k].update(LOT[_k])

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


def _version(h):
    try: return tuple(int(x) for x in h['generator'].split()[-1].split('.')[:2])
    except Exception: return (0, 0)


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
        h['_dalles'] = 0                     # nombre de dalles de photo détaillée
        so = (h.get('sections') or {}).get('ortho')
        if so:
            p = so['offset']; h['_dalles'] = json.loads(b[p + 4:p + 4 + struct.unpack('<I', b[p:p + 4])[0]])['n']
        if _version(h) < (1, 21):               # relief faux juste après la frontière avant la 1.21 : à refaire
            P = [p[:2] for p in h['route']['pts']]
            if relief_faux([p[0] for p in P], [p[1] for p in P]): return False, None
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


REPRISE_PAUSE = 600    # panne d'un serveur ou d'Internet pendant un long parcours : le tronçon est retenté toutes les 10 min…
REPRISE_ESSAIS = 36    # … pendant 6 h au moins, avant d'arrêter la conversion


def convert_legs(legs, n, name, sid, total_km, out, net, tot, progress, log, ortho, photo_key, fmt, on_file=None, licence=None):
    a_refaire = []       # tronçons où il manque des photos, du relief ou la carte (serveur en panne) : refaits une fois à la fin

    def part(sp, nmain):                    # sans le km de recouvrement
        return route_km(sp[:nmain]) / max(1e-6, route_km(sp))

    def compte_leg(km, dplus, o, sp, nmain):
        f = part(sp, nmain)
        tot['km'] += km * f; tot['dplus'] += dplus * f; tot['mb'] += os.path.getsize(o) / 1e6; tot['files'].append(o)

    def fabriquer(k, sp, km0, etiquette):
        prog = (lambda f, t='': progress(((k - 1) + f) / n if etiquette != 'refait' else 1.0, (f'Tronçon {k}/{n} - ' if n > 1 else '') + t))
        b = Builder(name if n == 1 else f'{name} - tronçon {k}/{n}', sp, net=net, progress=prog, log=log, ortho=ortho, photo_key=photo_key)
        if n > 1:
            b.extra_header = dict(serie=dict(id=sid, n=k, total=n, km0=round(km0, 2), km_total=round(total_km, 1), nom=name))
        data = b.build()
        if (fmt or int(load_config().get('format', PACK_FORMAT))) >= 2:
            data = encrypt_pack(data)
        return b, data

    def leg(k, sp, km0, nmain):
        o = stage_out(out, k, n)
        if n > 1:
            done, h = leg_done(o, sid, k, n)
            if done:
                if licence:
                    sign_file(o, licence, k, route_km(sp))
                compte_leg(float(h.get('km') or 0), float(h.get('dplus') or 0), o, sp, nmain)
                progress(k / n, f'Tronçon {k}/{n} déjà prêt')
                if h.get('incomplet') or photos_perdues(h, sp, ortho):
                    log(f'Tronçon {k}/{n} déjà prêt mais incomplet (serveur en panne la dernière fois) : il sera refait à la fin')
                    a_refaire.append((k, sp, km0)); return
                log(f'Tronçon {k}/{n} déjà prêt (conversion précédente) : on passe au suivant')
                if on_file: on_file(o)
                return
        t_leg = time.time()
        b, data = fabriquer(k, sp, km0, '')
        write_file(o, data)          # gardé même si la signature échoue (réseau) : relancer ne refait pas le tronçon
        if licence:
            sign_file(o, licence, k, route_km(sp))
        if n > 1:
            dt = time.time() - t_leg; left = n - k
            log(f'Tronçon {k}/{n} terminé en {dt / 60:.0f} min : {os.path.basename(o)} est déjà utilisable dans l\'appli.'
                + (f' Reste {left} tronçon(s), environ {dt * left / 3600:.1f} h à ce rythme.' if left else ''))
        compte_leg(b.km, b.dplus, o, sp, nmain)
        if n > 1 and b.manque:
            log(f'Tronçon {k}/{n} : il manque des données, il sera refait à la fin.')
            a_refaire.append((k, sp, km0)); return
        tot['warn'] = tot['warn'] or b.ortho_warn
        if on_file: on_file(o)

    for k, (sp, km0, nmain) in enumerate(legs, 1):
        if n > 1:
            log(f'--- Tronçon {k}/{n} (km {km0:.1f} à {km0 + route_km(sp[:nmain]):.1f})')
        essai = 0
        while True:
            net.stop.clear()
            try:
                leg(k, sp, km0, nmain); break
            except (Injoignable, compte.CompteErreur) as e:
                essai += 1
                if n == 1 or essai > REPRISE_ESSAIS or isinstance(e, L.DroitErreur) or getattr(e, 'status', None) is not None:
                    raise
                log(f'{e}\nNouvel essai du tronçon {k} dans {REPRISE_PAUSE / 60:.0f} min, tout seul : rien à faire.')
                if net.cancel.wait(REPRISE_PAUSE):
                    raise Cancelled()

    for k, sp, km0 in a_refaire:
        o = stage_out(out, k, n)
        log(f'--- Tronçon {k}/{n} refait pour compléter ce qui manquait')
        net.stop.clear()
        try:
            b, data = fabriquer(k, sp, km0, 'refait')
            if licence:
                data = licence.signer(data, k, route_km(sp))
            write_file(o, data)
            if b.manque:
                tot['warn'] = True
                log(f'Tronçon {k}/{n} : il manque encore des données. Relancez la conversion plus tard pour le compléter.')
            else:
                log(f'Tronçon {k}/{n} complet.')
        except (Injoignable, compte.CompteErreur) as e:      # la version d'avant reste en place et utilisable
            tot['warn'] = True
            log(f'Tronçon {k}/{n} gardé tel quel : {e}')
        if on_file: on_file(o)


def photos_perdues(h, sp, ortho):
    """Tronçon des versions jusqu'à la 1.18, qui ne notaient pas les manques : aux États-Unis, une panne d'une heure du serveur
    de photos laissait tous les tronçons suivants sans photo détaillée."""
    m = re.search(r'(\d+)\.(\d+)\.\d+$', h.get('generator') or '')
    if not ortho or not m or (int(m[1]), int(m[2])) >= (1, 19):
        return False
    la = [p[0] for p in sp]; lo = [p[1] for p in sp]
    if not all(intersects(USA[:1], (a, b, a, b)) for a, b in zip(la[::50], lo[::50])):
        return False
    return h.get('_dalles', 0) < 0.9 * len(Builder('', sp, net=False).ortho_tiles())


def cli_lot(args):
    """--cli --lot fichiers ou dossiers… [--vers dossier] : tous les parcours à la suite."""
    vers = None
    if '--vers' in args:
        i = args.index('--vers'); vers = args[i + 1]; args = args[:i] + args[i + 2:]
        os.makedirs(vers, exist_ok=True)
    liste = []
    for g in lot.chercher(args)[0]:
        liste.append(lire_parcours(g)); liste[-1].out = lot.sortie(g, vers, [p.out for p in liste[:-1]])
    cfg = load_config(); dit = lambda m: m and print(m, flush=True)

    def faire(p, annule):
        dit(f'=== {liste.index(p) + 1}/{len(liste)} {p.nom} ({p.km:.1f} km)')
        return convert(p.gpx, p.out, lambda f, t='': None, dit, annule, photo_key=os.environ.get('SIMVELO_KEY') or cfg.get('key'),
                       licence=L.Licence(cfg.get('jeton'), dit))
    with PasDeVeille():
        err = lot.rouler(liste, faire, threading.Event(), log=dit)
    for p in liste:
        print(f'{p.etat:8} {p.nom} {p.erreur}', flush=True)
    if err or any(p.etat != lot.FAIT for p in liste):
        raise RuntimeError(err or 'tous les parcours ne sont pas convertis')


def lire_parcours(gpx):
    try:
        nom, pts = read_track(gpx)
        p = lot.Parcours(gpx, nom, route_km(pts), len(split_legs(pts))); p.points = len(pts)
        return p
    except Exception as e:
        return lot.Parcours(gpx, os.path.basename(gpx), erreur=str(e) or type(e).__name__)


def cli(args):
    if '--lot' in args:
        return cli_lot([a for a in args if a != '--lot'])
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

    st = dict(gpx=None, out=None, worker=None, cancel=None, t0=0, dossier=None, lit=0)
    liste = []                # parcours à convertir (lot.Parcours), dans l'ordre
    file_attente = os.path.join(os.path.dirname(default_cache_dir()), 'file-attente.json')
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
    lotrow = ttk.Frame(top)   # visible à partir de deux parcours
    lotbar = ttk.Frame(lotrow); lotbar.pack(side='bottom', fill='x', pady=(4, 6))
    tree = ttk.Treeview(lotrow, columns=('km', 'etat'), height=8, selectmode='extended')
    tree.column('#0', width=270, stretch=True); tree.column('km', width=60, anchor='e', stretch=False); tree.column('etat', width=300, stretch=True)
    for tag, c in (('fait', '#1a7f37'), ('echec', '#b00020'), ('encours', '#1d5fa8')): tree.tag_configure(tag, foreground=c)
    sb = ttk.Scrollbar(lotrow, command=tree.yview); tree.configure(yscrollcommand=sb.set)
    sb.pack(side='right', fill='y'); tree.pack(side='left', fill='both', expand=True)
    lottot = ttk.Label(lotbar); lottot.pack(side='left')
    clrbtn = ttk.Button(lotbar); clrbtn.pack(side='right')
    rmbtn = ttk.Button(lotbar); rmbtn.pack(side='right', padx=6)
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

    def etat_txt(p):
        return tr('e_' + p.etat).format(p=int(p.avance * 100), e=p.erreur.split('\n')[0])

    def lignes():
        """Met la liste affichée d'accord avec les parcours."""
        ids = {str(id(p)) for p in liste}
        for i in tree.get_children():
            if i not in ids: tree.delete(i)
        for k, p in enumerate(liste):
            i = str(id(p)); v = dict(text=p.nom, values=(f'{p.km:.1f}' if p.km else '', etat_txt(p)), tags=(p.etat,))
            if tree.exists(i): tree.item(i, **v)
            else: tree.insert('', k, i, **v)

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
        multi = len(liste) > 1
        drop.config(text=tr('drop_more') if multi else os.path.basename(st['gpx']) if st['gpx'] else tr('drop'), height=2 if multi else 5)
        outlbl.config(text=tr('out_n' if multi else 'out')); outbtn.config(text=tr('change'))
        outpath.config(text=(st['dossier'] or tr('beside')) if multi else out_path() or '—')
        if multi != bool(lotrow.winfo_manager()):
            if multi:
                lotrow.pack(fill='both', after=drop); partrow.pack_forget()
                haut = min(root.winfo_screenheight() - 90, 860)       # place pour la liste, sans dépasser l'écran
                if root.winfo_height() < haut and root.state() == 'normal': root.geometry(f'{root.winfo_width()}x{haut}')
            else: lotrow.pack_forget(); partrow.pack(fill='x', pady=(0, 6), after=outpath)
        tree.heading('#0', text=tr('c_nom'), anchor='w'); tree.heading('km', text=tr('c_km'), anchor='e'); tree.heading('etat', text=tr('c_etat'), anchor='w')
        lottot.config(text=tr('total').format(n=len(liste), km=sum(p.km for p in liste)))
        rmbtn.config(text=tr('rm')); clrbtn.config(text=tr('rm_all'), state='disabled' if st['worker'] else 'normal')
        lignes()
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
        reste = sum(p.a_faire() for p in liste)
        gobtn.config(text=tr('go_n').format(n=reste) if multi and reste > 1 else tr('go')); cancelbtn.config(text=tr('cancel'))
        openbtn.config(text=tr('open_folder')); simbtn.config(text=tr('open_sim')); clearbtn.config(text=tr('clear'))
        busy = st['worker'] is not None
        gobtn.config(state='disabled' if busy or not (reste if multi else st['gpx']) else 'normal')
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

    def seul():
        """Un seul parcours : même fenêtre qu'avant (nom du fichier, « du km … au km … »)."""
        p = liste[0] if len(liste) == 1 else None
        if p and st['gpx'] != p.gpx:
            st['gpx'] = p.gpx; st['out'] = p.out; st['out_custom'] = False; st['km'] = p.km
            kmfrom.set(''); kmto.set('')
        elif not liste:
            st['gpx'] = st['out'] = None

    def ajouter(chemins):
        """Fichiers ou dossiers déposés ou choisis : lus en tâche de fond, puis ajoutés à la liste (même pendant une conversion)."""
        chemins = [c.strip().strip('{}').strip('"') for c in chemins if c]
        if not chemins: return
        st['lit'] += 1
        if not st['worker']: status.config(text=tr('reading'))

        def w():
            try:
                trouves, _ = lot.chercher(chemins)
                q.put(('lus', [lire_parcours(g) for g in trouves]))
            except Exception as e:
                q.put(('lus', [], str(e)))
        threading.Thread(target=w, daemon=True).start()

    def lus(nouveaux, erreur=''):
        st['lit'] -= 1
        busy = st['worker'] is not None
        if not nouveaux or (len(nouveaux) == 1 and nouveaux[0].illisible):
            m = tr('error') + nouveaux[0].erreur if nouveaux else erreur or tr('none')
            if nouveaux and (busy or liste): log(f'{nouveaux[0].nom} : {nouveaux[0].erreur}')
            if not busy: status.config(text=m)
            return
        if not busy:
            liste[:] = [p for p in liste if p.etat != lot.FAIT]           # les parcours terminés laissent la place
            if len(liste) == 1 and st.get('out_custom'): liste[0].out = st['out']
        deja = {os.path.normcase(os.path.abspath(p.gpx)) for p in liste}
        for p in nouveaux:
            if os.path.normcase(os.path.abspath(p.gpx)) in deja: continue
            p.out = lot.sortie(p.gpx, st['dossier'] if len(liste) + len(nouveaux) > 1 else None, [x.out for x in liste]); liste.append(p)
        if not busy: pbar['value'] = 0
        seul()
        if not busy:
            p = liste[0]
            status.config(text=tr('read').format(name=p.nom, km=p.km, n=p.points, st=tr('stages').format(n=p.troncons) if p.troncons > 1 else '') if len(liste) == 1 else tr('total').format(n=len(liste), km=sum(x.km for x in liste)))
        garder(); refresh()

    def garder():
        lot.enregistrer(file_attente, liste, st['dossier'])

    def retirer(tout=False):
        sel = set(tree.selection())
        liste[:] = [p for p in liste if p.etat == lot.ENCOURS or not (tout or str(id(p)) in sel)]
        seul(); garder(); refresh()
        if not st['worker']: status.config(text=tr('ready')); pbar['value'] = 0
    rmbtn.config(command=retirer); clrbtn.config(command=lambda: retirer(True))
    tree.bind('<Delete>', lambda e: retirer()); tree.bind('<BackSpace>', lambda e: retirer())

    def choose(_=None):
        ps = filedialog.askopenfilenames(filetypes=[(tr('gpxfiles'), '*.gpx *.tcx *.fit'), (tr('allfiles'), '*.*')])
        if ps: ajouter([os.path.normpath(p) for p in ps])
    drop.bind('<Button-1>', choose)
    if DND_FILES:
        drop.drop_target_register(DND_FILES)
        drop.dnd_bind('<<Drop>>', lambda e: ajouter(root.tk.splitlist(e.data)))

    def change_out():
        if len(liste) > 1:
            d = filedialog.askdirectory(initialdir=st['dossier'] or os.path.dirname(liste[0].gpx), mustexist=False)
            if not d: return
            st['dossier'] = os.path.normpath(d)
            for p in liste:
                if p.a_faire(): p.out = lot.sortie(p.gpx, st['dossier'], [x.out for x in liste if x is not p])
            garder(); refresh(); return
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
        if len(liste) == 1:
            p = liste[0]; p.out, p.partie = out_path(), (kf, kt)
            if not p.illisible: p.etat = lot.ATTENTE          # un parcours seul peut être refait
        else:
            for p in liste:
                p.partie = (None, None)
                if p.etat == lot.ECHEC and not p.illisible: p.etat = lot.ATTENTE
        if st['dossier']:
            try: os.makedirs(st['dossier'], exist_ok=True)
            except OSError: pass
        st['cancel'] = threading.Event(); st['t0'] = time.time()
        cfg['key'] = key = keyvar.get().strip(); cfg['envoyer'] = sendvar.get()
        try: save_config(cfg)
        except OSError: pass
        logbox.delete('1.0', 'end'); status.config(text=tr('working'))
        ortho, arret, jeton = photo.get(), st['cancel'], cfg.get('jeton')
        envoi = compte.Envoyeur(jeton, log) if jeton and sendvar.get() else None

        def faire(p, annule):
            t = time.time()
            if len(liste) > 1: log(f'=== {p.nom} ({p.km:.1f} km)')
            try:
                return convert(p.gpx, p.out, lambda f, t='': q.put(('p', f, t, p)), log, annule, ortho, key, on_file=envoi.ajouter if envoi else None,
                               km_from=p.partie[0], km_to=p.partie[1], licence=L.Licence(jeton, log))
            except Cancelled:
                raise
            except Exception:
                if not arret.is_set(): log(traceback.format_exc())
                raise
            finally:
                p.duree = time.time() - t

        def work():
            veille = PasDeVeille().__enter__()
            err, ok = None, []
            try:
                err = lot.rouler(liste, faire, arret, lambda p: q.put(('etat', p)), log)
                if envoi:
                    if err != 'annule': q.put(('envoi',))
                    if err != 'annule': ok, _ = envoi.finir()   # les parcours et tronçons déjà finis partent dans l'appli
                    else: envoi.q.put(None)
            except Exception as e:
                log(traceback.format_exc()); err = str(e)
            finally:
                veille.__exit__()
                q.put(('fin', err, len(ok)))
        st['worker'] = threading.Thread(target=work, daemon=True); st['worker'].start()
        refresh()

    def fin(err, envoyes):
        st['worker'] = None
        el = int(time.time() - st['t0']); duree = tr('elapsed').format(m=el // 60, s=el % 60)
        env = tr('sent_msg').format(n=envoyes) if envoyes else ''
        faits = [p for p in liste if p.etat == lot.FAIT]
        if faits: st['last'] = faits[-1].resultat['files'][0]
        if len(liste) == 1:
            p = liste[0]
            if err == 'annule': pbar['value'] = 0; status.config(text=tr('cancelled'))
            elif p.etat == lot.FAIT:
                pbar['value'] = 1000
                status.config(text=tr('done').format(**p.resultat) + '  ' + duree + (tr('warn') if p.resultat.get('warn') else '') + env)
            else: status.config(text=tr('error') + (p.erreur or err or ''))
        else:
            reste = sum(p.etat == lot.ATTENTE for p in liste); ko = sum(p.etat == lot.ECHEC for p in liste)
            if err or reste:
                status.config(text=(tr('error') + err + '  ' if err not in (None, 'annule') else '') + tr('stopped').format(n=reste))
            else:
                pbar['value'] = 1000
                status.config(text=tr('end').format(ok=len(faits), n=len(liste)) + (tr('end_ko').format(ko=ko) if ko else '') + '  ' + duree
                              + (tr('warn') if any(p.resultat.get('warn') for p in faits) else '') + env)
        garder(); refresh(); upd_show(); droit_check()
        if err is None and any(p.etat == lot.ATTENTE for p in liste):      # ajouté juste au moment où la liste se terminait
            go()

    def avance(p, f, txt):
        p.avance = f
        el = int(time.time() - st['t0'])
        if len(liste) < 2:
            pbar['value'] = f * 1000
            status.config(text=f'{txt}   ({tr("elapsed").format(m=el // 60, s=el % 60)})'); return
        bons = [x for x in liste if not x.illisible]
        tot = sum(x.km for x in bons) or 1; fait = sum(x.km for x in bons if x.etat == lot.FAIT)
        pbar['value'] = (fait + p.km * f) / tot * 1000
        t = tr('pos').format(i=liste.index(p) + 1 if p in liste else 1, n=len(liste), nom=p.nom) + f'\n{txt}'
        finis = [x for x in liste if x.etat == lot.FAIT and x.duree and x.km]
        if finis:
            mn = sum(x.duree for x in finis) / sum(x.km for x in finis) * max(0, sum(x.km for x in bons if x.a_faire()) - p.km * f) / 60
            t += '   (' + tr('left').format(t=f'{mn / 60:.1f} h' if mn >= 90 else f'{max(1, round(mn))} min') + ')'
        status.config(text=t)
        if tree.exists(str(id(p))): tree.set(str(id(p)), 'etat', etat_txt(p))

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
                    if len(m) > 3: avance(m[3], m[1], m[2])
                    else: pbar['value'] = m[1] * 1000                      # téléchargement de la mise à jour
                elif m[0] == 'lus':
                    lus(*m[1:])
                elif m[0] == 'etat':
                    garder(); refresh()
                    if m[1].etat == lot.ENCOURS and tree.exists(str(id(m[1]))): tree.see(str(id(m[1])))
                elif m[0] == 'envoi':
                    status.config(text='…')
                elif m[0] == 'fin':
                    fin(*m[1:])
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
                else:                                                     # mise à jour impossible
                    st['worker'] = None; status.config(text=tr('error') + m[1]); refresh(); upd_show()
        except queue.Empty:
            pass
        root.after(150, poll)

    refresh()
    status.config(text=tr('ready'))
    avant, st['dossier'] = lot.reprendre(file_attente)
    if avant:
        liste[:] = avant; seul(); refresh(); status.config(text=tr('resume').format(n=len(avant)))
    if initial:
        ajouter(initial)
    if MAC:     # GPX déposé sur l'icône, ou « Ouvrir avec » dans le Finder
        root.createcommand('::tk::mac::OpenDocument', lambda *f: ajouter(f))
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
        gui(a)
