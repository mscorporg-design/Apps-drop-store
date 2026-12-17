<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

function get_pdo(): ?PDO {
    static $pdo = null;
    static $checked = false;
    if ($checked) {
        return $pdo;
    }
    $checked = true;
    if (DB_HOST === '' || DB_USER === '') {
        return null;
    }
    try {
        $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_NAME);
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        return $pdo;
    } catch (Throwable $e) {
        return null;
    }
}

function load_all_apps(bool $includeDrafts = false): array {
    $pdo = get_pdo();
    if ($pdo !== null) {
        $sql = $includeDrafts
            ? 'SELECT * FROM apps ORDER BY updated_at DESC'
            : "SELECT * FROM apps WHERE status = 'live' ORDER BY updated_at DESC";
        $rows = $pdo->query($sql)->fetchAll();
        return array_map(static function (array $row): array {
            return [
                'slug' => $row['slug'],
                'name' => $row['name'],
                'subtitle' => $row['subtitle'],
                'developer' => $row['developer'],
                'developerSlug' => $row['developer_slug'] ?? null,
                'bundleId' => $row['bundle_id'],
                'versionName' => $row['version_name'],
                'versionCode' => (int) $row['version_code'],
                'category' => $row['category'],
                'contentRating' => $row['content_rating'],
                'iosAgeRating' => $row['ios_age_rating'],
                'contentDescriptors' => $row['content_descriptors'] ?? 'Suitable for all age groups',
                'interactiveElements' => $row['interactive_elements'] ?? 'No In-App Purchases',
                'containsAds' => !empty($row['contains_ads']),
                'languages' => $row['languages'],
                'shortDescription' => $row['short_description'],
                'fullDescription' => $row['full_description'],
                'whatsNew' => $row['whats_new'],
                'updatedAt' => $row['updated_at'],
                'status' => $row['status'],
                'iconUrl' => $row['icon_url'],
                'screenshots' => json_decode($row['screenshots_json'], true) ?: [],
                'apkFileName' => $row['apk_file_name'],
                'apkSizeMb' => $row['apk_size_mb'] !== null ? (float) $row['apk_size_mb'] : null,
                'ipaFileName' => $row['ipa_file_name'],
                'ipaSizeMb' => $row['ipa_size_mb'] !== null ? (float) $row['ipa_size_mb'] : null,
                'testFlightUrl' => $row['testflight_url'],
                'pwaUrl' => $row['pwa_url'],
                'downloads' => (int) $row['downloads'],
                'ratingAverage' => (float) $row['rating_average'],
                'ratingCount' => (int) $row['rating_count'],
                'releaseHistory' => json_decode($row['release_history_json'], true) ?: [],
                'reviews' => json_decode($row['reviews_json'], true) ?: [],
            ];
        }, $rows);
    }

    $jsonFile = DATA_DIR . '/apps.json';
    if (!file_exists($jsonFile)) {
        return [];
    }
    $decoded = json_decode((string) file_get_contents($jsonFile), true);
    if (!is_array($decoded)) {
        return [];
    }
    if ($includeDrafts) {
        return $decoded;
    }
    return array_values(array_filter($decoded, static fn(array $a): bool => ($a['status'] ?? 'live') === 'live'));
}

function save_app_record(array $app): void {
    $pdo = get_pdo();
    if ($pdo !== null) {
        $stmt = $pdo->prepare('
            INSERT INTO apps (
                slug, name, subtitle, developer, developer_slug, bundle_id, version_name, version_code,
                category, content_rating, ios_age_rating, content_descriptors, interactive_elements, contains_ads, languages,
                short_description, full_description, whats_new, updated_at, status,
                icon_url, screenshots_json, apk_file_name, apk_size_mb,
                ipa_file_name, ipa_size_mb, testflight_url, pwa_url,
                downloads, rating_average, rating_count, release_history_json, reviews_json
            ) VALUES (
                :slug, :name, :subtitle, :developer, :developer_slug, :bundle_id, :version_name, :version_code,
                :category, :content_rating, :ios_age_rating, :content_descriptors, :interactive_elements, :contains_ads, :languages,
                :short_description, :full_description, :whats_new, :updated_at, :status,
                :icon_url, :screenshots_json, :apk_file_name, :apk_size_mb,
                :ipa_file_name, :ipa_size_mb, :testflight_url, :pwa_url,
                :downloads, :rating_average, :rating_count, :release_history_json, :reviews_json
            )
            ON DUPLICATE KEY UPDATE
                name = VALUES(name), subtitle = VALUES(subtitle), developer = VALUES(developer),
                developer_slug = VALUES(developer_slug),
                bundle_id = VALUES(bundle_id), version_name = VALUES(version_name),
                version_code = VALUES(version_code), category = VALUES(category),
                content_rating = VALUES(content_rating), ios_age_rating = VALUES(ios_age_rating),
                content_descriptors = VALUES(content_descriptors),
                interactive_elements = VALUES(interactive_elements),
                contains_ads = VALUES(contains_ads),
                languages = VALUES(languages), short_description = VALUES(short_description),
                full_description = VALUES(full_description), whats_new = VALUES(whats_new),
                updated_at = VALUES(updated_at), status = VALUES(status),
                icon_url = VALUES(icon_url), screenshots_json = VALUES(screenshots_json),
                apk_file_name = VALUES(apk_file_name), apk_size_mb = VALUES(apk_size_mb),
                ipa_file_name = VALUES(ipa_file_name), ipa_size_mb = VALUES(ipa_size_mb),
                testflight_url = VALUES(testflight_url), pwa_url = VALUES(pwa_url),
                downloads = VALUES(downloads), release_history_json = VALUES(release_history_json),
                reviews_json = VALUES(reviews_json)
        ');
        $stmt->execute([
            ':slug' => $app['slug'],
            ':name' => $app['name'],
            ':subtitle' => $app['subtitle'],
            ':developer' => $app['developer'],
            ':developer_slug' => $app['developerSlug'] ?? null,
            ':bundle_id' => $app['bundleId'],
            ':version_name' => $app['versionName'],
            ':version_code' => $app['versionCode'],
            ':category' => $app['category'],
            ':content_rating' => $app['contentRating'],
            ':ios_age_rating' => $app['iosAgeRating'],
            ':content_descriptors' => $app['contentDescriptors'] ?? 'Suitable for all age groups',
            ':interactive_elements' => $app['interactiveElements'] ?? 'No In-App Purchases',
            ':contains_ads' => !empty($app['containsAds']) ? 1 : 0,
            ':languages' => $app['languages'],
            ':short_description' => $app['shortDescription'],
            ':full_description' => $app['fullDescription'],
            ':whats_new' => $app['whatsNew'],
            ':updated_at' => $app['updatedAt'],
            ':status' => $app['status'],
            ':icon_url' => $app['iconUrl'],
            ':screenshots_json' => json_encode($app['screenshots'] ?? []),
            ':apk_file_name' => $app['apkFileName'] ?? null,
            ':apk_size_mb' => $app['apkSizeMb'] ?? null,
            ':ipa_file_name' => $app['ipaFileName'] ?? null,
            ':ipa_size_mb' => $app['ipaSizeMb'] ?? null,
            ':testflight_url' => $app['testFlightUrl'] ?? null,
            ':pwa_url' => $app['pwaUrl'] ?? null,
            ':downloads' => $app['downloads'] ?? 0,
            ':rating_average' => $app['ratingAverage'] ?? 5.0,
            ':rating_count' => $app['ratingCount'] ?? 0,
            ':release_history_json' => json_encode($app['releaseHistory'] ?? []),
            ':reviews_json' => json_encode($app['reviews'] ?? []),
        ]);
        return;
    }

    $all = load_all_apps(true);
    $found = false;
    foreach ($all as $i => $existing) {
        if (($existing['slug'] ?? '') === $app['slug']) {
            $all[$i] = $app;
            $found = true;
            break;
        }
    }
    if (!$found) {
        array_unshift($all, $app);
    }
    file_put_contents(DATA_DIR . '/apps.json', json_encode($all, JSON_PRETTY_PRINT), LOCK_EX);
}

function increment_download_count(string $slug): void {
    $pdo = get_pdo();
    if ($pdo !== null) {
        $stmt = $pdo->prepare('UPDATE apps SET downloads = downloads + 1 WHERE slug = :slug');
        $stmt->execute([':slug' => $slug]);
        return;
    }
    $all = load_all_apps(true);
    foreach ($all as $i => $app) {
        if (($app['slug'] ?? '') === $slug) {
            $all[$i]['downloads'] = (int) ($app['downloads'] ?? 0) + 1;
            file_put_contents(DATA_DIR . '/apps.json', json_encode($all, JSON_PRETTY_PRINT), LOCK_EX);
            break;
        }
    }
}

function load_accounts(): array {
    $pdo = get_pdo();
    if ($pdo !== null) {
        $rows = $pdo->query('SELECT * FROM accounts ORDER BY created_at DESC')->fetchAll();
        return array_map(static function (array $row): array {
            return [
                'id' => $row['id'],
                'role' => $row['role'],
                'displayName' => $row['display_name'],
                'slug' => $row['slug'],
                'subdomain' => $row['subdomain'],
                'bio' => $row['bio'],
                'website' => $row['website'],
                'savedAppSlugs' => json_decode($row['saved_app_slugs_json'], true) ?: [],
                'createdAt' => $row['created_at'],
            ];
        }, $rows);
    }

    $jsonFile = DATA_DIR . '/accounts.json';
    if (!file_exists($jsonFile)) {
        return [];
    }
    $decoded = json_decode((string) file_get_contents($jsonFile), true);
    return is_array($decoded) ? $decoded : [];
}

function find_user_profile(string $slug): ?array {
    $clean = sanitize_slug($slug);
    if ($clean === '' || is_reserved_slug($clean)) {
        return null;
    }
    foreach (load_accounts() as $acc) {
        if (($acc['role'] ?? '') === 'user' && ($acc['slug'] ?? '') === $clean) {
            return $acc;
        }
    }
    return null;
}

function find_developer_profile(string $subdomain): ?array {
    $clean = sanitize_slug($subdomain);
    if ($clean === '' || is_reserved_slug($clean)) {
        return null;
    }
    foreach (load_accounts() as $acc) {
        if (($acc['role'] ?? '') === 'developer' && ($acc['subdomain'] ?? '') === $clean) {
            return $acc;
        }
    }
    return null;
}
