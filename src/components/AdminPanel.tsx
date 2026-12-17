import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Code2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Lock,
  LogOut,
  Plus,
  Server,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AdminAuthStatus, AppListing } from '../types/app';
import {
  formatDownloads,
  formatReleaseDate,
  IARC_AGE_TIERS,
  normalizeIarcTier,
} from '../utils/platform';
import { AppImage } from './AppImage';

interface AdminPanelProps {
  authToken: string | null;
  onAuthTokenChange: (token: string | null) => void;
  onOpenAppInStore: (slug: string) => void;
  onAppsMutated: () => void;
}

type AdminTab = 'apps' | 'editor' | 'php';

interface FormState {
  slug: string;
  name: string;
  subtitle: string;
  developer: string;
  bundleId: string;
  versionName: string;
  versionCode: string;
  category: string;
  contentRating: string;
  iosAgeRating: string;
  contentDescriptors: string;
  interactiveElements: string;
  languages: string;
  shortDescription: string;
  fullDescription: string;
  whatsNew: string;
  status: 'live' | 'draft';
  containsAds: '' | 'yes' | 'no';
  testFlightUrl: string;
  pwaUrl: string;
  replaceScreenshots: boolean;
}

const EMPTY_FORM: FormState = {
  slug: '',
  name: '',
  subtitle: '',
  developer: '',
  bundleId: '',
  versionName: '1.0.0',
  versionCode: '1',
  category: 'Utilities',
  contentRating: '3+',
  iosAgeRating: '4+',
  contentDescriptors: 'Suitable for all age groups',
  interactiveElements: 'No In-App Purchases',
  languages: 'EN',
  shortDescription: '',
  fullDescription: '',
  whatsNew: 'Initial release',
  status: 'live',
  containsAds: '',
  testFlightUrl: '',
  pwaUrl: '',
  replaceScreenshots: false,
};

export function AdminPanel({
  authToken,
  onAuthTokenChange,
  onOpenAppInStore,
  onAppsMutated,
}: AdminPanelProps) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('apps');
  const [apps, setApps] = useState<AppListing[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [screenshotFiles, setScreenshotFiles] = useState<File[]>([]);
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [ipaFile, setIpaFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [manifestPreview, setManifestPreview] = useState<{ slug: string; xml: string } | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  async function refreshAuthStatus(tokenOverride?: string | null) {
    const activeToken = tokenOverride !== undefined ? tokenOverride : authToken;
    try {
      const res = await fetch('/api/admin/auth/status', {
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
      });
      const data = (await res.json()) as AdminAuthStatus;
      setAuthStatus(data);
      if (!data.authenticated && activeToken) {
        onAuthTokenChange(null);
      }
    } catch {
      setAuthStatus({ envConfigured: false, claimed: true, authenticated: false });
    }
  }

  async function fetchAdminApps(token: string) {
    setLoadingApps(true);
    try {
      const res = await fetch('/api/apps', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onAuthTokenChange(null);
        await refreshAuthStatus(null);
        return;
      }
      const data = (await res.json()) as { apps: AppListing[] };
      setApps(data.apps || []);
    } catch {
      setActionError('Failed to load hosted applications.');
    } finally {
      setLoadingApps(false);
    }
  }

  useEffect(() => {
    refreshAuthStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authToken) {
      fetchAdminApps(authToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  async function handleClaimSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (passwordInput.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not set admin password.');
        return;
      }
      setPasswordInput('');
      setConfirmPasswordInput('');
      onAuthTokenChange(data.token);
      await refreshAuthStatus(data.token);
    } catch {
      setAuthError('Network error while setting up admin account.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid password.');
        return;
      }
      setPasswordInput('');
      onAuthTokenChange(data.token);
      await refreshAuthStatus(data.token);
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    if (authToken) {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    onAuthTokenChange(null);
    await refreshAuthStatus(null);
  }

  function startCreateNew() {
    setEditingSlug(null);
    setForm(EMPTY_FORM);
    setIconFile(null);
    setScreenshotFiles([]);
    setApkFile(null);
    setIpaFile(null);
    setActionError('');
    setActionMessage('');
    setTab('editor');
  }

  function startEditApp(item: AppListing) {
    setEditingSlug(item.slug);
    setForm({
      slug: item.slug,
      name: item.name,
      subtitle: item.subtitle,
      developer: item.developer,
      bundleId: item.bundleId,
      versionName: item.versionName,
      versionCode: String(item.versionCode),
      category: item.category,
      contentRating: normalizeIarcTier(item.contentRating),
      iosAgeRating: item.iosAgeRating,
      contentDescriptors:
        item.contentDescriptors || IARC_AGE_TIERS[normalizeIarcTier(item.contentRating)].descriptors,
      interactiveElements:
        item.interactiveElements || IARC_AGE_TIERS[normalizeIarcTier(item.contentRating)].interactive,
      languages: item.languages,
      shortDescription: item.shortDescription,
      fullDescription: item.fullDescription,
      whatsNew: item.whatsNew,
      status: item.status,
      containsAds: item.containsAds ? 'yes' : 'no',
      testFlightUrl: item.testFlightUrl || '',
      pwaUrl: item.pwaUrl || '',
      replaceScreenshots: false,
    });
    setIconFile(null);
    setScreenshotFiles([]);
    setApkFile(null);
    setIpaFile(null);
    setActionError('');
    setActionMessage('');
    setTab('editor');
  }

  async function handleSaveApp(e: FormEvent) {
    e.preventDefault();
    if (!authToken) return;
    setActionError('');
    setActionMessage('');
    if (!form.containsAds) {
      setActionError('Please specify whether this app contains ads or has no ads before publishing.');
      return;
    }
    setSaving(true);

    try {
      const fd = new FormData();
      fd.append('slug', form.slug);
      fd.append('name', form.name);
      fd.append('subtitle', form.subtitle);
      fd.append('developer', form.developer);
      fd.append('bundleId', form.bundleId);
      fd.append('versionName', form.versionName);
      fd.append('versionCode', form.versionCode);
      fd.append('category', form.category);
      fd.append('contentRating', form.contentRating);
      fd.append('iosAgeRating', form.iosAgeRating);
      fd.append('contentDescriptors', form.contentDescriptors);
      fd.append('interactiveElements', form.interactiveElements);
      fd.append('languages', form.languages);
      fd.append('shortDescription', form.shortDescription);
      fd.append('fullDescription', form.fullDescription);
      fd.append('whatsNew', form.whatsNew);
      fd.append('status', form.status);
      fd.append('containsAds', form.containsAds === 'yes' ? 'true' : 'false');
      fd.append('testFlightUrl', form.testFlightUrl);
      fd.append('pwaUrl', form.pwaUrl);
      fd.append('replaceScreenshots', String(form.replaceScreenshots));

      if (iconFile) fd.append('icon', iconFile);
      for (const sc of screenshotFiles) {
        fd.append('screenshots', sc);
      }
      if (apkFile) fd.append('apkFile', apkFile);
      if (ipaFile) fd.append('ipaFile', ipaFile);

      const url = editingSlug
        ? `/api/admin/apps/${encodeURIComponent(editingSlug)}`
        : '/api/admin/apps';
      const method = editingSlug ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Failed to save release.');
        return;
      }

      setActionMessage(
        editingSlug
          ? `Updated ${data.app.name} (v${data.app.versionName}).`
          : `Published ${data.app.name} (v${data.app.versionName}).`
      );
      await fetchAdminApps(authToken);
      onAppsMutated();
      setTab('apps');
    } catch {
      setActionError('Upload failed. Check file sizes and extensions.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(item: AppListing) {
    if (!authToken) return;
    const nextStatus = item.status === 'live' ? 'draft' : 'live';
    const res = await fetch(`/api/admin/apps/${encodeURIComponent(item.slug)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await fetchAdminApps(authToken);
      onAppsMutated();
    }
  }

  async function deleteRelease(slug: string, releaseId: string) {
    if (!authToken) return;
    const res = await fetch(
      `/api/admin/apps/${encodeURIComponent(slug)}/releases/${encodeURIComponent(releaseId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      }
    );
    if (res.ok) {
      await fetchAdminApps(authToken);
      onAppsMutated();
      setActionMessage('Old build removed from release history.');
    }
  }

  async function deleteApp(slug: string) {
    if (!authToken) return;
    const res = await fetch(`/api/admin/apps/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      await fetchAdminApps(authToken);
      onAppsMutated();
      setActionMessage('App removed from storefront.');
    }
  }

  async function loadManifestPreview(slug: string) {
    if (manifestPreview?.slug === slug) {
      setManifestPreview(null);
      return;
    }
    const res = await fetch(`/manifest.php?app=${encodeURIComponent(slug)}`);
    const xml = await res.text();
    setManifestPreview({ slug, xml });
  }

  async function downloadPhpBundle() {
    if (!authToken) return;
    setDownloadingZip(true);
    try {
      const res = await fetch('/api/admin/php-bundle.zip', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'appdrop-php-shared-hosting.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setActionError('Unable to generate PHP shared hosting bundle.');
    } finally {
      setDownloadingZip(false);
    }
  }

  // Unauthenticated View
  if (!authToken || !authStatus?.authenticated) {
    const needsFirstRunClaim = authStatus && !authStatus.envConfigured && !authStatus.claimed;

    return (
      <div className="min-h-[calc(100vh-56px)] bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-5">
            <Lock className="w-5 h-5" />
          </div>

          {needsFirstRunClaim ? (
            <>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Set Up Admin Password
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Create the administrator password for <span className="font-mono text-xs">/admin.php</span> to upload APK/IPA builds and manage storefront listings.
              </p>

              <form onSubmit={handleClaimSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Admin Password
                  </label>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    minLength={6}
                    required
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 min-h-[44px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    minLength={6}
                    required
                    placeholder="Re-enter password"
                    className="w-full px-3.5 min-h-[44px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                {authError && <p className="text-xs text-red-600">{authError}</p>}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {authBusy ? 'Saving...' : 'Claim Admin Access'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Admin Upload Panel
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                Sign in to upload Android APK / iOS IPA releases and manage manifest.plist builds.
              </p>

              <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Admin Password
                  </label>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    required
                    placeholder="Enter admin password"
                    className="w-full px-3.5 min-h-[44px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                {authError && <p className="text-xs text-red-600">{authError}</p>}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {authBusy ? 'Verifying...' : 'Sign In'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-56px)] bg-slate-50 text-slate-900 py-6 sm:py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Admin Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Release Console
            </h1>
            <p className="text-sm text-slate-600">
              Manage APK/IPA builds, OTA manifest.plist feeds, and shared PHP hosting exports.
            </p>
          </div>
          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={startCreateNew}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New App</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTab('apps')}
            className={`px-4 min-h-[38px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'apps' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Apps & Builds ({apps.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('editor')}
            className={`px-4 min-h-[38px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'editor' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {editingSlug ? `Edit ${form.name || editingSlug}` : 'Upload Build'}
          </button>
          <button
            type="button"
            onClick={() => setTab('php')}
            className={`px-4 min-h-[38px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'php' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            PHP + MySQL Export
          </button>
        </div>

        {actionMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{actionMessage}</span>
          </div>
        )}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            {actionError}
          </div>
        )}

        {/* TAB 1: Apps & Release History */}
        {tab === 'apps' && (
          <div className="space-y-4">
            {loadingApps ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Loading applications...
              </div>
            ) : apps.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <p className="text-sm text-slate-600">No apps uploaded yet.</p>
                <button
                  type="button"
                  onClick={startCreateNew}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl bg-slate-900 text-white text-sm font-medium cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Upload your first app</span>
                </button>
              </div>
            ) : (
              apps.map((item) => (
                <div
                  key={item.slug}
                  className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <AppImage
                        src={item.iconUrl}
                        alt={item.name}
                        className="w-14 h-14 rounded-2xl object-cover border border-slate-100 shrink-0"
                        fallbackLabel={item.name}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg font-bold text-slate-900">
                            {item.name}
                          </h2>
                          <span
                            className={`text-xs font-semibold ${
                              item.status === 'live' ? 'text-[#01875F]' : 'text-amber-700'
                            }`}
                          >
                            {item.status === 'live' ? 'Live' : 'Draft'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {item.bundleId} · v{item.versionName} ({item.versionCode})
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span>{formatDownloads(item.downloads)} downloads</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.containsAds ? 'Contains ads' : 'No ads'}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Android APK: {item.apkSizeMb ? `${item.apkSizeMb} MB` : 'None'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            iOS IPA: {item.ipaSizeMb ? `${item.ipaSizeMb} MB` : item.testFlightUrl ? 'TestFlight' : 'None'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAppInStore(item.slug)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(item)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
                      >
                        {item.status === 'live' ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Set Draft</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Publish Live</span>
                          </>
                        )}
                      </button>
                      {item.ipaFileName && (
                        <button
                          type="button"
                          onClick={() => loadManifestPreview(item.slug)}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          <FileCode2 className="w-3.5 h-3.5" />
                          <span>manifest.plist</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEditApp(item)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Update</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteApp(item.slug)}
                        aria-label={`Delete ${item.name}`}
                        className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {manifestPreview?.slug === item.slug && (
                    <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                      {manifestPreview.xml}
                    </pre>
                  )}

                  {/* Release History Table */}
                  {item.releaseHistory.length > 0 && (
                    <div className="pt-3 border-t border-slate-100">
                      <p className="text-xs font-semibold text-slate-500 mb-2">
                        Release History
                      </p>
                      <div className="divide-y divide-slate-100">
                        {item.releaseHistory.map((rel) => (
                          <div
                            key={rel.id}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                              <span className="font-semibold text-slate-900 tabular-nums">
                                v{rel.versionName} (Build {rel.versionCode})
                              </span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="text-slate-500 tabular-nums">
                                {formatReleaseDate(rel.releaseDate)}
                              </span>
                              {rel.apkSizeMb && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300">·</span>
                                  <span className="text-slate-600 tabular-nums">
                                    APK {rel.apkSizeMb} MB
                                  </span>
                                </>
                              )}
                              {rel.ipaSizeMb && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300">·</span>
                                  <span className="text-slate-600 tabular-nums">
                                    IPA {rel.ipaSizeMb} MB
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3">
                              <span className="text-slate-500 truncate max-w-xs">{rel.notes}</span>
                              {item.releaseHistory.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => deleteRelease(item.slug, rel.id)}
                                  className="text-red-600 hover:underline font-medium shrink-0 cursor-pointer"
                                >
                                  Remove build
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: Create / Update Form */}
        {tab === 'editor' && (
          <form
            onSubmit={handleSaveApp}
            className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-6"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {editingSlug ? `Update ${form.name || editingSlug}` : 'Publish New App'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload .apk and .ipa binaries. File sizes in MB and HTTPS manifest.plist XML are generated automatically.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">App Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="FieldPulse"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  URL Slug {editingSlug ? '(locked)' : ''}
                </label>
                <input
                  type="text"
                  disabled={Boolean(editingSlug)}
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="fieldpulse (auto from name)"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm font-mono disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="Offline telemetry & inspection logs"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Developer Name *</label>
                <input
                  type="text"
                  required
                  value={form.developer}
                  onChange={(e) => setForm({ ...form, developer: e.target.value })}
                  placeholder="Northstar Grid Systems"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Package Name / Bundle ID *
                </label>
                <input
                  type="text"
                  required
                  value={form.bundleId}
                  onChange={(e) => setForm({ ...form, bundleId: e.target.value })}
                  placeholder="com.company.myapp"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Version Name *</label>
                  <input
                    type="text"
                    required
                    value={form.versionName}
                    onChange={(e) => setForm({ ...form, versionName: e.target.value })}
                    placeholder="1.8.0"
                    className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Version Code *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.versionCode}
                    onChange={(e) => setForm({ ...form, versionCode: e.target.value })}
                    className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="Productivity"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Age Rating (IARC)
                  </label>
                  <select
                    value={form.contentRating}
                    onChange={(e) => {
                      const nextTier = normalizeIarcTier(e.target.value);
                      const preset = IARC_AGE_TIERS[nextTier];
                      setForm({
                        ...form,
                        contentRating: nextTier,
                        iosAgeRating: preset.iosAge,
                        contentDescriptors: preset.descriptors,
                        interactiveElements: preset.interactive,
                      });
                    }}
                    className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="3+">3+ (iOS shows 4+)</option>
                    <option value="7+">7+</option>
                    <option value="12+">12+</option>
                    <option value="16+">16+</option>
                    <option value="18+">18+</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">iOS Age Badge</label>
                  <input
                    type="text"
                    value={form.iosAgeRating}
                    onChange={(e) => setForm({ ...form, iosAgeRating: e.target.value })}
                    placeholder="4+"
                    className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value === 'draft' ? 'draft' : 'live' })
                  }
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                >
                  <option value="live">Live (Visible in Storefront)</option>
                  <option value="draft">Draft (Hidden from Public)</option>
                </select>
              </div>
            </div>

            {/* IARC Content Descriptors & Interactive Elements */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Content Descriptors (Popup line 1)
                </label>
                <input
                  type="text"
                  value={form.contentDescriptors}
                  onChange={(e) => setForm({ ...form, contentDescriptors: e.target.value })}
                  placeholder="Suitable for all age groups"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interactive Elements (Popup line 2)
                </label>
                <input
                  type="text"
                  value={form.interactiveElements}
                  onChange={(e) => setForm({ ...form, interactiveElements: e.target.value })}
                  placeholder="Users Interact, In-App Purchases"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            {/* Required Ads Declaration */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Ads Declaration * <span className="font-normal text-slate-500">(Required before publishing)</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shown directly under the developer name on Android Play & App Store pages.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, containsAds: 'no' })}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    form.containsAds === 'no'
                      ? 'bg-emerald-50 border-[#01875F] text-slate-900 ring-1 ring-[#01875F]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold">No ads (Ad-free)</p>
                  <p className="text-xs text-slate-500 mt-0.5">This app does not show advertisements.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, containsAds: 'yes' })}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    form.containsAds === 'yes'
                      ? 'bg-amber-50 border-amber-600 text-slate-900 ring-1 ring-amber-600'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold">Contains ads</p>
                  <p className="text-xs text-slate-500 mt-0.5">This app displays banners, native, or video ads.</p>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  placeholder="One or two concise sentences shown above the fold."
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">What’s New Notes</label>
                <textarea
                  rows={2}
                  value={form.whatsNew}
                  onChange={(e) => setForm({ ...form, whatsNew: e.target.value })}
                  placeholder="Release changelog notes..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Description</label>
              <textarea
                rows={4}
                value={form.fullDescription}
                onChange={(e) => setForm({ ...form, fullDescription: e.target.value })}
                placeholder="Detailed capabilities, release instructions, and supported workflows..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {/* File Uploads */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  App Icon (PNG / JPG / WEBP)
                </label>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) => setIconFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white file:text-xs file:font-medium cursor-pointer"
                />
                {iconFile && (
                  <p className="text-xs text-slate-500 tabular-nums">
                    Selected: {iconFile.name} ({(iconFile.size / 1024).toFixed(0)} KB)
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Screenshots (Multiple PNG / JPG / WEBP)
                </label>
                <input
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) => setScreenshotFiles(Array.from(e.target.files || []))}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white file:text-xs file:font-medium cursor-pointer"
                />
                {editingSlug && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 pt-1">
                    <input
                      type="checkbox"
                      checked={form.replaceScreenshots}
                      onChange={(e) => setForm({ ...form, replaceScreenshots: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    <span>Replace existing screenshots</span>
                  </label>
                )}
              </div>

              <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-2">
                <label className="block text-xs font-semibold text-slate-900">
                  Android Build (.apk)
                </label>
                <input
                  type="file"
                  accept=".apk"
                  onChange={(e) => setApkFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#01875F] file:text-white file:text-xs file:font-medium cursor-pointer"
                />
                {apkFile && (
                  <p className="text-xs text-[#01875F] font-medium tabular-nums">
                    Ready: {apkFile.name} ({(apkFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-2">
                <label className="block text-xs font-semibold text-slate-900">
                  Optional iOS Build (.ipa for OTA manifest.plist)
                </label>
                <input
                  type="file"
                  accept=".ipa"
                  onChange={(e) => setIpaFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#007AFF] file:text-white file:text-xs file:font-medium cursor-pointer"
                />
                {ipaFile && (
                  <p className="text-xs text-[#007AFF] font-medium tabular-nums">
                    Ready: {ipaFile.name} ({(ipaFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Optional TestFlight HTTPS URL
                </label>
                <input
                  type="url"
                  value={form.testFlightUrl}
                  onChange={(e) => setForm({ ...form, testFlightUrl: e.target.value })}
                  placeholder="https://testflight.apple.com/join/..."
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Optional PWA Web App URL
                </label>
                <input
                  type="url"
                  value={form.pwaUrl}
                  onChange={(e) => setForm({ ...form, pwaUrl: e.target.value })}
                  placeholder="https://app.yourdomain.com"
                  className="w-full px-3 min-h-[42px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setTab('apps')}
                className="px-5 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{saving ? 'Uploading...' : editingSlug ? 'Save Changes' : 'Publish App'}</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: Plain PHP + MySQL / JSON Shared Hosting Bundle */}
        {tab === 'php' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Plain PHP + MySQL / JSON Hosting Package
                  </h2>
                  <p className="text-sm text-slate-600">
                    Deploy the exact storefront, <span className="font-mono text-xs">/admin.php</span> uploader, APK MIME handler, and dynamic <span className="font-mono text-xs">manifest.plist</span> generator onto any standard cPanel or Apache/Nginx PHP 8+ shared host.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={downloadPhpBundle}
                disabled={downloadingZip}
                className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{downloadingZip ? 'Preparing ZIP...' : 'Download PHP Bundle (.zip)'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <Code2 className="w-4 h-4" />
                  <span>Included Files</span>
                </div>
                <ul className="space-y-1.5 text-xs font-mono text-slate-700">
                  <li>index.php — Dual Play Store & App Store UI + UA detection</li>
                  <li>admin.php — Session-protected upload & release manager</li>
                  <li>download.php — Serves .apk with application/vnd.android.package-archive</li>
                  <li>manifest.php — Enforces HTTPS and outputs XML manifest.plist</li>
                  <li>storage.php — PDO MySQL adapter with automatic JSON fallback</li>
                  <li>config.php & schema.sql — Shared hosting configuration & tables</li>
                  <li>.htaccess — Routes /uploads/*/manifest.plist & MIME headers</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <p className="font-semibold text-slate-900">Quick Shared-Hosting Setup</p>
                <ol className="space-y-1.5 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
                  <li>Upload and extract the ZIP into your domain’s <span className="font-mono">public_html/</span> folder over HTTPS.</li>
                  <li>Edit <span className="font-mono">config.php</span> with your MySQL credentials (or leave DB blank to use automatic JSON file storage in <span className="font-mono">data/apps.json</span>).</li>
                  <li>Set your password hash or <span className="font-mono">ADMIN_PASSWORD</span> in <span className="font-mono">config.php</span>.</li>
                  <li>Visit <span className="font-mono">https://yourdomain.com/admin.php</span> to upload your APK, IPA, icon, and screenshots.</li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
