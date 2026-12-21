# Parcours d'entraînement (11.48)
Tracés : itinéraire IGN (data.geopf.fr/navigation/itineraire, bdtopo-osrm) ; Camargue = D570 aller-retour.
1. `python ConvertisseurGPX.py --cli montee-alpe-huez.gpx alpe.simvelo` (convertisseur 1.14)
2. `python asphalte.py alpe.simvelo ../../../parcours-entrainement/montee-alpe-huez.simvelo` (tout en asphalte : pas de gravier/vibrations pendant une séance)
Idem pour la Camargue (2 tronçons → plat-camargue-1/2.simvelo). Liste et séances conseillées : TRAIN dans src/main.js.
