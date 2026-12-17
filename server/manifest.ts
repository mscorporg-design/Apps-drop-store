export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function enforceHttpsUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (trimmed.startsWith('http://')) {
    return 'https://' + trimmed.slice('http://'.length);
  }
  return 'https://' + trimmed.replace(/^\/+/, '');
}

export interface ManifestPlistParams {
  ipaUrl: string;
  iconUrl?: string;
  bundleId: string;
  versionName: string;
  title: string;
}

export function generateManifestPlist(params: ManifestPlistParams): string {
  const safeIpaUrl = escapeXml(enforceHttpsUrl(params.ipaUrl));
  const safeIconUrl = params.iconUrl ? escapeXml(enforceHttpsUrl(params.iconUrl)) : '';
  const safeBundleId = escapeXml(params.bundleId);
  const safeVersion = escapeXml(params.versionName);
  const safeTitle = escapeXml(params.title);

  const iconAssets = safeIconUrl
    ? `
        <dict>
          <key>kind</key>
          <string>display-image</string>
          <key>url</key>
          <string>${safeIconUrl}</string>
        </dict>
        <dict>
          <key>kind</key>
          <string>full-size-image</string>
          <key>url</key>
          <string>${safeIconUrl}</string>
        </dict>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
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
          <string>${safeIpaUrl}</string>
        </dict>${iconAssets}
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>${safeBundleId}</string>
        <key>bundle-version</key>
        <string>${safeVersion}</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>${safeTitle}</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
`;
}
