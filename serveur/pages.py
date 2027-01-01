# Pages légales servies par le serveur : /mentions-legales, /confidentialite, /cgv
# Les informations sur l'éditeur viennent de reglages.json (rubrique « editeur »).
import html
import commun as C

STYLE = ('<style>body{font:16px/1.55 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#1d2530}'
         'h1{font-size:1.5em}h2{font-size:1.15em;margin-top:1.6em}td{padding:4px 12px 4px 0;vertical-align:top}'
         '.manque{background:#ffe3a3}</style>')


def _v(x):
    return html.escape(x) if x else '<span class="manque">[à compléter dans reglages.json]</span>'


def _page(titre, corps):
    return ('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{titre} · BRIKO-RIDE ULTRA</title>{STYLE}<h1>{titre}</h1>{corps}'
            '<p style="margin-top:3em"><a href="/mentions-legales">Mentions légales</a> · <a href="/confidentialite">Confidentialité</a> · '
            '<a href="/cgv">Conditions de vente</a></p></html>')


def _prix():
    lignes = ''
    for o in C.reglages().get('offres', []):
        n, p = int(o['imports']), int(o['prix_cts'])
        lignes += f'<tr><td>{n} import{"s" if n > 1 else ""} GPX</td><td>{p // 100},{p % 100:02d} €</td></tr>'
    return '<table>' + lignes + '</table>'


def mentions():
    E = C.reglages()['editeur']
    return _page('Mentions légales', f'''
<h2>Éditeur</h2><p>{_v(E.get("nom"))} – {_v(E.get("statut"))}<br>SIRET : {_v(E.get("siret"))}<br>Adresse : {_v(E.get("adresse"))}<br>
Contact : {_v(E.get("email"))}<br>Directeur de la publication : {_v(E.get("nom"))}</p>
<h2>Hébergement</h2><p>Serveur de conversion : {_v(E.get("hebergeur"))}.<br>Application web : GitHub Pages, GitHub Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.</p>
<h2>Données cartographiques</h2><p>Relief et photos aériennes : IGN (Géoplateforme) et autres fournisseurs publics selon le pays ; routes, bâtiments et lieux : © les contributeurs OpenStreetMap (ODbL).</p>''')


def confidentialite():
    E = C.reglages()['editeur']
    return _page('Politique de confidentialité', f'''
<p>Cette politique s'applique à l'application BRIKO-RIDE ULTRA (Android, iPhone, Apple TV, Windows, Mac et navigateur) et à ses services en ligne.</p>
<p>Responsable du traitement : {_v(E.get("nom"))}, {_v(E.get("adresse"))}, {_v(E.get("email"))}.</p>
<h2>Sans compte</h2><p>Les modes d'entraînement s'utilisent sans compte. Vos réglages, vos parcours et vos sorties restent sur votre appareil
(stockage du navigateur) et ne nous sont pas envoyés. Aucun cookie publicitaire, aucun outil de mesure d'audience d'une autre société.</p>
<h2>Mesure de fréquentation (anonyme)</h2><p>L'application envoie à notre serveur un simple signal « appli ouverte » (une fois par jour au plus)
et, pendant une sortie, un signal « je roule » une fois par minute :
un identifiant tiré au hasard par l'application (renouvelé au moins tous les 13 mois), le type d'appareil (téléphone Android, iPhone, ordinateur…)
et la version de l'application. Au passage du signal, notre serveur en déduit le pays de connexion (« France », « Belgique »…) à partir de l'adresse IP, sans enregistrer cette adresse
ni la transmettre à quiconque. Ni position, ni nom, ni adresse IP ne sont enregistrés. Cela sert uniquement à compter combien de personnes
utilisent l'application (statistiques réservées à l'éditeur). Les identifiants sont brouillés puis effacés au bout de 35 jours ;
seuls des totaux (par jour et depuis le début) sont gardés. Base légale : intérêt légitime (6.1.f), mesure d'audience strictement nécessaire et anonyme.</p>
<h2>Avec un compte (imports GPX)</h2>
<table>
<tr><td><b>Données</b></td><td><b>Pourquoi</b></td><td><b>Durée</b></td></tr>
<tr><td>Adresse e-mail</td><td>Vous identifier (code de connexion envoyé par e-mail) et rattacher vos crédits</td><td>Jusqu'à suppression du compte, ou 3 ans sans utilisation</td></tr>
<tr><td>Crédits et historique d'achats</td><td>Exécuter le contrat (vos imports payés)</td><td>Comme le compte ; les factures sont gardées 10 ans par le prestataire de paiement et dans notre comptabilité (obligation légale)</td></tr>
<tr><td>Fichier GPX envoyé et parcours préparé</td><td>Préparer le décor du parcours</td><td>Effacés automatiquement après 7 jours</td></tr>
<tr><td>Courses longue distance (si vous vous inscrivez) : pseudo, drapeau, position sur le parcours, heure et longueur de vos sorties, visibles de tous sur la carte de la course ; traces de vos sorties, visibles de vous seul</td><td>Montrer l'avancée des participants, repartir au même endroit, vous rendre la trace complète</td><td>Jusqu'à la suppression de votre compte ou de la course</td></tr>
<tr><td>Messages de course (si vous êtes inscrit) : vos choix (e-mail, notification), langue, fuseau horaire, et les messages déjà envoyés</td><td>Confirmer l'inscription, rappeler le départ, prévenir d'un changement d'horaire ou d'une annulation ; annoncer les nouvelles courses, seulement si vous avez coché la case (votre accord, retirable à tout moment) ; e-mails arrêtés d'un appui sur le lien en bas de chacun</td><td>Messages envoyés : 60 jours ; choix : comme le compte</td></tr>
<tr><td>Parcours et réglages enregistrés sur le compte (poids, FTP, braquets…, historique si vous l'activez)</td><td>Les retrouver sur tous vos appareils (PC, téléphone)</td><td>Jusqu'à leur suppression par vous ou celle du compte</td></tr>
<tr><td>Adresse IP</td><td>Limiter les abus (nombre de demandes)</td><td>24 heures à 7 jours</td></tr>
</table>
<p>Base légale : l'exécution du contrat (articles 6.1.b du RGPD) et notre intérêt légitime à protéger le service (6.1.f).</p>
<p>La liste des comptes (adresse e-mail, date d'inscription, dernière visite, crédits) n'est consultable que par l'éditeur, pour gérer le service.
Elle ne sert pas à envoyer de publicité sans votre accord.</p>
<h2>Drapeau à côté du nom</h2><p>Tant que vous n'avez rien choisi, le drapeau affiché à côté de votre nom (groupe, courses, café) est celui du pays de votre connexion internet. Notre serveur le déduit de l'adresse IP, sans enregistrer cette adresse ni la transmettre à quiconque ; seul le pays est gardé, sur votre appareil et, si vous avez un compte, avec votre compte. Ce n'est pas forcément votre nationalité : vous pouvez choisir un autre pays ou « Aucun drapeau » à tout moment, dans l'application ou dans le café.</p>
<h2>Briko-ride café (facultatif)</h2><p>Si vous choisissez un pseudo dans le café, vos sorties terminées (parcours, distance, dénivelé, durée, puissance moyenne et tracé du parcours) sont publiées au « comptoir », visibles seulement de vos copains et des cyclistes qui vous suivent. Les mots, photos et commentaires que vous ajoutez sont visibles des mêmes personnes (et de tous pour les réponses aux sujets de l'équipe). Seuls votre pseudo et un drapeau apparaissent, jamais votre e-mail. Vous pouvez effacer chaque publication ou commentaire ; les messages des sorties sont effacés au bout de 30 jours, les publications de sorties au bout de 400 jours, et tout est effacé avec le compte.</p>
<h2>Envoi sur Strava (facultatif)</h2><p>Si vous cliquez sur « Connect with Strava », vous autorisez l'application, sur le site de Strava, à <b>ajouter vos sorties</b> à votre compte Strava (autorisation « activity:write » seulement : elle ne lit ni vos autres activités ni vos données de santé). Les clés d'accès remises par Strava, avec votre prénom, restent sur votre appareil ; notre serveur les transmet à Strava au moment de l'envoi sans les conserver (dans les applications installées, il les garde seulement le temps que l'application les récupère, puis les efface). Chaque sortie est envoyée en « Vélo virtuel ». Vous pouvez retirer cet accès à tout moment sur strava.com, Paramètres, « Mes applications ». Strava peut suivre et collecter des données sur l'utilisation de son service par notre application (Strava API) et s'en servir pour ses propres besoins, par exemple pour l'améliorer, assurer son assistance ou vérifier le respect de ses règles. La <a href="https://www.strava.com/legal/privacy">politique de confidentialité de Strava</a> s'applique à ces données. Pour toute question ou pour faire effacer vos données : contact@briko-ride-ultra.com.</p>
<h2>Paiement</h2><p>{_presta()}
Nous ne voyons jamais votre numéro de carte.</p>
<h2>Autorisations de l'appli Android</h2><p><b>Appareils à proximité (Bluetooth)</b> : connecter le home-trainer, la ceinture cardio, les capteurs et les manettes. Les mesures servent à l'affichage et au bilan de la sortie.<br>
<b>Position</b> : demandée seulement pour le bouton URGENCE (et pour la recherche Bluetooth jusqu'à Android 11). Elle n'est lue que lorsque vous appuyez sur SOS, pour l'indiquer à votre proche.<br>
<b>Téléphone</b> : lancer l'appel quand vous appuyez sur « Alerter maintenant ».<br><b>Photos et vidéos</b> : l'appli enregistre dans votre galerie les captures que vous prenez ; elle ne lit pas vos autres photos.</p>
<h2>Bouton URGENCE (facultatif)</h2><p>Si vous indiquez l'e-mail d'un proche, « Alerter maintenant » lui envoie par notre serveur un e-mail avec l'adresse que vous avez saisie, votre position si vous l'avez autorisée, et votre nom ou votre compte. Ces informations ne sont pas conservées : seules une empreinte et l'heure de l'envoi sont gardées 24 heures, pour empêcher les abus. Le numéro de téléphone du proche reste sur votre appareil.</p>
<h2 id="supprimer">Supprimer votre compte BRIKO-RIDE ULTRA</h2><ol><li>Dans l'application : connectez-vous à votre compte, puis touchez « Supprimer mon compte ». L'effacement est immédiat.</li>
<li>Sans l'application : écrivez à {_v(E.get("email"))} depuis l'adresse e-mail du compte, avec l'objet « Supprimer mon compte ».</li></ol>
<p>Sont effacés : l'adresse e-mail, les crédits, les parcours (corbeille comprise) et réglages synchronisés, le pseudo, les messages et les publications du café. Seules les factures d'éventuels achats sont gardées 10 ans (obligation légale).</p>
<h2>Vos droits</h2><p>Vous pouvez à tout moment consulter, corriger ou supprimer vos données. Le bouton « Supprimer mon compte » de l'application
efface immédiatement votre compte. Pour toute demande : {_v(E.get("email"))}. Vous pouvez aussi saisir la CNIL (www.cnil.fr).</p>
<p>Vos données ne sont ni vendues ni transmises à d'autres fins. Elles sont hébergées en France (o2switch).</p>''')


def _presta_nom():
    import paiement as P
    return 'PayPlug' if P.prestataire() == 'payplug' else 'Stripe'


def _presta():
    import paiement as P
    pp = ('Si vous choisissez PayPal, le paiement est traité par PayPal (Europe) S.à r.l. et Cie, S.C.A. (Luxembourg), '
          'selon sa propre politique de confidentialité. ' if __import__('paypal').actif() else '')
    if P.prestataire() == 'payplug':
        return ('Le paiement est traité par PayPlug SAS (France, établissement de paiement agréé par l\'ACPR), qui reçoit votre adresse e-mail, '
                'vos coordonnées de facturation et vos données de carte. Politique de PayPlug : www.payplug.com. ') + pp
    return ('Le paiement est traité par Stripe Payments Europe Ltd (Irlande), qui reçoit votre adresse e-mail et vos données de carte. '
            'Politique de Stripe : https://stripe.com/fr/privacy. ') + pp


def cgv():
    E = C.reglages()['editeur']
    return _page('Conditions générales de vente', f'''
<h2>1. Vendeur</h2><p>{_v(E.get("nom"))} – {_v(E.get("statut"))} – SIRET {_v(E.get("siret"))} – {_v(E.get("adresse"))} – {_v(E.get("email"))}.</p>
<h2>2. Ce qui est vendu</h2><p>L'application Simulateur vélo est gratuite pour les modes d'entraînement. Les « imports GPX » sont payants :
un import permet d'envoyer un fichier GPX (ou TCX) au serveur, qui prépare son décor réel (relief, photos aériennes, routes, bâtiments)
et le rend dans l'application. Un import couvre au maximum {C.km_par_import()} km de parcours ; une tranche commencée compte pour un import
(exemple : un parcours de 120 km = {C.imports_pour(120)} imports).
Le parcours préparé reste ensuite utilisable sans limite de durée ni de nombre de sorties, sans supplément.</p>
<h2>3. Prix</h2>{_prix()}<p>Prix en euros, toutes taxes comprises. {html.escape(E.get("tva") or "")}</p>
<h2>4. Commande et paiement</h2><p>L'achat se fait depuis l'application ou le site, avec un compte (adresse e-mail). Le paiement par carte est réalisé
sur la page sécurisée de {_presta_nom()}{' ou de PayPal' if __import__('paypal').actif() else ''}. Les imports sont ajoutés au compte dès la confirmation du paiement. Ils n'ont pas de date limite
tant que le compte existe ; ils ne sont ni remboursables en argent ni transférables, sauf ce qui est prévu ci-dessous.</p>
<h2>5. Droit de rétractation</h2><p>Les imports sont un contenu numérique fourni immédiatement après le paiement. En validant le paiement,
vous demandez cette exécution immédiate et reconnaissez perdre votre droit de rétractation (article L221-28, 13° du Code de la consommation).
Les imports non utilisés peuvent toutefois être remboursés sur simple demande dans les 14 jours suivant l'achat.</p>
<h2>6. Conversion impossible</h2><p>Si la préparation d'un parcours échoue (fichier illisible, panne du serveur…), l'import est rendu
automatiquement au compte. Les données cartographiques dépendent de fournisseurs publics : leur précision peut varier selon les lieux.</p>
<h2>7. Réclamations et médiation</h2><p>Contact : {_v(E.get("email"))}. En cas de litige non résolu, vous pouvez recourir gratuitement au médiateur
de la consommation : {_v(E.get("mediateur"))}.</p>
<h2>8. Santé et sécurité</h2><p>L'application accompagne un effort physique réel. En cas de problème de santé, de reprise du sport ou de doute,
demandez l'avis de votre médecin avant de l'utiliser. Buvez régulièrement, aérez la pièce, et arrêtez-vous en cas de douleur, de vertige ou de malaise.
Les conseils affichés pendant une sortie sont généraux et ne remplacent pas un avis médical.</p>
<p>Le bouton SOS est une aide facultative pour prévenir un proche. Il ne remplace pas les services d'urgence (15 ou 112) : son fonctionnement dépend
de votre appareil, de votre réseau et des autorisations données, et l'envoi de l'alerte ne peut pas être garanti.</p>
<h2>9. Droit applicable</h2><p>Droit français.</p>''')
