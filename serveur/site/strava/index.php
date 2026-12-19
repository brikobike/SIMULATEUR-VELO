<?php
// (dossier /strava/ du site) Retour de Strava après « Autoriser » : renvoie le cycliste vers le serveur BRIKO-RIDE ULTRA,
// qui échange le code contre l'accès (le code secret Strava reste sur le serveur).
$q = isset($_SERVER['QUERY_STRING']) ? $_SERVER['QUERY_STRING'] : '';
header('Cache-Control: no-store');
header('Location: https://convertir.briko-bike.com/api/strava/callback' . ($q !== '' ? '?' . $q : ''), true, 302);
exit;
