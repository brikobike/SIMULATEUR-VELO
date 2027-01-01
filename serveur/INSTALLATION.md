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
4. Rien à installer avec « Pip Install » : les modules (numpy, pillow…) sont déjà dans `simvelo/libs`. Clique **Restart** si l'application était déjà créée.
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

## Version 1.1 : comptes et imports payants (désactivés par défaut)
La mise à jour 1.1 ajoute les comptes, les crédits d'import, le paiement Stripe, les pages légales et la signature des packs.
**Tant que `payant` vaut `false`, rien ne change pour les utilisateurs** : pas de compte, conversion libre comme avant.

Installer la mise à jour : extraire le nouveau `simvelo-serveur.zip` dans ton dossier principal (il remplace `simvelo/`
et dépose la clé de signature dans `simvelo-serveur/cle-signature.pem`), puis **Restart** dans Setup Python App.
Vérifier : `https://convertir.briko-bike.com/api/sante` doit montrer `"version": "1.1.0"` et `"signature": true`.

### Le jour où tu actives le paiement
1. Copier `simvelo/reglages-exemple.json` en `simvelo-serveur/reglages.json` et le modifier dans le Gestionnaire de fichiers.
2. Rubrique `editeur` : nom, SIRET, adresse, e-mail de contact, médiateur de la consommation (les pages
   `/mentions-legales`, `/confidentialite` et `/cgv` affichent en jaune ce qui manque).
3. Stripe (stripe.com, gratuit, sans abonnement) : Développeurs → Clés API → copier la clé secrète dans `stripe_cle_secrete`
   (commencer par la clé de test `sk_test_…`, carte d'essai 4242 4242 4242 4242).
   Développeurs → Webhooks → Ajouter un point de terminaison : `https://convertir.briko-bike.com/api/stripe/webhook`,
   événements `checkout.session.completed` et `checkout.session.async_payment_succeeded` → copier le secret `whsec_…`
   dans `stripe_secret_webhook`. (Sans webhook, les crédits arrivent quand même au retour dans l'appli.)
4. E-mail : cPanel → Comptes de messagerie → créer `no-reply@briko-bike.com`, puis mettre
   `"mail_expediteur": "BRIKO-RIDE ULTRA <no-reply@briko-bike.com>"`.
5. `"payant": true`. Pas besoin de Restart : les réglages sont relus à chaque demande.

Prix : rubrique `offres` (prix en centimes, TTC). Un import = un parcours jusqu'à environ 200 km ; au-delà, chaque tranche
de 200 km compte pour un import (indépendant du découpage technique en tronçons). Si une conversion échoue, les imports sont rendus automatiquement.
Les comptes sont dans `simvelo-serveur/comptes.db` (SQLite) ; un compte inutilisé pendant 3 ans est effacé.

## Version 1.5 : courses en ligne

Le serveur organise des courses : départ groupé à heure fixe sur une portion de parcours, classement en direct,
points à l'arrivée, points échangeables contre des imports GPX. Seuls les comptes listés dans `admins` peuvent
créer, modifier ou annuler une course.

### Mise à jour (5 minutes)
1. cPanel → **Gestionnaire de fichiers** → ton dossier principal → **Charger** `simvelo-serveur-1.5.0-mise-a-jour.zip`.
2. Clic droit sur le zip → **Extraire** (il remplace 5 fichiers dans `simvelo/serveur` et ajoute `courses.py`).
3. Ouvre `simvelo-serveur/reglages.json` (clic droit → **Edit**). Ajoute la ligne `admins` avec l'adresse e-mail
   de TON compte BRIKO-RIDE (celle avec laquelle tu te connectes dans l'appli) :
   ```
   {
     "admins": ["ton-adresse@exemple.fr"],
     "payant": false
   }
   ```
   Garde les autres lignes s'il y en a déjà (une virgule entre chaque ligne). Si le fichier n'existe pas, crée-le avec ce contenu.
4. **Setup Python App** → **Restart**.
5. Vérifie `https://convertir.briko-bike.com/api/sante` : `"version": "1.5.0"`.

### Réglages des courses (dans reglages.json, facultatifs)
| Réglage | Par défaut | Rôle |
|---|---|---|
| `admins` | `[]` | adresses des organisateurs |
| `points_par_import` | 100 | points échangés contre 1 import GPX |
| `courses_bareme` | 100, 80, 65, 55, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12 | points par place (au-delà de la 20e : 10 points par arrivant) |
| `courses_points_arrivee` | 10 | points de chaque arrivant au-delà du barème |
| `courses_points_clavier` | false | true : des points aussi pour ceux qui roulent sans home-trainer |

Variables d'environnement (Setup Python App) : `SIMVELO_COURSE_MS` (2000 : rythme des positions, 3 s au-delà de 40 coureurs),
`SIMVELO_COURSE_MAX` (300 inscrits par course).

### Charge
Pendant une course, chaque appli envoie sa position toutes les 2 s (3 s au-delà de 40 coureurs) ; ces requêtes ne lisent
qu'un petit fichier par course, jamais la base. Essai avec 100 coureurs simulés : 100 classés sur 100, environ 3 ms
de calcul par requête (moins d'un dixième de processeur pour toute la course), 9 ms de réponse en moyenne.
La clôture (classement définitif, points) se fait dès que tout le monde est arrivé, ou au temps limite, et aussi par le
cron de chaque minute.

## Version 1.6 : parcours prêtés et parcours officiels

Pour que tout le monde roule sur la même carte sans se donner ses parcours :
- **Courses** : le parcours d'une course n'est plus donné qu'aux inscrits (et aux organisateurs). L'appli le garde à part
  de « Mes parcours » et l'efface une heure après le temps limite de la course.
- **Invitations de groupe** : un cycliste connecté à son compte crée une invitation pour le parcours qu'il a chargé.
  Il reçoit un code de 8 caractères. Ses copains tapent ce code (sans compte) : le parcours leur est prêté 24 h, hors de
  « Mes parcours », et ils sont mis dans le même groupe. 3 invitations au plus par compte ; le serveur efface les
  invitations expirées (cron de chaque minute). Dossier : `simvelo-serveur/prets/`.
- **Parcours officiels** : les organisateurs (`admins`) publient des parcours gratuits pour tous (onglet Parcours →
  « ⭐ Parcours officiels » → « Publier le parcours chargé… »). Chacun peut les ajouter à « Mes parcours ».
  Dossier : `simvelo-serveur/officiels/`.

### Mise à jour (5 minutes)
1. cPanel → **Gestionnaire de fichiers** → ton dossier principal (`/home/mopa4709`) → **Charger**
   `simvelo-serveur-1.6.0-code-complet.zip`.
2. Clic droit sur le zip → **Extraire** → dossier `/home/mopa4709` : il remplace tous les fichiers `.py` de
   `simvelo/serveur` et ajoute `partage.py`. Rien à changer dans `reglages.json`.
3. **Setup Python App** → **Restart**.
4. Vérifie `https://convertir.briko-bike.com/api/sante` : `"version": "1.6.0"`.

Variables d'environnement facultatives : `SIMVELO_PRET_HEURES` (24 : durée d'une invitation), `SIMVELO_PRETS_MO`
(3000 : place totale des parcours prêtés, en Mo).

## Version 1.8 : partager ses parcours avec des amis

Dans « Mes parcours », le bouton 🎁 d'un parcours crée un code de 8 caractères (et un lien) à envoyer à des amis.
Au moment de partager, on choisit :
- **Prêter 30 jours** : l'ami tape le code (sans compte) ; le parcours va dans ses parcours, marqué « prêté »,
  et l'appli l'efface au bout de 30 jours.
- **Donner pour de bon** : l'ami doit être connecté à son compte ; le parcours est copié sur son compte
  et il le retrouve sur tous ses appareils, comme ses propres parcours.

Un parcours en tronçons part en entier. Un code reste valable 30 jours ; un don peut être reçu par 10 amis au plus.
Dossier : `simvelo-serveur/amis/`.

Réglages facultatifs dans `reglages.json` (rien à mettre pour garder ceux-ci) :
```json
"amis": {"pret_jours": 30, "code_jours": 30, "receveurs_max": 10, "codes_par_compte": 10, "dons_par_mois": 0, "dons": true}
```
`dons_par_mois` : 0 = sans limite, sinon nombre de dons par compte sur 30 jours (les organisateurs ne sont pas limités).
`"dons": false` laisse seulement le prêt.

### Mise à jour (5 minutes)
1. cPanel → **Gestionnaire de fichiers** → `/home/mopa4709` → **Charger** `simvelo-serveur-1.8.0-code-complet.zip`.
2. Clic droit sur le zip → **Extraire** → dossier `/home/mopa4709` (ajoute `amis.py`).
3. **Setup Python App** → **Restart**.
4. Vérifie `https://convertir.briko-bike.com/api/sante` : `"version": "1.8.0"`.

## Versions 1.21 et 1.22 : prévenir les inscrits d'une course

Chaque inscrit reçoit un e-mail à l'inscription, la veille, une heure avant, et si l'horaire change ou si la course est annulée.
Les mêmes rappels (sauf l'inscription) partent en notification sur les appareils où il l'a acceptée (appli : Ensemble > Courses en ligne).
C'est la tâche planifiée déjà en place (travailleur.py, chaque minute) qui les envoie. Suivi : page `/cafe-admin`, « Messages aux inscrits des courses ».
Personnaliser les e-mails (1.22.0) : page `/stats`, lien « E-mails des courses » : objet et message par course, aperçu, essai envoyé à l'organisateur seulement.
Mise à jour : charger `simvelo-serveur-1.22.1-code-complet.zip` dans `/home/mopa4709`, Extraire, puis Setup Python App > Restart ;
`/api/sante` doit indiquer `"version": "1.22.1"`.

## Version 1.23 : statistiques et codes testeurs refaits, pays de connexion

Pages `/stats` et `/testeurs` (même adresse, même clé). Le pays est trouvé sur le serveur (`pays.py`, `pays-ip.bin`) sans garder l'adresse IP ;
il se remplit à partir de l'installation. Pour refaire les fichiers des pays : `outils/pays.cjs`.
Mise à jour : charger `simvelo-serveur-1.23.1-code-complet.zip` dans `/home/mopa4709`, Extraire, puis Setup Python App > Restart ;
`/api/sante` doit indiquer `"version": "1.23.1"`.
1.23.1 : même présentation et mêmes onglets sur Circuits Premium, E-mails des courses et Briko-ride café (visuel seulement : aucune donnée changée).
Avec l'appli 13.59, un seul bouton « Administration » en bas de Réglages ouvre ces pages.
