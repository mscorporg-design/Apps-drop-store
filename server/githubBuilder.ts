import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import type { Request } from 'express';
import { enforceHttpsUrl, generateManifestPlist } from './manifest.ts';
import {
  DATA_DIR,
  isValidSlug,
  readApps,
  resolveWithin,
  sanitizeSlug,
  UPLOADS_DIR,
  writeApps,
  type StoredAccount,
} from './store.ts';
import type { AppListing, AppRelease } from '../src/types/app.ts';

const execFileAsync = promisify(execFile);

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'codeload.github.com',
]);

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  fullName: string;
  htmlUrl: string;
  branchHint?: string;
}

export interface GitHubReleaseAssetInfo {
  id: number;
  name: string;
  platform: 'android' | 'ios';
  sizeMb: number;
  downloadUrl: string;
  releaseTag: string;
  publishedAt: string;
}

export interface GitHubArtifactInfo {
  id: number;
  name: string;
  sizeMb: number;
  downloadUrl: string;
  workflowRunId: number;
  createdAt: string;
}

export interface GitHubInspectionResult {
  repo: ParsedGitHubRepo & {
    description: string;
    defaultBranch: string;
    stars: number;
    avatarUrl: string;
    language: string;
  };
  detectedStack: string;
  suggestedAppName: string;
  suggestedBundleId: string;
  suggestedVersionName: string;
  suggestedScheme: string;
  suggestedWorkspaceOrProject: string;
  existingWorkflows: string[];
  releaseAssets: GitHubReleaseAssetInfo[];
  recentRuns: Array<{
    id: number;
    name: string;
    status: string;
    conclusion: string | null;
    htmlUrl: string;
    createdAt: string;
  }>;
  workflows: {
    androidYaml: string;
    iosUnsignedYaml: string;
    iosSignedYaml: string;
  };
  ni554nLaunchUrl: string;
}

export function parseGitHubRepoUrl(rawInput: string): ParsedGitHubRepo | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  let owner = '';
  let repo = '';
  let branchHint: string | undefined;

  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    const parts = trimmed.split('/');
    owner = parts[0];
    repo = parts[1].replace(/\.git$/i, '');
  } else {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      if (parsed.hostname.toLowerCase() !== 'github.com' && parsed.hostname.toLowerCase() !== 'www.github.com') {
        return null;
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length < 2) return null;
      owner = segments[0];
      repo = segments[1].replace(/\.git$/i, '');
      if (segments[2] === 'tree' && segments[3]) {
        branchHint = segments[3];
      }
    } catch {
      return null;
    }
  }

  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) {
    return null;
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    htmlUrl: `https://github.com/${owner}/${repo}`,
    branchHint,
  };
}

function getGitHubHeaders(accept = 'application/vnd.github+json'): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'AppDrop-Developer-Console/1.0',
    Accept: accept,
  };
  const token = (process.env.GITHUB_TOKEN || '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGitHubJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { headers: getGitHubHeaders() });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

async function fetchGitHubRawText(url: string): Promise<string> {
  const res = await fetch(url, { headers: getGitHubHeaders('application/vnd.github.raw+json') });
  if (!res.ok) return '';
  return await res.text();
}

function buildAndroidNi554nWorkflow(repoUrl: string, branch: string, subdir = ''): string {
  return `name: Build Android APK (AppDrop + ni554n)

on:
  workflow_dispatch:
    inputs:
      repository:
        description: "Git repository URL"
        required: true
        default: "${repoUrl}"
      branchName:
        description: "Branch name"
        required: false
        default: "${branch}"
      subdir:
        description: "Nested Android directory (optional)"
        required: false
        default: "${subdir}"
      jdkVersion:
        description: "OpenJDK version (8, 17, 21)"
        required: false
        default: "17"
      taskName:
        description: "Gradle task (assembleRelease or assembleDebug)"
        required: false
        default: "assembleRelease"

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: \${{ inputs.jdkVersion }}

      - name: Clone Android repository
        run: |
          if [ -n "\${{ inputs.branchName }}" ]; then
            git clone --recurse-submodules --depth=1 --branch "\${{ inputs.branchName }}" "\${{ inputs.repository }}" workspace
          else
            git clone --recurse-submodules --depth=1 "\${{ inputs.repository }}" workspace
          fi

      - name: Build APK
        working-directory: ./workspace/\${{ inputs.subdir }}
        run: |
          if [ ! -f "gradlew" ]; then gradle wrapper; fi
          chmod +x gradlew
          yes | sdkmanager --licenses > /dev/null || true
          ./gradlew \${{ inputs.taskName }} --stacktrace

      - name: Upload apk-archive
        uses: actions/upload-artifact@v4
        with:
          name: apk-archive
          path: workspace/**/*.apk
          retention-days: 3
`;
}

function buildIosUnsignedWorkflow(
  repoUrl: string,
  branch: string,
  scheme: string,
  projectOrWorkspace: string,
  stack: string
): string {
  const isWorkspace = projectOrWorkspace.endsWith('.xcworkspace');
  const buildFlag = isWorkspace
    ? `-workspace "${projectOrWorkspace}"`
    : `-project "${projectOrWorkspace}"`;
  const flutterStep = stack.includes('Flutter')
    ? `
      - uses: subosito/flutter-action@v2
        with:
          channel: stable
      - name: Prepare Flutter iOS build
        run: |
          cd workspace
          flutter pub get
          flutter build ios --release --no-codesign`
    : '';
  const podsStep =
    !stack.includes('Flutter') && (isWorkspace || stack.includes('React Native'))
      ? `
      - name: Install CocoaPods
        run: |
          if [ -f workspace/ios/Podfile ]; then
            cd workspace/ios && pod install
          elif [ -f workspace/Podfile ]; then
            cd workspace && pod install
          fi`
      : '';

  return `name: Build iOS IPA (Unsigned / Sideload Ready)

on:
  workflow_dispatch:
    inputs:
      repository:
        description: "iOS Git repository URL"
        required: true
        default: "${repoUrl}"
      branchName:
        description: "Branch name"
        required: false
        default: "${branch}"
      scheme:
        description: "Xcode Scheme"
        required: false
        default: "${scheme}"

jobs:
  build-ios-ipa:
    runs-on: macos-latest
    steps:
      - name: Clone iOS repository
        run: |
          git clone --recurse-submodules --depth=1 --branch "\${{ inputs.branchName }}" "\${{ inputs.repository }}" workspace
${flutterStep}${podsStep}
      - name: Build Unsigned iOS App Archive
        working-directory: ./workspace
        run: |
          xcodebuild ${buildFlag} \\
            -scheme "\${{ inputs.scheme }}" \\
            -sdk iphoneos \\
            -configuration Release \\
            -derivedDataPath build \\
            CODE_SIGNING_ALLOWED=NO \\
            CODE_SIGNING_REQUIRED=NO \\
            CODE_SIGN_IDENTITY="" \\
            clean build

      - name: Package .ipa Payload
        working-directory: ./workspace
        run: |
          mkdir -p ipa_out/Payload
          APP_PATH=$(find build -name "*.app" -type d | head -n 1)
          cp -R "$APP_PATH" ipa_out/Payload/
          cd ipa_out && zip -qr "../${scheme}-unsigned.ipa" Payload

      - name: Upload ios-ipa Artifact
        uses: actions/upload-artifact@v4
        with:
          name: ios-ipa
          path: workspace/*.ipa
          retention-days: 3
`;
}

function buildIosSignedWorkflow(
  repoUrl: string,
  branch: string,
  scheme: string,
  projectOrWorkspace: string
): string {
  return `name: Build Signed iOS IPA (OTA Ready via sparkfabrik/ios-build-action)

on:
  workflow_dispatch:
    inputs:
      repository:
        description: "iOS Git repository URL"
        required: true
        default: "${repoUrl}"
      branchName:
        description: "Branch name"
        required: false
        default: "${branch}"
      scheme:
        description: "Xcode Scheme"
        required: false
        default: "${scheme}"

jobs:
  build-signed-ipa:
    runs-on: macos-latest
    steps:
      - name: Clone Repository
        run: git clone --recurse-submodules --depth=1 --branch "\${{ inputs.branchName }}" "\${{ inputs.repository }}" workspace

      - name: Build & Sign Ad-Hoc IPA
        uses: sparkfabrik/ios-build-action@v2
        with:
          release-type: "Ad-Hoc"
          project-path: "workspace/${projectOrWorkspace}"
          scheme: "\${{ inputs.scheme }}"
          export-method: "ad-hoc"
          certificate-base64: \${{ secrets.BUILD_CERTIFICATE_BASE64 }}
          certificate-password: \${{ secrets.P12_PASSWORD }}
          provisioning-profile-base64: \${{ secrets.BUILD_PROVISION_PROFILE_BASE64 }}
          keychain-password: \${{ secrets.KEYCHAIN_PASSWORD }}

      - name: Upload OTA IPA Artifact
        uses: actions/upload-artifact@v4
        with:
          name: ios-ipa
          path: output.ipa
          retention-days: 3
`;
}

export async function inspectGitHubRepository(rawUrl: string): Promise<GitHubInspectionResult> {
  const parsed = parseGitHubRepoUrl(rawUrl);
  if (!parsed) {
    throw new Error('Enter a valid GitHub repository URL (e.g. https://github.com/owner/repo).');
  }

  const repoMeta = await fetchGitHubJson<{
    name: string;
    full_name: string;
    description: string | null;
    default_branch: string;
    stargazers_count: number;
    html_url: string;
    language: string | null;
    owner?: { avatar_url?: string };
  }>(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`);

  if (!repoMeta) {
    throw new Error(`Could not fetch GitHub repository "${parsed.fullName}". Make sure it exists and is public.`);
  }

  const branch = parsed.branchHint || repoMeta.default_branch || 'main';
  const rootFiles =
    (await fetchGitHubJson<Array<{ name: string; path: string; type: string }>>(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents?ref=${encodeURIComponent(branch)}`
    )) || [];

  const fileNames = new Set(rootFiles.map((f) => f.name.toLowerCase()));
  let detectedStack = 'Native Mobile Project';
  let suggestedBundleId = `com.${sanitizeSlug(parsed.owner).replace(/-/g, '')}.${sanitizeSlug(parsed.repo).replace(/-/g, '')}`;
  let suggestedVersionName = '1.0.0';
  let suggestedWorkspaceOrProject = `${repoMeta.name}.xcodeproj`;
  const suggestedScheme = repoMeta.name;

  if (fileNames.has('pubspec.yaml')) {
    detectedStack = 'Flutter (Android + iOS)';
    const pubspec = await fetchGitHubRawText(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/pubspec.yaml?ref=${encodeURIComponent(branch)}`
    );
    const verMatch = pubspec.match(/^version:\s*([0-9]+\.[0-9]+\.[0-9]+)/m);
    if (verMatch) suggestedVersionName = verMatch[1];
    suggestedWorkspaceOrProject = 'ios/Runner.xcworkspace';
  } else if (fileNames.has('package.json')) {
    const pkgText = await fetchGitHubRawText(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/package.json?ref=${encodeURIComponent(branch)}`
    );
    if (pkgText.includes('react-native') || pkgText.includes('expo')) {
      detectedStack = pkgText.includes('expo') ? 'Expo / React Native' : 'React Native';
      suggestedWorkspaceOrProject = `ios/${repoMeta.name}.xcworkspace`;
    }
    const verMatch = pkgText.match(/"version"\s*:\s*"([^"]+)"/);
    if (verMatch) suggestedVersionName = verMatch[1];
  } else if (fileNames.has('build.gradle') || fileNames.has('build.gradle.kts') || fileNames.has('gradlew')) {
    detectedStack = 'Android Gradle / Kotlin';
  } else if (
    rootFiles.some((f) => f.name.endsWith('.xcodeproj') || f.name.endsWith('.xcworkspace')) ||
    fileNames.has('package.swift')
  ) {
    detectedStack = 'Swift / Xcode iOS';
    const xc =
      rootFiles.find((f) => f.name.endsWith('.xcworkspace')) ||
      rootFiles.find((f) => f.name.endsWith('.xcodeproj'));
    if (xc) suggestedWorkspaceOrProject = xc.path;
  }

  // Try extracting Android applicationId + versionName from app/build.gradle(.kts)
  for (const gradlePath of ['app/build.gradle.kts', 'app/build.gradle']) {
    const gradle = await fetchGitHubRawText(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/${gradlePath}?ref=${encodeURIComponent(branch)}`
    );
    if (gradle) {
      const appIdMatch = gradle.match(/applicationId\s*=?\s*["']([^"']+)["']/);
      const verMatch = gradle.match(/versionName\s*=?\s*["']([^"']+)["']/);
      if (appIdMatch) suggestedBundleId = appIdMatch[1];
      if (verMatch) suggestedVersionName = verMatch[1];
      break;
    }
  }

  // Check ios/ subfolder for xcworkspace/xcodeproj if root didn't show it
  if (fileNames.has('ios')) {
    const iosFiles =
      (await fetchGitHubJson<Array<{ name: string; path: string }>>(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/ios?ref=${encodeURIComponent(branch)}`
      )) || [];
    const iosXc =
      iosFiles.find((f) => f.name.endsWith('.xcworkspace')) ||
      iosFiles.find((f) => f.name.endsWith('.xcodeproj'));
    if (iosXc) suggestedWorkspaceOrProject = iosXc.path;
  }

  const workflowsDir =
    (await fetchGitHubJson<Array<{ name: string }>>(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/.github/workflows?ref=${encodeURIComponent(branch)}`
    )) || [];
  const existingWorkflows = workflowsDir.map((w) => w.name);

  // Fetch GitHub Releases & extract real .apk / .ipa assets
  const releases =
    (await fetchGitHubJson<
      Array<{
        tag_name: string;
        published_at: string;
        assets?: Array<{
          id: number;
          name: string;
          size: number;
          browser_download_url: string;
        }>;
      }>
    >(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/releases?per_page=8`)) || [];

  const releaseAssets: GitHubReleaseAssetInfo[] = [];
  for (const rel of releases) {
    for (const asset of rel.assets || []) {
      const lower = asset.name.toLowerCase();
      if (lower.endsWith('.apk') || lower.endsWith('.ipa')) {
        releaseAssets.push({
          id: asset.id,
          name: asset.name,
          platform: lower.endsWith('.ipa') ? 'ios' : 'android',
          sizeMb: Number((asset.size / (1024 * 1024)).toFixed(2)),
          downloadUrl: asset.browser_download_url,
          releaseTag: rel.tag_name,
          publishedAt: (rel.published_at || '').slice(0, 10),
        });
      }
    }
  }

  const runsPayload = await fetchGitHubJson<{
    workflow_runs?: Array<{
      id: number;
      name: string;
      status: string;
      conclusion: string | null;
      html_url: string;
      created_at: string;
    }>;
  }>(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/actions/runs?per_page=5`);

  const recentRuns = (runsPayload?.workflow_runs || []).map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    conclusion: r.conclusion,
    htmlUrl: r.html_url,
    createdAt: r.created_at,
  }));

  return {
    repo: {
      ...parsed,
      description: repoMeta.description || '',
      defaultBranch: branch,
      stars: repoMeta.stargazers_count || 0,
      avatarUrl: repoMeta.owner?.avatar_url || '',
      language: repoMeta.language || 'Mobile',
    },
    detectedStack,
    suggestedAppName: repoMeta.name
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()),
    suggestedBundleId,
    suggestedVersionName,
    suggestedScheme,
    suggestedWorkspaceOrProject,
    existingWorkflows,
    releaseAssets,
    recentRuns,
    workflows: {
      androidYaml: buildAndroidNi554nWorkflow(parsed.htmlUrl, branch),
      iosUnsignedYaml: buildIosUnsignedWorkflow(
        parsed.htmlUrl,
        branch,
        suggestedScheme,
        suggestedWorkspaceOrProject,
        detectedStack
      ),
      iosSignedYaml: buildIosSignedWorkflow(
        parsed.htmlUrl,
        branch,
        suggestedScheme,
        suggestedWorkspaceOrProject
      ),
    },
    ni554nLaunchUrl: 'https://github.com/ni554n/apk-builder-action/actions/workflows/build-apk.yaml',
  };
}

export async function dispatchGitHubWorkflowBuild(params: {
  builderRepo: string;
  workflowFile: string;
  ref?: string;
  inputs: Record<string, string>;
}): Promise<{ dispatched: boolean; workflowUrl: string }> {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  if (!token) {
    throw new Error(
      'Server GITHUB_TOKEN is not configured. Copy or commit the generated workflow YAML to your GitHub repo Actions tab to run cloud builds.'
    );
  }
  const parsed = parseGitHubRepoUrl(params.builderRepo);
  if (!parsed) {
    throw new Error('Invalid builder GitHub repository.');
  }
  const safeWorkflow = path.basename(params.workflowFile || 'build-apk.yaml');
  const ref = (params.ref || 'main').trim() || 'main';

  const res = await fetch(
    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/actions/workflows/${encodeURIComponent(safeWorkflow)}/dispatches`,
    {
      method: 'POST',
      headers: {
        ...getGitHubHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ref,
        inputs: params.inputs,
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub Actions dispatch failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  return {
    dispatched: true,
    workflowUrl: `https://github.com/${parsed.owner}/${parsed.repo}/actions/workflows/${encodeURIComponent(safeWorkflow)}`,
  };
}

function validateAllowedDownloadUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS GitHub download URLs are permitted.');
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_DOWNLOAD_HOSTS.has(host)) {
    throw new Error(`Host "${host}" is not an allowed GitHub release/artifact domain.`);
  }
  return parsed;
}

export async function importGitHubAssetToDeveloperApp(params: {
  req: Request;
  devAccount: StoredAccount;
  assetUrl: string;
  platform: 'android' | 'ios';
  name: string;
  subtitle?: string;
  bundleId?: string;
  versionName?: string;
  category?: string;
  shortDescription?: string;
  containsAds: boolean;
  contentRating?: string;
  contentDescriptors?: string;
  interactiveElements?: string;
  targetAppSlug?: string;
  sourceRepoUrl?: string;
}): Promise<AppListing> {
  const validatedUrl = validateAllowedDownloadUrl(params.assetUrl);
  const res = await fetch(validatedUrl.toString(), {
    headers: getGitHubHeaders('application/octet-stream'),
    redirect: 'follow',
  });
  if (!res.ok || !res.body) {
    throw new Error(`Unable to download asset from GitHub (HTTP ${res.status}).`);
  }

  const finalUrl = res.url ? validateAllowedDownloadUrl(res.url) : validatedUrl;
  void finalUrl;

  const tmpDir = path.resolve(DATA_DIR, 'tmp-uploads');
  fs.mkdirSync(tmpDir, { recursive: true });
  const tmpFile = path.resolve(tmpDir, `gh-${crypto.randomUUID()}.bin`);
  const extractDir = path.resolve(tmpDir, `gh-extract-${crypto.randomUUID()}`);

  try {
    const nodeStream = Readable.fromWeb(res.body as unknown as import('stream/web').ReadableStream);
    await pipeline(nodeStream, fs.createWriteStream(tmpFile));

    const cleanName = params.name.trim();
    if (!cleanName) {
      throw new Error('App name is required.');
    }

    const apps = readApps();
    const isUpdate = Boolean(params.targetAppSlug && params.targetAppSlug !== 'new');
    const slug = isUpdate
      ? sanitizeSlug(params.targetAppSlug || '')
      : sanitizeSlug(cleanName);

    if (!slug || !isValidSlug(slug)) {
      throw new Error('Valid app slug is required.');
    }

    const existingIdx = apps.findIndex((a) => a.slug === slug);
    if (isUpdate) {
      if (existingIdx === -1) {
        throw new Error('Selected app to update was not found.');
      }
      if (
        apps[existingIdx].ownerAccountId !== params.devAccount.id &&
        apps[existingIdx].developerSlug !== params.devAccount.subdomain
      ) {
        throw new Error('Ownership mismatch for selected app.');
      }
    } else if (existingIdx >= 0) {
      throw new Error(`An app with slug "${slug}" already exists. Choose "Update existing app" instead.`);
    }

    const targetExt = params.platform === 'ios' ? '.ipa' : '.apk';
    let sourceBinaryPath = tmpFile;

    // If URL is a ZIP artifact from GitHub Actions, locate & extract the first .apk / .ipa
    const lowerUrlPath = validatedUrl.pathname.toLowerCase();
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (lowerUrlPath.endsWith('.zip') || lowerUrlPath.includes('/artifacts/') || contentType.includes('zip')) {
      fs.mkdirSync(extractDir, { recursive: true });
      await execFileAsync('unzip', ['-o', '-q', tmpFile, '-d', extractDir]);
      const foundBinary = findFirstFileByExt(extractDir, targetExt);
      if (!foundBinary) {
        throw new Error(`Downloaded GitHub artifact ZIP did not contain a ${targetExt} file.`);
      }
      sourceBinaryPath = foundBinary;
    }

    const versionName = (params.versionName || '1.0.0').trim() || '1.0.0';
    const appDir = resolveWithin(UPLOADS_DIR, slug);
    fs.mkdirSync(appDir, { recursive: true });
    const safeBinName = `${slug}-${versionName.replace(/[^a-zA-Z0-9._-]/g, '_')}${targetExt}`;
    const destBinPath = resolveWithin(appDir, safeBinName);
    const stat = fs.statSync(sourceBinaryPath);
    fs.copyFileSync(sourceBinaryPath, destBinPath);
    const sizeMb = Number((stat.size / (1024 * 1024)).toFixed(2));

    const existing = existingIdx >= 0 ? apps[existingIdx] : undefined;
    const today = new Date().toISOString().slice(0, 10);
    const bundleId =
      (params.bundleId || '').trim() ||
      existing?.bundleId ||
      `com.${params.devAccount.subdomain || 'dev'}.${slug.replace(/-/g, '')}`;
    const iconUrl = existing?.iconUrl || '/assets/appdrop-logo.jpg';

    let apkFileName = existing?.apkFileName;
    let apkSizeMb = existing?.apkSizeMb;
    let ipaFileName = existing?.ipaFileName;
    let ipaSizeMb = existing?.ipaSizeMb;

    if (params.platform === 'android') {
      apkFileName = safeBinName;
      apkSizeMb = sizeMb;
    } else {
      ipaFileName = safeBinName;
      ipaSizeMb = sizeMb;
      const proto = params.req.headers['x-forwarded-proto']?.toString().split(',')[0]?.trim() || params.req.protocol || 'https';
      const host = params.req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim() || params.req.get('host') || 'localhost:3000';
      const httpsBase = enforceHttpsUrl(`${proto}://${host}`);
      const fullIcon = iconUrl.startsWith('http') ? iconUrl : `${httpsBase}${iconUrl}`;
      const xml = generateManifestPlist({
        ipaUrl: `${httpsBase}/uploads/${encodeURIComponent(slug)}/${encodeURIComponent(ipaFileName)}`,
        iconUrl: fullIcon,
        bundleId,
        versionName,
        title: cleanName,
      });
      fs.writeFileSync(resolveWithin(appDir, 'manifest.plist'), xml, 'utf8');
    }

    const versionCode = (existing?.versionCode || 0) + 1;
    const rawRating = String(params.contentRating || existing?.contentRating || '3+').trim();
    const contentRating = ['3+', '7+', '12+', '16+', '18+'].includes(rawRating) ? rawRating : '3+';
    const iosAgeRating = contentRating === '3+' ? '4+' : contentRating;
    const whatsNew = params.sourceRepoUrl
      ? `Built & imported from GitHub (${params.sourceRepoUrl}) — v${versionName}`
      : `Imported GitHub release v${versionName}`;

    const newRelease: AppRelease = {
      id: `rel-${crypto.randomUUID().slice(0, 8)}`,
      versionName,
      versionCode,
      releaseDate: today,
      notes: whatsNew,
      apkFileName,
      apkSizeMb,
      ipaFileName,
      ipaSizeMb,
      platformSupport: [
        ...(apkFileName ? (['android'] as const) : []),
        ...(ipaFileName ? (['ios'] as const) : []),
      ],
    };

    const savedApp: AppListing = {
      slug,
      name: cleanName,
      subtitle: (params.subtitle || existing?.subtitle || 'Imported from GitHub release').trim(),
      developer: params.devAccount.displayName,
      developerSlug: params.devAccount.subdomain,
      ownerAccountId: params.devAccount.id,
      bundleId,
      versionName,
      versionCode,
      category: (params.category || existing?.category || 'Utilities').trim(),
      contentRating,
      iosAgeRating,
      contentDescriptors: params.contentDescriptors || existing?.contentDescriptors || 'Suitable for all age groups',
      interactiveElements: params.interactiveElements || existing?.interactiveElements || 'No In-App Purchases',
      containsAds: params.containsAds,
      languages: existing?.languages || 'EN',
      shortDescription:
        (params.shortDescription || existing?.shortDescription || params.subtitle || 'GitHub build release').trim(),
      fullDescription:
        existing?.fullDescription ||
        (params.shortDescription || 'Distributed via AppDrop Developer Console & GitHub Builder.').trim(),
      whatsNew,
      updatedAt: today,
      status: 'live',
      iconUrl,
      screenshots: existing?.screenshots || ['/src/assets/images/fieldpulse_screen_1_1797495612090.jpg'],
      apkFileName,
      apkSizeMb,
      ipaFileName,
      ipaSizeMb,
      testFlightUrl: existing?.testFlightUrl,
      pwaUrl: existing?.pwaUrl,
      downloads: existing?.downloads ?? 0,
      ratingAverage: existing?.ratingAverage ?? 5.0,
      ratingCount: existing?.ratingCount ?? 1,
      ratingBreakdown: existing?.ratingBreakdown ?? { '5': 1, '4': 0, '3': 0, '2': 0, '1': 0 },
      requiresAndroid: existing?.requiresAndroid || 'Android 9.0 and up',
      iosCompatibility: existing?.iosCompatibility || 'iOS 15.0 or later',
      dataSafety: existing?.dataSafety ?? [
        {
          id: 'ds-gh-1',
          title: 'Data is encrypted in transit',
          detail: 'Distributed directly from source repository build artifacts over HTTPS.',
          category: 'encryption',
        },
      ],
      releaseHistory: [newRelease, ...(existing?.releaseHistory || [])].slice(0, 30),
      reviews: existing?.reviews ?? [],
    };

    if (existingIdx >= 0) {
      apps[existingIdx] = savedApp;
    } else {
      apps.unshift(savedApp);
    }
    writeApps(apps);
    return savedApp;
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true });
  }
}

function findFirstFileByExt(dir: string, ext: string): string | null {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = findFirstFileByExt(full, ext);
      if (nested) return nested;
    } else if (entry.name.toLowerCase().endsWith(ext)) {
      return full;
    }
  }
  return null;
}
