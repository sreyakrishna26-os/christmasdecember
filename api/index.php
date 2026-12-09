<?php
require __DIR__ . '/config.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function out($a, $c = 200) { http_response_code($c); echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }

try {
  $opt = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
  $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';charset=utf8mb4';
  for ($i = 0; ; $i++) {              // waits for MySQL to finish starting (Docker)
    try { $pdo = new PDO($dsn, DB_USER, DB_PASS, $opt); break; }
    catch (Throwable $e) { if ($i >= 15) throw $e; sleep(1); }
  }
  $pdo->exec('CREATE DATABASE IF NOT EXISTS `' . DB_NAME . '` CHARACTER SET utf8mb4');
  $pdo->exec('USE `' . DB_NAME . '`');
  $pdo->exec('CREATE TABLE IF NOT EXISTS documents (
    collection VARCHAR(32) NOT NULL, doc_id VARCHAR(64) NOT NULL, data LONGTEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (collection, doc_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
} catch (Throwable $e) { out(['error' => 'Database connection failed. Check api/config.php'], 500); }

$action = $_GET['action'] ?? '';
$UP = dirname(__DIR__) . '/uploads/';

if ($action === 'upload') {
  if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) out(['error' => 'Upload failed (check the server upload size limit)'], 400);
  $f = $_FILES['file'];
  if ($f['size'] > 32 * 1048576) out(['error' => 'File is over 32 MB'], 400);
  $types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif',
            'video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov'];
  $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
  if (!isset($types[$mime])) out(['error' => 'File type not allowed'], 400);
  if (!is_dir($UP)) mkdir($UP, 0755, true);
  $id = bin2hex(random_bytes(12)) . '.' . $types[$mime];
  if (!move_uploaded_file($f['tmp_name'], $UP . $id)) out(['error' => 'Could not save file'], 500);
  out(['id' => $id]);
}

$in = json_decode(file_get_contents('php://input'), true) ?: [];
$c = $in['c'] ?? '';
$ok = ['media', 'info', 'quiz', 'answers'];

if ($action === 'unlink') {
  $id = $in['id'] ?? '';
  if (!preg_match('/^[a-f0-9]{24}\.(jpg|png|webp|gif|mp4|webm|mov)$/', $id)) out(['error' => 'Bad id'], 400);
  @unlink($UP . $id); out(['ok' => true]);
}

if (!in_array($c, $ok, true)) out(['error' => 'Unknown collection'], 400);
$id = (string)($in['id'] ?? '');
if ($id !== '' && !preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id)) out(['error' => 'Bad id'], 400);
$enc = fn($d) => json_encode($d, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);

try {
  switch ($action) {
    case 'list':
      $st = $pdo->prepare('SELECT doc_id, data FROM documents WHERE collection=? ORDER BY updated_at');
      $st->execute([$c]);
      $docs = [];
      foreach ($st as $r) $docs[] = ['id' => $r['doc_id'], 'data' => json_decode($r['data'])];
      out(['docs' => $docs]);
    case 'get':
      $st = $pdo->prepare('SELECT data FROM documents WHERE collection=? AND doc_id=?');
      $st->execute([$c, $id]); $r = $st->fetch();
      out(['data' => $r ? json_decode($r['data']) : null]);
    case 'add':
      $id = bin2hex(random_bytes(8));
    case 'set':
      if ($id === '') out(['error' => 'Missing id'], 400);
      $pdo->prepare('INSERT INTO documents (collection, doc_id, data) VALUES (?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)')
          ->execute([$c, $id, $enc($in['data'] ?? new stdClass)]);
      out(['id' => $id]);
    case 'update':
      $st = $pdo->prepare('SELECT data FROM documents WHERE collection=? AND doc_id=?');
      $st->execute([$c, $id]); $r = $st->fetch();
      $new = array_merge($r ? (json_decode($r['data'], true) ?: []) : [], (array)($in['data'] ?? []));
      $pdo->prepare('INSERT INTO documents (collection, doc_id, data) VALUES (?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)')
          ->execute([$c, $id, $enc($new)]);
      out(['id' => $id]);
    case 'delete':
      $pdo->prepare('DELETE FROM documents WHERE collection=? AND doc_id=?')->execute([$c, $id]);
      out(['ok' => true]);
  }
} catch (Throwable $e) { out(['error' => 'Database error'], 500); }
out(['error' => 'Unknown action'], 400);
