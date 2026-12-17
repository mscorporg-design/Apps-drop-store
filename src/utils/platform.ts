import type { PlatformMode } from '../types/app';

export interface DetectedDevice {
  platform: PlatformMode;
  detectedLabel: string;
  isMobile: boolean;
}

export function detectMobilePlatform(): DetectedDevice {
  if (typeof navigator === 'undefined') {
    return { platform: 'android', detectedLabel: 'Default (Android)', isMobile: false };
  }
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
  if (isIos) {
    return { platform: 'ios', detectedLabel: 'iOS detected', isMobile: true };
  }
  const isAndroid = /Android/i.test(ua);
  if (isAndroid) {
    return { platform: 'android', detectedLabel: 'Android detected', isMobile: true };
  }
  return { platform: 'android', detectedLabel: 'Desktop preview', isMobile: false };
}

export function formatDownloads(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M+`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K+`;
  }
  return String(count);
}

export function formatReleaseDate(isoDate: string): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export type IarcTier = '3+' | '7+' | '12+' | '16+' | '18+';

export const IARC_AGE_TIERS: Record<
  IarcTier,
  { title: string; descriptors: string; interactive: string; iosAge: string }
> = {
  '3+': {
    title: 'Rated for 3+',
    descriptors: 'Suitable for all age groups',
    interactive: 'No In-App Purchases',
    iosAge: '4+',
  },
  '7+': {
    title: 'Rated for 7+',
    descriptors: 'Mild Fantasy or Cartoon Violence',
    interactive: 'Users Interact',
    iosAge: '7+',
  },
  '12+': {
    title: 'Rated for 12+',
    descriptors: 'Moderate Violence or Mild Language',
    interactive: 'Users Interact, In-App Purchases',
    iosAge: '12+',
  },
  '16+': {
    title: 'Rated for 16+',
    descriptors: 'Strong Violence or Mature Themes',
    interactive: 'Users Interact, In-App Purchases',
    iosAge: '16+',
  },
  '18+': {
    title: 'Rated for 18+',
    descriptors: 'Extreme Violence',
    interactive: 'Users Interact, In-App Purchases',
    iosAge: '18+',
  },
};

export function normalizeIarcTier(raw?: string): IarcTier {
  const val = (raw || '').trim();
  if (val === '7+' || val === '12+' || val === '16+' || val === '18+') {
    return val;
  }
  return '3+';
}

export function resolveIosAgeRating(tierRaw?: string, explicitIos?: string): string {
  const tier = normalizeIarcTier(tierRaw);
  if (explicitIos && explicitIos.trim() && explicitIos.trim() !== '4+') {
    return explicitIos.trim();
  }
  return IARC_AGE_TIERS[tier].iosAge;
}

