export type PlatformMode = 'android' | 'ios';

export type AccountRole = 'user' | 'developer';

export interface PublicProfile {
  id: string;
  role: AccountRole;
  displayName: string;
  slug: string;
  subdomain?: string;
  bio: string;
  website?: string;
  savedAppSlugs: string[];
  createdAt: string;
  claimed: boolean;
}

export interface StoreContextInfo {
  mainOrigin: string;
  primaryDomain: string;
  activeDeveloper: PublicProfile | null;
}

export interface AppRelease {
  id: string;
  versionName: string;
  versionCode: number;
  releaseDate: string;
  notes: string;
  apkFileName?: string;
  apkSizeMb?: number;
  ipaFileName?: string;
  ipaSizeMb?: number;
  platformSupport: ('android' | 'ios')[];
}

export interface AppReview {
  id: string;
  author: string;
  rating: number;
  date: string;
  platform: PlatformMode;
  title?: string;
  body: string;
  deviceModel?: string;
}

export interface DataSafetyItem {
  id: string;
  title: string;
  detail: string;
  category: 'privacy' | 'encryption' | 'deletion';
}

export interface AppListing {
  slug: string;
  name: string;
  subtitle: string;
  developer: string;
  developerSlug?: string;
  ownerAccountId?: string;
  bundleId: string;
  versionName: string;
  versionCode: number;
  category: string;
  contentRating: string;
  iosAgeRating: string;
  contentDescriptors?: string;
  interactiveElements?: string;
  containsAds: boolean;
  languages: string;
  shortDescription: string;
  fullDescription: string;
  whatsNew: string;
  updatedAt: string;
  status: 'live' | 'draft';
  iconUrl: string;
  screenshots: string[];
  apkFileName?: string;
  apkSizeMb?: number;
  ipaFileName?: string;
  ipaSizeMb?: number;
  testFlightUrl?: string;
  pwaUrl?: string;
  downloads: number;
  ratingAverage: number;
  ratingCount: number;
  ratingBreakdown: Record<'5' | '4' | '3' | '2' | '1', number>;
  requiresAndroid: string;
  iosCompatibility: string;
  dataSafety: DataSafetyItem[];
  releaseHistory: AppRelease[];
  reviews: AppReview[];
  // Server-computed install URLs
  apkDownloadUrl?: string;
  ipaDownloadUrl?: string;
  manifestUrl?: string;
  itmsServicesUrl?: string;
}

export interface AdminAuthStatus {
  envConfigured: boolean;
  claimed: boolean;
  authenticated: boolean;
}
