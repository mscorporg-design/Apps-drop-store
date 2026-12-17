import { createRequire } from 'node:module';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';

const require = createRequire(import.meta.url);
const archiver = require('archiver') as (
  format: 'zip' | 'tar',
  options?: import('archiver').ArchiverOptions
) => import('archiver').Archiver;
import { createServer as createViteServer } from 'vite';
import type { AppListing, AppRelease, AppReview } from './src/types/app.ts';
import { enforceHttpsUrl, generateManifestPlist } from './server/manifest.ts';
import {
  authenticateAccount,
  claimAdminPassword,
  createAccountSessionToken,
  createSessionToken,
  ensureStorageInitialized,
  getAccountBySessionToken,
  getEnvPasscode,
  isReservedSlug,
  isSessionTokenValid,
  isValidSlug,
  readAccounts,
  readApps,
  readAuthRecord,
  registerAccount,
  resolveWithin,
  revokeAccountSessionToken,
  revokeSessionToken,
  ROOT_DIR,
  sanitizeSlug,
  toPublicProfile,
  UPLOADS_DIR,
  verifyAdminPassword,
  writeAccounts,
  writeApps,
  type StoredAccount,
} from './server/store.ts';
import {
  dispatchGitHubWorkflowBuild,
  importGitHubAssetToDeveloperApp,
  inspectGitHubRepository,
} from './server/githubBuilder.ts';

const PORT = 3000;
const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB

ensureStorageInitialized();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

const uploadTempDir = path.resolve(ROOT_DIR, 'data', 'tmp-uploads');
fs.mkdirSync(uploadTempDir, { recursive: true });

const upload = multer({
  dest: uploadTempDir,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 14 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'icon' || file.fieldname === 'screenshots') {
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        return cb(null, true);
      }
      return cb(new Error('Images must be PNG, JPG, or WEBP'));
    }
    if (file.fieldname === 'apkFile') {
      if (ext === '.apk') return cb(null, true);
      return cb(new Error('Android build must have .apk extension'));
    }
    if (file.fieldname === 'ipaFile') {
      if (ext === '.ipa') return cb(null, true);
      return cb(new Error('iOS build must have .ipa extension'));
    }
    return cb(new Error('Unsupported upload field'));
  },
});

function getBaseUrl(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto']?.toString().split(',')[0]?.trim() || req.protocol || 'https';
  const host = req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getHttpsBaseUrl(req: Request): string {
  return enforceHttpsUrl(getBaseUrl(req));
}

function enrichApp(listing: AppListing, req: Request): AppListing {
  const baseUrl = getBaseUrl(req);
  const httpsBaseUrl = getHttpsBaseUrl(req);

  const apkDownloadUrl = listing.apkFileName
    ? `${baseUrl}/download.php?app=${encodeURIComponent(listing.slug)}&platform=android`
    : undefined;
  const ipaDownloadUrl = listing.ipaFileName
    ? `${baseUrl}/download.php?app=${encodeURIComponent(listing.slug)}&platform=ios`
    : undefined;
  const manifestUrl = listing.ipaFileName
    ? `${httpsBaseUrl}/uploads/${encodeURIComponent(listing.slug)}/manifest.plist`
    : undefined;
  const itmsServicesUrl = manifestUrl
    ? `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`
    : undefined;

  return {
    ...listing,
    apkDownloadUrl,
    ipaDownloadUrl,
    manifestUrl,
    itmsServicesUrl,
  };
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim();
}

function getRequestHost(req: Request): string {
  const raw = req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim() || req.get('host') || '';
  return raw.split(':')[0].toLowerCase();
}

function detectSubdomainSlug(req: Request): string | null {
  const queryDev = sanitizeSlug(req.query.dev?.toString() || '');
  if (queryDev) return queryDev;

  const host = getRequestHost(req);
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return null;
  }

  const configuredDomain = (process.env.PRIMARY_DOMAIN || '').trim().toLowerCase();
  if (configuredDomain && host.endsWith('.' + configuredDomain)) {
    const prefix = host.slice(0, host.length - configuredDomain.length - 1);
    if (prefix && !prefix.includes('.') && !isReservedSlug(prefix)) {
      return sanitizeSlug(prefix);
    }
    return null;
  }

  // Ignore Cloud Run preview hostnames when extracting wildcard subdomains
  if (host.endsWith('.run.app') || host.endsWith('.web.app')) {
    return null;
  }

  const parts = host.split('.');
  if (parts.length >= 3) {
    const candidate = parts[0];
    if (candidate && !isReservedSlug(candidate)) {
      return sanitizeSlug(candidate);
    }
  }
  return null;
}

function getPrimaryDomain(req: Request): string {
  const configured = (process.env.PRIMARY_DOMAIN || '').trim().toLowerCase();
  if (configured) return configured;
  const host = getRequestHost(req);
  if (!host || host === 'localhost') return 'yourdomain.com';
  if (!host.endsWith('.run.app') && !host.endsWith('.web.app')) {
    const parts = host.split('.');
    if (parts.length >= 3 && parts[0] && !isReservedSlug(parts[0])) {
      return parts.slice(1).join('.');
    }
  }
  return host;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isSessionTokenValid(token)) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

function requireDeveloper(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const account = getAccountBySessionToken(token);
  if (!account || account.role !== 'developer') {
    res.status(401).json({ error: 'Developer account sign-in required' });
    return;
  }
  (req as Request & { account?: StoredAccount }).account = account;
  next();
}

function requireAccount(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const account = getAccountBySessionToken(token);
  if (!account) {
    res.status(401).json({ error: 'Account sign-in required' });
    return;
  }
  (req as Request & { account?: StoredAccount }).account = account;
  next();
}

function removeUploadedTempFiles(filesMap: Record<string, Express.Multer.File[]> | undefined): void {
  if (!filesMap) return;
  for (const list of Object.values(filesMap)) {
    for (const f of list) {
      if (f.path && fs.existsSync(f.path)) {
        fs.unlinkSync(f.path);
      }
    }
  }
}

function moveValidatedFile(tmpPath: string, targetPath: string): number {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const stat = fs.statSync(tmpPath);
  fs.renameSync(tmpPath, targetPath);
  return Number((stat.size / (1024 * 1024)).toFixed(2));
}

// Serve uploaded icons, screenshots, and binaries safely
app.use('/uploads', (req, res, next) => {
  const reqPath = decodeURIComponent(req.path).replace(/^\/+/, '');
  if (!reqPath) {
    res.status(404).end();
    return;
  }
  if (reqPath.endsWith('/manifest.plist') || reqPath.endsWith('manifest.plist')) {
    return next();
  }
  try {
    const filePath = resolveWithin(UPLOADS_DIR, reqPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.apk') {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    } else if (ext === '.ipa') {
      res.setHeader('Content-Type', 'application/octet-stream');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  } catch {
    res.status(400).end();
  }
});

// Dynamic iOS OTA manifest.plist endpoint (enforces HTTPS URLs)
app.get(['/uploads/:slug/manifest.plist', '/manifest.php'], (req, res) => {
  const rawSlug = (req.params.slug || req.query.app?.toString() || '').trim();
  if (!isValidSlug(rawSlug)) {
    res.status(400).send('Invalid app slug');
    return;
  }
  const apps = readApps();
  const appItem = apps.find((a) => a.slug === rawSlug);
  if (!appItem || !appItem.ipaFileName) {
    res.status(404).send('iOS IPA build not configured for this app');
    return;
  }
  const httpsBase = getHttpsBaseUrl(req);
  const ipaUrl = `${httpsBase}/uploads/${encodeURIComponent(appItem.slug)}/${encodeURIComponent(appItem.ipaFileName)}`;
  const iconUrl = appItem.iconUrl.startsWith('http')
    ? appItem.iconUrl
    : `${httpsBase}${appItem.iconUrl.startsWith('/') ? '' : '/'}${appItem.iconUrl}`;

  const xml = generateManifestPlist({
    ipaUrl,
    iconUrl,
    bundleId: appItem.bundleId,
    versionName: appItem.versionName,
    title: appItem.name,
  });

  // Also persist latest manifest.plist inside uploads/<slug>/manifest.plist
  try {
    const manifestPath = resolveWithin(UPLOADS_DIR, appItem.slug, 'manifest.plist');
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, xml, 'utf8');
  } catch {
    // Non-fatal if disk write fails
  }

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(xml);
});

// Direct APK / IPA download endpoint (compatible with /download.php?app=SLUG&platform=android|ios)
function handleDownload(req: Request, res: Response): void {
  const rawSlug = (req.params.slug || req.query.app?.toString() || '').trim();
  const platform = (req.params.platform || req.query.platform?.toString() || 'android').toLowerCase();

  if (!isValidSlug(rawSlug) || (platform !== 'android' && platform !== 'ios')) {
    res.status(400).json({ error: 'Invalid app or platform parameter' });
    return;
  }

  const apps = readApps();
  const idx = apps.findIndex((a) => a.slug === rawSlug);
  if (idx === -1) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  const appItem = apps[idx];
  const fileName = platform === 'android' ? appItem.apkFileName : appItem.ipaFileName;
  if (!fileName) {
    res.status(404).json({ error: `No ${platform.toUpperCase()} package available` });
    return;
  }

  try {
    const filePath = resolveWithin(UPLOADS_DIR, appItem.slug, fileName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Package binary missing from storage' });
      return;
    }

    const stat = fs.statSync(filePath);
    apps[idx] = { ...appItem, downloads: appItem.downloads + 1 };
    writeApps(apps);

    const downloadName = `${appItem.slug}-${appItem.versionName}.${platform === 'android' ? 'apk' : 'ipa'}`;
    res.setHeader(
      'Content-Type',
      platform === 'android' ? 'application/vnd.android.package-archive' : 'application/octet-stream'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(filePath).pipe(res);
  } catch {
    res.status(500).json({ error: 'Failed to stream package' });
  }
}

app.get('/download.php', handleDownload);
app.get('/api/apps/:slug/download/:platform', handleDownload);

// Store Context (detects Developer Subdomain vs Main Domain)
app.get('/api/context', (req, res) => {
  const sub = detectSubdomainSlug(req);
  const accounts = readAccounts();
  const activeDev = sub
    ? accounts.find((a) => a.role === 'developer' && a.subdomain === sub) || null
    : null;
  res.json({
    mainOrigin: getBaseUrl(req),
    primaryDomain: getPrimaryDomain(req),
    activeDeveloper: activeDev ? toPublicProfile(activeDev) : null,
  });
});

// Public Profile & Developer Subdomain Directory
app.get('/api/profiles/directory', (_req, res) => {
  const accounts = readAccounts();
  const developers = accounts.filter((a) => a.role === 'developer').map(toPublicProfile);
  const users = accounts.filter((a) => a.role === 'user').map(toPublicProfile);
  res.json({ developers, users });
});

app.get('/api/profiles/user/:slug', (req, res) => {
  const slug = sanitizeSlug(req.params.slug || '');
  if (!slug || !isValidSlug(slug) || isReservedSlug(slug)) {
    res.status(404).json({ error: 'User profile not found' });
    return;
  }
  const account = readAccounts().find((a) => a.role === 'user' && a.slug === slug);
  if (!account) {
    res.status(404).json({ error: 'User profile not found' });
    return;
  }
  const savedSet = new Set(account.savedAppSlugs || []);
  const savedApps = readApps()
    .filter((a) => a.status === 'live' && savedSet.has(a.slug))
    .map((a) => enrichApp(a, req));
  res.json({ profile: toPublicProfile(account), savedApps });
});

app.get('/api/profiles/developer/:subdomain', (req, res) => {
  const subdomain = sanitizeSlug(req.params.subdomain || '');
  if (!subdomain || !isValidSlug(subdomain)) {
    res.status(404).json({ error: 'Developer subdomain not found' });
    return;
  }
  const account = readAccounts().find((a) => a.role === 'developer' && a.subdomain === subdomain);
  if (!account) {
    res.status(404).json({ error: 'Developer subdomain not found' });
    return;
  }
  const apps = readApps()
    .filter((a) => a.status === 'live' && (a.developerSlug === subdomain || a.ownerAccountId === account.id))
    .map((a) => enrichApp(a, req));
  res.json({ profile: toPublicProfile(account), apps });
});

// User & Developer Account Auth Routes
app.post('/api/accounts/register', (req, res) => {
  const role = req.body?.role === 'developer' ? 'developer' : 'user';
  const displayName = String(req.body?.displayName || '').trim().slice(0, 80);
  const email = String(req.body?.email || '').trim().slice(0, 120);
  const password = String(req.body?.password || '');
  const slug = String(req.body?.slug || '').trim();
  const subdomain = String(req.body?.subdomain || '').trim();
  const bio = String(req.body?.bio || '').trim().slice(0, 280);
  const website = String(req.body?.website || '').trim().slice(0, 180);

  if (!displayName) {
    res.status(400).json({ error: 'Display name is required.' });
    return;
  }
  try {
    const account = registerAccount({
      role,
      displayName,
      email,
      password,
      slug,
      subdomain,
      bio,
      website: website ? enforceHttpsUrl(website) : undefined,
    });
    const token = createAccountSessionToken(account.id);
    res.status(201).json({ token, profile: toPublicProfile(account) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to register account' });
  }
});

app.post('/api/accounts/login', (req, res) => {
  const email = String(req.body?.email || '');
  const password = String(req.body?.password || '');
  const account = authenticateAccount(email, password);
  if (!account) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = createAccountSessionToken(account.id);
  res.json({ token, profile: toPublicProfile(account) });
});

app.post('/api/accounts/logout', (req, res) => {
  revokeAccountSessionToken(extractBearerToken(req));
  res.json({ ok: true });
});

app.get('/api/accounts/me', requireAccount, (req, res) => {
  const account = (req as Request & { account: StoredAccount }).account;
  const allApps = readApps();
  const apps =
    account.role === 'developer'
      ? allApps
          .filter((a) => a.ownerAccountId === account.id || a.developerSlug === account.subdomain)
          .map((a) => enrichApp(a, req))
      : allApps
          .filter((a) => a.status === 'live' && (account.savedAppSlugs || []).includes(a.slug))
          .map((a) => enrichApp(a, req));
  res.json({ profile: toPublicProfile(account), apps });
});

app.patch('/api/accounts/me', requireAccount, (req, res) => {
  const current = (req as Request & { account: StoredAccount }).account;
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.id === current.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const displayName = String(req.body?.displayName || current.displayName).trim().slice(0, 80);
  const bio = String(req.body?.bio ?? current.bio ?? '').trim().slice(0, 280);
  const websiteRaw = String(req.body?.website ?? current.website ?? '').trim().slice(0, 180);
  const website = websiteRaw ? enforceHttpsUrl(websiteRaw) : undefined;

  let nextSlug = current.slug;
  if (typeof req.body?.slug === 'string' && req.body.slug.trim()) {
    const candidate = sanitizeSlug(req.body.slug);
    if (!candidate || !isValidSlug(candidate) || isReservedSlug(candidate)) {
      res.status(400).json({ error: 'Invalid profile URL slug.' });
      return;
    }
    if (accounts.some((a) => a.id !== current.id && a.slug === candidate && a.claimed)) {
      res.status(409).json({ error: 'That profile URL slug is already taken.' });
      return;
    }
    nextSlug = candidate;
  }

  let nextSubdomain = current.subdomain;
  if (current.role === 'developer' && typeof req.body?.subdomain === 'string' && req.body.subdomain.trim()) {
    const candidateSub = sanitizeSlug(req.body.subdomain);
    if (!candidateSub || !isValidSlug(candidateSub) || isReservedSlug(candidateSub)) {
      res.status(400).json({ error: 'Invalid developer subdomain.' });
      return;
    }
    if (accounts.some((a) => a.id !== current.id && a.subdomain === candidateSub && a.claimed)) {
      res.status(409).json({ error: 'That developer subdomain is already taken.' });
      return;
    }
    nextSubdomain = candidateSub;
  }

  const updated: StoredAccount = {
    ...accounts[idx],
    displayName: displayName || accounts[idx].displayName,
    bio,
    website,
    slug: nextSlug,
    subdomain: nextSubdomain,
  };
  accounts[idx] = updated;
  writeAccounts(accounts);

  // Sync developer name/subdomain onto owned apps
  if (updated.role === 'developer') {
    const apps = readApps();
    let changed = false;
    const synced = apps.map((a) => {
      if (a.ownerAccountId === updated.id || a.developerSlug === current.subdomain) {
        changed = true;
        return {
          ...a,
          developer: updated.displayName,
          developerSlug: updated.subdomain,
          ownerAccountId: updated.id,
        };
      }
      return a;
    });
    if (changed) writeApps(synced);
  }

  res.json({ profile: toPublicProfile(updated) });
});

app.post('/api/accounts/me/saved/:appSlug', requireAccount, (req, res) => {
  const current = (req as Request & { account: StoredAccount }).account;
  const appSlug = sanitizeSlug(req.params.appSlug || '');
  const apps = readApps();
  if (!apps.some((a) => a.slug === appSlug && a.status === 'live')) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.id === current.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const existing = new Set(accounts[idx].savedAppSlugs || []);
  let saved = false;
  if (existing.has(appSlug)) {
    existing.delete(appSlug);
  } else {
    existing.add(appSlug);
    saved = true;
  }
  accounts[idx] = { ...accounts[idx], savedAppSlugs: Array.from(existing) };
  writeAccounts(accounts);
  res.json({ saved, profile: toPublicProfile(accounts[idx]) });
});

// Public Store API (automatically filters by developer subdomain when active)
app.get('/api/apps', (req, res) => {
  const token = extractBearerToken(req);
  const isAdmin = isSessionTokenValid(token);
  const subFilter = detectSubdomainSlug(req);
  const apps = readApps()
    .filter((a) => (isAdmin || a.status === 'live') && (!subFilter || a.developerSlug === subFilter))
    .map((a) => enrichApp(a, req));
  res.json({ apps });
});

app.get('/api/apps/:slug', (req, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid app slug' });
    return;
  }
  const token = extractBearerToken(req);
  const isAdmin = isSessionTokenValid(token);
  const found = readApps().find((a) => a.slug === slug);
  if (!found || (found.status !== 'live' && !isAdmin)) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  res.json({ app: enrichApp(found, req) });
});

app.post('/api/apps/:slug/reviews', (req, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid app slug' });
    return;
  }

  const author = String(req.body?.author || '').trim().slice(0, 60);
  const title = String(req.body?.title || '').trim().slice(0, 90);
  const body = String(req.body?.body || '').trim().slice(0, 600);
  const deviceModel = String(req.body?.deviceModel || '').trim().slice(0, 50);
  const platform = req.body?.platform === 'ios' ? 'ios' : 'android';
  const rating = Number(req.body?.rating);

  if (!author || !body || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Please enter your name, a 1-5 rating, and review text.' });
    return;
  }

  const apps = readApps();
  const idx = apps.findIndex((a) => a.slug === slug && a.status === 'live');
  if (idx === -1) {
    res.status(404).json({ error: 'App not found' });
    return;
  }

  const current = apps[idx];
  const review: AppReview = {
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    author,
    rating,
    date: new Date().toISOString().slice(0, 10),
    platform,
    title: title || undefined,
    body,
    deviceModel: deviceModel || undefined,
  };

  const nextBreakdown = { ...current.ratingBreakdown };
  const key = String(rating) as '1' | '2' | '3' | '4' | '5';
  nextBreakdown[key] = (nextBreakdown[key] || 0) + 1;

  const nextCount = current.ratingCount + 1;
  const totalStars =
    nextBreakdown['5'] * 5 +
    nextBreakdown['4'] * 4 +
    nextBreakdown['3'] * 3 +
    nextBreakdown['2'] * 2 +
    nextBreakdown['1'] * 1;
  const nextAvg = Number((totalStars / Math.max(1, nextCount)).toFixed(1));

  apps[idx] = {
    ...current,
    ratingCount: nextCount,
    ratingAverage: nextAvg,
    ratingBreakdown: nextBreakdown,
    reviews: [review, ...current.reviews].slice(0, 50),
  };
  writeApps(apps);
  res.status(201).json({ app: enrichApp(apps[idx], req), review });
});

// Admin Auth Routes
app.get('/api/admin/auth/status', (req, res) => {
  const envConfigured = Boolean(getEnvPasscode());
  const claimed = Boolean(readAuthRecord());
  const token = extractBearerToken(req);
  const authenticated = isSessionTokenValid(token);
  res.json({ envConfigured, claimed, authenticated });
});

app.post('/api/admin/auth/claim', (req, res) => {
  const password = String(req.body?.password || '');
  if (password.length < 6) {
    res.status(400).json({ error: 'Choose an admin password with at least 6 characters.' });
    return;
  }
  try {
    claimAdminPassword(password);
    const token = createSessionToken();
    res.status(201).json({ token });
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to claim admin access' });
  }
});

app.post('/api/admin/auth/login', (req, res) => {
  const password = String(req.body?.password || '');
  if (!password || !verifyAdminPassword(password)) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  }
  const token = createSessionToken();
  res.json({ token });
});

app.post('/api/admin/auth/logout', (req, res) => {
  revokeSessionToken(extractBearerToken(req));
  res.json({ ok: true });
});

// Protected Admin Upload & CRUD Routes
const uploadFields = upload.fields([
  { name: 'icon', maxCount: 1 },
  { name: 'screenshots', maxCount: 8 },
  { name: 'apkFile', maxCount: 1 },
  { name: 'ipaFile', maxCount: 1 },
]);

function handleCreateOrUpdateApp(isUpdate: boolean, ownerScope: 'admin' | 'developer' = 'admin') {
  return (req: Request, res: Response) => {
    const devAccount = (req as Request & { account?: StoredAccount }).account;
    uploadFields(req, res, (uploadErr) => {
      const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
      if (uploadErr) {
        removeUploadedTempFiles(filesMap);
        res.status(400).json({ error: uploadErr.message || 'Upload validation failed' });
        return;
      }

      try {
        const apps = readApps();
        const existingSlug = isUpdate ? String(req.params.slug || '').trim() : '';
        const existingIdx = isUpdate ? apps.findIndex((a) => a.slug === existingSlug) : -1;

        if (isUpdate && existingIdx === -1) {
          removeUploadedTempFiles(filesMap);
          res.status(404).json({ error: 'App not found' });
          return;
        }

        if (
          ownerScope === 'developer' &&
          isUpdate &&
          existingIdx >= 0 &&
          devAccount &&
          apps[existingIdx].ownerAccountId !== devAccount.id &&
          apps[existingIdx].developerSlug !== devAccount.subdomain
        ) {
          removeUploadedTempFiles(filesMap);
          res.status(403).json({ error: 'You can only update apps owned by your developer studio.' });
          return;
        }

        const name = String(req.body?.name || '').trim();
        const rawSlugInput = String(req.body?.slug || name).trim();
        const slug = isUpdate ? existingSlug : sanitizeSlug(rawSlugInput);

        if (!name || !slug || !isValidSlug(slug)) {
          removeUploadedTempFiles(filesMap);
          res.status(400).json({ error: 'Valid app name and URL slug (letters, numbers, hyphens) are required.' });
          return;
        }

        if (!isUpdate && apps.some((a) => a.slug === slug)) {
          removeUploadedTempFiles(filesMap);
          res.status(409).json({ error: `An app with slug "${slug}" already exists.` });
          return;
        }

        const subtitle = String(req.body?.subtitle || '').trim() || 'Private mobile release';
        const developer =
          ownerScope === 'developer' && devAccount
            ? devAccount.displayName
            : String(req.body?.developer || '').trim() || 'Independent Developer';
        const developerSlugInput = sanitizeSlug(String(req.body?.developerSlug || ''));
        const developerSlug =
          ownerScope === 'developer' && devAccount
            ? devAccount.subdomain
            : developerSlugInput || apps[existingIdx]?.developerSlug;
        const ownerAccountId =
          ownerScope === 'developer' && devAccount
            ? devAccount.id
            : apps[existingIdx]?.ownerAccountId;
        const bundleId = String(req.body?.bundleId || '').trim() || `com.appdrop.${slug.replace(/-/g, '')}`;
        const versionName = String(req.body?.versionName || '').trim() || '1.0.0';
        const versionCode = Math.max(1, parseInt(String(req.body?.versionCode || '1'), 10) || 1);
        const category = String(req.body?.category || '').trim() || 'Utilities';
        const rawRating = String(req.body?.contentRating || '').trim();
        const contentRating = ['3+', '7+', '12+', '16+', '18+'].includes(rawRating) ? rawRating : '3+';
        const defaultIosAge = contentRating === '3+' ? '4+' : contentRating;
        const iosAgeRating = String(req.body?.iosAgeRating || '').trim() || defaultIosAge;
        const contentDescriptors = String(req.body?.contentDescriptors || '').trim() || undefined;
        const interactiveElements = String(req.body?.interactiveElements || '').trim() || undefined;
        const rawContainsAds = String(req.body?.containsAds ?? '').trim().toLowerCase();
        let containsAds: boolean;
        if (['true', '1', 'yes'].includes(rawContainsAds)) {
          containsAds = true;
        } else if (['false', '0', 'no'].includes(rawContainsAds)) {
          containsAds = false;
        } else if (isUpdate && existingIdx >= 0) {
          containsAds = Boolean(apps[existingIdx].containsAds);
        } else {
          removeUploadedTempFiles(filesMap);
          res.status(400).json({ error: 'Please specify whether this app contains ads (Yes or No).' });
          return;
        }
        const languages = String(req.body?.languages || '').trim() || 'EN';
        const shortDescription = String(req.body?.shortDescription || '').trim();
        const fullDescription = String(req.body?.fullDescription || '').trim() || shortDescription;
        const whatsNew = String(req.body?.whatsNew || '').trim() || `Release ${versionName}`;
        const status = req.body?.status === 'draft' ? 'draft' : 'live';
        const testFlightUrlRaw = String(req.body?.testFlightUrl || '').trim();
        const pwaUrlRaw = String(req.body?.pwaUrl || '').trim();

        const testFlightUrl = testFlightUrlRaw ? enforceHttpsUrl(testFlightUrlRaw) : undefined;
        const pwaUrl = pwaUrlRaw ? enforceHttpsUrl(pwaUrlRaw) : undefined;

        const existing = existingIdx >= 0 ? apps[existingIdx] : undefined;
        const appUploadDir = resolveWithin(UPLOADS_DIR, slug);
        fs.mkdirSync(appUploadDir, { recursive: true });

        // Icon upload
        let iconUrl = existing?.iconUrl || '/src/assets/images/fieldpulse_icon_1797495610657.jpg';
        const iconFile = filesMap?.icon?.[0];
        if (iconFile) {
          const iconExt = path.extname(iconFile.originalname).toLowerCase() || '.png';
          const iconName = `icon-${Date.now()}${iconExt}`;
          const targetIcon = resolveWithin(appUploadDir, iconName);
          moveValidatedFile(iconFile.path, targetIcon);
          iconUrl = `/uploads/${encodeURIComponent(slug)}/${encodeURIComponent(iconName)}`;
        }

        // Screenshots upload (append or replace)
        let screenshots = existing?.screenshots ? [...existing.screenshots] : [];
        if (req.body?.replaceScreenshots === 'true') {
          screenshots = [];
        }
        const uploadedScreenshots = filesMap?.screenshots || [];
        if (uploadedScreenshots.length > 0) {
          for (const sc of uploadedScreenshots) {
            const scExt = path.extname(sc.originalname).toLowerCase() || '.png';
            const scName = `screen-${Date.now()}-${crypto.randomUUID().slice(0, 6)}${scExt}`;
            const targetSc = resolveWithin(appUploadDir, scName);
            moveValidatedFile(sc.path, targetSc);
            screenshots.push(`/uploads/${encodeURIComponent(slug)}/${encodeURIComponent(scName)}`);
          }
        }
        if (screenshots.length === 0) {
          screenshots = ['/src/assets/images/fieldpulse_screen_1_1797495612090.jpg'];
        }

        // Android APK upload
        let apkFileName = existing?.apkFileName;
        let apkSizeMb = existing?.apkSizeMb;
        const apkFile = filesMap?.apkFile?.[0];
        if (apkFile) {
          const safeApkName = `${slug}-${versionName.replace(/[^a-zA-Z0-9._-]/g, '_')}.apk`;
          const targetApk = resolveWithin(appUploadDir, safeApkName);
          apkSizeMb = moveValidatedFile(apkFile.path, targetApk);
          apkFileName = safeApkName;
        }

        // iOS IPA upload
        let ipaFileName = existing?.ipaFileName;
        let ipaSizeMb = existing?.ipaSizeMb;
        const ipaFile = filesMap?.ipaFile?.[0];
        if (ipaFile) {
          const safeIpaName = `${slug}-${versionName.replace(/[^a-zA-Z0-9._-]/g, '_')}.ipa`;
          const targetIpa = resolveWithin(appUploadDir, safeIpaName);
          ipaSizeMb = moveValidatedFile(ipaFile.path, targetIpa);
          ipaFileName = safeIpaName;
        }

        const today = new Date().toISOString().slice(0, 10);

        // Generate/update manifest.plist if IPA exists
        if (ipaFileName) {
          const httpsBase = getHttpsBaseUrl(req);
          const fullIcon = iconUrl.startsWith('http') ? iconUrl : `${httpsBase}${iconUrl}`;
          const xml = generateManifestPlist({
            ipaUrl: `${httpsBase}/uploads/${encodeURIComponent(slug)}/${encodeURIComponent(ipaFileName)}`,
            iconUrl: fullIcon,
            bundleId,
            versionName,
            title: name,
          });
          fs.writeFileSync(resolveWithin(appUploadDir, 'manifest.plist'), xml, 'utf8');
        }

        const platformSupport: ('android' | 'ios')[] = [];
        if (apkFileName) platformSupport.push('android');
        if (ipaFileName || testFlightUrl) platformSupport.push('ios');

        const shouldAppendRelease =
          !existing ||
          existing.versionName !== versionName ||
          existing.versionCode !== versionCode ||
          Boolean(apkFile) ||
          Boolean(ipaFile);

        let releaseHistory: AppRelease[] = existing?.releaseHistory ? [...existing.releaseHistory] : [];
        if (shouldAppendRelease) {
          const newRelease: AppRelease = {
            id: `rel-${crypto.randomUUID().slice(0, 8)}`,
            versionName,
            versionCode,
            releaseDate: today,
            notes: whatsNew,
            apkFileName: apkFile ? apkFileName : existing?.apkFileName,
            apkSizeMb: apkFile ? apkSizeMb : existing?.apkSizeMb,
            ipaFileName: ipaFile ? ipaFileName : existing?.ipaFileName,
            ipaSizeMb: ipaFile ? ipaSizeMb : existing?.ipaSizeMb,
            platformSupport: platformSupport.length ? platformSupport : ['android'],
          };
          releaseHistory = [newRelease, ...releaseHistory].slice(0, 30);
        }

        const savedApp: AppListing = {
          slug,
          name,
          subtitle,
          developer,
          developerSlug,
          ownerAccountId,
          bundleId,
          versionName,
          versionCode,
          category,
          contentRating,
          iosAgeRating,
          contentDescriptors,
          interactiveElements,
          containsAds,
          languages,
          shortDescription: shortDescription || subtitle,
          fullDescription: fullDescription || shortDescription || subtitle,
          whatsNew,
          updatedAt: today,
          status,
          iconUrl,
          screenshots,
          apkFileName,
          apkSizeMb,
          ipaFileName,
          ipaSizeMb,
          testFlightUrl,
          pwaUrl,
          downloads: existing?.downloads ?? 0,
          ratingAverage: existing?.ratingAverage ?? 5.0,
          ratingCount: existing?.ratingCount ?? 1,
          ratingBreakdown: existing?.ratingBreakdown ?? { '5': 1, '4': 0, '3': 0, '2': 0, '1': 0 },
          requiresAndroid: String(req.body?.requiresAndroid || existing?.requiresAndroid || 'Android 9.0 and up'),
          iosCompatibility: String(req.body?.iosCompatibility || existing?.iosCompatibility || 'iOS 15.0 or later'),
          dataSafety: existing?.dataSafety ?? [
            {
              id: 'ds-default-1',
              title: 'Data is encrypted in transit',
              detail: 'Network connections use HTTPS / TLS encryption.',
              category: 'encryption',
            },
            {
              id: 'ds-default-2',
              title: 'No third-party ad tracking',
              detail: 'Private build distributed directly without ad SDKs.',
              category: 'privacy',
            },
          ],
          releaseHistory,
          reviews: existing?.reviews ?? [],
        };

        if (existingIdx >= 0) {
          apps[existingIdx] = savedApp;
        } else {
          apps.unshift(savedApp);
        }
        writeApps(apps);
        res.status(isUpdate ? 200 : 201).json({ app: enrichApp(savedApp, req) });
      } catch (err) {
        removeUploadedTempFiles(filesMap);
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save app' });
      }
    });
  };
}

app.post('/api/admin/apps', requireAdmin, handleCreateOrUpdateApp(false, 'admin'));
app.put('/api/admin/apps/:slug', requireAdmin, handleCreateOrUpdateApp(true, 'admin'));

app.post('/api/developer/apps', requireDeveloper, handleCreateOrUpdateApp(false, 'developer'));
app.put('/api/developer/apps/:slug', requireDeveloper, handleCreateOrUpdateApp(true, 'developer'));

app.patch('/api/developer/apps/:slug/status', requireDeveloper, (req, res) => {
  const devAccount = (req as Request & { account: StoredAccount }).account;
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid app slug' });
    return;
  }
  const apps = readApps();
  const idx = apps.findIndex((a) => a.slug === slug);
  if (idx === -1) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  if (apps[idx].ownerAccountId !== devAccount.id && apps[idx].developerSlug !== devAccount.subdomain) {
    res.status(403).json({ error: 'Ownership mismatch' });
    return;
  }
  const nextStatus = req.body?.status === 'draft' ? 'draft' : 'live';
  apps[idx] = { ...apps[idx], status: nextStatus };
  writeApps(apps);
  res.json({ app: enrichApp(apps[idx], req) });
});

app.delete('/api/developer/apps/:slug', requireDeveloper, (req, res) => {
  const devAccount = (req as Request & { account: StoredAccount }).account;
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid app slug' });
    return;
  }
  const apps = readApps();
  const target = apps.find((a) => a.slug === slug);
  if (!target) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  if (target.ownerAccountId !== devAccount.id && target.developerSlug !== devAccount.subdomain) {
    res.status(403).json({ error: 'Ownership mismatch' });
    return;
  }
  writeApps(apps.filter((a) => a.slug !== slug));
  try {
    const appDir = resolveWithin(UPLOADS_DIR, slug);
    if (fs.existsSync(appDir)) fs.rmSync(appDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
  res.json({ ok: true });
});

app.get('/api/developer/github/status', requireDeveloper, (_req, res) => {
  res.json({
    serverCloudDispatchEnabled: Boolean((process.env.GITHUB_TOKEN || '').trim()),
    androidBuilderRepo: 'ni554n/apk-builder-action',
    iosUnsignedBuilder: 'macos-latest xcodebuild (CODE_SIGNING_ALLOWED=NO)',
    iosSignedBuilder: 'sparkfabrik/ios-build-action@v2',
  });
});

app.post('/api/developer/github/inspect', requireDeveloper, async (req, res) => {
  const repoUrl = String(req.body?.repoUrl || '').trim();
  if (!repoUrl) {
    res.status(400).json({ error: 'GitHub repository URL is required.' });
    return;
  }
  try {
    const result = await inspectGitHubRepository(repoUrl);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to inspect repository.' });
  }
});

app.post('/api/developer/github/trigger-build', requireDeveloper, async (req, res) => {
  const builderRepo = String(req.body?.builderRepo || 'ni554n/apk-builder-action').trim();
  const workflowFile = String(req.body?.workflowFile || 'build-apk.yaml').trim();
  const ref = String(req.body?.ref || 'main').trim();
  const inputs = (req.body?.inputs && typeof req.body.inputs === 'object' ? req.body.inputs : {}) as Record<
    string,
    string
  >;
  try {
    const result = await dispatchGitHubWorkflowBuild({ builderRepo, workflowFile, ref, inputs });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to dispatch GitHub workflow.' });
  }
});

app.post('/api/developer/github/import-asset', requireDeveloper, async (req, res) => {
  const devAccount = (req as Request & { account: StoredAccount }).account;
  const assetUrl = String(req.body?.assetUrl || '').trim();
  const platform = req.body?.platform === 'ios' ? 'ios' : 'android';
  const name = String(req.body?.name || '').trim();
  const containsAdsRaw = req.body?.containsAds;

  if (typeof containsAdsRaw !== 'boolean') {
    res.status(400).json({ error: 'Please declare whether this app contains ads (Yes or No) before publishing.' });
    return;
  }
  if (!assetUrl || !name) {
    res.status(400).json({ error: 'GitHub asset URL and app name are required.' });
    return;
  }
  try {
    const saved = await importGitHubAssetToDeveloperApp({
      req,
      devAccount,
      assetUrl,
      platform,
      name,
      subtitle: req.body?.subtitle ? String(req.body.subtitle) : undefined,
      bundleId: req.body?.bundleId ? String(req.body.bundleId) : undefined,
      versionName: req.body?.versionName ? String(req.body.versionName) : undefined,
      category: req.body?.category ? String(req.body.category) : undefined,
      shortDescription: req.body?.shortDescription ? String(req.body.shortDescription) : undefined,
      containsAds: containsAdsRaw,
      contentRating: req.body?.contentRating ? String(req.body.contentRating) : undefined,
      contentDescriptors: req.body?.contentDescriptors ? String(req.body.contentDescriptors) : undefined,
      interactiveElements: req.body?.interactiveElements ? String(req.body.interactiveElements) : undefined,
      targetAppSlug: req.body?.targetAppSlug ? String(req.body.targetAppSlug) : undefined,
      sourceRepoUrl: req.body?.sourceRepoUrl ? String(req.body.sourceRepoUrl) : undefined,
    });
    res.status(201).json({ app: enrichApp(saved, req) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to import GitHub asset.' });
  }
});

app.patch('/api/admin/apps/:slug/status', requireAdmin, (req, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid app slug' });
    return;
  }
  const apps = readApps();
  const idx = apps.findIndex((a) => a.slug === slug);
  if (idx === -1) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  const nextStatus = req.body?.status === 'draft' ? 'draft' : 'live';
  apps[idx] = { ...apps[idx], status: nextStatus };
  writeApps(apps);
  res.json({ app: enrichApp(apps[idx], req) });
});

app.delete('/api/admin/apps/:slug/releases/:releaseId', requireAdmin, (req, res) => {
  const { slug, releaseId } = req.params;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid app slug' });
    return;
  }
  const apps = readApps();
  const idx = apps.findIndex((a) => a.slug === slug);
  if (idx === -1) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  const targetApp = apps[idx];
  const rel = targetApp.releaseHistory.find((r) => r.id === releaseId);
  if (!rel) {
    res.status(404).json({ error: 'Release build not found' });
    return;
  }

  const remaining = targetApp.releaseHistory.filter((r) => r.id !== releaseId);

  // Remove old build files from disk only if not used by active build or remaining releases
  const stillNeedsApk =
    rel.apkFileName &&
    (targetApp.apkFileName === rel.apkFileName || remaining.some((r) => r.apkFileName === rel.apkFileName));
  if (rel.apkFileName && !stillNeedsApk) {
    try {
      const f = resolveWithin(UPLOADS_DIR, slug, rel.apkFileName);
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore
    }
  }

  const stillNeedsIpa =
    rel.ipaFileName &&
    (targetApp.ipaFileName === rel.ipaFileName || remaining.some((r) => r.ipaFileName === rel.ipaFileName));
  if (rel.ipaFileName && !stillNeedsIpa) {
    try {
      const f = resolveWithin(UPLOADS_DIR, slug, rel.ipaFileName);
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore
    }
  }

  apps[idx] = { ...targetApp, releaseHistory: remaining };
  writeApps(apps);
  res.json({ app: enrichApp(apps[idx], req) });
});

app.delete('/api/admin/apps/:slug', requireAdmin, (req, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid app slug' });
    return;
  }
  const apps = readApps();
  const nextApps = apps.filter((a) => a.slug !== slug);
  if (nextApps.length === apps.length) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  writeApps(nextApps);
  try {
    const appDir = resolveWithin(UPLOADS_DIR, slug);
    if (fs.existsSync(appDir)) {
      fs.rmSync(appDir, { recursive: true, force: true });
    }
  } catch {
    // ignore cleanup issues
  }
  res.json({ ok: true });
});

// Download Plain PHP + MySQL / JSON Shared Hosting Bundle (.zip)
app.get('/api/admin/php-bundle.zip', requireAdmin, (_req, res) => {
  const phpDir = path.resolve(ROOT_DIR, 'php-hosting');
  if (!fs.existsSync(phpDir)) {
    res.status(404).json({ error: 'PHP bundle directory not found' });
    return;
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="appdrop-php-shared-hosting.zip"');
  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', (err: Error) => {
    if (!res.headersSent) {
      res.status(500).json({ error: err.message });
    }
  });
  archive.pipe(res);
  archive.directory(phpDir, false);
  archive.finalize();
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AppDrop server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
