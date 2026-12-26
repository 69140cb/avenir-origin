<?php
// Compatible PHP 5.6 à 8.x (l'hébergement peut encore être réglé sur une ancienne version pour l'ancien Dolibarr).
// Avenir Origin · relais d'envoi des e-mails par l'hébergement OVH (adresse contact@avenir-origin.com).
// Appelé seulement par la fonction Supabase « ao-mail » : chaque demande est signée (HMAC SHA-256) avec le secret
// partagé, gardé dans ao-config.php (créé au déploiement depuis le secret GitHub MAIL_RELAY_SECRET, jamais dans le dépôt).
header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
function out($a, $c = 200) { http_response_code($c); echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => false, 'error' => 'POST attendu'], 405);
@include __DIR__ . '/ao-config.php';
if (!defined('AO_RELAY_SECRET') || strlen(AO_RELAY_SECRET) < 16) out(['ok' => false, 'error' => 'relais non configuré'], 503);
$raw = file_get_contents('php://input');
if (strlen($raw) > 900000) out(['ok' => false, 'error' => 'trop lourd'], 413);
$sig = isset($_SERVER['HTTP_X_AO_SIGN']) ? $_SERVER['HTTP_X_AO_SIGN'] : '';
if (!hash_equals(hash_hmac('sha256', $raw, AO_RELAY_SECRET), $sig)) out(['ok' => false, 'error' => 'signature refusée'], 401);
$m = json_decode($raw, true);
if (!is_array($m) || abs(time() - intval(isset($m['ts']) ? $m['ts'] : 0)) > 300) out(['ok' => false, 'error' => 'demande expirée'], 401);
$DOM = defined('AO_MAIL_DOMAIN') ? AO_MAIL_DOMAIN : 'avenir-origin.com';
$DEF = defined('AO_MAIL_FROM') ? AO_MAIL_FROM : 'contact@' . $DOM;
if (!empty($m['ping'])) out(['ok' => true, 'from' => $DEF, 'php' => PHP_VERSION]);
$clean = function ($s) { return trim(preg_replace('/[\r\n]+/', ' ', (string)$s)); };
$to = $clean(isset($m['to']) ? $m['to'] : '');
if (!filter_var($to, FILTER_VALIDATE_EMAIL)) out(['ok' => false, 'error' => 'destinataire invalide'], 400);
$from = strtolower($clean(isset($m['from']) ? $m['from'] : $DEF));
if (!filter_var($from, FILTER_VALIDATE_EMAIL) || substr($from, -strlen('@' . $DOM)) !== '@' . $DOM) $from = $DEF; // seulement une adresse du domaine
$enc = function ($s) { $s = (string)$s; return preg_match('/[^\x20-\x7e]/', $s) ? '=?UTF-8?B?' . base64_encode($s) . '?=' : $s; };
$fromName = $clean(isset($m['from_name']) ? $m['from_name'] : 'Avenir Origin');
$replyTo = $clean(isset($m['reply_to']) ? $m['reply_to'] : '');
$subject = $enc($clean(isset($m['subject']) ? $m['subject'] : ''));
$html = (string)(isset($m['html']) ? $m['html'] : '');
$text = trim(html_entity_decode(strip_tags(preg_replace('/<(br|\/p|\/div|\/tr|\/h\d)[^>]*>/i', "\n", $html)), ENT_QUOTES, 'UTF-8'));
$b = 'ao' . (function_exists('random_bytes') ? bin2hex(random_bytes(12)) : md5(uniqid('', true)));
$h = [];
$h[] = 'From: ' . $enc($fromName) . ' <' . $from . '>';
if ($replyTo && filter_var($replyTo, FILTER_VALIDATE_EMAIL)) $h[] = 'Reply-To: ' . $replyTo;
// Copie et copie cachée (adresses validées)
$lst = function ($s) use ($clean) { $o = []; foreach (preg_split('/[,;]+/', $clean($s)) as $x) { $x = trim($x); if ($x !== '' && filter_var($x, FILTER_VALIDATE_EMAIL)) $o[] = $x; } return array_slice($o, 0, 10); };
$cc = $lst(isset($m['cc']) ? $m['cc'] : ''); $bcc = $lst(isset($m['bcc']) ? $m['bcc'] : '');
if ($cc) $h[] = 'Cc: ' . implode(', ', $cc);
if ($bcc) $h[] = 'Bcc: ' . implode(', ', $bcc);
// Pièces jointes : liens signés vers le stockage Supabase du projet, téléchargés ici (15 Mo au total au plus)
$atts = [];
if (!empty($m['att']) && is_array($m['att'])) {
  $tot = 0;
  foreach (array_slice($m['att'], 0, 12) as $a) {
    $u = isset($a['url']) ? (string)$a['url'] : '';
    // Fiches produits hébergées ici même (www/docs/m/) : lues directement sur le disque
    if (preg_match('#^https://(www\.)?avenir-origin\.com/docs/m/([A-Za-z0-9][A-Za-z0-9._-]{0,150}\.(pdf|ldt|ies|zip))$#i', $u, $dm)) {
      $f = dirname(__DIR__) . '/docs/m/' . $dm[2];
      $data = is_file($f) ? @file_get_contents($f) : false;
    } else {
    if (!preg_match('#^https://zbubfzdisxzfiqvowrss\.supabase\.co/storage/v1/object/sign/#', $u)) continue;
    $data = false;
    if (function_exists('curl_init')) { $c = curl_init($u); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => 40, CURLOPT_SSL_VERIFYPEER => true]); $data = curl_exec($c); $code = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c); if ($code !== 200) $data = false; }
    else { $data = @file_get_contents($u); }
    }
    if ($data === false || $data === '') out(['ok' => false, 'error' => 'pièce jointe introuvable : ' . (isset($a['name']) ? $a['name'] : '')], 502);
    $tot += strlen($data); if ($tot > 15 * 1048576) out(['ok' => false, 'error' => 'pièces jointes trop lourdes (15 Mo au plus)'], 413);
    $nm = preg_replace('/[\r\n"\\\\]+/', '', isset($a['name']) ? (string)$a['name'] : 'document.pdf');
    $mime = preg_match('/\.pdf$/i', $nm) ? 'application/pdf' : 'application/octet-stream';
    $atts[] = [$nm, $mime, $data];
  }
}
$h[] = 'MIME-Version: 1.0';
$bm = 'am' . substr($b, 2);
$h[] = $atts ? 'Content-Type: multipart/mixed; boundary="' . $bm . '"' : 'Content-Type: multipart/alternative; boundary="' . $b . '"';
$h[] = 'X-Mailer: Avenir Origin';
if (!empty($m['unsub']) && preg_match('#^https://#', $m['unsub'])) { $h[] = 'List-Unsubscribe: <' . $clean($m['unsub']) . '>'; $h[] = 'List-Unsubscribe-Post: List-Unsubscribe=One-Click'; }
$body = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
      . "--$b\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html)) . "--$b--\r\n";
if ($atts) {
  $mix = "--$bm\r\nContent-Type: multipart/alternative; boundary=\"$b\"\r\n\r\n" . $body;
  foreach ($atts as $x) { $mix .= "--$bm\r\nContent-Type: {$x[1]}; name=\"" . $enc($x[0]) . "\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"" . $enc($x[0]) . "\"\r\n\r\n" . chunk_split(base64_encode($x[2])); }
  $body = $mix . "--$bm--\r\n";
}
$toName = $clean(isset($m['to_name']) ? $m['to_name'] : '');
$ok = @mail($toName ? $enc($toName) . ' <' . $to . '>' : $to, $subject, $body, implode("\r\n", $h), '-f' . $from);
if (!$ok) out(['ok' => false, 'error' => 'envoi refusé par l\'hébergement'], 502);
out(['ok' => true]);
