import { useState, type FormEvent } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  PlusSquare,
  Share2,
  Star,
} from 'lucide-react';
import type { AppListing } from '../types/app';
import { formatReleaseDate, resolveIosAgeRating } from '../utils/platform';
import { AppImage } from './AppImage';
import { ContentRatingModal } from './Modals';

interface IosStoreViewProps {
  app: AppListing;
  isSaved?: boolean;
  onToggleSave?: (slug: string) => void;
  onOpenDeveloperSubdomain?: (subdomain: string) => void;
  onInstallIos: (app: AppListing) => void;
  onOpenShare: (app: AppListing) => void;
  onOpenHistory: (app: AppListing) => void;
  onOpenScreenshot: (index: number) => void;
  onSubmitReview: (payload: {
    author: string;
    rating: number;
    title: string;
    body: string;
    deviceModel: string;
    platform: 'ios';
  }) => Promise<void>;
}

export function IosStoreView({
  app,
  isSaved = false,
  onToggleSave,
  onOpenDeveloperSubdomain,
  onInstallIos,
  onOpenShare,
  onOpenHistory,
  onOpenScreenshot,
  onSubmitReview,
}: IosStoreViewProps) {
  const [expandedDesc, setExpandedDesc] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [showRatingModal, setShowRatingModal] = useState(false);

  const iosAge = resolveIosAgeRating(app.contentRating, app.iosAgeRating);
  const hasIpa = Boolean(app.ipaFileName && app.itmsServicesUrl);
  const totalRatings = Math.max(
    1,
    Object.values(app.ratingBreakdown).reduce((acc, val) => acc + val, 0)
  );

  async function handleReviewSubmit(e: FormEvent) {
    e.preventDefault();
    setReviewError('');
    if (!reviewAuthor.trim() || !reviewBody.trim()) {
      setReviewError('Please provide your name and review.');
      return;
    }
    setSubmittingReview(true);
    try {
      await onSubmitReview({
        author: reviewAuthor.trim(),
        rating: reviewRating,
        title: reviewTitle.trim(),
        body: reviewBody.trim(),
        deviceModel: 'iPhone',
        platform: 'ios',
      });
      setReviewAuthor('');
      setReviewTitle('');
      setReviewBody('');
      setReviewRating(5);
      setShowReviewForm(false);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to post review');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="bg-white text-slate-950">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        {/* App Store Hero */}
        <section className="flex items-start gap-4 sm:gap-6">
          <AppImage
            src={app.iconUrl}
            alt={`${app.name} iOS icon`}
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-[22.5%] object-cover border border-black/8 shadow-sm shrink-0"
            fallbackLabel={app.name}
          />

          <div className="flex-1 min-w-0 flex flex-col justify-between min-h-[96px] sm:min-h-[112px]">
            <div>
              <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-slate-950 text-balance">
                {app.name}
              </h1>
              <p className="mt-0.5 text-sm sm:text-base text-slate-500 line-clamp-2">
                {app.subtitle}
              </p>
              {app.developerSlug && onOpenDeveloperSubdomain ? (
                <button
                  type="button"
                  onClick={() => onOpenDeveloperSubdomain(app.developerSlug!)}
                  className="mt-1 text-xs font-medium text-[#007AFF] hover:underline cursor-pointer text-left"
                >
                  {app.developer}
                </button>
              ) : (
                <p className="mt-1 text-xs font-medium text-[#007AFF]">
                  {app.developer}
                </p>
              )}
              <p className="mt-0.5 text-[11px] text-slate-400">
                {app.containsAds ? 'Contains Ads' : 'No Ads (Ad-free)'}
              </p>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {hasIpa ? (
                  <a
                    href={app.itmsServicesUrl}
                    onClick={() => onInstallIos(app)}
                    className="inline-flex items-center justify-center min-w-[92px] px-6 h-10 rounded-full bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white text-sm font-bold tracking-wide transition-all whitespace-nowrap"
                  >
                    GET
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onInstallIos(app)}
                    className="inline-flex items-center justify-center min-w-[92px] px-6 h-10 rounded-full bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white text-sm font-bold tracking-wide transition-all whitespace-nowrap cursor-pointer"
                  >
                    GET
                  </button>
                )}

                {!hasIpa && app.testFlightUrl && (
                  <a
                    href={app.testFlightUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 h-10 rounded-full bg-[#F2F2F7] hover:bg-slate-200 text-[#007AFF] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>TestFlight</span>
                  </a>
                )}

                {!hasIpa && !app.testFlightUrl && (
                  <button
                    type="button"
                    onClick={() => onInstallIos(app)}
                    className="inline-flex items-center gap-1.5 px-4 h-10 rounded-full bg-[#F2F2F7] hover:bg-slate-200 text-[#007AFF] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <PlusSquare className="w-3.5 h-3.5" />
                    <span>Add to Home Screen</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                {onToggleSave && (
                  <button
                    type="button"
                    onClick={() => onToggleSave(app.slug)}
                    aria-label={isSaved ? 'Remove from saved profile' : 'Save to profile'}
                    className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isSaved ? 'bg-blue-50 text-[#007AFF]' : 'text-[#007AFF] hover:bg-blue-50'
                    }`}
                  >
                    <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenShare(app)}
                  aria-label={`Share ${app.name}`}
                  className="min-w-[44px] min-h-[44px] rounded-full text-[#007AFF] hover:bg-blue-50 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Share2 className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Compact Scrollable Info Bar */}
        <section
          aria-label="App Store summary metrics"
          className="flex items-stretch overflow-x-auto no-scrollbar py-3 border-y border-slate-200/80 divide-x divide-slate-200/80"
        >
          <button
            type="button"
            onClick={() => setShowRatingModal(true)}
            className="pr-5 sm:pr-7 shrink-0 text-center min-w-[82px] hover:bg-slate-50 rounded-lg py-1 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-medium text-slate-400 tracking-wide">AGE</p>
            <p className="mt-0.5 text-lg font-bold text-slate-700 tabular-nums">{iosAge}</p>
            <p className="text-[11px] text-[#007AFF]">Years Old ⓘ</p>
          </button>

          <div className="px-5 sm:px-7 shrink-0 text-center min-w-[110px]">
            <p className="text-[11px] font-medium text-slate-400 tracking-wide">CATEGORY</p>
            <p className="mt-0.5 text-sm sm:text-base font-bold text-slate-700 pt-1">{app.category}</p>
            <p className="text-[11px] text-slate-400">App</p>
          </div>

          <div className="px-5 sm:px-7 shrink-0 text-center min-w-[130px]">
            <p className="text-[11px] font-medium text-slate-400 tracking-wide">DEVELOPER</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-700 pt-1 max-w-[150px] truncate">
              {app.developer}
            </p>
            <p className="text-[11px] text-slate-400">Publisher</p>
          </div>

          <div className="px-5 sm:px-7 shrink-0 text-center min-w-[96px]">
            <p className="text-[11px] font-medium text-slate-400 tracking-wide">LANGUAGE</p>
            <p className="mt-0.5 text-lg font-bold text-slate-700">
              {app.languages.split(',')[0]?.trim() || 'EN'}
            </p>
            <p className="text-[11px] text-slate-400">{app.languages}</p>
          </div>

          <div className="pl-5 sm:pl-7 shrink-0 text-center min-w-[96px]">
            <p className="text-[11px] font-medium text-slate-400 tracking-wide">SIZE</p>
            <p className="mt-0.5 text-lg font-bold text-slate-700 tabular-nums">
              {app.ipaSizeMb ? app.ipaSizeMb : app.apkSizeMb || '—'}
            </p>
            <p className="text-[11px] text-slate-400">MB</p>
          </div>
        </section>

        {/* Rounded Screenshot Gallery */}
        <section aria-label="iPhone screenshots">
          <h2 className="font-display text-lg font-bold text-slate-950 mb-3">Preview</h2>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2">
            {app.screenshots.map((shot, idx) => (
              <button
                key={`${shot}-${idx}`}
                type="button"
                onClick={() => onOpenScreenshot(idx)}
                className="snap-start shrink-0 rounded-[20px] overflow-hidden border border-black/10 shadow-sm hover:shadow-md transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] cursor-pointer bg-[#F2F2F7]"
              >
                <AppImage
                  src={shot}
                  alt={`${app.name} iOS screenshot ${idx + 1}`}
                  className="h-72 sm:h-84 w-auto object-contain block"
                  fallbackLabel={`Preview ${idx + 1}`}
                />
              </button>
            ))}
          </div>
        </section>

        {/* What's New with Version History Modal Trigger */}
        <section className="pt-4 border-t border-slate-200/80">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold text-slate-950">What’s New</h2>
            <button
              type="button"
              onClick={() => onOpenHistory(app)}
              className="min-h-[40px] px-2 text-sm font-medium text-[#007AFF] hover:underline cursor-pointer whitespace-nowrap"
            >
              Version History
            </button>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>Version {app.versionName}</span>
            <span>{formatReleaseDate(app.updatedAt)}</span>
          </div>
          <p className="mt-3 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
            {app.whatsNew}
          </p>
        </section>

        {/* Description & Information Key-Value List */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-8 lg:gap-12 pt-4 border-t border-slate-200/80 items-start">
          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-950">Description</h2>
              <button
                type="button"
                onClick={() => setExpandedDesc((v) => !v)}
                className="min-h-[40px] px-2 inline-flex items-center gap-1 text-sm font-medium text-[#007AFF] hover:underline cursor-pointer"
              >
                <span>{expandedDesc ? 'Less' : 'More'}</span>
                {expandedDesc ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-2.5 text-sm sm:text-[15px] text-slate-700 leading-relaxed whitespace-pre-line">
              {expandedDesc ? app.fullDescription : app.shortDescription}
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-slate-950 mb-2">Information</h2>
            <dl className="divide-y divide-slate-200/80 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Seller</dt>
                <dd className="text-slate-900 font-medium text-right">{app.developer}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Size</dt>
                <dd className="text-slate-900 font-medium tabular-nums">
                  {app.ipaSizeMb ? `${app.ipaSizeMb} MB` : 'TestFlight / Web'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Category</dt>
                <dd className="text-slate-900 font-medium">{app.category}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Compatibility</dt>
                <dd className="text-slate-900 font-medium text-right">{app.iosCompatibility}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Languages</dt>
                <dd className="text-slate-900 font-medium text-right">{app.languages}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Age Rating</dt>
                <dd className="text-slate-900 font-medium tabular-nums">
                  <button
                    type="button"
                    onClick={() => setShowRatingModal(true)}
                    className="text-[#007AFF] hover:underline cursor-pointer"
                  >
                    {iosAge} ({app.contentDescriptors || 'View details'})
                  </button>
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Bundle ID</dt>
                <dd className="text-slate-900 font-mono text-xs text-right break-all">{app.bundleId}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Advertising</dt>
                <dd className="text-slate-900 font-medium text-right">
                  {app.containsAds ? 'Contains Ads' : 'No Ads (Ad-free)'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Distribution</dt>
                <dd className="text-slate-900 font-medium text-right">
                  {hasIpa ? 'OTA HTTPS manifest.plist' : app.testFlightUrl ? 'Apple TestFlight' : 'Safari PWA'}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Ratings & Reviews */}
        <section className="pt-4 border-t border-slate-200/80 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold text-slate-950">Ratings & Reviews</h2>
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="min-h-[40px] px-3 text-sm font-medium text-[#007AFF] hover:underline cursor-pointer whitespace-nowrap"
            >
              {showReviewForm ? 'Cancel' : 'Write a Review'}
            </button>
          </div>

          {showReviewForm && (
            <form
              onSubmit={handleReviewSubmit}
              className="p-4 rounded-2xl bg-[#F2F2F7] space-y-3 max-w-xl"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Your name"
                  value={reviewAuthor}
                  onChange={(e) => setReviewAuthor(e.target.value)}
                  className="w-full px-3 min-h-[42px] rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                  required
                />
                <input
                  type="text"
                  placeholder="Title (optional)"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  className="w-full px-3 min-h-[42px] rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-600 mr-1">Tap to rate:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    aria-label={`Rate ${n} stars`}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-white cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        n <= reviewRating ? 'fill-[#FF9500] text-[#FF9500]' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                placeholder="Write your iOS experience..."
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
                className="w-full p-3 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                required
              />
              {reviewError && <p className="text-xs text-red-600">{reviewError}</p>}
              <button
                type="submit"
                disabled={submittingReview}
                className="px-6 min-h-[42px] rounded-full bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-6 items-center">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-5xl font-bold tracking-tight text-slate-950 tabular-nums">
                {app.ratingAverage.toFixed(1)}
              </span>
              <span className="text-sm font-semibold text-slate-500">out of 5</span>
            </div>

            <div className="max-w-sm space-y-1">
              {(['5', '4', '3', '2', '1'] as const).map((star) => {
                const pct = Math.round(((app.ratingBreakdown[star] || 0) / totalRatings) * 100);
                return (
                  <div key={star} className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                    <span className="w-3 text-right">{star}★</span>
                    <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="text-xs text-slate-400 text-right tabular-nums pt-1">
                {app.ratingCount.toLocaleString()} Ratings
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {app.reviews.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No ratings yet.</p>
            ) : (
              app.reviews.map((rev) => (
                <article key={rev.id} className="p-4 rounded-2xl bg-[#F2F2F7] space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-950 truncate">
                      {rev.title || `${rev.author} on ${rev.platform === 'ios' ? 'iOS' : 'Mobile'}`}
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums shrink-0">
                      {formatReleaseDate(rev.date)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= rev.rating ? 'fill-[#FF9500] text-[#FF9500]' : 'text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-slate-500 truncate">{rev.author}</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{rev.body}</p>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
      <ContentRatingModal
        app={showRatingModal ? app : null}
        platform="ios"
        onClose={() => setShowRatingModal(false)}
      />
    </div>
  );
}
