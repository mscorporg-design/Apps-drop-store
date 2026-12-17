<?php
declare(strict_types=1);

require_once __DIR__ . '/storage.php';

function build_manifest_plist_xml(array $app, string $httpsBase): string {
    $slug = rawurlencode((string) $app['slug']);
    $ipaFile = rawurlencode((string) $app['ipaFileName']);
    $ipaUrl = $httpsBase . '/uploads/' . $slug . '/' . $ipaFile;
    $iconUrl = (string) ($app['iconUrl'] ?? '');
    if ($iconUrl !== '' && strpos($iconUrl, 'https://') !== 0) {
        $iconUrl = $httpsBase . '/' . ltrim($iconUrl, '/');
    }

    $esc = static fn(string $v): string => htmlspecialchars($v, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    $iconXml = '';
    if ($iconUrl !== '') {
        $iconXml = '
        <dict>
          <key>kind</key>
          <string>display-image</string>
          <key>url</key>
          <string>' . $esc($iconUrl) . '</string>
        </dict>
        <dict>
          <key>kind</key>
          <string>full-size-image</string>
          <key>url</key>
          <string>' . $esc($iconUrl) . '</string>
        </dict>';
    }

    return '<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key>
          <string>software-package</string>
          <key>url</key>
          <string>' . $esc($ipaUrl) . '</string>
        </dict>' . $iconXml . '
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>' . $esc((string) $app['bundleId']) . '</string>
        <key>bundle-version</key>
        <string>' . $esc((string) $app['versionName']) . '</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>' . $esc((string) $app['name']) . '</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
';
}

if (basename(__FILE__) === basename($_SERVER['SCRIPT_FILENAME'] ?? '')) {
    $slug = sanitize_slug((string) ($_GET['app'] ?? ''));
    $apps = load_all_apps(true);
    $target = null;
    foreach ($apps as $a) {
        if (($a['slug'] ?? '') === $slug) {
            $target = $a;
            break;
        }
    }
    if ($target === null || empty($target['ipaFileName'])) {
        http_response_code(404);
        exit('iOS IPA build not found.');
    }
    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: no-store');
    echo build_manifest_plist_xml($target, app_https_base_url());
}
