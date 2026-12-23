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
if (!defined('AO_RELAY_SECRET') || strlen(AO_RELAY_SECRET) < 24) out(['ok' => false, 'error' => 'relais non configuré'], 503);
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
$h[] = 'MIME-Version: 1.0';
$h[] = 'Content-Type: multipart/alternative; boundary="' . $b . '"';
$h[] = 'X-Mailer: Avenir Origin';
if (!empty($m['unsub']) && preg_match('#^https://#', $m['unsub'])) { $h[] = 'List-Unsubscribe: <' . $clean($m['unsub']) . '>'; $h[] = 'List-Unsubscribe-Post: List-Unsubscribe=One-Click'; }
$body = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
      . "--$b\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html)) . "--$b--\r\n";
$toName = $clean(isset($m['to_name']) ? $m['to_name'] : '');
$ok = @mail($toName ? $enc($toName) . ' <' . $to . '>' : $to, $subject, $body, implode("\r\n", $h), '-f' . $from);
if (!$ok) out(['ok' => false, 'error' => 'envoi refusé par l\'hébergement'], 502);
out(['ok' => true]);
