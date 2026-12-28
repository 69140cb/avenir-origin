<?php
// Compatible PHP 5.6 à 8.x.
// Avenir Origin · relais vers la plateforme agréée SUPER PDP (réception des factures électroniques).
// Les identifiants de connexion (client_id / client_secret) sont collés par le dirigeant dans la gestion,
// envoyés ici une seule fois, puis gardés chiffrés sur l'hébergement, hors du site public. Ils ne sont
// jamais renvoyés vers la page. Accès réservé aux membres de l'équipe connectés (jeton Supabase vérifié).
// Actions : status, save, forget, list (factures reçues), file (fichier d'une facture).
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');
$origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if (preg_match('#^https://(www\.)?avenir-origin\.com$#', $origin)) {
  header('Access-Control-Allow-Origin: ' . $origin);
  header('Vary: Origin');
  header('Access-Control-Allow-Headers: authorization, content-type, x-ao-auth');
  header('Access-Control-Allow-Methods: POST, OPTIONS');
}
function out($a, $c = 200) { http_response_code($c); header('Content-Type: application/json; charset=utf-8'); echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') out(['ok' => true]);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => false, 'error' => 'POST attendu'], 405);
@include __DIR__ . '/ao-config.php';
$SB_URL = 'https://zbubfzdisxzfiqvowrss.supabase.co';
$SB_KEY = 'sb_publishable_QohWzFNg329pLlsg7W3txg_jRgd6wQW'; // clé publique (la même que dans la page)
$API = 'https://api.superpdp.tech';
$a = isset($_GET['a']) ? $_GET['a'] : '';
if (!in_array($a, ['status', 'save', 'forget', 'list', 'get', 'file'], true)) out(['ok' => false, 'error' => 'action inconnue'], 400);

function http_req($method, $url, $headers, $body = null, $raw = false) {
  if (function_exists('curl_init')) {
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 25, CURLOPT_HEADER => true]);
    if ($body !== null) curl_setopt($c, CURLOPT_POSTFIELDS, $body);
    $r = curl_exec($c); $code = curl_getinfo($c, CURLINFO_HTTP_CODE); $hs = curl_getinfo($c, CURLINFO_HEADER_SIZE); curl_close($c);
    if ($r === false) return [0, null, ''];
    $hdr = substr($r, 0, $hs); $b = substr($r, $hs); $ct = preg_match('/^content-type:\s*([^\r\n;]+)/mi', $hdr, $m) ? trim($m[1]) : '';
    return [$code, $raw ? $b : json_decode($b, true), $ct];
  }
  $ctx = stream_context_create(['http' => ['method' => $method, 'header' => implode("\r\n", $headers), 'content' => $body === null ? '' : $body, 'timeout' => 25, 'ignore_errors' => true]]);
  $r = @file_get_contents($url, false, $ctx); $code = 0; $ct = '';
  if (isset($http_response_header)) foreach ($http_response_header as $i => $h) { if ($i === 0 && preg_match('/\s(\d{3})\s/', $h, $m)) $code = intval($m[1]); if (preg_match('/^content-type:\s*([^;]+)/i', $h, $m)) $ct = trim($m[1]); }
  return [$code, $r === false ? null : ($raw ? $r : json_decode($r, true)), $ct];
}

// 1. Membre de l'équipe connecté
$auth = isset($_SERVER['HTTP_AUTHORIZATION']) ? $_SERVER['HTTP_AUTHORIZATION'] : (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION']) ? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] : '');
  if ($auth === '' && isset($_SERVER['HTTP_X_AO_AUTH'])) $auth = 'Bearer ' . $_SERVER['HTTP_X_AO_AUTH']; // OVH mutualisé peut retirer l'en-tête Authorization
if (!preg_match('/^Bearer\s+([A-Za-z0-9._-]{20,})$/', $auth, $mm)) out(['ok' => false, 'error' => 'connexion requise'], 401);
$h = ['apikey: ' . $SB_KEY, 'Authorization: Bearer ' . $mm[1], 'Content-Type: application/json'];
list($c1, $u) = http_req('GET', $SB_URL . '/auth/v1/user', $h);
if ($c1 !== 200 || !is_array($u) || empty($u['id'])) out(['ok' => false, 'error' => 'session expirée : reconnectez-vous'], 401);
list($c2, $isM) = http_req('POST', $SB_URL . '/rest/v1/rpc/ao_is_member', $h, '{}');
if ($c2 !== 200 || $isM !== true) out(['ok' => false, 'error' => 'accès réservé à l\'équipe'], 403);

// 2. Coffre : fichier chiffré hors du site public (dossier personnel de l'hébergement), sinon dossier protégé
function vault_dir() {
  $cands = [dirname(dirname(__DIR__)) . '/.ao-private', dirname(__DIR__) . '/api/.private'];
  foreach ($cands as $d) {
    if (is_dir($d) || @mkdir($d, 0700, true)) {
      if (strpos($d, '/api/.private') !== false && !is_file($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "Require all denied\nDeny from all\n");
      if (is_writable($d)) return $d;
    }
  }
  return null;
}
function vkey() { $s = defined('AO_RELAY_SECRET') ? AO_RELAY_SECRET : ''; return hash('sha256', 'ao-superpdp|' . $s . '|' . __FILE__, true); }
function vault_read() {
  $d = vault_dir(); if (!$d || !is_file($d . '/superpdp.dat')) return null;
  $raw = base64_decode(@file_get_contents($d . '/superpdp.dat'));
  if (!$raw || strlen($raw) < 40 || !function_exists('openssl_decrypt')) return null;
  $iv = substr($raw, 0, 16); $mac = substr($raw, 16, 32); $ct = substr($raw, 48);
  if (!hash_equals(hash_hmac('sha256', $iv . $ct, vkey(), true), $mac)) return null;
  $j = openssl_decrypt($ct, 'aes-256-cbc', vkey(), OPENSSL_RAW_DATA, $iv);
  $v = json_decode($j, true); return is_array($v) ? $v : null;
}
function vault_write($v) {
  $d = vault_dir(); if (!$d) return false;
  if (!function_exists('openssl_encrypt')) return false;
  $iv = openssl_random_pseudo_bytes(16); $ct = openssl_encrypt(json_encode($v), 'aes-256-cbc', vkey(), OPENSSL_RAW_DATA, $iv);
  $mac = hash_hmac('sha256', $iv . $ct, vkey(), true);
  $ok = @file_put_contents($d . '/superpdp.dat', base64_encode($iv . $mac . $ct)) !== false; @chmod($d . '/superpdp.dat', 0600); return $ok;
}
function get_token($API, &$v, $force = false) {
  if (!$force && !empty($v['tok']) && !empty($v['exp']) && $v['exp'] > time() + 60) return $v['tok'];
  list($c, $j) = http_req('POST', $API . '/oauth2/token', ['Content-Type: application/x-www-form-urlencoded'], http_build_query(['grant_type' => 'client_credentials', 'client_id' => $v['id'], 'client_secret' => $v['secret']]));
  if ($c !== 200 || empty($j['access_token'])) return null;
  $v['tok'] = $j['access_token']; $v['exp'] = time() + (isset($j['expires_in']) ? intval($j['expires_in']) : 3000); vault_write($v);
  return $v['tok'];
}
function api_get($API, &$v, $path, $raw = false) {
  $t = get_token($API, $v); if (!$t) return [401, null, ''];
  $r = http_req('GET', $API . $path, ['Authorization: Bearer ' . $t, 'Accept: ' . ($raw ? '*/*' : 'application/json')], null, $raw);
  if ($r[0] === 401) { $t = get_token($API, $v, true); if (!$t) return [401, null, '']; $r = http_req('GET', $API . $path, ['Authorization: Bearer ' . $t, 'Accept: ' . ($raw ? '*/*' : 'application/json')], null, $raw); }
  return $r;
}

if ($a === 'save') {
  $in = json_decode(file_get_contents('php://input', false, null, 0, 20000), true);
  $id = isset($in['client_id']) ? trim((string)$in['client_id']) : ''; $sec = isset($in['client_secret']) ? trim((string)$in['client_secret']) : '';
  if (strlen($id) < 4 || strlen($sec) < 8 || strlen($id) > 300 || strlen($sec) > 500) out(['ok' => false, 'error' => 'identifiant ou clé secrète incomplet'], 400);
  if (!vault_dir() || !function_exists('openssl_encrypt')) out(['ok' => false, 'error' => 'coffre indisponible sur l\'hébergement'], 500);
  $v = ['id' => $id, 'secret' => $sec, 'by' => isset($u['email']) ? $u['email'] : '', 'at' => date('c')];
  if (!get_token($API, $v, true)) out(['ok' => false, 'error' => 'SUPER PDP refuse ces identifiants : vérifiez l\'identifiant (client_id) et la clé secrète (client_secret) de l\'application'], 400);
  list($c, $me) = api_get($API, $v, '/v1.beta/companies/me');
  if (!vault_write($v)) out(['ok' => false, 'error' => 'enregistrement impossible sur l\'hébergement'], 500);
  out(['ok' => true, 'company' => is_array($me) ? (isset($me['formal_name']) ? $me['formal_name'] : '') : '', 'siren' => is_array($me) && isset($me['number']) ? $me['number'] : '']);
}
if ($a === 'forget') { $d = vault_dir(); if ($d && is_file($d . '/superpdp.dat')) @unlink($d . '/superpdp.dat'); out(['ok' => true]); }

$v = vault_read();
if ($a === 'status') {
  if (!$v) out(['ok' => true, 'configured' => false]);
  list($c, $me) = api_get($API, $v, '/v1.beta/companies/me');
  out(['ok' => true, 'configured' => true, 'reachable' => $c === 200, 'env' => is_array($me) && isset($me['env']) ? $me['env'] : '', 'company' => is_array($me) && isset($me['formal_name']) ? $me['formal_name'] : '', 'by' => isset($v['by']) ? $v['by'] : '', 'at' => isset($v['at']) ? $v['at'] : '']);
}
if (!$v) out(['ok' => false, 'error' => 'SUPER PDP n\'est pas encore connecté : collez vos identifiants dans Conformité & e-facturation'], 409);

if ($a === 'list') {
  $after = isset($_GET['after']) ? max(0, intval($_GET['after'])) : 0;
  $q = '/v1.beta/invoices?direction=in&order=asc&limit=50&expand[]=en_invoice&expand[]=en_invoice.seller&expand[]=en_invoice.lines&expand[]=en_invoice.vat_break_down&expand[]=en_invoice.invoice' . ($after ? '&starting_after_id=' . $after : '');
  list($c, $j) = api_get($API, $v, $q);
  if ($c !== 200 || !is_array($j)) out(['ok' => false, 'error' => 'SUPER PDP ne répond pas (code ' . $c . ')'], 502);
  out(['ok' => true, 'data' => isset($j['data']) ? $j['data'] : [], 'has_after' => !empty($j['has_after'])]);
}
if ($a === 'get') {
  $id = isset($_GET['id']) ? intval($_GET['id']) : 0; if ($id <= 0) out(['ok' => false, 'error' => 'facture inconnue'], 400);
  list($c, $j) = api_get($API, $v, '/v1.beta/invoices/' . $id . '?expand[]=en_invoice&expand[]=en_invoice.seller&expand[]=en_invoice.lines&expand[]=en_invoice.vat_break_down&expand[]=en_invoice.invoice');
  if ($c !== 200 || !is_array($j)) out(['ok' => false, 'error' => 'facture indisponible (code ' . $c . ')'], 502);
  out(['ok' => true, 'invoice' => $j]);
}
if ($a === 'file') {
  $id = isset($_GET['id']) ? intval($_GET['id']) : 0; if ($id <= 0) out(['ok' => false, 'error' => 'facture inconnue'], 400);
  list($c, $b, $ct) = api_get($API, $v, '/v1.beta/invoices/' . $id . '/download', true);
  if ($c !== 200 || !$b) out(['ok' => false, 'error' => 'fichier indisponible (code ' . $c . ')'], 502);
  $isPdf = substr($b, 0, 4) === '%PDF';
  http_response_code(200);
  header('Content-Type: ' . ($isPdf ? 'application/pdf' : 'application/xml'));
  header('Content-Disposition: attachment; filename="superpdp-' . $id . ($isPdf ? '.pdf' : '.xml') . '"');
  echo $b; exit;
}
