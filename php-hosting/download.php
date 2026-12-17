<?php
declare(strict_types=1);

require_once __DIR__ . '/storage.php';

$slug = sanitize_slug((string) ($_GET['app'] ?? ''));
$platform = strtolower((string) ($_GET['platform'] ?? 'android'));

if ($slug === '' || ($platform !== 'android' && $platform !== 'ios')) {
    http_response_code(400);
    exit('Invalid app or platform parameter.');
}

$apps = load_all_apps(true);
$target = null;
foreach ($apps as $a) {
    if (($a['slug'] ?? '') === $slug) {
        $target = $a;
        break;
    }
}

if ($target === null) {
    http_response_code(404);
    exit('App not found.');
}

$fileName = $platform === 'android' ? ($target['apkFileName'] ?? '') : ($target['ipaFileName'] ?? '');
if ($fileName === '') {
    http_response_code(404);
    exit('Requested binary is not uploaded.');
}

$baseDir = realpath(UPLOADS_DIR . '/' . $slug);
$filePath = $baseDir !== false ? realpath($baseDir . '/' . basename($fileName)) : false;
if ($baseDir === false || $filePath === false || strpos($filePath, $baseDir . DIRECTORY_SEPARATOR) !== 0 || !is_file($filePath)) {
    http_response_code(404);
    exit('Binary file missing.');
}

increment_download_count($slug);

$ext = $platform === 'android' ? 'apk' : 'ipa';
$mime = $platform === 'android'
    ? 'application/vnd.android.package-archive'
    : 'application/octet-stream';
$downloadName = sprintf('%s-%s.%s', $slug, preg_replace('/[^a-zA-Z0-9._-]/', '_', (string) $target['versionName']), $ext);

header('Content-Type: ' . $mime);
header('Content-Disposition: attachment; filename="' . $downloadName . '"');
header('Content-Length: ' . (string) filesize($filePath));
header('X-Content-Type-Options: nosniff');
readfile($filePath);
exit;
