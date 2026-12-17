import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Layers,
  Share2,
  Star,
} from 'lucide-react';
import { useState } from 'react';
import type { AppListing, PlatformMode, PublicProfile } from '../types/app';
import { formatDownloads, normalizeIarcTier } from '../utils/platform';
import { AppImage } from './AppImage';
import { PersonalProfilePanel } from './PersonalProfilePanel';

interface PublicProfileViewProps {
  profile: PublicProfile;
  apps: AppListing[];
  allApps?: AppListing[];
  primaryDomain: string;
  platform: PlatformMode;
  onBackHome: () => void;
  onSelectApp: (app: AppListing) => void;
  onInstallApk: (app: AppListing) => void;
  onInstallIos: (app: AppListing) => void;
  onOpenShare: (app: AppListing) => void;
  onSubmitQuickReview?: (
    slug: string,
    payload: {
      author: string;
      rating: number;
      title: string;
      body: string;
      deviceModel: string;
      platform: PlatformMode;
    }
  ) => Promise<void>;
}

export function PublicProfileView({
  profile,
  apps,
  allApps = [],
  primaryDomain,
  platform,
  onBackHome,
  onSelectApp,
  onInstallApk,
  onInstallIos,
  onOpenShare,
  onSubmitQuickReview,
}: PublicProfileViewProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const isPlayDark = platform === 'android';
  const isDev = profile.role === 'developer';

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonicalUrl = isDev
    ? `https://${profile.subdomain}.${primaryDomain}`
    : `${origin}/${profile.slug}`;
  const previewUrl = isDev ? `${origin}/d/${profile.subdomain}` : canonicalUrl;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(isDev ? canonicalUrl : previewUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  }

  // Personal User Slug Profile ("Hi Syed Zeeshan!", Streak, App stats, Identity, Jump back in, Share your experience)
  if (!isDev) {
    return (
      <div
        className={`min-h-[calc(100vh-52px)] py-5 sm:py-8 ${
          isPlayDark ? 'bg-[#131314] text-[#E3E3E3]' : 'bg-slate-50/70 text-slate-900'
        }`}
      >
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className={`inline-flex items-center gap-2 px-3 -ml-3 min-h-[40px] rounded-full text-sm font-medium transition-colors cursor-pointer ${
                isPlayDark
                  ? 'text-[#C4C7C5] hover:text-white hover:bg-[#1E1F22]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Main Store</span>
            </button>
          </div>

          <PersonalProfilePanel
            profile={profile}
            savedApps={apps}
            catalogApps={allApps.length > 0 ? allApps : apps}
            platform={platform}
            onSelectApp={onSelectApp}
            onInstallApk={onInstallApk}
            onInstallIos={onInstallIos}
            onSubmitQuickReview={onSubmitQuickReview}
          />
        </div>
      </div>
    );
  }

  // Developer Subdomain Storefront + Play Console Studio Overview
  const totalInstalls = apps.reduce((sum, a) => sum + (a.downloads || 0), 0);
  const avgRating =
    apps.length > 0
      ? apps.reduce((sum, a) => sum + a.ratingAverage, 0) / apps.length
      : 5.0;

  return (
    <div
      className={`min-h-[calc(100vh-52px)] py-6 sm:py-8 ${
        isPlayDark ? 'bg-[#131314] text-[#E3E3E3]' : 'bg-white text-slate-900'
      }`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className={`inline-flex items-center gap-2 px-3 -ml-3 min-h-[40px] rounded-full text-sm font-medium transition-colors cursor-pointer ${
              isPlayDark
                ? 'text-[#C4C7C5] hover:text-white hover:bg-[#1E1F22]'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Main Store</span>
          </button>
        </div>

        {/* Google Play Developer Console Studio Banner */}
        <section
          className={`rounded-3xl p-5 sm:p-7 border space-y-5 ${
            isPlayDark
              ? 'bg-[#1E1F22] border-white/10'
              : 'bg-slate-50 border-slate-200/80'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center font-display text-xl font-bold shrink-0 ${
                  isPlayDark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-[#01875F] text-white'
                }`}
              >
                {profile.displayName.slice(0, 2).toUpperCase()}
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider ${
                      isPlayDark ? 'text-[#A8C7FA]' : 'text-[#01875F]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Play Console Studio</span>
                  </span>
                  <span aria-hidden="true" className={isPlayDark ? 'text-[#9AA0A6]' : 'text-slate-400'}>·</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verified Publisher</span>
                  </span>
                </div>

                <h1
                  className={`font-display text-2xl font-bold tracking-tight ${
                    isPlayDark ? 'text-white' : 'text-slate-950'
                  }`}
                >
                  {profile.displayName}
                </h1>

                <p className={`text-xs font-mono ${isPlayDark ? 'text-[#A8C7FA]' : 'text-[#01875F]'}`}>
                  {profile.subdomain}.{primaryDomain}
                </p>

                {profile.bio && (
                  <p className={`text-sm pt-1 max-w-2xl leading-relaxed ${isPlayDark ? 'text-[#C4C7C5]' : 'text-slate-600'}`}>
                    {profile.bio}
                  </p>
                )}

                {profile.website && (
                  <div className="pt-1.5">
                    <a
                      href={profile.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 text-xs hover:underline ${
                        isPlayDark ? 'text-[#A8C7FA]' : 'text-[#007AFF]'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{profile.website.replace(/^https?:\/\//, '')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isPlayDark
                    ? 'bg-[#28292C] hover:bg-[#35373B] text-[#E3E3E3]'
                    : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-800'
                }`}
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? 'Copied Subdomain' : 'Copy Subdomain'}</span>
              </button>
            </div>
          </div>

          <div
            className={`pt-4 border-t grid grid-cols-3 gap-4 ${
              isPlayDark ? 'border-white/10' : 'border-slate-200/80'
            }`}
          >
            <div>
              <p className={`text-xs ${isPlayDark ? 'text-[#9AA0A6]' : 'text-slate-500'}`}>Production apps</p>
              <p className="font-display text-lg font-bold tabular-nums">{apps.length}</p>
            </div>
            <div>
              <p className={`text-xs ${isPlayDark ? 'text-[#9AA0A6]' : 'text-slate-500'}`}>Total installs</p>
              <p className="font-display text-lg font-bold tabular-nums">{formatDownloads(totalInstalls)}</p>
            </div>
            <div>
              <p className={`text-xs ${isPlayDark ? 'text-[#9AA0A6]' : 'text-slate-500'}`}>Portfolio rating</p>
              <p className="font-display text-lg font-bold tabular-nums">{avgRating.toFixed(1)} ★</p>
            </div>
          </div>
        </section>

        {/* Published Apps Grid */}
        <section className="space-y-3">
          <h2 className={`font-display text-lg font-semibold ${isPlayDark ? 'text-white' : 'text-slate-900'}`}>
            Published by {profile.displayName}
          </h2>

          {apps.length === 0 ? (
            <div
              className={`p-8 rounded-2xl border text-center text-sm ${
                isPlayDark
                  ? 'bg-[#1E1F22] border-white/10 text-[#9AA0A6]'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              This developer studio has not published any live apps yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {apps.map((item) => {
                const iarc = normalizeIarcTier(item.contentRating);
                const ageBadge = platform === 'ios' && iarc === '3+' ? '4+' : iarc;
                return (
                  <div
                    key={item.slug}
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                      isPlayDark
                        ? 'bg-[#1E1F22] border-white/8 hover:bg-[#24262A]'
                        : 'bg-white border-slate-200/80 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectApp(item)}
                      className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <AppImage
                        src={item.iconUrl}
                        alt={item.name}
                        className={`w-16 h-16 object-cover shrink-0 ${
                          platform === 'ios' ? 'rounded-[22%] border border-black/10' : 'rounded-2xl border border-white/10'
                        }`}
                        fallbackLabel={item.name}
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className={`text-sm sm:text-base font-semibold truncate ${isPlayDark ? 'text-white' : 'text-slate-900'}`}>
                          {item.name}
                        </p>
                        <p className={`text-xs truncate ${isPlayDark ? 'text-[#C4C7C5]' : 'text-slate-500'}`}>
                          {item.subtitle}
                        </p>
                        <p className={`text-xs tabular-nums pt-0.5 ${isPlayDark ? 'text-[#9AA0A6]' : 'text-slate-500'}`}>
                          <span className="inline-flex items-center gap-0.5">
                            <span>{item.ratingAverage.toFixed(1)}</span>
                            <Star className="w-3 h-3 inline fill-current" />
                          </span>
                          <span className="mx-1.5">·</span>
                          <span>Rated {ageBadge}</span>
                          <span className="mx-1.5">·</span>
                          <span>{item.containsAds ? 'Contains ads' : 'No ads'}</span>
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {platform === 'android' ? (
                        item.apkFileName && item.apkDownloadUrl ? (
                          <button
                            type="button"
                            onClick={() => onInstallApk(item)}
                            className="inline-flex items-center gap-1 px-4 min-h-[38px] rounded-full bg-[#A8C7FA] hover:bg-[#8AB4F8] text-[#041E49] text-xs font-semibold cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Install</span>
                          </button>
                        ) : null
                      ) : (
                        <button
                          type="button"
                          onClick={() => onInstallIos(item)}
                          className="px-4 min-h-[38px] rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold cursor-pointer"
                        >
                          GET
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenShare(item)}
                        aria-label={`Share ${item.name}`}
                        className={`min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center cursor-pointer ${
                          isPlayDark ? 'text-[#C4C7C5] hover:bg-white/10' : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
