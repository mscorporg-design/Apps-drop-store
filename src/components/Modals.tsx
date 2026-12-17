import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudUpload,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileCode2,
  Lock,
  Mail,
  MessageCircle,
  PlusSquare,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { AppListing, DataSafetyItem, PlatformMode } from '../types/app';
import {
  formatReleaseDate,
  IARC_AGE_TIERS,
  normalizeIarcTier,
  resolveIosAgeRating,
} from '../utils/platform';
import { AppImage } from './AppImage';

interface AndroidInstallModalProps {
  app: AppListing | null;
  onClose: () => void;
}

export function AndroidInstallModal({ app, onClose }: AndroidInstallModalProps) {
  if (!app) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-install-title"
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <AppImage
              src={app.iconUrl}
              alt={`${app.name} icon`}
              className="w-12 h-12 rounded-xl object-cover border border-slate-100 shrink-0"
              fallbackLabel={app.name}
            />
            <div>
              <h2 id="android-install-title" className="font-display text-lg font-bold text-slate-900">
                Installing {app.name}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                Version {app.versionName} · {app.apkSizeMb ? `${app.apkSizeMb} MB APK` : 'Direct APK'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close installation guide"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed">
          <p className="font-semibold text-slate-800">Browser mein APK download kyun hota hai?</p>
          <p className="mt-1">
            Android security sandbox kisi bhi website (Chrome/Safari) ko bina system prompt ke seedha APK install ya update karne ki ijazat nahi deta. Sirf Google Play ya ek native Android Store Client (with <span className="font-mono">REQUEST_INSTALL_PACKAGES</span>) one-tap auto-install kar sakta hai.
          </p>
        </div>

        <ol className="mt-4 space-y-3.5">
          <li className="flex items-start gap-3.5">
            <span className="w-7 h-7 rounded-full bg-[#01875F] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
              1
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Download bar se Open tap karein</p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Browser notification ya phone ke{' '}
                <span className="font-medium text-slate-800">Files / Downloads</span> folder mein downloaded APK tap karein.
              </p>
            </div>
          </li>
          <li className="flex items-start gap-3.5">
            <span className="w-7 h-7 rounded-full bg-[#01875F] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
              2
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Allow “Install unknown apps” (ek dafa)</p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Prompt aane par <span className="font-medium text-slate-800">Settings</span> →{' '}
                <span className="font-medium text-slate-800">Allow from this source</span> on karein.
              </p>
            </div>
          </li>
          <li className="flex items-start gap-3.5">
            <span className="w-7 h-7 rounded-full bg-[#01875F] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
              3
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Install / Update par tap karein</p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Agar app pehle se install ho toh Android khud usay naye version (v{app.versionName}) par update kar dega.
              </p>
            </div>
          </li>
        </ol>

        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {app.apkDownloadUrl && (
              <a
                href={app.apkDownloadUrl}
                download
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-full bg-[#01875F] hover:bg-[#016d4c] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download APK Again</span>
              </a>
            )}
            {app.pwaUrl && (
              <a
                href={app.pwaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Instant Web App</span>
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center px-5 min-h-[42px] rounded-full border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

interface IosInstallModalProps {
  app: AppListing | null;
  onClose: () => void;
}

export function IosInstallModal({ app, onClose }: IosInstallModalProps) {
  const [showManifest, setShowManifest] = useState(false);
  const [manifestXml, setManifestXml] = useState('');
  const [loadingManifest, setLoadingManifest] = useState(false);

  useEffect(() => {
    setShowManifest(false);
    setManifestXml('');
  }, [app?.slug]);

  if (!app) return null;

  const hasIpa = Boolean(app.ipaFileName && app.itmsServicesUrl);

  async function toggleManifestPreview() {
    if (!app?.manifestUrl) return;
    if (showManifest) {
      setShowManifest(false);
      return;
    }
    setShowManifest(true);
    if (!manifestXml) {
      setLoadingManifest(true);
      try {
        const res = await fetch(`/manifest.php?app=${encodeURIComponent(app.slug)}`);
        const text = await res.text();
        setManifestXml(text);
      } catch {
        setManifestXml('Unable to load manifest.plist preview.');
      } finally {
        setLoadingManifest(false);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <AppImage
              src={app.iconUrl}
              alt={`${app.name} icon`}
              className="w-12 h-12 rounded-[22.5%] object-cover border border-black/10 shrink-0"
              fallbackLabel={app.name}
            />
            <div>
              <h2 id="ios-install-title" className="font-display text-lg font-bold text-slate-900">
                {hasIpa ? `Install ${app.name} on iOS` : `Get ${app.name} on iOS`}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                Version {app.versionName} · {app.ipaSizeMb ? `${app.ipaSizeMb} MB IPA` : 'TestFlight / Web App'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close iOS install sheet"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {hasIpa ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Over-the-Air installation uses Apple’s <span className="font-mono text-xs text-slate-800">itms-services</span> protocol over HTTPS. Open this page in Safari on your iPhone or iPad and tap the install prompt.
            </p>

            <ol className="space-y-3 text-sm">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#007AFF] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  1
                </span>
                <p className="text-slate-700 text-xs sm:text-sm">
                  Tap <span className="font-semibold text-slate-900">Install</span> when iOS asks if you want to install {app.name}.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#007AFF] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  2
                </span>
                <p className="text-slate-700 text-xs sm:text-sm">
                  Watch progress directly on your Home Screen.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#007AFF] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  3
                </span>
                <p className="text-slate-700 text-xs sm:text-sm">
                  For Enterprise-signed builds, trust the developer profile under{' '}
                  <span className="font-medium text-slate-900">Settings · General · VPN & Device Management</span>.
                </p>
              </li>
            </ol>

            <div className="flex flex-col gap-2.5 pt-2">
              <a
                href={app.itmsServicesUrl}
                className="inline-flex items-center justify-center gap-2 w-full min-h-[46px] rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-semibold transition-colors"
              >
                <Smartphone className="w-4 h-4" />
                <span>Launch iOS OTA Install</span>
              </a>

              <button
                type="button"
                onClick={toggleManifestPreview}
                className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
              >
                <FileCode2 className="w-4 h-4" />
                <span>{showManifest ? 'Hide manifest.plist XML' : 'Inspect generated manifest.plist'}</span>
              </button>
            </div>

            {showManifest && (
              <pre className="p-3 bg-slate-950 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto leading-relaxed">
                {loadingManifest ? 'Loading XML...' : manifestXml}
              </pre>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <ShieldAlert className="w-5 h-5 text-[#007AFF] shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                No Ad-Hoc or Enterprise <span className="font-mono">.ipa</span> package is attached for this release. Use TestFlight or install the Progressive Web App directly to your iOS Home Screen.
              </p>
            </div>
          </div>
        )}

        {(app.testFlightUrl || app.pwaUrl || !hasIpa) && (
          <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
            {app.testFlightUrl && (
              <a
                href={app.testFlightUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open in Apple TestFlight</span>
              </a>
            )}

            <div className="p-3.5 rounded-xl bg-[#F2F2F7] text-slate-700 text-xs leading-relaxed">
              <div className="flex items-center gap-2 font-semibold text-slate-900 mb-1">
                <PlusSquare className="w-4 h-4 text-[#007AFF]" />
                <span>Add to Home Screen (Safari PWA)</span>
              </div>
              <p>
                Tap Safari’s <span className="font-semibold">Share</span> icon at the bottom of your screen, then choose{' '}
                <span className="font-semibold">Add to Home Screen</span> for full-screen app access without a signed IPA.
              </p>
              {app.pwaUrl && (
                <a
                  href={app.pwaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 mt-2 text-[#007AFF] font-semibold hover:underline"
                >
                  <span>Open Web App URL</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface VersionHistoryModalProps {
  app: AppListing | null;
  onClose: () => void;
}

export function VersionHistoryModal({ app, onClose }: VersionHistoryModalProps) {
  if (!app) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-history-title"
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-xl border border-slate-200 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 id="version-history-title" className="font-display text-lg font-bold text-slate-900">
            Version History
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {app.releaseHistory.map((rel) => (
            <div key={rel.id} className="py-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-sm text-slate-900 tabular-nums">
                  Version {rel.versionName}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {formatReleaseDate(rel.releaseDate)}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                {rel.notes}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>Build {rel.versionCode}</span>
                {rel.apkSizeMb && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Android {rel.apkSizeMb} MB</span>
                  </>
                )}
                {rel.ipaSizeMb && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>iOS {rel.ipaSizeMb} MB</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ShareModalProps {
  app: AppListing | null;
  onClose: () => void;
}

export function ShareModal({ app, onClose }: ShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl =
    app && typeof window !== 'undefined'
      ? `${window.location.origin}/?app=${encodeURIComponent(app.slug)}`
      : '';

  useEffect(() => {
    if (!shareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  if (!app) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Install ${app.name} (v${app.versionName}) on Android or iOS: ${shareUrl}`
  )}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-slate-700" />
            <h2 id="share-modal-title" className="font-display text-lg font-bold text-slate-900">
              Share {app.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center">
          <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${app.name} install page`}
                className="w-44 h-44 block"
              />
            ) : (
              <div className="w-44 h-44 bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-500">
                Generating QR...
              </div>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500 text-center">
            Scan with phone camera to auto-detect Android or iOS and install
          </p>
        </div>

        <div className="mt-5 flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Direct install URL"
            className="flex-1 bg-transparent text-xs font-mono text-slate-700 px-2 focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>

        <div className="mt-3">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full min-h-[46px] rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] text-slate-950 text-sm font-semibold transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Share on WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}

interface ScreenshotLightboxProps {
  screenshots: string[];
  activeIndex: number | null;
  appName: string;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}

export function ScreenshotLightbox({
  screenshots,
  activeIndex,
  appName,
  onClose,
  onChangeIndex,
}: ScreenshotLightboxProps) {
  if (activeIndex === null || !screenshots[activeIndex]) return null;

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex < screenshots.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Screenshot preview"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close preview"
        className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      {hasPrev && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChangeIndex(activeIndex - 1);
          }}
          aria-label="Previous screenshot"
          className="absolute left-3 sm:left-6 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      <div className="max-h-[85vh] max-w-[90vw] sm:max-w-sm" onClick={(e) => e.stopPropagation()}>
        <AppImage
          src={screenshots[activeIndex]}
          alt={`${appName} screenshot ${activeIndex + 1}`}
          className="max-h-[82vh] w-auto rounded-2xl shadow-2xl object-contain mx-auto"
          fallbackLabel={`${appName} screenshot`}
        />
      </div>

      {hasNext && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChangeIndex(activeIndex + 1);
          }}
          aria-label="Next screenshot"
          className="absolute right-3 sm:right-6 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}
    </div>
  );
}

interface ContentRatingModalProps {
  app: AppListing | null;
  platform: PlatformMode;
  onClose: () => void;
}

export function ContentRatingModal({ app, platform, onClose }: ContentRatingModalProps) {
  const [showLearnMore, setShowLearnMore] = useState(false);

  useEffect(() => {
    setShowLearnMore(false);
  }, [app?.slug, platform]);

  if (!app) return null;

  const tier = normalizeIarcTier(app.contentRating);
  const preset = IARC_AGE_TIERS[tier];
  const isIos = platform === 'ios';
  const code = isIos ? resolveIosAgeRating(app.contentRating, app.iosAgeRating) : tier;
  const title = isIos ? `Age ${code}` : preset.title;
  const descriptors = app.contentDescriptors?.trim() || preset.descriptors;
  const interactive = app.interactiveElements?.trim() || preset.interactive;
  const adsNote = app.containsAds ? 'Contains ads' : 'No ads';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="content-rating-modal-title"
    >
      <div
        className={`w-full max-w-[340px] rounded-3xl p-6 shadow-2xl ${
          isIos
            ? 'bg-white text-slate-900 border border-slate-200'
            : 'bg-[#1E1F20] text-[#E3E3E3] border border-white/10'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3.5 mb-4">
          <div className="w-10 bg-white text-[#111111] border-2 border-[#111111] text-center font-black leading-none shrink-0">
            <span className="block bg-[#111111] text-white text-[7px] tracking-wider py-0.5 uppercase">
              {isIos ? 'AGE' : 'IARC'}
            </span>
            <span className="block text-[15px] py-1.5 tabular-nums">{code}</span>
          </div>
          <h3 id="content-rating-modal-title" className="font-display text-[19px] font-medium leading-tight">
            {title}
          </h3>
        </div>

        <div className={`space-y-3 text-sm leading-relaxed ${isIos ? 'text-slate-600' : 'text-[#C4C7C5]'}`}>
          <p>{descriptors}</p>
          <p>{interactive}</p>
        </div>

        {showLearnMore && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs leading-relaxed space-y-1 ${
              isIos ? 'bg-slate-50 text-slate-600 border border-slate-200' : 'bg-[#131314] text-[#9AA0A6] border border-white/10'
            }`}
          >
            <p>
              Content ratings are declared using IARC age tiers (3+, 7+, 12+, 16+, 18+). On iOS, 3+ displays as 4+.
            </p>
            <p>Advertising disclosure: {adsNote}</p>
          </div>
        )}

        <div className="flex items-center justify-end gap-5 mt-6">
          <button
            type="button"
            onClick={() => setShowLearnMore((v) => !v)}
            className={`text-sm font-medium py-1.5 px-1 cursor-pointer ${
              isIos ? 'text-[#007AFF] hover:underline' : 'text-[#A8C7FA] hover:underline'
            }`}
          >
            {showLearnMore ? 'Hide details' : 'Learn more'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`text-sm font-semibold py-1.5 px-2 cursor-pointer ${
              isIos ? 'text-[#007AFF]' : 'text-[#A8C7FA]'
            }`}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

interface DataSafetyModalProps {
  app: AppListing | null;
  selectedItem: DataSafetyItem | null;
  onOpenDeveloperSubdomain?: (subdomain: string) => void;
  onClose: () => void;
}

export function DataSafetyModal({
  app,
  selectedItem,
  onOpenDeveloperSubdomain,
  onClose,
}: DataSafetyModalProps) {
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [showSharingLearnMore, setShowSharingLearnMore] = useState(false);
  const [showDeletionLearnMore, setShowDeletionLearnMore] = useState(false);

  useEffect(() => {
    setExpandedRows({});
    setShowSharingLearnMore(false);
    setShowDeletionLearnMore(false);
  }, [app?.slug, selectedItem?.id]);

  if (!app) return null;

  const sharingItem = app.dataSafety.find((d) => d.category === 'privacy');
  const encryptionItem = app.dataSafety.find((d) => d.category === 'encryption');
  const deletionItem = app.dataSafety.find((d) => d.category === 'deletion');
  const customCollection = app.dataSafety.filter(
    (d) => d.category === 'privacy' && /collect/i.test(d.title)
  );

  const collectedRows =
    customCollection.length > 0
      ? customCollection.map((item) => ({
          id: item.id,
          icon: UserCheck,
          title: item.title,
          summary: item.detail,
          purpose: 'Declared by the developer for core app functionality and security.',
        }))
      : [
          {
            id: 'col-personal',
            icon: UserCheck,
            title: 'Personal info',
            summary: 'Name and account slug (optional)',
            purpose: 'Used for app functionality and developer profile identification when you sign in.',
          },
          {
            id: 'col-messages',
            icon: Mail,
            title: 'Messages',
            summary: 'In-app reviews and release notes feedback',
            purpose: 'Displayed publicly when you voluntarily submit an app review.',
          },
          {
            id: 'col-financial',
            icon: CreditCard,
            title: 'Financial info',
            summary: app.containsAds ? 'Ad-supported interactions' : 'Stored locally or encrypted in transit',
            purpose:
              app.interactiveElements && app.interactiveElements !== 'No In-App Purchases'
                ? 'Used for purchases or merchant ledger entries inside the app.'
                : 'No third-party payment sharing; records stay protected inside your workspace.',
          },
          {
            id: 'col-device',
            icon: Smartphone,
            title: 'Device or other IDs',
            summary: 'Package version and install platform detection',
            purpose: 'Used to serve the matching Android .apk or iOS .ipa / TestFlight build.',
          },
        ];

  function toggleRow(id: string) {
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131314] text-[#E3E3E3] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-safety-modal-title"
    >
      {/* Top Bar matching Play Store Data safety screen */}
      <header className="sticky top-0 z-10 h-14 bg-[#202124] border-b border-white/10 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to app details"
            className="min-w-[44px] min-h-[44px] -ml-2 rounded-full flex items-center justify-center text-[#E3E3E3] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 id="data-safety-modal-title" className="font-display text-base sm:text-lg font-medium text-white truncate">
              Data safety
            </h2>
            <p className="text-xs text-[#9AA0A6] truncate">
              {app.name} · {app.developer} · {app.containsAds ? 'Contains ads' : 'No ads'}
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-5 py-6 space-y-6 pb-16">
          {/* Section 1: No data shared with third parties */}
          <section
            className={`space-y-3 rounded-2xl transition-colors ${
              selectedItem?.category === 'privacy'
                ? 'ring-1 ring-[#A8C7FA]/50 p-4 bg-[#1E1F22]/70'
                : ''
            }`}
          >
            <div className="w-11 h-11 rounded-full bg-[#28292C] flex items-center justify-center text-[#E3E3E3]">
              <Share2 className="w-5 h-5" />
            </div>
            <h3 className="font-display text-xl font-medium text-white">
              {sharingItem?.title || 'No data shared with third parties'}
            </h3>
            <p className="text-sm text-[#C4C7C5] leading-relaxed">
              {sharingItem?.detail ||
                "The developer says this app doesn't share user data with other companies or organizations."}{' '}
              <button
                type="button"
                onClick={() => setShowSharingLearnMore((v) => !v)}
                className="underline text-[#E3E3E3] hover:text-[#A8C7FA] cursor-pointer"
              >
                Learn more
              </button>{' '}
              about how developers declare sharing.
            </p>
            {showSharingLearnMore && (
              <div className="p-3.5 rounded-xl bg-[#1E1F22] border border-white/10 text-xs text-[#9AA0A6] leading-relaxed">
                Developers declare whether personal, financial, or device information leaves the app for advertising or third-party analytics. Advertising status: {app.containsAds ? 'Contains ads' : 'No ads'}.
              </div>
            )}
          </section>

          <hr className="border-white/10" />

          {/* Section 2: Data collected (Expandable rows matching screenshot) */}
          <section className="space-y-4 rounded-2xl transition-colors">
            <div className="w-11 h-11 rounded-full bg-[#28292C] flex items-center justify-center text-[#E3E3E3]">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-medium text-white">Data collected</h3>
              <p className="text-sm text-[#9AA0A6] mt-0.5">Data this app may collect</p>
            </div>

            <div className="divide-y divide-white/8">
              {collectedRows.map((row) => {
                const Icon = row.icon;
                const open = Boolean(expandedRows[row.id]);
                return (
                  <div key={row.id} className="py-1">
                    <button
                      type="button"
                      onClick={() => toggleRow(row.id)}
                      aria-expanded={open}
                      className="w-full py-3 flex items-start justify-between gap-4 text-left hover:bg-white/[0.03] rounded-xl px-1.5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <Icon className="w-5 h-5 text-[#C4C7C5] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-sm sm:text-base font-medium text-[#E3E3E3]">
                            {row.title}
                          </p>
                          <p className="text-xs sm:text-sm text-[#9AA0A6] mt-0.5 leading-snug">
                            {row.summary}
                          </p>
                        </div>
                      </div>
                      <span className="text-[#9AA0A6] shrink-0 mt-1">
                        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </span>
                    </button>
                    {open && (
                      <div className="pl-11 pr-4 pb-3 text-xs text-[#C4C7C5] leading-relaxed">
                        {row.purpose}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <hr className="border-white/10" />

          {/* Section 3: Security practices */}
          <section
            className={`space-y-4 rounded-2xl transition-colors ${
              selectedItem?.category === 'encryption'
                ? 'ring-1 ring-[#A8C7FA]/50 p-4 bg-[#1E1F22]/70'
                : ''
            }`}
          >
            <div className="w-11 h-11 rounded-full bg-[#28292C] flex items-center justify-center text-[#E3E3E3]">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-display text-xl font-medium text-white">Security practices</h3>

            <div className="space-y-4">
              <div className="flex items-start gap-4">
                <Lock className="w-5 h-5 text-[#C4C7C5] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm sm:text-base font-medium text-white">
                    {encryptionItem?.title || 'Data is encrypted in transit'}
                  </p>
                  <p className="text-xs sm:text-sm text-[#9AA0A6] mt-0.5 leading-relaxed">
                    {encryptionItem?.detail || 'Your data is transferred over a secure connection'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <ShieldCheck className="w-5 h-5 text-[#C4C7C5] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm sm:text-base font-medium text-white">
                    Verified APK signature
                  </p>
                  <p className="text-xs sm:text-sm text-[#9AA0A6] mt-0.5 leading-relaxed">
                    Served directly over HTTPS with Android package MIME validation.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <hr className="border-white/10" />

          {/* Section 4: Data deletion */}
          <section
            className={`space-y-4 rounded-2xl transition-colors ${
              selectedItem?.category === 'deletion'
                ? 'ring-1 ring-[#A8C7FA]/50 p-4 bg-[#1E1F22]/70'
                : ''
            }`}
          >
            <div className="w-11 h-11 rounded-full bg-[#28292C] flex items-center justify-center text-[#E3E3E3]">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-xl font-medium text-white">Data deletion</h3>
              <p className="text-sm text-[#C4C7C5] leading-relaxed">
                Developers can provide ways for you to remove data collected by this app.{' '}
                <button
                  type="button"
                  onClick={() => setShowDeletionLearnMore((v) => !v)}
                  className="underline text-[#E3E3E3] hover:text-[#A8C7FA] cursor-pointer"
                >
                  Learn more
                </button>
              </p>
            </div>

            {showDeletionLearnMore && (
              <div className="p-3.5 rounded-xl bg-[#1E1F22] border border-white/10 text-xs text-[#9AA0A6] leading-relaxed">
                When you delete your app account or submit a removal request to {app.developer}, stored ledger or profile data is cleared according to the developer’s retention policy.
              </div>
            )}

            <div className="rounded-xl border border-white/20 p-4 sm:p-5 space-y-3 bg-[#1E1F22]/40">
              <p className="text-sm sm:text-base font-medium text-white">Delete app account</p>
              <p className="text-xs sm:text-sm text-[#C4C7C5] leading-relaxed">
                {deletionItem?.detail ||
                  'You can submit a request to the developer to delete your account and associated data for this app'}
              </p>
              {app.developerSlug && onOpenDeveloperSubdomain ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDeveloperSubdomain(app.developerSlug!);
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#A8C7FA] hover:underline cursor-pointer"
                >
                  <span>Go to developer&apos;s site</span>
                  <ExternalLink className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#A8C7FA] hover:underline cursor-pointer"
                >
                  <span>Done</span>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

