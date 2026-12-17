import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Pencil,
  Sparkles,
  Star,
  User,
} from 'lucide-react';
import type { AppListing, PlatformMode, PublicProfile } from '../types/app';
import { formatDownloads, normalizeIarcTier } from '../utils/platform';
import { AppImage } from './AppImage';

interface PersonalProfilePanelProps {
  profile: PublicProfile;
  savedApps: AppListing[];
  catalogApps: AppListing[];
  platform: PlatformMode;
  isOwnAccount?: boolean;
  onSelectApp: (app: AppListing) => void;
  onInstallApk: (app: AppListing) => void;
  onInstallIos: (app: AppListing) => void;
  onOpenUserSlug?: (slug: string) => void;
  onToggleEdit?: () => void;
  editOpen?: boolean;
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

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getTodayDayIndex(): number {
  const jsDay = new Date().getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function PersonalProfilePanel({
  profile,
  savedApps,
  catalogApps,
  platform,
  isOwnAccount = false,
  onSelectApp,
  onInstallApk,
  onInstallIos,
  onOpenUserSlug,
  onToggleEdit,
  editOpen = false,
  onSubmitQuickReview,
}: PersonalProfilePanelProps) {
  const isDark = platform === 'android';
  const todayIdx = getTodayDayIndex();
  const streakStorageKey = `appdrop_streak_${profile.slug}`;

  const [checkedDays, setCheckedDays] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [todayIdx];
    try {
      const raw = window.localStorage.getItem(streakStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((n) => typeof n === 'number' && n >= 0 && n <= 6);
        }
      }
    } catch {
      // ignore localStorage read failures
    }
    return todayIdx > 0 ? [Math.max(0, todayIdx - 1), todayIdx] : [0];
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(streakStorageKey, JSON.stringify(checkedDays));
    } catch {
      // ignore localStorage quota errors
    }
  }, [checkedDays, streakStorageKey]);

  const [showStreakDetail, setShowStreakDetail] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState(false);
  const [showReviewPrivacyInfo, setShowReviewPrivacyInfo] = useState(false);

  // Share your experience interactive review widget state
  const reviewPool = useMemo(() => {
    return savedApps.length > 0 ? savedApps : catalogApps;
  }, [savedApps, catalogApps]);

  const [reviewIdx, setReviewIdx] = useState(0);
  const [selectedStars, setSelectedStars] = useState(0);
  const [quickComment, setQuickComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState('');

  const reviewApp = reviewPool.length > 0 ? reviewPool[reviewIdx % reviewPool.length] : null;
  const featuredApp = savedApps[0] || catalogApps[0] || null;
  const jumpBackApps = savedApps.length > 0 ? savedApps : catalogApps.slice(0, 3);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const profileUrl = `${origin}/${profile.slug}`;

  function toggleDayCheckIn(idx: number) {
    setCheckedDays((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  }

  async function handleCopyHandle() {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopiedSlug(true);
      setTimeout(() => setCopiedSlug(false), 1800);
    } catch {
      setCopiedSlug(false);
    }
  }

  function handleSkipReviewApp() {
    if (reviewPool.length <= 1) return;
    setReviewIdx((prev) => (prev + 1) % reviewPool.length);
    setSelectedStars(0);
    setQuickComment('');
    setReviewFeedback('');
  }

  async function handlePostQuickReview() {
    if (!reviewApp || selectedStars < 1 || !onSubmitQuickReview) return;
    setSubmittingReview(true);
    setReviewFeedback('');
    try {
      const bodyText =
        quickComment.trim() ||
        `Rated ${selectedStars}/5 stars from /${profile.slug} personal profile.`;
      await onSubmitQuickReview(reviewApp.slug, {
        author: profile.displayName,
        rating: selectedStars,
        title: `${selectedStars}★ Rating`,
        body: bodyText,
        deviceModel: platform === 'ios' ? 'iPhone' : 'Android Device',
        platform,
      });
      setReviewFeedback(`Thanks! Your ${selectedStars}★ review for ${reviewApp.name} is live.`);
      setSelectedStars(0);
      setQuickComment('');
    } catch (err) {
      setReviewFeedback(err instanceof Error ? err.message : 'Unable to post review right now.');
    } finally {
      setSubmittingReview(false);
    }
  }

  const cardSurface = isDark
    ? 'bg-[#1E1F22] border-white/5 text-[#E3E3E3]'
    : 'bg-white border-slate-200/80 text-slate-900 shadow-xs';
  const mutedText = isDark ? 'text-[#9AA0A6]' : 'text-slate-500';
  const bodyText = isDark ? 'text-[#C4C7C5]' : 'text-slate-600';

  const progressPct = featuredApp
    ? Math.min(100, Math.max(24, Math.round((featuredApp.ratingAverage / 5) * 100)))
    : 45;

  return (
    <div className="space-y-6">
      {/* Play Personal Greeting + Slug Pill */}
      <header className="pt-1 pb-1 text-center space-y-3">
        <div className="flex items-center justify-between px-1">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              isDark ? 'text-[#9AA0A6]' : 'text-slate-500'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#34A853]" aria-hidden="true" />
            <span>Personal Profile</span>
          </span>
          <div className="flex items-center gap-2">
            {isOwnAccount && onToggleEdit && (
              <button
                type="button"
                onClick={onToggleEdit}
                className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-full text-xs font-medium cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-[#28292C] hover:bg-[#35373B] text-[#E3E3E3]'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{editOpen ? 'Close edit' : 'Edit profile'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyHandle}
              aria-label="Copy profile link"
              className={`relative min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                isDark ? 'bg-[#1E1F22] hover:bg-[#28292C] text-[#E3E3E3]' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
              title="Copy personal profile URL"
            >
              {copiedSlug ? <Check className="w-4 h-4 text-[#34D399]" /> : <Bell className="w-4 h-4" />}
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F2B8B5] text-[#601410] text-[10px] font-bold flex items-center justify-center">
                {savedApps.length}
              </span>
            </button>
          </div>
        </div>

        <h1
          className={`font-display text-2xl sm:text-3xl font-medium tracking-tight ${
            isDark ? 'text-white' : 'text-slate-950'
          }`}
        >
          Hi {profile.displayName}!
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleCopyHandle}
            className={`inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 min-h-[40px] rounded-full border transition-colors cursor-pointer ${
              isDark
                ? 'bg-[#28292C] hover:bg-[#323438] border-white/10 text-[#E3E3E3]'
                : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-800'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                isDark ? 'bg-[#004A77] text-[#C2E7FF]' : 'bg-[#007AFF] text-white'
              }`}
            >
              <User className="w-4 h-4" />
            </span>
            <span className="text-sm font-medium">{profile.slug}</span>
            {copiedSlug ? (
              <Check className="w-3.5 h-3.5 text-[#34D399]" />
            ) : (
              <Copy className={`w-3.5 h-3.5 ${mutedText}`} />
            )}
          </button>

          {isOwnAccount && onOpenUserSlug && (
            <button
              type="button"
              onClick={() => onOpenUserSlug(profile.slug)}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-full text-xs font-medium cursor-pointer ${
                isDark ? 'text-[#A8C7FA] hover:bg-[#1E1F22]' : 'text-[#007AFF] hover:bg-blue-50'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>/{profile.slug}</span>
            </button>
          )}
        </div>

        {profile.bio && (
          <p className={`text-xs sm:text-sm max-w-md mx-auto leading-relaxed ${bodyText}`}>
            {profile.bio}
          </p>
        )}
      </header>

      {/* Section 1: Build your streak */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className={`font-display text-lg font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Build your streak
          </h2>
          <button
            type="button"
            onClick={() => setShowStreakDetail((v) => !v)}
            aria-label="Toggle weekly streak details"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isDark ? 'bg-[#28292C] hover:bg-[#35373B] text-[#E3E3E3]' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <ArrowRight className={`w-4 h-4 transition-transform ${showStreakDetail ? 'rotate-90' : ''}`} />
          </button>
        </div>

        <div className={`rounded-3xl border p-4 sm:p-5 space-y-4 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`inline-flex items-center gap-1.5 font-medium ${isDark ? 'text-[#FBBF24]' : 'text-amber-600'}`}>
              <Flame className="w-4 h-4" />
              <span className="tabular-nums">
                {checkedDays.length} {checkedDays.length === 1 ? 'day' : 'days'} active this week
              </span>
            </span>
            <span className={mutedText}>Tap any day to check in</span>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {WEEK_DAYS.map((day, idx) => {
              const active = checkedDays.includes(idx);
              const isToday = idx === todayIdx;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDayCheckIn(idx)}
                  aria-pressed={active}
                  className="flex flex-col items-center gap-1.5 cursor-pointer group"
                >
                  <span
                    className={`w-full aspect-square max-w-[44px] rounded-xl flex items-center justify-center transition-colors border ${
                      active
                        ? isDark
                          ? 'bg-[#004A77] border-[#A8C7FA]/50 text-[#C2E7FF]'
                          : 'bg-[#007AFF] border-[#007AFF] text-white'
                        : isToday
                        ? isDark
                          ? 'bg-[#28292C] border-[#A8C7FA]/60 text-[#A8C7FA]'
                          : 'bg-blue-50 border-[#007AFF]/50 text-[#007AFF]'
                        : isDark
                        ? 'bg-[#28292C]/80 border-white/5 text-[#9AA0A6] group-hover:bg-[#323438]'
                        : 'bg-slate-100 border-slate-200 text-slate-400 group-hover:bg-slate-200'
                    }`}
                  >
                    {active ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-current opacity-50" />
                    )}
                  </span>
                  <span
                    className={`text-[11px] font-medium ${
                      isToday
                        ? isDark
                          ? 'text-[#A8C7FA]'
                          : 'text-[#007AFF]'
                        : mutedText
                    }`}
                  >
                    {day}
                  </span>
                </button>
              );
            })}
          </div>

          {showStreakDetail && (
            <p className={`text-xs pt-2 border-t leading-relaxed ${isDark ? 'border-white/10 text-[#C4C7C5]' : 'border-slate-100 text-slate-600'}`}>
              Daily check-ins and app installs help keep your weekly AppDrop streak active for /{profile.slug}.
            </p>
          )}
        </div>
      </section>

      {/* Section 2: App stats */}
      {featuredApp && (
        <section className="space-y-3">
          <h2 className={`font-display text-lg font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>
            App stats
          </h2>

          <button
            type="button"
            onClick={() => onSelectApp(featuredApp)}
            className={`w-full text-left rounded-3xl border p-4 sm:p-5 space-y-3.5 transition-colors cursor-pointer ${
              isDark ? 'bg-[#1E1F22] border-white/5 hover:bg-[#24262A]' : 'bg-white border-slate-200/80 hover:bg-slate-50 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <AppImage
                  src={featuredApp.iconUrl}
                  alt={featuredApp.name}
                  className={`w-12 h-12 object-cover shrink-0 ${
                    platform === 'ios' ? 'rounded-[22%] border border-black/10' : 'rounded-xl border border-white/10'
                  }`}
                  fallbackLabel={featuredApp.name}
                />
                <div className="min-w-0">
                  <p className={`text-sm sm:text-base font-medium truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {featuredApp.name}
                  </p>
                  <p className={`text-xs truncate ${mutedText}`}>
                    {featuredApp.category} · v{featuredApp.versionName}
                  </p>
                </div>
              </div>
              <span className={`text-xs font-medium tabular-nums shrink-0 ${isDark ? 'text-[#A8C7FA]' : 'text-[#007AFF]'}`}>
                {featuredApp.ratingAverage.toFixed(1)} ★
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className={`flex-1 h-2 rounded-full overflow-hidden ${isDark ? 'bg-[#28292C]' : 'bg-slate-100'}`}>
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F9AB00] to-[#FDD663]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="w-6 h-2 rounded-full bg-[#34A853]" aria-hidden="true" />
            </div>

            <p className={`text-xs flex items-center gap-2 ${bodyText}`}>
              <Sparkles className="w-4 h-4 text-[#F9AB00] shrink-0" />
              <span className="tabular-nums">
                {formatDownloads(featuredApp.downloads)} installs · {savedApps.length} apps saved on /{profile.slug}
              </span>
            </p>
          </button>
        </section>
      )}

      {/* Section 3: Profile Identity Spotlight Card */}
      <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#0F318A] via-[#102660] to-[#09183F] text-white border border-white/10">
        <div className="relative p-5 pb-4 flex items-center justify-between gap-4 overflow-hidden">
          <div className="space-y-1.5 z-10">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F3E5F5] text-[#4A148C] text-[11px] font-semibold">
              Public slug live
            </span>
            <p className="text-xs text-blue-100/80 font-mono">
              {profileUrl}
            </p>
          </div>
          <svg
            viewBox="0 0 120 76"
            className="w-28 h-18 shrink-0 opacity-90"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="playPrismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#2563EB" />
              </linearGradient>
            </defs>
            <circle cx="24" cy="48" r="14" fill="#3B82F6" fillOpacity="0.4" />
            <circle cx="24" cy="43" r="4.5" fill="#93C5FD" />
            <path d="M16 56c2.2-4 13.8-4 16 0" fill="#93C5FD" />
            <path
              d="M52 14 L96 38 L52 62 Z"
              fill="none"
              stroke="url(#playPrismGrad)"
              strokeWidth="7"
              strokeLinejoin="round"
            />
            <rect x="88" y="14" width="22" height="14" rx="5" transform="rotate(-14 88 14)" fill="#60A5FA" fillOpacity="0.85" />
          </svg>
        </div>

        <div className="bg-[#0B1B46]/90 px-5 py-4 flex items-center justify-between gap-4 border-t border-white/10">
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-white truncate">
              Share your store identity!
            </h3>
            <p className="text-xs text-blue-100/75 truncate">
              {savedApps.length} curated {savedApps.length === 1 ? 'app' : 'apps'} on /{profile.slug}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyHandle}
            className="px-5 min-h-[38px] rounded-full bg-[#1A56DB] hover:bg-[#1E429F] text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
          >
            {copiedSlug ? 'Copied' : 'Share'}
          </button>
        </div>
      </section>

      {/* Section 4: Jump back in */}
      <section className="space-y-3">
        <div>
          <h2 className={`font-display text-lg font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Jump back in
          </h2>
          <p className={`text-xs ${mutedText}`}>
            {savedApps.length > 0 ? 'Saved on your personal profile' : 'Ready on this device'}
          </p>
        </div>

        {jumpBackApps.length === 0 ? (
          <div className={`rounded-2xl border p-6 text-center text-sm ${cardSurface}`}>
            No saved apps on this profile yet.
          </div>
        ) : (
          <div className="space-y-3">
            {jumpBackApps.map((item) => {
              const iarc = normalizeIarcTier(item.contentRating);
              const ageBadge = platform === 'ios' && iarc === '3+' ? '4+' : iarc;
              return (
                <div
                  key={item.slug}
                  className="flex items-center justify-between gap-3 py-1"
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
                        platform === 'ios'
                          ? 'rounded-[22%] border border-black/10'
                          : 'rounded-2xl border border-white/10'
                      }`}
                      fallbackLabel={item.name}
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className={`text-sm sm:text-base font-medium truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {item.name}
                      </p>
                      <p className={`text-xs truncate ${bodyText}`}>
                        Updated on {item.updatedAt} · {ageBadge}
                      </p>
                      <p className={`text-xs truncate ${mutedText}`}>
                        v{item.versionName} · {item.containsAds ? 'Contains ads' : 'No ads'}
                      </p>
                    </div>
                  </button>

                  {platform === 'android' && item.apkDownloadUrl ? (
                    <button
                      type="button"
                      onClick={() => onInstallApk(item)}
                      className={`inline-flex items-center gap-1.5 px-5 min-h-[38px] rounded-full border text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                        isDark
                          ? 'border-white/25 text-[#A8C7FA] hover:bg-[#1E1F22]'
                          : 'border-slate-300 text-[#007AFF] hover:bg-blue-50'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Install</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => (platform === 'ios' ? onInstallIos(item) : onSelectApp(item))}
                      className={`px-5 min-h-[38px] rounded-full border text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                        isDark
                          ? 'border-white/25 text-[#A8C7FA] hover:bg-[#1E1F22]'
                          : 'border-slate-300 text-[#007AFF] hover:bg-blue-50'
                      }`}
                    >
                      {platform === 'ios' ? 'GET' : 'Open'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 5: Share your experience */}
      {reviewApp && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className={`font-display text-lg font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Share your experience
              </h2>
              <p className={`text-xs ${mutedText}`}>
                Your review helps the community discover this app
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectApp(reviewApp)}
              aria-label={`Open ${reviewApp.name} reviews`}
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                isDark ? 'bg-[#28292C] hover:bg-[#35373B] text-[#E3E3E3]' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className={`rounded-3xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectApp(reviewApp)}
                className="flex items-center gap-3.5 min-w-0 text-left cursor-pointer"
              >
                <AppImage
                  src={reviewApp.iconUrl}
                  alt={reviewApp.name}
                  className={`w-14 h-14 object-cover shrink-0 ${
                    platform === 'ios' ? 'rounded-[22%] border border-black/10' : 'rounded-2xl border border-white/10'
                  }`}
                  fallbackLabel={reviewApp.name}
                />
                <div className="min-w-0">
                  <p className={`text-sm sm:text-base font-medium truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {reviewApp.name}
                  </p>
                  <p className={`text-xs truncate ${mutedText}`}>
                    Updated on {reviewApp.updatedAt}
                  </p>
                </div>
              </button>

              {reviewPool.length > 1 && (
                <button
                  type="button"
                  onClick={handleSkipReviewApp}
                  className={`px-3 min-h-[36px] rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                    isDark ? 'text-[#A8C7FA] hover:bg-white/5' : 'text-[#007AFF] hover:bg-blue-50'
                  }`}
                >
                  Skip
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-1 px-1">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= selectedStars;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      setSelectedStars(star);
                      setReviewFeedback('');
                    }}
                    aria-label={`Rate ${star} stars for ${reviewApp.name}`}
                    className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-white/5 transition-transform active:scale-95 cursor-pointer"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        filled
                          ? 'fill-[#FBBF24] text-[#FBBF24]'
                          : isDark
                          ? 'text-[#9AA0A6]'
                          : 'text-slate-400'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {selectedStars > 0 && onSubmitQuickReview && (
              <div className="space-y-2.5 pt-1">
                <input
                  type="text"
                  value={quickComment}
                  onChange={(e) => setQuickComment(e.target.value)}
                  placeholder={`Share quick feedback about ${reviewApp.name}...`}
                  className={`w-full px-3.5 min-h-[42px] rounded-xl border text-sm focus:outline-none focus:ring-2 ${
                    isDark
                      ? 'bg-[#131314] border-white/10 text-white placeholder-[#9AA0A6] focus:ring-[#A8C7FA]'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:ring-[#007AFF]'
                  }`}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={handlePostQuickReview}
                    className={`px-5 min-h-[38px] rounded-full text-xs font-semibold cursor-pointer ${
                      isDark ? 'bg-[#A8C7FA] text-[#041E49]' : 'bg-[#007AFF] text-white'
                    }`}
                  >
                    {submittingReview ? 'Posting...' : `Post ${selectedStars}★ Review`}
                  </button>
                </div>
              </div>
            )}

            {reviewFeedback && (
              <p className="text-xs text-emerald-400">{reviewFeedback}</p>
            )}

            <div className={`text-xs leading-relaxed ${mutedText}`}>
              Reviews are public and include your account and device info.{' '}
              <button
                type="button"
                onClick={() => setShowReviewPrivacyInfo((v) => !v)}
                className={`underline font-medium cursor-pointer ${
                  isDark ? 'text-[#A8C7FA]' : 'text-[#007AFF]'
                }`}
              >
                {showReviewPrivacyInfo ? 'Hide info' : 'Learn more'}
              </button>
              {showReviewPrivacyInfo && (
                <p className={`mt-2 p-2.5 rounded-xl border text-[11px] ${isDark ? 'bg-[#131314] border-white/10 text-[#C4C7C5]' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                  Submitted reviews display your profile name ({profile.displayName}), selected platform ({platform === 'ios' ? 'iOS' : 'Android'}), and star score on the public app listing page.
                </p>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
