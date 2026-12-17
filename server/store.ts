import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AccountRole, AppListing, PublicProfile } from '../src/types/app.ts';
import { generateManifestPlist } from './manifest.ts';

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.resolve(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const APPS_FILE = path.resolve(DATA_DIR, 'apps.json');
const AUTH_FILE = path.resolve(DATA_DIR, 'auth.json');
const ACCOUNTS_FILE = path.resolve(DATA_DIR, 'accounts.json');

interface AuthRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

export interface StoredAccount extends PublicProfile {
  email?: string;
  salt?: string;
  passwordHash?: string;
}

const RESERVED_SLUGS = new Set([
  'admin',
  'admin.php',
  'api',
  'app',
  'apps',
  'assets',
  'd',
  'dev',
  'download.php',
  'mail',
  'manifest.php',
  'src',
  'u',
  'uploads',
  'user',
  'www',
]);

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const sessions = new Map<string, number>();
const accountSessions = new Map<string, { accountId: string; exp: number }>();

export function resolveWithin(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid path outside storage directory');
  }
  return resolvedTarget;
}

export function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,58}[a-z0-9]?$/.test(slug);
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}

function createSampleBinary(filePath: string, sizeBytes: number, headerText: string): void {
  if (fs.existsSync(filePath)) return;
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const header = Buffer.from(`PK\x03\x04${headerText}\n`, 'utf8');
  const buf = Buffer.alloc(sizeBytes, 0);
  header.copy(buf, 0, 0, Math.min(header.length, sizeBytes));
  fs.writeFileSync(filePath, buf);
}

const SEED_ACCOUNTS: StoredAccount[] = [
  {
    id: 'dev-hisabpro',
    role: 'developer',
    displayName: 'Hisab Pro Labs',
    slug: 'hisabpro',
    subdomain: 'hisabpro',
    bio: 'Smart POS, digital khata, Raast & FBR business software for retailers and wholesalers.',
    website: 'https://hisabpro.example.com',
    savedAppSlugs: [],
    createdAt: '2026-12-10',
    claimed: false,
  },
  {
    id: 'dev-northstar',
    role: 'developer',
    displayName: 'Northstar Grid Systems',
    slug: 'northstar',
    subdomain: 'northstar',
    bio: 'Field inspection telemetry and industrial mobility apps.',
    website: 'https://northstar.example.com',
    savedAppSlugs: [],
    createdAt: '2026-12-08',
    claimed: false,
  },
  {
    id: 'user-zeeshan',
    role: 'user',
    displayName: 'Syed Zeeshan',
    slug: 'syed-zeeshan',
    bio: 'Retail store owner tracking daily POS, khata & verified mobile builds.',
    savedAppSlugs: ['hisab-pro', 'fieldpulse'],
    createdAt: '2026-12-12',
    claimed: false,
  },
];

const HISAB_PRO_APP: AppListing = {
  slug: 'hisab-pro',
  name: 'Hisab Pro',
  subtitle: 'Smart POS · Khata · Banks · AI Audit',
  developer: 'Hisab Pro Labs',
  developerSlug: 'hisabpro',
  ownerAccountId: 'dev-hisabpro',
  bundleId: 'com.hisabpro.app',
  versionName: '1.8.0',
  versionCode: 180,
  category: 'Business',
  contentRating: '3+',
  iosAgeRating: '4+',
  contentDescriptors: 'Suitable for all age groups',
  interactiveElements: 'No In-App Purchases',
  containsAds: false,
  languages: 'EN, UR',
  shortDescription:
    'Udhaar aur galla ab ek tap par. Register ki jhanjhat khatam, dukaan ka poora hisaab, POS sale, Smart QR, bill scan, aur 30+ days udhaar alerts mobile par.',
  fullDescription:
    'Hisab Pro is built for dukaan, kiryana, wholesale traders, and retail merchants across Pakistan.\n\nKey features:\n• 30+ Days Udhaar Alerts: Automatic overdue party tracking with instant WhatsApp and SMS reminder support\n• POS Sale & Daily Summary: Fast counter billing, daily PKR sales totals, and pending cheque tracking\n• Smart QR & Bill Scan: Accept QR payments and scan supplier or utility bills in seconds\n• Raast & FBR Services: Quick-access digital banking, rates, and compliance tools in one place\n\nUpload your signed Android .apk and iOS .ipa builds anytime from /admin.php or your Developer Subdomain dashboard.',
  whatsNew:
    '• 30+ Days Udhaar Due auto-detection banner and party alert summary\n• Added Raast & FBR quick services on the main dashboard\n• Daily POS Sales & pending cheques overview card\n• Smart QR and Bill Scan shortcuts for faster counter checkout',
  updatedAt: '2026-12-17',
  status: 'live',
  iconUrl: '/assets/hisab-pro-icon.svg',
  screenshots: [
    '/assets/aistudio/Screenshot_20261217-125859_9f797c04.png',
    '/assets/aistudio/download__80__8c5d2fc9.jpeg',
  ],
  apkFileName: 'hisab-pro-1.8.0.apk',
  apkSizeMb: 5.4,
  ipaFileName: 'hisab-pro-1.8.0.ipa',
  ipaSizeMb: 6.1,
  downloads: 1240,
  ratingAverage: 4.9,
  ratingCount: 86,
  ratingBreakdown: { '5': 78, '4': 6, '3': 2, '2': 0, '1': 0 },
  requiresAndroid: 'Android 8.0 and up',
  iosCompatibility: 'iOS 15.0 or later',
  dataSafety: [
    {
      id: 'ds-hp-1',
      title: 'Business ledger encrypted in transit',
      detail: 'All customer udhaar, bill scans, and POS entries sync over encrypted HTTPS.',
      category: 'encryption',
    },
    {
      id: 'ds-hp-2',
      title: 'No third-party ad networks',
      detail: 'Dukaan and party records are never sold or shared with advertisers.',
      category: 'privacy',
    },
    {
      id: 'ds-hp-3',
      title: 'Merchant data control',
      detail: 'Export or delete shop ledger history directly from your account settings.',
      category: 'deletion',
    },
  ],
  releaseHistory: [
    {
      id: 'rel-hp-180',
      versionName: '1.8.0',
      versionCode: 180,
      releaseDate: '2026-12-17',
      notes: '30+ Days Udhaar alerts, Raast & FBR services, Smart QR, Bill Scan, and Daily POS Summary.',
      apkFileName: 'hisab-pro-1.8.0.apk',
      apkSizeMb: 5.4,
      ipaFileName: 'hisab-pro-1.8.0.ipa',
      ipaSizeMb: 6.1,
      platformSupport: ['android', 'ios'],
    },
  ],
  reviews: [
    {
      id: 'rev-hp-1',
      author: 'Syed Hamza',
      rating: 5,
      date: '2026-12-16',
      platform: 'android',
      title: 'Best digital khata for dukaan',
      body: '30+ days udhaar auto-detection aur Smart QR se daily hisaab bilkul asaan ho gaya hai.',
      deviceModel: 'Samsung A54',
    },
    {
      id: 'rev-hp-2',
      author: 'Bilal Traders',
      rating: 5,
      date: '2026-12-15',
      platform: 'ios',
      title: 'Clean POS & Bill Scan',
      body: 'POS sale aur Raast services ek hi screen par mil jati hain. Counter par bohat fast chalti hai.',
      deviceModel: 'iPhone 14',
    },
  ],
};

const SEED_APPS: AppListing[] = [
  HISAB_PRO_APP,
  {
    slug: 'fieldpulse',
    name: 'FieldPulse',
    subtitle: 'Offline site telemetry & inspection logs',
    developer: 'Northstar Grid Systems',
    developerSlug: 'northstar',
    ownerAccountId: 'dev-northstar',
    bundleId: 'com.northstargrid.fieldpulse',
    versionName: '2.4.1',
    versionCode: 241,
    category: 'Productivity',
    contentRating: '3+',
    iosAgeRating: '4+',
    contentDescriptors: 'Suitable for all age groups',
    interactiveElements: 'Users Interact',
    containsAds: false,
    languages: 'EN, ES, DE',
    shortDescription: 'Capture equipment inspections, signal readings, and GPS-tagged maintenance logs even with zero cellular coverage.',
    fullDescription:
      'FieldPulse is built for distributed field technicians, solar array inspectors, and utility engineers operating in remote zones.\n\nKey capabilities:\n• Offline-first SQLite inspection queues that auto-sync over low-bandwidth links\n• Instant barcode & asset tag scanning with photo verification\n• Real-time LTE/4G RSRP signal telemetry logging paired with GPS coordinates\n• Exportable signed compliance reports in PDF and CSV\n\nDirect enterprise builds are signed for private fleet rollout without public app store delays.',
    whatsNew:
      '• Added offline delta compression reducing sync payload size by 62%\n• Faster camera barcode lock in low-light utility rooms\n• Fixed background GPS drift when switching between Wi-Fi and LTE',
    updatedAt: '2026-12-12',
    status: 'live',
    iconUrl: '/src/assets/images/fieldpulse_icon_1797495610657.jpg',
    screenshots: [
      '/src/assets/images/fieldpulse_screen_1_1797495612090.jpg',
      '/src/assets/images/fieldpulse_screen_2_1797495611885.jpg',
    ],
    apkFileName: 'fieldpulse-2.4.1.apk',
    apkSizeMb: 4.2,
    ipaFileName: 'fieldpulse-2.4.1.ipa',
    ipaSizeMb: 4.8,
    testFlightUrl: 'https://testflight.apple.com/join/fieldpulse-beta',
    pwaUrl: 'https://fieldpulse.example.com',
    downloads: 14820,
    ratingAverage: 4.9,
    ratingCount: 318,
    ratingBreakdown: { '5': 286, '4': 24, '3': 5, '2': 2, '1': 1 },
    requiresAndroid: 'Android 9.0 and up',
    iosCompatibility: 'iOS 15.0 or later',
    dataSafety: [
      {
        id: 'ds-1',
        title: 'No data shared with third parties',
        detail: 'Telemetry and inspection logs remain exclusively within your organization servers.',
        category: 'privacy',
      },
      {
        id: 'ds-2',
        title: 'Data is encrypted in transit',
        detail: 'All sync payloads use TLS 1.3 with mutual certificate pinning.',
        category: 'encryption',
      },
      {
        id: 'ds-3',
        title: 'You can request that data be deleted',
        detail: 'Technicians and fleet admins can purge local or synced site records anytime.',
        category: 'deletion',
      },
    ],
    releaseHistory: [
      {
        id: 'rel-fp-241',
        versionName: '2.4.1',
        versionCode: 241,
        releaseDate: '2026-12-12',
        notes: 'Offline delta compression, faster barcode lock, and GPS stability fix.',
        apkFileName: 'fieldpulse-2.4.1.apk',
        apkSizeMb: 4.2,
        ipaFileName: 'fieldpulse-2.4.1.ipa',
        ipaSizeMb: 4.8,
        platformSupport: ['android', 'ios'],
      },
      {
        id: 'rel-fp-240',
        versionName: '2.4.0',
        versionCode: 240,
        releaseDate: '2026-11-18',
        notes: 'Added multi-site batch checklist templates and LTE RSRP chart view.',
        apkFileName: 'fieldpulse-2.4.0.apk',
        apkSizeMb: 4.1,
        ipaFileName: 'fieldpulse-2.4.0.ipa',
        ipaSizeMb: 4.7,
        platformSupport: ['android', 'ios'],
      },
    ],
    reviews: [
      {
        id: 'rev-1',
        author: 'Marcus Vance',
        rating: 5,
        date: '2026-12-14',
        platform: 'android',
        title: 'Reliable in zero-signal substations',
        body: 'Queued 42 HVAC and breaker inspections offline in the basement level and synced the full batch in under 4 seconds once back outside.',
        deviceModel: 'Pixel 8 Pro',
      },
    ],
  },
  {
    slug: 'payledger',
    name: 'PayLedger',
    subtitle: 'Merchant POS & QR digital invoicing',
    developer: 'Hisab Pro Labs',
    developerSlug: 'hisabpro',
    ownerAccountId: 'dev-hisabpro',
    bundleId: 'io.harborcommerce.payledger',
    versionName: '1.8.0',
    versionCode: 180,
    category: 'Finance',
    contentRating: '3+',
    iosAgeRating: '4+',
    contentDescriptors: 'Suitable for all age groups',
    interactiveElements: 'No In-App Purchases',
    containsAds: false,
    languages: 'EN, FR',
    shortDescription: 'Issue itemized QR invoices, track hourly merchant sales, and reconcile cash and card settlements in seconds.',
    fullDescription:
      'PayLedger gives independent coffee shops, pop-up retail booths, and field delivery teams a lightweight mobile terminal.\n\nHighlights:\n• Instant QR digital invoices with itemized tax and service breakdowns\n• Hourly transaction velocity charts and payment-method reconciliation\n• Works offline for cash receipts and syncs ledger totals automatically\n\nDistributed directly to verified merchant partners via APK and TestFlight.',
    whatsNew:
      '• Introduced itemized QR receipt sharing via WhatsApp & AirDrop\n• Added end-of-day net payout breakdown by card type\n• Reduced cold start time to under 400ms on mid-range Android devices',
    updatedAt: '2026-12-08',
    status: 'live',
    iconUrl: '/src/assets/images/payledger_icon_1797495611130.jpg',
    screenshots: [
      '/src/assets/images/payledger_screen_1_1797495611985.jpg',
      '/src/assets/images/payledger_screen_2_1797495612279.jpg',
    ],
    apkFileName: 'payledger-1.8.0.apk',
    apkSizeMb: 3.6,
    testFlightUrl: 'https://testflight.apple.com/join/payledger-ios',
    pwaUrl: 'https://payledger.example.com',
    downloads: 8340,
    ratingAverage: 4.8,
    ratingCount: 164,
    ratingBreakdown: { '5': 138, '4': 19, '3': 5, '2': 1, '1': 1 },
    requiresAndroid: 'Android 8.0 and up',
    iosCompatibility: 'iOS 15.0 or later',
    dataSafety: [
      {
        id: 'ds-pl-1',
        title: 'PCI-scoped tokenization',
        detail: 'Card numbers never touch device storage or unencrypted logs.',
        category: 'encryption',
      },
      {
        id: 'ds-pl-2',
        title: 'Minimal merchant telemetry',
        detail: 'Only invoice totals and tax summaries are synced to your ledger.',
        category: 'privacy',
      },
    ],
    releaseHistory: [
      {
        id: 'rel-pl-180',
        versionName: '1.8.0',
        versionCode: 180,
        releaseDate: '2026-12-08',
        notes: 'Itemized QR receipt sharing and end-of-day net payout breakdown.',
        apkFileName: 'payledger-1.8.0.apk',
        apkSizeMb: 3.6,
        platformSupport: ['android'],
      },
    ],
    reviews: [
      {
        id: 'rev-pl-1',
        author: 'Sonia Patel',
        rating: 5,
        date: '2026-12-09',
        platform: 'android',
        title: 'Zero lag during morning rush',
        body: 'Our counter tablet runs PayLedger 1.8 all day without dropping a single QR invoice.',
        deviceModel: 'Galaxy Tab A9',
      },
    ],
  },
];

export function ensureStorageInitialized(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  if (!fs.existsSync(APPS_FILE)) {
    fs.writeFileSync(APPS_FILE, JSON.stringify(SEED_APPS, null, 2), 'utf8');
  }
  if (!fs.existsSync(ACCOUNTS_FILE)) {
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(SEED_ACCOUNTS, null, 2), 'utf8');
  }

  // Link existing apps to developer slugs once if missing
  const devLinkMarker = path.resolve(DATA_DIR, '.dev_links_v1');
  if (!fs.existsSync(devLinkMarker)) {
    try {
      const current = JSON.parse(fs.readFileSync(APPS_FILE, 'utf8')) as AppListing[];
      if (Array.isArray(current)) {
        const updated = current.map((a) => {
          if (a.slug === 'hisab-pro' && !a.developerSlug) {
            return { ...a, developerSlug: 'hisabpro', ownerAccountId: 'dev-hisabpro' };
          }
          if (a.slug === 'fieldpulse' && !a.developerSlug) {
            return { ...a, developerSlug: 'northstar', ownerAccountId: 'dev-northstar' };
          }
          if (a.slug === 'payledger' && !a.developerSlug) {
            return { ...a, developerSlug: 'hisabpro', ownerAccountId: 'dev-hisabpro' };
          }
          return a;
        });
        fs.writeFileSync(APPS_FILE, JSON.stringify(updated, null, 2), 'utf8');
      }
      fs.writeFileSync(devLinkMarker, new Date().toISOString(), 'utf8');
    } catch {
      // ignore
    }
  }

  createSampleBinary(
    resolveWithin(UPLOADS_DIR, 'hisab-pro', 'hisab-pro-1.8.0.apk'),
    5662310,
    'Hisab Pro Android APK v1.8.0 (Replace via /admin.php)'
  );
  createSampleBinary(
    resolveWithin(UPLOADS_DIR, 'hisab-pro', 'hisab-pro-1.8.0.ipa'),
    6396313,
    'Hisab Pro iOS IPA v1.8.0 (Replace via /admin.php)'
  );
  createSampleBinary(
    resolveWithin(UPLOADS_DIR, 'fieldpulse', 'fieldpulse-2.4.1.apk'),
    4404019,
    'FieldPulse Android APK v2.4.1 (Sample Build)'
  );
  createSampleBinary(
    resolveWithin(UPLOADS_DIR, 'fieldpulse', 'fieldpulse-2.4.1.ipa'),
    5033164,
    'FieldPulse iOS IPA v2.4.1 (Sample Build)'
  );
  createSampleBinary(
    resolveWithin(UPLOADS_DIR, 'payledger', 'payledger-1.8.0.apk'),
    3774873,
    'PayLedger Android APK v1.8.0 (Sample Build)'
  );

  const baseUrl =
    process.env.APP_URL && process.env.APP_URL.startsWith('http')
      ? process.env.APP_URL.replace(/\/+$/, '')
      : 'https://localhost:3000';

  const hpManifestPath = resolveWithin(UPLOADS_DIR, 'hisab-pro', 'manifest.plist');
  if (!fs.existsSync(hpManifestPath)) {
    const xml = generateManifestPlist({
      ipaUrl: `${baseUrl}/uploads/hisab-pro/hisab-pro-1.8.0.ipa`,
      iconUrl: `${baseUrl}/assets/hisab-pro-icon.svg`,
      bundleId: 'com.hisabpro.app',
      versionName: '1.8.0',
      title: 'Hisab Pro',
    });
    fs.writeFileSync(hpManifestPath, xml, 'utf8');
  }

  const fpManifestPath = resolveWithin(UPLOADS_DIR, 'fieldpulse', 'manifest.plist');
  if (!fs.existsSync(fpManifestPath)) {
    const xml = generateManifestPlist({
      ipaUrl: `${baseUrl}/uploads/fieldpulse/fieldpulse-2.4.1.ipa`,
      iconUrl: `${baseUrl}/src/assets/images/fieldpulse_icon_1797495610657.jpg`,
      bundleId: 'com.northstargrid.fieldpulse',
      versionName: '2.4.1',
      title: 'FieldPulse',
    });
    fs.writeFileSync(fpManifestPath, xml, 'utf8');
  }
}

export function readApps(): AppListing[] {
  ensureStorageInitialized();
  try {
    const raw = fs.readFileSync(APPS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as AppListing[]).map((a) => ({ ...a, containsAds: Boolean(a.containsAds) }))
      : [];
  } catch {
    return [];
  }
}

export function writeApps(apps: AppListing[]): void {
  ensureStorageInitialized();
  const tmpFile = path.resolve(DATA_DIR, `apps.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(apps, null, 2), 'utf8');
  fs.renameSync(tmpFile, APPS_FILE);
}

export function readAccounts(): StoredAccount[] {
  ensureStorageInitialized();
  try {
    const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredAccount[]) : [];
  } catch {
    return [];
  }
}

export function writeAccounts(accounts: StoredAccount[]): void {
  ensureStorageInitialized();
  const tmpFile = path.resolve(DATA_DIR, `accounts.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(accounts, null, 2), 'utf8');
  fs.renameSync(tmpFile, ACCOUNTS_FILE);
}

export function toPublicProfile(account: StoredAccount): PublicProfile {
  return {
    id: account.id,
    role: account.role,
    displayName: account.displayName,
    slug: account.slug,
    subdomain: account.subdomain,
    bio: account.bio || '',
    website: account.website,
    savedAppSlugs: account.savedAppSlugs || [],
    createdAt: account.createdAt,
    claimed: Boolean(account.passwordHash || account.claimed),
  };
}

export function registerAccount(input: {
  role: AccountRole;
  displayName: string;
  email: string;
  password: string;
  slug: string;
  subdomain?: string;
  bio?: string;
  website?: string;
}): StoredAccount {
  const accounts = readAccounts();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanSlug = sanitizeSlug(input.slug || input.displayName);
  const cleanSubdomain =
    input.role === 'developer' ? sanitizeSlug(input.subdomain || cleanSlug) : undefined;

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please provide a valid email address.');
  }
  if (input.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  if (!cleanSlug || !isValidSlug(cleanSlug) || isReservedSlug(cleanSlug)) {
    throw new Error('Choose a valid URL slug (letters, numbers, hyphens; not a reserved path).');
  }
  if (input.role === 'developer') {
    if (!cleanSubdomain || !isValidSlug(cleanSubdomain) || isReservedSlug(cleanSubdomain)) {
      throw new Error('Choose a valid developer subdomain (letters, numbers, hyphens).');
    }
    if (accounts.some((a) => a.subdomain === cleanSubdomain && a.claimed)) {
      throw new Error(`Subdomain "${cleanSubdomain}" is already registered.`);
    }
  }
  if (accounts.some((a) => a.email?.toLowerCase() === cleanEmail)) {
    throw new Error('An account with this email already exists.');
  }
  if (accounts.some((a) => a.slug === cleanSlug && a.claimed)) {
    throw new Error(`Profile slug "/${cleanSlug}" is already taken.`);
  }

  const { salt, hash } = hashPassword(input.password);
  const now = new Date().toISOString().slice(0, 10);

  // Allow claiming an unclaimed seeded showcase profile if slug/subdomain matches
  const existingUnclaimedIdx = accounts.findIndex(
    (a) =>
      !a.claimed &&
      a.role === input.role &&
      (a.slug === cleanSlug || (cleanSubdomain && a.subdomain === cleanSubdomain))
  );

  if (existingUnclaimedIdx >= 0) {
    const updated: StoredAccount = {
      ...accounts[existingUnclaimedIdx],
      displayName: input.displayName.trim() || accounts[existingUnclaimedIdx].displayName,
      email: cleanEmail,
      salt,
      passwordHash: hash,
      bio: input.bio?.trim() || accounts[existingUnclaimedIdx].bio,
      website: input.website?.trim() || accounts[existingUnclaimedIdx].website,
      claimed: true,
    };
    accounts[existingUnclaimedIdx] = updated;
    writeAccounts(accounts);
    return updated;
  }

  const created: StoredAccount = {
    id: `${input.role === 'developer' ? 'dev' : 'usr'}-${crypto.randomUUID().slice(0, 8)}`,
    role: input.role,
    displayName: input.displayName.trim(),
    email: cleanEmail,
    slug: cleanSlug,
    subdomain: cleanSubdomain,
    bio: input.bio?.trim() || '',
    website: input.website?.trim() || undefined,
    savedAppSlugs: [],
    createdAt: now,
    salt,
    passwordHash: hash,
    claimed: true,
  };

  accounts.push(created);
  writeAccounts(accounts);
  return created;
}

export function authenticateAccount(email: string, password: string): StoredAccount | null {
  const cleanEmail = email.trim().toLowerCase();
  const account = readAccounts().find((a) => a.email?.toLowerCase() === cleanEmail && a.passwordHash && a.salt);
  if (!account || !account.passwordHash || !account.salt) return null;
  const { hash } = hashPassword(password, account.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(account.passwordHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return account;
}

export function createAccountSessionToken(accountId: string): string {
  const token = `acct_${crypto.randomBytes(28).toString('hex')}`;
  accountSessions.set(token, { accountId, exp: Date.now() + SESSION_TTL_MS });
  return token;
}

export function getAccountBySessionToken(token: string | undefined): StoredAccount | null {
  if (!token) return null;
  const entry = accountSessions.get(token);
  if (!entry) return null;
  if (Date.now() > entry.exp) {
    accountSessions.delete(token);
    return null;
  }
  return readAccounts().find((a) => a.id === entry.accountId) || null;
}

export function revokeAccountSessionToken(token: string | undefined): void {
  if (token) accountSessions.delete(token);
}

export function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

export function readAuthRecord(): AuthRecord | null {
  ensureStorageInitialized();
  if (!fs.existsSync(AUTH_FILE)) return null;
  try {
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as AuthRecord;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

export function claimAdminPassword(password: string): void {
  ensureStorageInitialized();
  if (getEnvPasscode()) {
    throw new Error('Admin passcode is configured via environment variable');
  }
  if (readAuthRecord()) {
    throw new Error('Admin password has already been claimed');
  }
  const { salt, hash } = hashPassword(password);
  const record: AuthRecord = { salt, hash, createdAt: new Date().toISOString() };
  fs.writeFileSync(AUTH_FILE, JSON.stringify(record, null, 2), 'utf8');
}

export function verifyAdminPassword(candidate: string): boolean {
  const envPass = getEnvPasscode();
  if (envPass) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const record = readAuthRecord();
  if (!record) return false;
  const { hash } = hashPassword(candidate, record.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(record.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function createSessionToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

export function isSessionTokenValid(token: string | undefined): boolean {
  if (!token) return false;
  const exp = sessions.get(token);
  if (!exp) return false;
  if (Date.now() > exp) {
    sessions.delete(token);
    return false;
  }
  return true;
}

export function revokeSessionToken(token: string | undefined): void {
  if (token) sessions.delete(token);
}
