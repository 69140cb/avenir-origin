<?php
// Compatible PHP 5.6 à 8.x.
// Avenir Origin · dépôt des fiches techniques et notices produits dans www/docs/m/ (accès public en lecture :
// https://avenir-origin.com/docs/m/<fichier>). Écriture et suppression réservées :
//  - aux membres de l'équipe connectés (jeton de session Supabase vérifié auprès de Supabase + ao_is_member) ;
//  - au serveur Supabase (fonction ao-miidex), demande signée HMAC SHA-256 avec le secret partagé du relais e-mail.
// Seuls les fichiers PDF, LDT, IES et ZIP sont acceptés, 25 Mo au plus, avec un nom simple (lettres, chiffres, . _ -).
header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');
$origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if (preg_match('#^https://(www\.)?avenir-origin\.com$#', $origin)) {
  header('Access-Control-Allow-Origin: ' . $origin);
  header('Vary: Origin');
  header('Access-Control-Allow-Headers: authorization, content-type, x-ao-sign, x-ao-ts, x-ao-auth');
  header('Access-Control-Allow-Methods: POST, OPTIONS');
}
function out($a, $c = 200) { http_response_code($c); echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') out(['ok' => true]);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => false, 'error' => 'POST attendu'], 405);
@include __DIR__ . '/ao-config.php';
$SB_URL = 'https://zbubfzdisxzfiqvowrss.supabase.co';
$SB_KEY = 'sb_publishable_QohWzFNg329pLlsg7W3txg_jRgd6wQW'; // clé publique (la même que dans la page)
$MAX = 25000000;
$a = isset($_GET['a']) ? $_GET['a'] : '';
$name = isset($_GET['name']) ? (string)$_GET['name'] : '';
if (!in_array($a, ['put', 'del', 'ping'], true)) out(['ok' => false, 'error' => 'action inconnue'], 400);
if ($a !== 'ping' && !preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.(pdf|ldt|ies|zip)$/i', $name)) out(['ok' => false, 'error' => 'nom de fichier refusé (PDF, LDT, IES ou ZIP, lettres, chiffres, . _ -)'], 400);
$raw = $a === 'put' ? file_get_contents('php://input', false, null, 0, $MAX + 1) : '';
if (strlen($raw) > $MAX) out(['ok' => false, 'error' => 'fichier trop lourd (25 Mo au plus)'], 413);

function http_json($method, $url, $headers, $body = null) {
  if (function_exists('curl_init')) {
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 15]);
    if ($body !== null) curl_setopt($c, CURLOPT_POSTFIELDS, $body);
    $r = curl_exec($c); $code = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
    return [$code, $r === false ? null : json_decode($r, true)];
  }
  $ctx = stream_context_create(['http' => ['method' => $method, 'header' => implode("\r\n", $headers), 'content' => $body === null ? '' : $body, 'timeout' => 15, 'ignore_errors' => true]]);
  $r = @file_get_contents($url, false, $ctx); $code = 0;
  if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) $code = intval($m[1]);
  return [$code, $r === false ? null : json_decode($r, true)];
}

// 1. Serveur Supabase : signature HMAC de « action|nom|horodatage|sha256(contenu) »
$who = '';
$sig = isset($_SERVER['HTTP_X_AO_SIGN']) ? $_SERVER['HTTP_X_AO_SIGN'] : '';
if ($sig !== '') {
  if (!defined('AO_RELAY_SECRET') || strlen(AO_RELAY_SECRET) < 16) out(['ok' => false, 'error' => 'dépôt serveur non configuré'], 503);
  $ts = intval(isset($_SERVER['HTTP_X_AO_TS']) ? $_SERVER['HTTP_X_AO_TS'] : 0);
  if (abs(time() - $ts) > 300) out(['ok' => false, 'error' => 'demande expirée'], 401);
  $msg = $a . '|' . $name . '|' . $ts . '|' . hash('sha256', $raw);
  if (!hash_equals(hash_hmac('sha256', $msg, AO_RELAY_SECRET), $sig)) out(['ok' => false, 'error' => 'signature refusée'], 401);
  $who = 'serveur';
} else {
  // 2. Membre de l'équipe connecté : jeton de session vérifié par Supabase, puis droit « équipe »
  $auth = isset($_SERVER['HTTP_AUTHORIZATION']) ? $_SERVER['HTTP_AUTHORIZATION'] : (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION']) ? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] : '');
  if ($auth === '' && isset($_SERVER['HTTP_X_AO_AUTH'])) $auth = 'Bearer ' . $_SERVER['HTTP_X_AO_AUTH']; // OVH mutualisé peut retirer l'en-tête Authorization
  if (!preg_match('/^Bearer\s+([A-Za-z0-9._-]{20,})$/', $auth, $mm)) out(['ok' => false, 'error' => 'connexion requise'], 401);
  $h = ['apikey: ' . $SB_KEY, 'Authorization: Bearer ' . $mm[1], 'Content-Type: application/json'];
  list($c1, $u) = http_json('GET', $SB_URL . '/auth/v1/user', $h);
  if ($c1 !== 200 || !is_array($u) || empty($u['id'])) out(['ok' => false, 'error' => 'session expirée : reconnectez-vous'], 401);
  list($c2, $isM) = http_json('POST', $SB_URL . '/rest/v1/rpc/ao_is_member', $h, '{}');
  if ($c2 !== 200 || $isM !== true) out(['ok' => false, 'error' => 'accès réservé à l\'équipe'], 403);
  $who = 'equipe';
}
if ($a === 'ping') out(['ok' => true, 'who' => $who, 'php' => PHP_VERSION]);

$dir = dirname(__DIR__) . '/docs/m';
if (!is_dir($dir) && !@mkdir($dir, 0755, true)) out(['ok' => false, 'error' => 'dossier docs/m introuvable'], 500);
$file = $dir . '/' . $name;
if ($a === 'del') {
  if (is_file($file) && !@unlink($file)) out(['ok' => false, 'error' => 'suppression impossible'], 500);
  out(['ok' => true, 'path' => 'm/' . $name]);
}
// put
if (strlen($raw) < 100) out(['ok' => false, 'error' => 'fichier vide'], 400);
$ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
if ($ext === 'pdf' && substr($raw, 0, 4) !== '%PDF') out(['ok' => false, 'error' => 'ce fichier n\'est pas un PDF'], 400);
if ($ext === 'zip' && substr($raw, 0, 2) !== 'PK') out(['ok' => false, 'error' => 'ce fichier n\'est pas un ZIP'], 400);
if (($ext === 'ldt' || $ext === 'ies') && preg_match('/<\?php|<script/i', $raw)) out(['ok' => false, 'error' => 'contenu refusé'], 400);
$over = isset($_GET['upsert']) && $_GET['upsert'] === '1';
if (is_file($file) && !$over) out(['ok' => false, 'error' => 'un fichier porte déjà ce nom'], 409);
$tmp = $file . '.part' . getmypid();
if (@file_put_contents($tmp, $raw) === false || !@rename($tmp, $file)) { @unlink($tmp); out(['ok' => false, 'error' => 'écriture impossible'], 500); }
@chmod($file, 0644);
out(['ok' => true, 'path' => 'm/' . $name, 'size' => strlen($raw), 'url' => 'https://avenir-origin.com/docs/m/' . rawurlencode($name)]);
