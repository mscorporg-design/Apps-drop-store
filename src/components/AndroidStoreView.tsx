import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Database,
  Download,
  Globe,
  History,
  LayoutGrid,
  Lock,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
} from 'lucide-react';
import type { AppListing, DataSafetyItem } from '../types/app';
import { formatDownloads, formatReleaseDate, normalizeIarcTier } from '../utils/platform';
import { AppImage } from './AppImage';
import type { PlayTab } from './AndroidPlayHome';
import { ContentRatingModal, DataSafetyModal } from './Modals';

interface AndroidStoreViewProps {
  app: AppListing;
  allApps: AppListing[];
  isSaved?: boolean;
  onToggleSave?: (slug: string) => void;
  onBack?: () => void;
  onSelectApp: (app: AppListing) => void;
  onOpenDeveloperSubdomain?: (subdomain: string) => void;
  onInstallApk: (app: AppListing) => void;
  onOpenShare: (app: AppListing) => void;
  onOpenHistory: (app: AppListing) => void;
  onSwitchToIos: () => void;
  onOpenScreenshot: (index: number) => void;
  onSelectBottomTab: (tab: PlayTab) => void;
  onSubmitReview: (payload: {
    author: string;
    rating: number;
    title: string;
    body: string;
    deviceModel: string;
    platform: 'android';
  }) => Promise<void>;
}

export function AndroidStoreView({
  app,
  allApps,
  isSaved = false,
  onToggleSave,
  onBack,
  onSelectApp,
  onOpenDeveloperSubdomain,
  onInstallApk,
  onOpenShare,
  onOpenHistory,
  onSwitchToIos,
  onOpenScreenshot,
  onSelectBottomTab,
  onSubmitReview,
}: AndroidStoreViewProps) {
  const [expandedAbout, setExpandedAbout] = useState(false);
  const [expandedSupport, setExpandedSupport] = useState(false);
  const [showSplitMenu, setShowSplitMenu] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewDevice, setReviewDevice] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [helpfulVotes, setHelpfulVotes] = useState<Record<string, 'up' | 'down'>>({});
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [dataSafetyOpen, setDataSafetyOpen] = useState(false);
  const [selectedDataSafety, setSelectedDataSafety] = useState<DataSafetyItem | null>(null);

  const iarcTier = normalizeIarcTier(app.contentRating);
  const hasApk = Boolean(app.apkFileName && app.apkDownloadUrl);
  const totalRatings = Math.max(
    1,
    Object.values(app.ratingBreakdown).reduce((acc, val) => acc + val, 0)
  );

  const moreByDeveloper = allApps.filter(
    (other) =>
      other.slug !== app.slug &&
      ((app.developerSlug && other.developerSlug === app.developerSlug) ||
        other.developer.toLowerCase() === app.developer.toLowerCase())
  );

  const similarApps = allApps.filter((other) => other.slug !== app.slug);

  async function handleReviewSubmit(e: FormEvent) {
    e.preventDefault();
    setReviewError('');
    if (!reviewAuthor.trim() || !reviewBody.trim()) {
      setReviewError('Enter your name and review comments.');
      return;
    }
    setSubmittingReview(true);
    try {
      await onSubmitReview({
        author: reviewAuthor.trim(),
        rating: reviewRating,
        title: '',
        body: reviewBody.trim(),
        deviceModel: reviewDevice.trim(),
        platform: 'android',
      });
      setReviewAuthor('');
      setReviewBody('');
      setReviewDevice('');
      setReviewRating(5);
      setShowReviewForm(false);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to submit review');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="bg-[#131314] text-[#E3E3E3] pb-20 md:pb-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-8 space-y-7">
        {/* Top Action Row: Back arrow + Save & Share */}
        <div className="flex items-center justify-between">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to apps"
              className="min-w-[44px] min-h-[44px] -ml-2 inline-flex items-center gap-2 px-2.5 rounded-full text-[#E3E3E3] hover:bg-[#1E1F22] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="text-sm font-medium hidden sm:inline">Apps</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1 -mr-2">
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(app.slug)}
                aria-label={isSaved ? 'Remove from saved profile' : 'Save to profile'}
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                  isSaved ? 'text-[#A8C7FA] bg-[#004A77]/50' : 'text-[#E3E3E3] hover:bg-[#1E1F22]'
                }`}
              >
                <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenShare(app)}
              aria-label={`Share ${app.name}`}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#E3E3E3] hover:bg-[#1E1F22] transition-colors cursor-pointer"
            >
              <Share2 className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* App Header Block */}
        <section className="flex items-start gap-4 sm:gap-5">
          <AppImage
            src={app.iconUrl}
            alt={`${app.name} app icon`}
            className="w-[72px] h-[72px] sm:w-24 sm:h-24 rounded-[18px] object-cover border border-white/10 shrink-0"
            fallbackLabel={app.name}
          />
          <div className="min-w-0 pt-0.5">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white leading-tight text-balance">
              {app.name}
            </h1>
            {app.developerSlug && onOpenDeveloperSubdomain ? (
              <button
                type="button"
                onClick={() => onOpenDeveloperSubdomain(app.developerSlug!)}
                className="mt-1 text-sm font-medium text-[#A8C7FA] hover:underline cursor-pointer text-left"
              >
                {app.developer}
              </button>
            ) : (
              <p className="mt-1 text-sm font-medium text-[#A8C7FA]">{app.developer}</p>
            )}
            <p className="mt-0.5 text-xs text-[#9AA0A6] tabular-nums">
              {app.containsAds ? 'Contains ads' : 'No ads'} · {app.category} · v{app.versionName}
            </p>
          </div>
        </section>

        {/* 3-Column Stats Strip */}
        <section
          aria-label="App statistics"
          className="grid grid-cols-3 items-center py-1 divide-x divide-white/15 max-w-xl"
        >
          <div className="pr-3 text-center sm:text-left">
            <div className="inline-flex items-center justify-center sm:justify-start gap-1 text-sm font-semibold text-white tabular-nums">
              <span>{app.ratingAverage.toFixed(1)}</span>
              <Star className="w-3.5 h-3.5 fill-white text-white" />
            </div>
            <p className="text-[11px] sm:text-xs text-[#9AA0A6] mt-0.5 tabular-nums">
              {app.ratingCount.toLocaleString()} reviews
            </p>
          </div>

          <div className="px-3 text-center">
            <button
              type="button"
              onClick={() => setShowRatingModal(true)}
              aria-label={`View content rating details: Rated for ${iarcTier}`}
              className="inline-flex flex-col items-center justify-center rounded-xl px-2 py-1 hover:bg-[#1E1F22] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center justify-center min-w-[24px] px-1.5 py-0.5 border-[1.5px] border-[#C4C7C5] rounded-[3px] text-[11px] font-extrabold text-[#E3E3E3] leading-none">
                {iarcTier}
              </span>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] sm:text-xs text-[#9AA0A6]">
                <span>Rated for {iarcTier}</span>
                <span className="w-[13px] h-[13px] rounded-full border border-[#9AA0A6] text-[9px] inline-flex items-center justify-center leading-none">
                  i
                </span>
              </span>
            </button>
          </div>

          <div className="pl-3 text-center sm:text-right">
            <div className="inline-flex items-center justify-center sm:justify-end gap-1 text-sm font-semibold text-white tabular-nums">
              <Download className="w-3.5 h-3.5 text-[#E3E3E3]" />
              <span>{app.apkSizeMb ? `${app.apkSizeMb} MB` : '—'}</span>
            </div>
            <p className="text-[11px] sm:text-xs text-[#9AA0A6] mt-0.5">Direct APK</p>
          </div>
        </section>

        {/* Full-Width Split Install Pill Button */}
        <section className="relative max-w-xl space-y-1.5">
          {hasApk ? (
            <div className="flex items-stretch gap-[2px] w-full">
              <button
                type="button"
                onClick={() => onInstallApk(app)}
                className="flex-1 min-h-[44px] rounded-l-full rounded-r-[4px] bg-[#A8C7FA] hover:bg-[#8AB4F8] active:scale-[0.99] text-[#041E49] text-sm font-semibold transition-all cursor-pointer"
              >
                Install
              </button>
              <button
                type="button"
                onClick={() => setShowSplitMenu((v) => !v)}
                aria-label="More install options"
                aria-expanded={showSplitMenu}
                className="w-12 min-h-[44px] rounded-r-full rounded-l-[4px] bg-[#A8C7FA] hover:bg-[#8AB4F8] text-[#041E49] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="w-full min-h-[44px] rounded-full bg-[#1E1F22] text-[#9AA0A6] text-sm font-medium flex items-center justify-center">
              APK Not Uploaded Yet
            </div>
          )}

          <p className="text-[11px] text-[#9AA0A6] text-right">
            Install on Android phone · {app.requiresAndroid}
          </p>

          {showSplitMenu && (
            <div className="mt-2 p-2 rounded-2xl bg-[#1E1F22] border border-white/10 shadow-xl space-y-1">
              <button
                type="button"
                onClick={() => {
                  setShowSplitMenu(false);
                  onOpenShare(app);
                }}
                className="w-full px-3 min-h-[42px] rounded-xl hover:bg-[#28292C] flex items-center gap-3 text-sm text-[#E3E3E3] cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[#A8C7FA]" />
                <span>Share install link & QR code</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSplitMenu(false);
                  onOpenHistory(app);
                }}
                className="w-full px-3 min-h-[42px] rounded-xl hover:bg-[#28292C] flex items-center gap-3 text-sm text-[#E3E3E3] cursor-pointer"
              >
                <History className="w-4 h-4 text-[#A8C7FA]" />
                <span>View version history ({app.releaseHistory.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSplitMenu(false);
                  onSwitchToIos();
                }}
                className="w-full px-3 min-h-[42px] rounded-xl hover:bg-[#28292C] flex items-center gap-3 text-sm text-[#E3E3E3] cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-[#A8C7FA]" />
                <span>Switch to iOS App Store view</span>
              </button>
            </div>
          )}
        </section>

        {/* Horizontal Scrollable Screenshot Carousel */}
        <section aria-label="App screenshots">
          <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
            {app.screenshots.map((shot, idx) => (
              <button
                key={`${shot}-${idx}`}
                type="button"
                onClick={() => onOpenScreenshot(idx)}
                className="snap-start shrink-0 rounded-xl overflow-hidden border border-white/10 hover:border-white/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8C7FA] cursor-pointer bg-[#1E1F22]"
              >
                <AppImage
                  src={shot}
                  alt={`${app.name} screenshot ${idx + 1}`}
                  className="h-72 sm:h-84 w-auto object-contain block"
                  fallbackLabel={`Screen ${idx + 1}`}
                />
              </button>
            ))}
          </div>
        </section>

        {/* About this app */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-white">About this app</h2>
            <button
              type="button"
              onClick={() => setExpandedAbout((v) => !v)}
              aria-expanded={expandedAbout}
              aria-label={expandedAbout ? 'Collapse about this app' : 'Expand about this app'}
              className="w-9 h-9 rounded-full bg-[#1E1F22] hover:bg-[#28292C] flex items-center justify-center text-[#E3E3E3] transition-colors cursor-pointer shrink-0"
            >
              {expandedAbout ? <ChevronUp className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>
          </div>

          <p className="text-sm sm:text-[15px] text-[#C4C7C5] leading-relaxed">
            {app.shortDescription}
          </p>

          {expandedAbout && (
            <div className="pt-4 border-t border-white/10 space-y-4">
              <p className="text-sm text-[#E3E3E3] leading-relaxed whitespace-pre-line">
                {app.fullDescription}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs text-[#C4C7C5]">
                <div>
                  <span className="text-[#9AA0A6] block">Updated on</span>
                  <span className="font-medium text-white tabular-nums">
                    {formatReleaseDate(app.updatedAt)}
                  </span>
                </div>
                <div>
                  <span className="text-[#9AA0A6] block">Requires Android</span>
                  <span className="font-medium text-white">{app.requiresAndroid}</span>
                </div>
                <div>
                  <span className="text-[#9AA0A6] block">Package ID</span>
                  <span className="font-mono text-white break-all">{app.bundleId}</span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* What's new */}
        <section className="bg-[#1E1F22] rounded-2xl p-5 border border-white/5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-white">What’s new</h2>
            <span className="text-xs text-[#9AA0A6] tabular-nums">
              v{app.versionName} · {formatReleaseDate(app.updatedAt)}
            </span>
          </div>
          <p className="mt-2.5 text-sm text-[#E3E3E3] leading-relaxed whitespace-pre-line">
            {app.whatsNew}
          </p>
        </section>

        {/* Data safety (Horizontal Scrollable Clickable Play Cards matching screenshot 2) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-white">Data safety</h2>
            <button
              type="button"
              onClick={() => {
                setSelectedDataSafety(null);
                setDataSafetyOpen(true);
              }}
              aria-label="Open all Data safety details"
              className="w-9 h-9 rounded-full bg-[#1E1F22] hover:bg-[#28292C] flex items-center justify-center text-[#E3E3E3] transition-colors cursor-pointer shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-[#C4C7C5]">
            Safety starts with understanding how the developer collects and shares your data.
          </p>
          <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
            {app.dataSafety.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedDataSafety(item);
                  setDataSafetyOpen(true);
                }}
                className="snap-start shrink-0 w-56 sm:w-64 rounded-2xl bg-[#1E1F22] hover:bg-[#28292C] border border-white/8 hover:border-white/20 p-4 flex flex-col justify-between gap-4 text-left transition-all active:scale-[0.99] cursor-pointer"
              >
                <div className="space-y-2.5 w-full">
                  <div className="flex items-center justify-between text-[#E3E3E3]">
                    {item.category === 'encryption' ? (
                      <Lock className="w-5 h-5" />
                    ) : item.category === 'deletion' ? (
                      <Trash2 className="w-5 h-5" />
                    ) : (
                      <ShieldCheck className="w-5 h-5" />
                    )}
                    <ChevronRight className="w-4 h-4 text-[#9AA0A6]" />
                  </div>
                  <p className="text-sm font-medium text-white leading-snug">{item.title}</p>
                </div>
                <p className="text-xs text-[#C4C7C5] leading-relaxed">{item.detail}</p>
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSelectedDataSafety({
                  id: 'ds-verified-apk',
                  title: 'Verified APK signature',
                  detail: 'Served directly over HTTPS with Android package MIME validation.',
                  category: 'encryption',
                });
                setDataSafetyOpen(true);
              }}
              className="snap-start shrink-0 w-56 sm:w-64 rounded-2xl bg-[#1E1F22] hover:bg-[#28292C] border border-white/8 hover:border-white/20 p-4 flex flex-col justify-between gap-4 text-left transition-all active:scale-[0.99] cursor-pointer"
            >
              <div className="space-y-2.5 w-full">
                <div className="flex items-center justify-between text-[#E3E3E3]">
                  <Database className="w-5 h-5" />
                  <ChevronRight className="w-4 h-4 text-[#9AA0A6]" />
                </div>
                <p className="text-sm font-medium text-white leading-snug">
                  Verified APK signature
                </p>
              </div>
              <p className="text-xs text-[#C4C7C5] leading-relaxed">
                Served directly over HTTPS with Android package MIME validation.
              </p>
            </button>
          </div>
        </section>

        {/* Ratings & reviews (Horizontal swipeable Play Store cards + breakdown) */}
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-white">Ratings and reviews</h2>
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#A8C7FA] hover:bg-[#1E1F22] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{showReviewForm ? 'Cancel' : 'Write a review'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {showReviewForm && (
            <form
              onSubmit={handleReviewSubmit}
              className="p-4 rounded-2xl bg-[#1E1F22] border border-white/10 space-y-3 max-w-xl"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Your name"
                  value={reviewAuthor}
                  onChange={(e) => setReviewAuthor(e.target.value)}
                  className="w-full px-3 min-h-[42px] rounded-xl border border-white/10 bg-[#131314] text-white placeholder-[#9AA0A6] text-sm focus:outline-none focus:ring-2 focus:ring-[#A8C7FA]"
                  required
                />
                <input
                  type="text"
                  placeholder="Device (e.g. Pixel 8)"
                  value={reviewDevice}
                  onChange={(e) => setReviewDevice(e.target.value)}
                  className="w-full px-3 min-h-[42px] rounded-xl border border-white/10 bg-[#131314] text-white placeholder-[#9AA0A6] text-sm focus:outline-none focus:ring-2 focus:ring-[#A8C7FA]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[#C4C7C5] mr-1">Rating:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    aria-label={`Rate ${n} stars`}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-white/5 cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        n <= reviewRating ? 'fill-[#A8C7FA] text-[#A8C7FA]' : 'text-[#5F6368]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                placeholder="Share feedback on this Android build..."
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
                className="w-full p-3 rounded-xl border border-white/10 bg-[#131314] text-white placeholder-[#9AA0A6] text-sm focus:outline-none focus:ring-2 focus:ring-[#A8C7FA]"
                required
              />
              {reviewError && <p className="text-xs text-red-400">{reviewError}</p>}
              <button
                type="submit"
                disabled={submittingReview}
                className="w-full min-h-[42px] rounded-full bg-[#A8C7FA] hover:bg-[#8AB4F8] disabled:opacity-60 text-[#041E49] text-sm font-semibold transition-colors cursor-pointer"
              >
                {submittingReview ? 'Submitting...' : 'Post Review'}
              </button>
            </form>
          )}

          {/* Score & Distribution */}
          <div className="flex items-center gap-6 max-w-md">
            <div className="shrink-0">
              <div className="font-display text-5xl font-bold tracking-tight text-white tabular-nums">
                {app.ratingAverage.toFixed(1)}
              </div>
              <div className="mt-1 flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-3.5 h-3.5 ${
                      n <= Math.round(app.ratingAverage)
                        ? 'fill-[#A8C7FA] text-[#A8C7FA]'
                        : 'text-[#5F6368]'
                    }`}
                  />
                ))}
              </div>
              <p className="mt-1 text-xs text-[#9AA0A6] tabular-nums">
                {app.ratingCount.toLocaleString()} ratings
              </p>
            </div>

            <div className="flex-1 space-y-1.5">
              {(['5', '4', '3', '2', '1'] as const).map((star) => {
                const pct = Math.round(((app.ratingBreakdown[star] || 0) / totalRatings) * 100);
                return (
                  <div key={star} className="flex items-center gap-2.5 text-xs text-[#C4C7C5] tabular-nums">
                    <span className="w-2.5 text-right">{star}</span>
                    <div className="flex-1 h-2 bg-[#28292C] rounded-full overflow-hidden">
                      <div className="h-full bg-[#A8C7FA] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Horizontal Review Cards (matching Zoya review screenshot) */}
          {app.reviews.length === 0 ? (
            <p className="py-4 text-sm text-[#9AA0A6]">No reviews yet. Be the first to leave feedback.</p>
          ) : (
            <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
              {app.reviews.map((rev) => {
                const vote = helpfulVotes[rev.id];
                return (
                  <article
                    key={rev.id}
                    className="snap-start shrink-0 w-[82vw] sm:w-80 rounded-2xl bg-[#1E1F22] border border-white/8 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-[#004A77] text-[#C2E7FF] text-xs font-semibold flex items-center justify-center shrink-0">
                          {rev.author.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{rev.author}</p>
                          {rev.deviceModel && (
                            <p className="text-[11px] text-[#9AA0A6] truncate">{rev.deviceModel}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-[#9AA0A6]">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3 h-3 ${
                                n <= rev.rating ? 'fill-[#A8C7FA] text-[#A8C7FA]' : 'text-[#5F6368]'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="tabular-nums">{formatReleaseDate(rev.date)}</span>
                      </div>

                      <p className="text-sm text-[#E3E3E3] leading-relaxed line-clamp-4">{rev.body}</p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs text-[#9AA0A6]">
                      <span>Was this review helpful?</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setHelpfulVotes((v) => ({ ...v, [rev.id]: 'up' }))}
                          aria-label="Mark review helpful"
                          className={`min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center cursor-pointer ${
                            vote === 'up' ? 'bg-[#004A77] text-[#C2E7FF]' : 'hover:bg-white/10'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHelpfulVotes((v) => ({ ...v, [rev.id]: 'down' }))}
                          aria-label="Mark review not helpful"
                          className={`min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center cursor-pointer ${
                            vote === 'down' ? 'bg-white/15 text-white' : 'hover:bg-white/10'
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* App support expandable row */}
        <section className="border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setExpandedSupport((v) => !v)}
            className="w-full flex items-center justify-between py-2 text-left cursor-pointer"
          >
            <span className="font-display text-lg font-semibold text-white">App support</span>
            <span className="w-9 h-9 rounded-full bg-[#1E1F22] flex items-center justify-center text-[#E3E3E3]">
              {expandedSupport ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>
          {expandedSupport && (
            <div className="mt-2 p-4 rounded-2xl bg-[#1E1F22] space-y-2.5 text-sm text-[#C4C7C5]">
              <p className="flex items-center justify-between gap-4">
                <span className="text-[#9AA0A6]">Developer</span>
                <span className="text-white font-medium">{app.developer}</span>
              </p>
              {app.developerSlug && onOpenDeveloperSubdomain && (
                <p className="flex items-center justify-between gap-4">
                  <span className="text-[#9AA0A6]">Developer Storefront</span>
                  <button
                    type="button"
                    onClick={() => onOpenDeveloperSubdomain(app.developerSlug!)}
                    className="inline-flex items-center gap-1 text-[#A8C7FA] hover:underline font-mono text-xs cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>/d/{app.developerSlug}</span>
                  </button>
                </p>
              )}
              <p className="flex items-center justify-between gap-4">
                <span className="text-[#9AA0A6]">Package ID</span>
                <span className="font-mono text-xs text-white">{app.bundleId}</span>
              </p>
            </div>
          )}
        </section>

        {/* More by Developer Studio Banner (matches "More by Gmancal Studio" screenshot!) */}
        {app.developerSlug && (
          <section className="rounded-2xl bg-gradient-to-r from-[#282520] via-[#1E1F22] to-[#1E1F22] border border-white/10 p-5 flex items-center gap-4 overflow-x-auto no-scrollbar">
            <div className="shrink-0 w-44 flex flex-col items-center text-center gap-2.5">
              <div className="w-16 h-16 rounded-full bg-[#FDE68A] text-[#451A03] font-display text-sm font-bold flex items-center justify-center">
                {app.developer.slice(0, 2).toUpperCase()}
              </div>
              <p className="text-xs font-medium text-white">More by {app.developer}</p>
              {onOpenDeveloperSubdomain && (
                <button
                  type="button"
                  onClick={() => onOpenDeveloperSubdomain(app.developerSlug!)}
                  className="px-5 min-h-[34px] rounded-full border border-white/40 hover:bg-white/10 text-white text-xs font-semibold cursor-pointer"
                >
                  More
                </button>
              )}
            </div>

            {moreByDeveloper.map((other) => (
              <button
                key={other.slug}
                type="button"
                onClick={() => onSelectApp(other)}
                className="shrink-0 w-28 text-left space-y-2 cursor-pointer group"
              >
                <AppImage
                  src={other.iconUrl}
                  alt={other.name}
                  className="w-28 h-28 rounded-2xl object-cover border border-white/10 group-hover:scale-[1.02] transition-transform"
                  fallbackLabel={other.name}
                />
                <div>
                  <p className="text-xs font-medium text-white truncate">{other.name}</p>
                  <p className="text-[11px] text-[#9AA0A6] tabular-nums">
                    {other.ratingAverage.toFixed(1)} ★
                  </p>
                </div>
              </button>
            ))}
          </section>
        )}

        {/* Similar apps horizontal strip (matches bottom screenshot!) */}
        {similarApps.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Similar apps</h2>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Browse all apps"
                  className="w-9 h-9 rounded-full bg-[#1E1F22] hover:bg-[#28292C] flex items-center justify-center text-[#E3E3E3] cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
              {similarApps.map((other) => (
                <button
                  key={other.slug}
                  type="button"
                  onClick={() => onSelectApp(other)}
                  className="shrink-0 w-24 sm:w-28 text-left space-y-2 cursor-pointer group"
                >
                  <AppImage
                    src={other.iconUrl}
                    alt={other.name}
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border border-white/10 group-hover:scale-[1.02] transition-transform"
                    fallbackLabel={other.name}
                  />
                  <div>
                    <p className="text-xs font-medium text-white line-clamp-2 leading-snug">
                      {other.name}
                    </p>
                    <p className="text-[11px] text-[#9AA0A6] tabular-nums mt-0.5">
                      {other.ratingAverage.toFixed(1)} ★
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Persistent Play Store Bottom Bar on Mobile */}
      <nav
        aria-label="Play Store sections"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[56px] bg-[#1E1F22]/95 backdrop-blur-md border-t border-white/10"
      >
        <div className="grid grid-cols-3 h-full items-center">
          {(
            [
              { id: 'apps', label: 'Apps', icon: LayoutGrid, active: true },
              { id: 'search', label: 'Search', icon: Search, active: false },
              { id: 'you', label: 'You', icon: User, active: false },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectBottomTab(tab.id)}
                className="flex flex-col items-center justify-center h-full gap-1 cursor-pointer"
              >
                <span
                  className={`px-4 py-0.5 rounded-full transition-colors ${
                    tab.active ? 'bg-[#004A77] text-[#C2E7FF]' : 'text-[#C4C7C5]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span
                  className={`text-[11px] font-medium leading-none ${
                    tab.active ? 'text-[#C2E7FF]' : 'text-[#C4C7C5]'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <ContentRatingModal
        app={showRatingModal ? app : null}
        platform="android"
        onClose={() => setShowRatingModal(false)}
      />
      <DataSafetyModal
        app={dataSafetyOpen ? app : null}
        selectedItem={selectedDataSafety}
        onOpenDeveloperSubdomain={onOpenDeveloperSubdomain}
        onClose={() => setDataSafetyOpen(false)}
      />
    </div>
  );
}
