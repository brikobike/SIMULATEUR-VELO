# Installer le serveur de conversion GPX sur o2switch

Durée : environ 15 minutes, tout se fait dans ton espace o2switch (cPanel), avec la souris.
Dans ce guide, `convertir.briko-bike.com` est le sous-domaine choisi ; remplace-le si tu en prends un autre.

## 1. Créer le sous-domaine
1. cPanel → **Domaines** → **Créer un nouveau domaine**.
2. Domaine : `convertir.briko-bike.com`. Laisse la racine proposée. **Soumettre**.
3. Le certificat https (cadenas) se crée tout seul en quelques minutes (cPanel → **SSL/TLS Status** pour vérifier).

## 2. Envoyer les fichiers
1. cPanel → **Gestionnaire de fichiers**. Tu es dans ton dossier principal (`/home/ton-identifiant`).
2. **Charger** → choisis `simvelo-serveur.zip`.
3. Clic droit sur le zip → **Extraire**. Un dossier `simvelo` apparaît (avec `serveur` et `convertisseur` dedans).

## 3. Créer l'application Python
1. cPanel → **Setup Python App** → **Create Application**.
2. Remplis :
   - Python version : la plus récente proposée (3.11 ou plus)
   - Application root : `simvelo/serveur`
   - Application URL : `convertir.briko-bike.com`
   - Application startup file : `passenger_wsgi.py`
   - Application Entry point : `application`
3. **Create**.
4. En bas, dans **Configuration files**, tape `requirements.txt`, clique **Add**, puis **Run Pip Install**. Attends la fin (1 à 3 minutes).
   - Si une erreur rouge apparaît : dans **Exécuter un script python**, tape `installer.py` puis **Exécuter le script**. Le détail s'écrit dans `simvelo/serveur/installation.txt` (la dernière ligne doit dire `RESULTAT : OK`).
5. En haut de la page, recopie la ligne qui commence par `source /home/...` : elle donne le chemin du Python de l'application, par exemple
   `/home/ton-identifiant/virtualenv/simvelo/serveur/3.11/bin/python`.

## 4. La tâche planifiée qui convertit
1. cPanel → **Tâches Cron**.
2. Réglage commun : **Une fois par minute** (`* * * * *`).
3. Commande (remplace `ton-identifiant` et `3.11` par ce que tu as vu à l'étape 3) :

```
cd /home/ton-identifiant/simvelo/serveur && flock -n /home/ton-identifiant/simvelo-serveur.verrou /home/ton-identifiant/virtualenv/simvelo/serveur/3.11/bin/python travailleur.py >/dev/null 2>&1
```

4. **Ajouter une nouvelle tâche cron**.

`flock` empêche deux conversions en même temps : si la précédente tourne encore, la nouvelle ne fait rien.

## 5. Vérifier
- Ouvre `https://convertir.briko-bike.com/api/sante` : tu dois voir `{"ok": true, ...}`.
- Le journal des conversions est dans `simvelo-serveur/journal.txt` (Gestionnaire de fichiers).

## Réglages possibles (Setup Python App → Environment variables)
| Variable | Par défaut | Rôle |
|---|---|---|
| `SIMVELO_PAR_IP_JOUR` | 6 | conversions par personne et par jour |
| `SIMVELO_KM_MAX` | 600 | longueur maximale d'un parcours |
| `SIMVELO_GARDER_JOURS` | 7 | les parcours prêts sont effacés après ce délai |
| `SIMVELO_FILE_MAX` | 40 | taille maximale de la file d'attente |
| `SIMVELO_ORIGINES` | `https://brikobike.github.io,...` | sites autorisés à utiliser le serveur |

Après un changement : bouton **Restart** de l'application.

## Mettre à jour
Recharger un nouveau `simvelo-serveur.zip`, l'extraire par-dessus, puis **Restart** dans Setup Python App.
