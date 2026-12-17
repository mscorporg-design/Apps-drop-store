<?php
declare(strict_types=1);

// Optional MySQL configuration. Leave DB_HOST empty to use automatic JSON file storage (data/apps.json).
define('DB_HOST', '');
define('DB_NAME', 'appdrop_store');
define('DB_USER', '');
define('DB_PASS', '');

// Set your main root domain for wildcard developer subdomains (e.g. 'yourdomain.com')
define('PRIMARY_DOMAIN', getenv('PRIMARY_DOMAIN') ?: '');

// Set your admin password hash (recommended) or plaintext password in an environment variable.
// Example hash generator: php -r "echo password_hash('your-password', PASSWORD_DEFAULT);"
define('ADMIN_PASSWORD_HASH', getenv('ADMIN_PASSWORD_HASH') ?: '');
define('ADMIN_PASSWORD_ENV', getenv('ADMIN_PASSCODE') ?: '');

define('DATA_DIR', __DIR__ . '/data');
define('UPLOADS_DIR', __DIR__ . '/uploads');

if (!is_dir(DATA_DIR)) {
    @mkdir(DATA_DIR, 0755, true);
}
if (!is_dir(UPLOADS_DIR)) {
    @mkdir(UPLOADS_DIR, 0755, true);
}

function app_https_base_url(): string {
    $host = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? 'localhost';
    $host = explode(',', (string) $host)[0];
    // Strip characters outside valid hostname:port
    $host = preg_replace('/[^a-zA-Z0-9.\-:]/', '', trim($host)) ?? 'localhost';
    return 'https://' . $host;
}

function sanitize_slug(string $value): string {
    $slug = strtolower(trim($value));
    $slug = preg_replace('/[^a-z0-9-]+/', '-', $slug) ?? '';
    return trim($slug, '-');
}

function is_reserved_slug(string $slug): bool {
    static $reserved = [
        'admin', 'admin.php', 'api', 'app', 'apps', 'assets', 'account',
        'd', 'dev', 'download.php', 'mail', 'manifest.php', 'src', 'u',
        'uploads', 'user', 'www'
    ];
    return in_array(strtolower($slug), $reserved, true);
}

function detect_developer_subdomain(): ?string {
    $queryDev = sanitize_slug((string) ($_GET['dev'] ?? ''));
    if ($queryDev !== '' && !is_reserved_slug($queryDev)) {
        return $queryDev;
    }

    $rawHost = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '';
    $host = strtolower(explode(':', explode(',', (string) $rawHost)[0])[0]);
    $host = preg_replace('/[^a-z0-9.\-]/', '', trim($host)) ?? '';
    if ($host === '' || $host === 'localhost' || preg_match('/^\d+\.\d+\.\d+\.\d+$/', $host)) {
        return null;
    }

    $primary = strtolower(trim((string) PRIMARY_DOMAIN));
    if ($primary !== '' && str_ends_with($host, '.' . $primary)) {
        $prefix = substr($host, 0, strlen($host) - strlen($primary) - 1);
        if ($prefix !== '' && !str_contains($prefix, '.') && !is_reserved_slug($prefix)) {
            return sanitize_slug($prefix);
        }
        return null;
    }

    $parts = explode('.', $host);
    if (count($parts) >= 3) {
        $candidate = sanitize_slug($parts[0]);
        if ($candidate !== '' && !is_reserved_slug($candidate)) {
            return $candidate;
        }
    }
    return null;
}

function h(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
