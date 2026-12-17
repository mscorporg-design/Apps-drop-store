<?php
declare(strict_types=1);

require_once __DIR__ . '/storage.php';

$allApps = load_all_apps(false);
$devSubdomain = detect_developer_subdomain();
$requestedUserSlug = sanitize_slug((string) ($_GET['user'] ?? ''));

$activeDev = $devSubdomain !== null ? find_developer_profile($devSubdomain) : null;
$activeUser = ($activeDev === null && $requestedUserSlug !== '') ? find_user_profile($requestedUserSlug) : null;

$apps = $allApps;
if ($devSubdomain !== null) {
    $apps = array_values(array_filter(
        $allApps,
        static fn(array $a): bool => ($a['developerSlug'] ?? '') === $devSubdomain
    ));
} elseif ($activeUser !== null) {
    $savedSet = array_flip($activeUser['savedAppSlugs'] ?? []);
    $apps = array_values(array_filter(
        $allApps,
        static fn(array $a): bool => isset($savedSet[$a['slug'] ?? ''])
    ));
}

$requestedSlug = sanitize_slug((string) ($_GET['app'] ?? ''));
$activeApp = $apps[0] ?? null;
foreach ($apps as $a) {
    if (($a['slug'] ?? '') === $requestedSlug) {
        $activeApp = $a;
        break;
    }
}

$ua = $_SERVER['HTTP_USER_AGENT'] ?? '';
$autoPlatform = (stripos($ua, 'iPhone') !== false || stripos($ua, 'iPad') !== false || stripos($ua, 'iPod') !== false)
    ? 'ios'
    : 'android';
$platform = ($_GET['platform'] ?? $autoPlatform) === 'ios' ? 'ios' : 'android';

$httpsBase = app_https_base_url();
$shareUrl = $activeApp ? $httpsBase . '/?app=' . rawurlencode((string) $activeApp['slug']) : $httpsBase . '/';
$manifestUrl = $activeApp && !empty($activeApp['ipaFileName'])
    ? $httpsBase . '/uploads/' . rawurlencode((string) $activeApp['slug']) . '/manifest.plist'
    : '';
$itmsUrl = $manifestUrl !== ''
    ? 'itms-services://?action=download-manifest&url=' . rawurlencode($manifestUrl)
    : '';

$iarcPresets = [
    '3+' => ['ios' => '4+', 'desc' => 'Suitable for all age groups', 'interactive' => 'No In-App Purchases'],
    '7+' => ['ios' => '7+', 'desc' => 'Mild Fantasy or Cartoon Violence', 'interactive' => 'Users Interact'],
    '12+' => ['ios' => '12+', 'desc' => 'Moderate Violence or Mild Language', 'interactive' => 'Users Interact, In-App Purchases'],
    '16+' => ['ios' => '16+', 'desc' => 'Strong Violence or Mature Themes', 'interactive' => 'Users Interact, In-App Purchases'],
    '18+' => ['ios' => '18+', 'desc' => 'Extreme Violence', 'interactive' => 'Users Interact, In-App Purchases'],
];
$rawRating = trim((string) ($activeApp['contentRating'] ?? '3+'));
$iarcTier = isset($iarcPresets[$rawRating]) ? $rawRating : '3+';
$iosCode = $iarcTier === '3+' ? '4+' : (string) ($activeApp['iosAgeRating'] ?? $iarcTier);
$badgeCode = $platform === 'ios' ? $iosCode : $iarcTier;
$badgeLabel = $platform === 'ios' ? ('Age ' . $iosCode) : ('Rated for ' . $iarcTier);
$modalAuthority = $platform === 'ios' ? 'AGE' : 'IARC';
$modalDescriptors = trim((string) ($activeApp['contentDescriptors'] ?? '')) ?: $iarcPresets[$iarcTier]['desc'];
$modalInteractive = trim((string) ($activeApp['interactiveElements'] ?? '')) ?: $iarcPresets[$iarcTier]['interactive'];
$adsStatusLabel = !empty($activeApp['containsAds']) ? 'Contains ads' : 'No ads';

$defaultSafetyItems = [
    [
        'id' => 'ds-no-share',
        'title' => 'No data shared with third parties',
        'detail' => 'Learn more about how developers declare sharing',
    ],
    [
        'id' => 'ds-encrypted',
        'title' => 'Data is encrypted in transit',
        'detail' => 'Your connection to this storefront and download endpoint is encrypted over HTTPS.',
    ],
    [
        'id' => 'ds-verified',
        'title' => 'Verified APK signature',
        'detail' => 'Served directly over HTTPS with Android package MIME validation.',
    ],
];
$dataSafetyItems = !empty($activeApp['dataSafety']) && is_array($activeApp['dataSafety'])
    ? array_merge($activeApp['dataSafety'], [$defaultSafetyItems[2]])
    : $defaultSafetyItems;
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?= $activeApp ? h((string) $activeApp['name']) . ' — AppDrop' : 'AppDrop Storefront' ?></title>
  <style>
    :root { --emerald: #01875F; --apple-blue: #007AFF; --bg: <?= $platform === 'android' ? '#131314' : '#ffffff' ?>; --ink: <?= $platform === 'android' ? '#e3e3e3' : '#0f172a' ?>; --muted: #9aa0a6; --line: <?= $platform === 'android' ? 'rgba(255,255,255,0.1)' : '#e2e8f0' ?>; --card: <?= $platform === 'android' ? '#1e1f22' : '#f8fafc' ?>; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: var(--ink); background: var(--bg); }
    .topbar { position: sticky; top: 0; z-index: 20; height: 56px; border-bottom: 1px solid var(--line); background: <?= $platform === 'android' ? 'rgba(19,19,20,0.95)' : 'rgba(255,255,255,.94)' ?>; backdrop-filter: blur(8px); }
    .topbar-inner { max-width: 1000px; margin: 0 auto; height: 100%; padding: 0 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { font-weight: 700; font-size: 18px; text-decoration: none; color: var(--ink); }
    .tabs { display: flex; gap: 4px; background: <?= $platform === 'android' ? '#28292c' : '#f1f5f9' ?>; padding: 4px; border-radius: 10px; }
    .tab { padding: 7px 14px; border-radius: 7px; font-size: 13px; font-weight: 600; text-decoration: none; color: <?= $platform === 'android' ? '#c4c7c5' : '#475569' ?>; }
    .tab.active-android { background: #004A77; color: #C2E7FF; }
    .tab.active-ios { background: #fff; color: var(--apple-blue); box-shadow: 0 1px 2px rgba(0,0,0,.06); }
    .admin-btn { padding: 8px 14px; border-radius: 8px; background: <?= $platform === 'android' ? '#28292c' : '#f1f5f9' ?>; color: var(--ink); font-size: 13px; font-weight: 600; text-decoration: none; }
    .wrap { max-width: 960px; margin: 0 auto; padding: 24px 16px 48px; }
    .hero { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 16px; }
    .hero-left { display: flex; gap: 16px; align-items: flex-start; }
    .icon { width: 88px; height: 88px; object-fit: cover; border: 1px solid var(--line); border-radius: <?= $platform === 'ios' ? '22%' : '16px' ?>; }
    .title { margin: 0; font-size: 24px; font-weight: 700; }
    .dev { margin: 4px 0; font-size: 14px; font-weight: 600; color: <?= $platform === 'ios' ? 'var(--apple-blue)' : '#a8c7fa' ?>; }
    .meta { font-size: 12px; color: var(--muted); }
    .cta { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 28px; border-radius: 999px; color: <?= $platform === 'android' ? '#041e49' : '#fff' ?>; font-weight: 700; font-size: 14px; text-decoration: none; border: 0; cursor: pointer; background: <?= $platform === 'ios' ? 'var(--apple-blue)' : '#a8c7fa' ?>; }
    .stats { display: flex; align-items: center; overflow-x: auto; gap: 24px; padding: 14px 0; margin: 20px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
    .stat strong { display: block; font-size: 15px; }
    .stat span { font-size: 12px; color: var(--muted); }
    .age-strip { display: inline-flex; flex-direction: column; align-items: center; gap: 5px; background: transparent; border: 0; color: var(--ink); font: inherit; cursor: pointer; padding: 4px 8px; border-radius: 10px; min-height: 44px; }
    .age-strip:hover { background: <?= $platform === 'android' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)' ?>; }
    .iarc-box { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; border: 1.5px solid <?= $platform === 'android' ? '#c4c7c5' : '#334155' ?>; border-radius: 3px; padding: 1px 5px; font-weight: 800; font-size: 11px; line-height: 1.1; color: var(--ink); }
    .age-caption { font-size: 12px; color: var(--muted); display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .info-dot { width: 13px; height: 13px; border: 1px solid var(--muted); border-radius: 50%; font-size: 9px; display: inline-flex; align-items: center; justify-content: center; }
    .screens { display: flex; gap: 12px; overflow-x: auto; padding-bottom: 8px; }
    .screens img { height: 290px; width: auto; border-radius: <?= $platform === 'ios' ? '20px' : '14px' ?>; border: 1px solid var(--line); }
    .card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px; margin-bottom: 20px; }
    .ds-head { display: flex; align-items: center; justify-content: space-between; margin: 24px 0 12px; }
    .ds-arrow { width: 36px; height: 36px; border-radius: 999px; border: 0; background: transparent; color: var(--ink); font-size: 18px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .ds-arrow:hover { background: <?= $platform === 'android' ? 'rgba(255,255,255,0.08)' : '#f1f5f9' ?>; }
    .ds-rail { display: flex; gap: 12px; overflow-x: auto; padding-bottom: 6px; }
    .ds-card { min-width: 245px; max-width: 270px; text-align: left; background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 16px; color: var(--ink); cursor: pointer; flex-shrink: 0; transition: border-color .15s ease; }
    .ds-card:hover { border-color: <?= $platform === 'ios' ? 'var(--apple-blue)' : 'rgba(168,199,250,0.45)' ?>; }
    .ds-card-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; color: var(--muted); font-size: 14px; }
    .ds-card-title { font-size: 14px; font-weight: 600; margin: 0 0 6px; }
    .ds-card-detail { font-size: 12px; color: var(--muted); margin: 0; line-height: 1.45; }
    .modal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,.6); align-items: center; justify-content: center; padding: 16px; z-index: 50; }
    .modal.open { display: flex; }
    .modal-box { background: #fff; color: #0f172a; border-radius: 20px; max-width: 440px; width: 100%; padding: 22px; }
    .rating-dialog { width: 100%; max-width: 340px; background: <?= $platform === 'ios' ? '#ffffff' : '#1e1f20' ?>; color: <?= $platform === 'ios' ? '#0f172a' : '#e3e3e3' ?>; border-radius: 24px; padding: 24px; border: 1px solid var(--line); box-shadow: 0 12px 32px rgba(0,0,0,.5); }
    .rating-head { display: flex; align-items: center; gap: 14px; margin-bottom: 18px; }
    .iarc-stamp { background: #ffffff; color: #111111; width: 38px; border: 2px solid #111111; text-align: center; font-weight: 900; line-height: 1; flex-shrink: 0; }
    .iarc-stamp small { display: block; background: #111111; color: #ffffff; font-size: 7px; letter-spacing: 0.6px; padding: 2px 0; }
    .iarc-stamp span { display: block; font-size: 15px; padding: 5px 0; }
    .rating-title { font-size: 19px; font-weight: 500; margin: 0; }
    .rating-desc { font-size: 14px; color: <?= $platform === 'ios' ? '#475569' : '#c4c7c5' ?>; margin: 12px 0; line-height: 1.45; }
    .rating-more { display: none; margin-top: 12px; padding: 12px; border-radius: 12px; background: <?= $platform === 'ios' ? '#f8fafc' : '#131314' ?>; border: 1px solid var(--line); font-size: 12px; color: var(--muted); line-height: 1.5; }
    .rating-more.open { display: block; }
    .rating-actions { display: flex; justify-content: flex-end; gap: 20px; margin-top: 22px; }
    .rating-btn { background: none; border: none; color: <?= $platform === 'ios' ? 'var(--apple-blue)' : '#a8c7fa' ?>; font-size: 14px; font-weight: 600; cursor: pointer; padding: 6px 4px; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="/" style="display:inline-flex;align-items:center;gap:8px;">
        <img src="/assets/appdrop-logo.svg" alt="" width="24" height="24" style="border-radius:6px;display:block;" />
        <span>AppDrop</span>
      </a>
      <nav class="tabs" aria-label="Store platform view">
        <a class="tab <?= $platform === 'android' ? 'active-android' : '' ?>" href="?app=<?= h((string) ($activeApp['slug'] ?? '')) ?>&platform=android" aria-label="Android" title="Android" style="display:inline-flex;align-items:center;justify-content:center;min-width:44px;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.46 11.46 0 00-8.94 0L5.65 5.67c-.19-.28-.54-.37-.83-.22-.3.16-.42.54-.26.85l1.84 3.18C3.88 10.97 2.21 13.45 2 16.3h20c-.21-2.85-1.88-5.33-4.4-6.82zM8.5 14a1 1 0 110-2 1 1 0 010 2zm7 0a1 1 0 110-2 1 1 0 010 2z"/></svg>
        </a>
        <a class="tab <?= $platform === 'ios' ? 'active-ios' : '' ?>" href="?app=<?= h((string) ($activeApp['slug'] ?? '')) ?>&platform=ios" aria-label="iOS" title="iOS" style="display:inline-flex;align-items:center;justify-content:center;min-width:44px;">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/></svg>
        </a>
      </nav>
      <a class="admin-btn" href="/admin.php">Admin</a>
    </div>
  </header>

  <main class="wrap">
    <?php if ($activeDev !== null): ?>
      <section class="card" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
        <div>
          <div class="meta" style="color:<?= $platform === 'ios' ? '#01875F' : '#A8C7FA' ?>;font-weight:600;">
            Play Console Studio · Verified Publisher · <?= h((string) $activeDev['subdomain']) ?>
          </div>
          <h2 style="margin:6px 0 4px;font-size:22px;"><?= h((string) $activeDev['displayName']) ?></h2>
          <p style="margin:0;font-size:13px;color:var(--muted);"><?= h((string) ($activeDev['bio'] ?? '')) ?></p>
        </div>
        <div style="font-size:12px;color:var(--muted);font-family:monospace;">
          <?= h((string) $activeDev['subdomain']) ?>.<?= h($_SERVER['HTTP_HOST'] ?? 'yourdomain.com') ?>
        </div>
      </section>
    <?php elseif ($activeUser !== null): ?>
      <section class="card" style="text-align:center;padding:24px 18px;">
        <div class="meta" style="margin-bottom:8px;">Personal Profile</div>
        <h2 style="margin:0 0 10px;font-size:24px;font-weight:600;">Hi <?= h((string) $activeUser['displayName']) ?>!</h2>
        <div style="display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;border:1px solid var(--line);font-size:13px;font-family:monospace;">
          <span>/<?= h((string) $activeUser['slug']) ?></span>
        </div>
        <?php if (!empty($activeUser['bio'])): ?>
          <p style="margin:12px auto 0;max-width:480px;font-size:13px;color:var(--muted);"><?= h((string) $activeUser['bio']) ?></p>
        <?php endif; ?>
      </section>
    <?php endif; ?>

    <?php if (!$activeApp): ?>
      <h1>No live apps published yet</h1>
      <p>Sign in at <a href="/admin.php" style="color:#a8c7fa;">/admin.php</a> to upload your first APK or IPA build.</p>
    <?php else: ?>
      <div class="hero">
        <div class="hero-left">
          <img class="icon" src="<?= h((string) $activeApp['iconUrl']) ?>" alt="<?= h((string) $activeApp['name']) ?>" />
          <div>
            <h1 class="title"><?= h((string) $activeApp['name']) ?></h1>
            <p class="dev">
              <?php if (!empty($activeApp['developerSlug'])): ?>
                <a href="/d/<?= h((string) $activeApp['developerSlug']) ?>" style="color:inherit;text-decoration:none;"><?= h((string) $activeApp['developer']) ?></a>
              <?php else: ?>
                <?= h((string) $activeApp['developer']) ?>
              <?php endif; ?>
            </p>
            <div class="meta"><?= h($adsStatusLabel) ?> · <?= h((string) $activeApp['category']) ?> · v<?= h((string) $activeApp['versionName']) ?></div>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <?php if ($platform === 'android' && !empty($activeApp['apkFileName'])): ?>
            <a class="cta" href="/download.php?app=<?= h((string) $activeApp['slug']) ?>&platform=android" onclick="document.getElementById('apkModal').classList.add('open')">Install</a>
          <?php elseif ($platform === 'ios' && $itmsUrl !== ''): ?>
            <a class="cta" href="<?= h($itmsUrl) ?>">GET</a>
          <?php elseif ($platform === 'ios' && !empty($activeApp['testFlightUrl'])): ?>
            <a class="cta" href="<?= h((string) $activeApp['testFlightUrl']) ?>" target="_blank" rel="noopener">TestFlight</a>
          <?php endif; ?>
          <a class="admin-btn" href="https://wa.me/?text=<?= rawurlencode('Install ' . $activeApp['name'] . ': ' . $shareUrl) ?>" target="_blank" rel="noopener">WhatsApp</a>
        </div>
      </div>

      <div class="stats">
        <div class="stat"><strong><?= number_format((float) ($activeApp['ratingAverage'] ?? 5.0), 1) ?> ★</strong><span><?= (int) ($activeApp['ratingCount'] ?? 0) ?> reviews</span></div>
        <div class="stat"><strong><?= (int) ($activeApp['downloads'] ?? 0) ?></strong><span>Downloads</span></div>
        <button class="age-strip" type="button" onclick="openRatingModal()">
          <span class="iarc-box"><?= h($badgeCode) ?></span>
          <span class="age-caption">
            <span><?= h($badgeLabel) ?></span>
            <span class="info-dot">i</span>
          </span>
        </button>
        <div class="stat"><strong><?= h((string) (($platform === 'ios' ? $activeApp['ipaSizeMb'] : $activeApp['apkSizeMb']) ?? '—')) ?> MB</strong><span>Size</span></div>
      </div>

      <div class="screens">
        <?php foreach (($activeApp['screenshots'] ?? []) as $shot): ?>
          <img src="<?= h((string) $shot) ?>" alt="Screenshot" />
        <?php endforeach; ?>
      </div>

      <section class="card" style="margin-top:20px;">
        <h2 style="margin:0 0 8px;font-size:16px;">What’s new (v<?= h((string) $activeApp['versionName']) ?>)</h2>
        <p style="margin:0;white-space:pre-line;font-size:14px;color:<?= $platform === 'android' ? '#c4c7c5' : '#334155' ?>;"><?= h((string) $activeApp['whatsNew']) ?></p>
      </section>

      <section style="margin-top:20px;">
        <h2 style="margin:0 0 8px;font-size:16px;">About this app</h2>
        <p style="margin:0;white-space:pre-line;font-size:14px;color:<?= $platform === 'android' ? '#c4c7c5' : '#475569' ?>;line-height:1.6;"><?= h((string) $activeApp['fullDescription']) ?></p>
      </section>

      <section>
        <div class="ds-head">
          <h2 style="margin:0;font-size:18px;">Data safety</h2>
          <button type="button" class="ds-arrow" aria-label="View Data safety details" onclick="openDataSafetyModal(null)">→</button>
        </div>
        <div class="ds-rail">
          <?php foreach ($dataSafetyItems as $dsItem): ?>
            <button
              type="button"
              class="ds-card"
              onclick="openDataSafetyModal(<?= h((string) json_encode($dsItem['id'] ?? '')) ?>)"
            >
              <div class="ds-card-top">
                <span>🛡</span>
                <span>›</span>
              </div>
              <p class="ds-card-title"><?= h((string) ($dsItem['title'] ?? '')) ?></p>
              <p class="ds-card-detail"><?= h((string) ($dsItem['detail'] ?? '')) ?></p>
            </button>
          <?php endforeach; ?>
        </div>
      </section>
    <?php endif; ?>
  </main>

  <div id="apkModal" class="modal" onclick="this.classList.remove('open')">
    <div class="modal-box" onclick="event.stopPropagation()">
      <h3 style="margin-top:0;">Finish Installing APK</h3>
      <ol style="padding-left:18px;font-size:14px;line-height:1.6;color:#334155;">
        <li>Open the downloaded .apk from your notification shade or Downloads folder.</li>
        <li>Tap <strong>Settings</strong> and enable <strong>Allow from this source</strong>.</li>
        <li>Tap <strong>Install</strong> to complete setup.</li>
      </ol>
      <button class="cta" style="width:100%;" onclick="document.getElementById('apkModal').classList.remove('open')">Done</button>
    </div>
  </div>

  <?php if ($activeApp): ?>
    <div id="ratingModal" class="modal" onclick="if(event.target===this) closeRatingModal()">
      <div class="rating-dialog" role="dialog" aria-modal="true" aria-labelledby="ratingModalTitle">
        <div class="rating-head">
          <div class="iarc-stamp">
            <small><?= h($modalAuthority) ?></small>
            <span><?= h($badgeCode) ?></span>
          </div>
          <h3 class="rating-title" id="ratingModalTitle"><?= h($badgeLabel) ?></h3>
        </div>
        <p class="rating-desc"><?= h($modalDescriptors) ?></p>
        <p class="rating-desc"><?= h($modalInteractive) ?></p>
        <div class="rating-more" id="ratingLearnMore">
          Content ratings are declared using IARC age tiers (3+, 7+, 12+, 16+, 18+). On iOS, 3+ displays as 4+.
          <br />Advertising disclosure: <?= h($adsStatusLabel) ?>
        </div>
        <div class="rating-actions">
          <button class="rating-btn" type="button" id="ratingLearnBtn" onclick="toggleRatingLearnMore()">Learn more</button>
          <button class="rating-btn" type="button" onclick="closeRatingModal()">Got it</button>
        </div>
      </div>
    </div>

    <div id="dataSafetyModal" class="modal" onclick="if(event.target===this) closeDataSafetyModal()">
      <div class="rating-dialog" style="max-width:480px;max-height:88vh;overflow-y:auto;" role="dialog" aria-modal="true" aria-labelledby="dataSafetyModalTitle">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
          <button type="button" onclick="closeDataSafetyModal()" aria-label="Back" style="background:none;border:0;color:var(--ink);font-size:18px;cursor:pointer;padding:6px;">←</button>
          <div>
            <h3 class="rating-title" id="dataSafetyModalTitle" style="margin:0;">Data safety</h3>
            <p class="meta" style="margin:2px 0 0;"><?= h((string) $activeApp['name']) ?> · <?= h((string) $activeApp['developer']) ?> · <?= h($adsStatusLabel) ?></p>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="ds-modal-item" data-ds-id="ds-no-share" style="padding-bottom:14px;border-bottom:1px solid var(--line);">
            <div style="font-size:15px;font-weight:600;margin-bottom:4px;">No data shared with third parties</div>
            <div style="font-size:12px;color:var(--muted);line-height:1.5;">The developer says this app doesn't share user data with other companies or organizations.</div>
          </div>

          <div style="padding-bottom:14px;border-bottom:1px solid var(--line);">
            <div style="font-size:15px;font-weight:600;margin-bottom:2px;">Data collected</div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">Data this app may collect</div>
            <details style="padding:8px 0;font-size:13px;"><summary style="cursor:pointer;font-weight:500;">Personal info · Optional profile slug</summary><p class="meta" style="margin:6px 0 0;">Used for developer or user profile identification when signed in.</p></details>
            <details style="padding:8px 0;font-size:13px;"><summary style="cursor:pointer;font-weight:500;">Messages · App reviews & feedback</summary><p class="meta" style="margin:6px 0 0;">Displayed publicly when you voluntarily leave a review.</p></details>
            <details style="padding:8px 0;font-size:13px;"><summary style="cursor:pointer;font-weight:500;">Device or other IDs · Install package version</summary><p class="meta" style="margin:6px 0 0;">Used to serve matching APK or iOS OTA manifest builds.</p></details>
          </div>

          <div class="ds-modal-item" data-ds-id="ds-encrypted" style="padding-bottom:14px;border-bottom:1px solid var(--line);">
            <div style="font-size:15px;font-weight:600;margin-bottom:6px;">Security practices</div>
            <div style="font-size:13px;font-weight:500;">Data is encrypted in transit</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">Your data is transferred over a secure HTTPS connection.</div>
          </div>

          <div class="ds-modal-item" data-ds-id="ds-verified">
            <div style="font-size:15px;font-weight:600;margin-bottom:6px;">Data deletion</div>
            <div style="border:1px solid var(--line);border-radius:12px;padding:12px;">
              <div style="font-size:13px;font-weight:600;margin-bottom:4px;">Delete app account</div>
              <div style="font-size:12px;color:var(--muted);line-height:1.45;margin-bottom:8px;">You can submit a request to the developer to delete your account and associated data for this app.</div>
              <?php if (!empty($activeApp['developerSlug'])): ?>
                <a href="/d/<?= h((string) $activeApp['developerSlug']) ?>" style="font-size:13px;font-weight:600;color:<?= $platform === 'ios' ? '#007AFF' : '#a8c7fa' ?>;text-decoration:none;">Go to developer's site ↗</a>
              <?php endif; ?>
            </div>
          </div>
        </div>

        <div class="rating-actions">
          <button class="rating-btn" type="button" onclick="closeDataSafetyModal()">Got it</button>
        </div>
      </div>
    </div>

    <script>
      function openRatingModal() {
        document.getElementById('ratingModal').classList.add('open');
      }
      function closeRatingModal() {
        document.getElementById('ratingModal').classList.remove('open');
      }
      function toggleRatingLearnMore() {
        var el = document.getElementById('ratingLearnMore');
        var btn = document.getElementById('ratingLearnBtn');
        var open = el.classList.toggle('open');
        btn.textContent = open ? 'Hide details' : 'Learn more';
      }
      function openDataSafetyModal(selectedId) {
        var items = document.querySelectorAll('#dataSafetyModal .ds-modal-item');
        items.forEach(function (el) {
          var match = selectedId && el.getAttribute('data-ds-id') === selectedId;
          el.style.borderColor = match ? '<?= $platform === 'ios' ? '#007AFF' : '#a8c7fa' ?>' : 'var(--line)';
        });
        document.getElementById('dataSafetyModal').classList.add('open');
      }
      function closeDataSafetyModal() {
        document.getElementById('dataSafetyModal').classList.remove('open');
      }
    </script>
  <?php endif; ?>
</body>
</html>
