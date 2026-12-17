import { useCallback, useEffect, useState } from 'react';
import { User } from 'lucide-react';
import type {
  AppListing,
  PlatformMode,
  PublicProfile,
  StoreContextInfo,
} from './types/app';
import { detectMobilePlatform } from './utils/platform';
import { TopBar } from './components/TopBar';
import { AppImage } from './components/AppImage';
import { AndroidPlayHome, type PlayTab } from './components/AndroidPlayHome';
import { AndroidStoreView } from './components/AndroidStoreView';
import { IosStoreView } from './components/IosStoreView';
import { AdminPanel } from './components/AdminPanel';
import { PublicProfileView } from './components/PublicProfileView';
import { AccountHub } from './components/AccountHub';
import {
  AndroidInstallModal,
  IosInstallModal,
  ScreenshotLightbox,
  ShareModal,
  VersionHistoryModal,
} from './components/Modals';

type AppRoute = 'store' | 'admin' | 'profile' | 'account';

const RESERVED_CLIENT_SLUGS = new Set([
  'admin',
  'admin.php',
  'api',
  'app',
  'apps',
  'assets',
  'account',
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

type ParsedLocation =
  | { kind: 'admin' }
  | { kind: 'account' }
  | { kind: 'dev'; subdomain: string }
  | { kind: 'user'; slug: string }
  | { kind: 'app'; slug: string }
  | { kind: 'home' };

function sanitizeClientSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

function parseBrowserLocation(): ParsedLocation {
  if (typeof window === 'undefined') return { kind: 'home' };
  const path = window.location.pathname;
  const lower = path.toLowerCase();
  const params = new URLSearchParams(window.location.search);

  if (lower === '/admin' || lower === '/admin.php') {
    return { kind: 'admin' };
  }
  if (lower === '/account') {
    return { kind: 'account' };
  }

  const devMatch = lower.match(/^\/d\/([a-z0-9-]+)\/?$/i);
  if (devMatch) {
    return { kind: 'dev', subdomain: sanitizeClientSlug(devMatch[1]) };
  }
  const queryDev = params.get('dev');
  if (queryDev) {
    const clean = sanitizeClientSlug(queryDev);
    if (clean) return { kind: 'dev', subdomain: clean };
  }

  const userMatch = lower.match(/^\/u\/([a-z0-9-]+)\/?$/i);
  if (userMatch) {
    return { kind: 'user', slug: sanitizeClientSlug(userMatch[1]) };
  }

  const appMatch = lower.match(/^\/app\/([a-z0-9-]+)\/?$/i);
  if (appMatch) {
    return { kind: 'app', slug: sanitizeClientSlug(appMatch[1]) };
  }

  const queryApp = params.get('app');
  if (queryApp) {
    return { kind: 'app', slug: sanitizeClientSlug(queryApp) };
  }

  const rootSlugMatch = lower.match(/^\/([a-z0-9-]+)\/?$/i);
  if (rootSlugMatch) {
    const candidate = sanitizeClientSlug(rootSlugMatch[1]);
    if (candidate && !RESERVED_CLIENT_SLUGS.has(candidate)) {
      return { kind: 'user', slug: candidate };
    }
  }

  return { kind: 'home' };
}

export default function App() {
  const [detected] = useState(() => detectMobilePlatform());
  const [platform, setPlatform] = useState<PlatformMode>(detected.platform);
  const [initialLoc] = useState<ParsedLocation>(() => parseBrowserLocation());

  const [route, setRoute] = useState<AppRoute>(() => {
    if (initialLoc.kind === 'admin') return 'admin';
    if (initialLoc.kind === 'account') return 'account';
    if (initialLoc.kind === 'dev' || initialLoc.kind === 'user') return 'profile';
    return 'store';
  });

  const [apps, setApps] = useState<AppListing[]>([]);
  const [activeSlug, setActiveSlug] = useState<string | null>(() =>
    initialLoc.kind === 'app' ? initialLoc.slug : null
  );
  const [androidView, setAndroidView] = useState<'browse' | 'detail'>(() =>
    initialLoc.kind === 'app' ? 'detail' : 'browse'
  );
  const [playTab, setPlayTab] = useState<PlayTab>('apps');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Store subdomain context + user/developer accounts (in-memory only, never localStorage)
  const [storeContext, setStoreContext] = useState<StoreContextInfo>({
    mainOrigin: typeof window !== 'undefined' ? window.location.origin : '',
    primaryDomain: 'yourdomain.com',
    activeDeveloper: null,
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [accountToken, setAccountToken] = useState<string | null>(null);
  const [accountProfile, setAccountProfile] = useState<PublicProfile | null>(null);

  // Public Profile / Subdomain Storefront state
  const [profileView, setProfileView] = useState<{
    profile: PublicProfile;
    apps: AppListing[];
  } | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Modal states
  const [androidInstallApp, setAndroidInstallApp] = useState<AppListing | null>(null);
  const [iosInstallApp, setIosInstallApp] = useState<AppListing | null>(null);
  const [historyApp, setHistoryApp] = useState<AppListing | null>(null);
  const [shareApp, setShareApp] = useState<AppListing | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const loadApps = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/apps');
      if (!res.ok) throw new Error('Unable to load hosted apps');
      const data = (await res.json()) as { apps: AppListing[] };
      const list = data.apps || [];
      setApps(list);
      setActiveSlug((prev) => {
        if (prev && list.some((a) => a.slug === prev)) return prev;
        return list[0]?.slug || null;
      });
    } catch {
      setLoadError('Unable to reach the app catalog server.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPublicUserSlug = useCallback(async (slug: string) => {
    setRoute('profile');
    setProfileLoading(true);
    setProfileError('');
    try {
      const res = await fetch(`/api/profiles/user/${encodeURIComponent(slug)}`);
      const data = await res.json();
      if (!res.ok) {
        setProfileView(null);
        setProfileError(data.error || `No profile found at /${slug}`);
        return;
      }
      setProfileView({ profile: data.profile, apps: data.savedApps || [] });
    } catch {
      setProfileView(null);
      setProfileError('Unable to load user profile.');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const loadPublicDeveloperSubdomain = useCallback(async (subdomain: string) => {
    setRoute('profile');
    setProfileLoading(true);
    setProfileError('');
    try {
      const res = await fetch(`/api/profiles/developer/${encodeURIComponent(subdomain)}`);
      const data = await res.json();
      if (!res.ok) {
        setProfileView(null);
        setProfileError(data.error || `Developer subdomain "${subdomain}" not found.`);
        return;
      }
      setProfileView({ profile: data.profile, apps: data.apps || [] });
    } catch {
      setProfileView(null);
      setProfileError('Unable to load developer subdomain storefront.');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApps();

    fetch('/api/context')
      .then((r) => r.json())
      .then((ctx: StoreContextInfo) => {
        setStoreContext(ctx);
        if (initialLoc.kind === 'home' && ctx.activeDeveloper?.subdomain) {
          loadPublicDeveloperSubdomain(ctx.activeDeveloper.subdomain);
        }
      })
      .catch(() => {});

    if (initialLoc.kind === 'user') {
      loadPublicUserSlug(initialLoc.slug);
    } else if (initialLoc.kind === 'dev') {
      loadPublicDeveloperSubdomain(initialLoc.subdomain);
    }
  }, [initialLoc, loadApps, loadPublicDeveloperSubdomain, loadPublicUserSlug]);

  function openHomeStore() {
    setRoute('store');
    setProfileView(null);
    setProfileError('');
    setAndroidView('browse');
    setPlayTab('apps');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
  }

  function navigateTo(nextRoute: 'store' | 'admin', slugOverride?: string) {
    setRoute(nextRoute);
    setProfileError('');
    if (typeof window === 'undefined') return;
    if (nextRoute === 'admin') {
      window.history.pushState({}, '', '/admin.php');
    } else {
      const targetSlug = slugOverride ?? activeSlug;
      const targetUrl = targetSlug ? `/?app=${encodeURIComponent(targetSlug)}` : '/';
      window.history.pushState({}, '', targetUrl);
    }
  }

  function openAndroidDetail(app: AppListing) {
    setRoute('store');
    setActiveSlug(app.slug);
    setAndroidView('detail');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/?app=${encodeURIComponent(app.slug)}`);
    }
  }

  function openAppFromAnyView(app: AppListing) {
    setRoute('store');
    setActiveSlug(app.slug);
    setAndroidView('detail');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/?app=${encodeURIComponent(app.slug)}`);
    }
  }

  function backToPlayBrowse() {
    setRoute('store');
    setAndroidView('browse');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
  }

  function selectIosApp(slug: string) {
    setRoute('store');
    setActiveSlug(slug);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/?app=${encodeURIComponent(slug)}`);
    }
  }

  function openUserSlug(slug: string) {
    const clean = sanitizeClientSlug(slug);
    if (!clean) return;
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/${encodeURIComponent(clean)}`);
    }
    loadPublicUserSlug(clean);
  }

  function openDeveloperSubdomain(subdomain: string) {
    const clean = sanitizeClientSlug(subdomain);
    if (!clean) return;
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/d/${encodeURIComponent(clean)}`);
    }
    loadPublicDeveloperSubdomain(clean);
  }

  function openAccountsPage() {
    if (platform === 'android') {
      setRoute('store');
      setAndroidView('browse');
      setPlayTab('you');
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', '/');
      }
    } else {
      setRoute('account');
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', '/account');
      }
    }
  }

  useEffect(() => {
    const onPopState = () => {
      const loc = parseBrowserLocation();
      if (loc.kind === 'admin') {
        setRoute('admin');
      } else if (loc.kind === 'account') {
        setRoute('account');
      } else if (loc.kind === 'user') {
        loadPublicUserSlug(loc.slug);
      } else if (loc.kind === 'dev') {
        loadPublicDeveloperSubdomain(loc.subdomain);
      } else if (loc.kind === 'app') {
        setRoute('store');
        setActiveSlug(loc.slug);
        setAndroidView('detail');
      } else {
        setRoute('store');
        setAndroidView('browse');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loadPublicDeveloperSubdomain, loadPublicUserSlug]);

  const activeApp = apps.find((a) => a.slug === activeSlug) || apps[0] || null;
  const isPlayDark = route !== 'admin' && platform === 'android';

  function handleAndroidInstall(app: AppListing) {
    const bridge = (
      window as unknown as {
        AppDropAndroid?: {
          installApk?: (url: string, slug: string, versionCode: number) => void;
        };
      }
    ).AppDropAndroid;

    if (bridge?.installApk && app.apkDownloadUrl) {
      bridge.installApk(app.apkDownloadUrl, app.slug, app.versionCode);
      return;
    }

    if (app.apkDownloadUrl) {
      const link = document.createElement('a');
      link.href = app.apkDownloadUrl;
      link.setAttribute('download', `${app.slug}-${app.versionName}.apk`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    setAndroidInstallApp(app);
    setTimeout(() => {
      loadApps();
    }, 1000);
  }

  function handleIosInstall(app: AppListing) {
    setIosInstallApp(app);
  }

  async function handleToggleSave(appSlug: string) {
    if (!accountToken) {
      openAccountsPage();
      return;
    }
    try {
      const res = await fetch(`/api/accounts/me/saved/${encodeURIComponent(appSlug)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accountToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { saved: boolean; profile: PublicProfile };
      setAccountProfile(data.profile);
    } catch {
      // ignore
    }
  }

  async function handleAccountLogout() {
    if (accountToken) {
      fetch('/api/accounts/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accountToken}` },
      }).catch(() => {});
    }
    setAccountToken(null);
    setAccountProfile(null);
  }

  async function handleSubmitReviewForApp(
    slug: string,
    payload: {
      author: string;
      rating: number;
      title: string;
      body: string;
      deviceModel: string;
      platform: PlatformMode;
    }
  ) {
    const res = await fetch(`/api/apps/${encodeURIComponent(slug)}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to submit review');
    }
    setApps((prev) => prev.map((a) => (a.slug === data.app.slug ? data.app : a)));
  }

  async function handleSubmitReview(payload: {
    author: string;
    rating: number;
    title: string;
    body: string;
    deviceModel: string;
    platform: PlatformMode;
  }) {
    if (!activeApp) return;
    await handleSubmitReviewForApp(activeApp.slug, payload);
  }

  return (
    <div className={`min-h-screen flex flex-col ${isPlayDark ? 'bg-[#131314]' : 'bg-white'}`}>
      <TopBar
        platform={platform}
        onPlatformChange={(next) => {
          setPlatform(next);
          if (route === 'account' && next === 'android') {
            setRoute('store');
            setAndroidView('browse');
            setPlayTab('you');
          } else if (next === 'android' && route === 'store' && !activeSlug) {
            setAndroidView('browse');
          }
        }}
        route={route === 'admin' ? 'admin' : 'store'}
        onNavigate={(next) => {
          if (next === 'store') {
            openHomeStore();
          } else {
            navigateTo('admin');
          }
        }}
      />

      {route === 'admin' ? (
        <main className="flex-1">
          <AdminPanel
            authToken={adminToken}
            onAuthTokenChange={setAdminToken}
            onOpenAppInStore={(slug) => {
              setActiveSlug(slug);
              setAndroidView('detail');
              navigateTo('store', slug);
            }}
            onAppsMutated={loadApps}
          />
        </main>
      ) : route === 'account' ? (
        <main className="flex-1 bg-slate-50/70 py-8 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto space-y-5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={openHomeStore}
                className="text-sm font-medium text-[#007AFF] hover:underline cursor-pointer"
              >
                ← Back to App Store
              </button>
              <span className="text-xs text-slate-400">
                User Slug & Developer Subdomain Accounts
              </span>
            </div>
            <AccountHub
              accountToken={accountToken}
              accountProfile={accountProfile}
              catalogApps={apps}
              primaryDomain={storeContext.primaryDomain}
              isDark={false}
              onAuthSuccess={(token, profile) => {
                setAccountToken(token);
                setAccountProfile(profile);
              }}
              onProfileUpdated={setAccountProfile}
              onLogout={handleAccountLogout}
              onOpenUserSlug={openUserSlug}
              onOpenDeveloperSubdomain={openDeveloperSubdomain}
              onOpenApp={openAppFromAnyView}
              onInstallApk={handleAndroidInstall}
              onInstallIos={handleIosInstall}
              onAppsMutated={loadApps}
              onSubmitQuickReview={handleSubmitReviewForApp}
            />
          </div>
        </main>
      ) : route === 'profile' ? (
        <main className="flex-1">
          {profileLoading ? (
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-4 animate-pulse">
              <div className={`h-32 rounded-3xl ${isPlayDark ? 'bg-[#1E1F22]' : 'bg-slate-100'}`} />
              <div className={`h-44 rounded-2xl ${isPlayDark ? 'bg-[#1E1F22]' : 'bg-slate-100'}`} />
            </div>
          ) : profileError || !profileView ? (
            <div className={`min-h-[calc(100vh-52px)] flex items-center justify-center px-4 ${isPlayDark ? 'bg-[#131314] text-white' : 'bg-white text-slate-900'}`}>
              <div className="max-w-md text-center space-y-3">
                <h1 className="font-display text-xl font-bold">Profile Not Found</h1>
                <p className={`text-sm ${isPlayDark ? 'text-[#9AA0A6]' : 'text-slate-500'}`}>
                  {profileError || 'No user slug or developer subdomain matches this URL.'}
                </p>
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={openHomeStore}
                    className={`px-5 min-h-[42px] rounded-full text-sm font-semibold cursor-pointer ${
                      isPlayDark ? 'bg-[#A8C7FA] text-[#041E49]' : 'bg-slate-900 text-white'
                    }`}
                  >
                    Open Main Store
                  </button>
                  <button
                    type="button"
                    onClick={openAccountsPage}
                    className={`px-5 min-h-[42px] rounded-full border text-sm font-semibold cursor-pointer ${
                      isPlayDark ? 'border-white/15 text-white' : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    Claim Slug / Subdomain
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <PublicProfileView
              profile={profileView.profile}
              apps={profileView.apps}
              allApps={apps}
              primaryDomain={storeContext.primaryDomain}
              platform={platform}
              onBackHome={openHomeStore}
              onSelectApp={openAppFromAnyView}
              onInstallApk={handleAndroidInstall}
              onInstallIos={handleIosInstall}
              onOpenShare={setShareApp}
              onSubmitQuickReview={handleSubmitReviewForApp}
            />
          )}
        </main>
      ) : (
        <main className="flex-1">
          {/* App Switcher + Accounts Sub-Bar (shown in iOS mode) */}
          {platform === 'ios' && (
            <div className="border-b border-slate-100 bg-slate-50/70">
              <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {apps.map((item) => {
                    const selected = activeApp?.slug === item.slug;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => selectIosApp(item.slug)}
                        className={`inline-flex items-center gap-2 px-3 min-h-[38px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selected
                            ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                        }`}
                      >
                        <AppImage
                          src={item.iconUrl}
                          alt=""
                          className="w-5 h-5 rounded-md object-cover shrink-0"
                        />
                        <span>{item.name}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={openAccountsPage}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 hover:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[#007AFF]" />
                  <span>{accountProfile ? accountProfile.displayName : 'Accounts'}</span>
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-6 animate-pulse">
              <div className="flex items-center gap-5">
                <div className={`w-24 h-24 rounded-2xl ${isPlayDark ? 'bg-[#1E1F22]' : 'bg-slate-100'}`} />
                <div className="space-y-3 flex-1">
                  <div className={`h-6 w-48 rounded ${isPlayDark ? 'bg-[#1E1F22]' : 'bg-slate-100'}`} />
                  <div className={`h-4 w-32 rounded ${isPlayDark ? 'bg-[#1E1F22]' : 'bg-slate-100'}`} />
                </div>
              </div>
              <div className={`h-72 rounded-2xl ${isPlayDark ? 'bg-[#1E1F22]' : 'bg-slate-100'}`} />
            </div>
          ) : loadError ? (
            <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-3">
              <p className="text-sm text-red-500">{loadError}</p>
              <button
                type="button"
                onClick={loadApps}
                className="px-5 min-h-[42px] rounded-xl bg-slate-900 text-white text-sm font-medium cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : apps.length === 0 || !activeApp ? (
            <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-3">
              <h1 className={`font-display text-xl font-bold ${isPlayDark ? 'text-white' : 'text-slate-900'}`}>
                No Live Apps Yet
              </h1>
              <p className={`text-sm ${isPlayDark ? 'text-[#C4C7C5]' : 'text-slate-600'}`}>
                Open the Admin panel to upload your first Android APK or iOS IPA release.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className="px-5 min-h-[44px] rounded-xl bg-[#A8C7FA] text-[#041E49] text-sm font-semibold cursor-pointer"
              >
                Open Admin Panel
              </button>
            </div>
          ) : platform === 'android' ? (
            androidView === 'browse' ? (
              <AndroidPlayHome
                apps={apps}
                activeTab={playTab}
                onTabChange={setPlayTab}
                onSelectApp={openAndroidDetail}
                onInstallApk={handleAndroidInstall}
                onOpenShare={setShareApp}
                onSwitchToIos={() => setPlatform('ios')}
                onOpenAdmin={() => navigateTo('admin')}
                primaryDomain={storeContext.primaryDomain}
                accountToken={accountToken}
                accountProfile={accountProfile}
                onAuthSuccess={(token, profile) => {
                  setAccountToken(token);
                  setAccountProfile(profile);
                }}
                onProfileUpdated={setAccountProfile}
                onAccountLogout={handleAccountLogout}
                onOpenUserSlug={openUserSlug}
                onOpenDeveloperSubdomain={openDeveloperSubdomain}
                onAppsMutated={loadApps}
                onSubmitQuickReview={handleSubmitReviewForApp}
              />
            ) : (
              <AndroidStoreView
                app={activeApp}
                allApps={apps}
                isSaved={Boolean(accountProfile?.savedAppSlugs?.includes(activeApp.slug))}
                onToggleSave={handleToggleSave}
                onBack={backToPlayBrowse}
                onSelectApp={openAndroidDetail}
                onOpenDeveloperSubdomain={openDeveloperSubdomain}
                onInstallApk={handleAndroidInstall}
                onOpenShare={setShareApp}
                onOpenHistory={setHistoryApp}
                onSwitchToIos={() => setPlatform('ios')}
                onOpenScreenshot={setLightboxIndex}
                onSelectBottomTab={(tab) => {
                  setPlayTab(tab);
                  backToPlayBrowse();
                }}
                onSubmitReview={handleSubmitReview}
              />
            )
          ) : (
            <IosStoreView
              app={activeApp}
              isSaved={Boolean(accountProfile?.savedAppSlugs?.includes(activeApp.slug))}
              onToggleSave={handleToggleSave}
              onOpenDeveloperSubdomain={openDeveloperSubdomain}
              onInstallIos={handleIosInstall}
              onOpenShare={setShareApp}
              onOpenHistory={setHistoryApp}
              onOpenScreenshot={setLightboxIndex}
              onSubmitReview={handleSubmitReview}
            />
          )}
        </main>
      )}

      {!(isPlayDark && route === 'store' && androidView === 'browse') && (
        <footer
          className={`border-t py-5 px-4 sm:px-6 text-xs ${
            isPlayDark
              ? 'bg-[#131314] border-white/10 text-[#9AA0A6]'
              : 'bg-white border-slate-100 text-slate-500'
          }`}
        >
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>AppDrop Direct Mobile Distribution</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={openAccountsPage}
                className={`${isPlayDark ? 'hover:text-white' : 'hover:text-slate-900'} cursor-pointer`}
              >
                User & Developer Accounts
              </button>
              <button
                type="button"
                onClick={() => navigateTo(route === 'admin' ? 'store' : 'admin')}
                className={`${isPlayDark ? 'hover:text-white' : 'hover:text-slate-900'} cursor-pointer`}
              >
                {route === 'admin' ? 'Back to Storefront' : 'Admin Upload Console'}
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Interactive Modals */}
      <AndroidInstallModal
        app={androidInstallApp}
        onClose={() => setAndroidInstallApp(null)}
      />
      <IosInstallModal
        app={iosInstallApp}
        onClose={() => setIosInstallApp(null)}
      />
      <VersionHistoryModal
        app={historyApp}
        onClose={() => setHistoryApp(null)}
      />
      <ShareModal
        app={shareApp}
        onClose={() => setShareApp(null)}
      />
      <ScreenshotLightbox
        screenshots={activeApp?.screenshots || []}
        activeIndex={lightboxIndex}
        appName={activeApp?.name || ''}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}
