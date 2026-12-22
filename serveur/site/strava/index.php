<?php
// (dossier /strava/ du site) Deux usages :
// 1. ?connecter=<numéro> : départ depuis une appli installée (Android, Windows, Mac…). L'appli ouvre cette adresse dans le
//    navigateur du système (elle n'est pas dans les adresses que l'appli garde chez elle), qui part vers Strava par le serveur.
// 2. Retour de Strava après « Autoriser » : renvoie le cycliste vers le serveur BRIKO-RIDE ULTRA,
//    qui échange le code contre l'accès (le code secret Strava reste sur le serveur).
header('Cache-Control: no-store');
$sid = isset($_GET['connecter']) ? (string)$_GET['connecter'] : '';
if (preg_match('/^[0-9a-f]{32}$/', $sid) && !isset($_GET['code']) && !isset($_GET['error'])) {
  header('Location: https://convertir.briko-bike.com/api/strava/auth?sid=' . $sid, true, 302);
  exit;
}
$q = isset($_SERVER['QUERY_STRING']) ? $_SERVER['QUERY_STRING'] : '';
header('Location: https://convertir.briko-bike.com/api/strava/callback' . ($q !== '' ? '?' . $q : ''), true, 302);
exit;
