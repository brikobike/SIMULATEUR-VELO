// Traductions de l'interface : français (texte source) → anglais, allemand, italien, espagnol.
// t('Texte français {x}', { x }) renvoie le texte dans la langue choisie ; translateDom() traduit la page.
export const LANGS = { fr: 'Français', en: 'English', de: 'Deutsch', it: 'Italiano', es: 'Español' };
const IDX = { en: 0, de: 1, it: 2, es: 3 };
const LOCALES = { fr: 'fr-FR', en: 'en-GB', de: 'de-DE', it: 'it-IT', es: 'es-ES' };

function pickLang() {
  try { const s = localStorage.getItem('simvelo:lang'); if (s && LANGS[s]) return s; } catch (e) {}
  const q = new URLSearchParams(location.search).get('lang'); if (q && LANGS[q]) return q;
  for (const l of navigator.languages || [navigator.language || 'fr']) { const k = String(l).slice(0, 2).toLowerCase(); if (LANGS[k]) return k; }
  return 'en';
}
export const LANG = pickLang();
export const LOCALE = LOCALES[LANG];
export function setLang(l) { try { localStorage.setItem('simvelo:lang', l); } catch (e) {} }

const D = {
  // ---- page ----
  'Chargement du relief IGN…': ['Loading IGN terrain…', 'IGN-Gelände wird geladen…', 'Caricamento del rilievo IGN…', 'Cargando el relieve IGN…'],
  'Simulateur vélo': ['Bike simulator', 'Radsimulator', 'Simulatore bici', 'Simulador de bici'],
  'Rouler sur son parcours GPX': ['Ride your own GPX route', 'Fahre deine eigene GPX-Strecke', 'Pedala sul tuo percorso GPX', 'Rueda tu propia ruta GPX'],
  'Langue': ['Language', 'Sprache', 'Lingua', 'Idioma'],
  'Départ au km': ['Start at km', 'Start bei km', 'Partenza al km', 'Salida en el km'],
  'Qualité graphique': ['Graphics quality', 'Grafikqualität', 'Qualità grafica', 'Calidad gráfica'],
  'Basse (PC modeste)': ['Low (modest PC)', 'Niedrig (einfacher PC)', 'Bassa (PC modesto)', 'Baja (PC modesto)'],
  'Moyenne': ['Medium', 'Mittel', 'Media', 'Media'],
  'Haute (bonne carte graphique)': ['High (good graphics card)', 'Hoch (gute Grafikkarte)', 'Alta (buona scheda grafica)', 'Alta (buena tarjeta gráfica)'],
  'Ultra (carte graphique puissante)': ['Ultra (powerful graphics card)', 'Ultra (starke Grafikkarte)', 'Ultra (scheda grafica potente)', 'Ultra (tarjeta gráfica potente)'],
  'Extrême (le maximum de détails)': ['Extreme (maximum detail)', 'Extrem (maximale Details)', 'Estrema (massimo dettaglio)', 'Extrema (máximo detalle)'],
  'Cinéma (très puissant)': ['Cinematic (very powerful)', 'Kino (sehr leistungsstark)', 'Cinema (molto potente)', 'Cine (muy potente)'],
  'Connecter le home-trainer': ['Connect the smart trainer', 'Rollentrainer verbinden', 'Collega il rullo', 'Conectar el rodillo'],
  'Non connecté : puissance au clavier': ['Not connected: power from keyboard', 'Nicht verbunden: Leistung per Tastatur', 'Non collegato: potenza da tastiera', 'No conectado: potencia con el teclado'],
  'Connecter la ceinture cardio': ['Connect the heart-rate strap', 'Brustgurt verbinden', 'Collega la fascia cardio', 'Conectar la banda de pulso'],
  'Non connectée': ['Not connected', 'Nicht verbunden', 'Non collegata', 'No conectada'],
  'Pentes ressenties': ['Felt gradients', 'Gefühlte Steigung', 'Pendenze percepite', 'Pendientes percibidas'],
  '100 % (réel)': ['100 % (real)', '100 % (echt)', '100 % (reale)', '100 % (real)'],
  '50 % (plus doux)': ['50 % (easier)', '50 % (leichter)', '50 % (più dolce)', '50 % (más suave)'],
  'Poids cycliste + vélo (kg)': ['Rider + bike weight (kg)', 'Gewicht Fahrer + Rad (kg)', 'Peso ciclista + bici (kg)', 'Peso ciclista + bici (kg)'],
  'Programme': ['Programme', 'Programm', 'Programma', 'Programa'],
  'Séance': ['Session', 'Einheit', 'Sessione', 'Sesión'],
  'Votre FTP (W)': ['Your FTP (W)', 'Deine FTP (W)', 'La tua FTP (W)', 'Tu FTP (W)'],
  'Rouler à plusieurs, en direct': ['Ride together, live', 'Gemeinsam fahren, live', 'Pedala in gruppo, in diretta', 'Rueda en grupo, en directo'],
  'Votre pseudo': ['Your nickname', 'Dein Spitzname', 'Il tuo nome', 'Tu apodo'],
  'Nom du groupe': ['Group name', 'Gruppenname', 'Nome del gruppo', 'Nombre del grupo'],
  'Couleur du maillot': ['Jersey colour', 'Trikotfarbe', 'Colore della maglia', 'Color del maillot'],
  'Bleu et jaune': ['Blue and yellow', 'Blau und gelb', 'Blu e giallo', 'Azul y amarillo'],
  'Rouge': ['Red', 'Rot', 'Rosso', 'Rojo'], 'Vert': ['Green', 'Grün', 'Verde', 'Verde'], 'Orange': ['Orange', 'Orange', 'Arancione', 'Naranja'],
  'Violet': ['Purple', 'Lila', 'Viola', 'Morado'], 'Noir': ['Black', 'Schwarz', 'Nero', 'Negro'], 'Blanc': ['White', 'Weiß', 'Bianco', 'Blanco'],
  'Rejoindre le groupe': ['Join the group', 'Gruppe beitreten', 'Unisciti al gruppo', 'Unirse al grupo'],
  'Quitter le groupe': ['Leave the group', 'Gruppe verlassen', 'Lascia il gruppo', 'Salir del grupo'],
  'Chacun tape le même nom de groupe et choisit le même parcours.': ['Everyone types the same group name and picks the same route.', 'Alle geben denselben Gruppennamen ein und wählen dieselbe Strecke.', 'Tutti scrivono lo stesso nome di gruppo e scelgono lo stesso percorso.', 'Todos escriben el mismo nombre de grupo y eligen la misma ruta.'],
  'Sangliers au bord de la route': ['Wild boars by the roadside', 'Wildschweine am Straßenrand', 'Cinghiali a bordo strada', 'Jabalíes junto a la carretera'],
  'Charger un autre parcours : fichier .gpx, ou pack de parcours .simvelo (décor réel préparé sur PC)': ['Load another route: .gpx file, or .simvelo route pack (real scenery prepared on PC)', 'Andere Strecke laden: .gpx-Datei oder .simvelo-Streckenpaket (echte Landschaft, am PC vorbereitet)', 'Carica un altro percorso: file .gpx o pacchetto .simvelo (scenario reale preparato su PC)', 'Cargar otra ruta: archivo .gpx o paquete .simvelo (paisaje real preparado en el PC)'],
  'Revenir au parcours Cap Corse': ['Back to the Cap Corse route', 'Zurück zur Strecke Cap Corse', 'Torna al percorso Cap Corse', 'Volver a la ruta del Cap Corse'],
  'Enregistrer pour Strava': ['Save for Strava', 'Für Strava speichern', 'Salva per Strava', 'Guardar para Strava'],
  'Rouler': ['Ride', 'Losfahren', 'Pedala', 'Rodar'],
  'plus ou moins de puissance (10 W, 50 W avec': ['more or less power (10 W, 50 W with', 'mehr oder weniger Leistung (10 W, 50 W mit', 'più o meno potenza (10 W, 50 W con', 'más o menos potencia (10 W, 50 W con'],
  'Maj': ['Shift', 'Umschalt', 'Maiusc', 'Mayús'],
  'à': ['to', 'bis', 'a', 'a'],
  'puissance directe : 100, 150, 200, 250, 300, 400, 600 W (': ['direct power: 100, 150, 200, 250, 300, 400, 600 W (', 'direkte Leistung: 100, 150, 200, 250, 300, 400, 600 W (', 'potenza diretta: 100, 150, 200, 250, 300, 400, 600 W (', 'potencia directa: 100, 150, 200, 250, 300, 400, 600 W ('],
  'roue libre)': ['freewheel)', 'Rollen lassen)', 'ruota libera)', 'rueda libre)'],
  'freiner (maintenir)': ['brake (hold)', 'bremsen (halten)', 'frenare (tenere premuto)', 'frenar (mantener)'],
  'changer de caméra': ['change camera', 'Kamera wechseln', 'cambia telecamera', 'cambiar de cámara'],
  'Espace': ['Space', 'Leertaste', 'Spazio', 'Espacio'],
  'pause': ['pause', 'Pause', 'pausa', 'pausa'],
  'plein écran · retour au menu': ['full screen · back to menu', 'Vollbild · zurück zum Menü', 'schermo intero · torna al menu', 'pantalla completa · volver al menú'],
  "La route suit le tracé du GPX avec l'altitude IGN. Données : IGN Géoplateforme (RGE ALTI, BD ORTHO, BD TOPO), licence ouverte Etalab.": ['The road follows the GPX track with IGN elevation. Data: IGN Géoplateforme (RGE ALTI, BD ORTHO, BD TOPO), Etalab open licence.', 'Die Straße folgt dem GPX-Track mit IGN-Höhen. Daten: IGN Géoplateforme (RGE ALTI, BD ORTHO, BD TOPO), offene Lizenz Etalab.', "La strada segue la traccia GPX con l'altitudine IGN. Dati: IGN Géoplateforme (RGE ALTI, BD ORTHO, BD TOPO), licenza aperta Etalab.", 'La carretera sigue el trazado GPX con la altitud IGN. Datos: IGN Géoplateforme (RGE ALTI, BD ORTHO, BD TOPO), licencia abierta Etalab.'],
  'Préparation du décor…': ['Preparing the scenery…', 'Landschaft wird vorbereitet…', 'Preparazione dello scenario…', 'Preparando el paisaje…'],
  'reste': ['left', 'übrig', 'restano', 'quedan'],
  'puissance': ['power', 'Leistung', 'potenza', 'potencia'],
  'pente': ['gradient', 'Steigung', 'pendenza', 'pendiente'],
  'tr/min': ['rpm', 'U/min', 'giri/min', 'rpm'],
  'Au km': ['At km', 'Bei km', 'Al km', 'En el km'],
  'Reste': ['Left', 'Rest', 'Restano', 'Quedan'],
  'Altitude': ['Altitude', 'Höhe', 'Altitudine', 'Altitud'],
  'Temps': ['Time', 'Zeit', 'Tempo', 'Tiempo'],
  'Moins de puissance': ['Less power', 'Weniger Leistung', 'Meno potenza', 'Menos potencia'],
  'Plus de puissance': ['More power', 'Mehr Leistung', 'Più potenza', 'Más potencia'],
  'Caméra :': ['Camera:', 'Kamera:', 'Telecamera:', 'Cámara:'],
  'Poursuite': ['Chase', 'Verfolgung', 'Inseguimento', 'Persecución'],
  'Vue cycliste': ['Rider view', 'Fahrersicht', 'Vista ciclista', 'Vista ciclista'],
  'Drone': ['Drone', 'Drohne', 'Drone', 'Dron'],
  'Vue de côté': ['Side view', 'Seitenansicht', 'Vista laterale', 'Vista lateral'],
  'Pause': ['Pause', 'Pause', 'Pausa', 'Pausa'],
  'Reprendre': ['Resume', 'Weiter', 'Riprendi', 'Reanudar'],
  'Étape suivante': ['Next step', 'Nächster Schritt', 'Fase successiva', 'Siguiente paso'],
  'Menu': ['Menu', 'Menü', 'Menu', 'Menú'],
  'Profil du parcours': ['Route profile', 'Streckenprofil', 'Profilo del percorso', 'Perfil de la ruta'],
  'Espace ou bouton « Reprendre » pour repartir · M pour le menu': ['Space or “Resume” to continue · M for the menu', 'Leertaste oder „Weiter“ zum Fortfahren · M für das Menü', 'Spazio o «Riprendi» per ripartire · M per il menu', 'Espacio o «Reanudar» para seguir · M para el menú'],
  'Test FTP terminé': ['FTP test complete', 'FTP-Test beendet', 'Test FTP terminato', 'Test FTP terminado'],
  'Enregistrer cette FTP': ['Save this FTP', 'Diese FTP speichern', 'Salva questa FTP', 'Guardar esta FTP'],
  'Ne pas enregistrer': ["Don't save", 'Nicht speichern', 'Non salvare', 'No guardar'],
  'Arrivée': ['Finish', 'Ziel', 'Arrivo', 'Llegada'],
  'Bravo !': ['Well done!', 'Bravo!', 'Bravo!', '¡Bravo!'],
  'Retour au menu': ['Back to menu', 'Zurück zum Menü', 'Torna al menu', 'Volver al menú'],
  // ---- textes dynamiques ----
  '{km} km · {up} m de dénivelé positif · altitude max {max} m': ['{km} km · {up} m elevation gain · max altitude {max} m', '{km} km · {up} Hm Anstieg · max. Höhe {max} m', '{km} km · {up} m di dislivello positivo · quota max {max} m', '{km} km · {up} m de desnivel positivo · altitud máx. {max} m'],
  'Décor réel : relief IGN, photo aérienne, forêts et bâtiments autour du parcours.': ['Real scenery: IGN terrain, aerial photos, forests and buildings around the route.', 'Echte Landschaft: IGN-Relief, Luftbilder, Wälder und Gebäude entlang der Strecke.', 'Scenario reale: rilievo IGN, foto aeree, boschi ed edifici lungo il percorso.', 'Paisaje real: relieve IGN, foto aérea, bosques y edificios a lo largo de la ruta.'],
  'Décor réel partiel : ce parcours sort en partie de la zone téléchargée ; le relief y est moins précis.': ['Partial real scenery: this route partly leaves the downloaded area; the terrain is less accurate there.', 'Teilweise echte Landschaft: Die Strecke verlässt teilweise das geladene Gebiet; dort ist das Relief ungenauer.', "Scenario reale parziale: il percorso esce in parte dall'area scaricata; lì il rilievo è meno preciso.", 'Paisaje real parcial: la ruta sale en parte de la zona descargada; allí el relieve es menos preciso.'],
  'Ce parcours est hors de la zone téléchargée : décor généré (relief inventé).': ['This route is outside the downloaded area: generated scenery (invented terrain).', 'Diese Strecke liegt außerhalb des geladenen Gebiets: generierte Landschaft (erfundenes Relief).', "Questo percorso è fuori dall'area scaricata: scenario generato (rilievo inventato).", 'Esta ruta está fuera de la zona descargada: paisaje generado (relieve inventado).'],
  'Décor généré (relief inventé).': ['Generated scenery (invented terrain).', 'Generierte Landschaft (erfundenes Relief).', 'Scenario generato (rilievo inventato).', 'Paisaje generado (relieve inventado).'],
  'Dernière sortie arrêtée au km {km} : départ réglé là. Mettez 0 pour repartir du début.': ['Last ride stopped at km {km}: start set there. Enter 0 to start from the beginning.', 'Letzte Fahrt bei km {km} beendet: Start dort gesetzt. 0 eingeben, um von vorne zu beginnen.', "Ultima uscita interrotta al km {km}: partenza impostata lì. Metti 0 per ripartire dall'inizio.", 'Última salida detenida en el km {km}: salida fijada ahí. Pon 0 para empezar desde el principio.'],
  'Prochain km : {g} %': ['Next km: {g} %', 'Nächster km: {g} %', 'Prossimo km: {g} %', 'Próximo km: {g} %'],
  '{name} · pente envoyée {g} %': ['{name} · gradient sent {g} %', '{name} · gesendete Steigung {g} %', '{name} · pendenza inviata {g} %', '{name} · pendiente enviada {g} %'],
  'Clavier (pas de home-trainer)': ['Keyboard (no smart trainer)', 'Tastatur (kein Rollentrainer)', 'Tastiera (nessun rullo)', 'Teclado (sin rodillo)'],
  'Dernière sortie : {km} km en {t}': ['Last ride: {km} km in {t}', 'Letzte Fahrt: {km} km in {t}', 'Ultima uscita: {km} km in {t}', 'Última salida: {km} km en {t}'],
  '{km} km en {t}': ['{km} km in {t}', '{km} km in {t}', '{km} km in {t}', '{km} km en {t}'],
  'Sortie vélo': ['Bike ride', 'Radfahrt', 'Uscita in bici', 'Salida en bici'],
  'Choisissez « Enregistrer dans Fichiers », puis importez le fichier sur strava.com (ordinateur) ou envoyez-le-vous par mail.': ['Choose “Save to Files”, then upload the file on strava.com (computer) or email it to yourself.', 'Wähle „In Dateien sichern“ und lade die Datei auf strava.com hoch (Computer) oder schick sie dir per Mail.', 'Scegli «Salva su File», poi carica il file su strava.com (computer) o invialo a te stesso via email.', 'Elige «Guardar en Archivos» y sube el archivo en strava.com (ordenador) o envíatelo por correo.'],
  'Fichier « {fn} » enregistré dans Téléchargements. Sur strava.com : « + » puis « Importer une activité » > « Fichier ».': ['File “{fn}” saved in Downloads. On strava.com: “+” then “Upload activity” > “File”.', 'Datei „{fn}“ unter Downloads gespeichert. Auf strava.com: „+“ und dann „Aktivität hochladen“ > „Datei“.', 'File «{fn}» salvato in Download. Su strava.com: «+» poi «Carica attività» > «File».', 'Archivo «{fn}» guardado en Descargas. En strava.com: «+» y luego «Subir actividad» > «Archivo».'],
  'Intensité {v} %': ['Intensity {v} %', 'Intensität {v} %', 'Intensità {v} %', 'Intensidad {v} %'],
  ' (intensité {v} %)': [' (intensity {v} %)', ' (Intensität {v} %)', ' (intensità {v} %)', ' (intensidad {v} %)'],
  'Tests : ': ['Tests: ', 'Tests: ', 'Test: ', 'Tests: '],
  'Pas encore de test FTP : faites-le en premier pour caler les séances.': ['No FTP test yet: do it first to calibrate the sessions.', 'Noch kein FTP-Test: Mach ihn zuerst, um die Einheiten anzupassen.', 'Nessun test FTP: fallo per primo per tarare le sessioni.', 'Aún no hay test FTP: hazlo primero para ajustar las sesiones.'],
  'Sortie libre sur le parcours': ['Free ride on the route', 'Freie Fahrt auf der Strecke', 'Uscita libera sul percorso', 'Salida libre por la ruta'],
  'Roulez librement sur le parcours : la résistance suit les pentes.': ['Ride freely on the route: resistance follows the gradients.', 'Fahre frei auf der Strecke: Der Widerstand folgt der Steigung.', 'Pedala liberamente sul percorso: la resistenza segue le pendenze.', 'Rueda libremente por la ruta: la resistencia sigue las pendientes.'],
  " Puissances calculées sur votre FTP ({ftp} W). Le home-trainer impose la puissance (mode ERG) : gardez une cadence régulière ; flèches ↑ ↓ = ±2 % d'intensité.": [' Power targets based on your FTP ({ftp} W). The trainer holds the power (ERG mode): keep a steady cadence; arrows ↑ ↓ = ±2 % intensity.', ' Leistungen nach deiner FTP ({ftp} W). Der Trainer gibt die Leistung vor (ERG-Modus): gleichmäßige Trittfrequenz halten; Pfeile ↑ ↓ = ±2 % Intensität.', " Potenze calcolate sulla tua FTP ({ftp} W). Il rullo impone la potenza (modalità ERG): mantieni una cadenza regolare; frecce ↑ ↓ = ±2 % d'intensità.", ' Potencias calculadas según tu FTP ({ftp} W). El rodillo impone la potencia (modo ERG): mantén una cadencia regular; flechas ↑ ↓ = ±2 % de intensidad.'],
  'Puissance moyenne sur {min} min : {avg} W. FTP = 95 % de cette moyenne. Ancienne FTP : {old} W.': ['Average power over {min} min: {avg} W. FTP = 95 % of this average. Previous FTP: {old} W.', 'Durchschnittsleistung über {min} min: {avg} W. FTP = 95 % davon. Bisherige FTP: {old} W.', 'Potenza media su {min} min: {avg} W. FTP = 95 % di questa media. FTP precedente: {old} W.', 'Potencia media en {min} min: {avg} W. FTP = 95 % de esta media. FTP anterior: {old} W.'],
  'Séance terminée ! Continuez librement, ou Menu > « Enregistrer pour Strava ».': ['Session complete! Keep riding freely, or Menu > “Save for Strava”.', 'Einheit beendet! Fahr frei weiter oder Menü > „Für Strava speichern“.', 'Sessione terminata! Continua liberamente o Menu > «Salva per Strava».', '¡Sesión terminada! Sigue libremente o Menú > «Guardar para Strava».'],
  'FTP enregistrée : {f} W': ['FTP saved: {f} W', 'FTP gespeichert: {f} W', 'FTP salvata: {f} W', 'FTP guardada: {f} W'],
  'moyenne depuis le début du test': ['average since the start of the test', 'Durchschnitt seit Testbeginn', "media dall'inizio del test", 'media desde el inicio del test'],
  'effort libre': ['free effort', 'freie Belastung', 'sforzo libero', 'esfuerzo libre'],
  'Ensuite : {l}': ['Next: {l}', 'Danach: {l}', 'Poi: {l}', 'Después: {l}'],
  'Dernière étape': ['Last step', 'Letzter Schritt', 'Ultima fase', 'Último paso'],
  'Groupe « {g} » : ': ['Group “{g}”: ', 'Gruppe „{g}“: ', 'Gruppo «{g}»: ', 'Grupo «{g}»: '],
  '{n} autre(s) cycliste(s) connecté(s)': ['{n} other rider(s) connected', '{n} weitere(r) Fahrer verbunden', '{n} altro/i ciclista/i collegato/i', '{n} ciclista(s) más conectado(s)'],
  'en attente des autres…': ['waiting for the others…', 'warte auf die anderen…', 'in attesa degli altri…', 'esperando a los demás…'],
  'Vous roulez seul.': ['You are riding alone.', 'Du fährst allein.', 'Stai pedalando da solo.', 'Ruedas solo.'],
  'Tapez un pseudo et un nom de groupe.': ['Type a nickname and a group name.', 'Gib einen Spitznamen und einen Gruppennamen ein.', 'Scrivi un nome e un nome di gruppo.', 'Escribe un apodo y un nombre de grupo.'],
  'relais déconnecté…': ['relay disconnected…', 'Relais getrennt…', 'relay disconnesso…', 'relé desconectado…'],
  'vous': ['you', 'du', 'tu', 'tú'],
  ' · pause': [' · paused', ' · Pause', ' · pausa', ' · pausa'],
  'connexion…': ['connecting…', 'Verbindung…', 'connessione…', 'conectando…'],
  'connecté au groupe': ['connected to the group', 'mit der Gruppe verbunden', 'collegato al gruppo', 'conectado al grupo'],
  'relais injoignable, nouvel essai…': ['relay unreachable, retrying…', 'Relais nicht erreichbar, neuer Versuch…', 'relay irraggiungibile, nuovo tentativo…', 'relé inaccesible, reintentando…'],
  'impossible de joindre le relais (réseau ?)': ['cannot reach the relay (network?)', 'Relais nicht erreichbar (Netzwerk?)', 'impossibile raggiungere il relay (rete?)', 'no se puede contactar con el relé (¿red?)'],
  "Le Bluetooth n'est pas autorisé dans l'aperçu en ligne. Pour brancher le home-trainer, ouvrez la version téléchargée (zip) dans Chrome ou Edge.": ['Bluetooth is not allowed in the online preview. To connect the trainer, open the downloaded version (zip) in Chrome or Edge.', 'Bluetooth ist in der Online-Vorschau nicht erlaubt. Öffne für den Rollentrainer die heruntergeladene Version (zip) in Chrome oder Edge.', "Il Bluetooth non è consentito nell'anteprima online. Per collegare il rullo apri la versione scaricata (zip) in Chrome o Edge.", 'El Bluetooth no está permitido en la vista previa en línea. Para conectar el rodillo, abre la versión descargada (zip) en Chrome o Edge.'],
  "Sur iPhone et iPad, Safari et Chrome ne gèrent pas le Bluetooth. Installez l'appli gratuite « Bluefy – Web BLE Browser » (App Store) et ouvrez le simulateur dedans.": ['On iPhone and iPad, Safari and Chrome do not support Bluetooth. Install the free app “Bluefy – Web BLE Browser” (App Store) and open the simulator in it.', 'Auf iPhone und iPad unterstützen Safari und Chrome kein Bluetooth. Installiere die kostenlose App „Bluefy – Web BLE Browser“ (App Store) und öffne den Simulator darin.', "Su iPhone e iPad, Safari e Chrome non supportano il Bluetooth. Installa l'app gratuita «Bluefy – Web BLE Browser» (App Store) e apri il simulatore al suo interno.", 'En iPhone e iPad, Safari y Chrome no admiten Bluetooth. Instala la app gratuita «Bluefy – Web BLE Browser» (App Store) y abre el simulador en ella.'],
  'Ce navigateur ne gère pas le Bluetooth. Ouvrez le simulateur dans Google Chrome ou Microsoft Edge, Bluetooth activé.': ['This browser does not support Bluetooth. Open the simulator in Google Chrome or Microsoft Edge, with Bluetooth on.', 'Dieser Browser unterstützt kein Bluetooth. Öffne den Simulator in Google Chrome oder Microsoft Edge, Bluetooth eingeschaltet.', 'Questo browser non supporta il Bluetooth. Apri il simulatore in Google Chrome o Microsoft Edge, con il Bluetooth attivo.', 'Este navegador no admite Bluetooth. Abre el simulador en Google Chrome o Microsoft Edge, con el Bluetooth activado.'],
  'Recherche… choisissez votre home-trainer dans la fenêtre': ['Searching… pick your trainer in the window', 'Suche… wähle deinen Rollentrainer im Fenster', 'Ricerca… scegli il tuo rullo nella finestra', 'Buscando… elige tu rodillo en la ventana'],
  '{name} connecté': ['{name} connected', '{name} verbunden', '{name} collegato', '{name} conectado'],
  ' (mode Tacx)': [' (Tacx mode)', ' (Tacx-Modus)', ' (modalità Tacx)', ' (modo Tacx)'],
  ' : puissance, cadence et pente': [': power, cadence and gradient', ': Leistung, Trittfrequenz und Steigung', ': potenza, cadenza e pendenza', ': potencia, cadencia y pendiente'],
  ' (lecture seule, pente non pilotée)': [' (read only, gradient not controlled)', ' (nur lesen, Steigung nicht gesteuert)', ' (sola lettura, pendenza non controllata)', ' (solo lectura, pendiente no controlada)'],
  'Déconnecter': ['Disconnect', 'Trennen', 'Scollega', 'Desconectar'],
  'Aucun appareil choisi': ['No device chosen', 'Kein Gerät gewählt', 'Nessun dispositivo scelto', 'Ningún dispositivo elegido'],
  'Échec : {m}': ['Failed: {m}', 'Fehler: {m}', 'Errore: {m}', 'Error: {m}'],
  'Liaison perdue : reconnectez-le (puissance au clavier en attendant)': ['Connection lost: reconnect it (keyboard power meanwhile)', 'Verbindung verloren: neu verbinden (bis dahin Tastatur)', 'Collegamento perso: ricollegalo (potenza da tastiera nel frattempo)', 'Conexión perdida: vuelve a conectarlo (teclado mientras tanto)'],
  'Recherche… mouillez la ceinture et choisissez-la dans la fenêtre': ['Searching… wet the strap and pick it in the window', 'Suche… Gurt befeuchten und im Fenster wählen', 'Ricerca… bagna la fascia e sceglila nella finestra', 'Buscando… moja la banda y elígela en la ventana'],
  '{name} connectée': ['{name} connected', '{name} verbunden', '{name} collegata', '{name} conectada'],
  'Aucune ceinture choisie': ['No strap chosen', 'Kein Gurt gewählt', 'Nessuna fascia scelta', 'Ninguna banda elegida'],
  'Liaison perdue': ['Connection lost', 'Verbindung verloren', 'Collegamento perso', 'Conexión perdida'],
  'Pack chargé : {n}': ['Pack loaded: {n}', 'Paket geladen: {n}', 'Pacchetto caricato: {n}', 'Paquete cargado: {n}'],
  'Chargement du pack…': ['Loading pack…', 'Paket wird geladen…', 'Caricamento del pacchetto…', 'Cargando el paquete…'],
  'Impossible de lire ce fichier : {m}': ['Cannot read this file: {m}', 'Datei kann nicht gelesen werden: {m}', 'Impossibile leggere il file: {m}', 'No se puede leer el archivo: {m}'],
  // ---- séances ----
  'Test FTP (20 min)': ['FTP test (20 min)', 'FTP-Test (20 min)', 'Test FTP (20 min)', 'Test FTP (20 min)'],
  "5 min d'échauffement, 20 min à fond (le plus régulier possible), 5 min de récupération. FTP = 95 % de votre puissance moyenne sur les 20 min.": ['5 min warm-up, 20 min all-out (as steady as possible), 5 min recovery. FTP = 95 % of your average power over the 20 min.', '5 min Aufwärmen, 20 min Vollgas (so gleichmäßig wie möglich), 5 min Erholung. FTP = 95 % deiner Durchschnittsleistung über die 20 min.', '5 min di riscaldamento, 20 min a tutta (il più regolare possibile), 5 min di recupero. FTP = 95 % della potenza media sui 20 min.', '5 min de calentamiento, 20 min a tope (lo más regular posible), 5 min de recuperación. FTP = 95 % de tu potencia media en los 20 min.'],
  'Échauffement': ['Warm-up', 'Aufwärmen', 'Riscaldamento', 'Calentamiento'],
  'Échauffement : mise en route': ['Warm-up: opener', 'Aufwärmen: Aktivierung', 'Riscaldamento: attivazione', 'Calentamiento: activación'],
  'Test : 20 min à fond': ['Test: 20 min all-out', 'Test: 20 min Vollgas', 'Test: 20 min a tutta', 'Test: 20 min a tope'],
  'Récupération': ['Recovery', 'Erholung', 'Recupero', 'Recuperación'],
  'Retour au calme': ['Cool-down', 'Ausfahren', 'Defaticamento', 'Vuelta a la calma'],
  'Récupération active (30 min)': ['Active recovery (30 min)', 'Aktive Erholung (30 min)', 'Recupero attivo (30 min)', 'Recuperación activa (30 min)'],
  'Pédalage très facile pour récupérer (zone 1).': ['Very easy pedalling to recover (zone 1).', 'Sehr lockeres Treten zur Erholung (Zone 1).', 'Pedalata facilissima per recuperare (zona 1).', 'Pedaleo muy suave para recuperar (zona 1).'],
  'Mise en route': ['Easy start', 'Einrollen', 'Avvio', 'Inicio suave'], 'Fin': ['End', 'Ende', 'Fine', 'Fin'],
  'Endurance (1 h)': ['Endurance (1 h)', 'Grundlage (1 h)', 'Resistenza (1 h)', 'Resistencia (1 h)'],
  'Fond, zone 2 : la base de tout entraînement.': ['Base, zone 2: the foundation of all training.', 'Grundlage, Zone 2: die Basis jedes Trainings.', 'Fondo, zona 2: la base di ogni allenamento.', 'Fondo, zona 2: la base de todo entrenamiento.'],
  'Endurance': ['Endurance', 'Grundlage', 'Resistenza', 'Resistencia'],
  'Tempo 3 × 12 min (1 h)': ['Tempo 3 × 12 min (1 h)', 'Tempo 3 × 12 min (1 h)', 'Tempo 3 × 12 min (1 h)', 'Tempo 3 × 12 min (1 h)'],
  'Rythme soutenu mais confortable (zone 3).': ['Sustained but comfortable pace (zone 3).', 'Zügiges, aber angenehmes Tempo (Zone 3).', 'Ritmo sostenuto ma confortevole (zona 3).', 'Ritmo sostenido pero cómodo (zona 3).'],
  'Récup': ['Recovery', 'Pause', 'Recupero', 'Recuperación'],
  'Sweet spot 3 × 10 min (55 min)': ['Sweet spot 3 × 10 min (55 min)', 'Sweet Spot 3 × 10 min (55 min)', 'Sweet spot 3 × 10 min (55 min)', 'Sweet spot 3 × 10 min (55 min)'],
  'Juste sous le seuil (88-93 %) : le meilleur rapport efficacité / fatigue.': ['Just below threshold (88-93 %): the best gain-to-fatigue ratio.', 'Knapp unter der Schwelle (88-93 %): das beste Verhältnis von Wirkung zu Ermüdung.', "Appena sotto la soglia (88-93 %): il miglior rapporto efficacia / fatica.", 'Justo por debajo del umbral (88-93 %): la mejor relación eficacia / fatiga.'],
  'Seuil 2 × 15 min (55 min)': ['Threshold 2 × 15 min (55 min)', 'Schwelle 2 × 15 min (55 min)', 'Soglia 2 × 15 min (55 min)', 'Umbral 2 × 15 min (55 min)'],
  'À votre FTP : améliore la puissance tenue sur une longue montée.': ['At your FTP: improves the power you can hold on a long climb.', 'An deiner FTP: verbessert die Leistung an langen Anstiegen.', 'Alla tua FTP: migliora la potenza sostenuta in una lunga salita.', 'A tu FTP: mejora la potencia sostenida en una subida larga.'],
  'Seuil': ['Threshold', 'Schwelle', 'Soglia', 'Umbral'],
  'Over-under 3 × 9 min (50 min)': ['Over-under 3 × 9 min (50 min)', 'Over-Under 3 × 9 min (50 min)', 'Over-under 3 × 9 min (50 min)', 'Over-under 3 × 9 min (50 min)'],
  'Alternance 2 min à 95 % / 1 min à 108 % : apprend à encaisser les relances au seuil.': ['Alternating 2 min at 95 % / 1 min at 108 %: learn to absorb surges at threshold.', 'Wechsel 2 min bei 95 % / 1 min bei 108 %: lernt, Antritte an der Schwelle zu verkraften.', 'Alternanza 2 min al 95 % / 1 min al 108 %: impara ad assorbire i rilanci in soglia.', 'Alterna 2 min al 95 % / 1 min al 108 %: aprende a encajar cambios de ritmo en el umbral.'],
  'VO2max 5 × 3 min (45 min)': ['VO2max 5 × 3 min (45 min)', 'VO2max 5 × 3 min (45 min)', 'VO2max 5 × 3 min (45 min)', 'VO2max 5 × 3 min (45 min)'],
  'Efforts durs (115-120 %) : augmente votre plafond aérobie.': ['Hard efforts (115-120 %): raise your aerobic ceiling.', 'Harte Belastungen (115-120 %): hebt deine aerobe Obergrenze.', 'Sforzi duri (115-120 %): alza il tuo tetto aerobico.', 'Esfuerzos duros (115-120 %): sube tu techo aeróbico.'],
  'Explosivité 8 × 30 s (35 min)': ['Sprints 8 × 30 s (35 min)', 'Explosivität 8 × 30 s (35 min)', 'Esplosività 8 × 30 s (35 min)', 'Explosividad 8 × 30 s (35 min)'],
  'Courtes accélérations à 150 % : relances et sprints.': ['Short bursts at 150 %: accelerations and sprints.', 'Kurze Antritte bei 150 %: Tempowechsel und Sprints.', 'Brevi accelerazioni al 150 %: rilanci e sprint.', 'Aceleraciones cortas al 150 %: cambios de ritmo y sprints.'],
  'Sprint': ['Sprint', 'Sprint', 'Sprint', 'Sprint'],
  'Envoyer sur Strava': ['Upload to Strava', 'Auf Strava hochladen', 'Invia a Strava', 'Subir a Strava'],
  'Connecter Strava': ['Connect Strava', 'Strava verbinden', 'Collega Strava', 'Conectar Strava'],
  'Sortie virtuelle : {r}': ['Virtual ride: {r}', 'Virtuelle Fahrt: {r}', 'Uscita virtuale: {r}', 'Salida virtual: {r}'],
  'Envoi sur Strava…': ['Uploading to Strava…', 'Wird zu Strava hochgeladen…', 'Invio a Strava…', 'Subiendo a Strava…'],
  'Strava traite la sortie…': ['Strava is processing the ride…', 'Strava verarbeitet die Fahrt…', 'Strava sta elaborando l\'uscita…', 'Strava está procesando la salida…'],
  'Sortie envoyée sur Strava !': ['Ride uploaded to Strava!', 'Fahrt auf Strava hochgeladen!', 'Uscita inviata a Strava!', '¡Salida subida a Strava!'],
  'Voir la sortie': ['View the ride', 'Fahrt ansehen', 'Vedi l\'uscita', 'Ver la salida'],
  'Cette sortie est déjà sur Strava.': ['This ride is already on Strava.', 'Diese Fahrt ist schon auf Strava.', 'Questa uscita è già su Strava.', 'Esta salida ya está en Strava.'],
  'Strava connecté : cliquez sur « Envoyer sur Strava ».': ['Strava connected: click “Upload to Strava”.', 'Strava verbunden: auf „Auf Strava hochladen“ klicken.', 'Strava collegato: clicca su «Invia a Strava».', 'Strava conectado: pulsa «Subir a Strava».'],
  'Accès à Strava refusé (ou nombre maximal d\'utilisateurs atteint). Utilisez « Enregistrer pour Strava ».': ['Strava access denied (or user limit reached). Use “Save for Strava”.', 'Strava-Zugriff verweigert (oder Nutzerlimit erreicht). „Für Strava speichern“ verwenden.', 'Accesso a Strava negato (o limite utenti raggiunto). Usa «Salva per Strava».', 'Acceso a Strava denegado (o límite de usuarios alcanzado). Usa «Guardar para Strava».'],
  'Vibrations (gravel, pavés)': ['Vibrations (gravel, cobbles)', 'Vibrationen (Schotter, Pflaster)', 'Vibrazioni (sterrato, pavé)', 'Vibraciones (grava, adoquines)'],
  'Aucune': ['None', 'Keine', 'Nessuna', 'Ninguna'], 'Légères': ['Light', 'Leicht', 'Leggere', 'Ligeras'], 'Normales': ['Normal', 'Normal', 'Normali', 'Normales'], 'Fortes': ['Strong', 'Stark', 'Forti', 'Fuertes'],
  'Boutons': ['Buttons', 'Tasten', 'Pulsanti', 'Botones'],
  'Cycliste': ['Rider', 'Fahrer', 'Ciclista', 'Ciclista'], 'Homme': ['Man', 'Mann', 'Uomo', 'Hombre'], 'Femme': ['Woman', 'Frau', 'Donna', 'Mujer'],
  'URGENCE': ['EMERGENCY', 'NOTFALL', 'EMERGENZA', 'URGENCIA'], 'Urgence': ['Emergency', 'Notfall', 'Emergenza', 'Urgencia'],
  'Appeler': ['Call', 'Anrufen', 'Chiama', 'Llamar'], 'Annuler': ['Cancel', 'Abbrechen', 'Annulla', 'Cancelar'],
  "Appeler le numéro d'urgence ?": ['Call the emergency number?', 'Notrufnummer anrufen?', "Chiamare il numero d'emergenza?", '¿Llamar al número de emergencia?'],
  'Composez ce numéro sur votre téléphone.': ['Dial this number on your phone.', 'Wählen Sie diese Nummer auf Ihrem Telefon.', 'Componi questo numero sul telefono.', 'Marca este número en tu teléfono.'],
  'Parcours': ['Route', 'Strecke', 'Percorso', 'Ruta'], 'Entraînement': ['Training', 'Training', 'Allenamento', 'Entrenamiento'], 'Appareils': ['Devices', 'Geräte', 'Dispositivi', 'Dispositivos'], 'Groupe': ['Group', 'Gruppe', 'Gruppo', 'Grupo'], 'Réglages': ['Settings', 'Einstellungen', 'Impostazioni', 'Ajustes'],
  "Téléphone d'un proche (SMS)": ['Phone of a relative (text message)', 'Telefon eines Angehörigen (SMS)', 'Telefono di un familiare (SMS)', 'Teléfono de un familiar (SMS)'],
  'Adresse où vous roulez (affichée en grand en cas d\'urgence)': ['Address where you ride (shown large in an emergency)', 'Adresse, an der Sie fahren (im Notfall groß angezeigt)', "Indirizzo dove pedali (mostrato in grande in caso d'emergenza)", 'Dirección donde pedaleas (se muestra en grande en caso de urgencia)'],
  'Ces informations restent sur cet appareil.': ['This information stays on this device.', 'Diese Angaben bleiben auf diesem Gerät.', 'Queste informazioni restano su questo dispositivo.', 'Esta información se queda en este dispositivo.'],
  "Le bouton rouge URGENCE reste visible pendant la sortie. En cas de malaise : il met tout en pause et propose d'appeler les secours ou d'envoyer un SMS à un proche.": ['The red EMERGENCY button stays visible during the ride. If you feel unwell, it pauses everything and offers to call for help or text a relative.', 'Die rote NOTFALL-Taste bleibt während der Fahrt sichtbar. Bei Unwohlsein hält sie alles an und bietet an, den Notruf zu wählen oder einem Angehörigen eine SMS zu senden.', "Il pulsante rosso EMERGENZA resta visibile durante l'uscita. In caso di malore mette tutto in pausa e propone di chiamare i soccorsi o di inviare un SMS a un familiare.", 'El botón rojo URGENCIA sigue visible durante la salida. Si te encuentras mal, pone todo en pausa y propone llamar a emergencias o enviar un SMS a un familiar.'],
  'SMS à un proche': ['Text a relative', 'SMS an Angehörige', 'SMS a un familiare', 'SMS a un familiar'], 'Adresse': ['Address', 'Adresse', 'Indirizzo', 'Dirección'],
  "ALERTE : malaise pendant ma séance de vélo. J'ai besoin d'aide.": ['ALERT: I feel unwell during my bike session. I need help.', 'ALARM: Mir ist beim Radtraining unwohl. Ich brauche Hilfe.', 'ALLERTA: malore durante la mia sessione in bici. Ho bisogno di aiuto.', 'ALERTA: me encuentro mal durante mi sesión de bici. Necesito ayuda.'],
  'Adresse : {a}': ['Address: {a}', 'Adresse: {a}', 'Indirizzo: {a}', 'Dirección: {a}'],
  'Proche à prévenir : {n}': ['Relative to notify: {n}', 'Zu benachrichtigen: {n}', 'Familiare da avvisare: {n}', 'Familiar a avisar: {n}'],
  "Numéro d'urgence (bouton URGENCE)": ['Emergency number (EMERGENCY button)', 'Notrufnummer (NOTFALL-Taste)', "Numero d'emergenza (pulsante EMERGENZA)", 'Número de emergencia (botón URGENCIA)'],
  'Tempo': ['Tempo', 'Tempo', 'Tempo', 'Tempo'], 'Sweet spot': ['Sweet spot', 'Sweet Spot', 'Sweet spot', 'Sweet spot'], 'VO2max': ['VO2max', 'VO2max', 'VO2max', 'VO2max'],
  'Z1 récupération': ['Z1 recovery', 'Z1 Erholung', 'Z1 recupero', 'Z1 recuperación'], 'Z2 endurance': ['Z2 endurance', 'Z2 Grundlage', 'Z2 resistenza', 'Z2 resistencia'],
  'Z3 tempo': ['Z3 tempo', 'Z3 Tempo', 'Z3 tempo', 'Z3 tempo'], 'Z4 seuil': ['Z4 threshold', 'Z4 Schwelle', 'Z4 soglia', 'Z4 umbral'],
  'Z5 VO2max': ['Z5 VO2max', 'Z5 VO2max', 'Z5 VO2max', 'Z5 VO2max'], 'Z6 anaérobie': ['Z6 anaerobic', 'Z6 anaerob', 'Z6 anaerobica', 'Z6 anaeróbico'],
};

export function t(fr, vars) {
  let s = fr;
  if (LANG !== 'fr') { const e = D[fr]; if (e) s = e[IDX[LANG]]; }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}
// étiquette d'étape avec numéro éventuel (« Sweet spot 2/3 »)
export function tl(label) {
  const m = /^(.*?)( \d+\/\d+)?$/.exec(label);
  return t(m[1]) + (m[2] || '');
}
// traduit les textes et attributs de la page (texte français exact → traduction)
export function translateDom(root = document.body) {
  document.documentElement.lang = LANG;
  if (LANG === 'fr') return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) {
    if (n.parentElement && /^(SCRIPT|STYLE)$/.test(n.parentElement.tagName)) continue;
    const raw = n.nodeValue, key = raw.replace(/\s+/g, ' ').trim();
    if (!key) continue;
    if (D[key]) { n.nodeValue = raw.replace(raw.trim(), t(key)); continue; }
    // « Simulateur vélo · version 7.1 »
    const m = /^(.*?)( · version .*)$/.exec(key); if (m && D[m[1]]) n.nodeValue = t(m[1]) + m[2];
  }
  for (const el of root.querySelectorAll('[placeholder],[aria-label],[title]')) {
    for (const a of ['placeholder', 'aria-label', 'title']) { const v = el.getAttribute(a); if (v && D[v]) el.setAttribute(a, t(v)); }
  }
}
