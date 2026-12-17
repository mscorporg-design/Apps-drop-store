<?php
declare(strict_types=1);

session_start();
require_once __DIR__ . '/storage.php';
require_once __DIR__ . '/manifest.php';

$authFile = DATA_DIR . '/admin_auth.json';

function is_admin_authenticated(): bool {
    return !empty($_SESSION['appdrop_admin_ok']);
}

function verify_admin_secret(string $candidate, string $authFile): bool {
    if (ADMIN_PASSWORD_HASH !== '') {
        return password_verify($candidate, ADMIN_PASSWORD_HASH);
    }
    if (ADMIN_PASSWORD_ENV !== '') {
        return hash_equals(ADMIN_PASSWORD_ENV, $candidate);
    }
    if (file_exists($authFile)) {
        $data = json_decode((string) file_get_contents($authFile), true);
        if (!empty($data['hash'])) {
            return password_verify($candidate, (string) $data['hash']);
        }
    }
    return false;
}

if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(24));
}

$error = '';
$notice = '';
$needsSetup = (ADMIN_PASSWORD_HASH === '' && ADMIN_PASSWORD_ENV === '' && !file_exists($authFile));

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $csrf = (string) ($_POST['csrf_token'] ?? '');
    if (!hash_equals($_SESSION['csrf_token'], $csrf)) {
        $error = 'Invalid session token. Reload and try again.';
    } else {
        $action = (string) ($_POST['action'] ?? '');
        if ($action === 'claim' && $needsSetup) {
            $pw = (string) ($_POST['password'] ?? '');
            if (strlen($pw) < 6) {
                $error = 'Choose a password with at least 6 characters.';
            } else {
                file_put_contents($authFile, json_encode(['hash' => password_hash($pw, PASSWORD_DEFAULT)]), LOCK_EX);
                $_SESSION['appdrop_admin_ok'] = true;
                $needsSetup = false;
            }
        } elseif ($action === 'login') {
            $pw = (string) ($_POST['password'] ?? '');
            if (verify_admin_secret($pw, $authFile)) {
                session_regenerate_id(true);
                $_SESSION['appdrop_admin_ok'] = true;
            } else {
                $error = 'Incorrect password.';
            }
        } elseif ($action === 'logout') {
            $_SESSION = [];
            session_destroy();
            header('Location: /admin.php');
            exit;
        } elseif ($action === 'save_app' && is_admin_authenticated()) {
            $name = trim((string) ($_POST['name'] ?? ''));
            $slug = sanitize_slug((string) ($_POST['slug'] ?: $name));
            $containsAdsRaw = trim((string) ($_POST['containsAds'] ?? ''));
            $iarcDefaults = [
                '3+' => ['ios' => '4+', 'desc' => 'Suitable for all age groups', 'interactive' => 'No In-App Purchases'],
                '7+' => ['ios' => '7+', 'desc' => 'Mild Fantasy or Cartoon Violence', 'interactive' => 'Users Interact'],
                '12+' => ['ios' => '12+', 'desc' => 'Moderate Violence or Mild Language', 'interactive' => 'Users Interact, In-App Purchases'],
                '16+' => ['ios' => '16+', 'desc' => 'Strong Violence or Mature Themes', 'interactive' => 'Users Interact, In-App Purchases'],
                '18+' => ['ios' => '18+', 'desc' => 'Extreme Violence', 'interactive' => 'Users Interact, In-App Purchases'],
            ];
            $rawRating = trim((string) ($_POST['contentRating'] ?? '3+'));
            $contentRating = isset($iarcDefaults[$rawRating]) ? $rawRating : '3+';
            $iosAgeRating = $iarcDefaults[$contentRating]['ios'];
            $contentDescriptors = trim((string) ($_POST['contentDescriptors'] ?? '')) ?: $iarcDefaults[$contentRating]['desc'];
            $interactiveElements = trim((string) ($_POST['interactiveElements'] ?? '')) ?: $iarcDefaults[$contentRating]['interactive'];

            if ($name === '' || $slug === '') {
                $error = 'App Name and valid slug are required.';
            } elseif ($containsAdsRaw !== '0' && $containsAdsRaw !== '1') {
                $error = 'Please specify whether this app contains ads or has no ads.';
            } else {
                $apps = load_all_apps(true);
                $existing = null;
                foreach ($apps as $a) {
                    if (($a['slug'] ?? '') === $slug) {
                        $existing = $a;
                        break;
                    }
                }
                $appDir = UPLOADS_DIR . '/' . $slug;
                if (!is_dir($appDir)) {
                    mkdir($appDir, 0755, true);
                }

                $iconUrl = $existing['iconUrl'] ?? '';
                if (!empty($_FILES['icon']['tmp_name'])) {
                    $ext = strtolower(pathinfo((string) $_FILES['icon']['name'], PATHINFO_EXTENSION));
                    if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp'], true)) {
                        $error = 'Icon must be PNG, JPG, or WEBP.';
                    } else {
                        $iconName = 'icon-' . time() . '.' . $ext;
                        move_uploaded_file($_FILES['icon']['tmp_name'], $appDir . '/' . $iconName);
                        $iconUrl = '/uploads/' . $slug . '/' . $iconName;
                    }
                }

                $screenshots = $existing['screenshots'] ?? [];
                if (!empty($_FILES['screenshots']['tmp_name'][0]) && $error === '') {
                    foreach ($_FILES['screenshots']['tmp_name'] as $idx => $tmp) {
                        if ($tmp === '') continue;
                        $ext = strtolower(pathinfo((string) $_FILES['screenshots']['name'][$idx], PATHINFO_EXTENSION));
                        if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp'], true)) continue;
                        $scName = 'screen-' . time() . '-' . $idx . '.' . $ext;
                        move_uploaded_file($tmp, $appDir . '/' . $scName);
                        $screenshots[] = '/uploads/' . $slug . '/' . $scName;
                    }
                }

                $versionName = trim((string) ($_POST['versionName'] ?? '1.0.0')) ?: '1.0.0';
                $versionCode = max(1, (int) ($_POST['versionCode'] ?? 1));

                $apkFileName = $existing['apkFileName'] ?? null;
                $apkSizeMb = $existing['apkSizeMb'] ?? null;
                if (!empty($_FILES['apkFile']['tmp_name']) && $error === '') {
                    $ext = strtolower(pathinfo((string) $_FILES['apkFile']['name'], PATHINFO_EXTENSION));
                    if ($ext !== 'apk') {
                        $error = 'Android upload must end with .apk';
                    } else {
                        $apkFileName = $slug . '-' . preg_replace('/[^a-zA-Z0-9._-]/', '_', $versionName) . '.apk';
                        $dest = $appDir . '/' . $apkFileName;
                        move_uploaded_file($_FILES['apkFile']['tmp_name'], $dest);
                        $apkSizeMb = round(filesize($dest) / (1024 * 1024), 2);
                    }
                }

                $ipaFileName = $existing['ipaFileName'] ?? null;
                $ipaSizeMb = $existing['ipaSizeMb'] ?? null;
                if (!empty($_FILES['ipaFile']['tmp_name']) && $error === '') {
                    $ext = strtolower(pathinfo((string) $_FILES['ipaFile']['name'], PATHINFO_EXTENSION));
                    if ($ext !== 'ipa') {
                        $error = 'iOS upload must end with .ipa';
                    } else {
                        $ipaFileName = $slug . '-' . preg_replace('/[^a-zA-Z0-9._-]/', '_', $versionName) . '.ipa';
                        $dest = $appDir . '/' . $ipaFileName;
                        move_uploaded_file($_FILES['ipaFile']['tmp_name'], $dest);
                        $ipaSizeMb = round(filesize($dest) / (1024 * 1024), 2);
                    }
                }

                if ($error === '') {
                    $history = $existing['releaseHistory'] ?? [];
                    array_unshift($history, [
                        'id' => 'rel-' . bin2hex(random_bytes(4)),
                        'versionName' => $versionName,
                        'versionCode' => $versionCode,
                        'releaseDate' => date('Y-m-d'),
                        'notes' => trim((string) ($_POST['whatsNew'] ?? '')),
                        'apkFileName' => $apkFileName,
                        'apkSizeMb' => $apkSizeMb,
                        'ipaFileName' => $ipaFileName,
                        'ipaSizeMb' => $ipaSizeMb,
                    ]);

                    $record = [
                        'slug' => $slug,
                        'name' => $name,
                        'subtitle' => trim((string) ($_POST['subtitle'] ?? '')),
                        'developer' => trim((string) ($_POST['developer'] ?? '')),
                        'bundleId' => trim((string) ($_POST['bundleId'] ?? '')),
                        'versionName' => $versionName,
                        'versionCode' => $versionCode,
                        'category' => trim((string) ($_POST['category'] ?? 'Utilities')),
                        'contentRating' => $contentRating,
                        'iosAgeRating' => $iosAgeRating,
                        'contentDescriptors' => $contentDescriptors,
                        'interactiveElements' => $interactiveElements,
                        'containsAds' => $containsAdsRaw === '1',
                        'languages' => trim((string) ($_POST['languages'] ?? 'EN')),
                        'shortDescription' => trim((string) ($_POST['shortDescription'] ?? '')),
                        'fullDescription' => trim((string) ($_POST['fullDescription'] ?? '')),
                        'whatsNew' => trim((string) ($_POST['whatsNew'] ?? '')),
                        'updatedAt' => date('Y-m-d'),
                        'status' => ($_POST['status'] ?? 'live') === 'draft' ? 'draft' : 'live',
                        'iconUrl' => $iconUrl,
                        'screenshots' => $screenshots,
                        'apkFileName' => $apkFileName,
                        'apkSizeMb' => $apkSizeMb,
                        'ipaFileName' => $ipaFileName,
                        'ipaSizeMb' => $ipaSizeMb,
                        'testFlightUrl' => trim((string) ($_POST['testFlightUrl'] ?? '')) ?: null,
                        'pwaUrl' => trim((string) ($_POST['pwaUrl'] ?? '')) ?: null,
                        'downloads' => $existing['downloads'] ?? 0,
                        'ratingAverage' => $existing['ratingAverage'] ?? 5.0,
                        'ratingCount' => $existing['ratingCount'] ?? 1,
                        'releaseHistory' => array_slice($history, 0, 25),
                        'reviews' => $existing['reviews'] ?? [],
                    ];

                    save_app_record($record);
                    if ($ipaFileName) {
                        file_put_contents($appDir . '/manifest.plist', build_manifest_plist_xml($record, app_https_base_url()));
                    }
                    $notice = 'Saved ' . $name . ' (v' . $versionName . ').';
                }
            }
        }
    }
}

$apps = is_admin_authenticated() ? load_all_apps(true) : [];
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Admin Upload Panel — AppDrop</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; }
    .box { max-width: 860px; margin: 32px auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; }
    input, textarea, select { width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14px; box-sizing: border-box; margin-bottom: 12px; }
    label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 4px; }
    .btn { padding: 10px 18px; border: 0; border-radius: 10px; background: #0f172a; color: #fff; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="box">
    <?php if (!is_admin_authenticated()): ?>
      <h1 style="margin-top:0;"><?= $needsSetup ? 'Set Up Admin Password' : 'Admin Sign In' ?></h1>
      <?php if ($error): ?><p style="color:#dc2626;"><?= h($error) ?></p><?php endif; ?>
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h($_SESSION['csrf_token']) ?>" />
        <input type="hidden" name="action" value="<?= $needsSetup ? 'claim' : 'login' ?>" />
        <label>Password</label>
        <input type="password" name="password" required minlength="6" />
        <button class="btn" type="submit"><?= $needsSetup ? 'Claim Admin Access' : 'Sign In' ?></button>
      </form>
    <?php else: ?>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <h1 style="margin:0;">AppDrop Admin</h1>
        <form method="post" style="margin:0;">
          <input type="hidden" name="csrf_token" value="<?= h($_SESSION['csrf_token']) ?>" />
          <input type="hidden" name="action" value="logout" />
          <button class="btn" type="submit">Sign Out</button>
        </form>
      </div>
      <?php if ($notice): ?><p style="color:#01875F;font-weight:600;"><?= h($notice) ?></p><?php endif; ?>
      <?php if ($error): ?><p style="color:#dc2626;font-weight:600;"><?= h($error) ?></p><?php endif; ?>
      <form method="post" enctype="multipart/form-data">
        <input type="hidden" name="csrf_token" value="<?= h($_SESSION['csrf_token']) ?>" />
        <input type="hidden" name="action" value="save_app" />
        <label>App Name *</label><input type="text" name="name" required />
        <label>URL Slug (optional)</label><input type="text" name="slug" />
        <label>Subtitle</label><input type="text" name="subtitle" />
        <label>Developer Name *</label><input type="text" name="developer" required />
        <label>Package Name / Bundle ID *</label><input type="text" name="bundleId" required />
        <label>Version Name *</label><input type="text" name="versionName" value="1.0.0" required />
        <label>Version Code *</label><input type="number" name="versionCode" value="1" required />
        <label>Category</label><input type="text" name="category" value="Utilities" />
        <label>Does this app contain ads? *</label>
        <select name="containsAds" required>
          <option value="">Select Ads status...</option>
          <option value="0">No ads (Ad-free)</option>
          <option value="1">Contains ads</option>
        </select>
        <label>Age Rating (IARC)</label>
        <select name="contentRating" id="iarcTier">
          <option value="3+" selected>Rated for 3+ (iOS shows 4+)</option>
          <option value="7+">Rated for 7+</option>
          <option value="12+">Rated for 12+</option>
          <option value="16+">Rated for 16+</option>
          <option value="18+">Rated for 18+</option>
        </select>
        <label>Content Descriptors</label><input type="text" name="contentDescriptors" id="contentDescriptors" value="Suitable for all age groups" />
        <label>Interactive Elements</label><input type="text" name="interactiveElements" id="interactiveElements" value="No In-App Purchases" />
        <label>Short Description</label><textarea name="shortDescription" rows="2"></textarea>
        <label>Full Description</label><textarea name="fullDescription" rows="4"></textarea>
        <label>What's New</label><textarea name="whatsNew" rows="2"></textarea>
        <label>Status</label><select name="status"><option value="live">Live</option><option value="draft">Draft</option></select>
        <label>App Icon (PNG/JPG/WEBP)</label><input type="file" name="icon" accept=".png,.jpg,.jpeg,.webp" />
        <label>Screenshots (multiple)</label><input type="file" name="screenshots[]" multiple accept=".png,.jpg,.jpeg,.webp" />
        <label>Android .apk</label><input type="file" name="apkFile" accept=".apk" />
        <label>iOS .ipa (optional)</label><input type="file" name="ipaFile" accept=".ipa" />
        <label>TestFlight URL (optional)</label><input type="url" name="testFlightUrl" />
        <button class="btn" type="submit">Save & Publish Release</button>
      </form>
      <hr style="margin:24px 0;border:0;border-top:1px solid #e2e8f0;" />
      <h2>Hosted Apps (<?= count($apps) ?>)</h2>
      <?php foreach ($apps as $a): ?>
        <p>
          <strong><?= h((string) $a['name']) ?></strong> (v<?= h((string) $a['versionName']) ?>)
          · <?= h((string) $a['status']) ?>
          · <?= !empty($a['containsAds']) ? 'Contains ads' : 'No ads' ?>
          · <?= h((string) ($a['contentRating'] ?? '3+')) ?>
          · <a href="/?app=<?= h((string) $a['slug']) ?>">Open</a>
        </p>
      <?php endforeach; ?>
      <script>
        (function () {
          var PRESETS = {
            "3+":  { desc: "Suitable for all age groups", interactive: "No In-App Purchases" },
            "7+":  { desc: "Mild Fantasy or Cartoon Violence", interactive: "Users Interact" },
            "12+": { desc: "Moderate Violence or Mild Language", interactive: "Users Interact, In-App Purchases" },
            "16+": { desc: "Strong Violence or Mature Themes", interactive: "Users Interact, In-App Purchases" },
            "18+": { desc: "Extreme Violence", interactive: "Users Interact, In-App Purchases" }
          };
          var sel = document.getElementById("iarcTier");
          var descEl = document.getElementById("contentDescriptors");
          var interEl = document.getElementById("interactiveElements");
          if (sel && descEl && interEl) {
            sel.addEventListener("change", function () {
              var p = PRESETS[sel.value] || PRESETS["3+"];
              descEl.value = p.desc;
              interEl.value = p.interactive;
            });
          }
        })();
      </script>
    <?php endif; ?>
  </div>
</body>
</html>
