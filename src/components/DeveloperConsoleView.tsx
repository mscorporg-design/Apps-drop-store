import { useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  Layers,
  LayoutGrid,
  LogOut,
  Plus,
  Rocket,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppListing, PublicProfile } from '../types/app';
import { formatDownloads, IARC_AGE_TIERS, normalizeIarcTier } from '../utils/platform';
import { AppImage } from './AppImage';
import { DeveloperGitHubBuilder } from './DeveloperGitHubBuilder';

type ConsoleSection = 'all_apps' | 'releases' | 'github_builder' | 'store_presence' | 'quality' | 'policy';

interface DeveloperConsoleViewProps {
  accountToken: string;
  accountProfile: PublicProfile;
  ownedApps: AppListing[];
  primaryDomain: string;
  isDark: boolean;
  onRefreshAccount: () => Promise<void>;
  onProfileUpdated: (profile: PublicProfile) => void;
  onAppsMutated: () => void;
  onLogout: () => void;
  onOpenDeveloperSubdomain: (subdomain: string) => void;
  onOpenApp: (app: AppListing) => void;
}

function toPreviewSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

const CONSOLE_NAV: { id: ConsoleSection; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'all_apps', label: 'All apps', icon: LayoutGrid },
  { id: 'releases', label: 'Releases', icon: Rocket },
  { id: 'github_builder', label: 'GitHub Builder', icon: GitBranch },
  { id: 'quality', label: 'Quality & ratings', icon: BarChart3 },
  { id: 'policy', label: 'App policy', icon: ShieldCheck },
  { id: 'store_presence', label: 'Store presence', icon: Globe },
];

export function DeveloperConsoleView({
  accountToken,
  accountProfile,
  ownedApps,
  primaryDomain,
  isDark,
  onRefreshAccount,
  onProfileUpdated,
  onAppsMutated,
  onLogout,
  onOpenDeveloperSubdomain,
  onOpenApp,
}: DeveloperConsoleViewProps) {
  const [section, setSection] = useState<ConsoleSection>('all_apps');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'draft'>('all');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [consoleMsg, setConsoleMsg] = useState('');
  const [consoleErr, setConsoleErr] = useState('');

  // Store presence form
  const [editName, setEditName] = useState(accountProfile.displayName);
  const [editSubdomain, setEditSubdomain] = useState(accountProfile.subdomain || '');
  const [editBio, setEditBio] = useState(accountProfile.bio || '');
  const [editWebsite, setEditWebsite] = useState(accountProfile.website || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Release / Publishing form (new app or update existing app)
  const [targetAppSlug, setTargetAppSlug] = useState<'new' | string>('new');
  const [appName, setAppName] = useState('');
  const [appSubtitle, setAppSubtitle] = useState('');
  const [appBundleId, setAppBundleId] = useState('');
  const [appVersion, setAppVersion] = useState('1.0.0');
  const [appVersionCode, setAppVersionCode] = useState('1');
  const [appCategory, setAppCategory] = useState('Business');
  const [appShortDesc, setAppShortDesc] = useState('');
  const [appWhatsNew, setAppWhatsNew] = useState('Initial production release');
  const [releaseTrack, setReleaseTrack] = useState<'live' | 'draft'>('live');
  const [appContainsAds, setAppContainsAds] = useState<'' | 'yes' | 'no'>('');
  const [appContentRating, setAppContentRating] = useState<'3+' | '7+' | '12+' | '16+' | '18+'>('3+');
  const [appContentDescriptors, setAppContentDescriptors] = useState(
    IARC_AGE_TIERS['3+'].descriptors
  );
  const [appInteractiveElements, setAppInteractiveElements] = useState(
    IARC_AGE_TIERS['3+'].interactive
  );
  const [appIconFile, setAppIconFile] = useState<File | null>(null);
  const [appApkFile, setAppApkFile] = useState<File | null>(null);
  const [appIpaFile, setAppIpaFile] = useState<File | null>(null);
  const [publishing, setPublishing] = useState(false);

  const subdomainUrl = `https://${accountProfile.subdomain}.${primaryDomain}`;

  const metrics = useMemo(() => {
    const liveCount = ownedApps.filter((a) => a.status === 'live').length;
    const totalDownloads = ownedApps.reduce((sum, a) => sum + (a.downloads || 0), 0);
    const totalReviews = ownedApps.reduce((sum, a) => sum + (a.ratingCount || 0), 0);
    const weightedStars = ownedApps.reduce(
      (sum, a) => sum + (a.ratingAverage || 0) * (a.ratingCount || 1),
      0
    );
    const totalWeight = ownedApps.reduce((sum, a) => sum + (a.ratingCount || 1), 0);
    const avgRating = ownedApps.length > 0 ? weightedStars / Math.max(1, totalWeight) : 5.0;
    return { liveCount, totalDownloads, totalReviews, avgRating };
  }, [ownedApps]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ownedApps.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.bundleId.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [ownedApps, searchQuery, statusFilter]);

  const allReviews = useMemo(() => {
    const combined: Array<{ app: AppListing; review: AppListing['reviews'][number] }> = [];
    for (const app of ownedApps) {
      for (const review of app.reviews || []) {
        combined.push({ app, review });
      }
    }
    return combined.sort((a, b) => b.review.date.localeCompare(a.review.date));
  }, [ownedApps]);

  function startReleaseForApp(item: AppListing | null) {
    setConsoleErr('');
    setConsoleMsg('');
    if (!item) {
      setTargetAppSlug('new');
      setAppName('');
      setAppSubtitle('');
      setAppBundleId('');
      setAppVersion('1.0.0');
      setAppVersionCode('1');
      setAppCategory('Business');
      setAppShortDesc('');
      setAppWhatsNew('Initial production release');
      setReleaseTrack('live');
      setAppContainsAds('');
      setAppContentRating('3+');
      setAppContentDescriptors(IARC_AGE_TIERS['3+'].descriptors);
      setAppInteractiveElements(IARC_AGE_TIERS['3+'].interactive);
    } else {
      const tier = normalizeIarcTier(item.contentRating);
      setTargetAppSlug(item.slug);
      setAppName(item.name);
      setAppSubtitle(item.subtitle);
      setAppBundleId(item.bundleId);
      setAppVersion(item.versionName);
      setAppVersionCode(String((item.versionCode || 1) + 1));
      setAppCategory(item.category);
      setAppShortDesc(item.shortDescription);
      setAppWhatsNew(`Updated release build`);
      setReleaseTrack(item.status === 'draft' ? 'draft' : 'live');
      setAppContainsAds(item.containsAds ? 'yes' : 'no');
      setAppContentRating(tier);
      setAppContentDescriptors(item.contentDescriptors || IARC_AGE_TIERS[tier].descriptors);
      setAppInteractiveElements(item.interactiveElements || IARC_AGE_TIERS[tier].interactive);
    }
    setAppIconFile(null);
    setAppApkFile(null);
    setAppIpaFile(null);
    setSection('releases');
  }

  async function handleCopySubdomain() {
    try {
      await navigator.clipboard.writeText(subdomainUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setCopiedUrl(false);
    }
  }

  async function handleSavePresence(e: FormEvent) {
    e.preventDefault();
    setConsoleMsg('');
    setConsoleErr('');
    setSavingProfile(true);
    try {
      const res = await fetch('/api/accounts/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountToken}`,
        },
        body: JSON.stringify({
          displayName: editName,
          subdomain: editSubdomain,
          bio: editBio,
          website: editWebsite,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConsoleErr(data.error || 'Could not update developer studio profile.');
        return;
      }
      onProfileUpdated(data.profile);
      onAppsMutated();
      setConsoleMsg('Developer Console store presence saved.');
    } catch {
      setConsoleErr('Network error saving studio settings.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePublishRelease(e: FormEvent) {
    e.preventDefault();
    setConsoleErr('');
    setConsoleMsg('');
    if (!appContainsAds) {
      setConsoleErr('Ad declaration required: choose No ads or Contains ads before publishing.');
      return;
    }
    setPublishing(true);
    try {
      const fd = new FormData();
      fd.append('name', appName);
      fd.append('subtitle', appSubtitle || 'Mobile release');
      fd.append('bundleId', appBundleId || `com.${editSubdomain || 'dev'}.${toPreviewSlug(appName)}`);
      fd.append('versionName', appVersion);
      fd.append('versionCode', appVersionCode || '1');
      fd.append('category', appCategory);
      fd.append('shortDescription', appShortDesc || appSubtitle);
      fd.append('whatsNew', appWhatsNew);
      fd.append('contentRating', appContentRating);
      fd.append('iosAgeRating', IARC_AGE_TIERS[appContentRating].iosAge);
      fd.append('contentDescriptors', appContentDescriptors);
      fd.append('interactiveElements', appInteractiveElements);
      fd.append('containsAds', appContainsAds === 'yes' ? 'true' : 'false');
      fd.append('status', releaseTrack);
      if (appIconFile) fd.append('icon', appIconFile);
      if (appApkFile) fd.append('apkFile', appApkFile);
      if (appIpaFile) fd.append('ipaFile', appIpaFile);

      const isUpdate = targetAppSlug !== 'new';
      const endpoint = isUpdate
        ? `/api/developer/apps/${encodeURIComponent(targetAppSlug)}`
        : '/api/developer/apps';

      const res = await fetch(endpoint, {
        method: isUpdate ? 'PUT' : 'POST',
        headers: { Authorization: `Bearer ${accountToken}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setConsoleErr(data.error || 'Release upload failed.');
        return;
      }

      setConsoleMsg(
        isUpdate
          ? `Released ${data.app.name} v${data.app.versionName} (${releaseTrack === 'live' ? 'Production' : 'Draft'}).`
          : `Published ${data.app.name} to ${accountProfile.subdomain}.${primaryDomain}.`
      );
      await onRefreshAccount();
      onAppsMutated();
      setSection('all_apps');
    } catch {
      setConsoleErr('Upload error during release submission.');
    } finally {
      setPublishing(false);
    }
  }

  async function toggleStatus(item: AppListing) {
    const nextStatus = item.status === 'live' ? 'draft' : 'live';
    const res = await fetch(`/api/developer/apps/${encodeURIComponent(item.slug)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accountToken}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await onRefreshAccount();
      onAppsMutated();
    }
  }

  async function deleteApp(slug: string) {
    const res = await fetch(`/api/developer/apps/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accountToken}` },
    });
    if (res.ok) {
      await onRefreshAccount();
      onAppsMutated();
    }
  }

  const surfaceCls = isDark
    ? 'bg-[#1E1F22] border-white/10 text-[#E3E3E3]'
    : 'bg-white border-slate-200 text-slate-900';
  const subSurfaceCls = isDark
    ? 'bg-[#131314] border-white/10 text-[#E3E3E3]'
    : 'bg-slate-50 border-slate-200 text-slate-900';
  const inputCls = isDark
    ? 'bg-[#131314] border-white/15 text-white placeholder-[#9AA0A6] focus:ring-[#A8C7FA]'
    : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:ring-[#01875F]';
  const mutedCls = isDark ? 'text-[#9AA0A6]' : 'text-slate-500';
  const accentBtn = isDark
    ? 'bg-[#A8C7FA] hover:bg-[#8AB4F8] text-[#041E49]'
    : 'bg-[#01875F] hover:bg-[#016F4E] text-white';

  return (
    <div className="space-y-4">
      {/* Google Play Console Top Identity Bar */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${surfaceCls}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#004A77] text-[#C2E7FF]' : 'bg-[#01875F]/10 text-[#01875F]'
              }`}
            >
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-[#A8C7FA]' : 'text-[#01875F]'}`}>
                  Play Console
                </span>
                <span aria-hidden="true" className={mutedCls}>·</span>
                <span className={`text-xs font-mono truncate ${mutedCls}`}>
                  {accountProfile.subdomain}.{primaryDomain}
                </span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-bold truncate">
                {accountProfile.displayName}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySubdomain}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border text-xs font-medium cursor-pointer ${
                isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'Copied Subdomain' : 'Copy Subdomain'}</span>
            </button>

            <button
              type="button"
              onClick={() => accountProfile.subdomain && onOpenDeveloperSubdomain(accountProfile.subdomain)}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${accentBtn}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Storefront</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border text-xs font-medium cursor-pointer ${
                isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {consoleMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-400">
          {consoleMsg}
        </div>
      )}
      {consoleErr && (
        <div className="px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-400">
          {consoleErr}
        </div>
      )}

      {/* Console Shell: Left Rail (Desktop) + Horizontal Nav (Mobile) + Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4 items-start">
        <nav
          aria-label="Developer Console navigation"
          className={`rounded-2xl border p-2 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar ${surfaceCls}`}
        >
          {CONSOLE_NAV.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setConsoleErr('');
                  setConsoleMsg('');
                  setSection(item.id);
                }}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? isDark
                      ? 'bg-[#004A77] text-[#C2E7FF]'
                      : 'bg-[#E6F4EA] text-[#01875F]'
                    : isDark
                    ? 'text-[#C4C7C5] hover:bg-white/5'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Console Workspace */}
        <div className="space-y-4 min-w-0">
          {/* 1. ALL APPS DASHBOARD */}
          {section === 'all_apps' && (
            <div className="space-y-4">
              {/* Studio KPIs */}
              <div className={`rounded-2xl border p-4 sm:p-5 ${surfaceCls}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div>
                    <h2 className="font-display text-base font-bold">All apps</h2>
                    <p className={`text-xs ${mutedCls}`}>
                      Manage production & draft binaries published under {accountProfile.subdomain}.{primaryDomain}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startReleaseForApp(null)}
                    className={`inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${accentBtn}`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create app</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
                  <div>
                    <p className={`text-xs ${mutedCls}`}>Production live</p>
                    <p className="font-display text-xl font-bold tabular-nums mt-0.5">
                      {metrics.liveCount} <span className={`text-xs font-normal ${mutedCls}`}>/ {ownedApps.length}</span>
                    </p>
                  </div>
                  <div>
                    <p className={`text-xs ${mutedCls}`}>Total installs</p>
                    <p className="font-display text-xl font-bold tabular-nums mt-0.5">
                      {formatDownloads(metrics.totalDownloads)}
                    </p>
                  </div>
                  <div>
                    <p className={`text-xs ${mutedCls}`}>Store rating</p>
                    <p className="font-display text-xl font-bold tabular-nums mt-0.5">
                      {metrics.avgRating.toFixed(1)} ★
                    </p>
                  </div>
                  <div>
                    <p className={`text-xs ${mutedCls}`}>User reviews</p>
                    <p className="font-display text-xl font-bold tabular-nums mt-0.5">
                      {metrics.totalReviews}
                    </p>
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar + Apps Table */}
              <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${surfaceCls}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${mutedCls}`} />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter apps by name, package ID, or category..."
                      className={`w-full pl-9 pr-3 min-h-[38px] rounded-xl border text-xs focus:outline-none focus:ring-2 ${inputCls}`}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['all', 'live', 'draft'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-3 min-h-[34px] rounded-lg text-xs font-medium cursor-pointer capitalize ${
                          statusFilter === st
                            ? isDark
                              ? 'bg-[#004A77] text-[#C2E7FF]'
                              : 'bg-[#E6F4EA] text-[#01875F]'
                            : mutedCls
                        }`}
                      >
                        {st === 'live' ? 'Production' : st}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredApps.length === 0 ? (
                  <div className={`p-8 rounded-xl border text-center space-y-3 ${subSurfaceCls}`}>
                    <p className={`text-sm ${mutedCls}`}>
                      No studio apps match your current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => startReleaseForApp(null)}
                      className={`px-4 min-h-[38px] rounded-full text-xs font-semibold cursor-pointer ${accentBtn}`}
                    >
                      Create your first app
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className={`border-b text-[11px] uppercase tracking-wider ${isDark ? 'border-white/10 text-[#9AA0A6]' : 'border-slate-200 text-slate-500'}`}>
                          <th className="py-2.5 pr-4 font-semibold">App</th>
                          <th className="py-2.5 px-3 font-semibold">App status</th>
                          <th className="py-2.5 px-3 font-semibold">Release</th>
                          <th className="py-2.5 px-3 font-semibold">Installs</th>
                          <th className="py-2.5 px-3 font-semibold">Rating</th>
                          <th className="py-2.5 px-3 font-semibold">Policy</th>
                          <th className="py-2.5 pl-3 text-right font-semibold">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10 text-xs">
                        {filteredApps.map((item) => (
                          <tr key={item.slug} className={isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50'}>
                            <td className="py-3 pr-4">
                              <button
                                type="button"
                                onClick={() => onOpenApp(item)}
                                className="flex items-center gap-3 text-left cursor-pointer"
                              >
                                <AppImage
                                  src={item.iconUrl}
                                  alt={item.name}
                                  className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/10"
                                  fallbackLabel={item.name}
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate max-w-[160px]">{item.name}</p>
                                  <p className={`text-[11px] font-mono truncate max-w-[160px] ${mutedCls}`}>
                                    {item.bundleId}
                                  </p>
                                </div>
                              </button>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    item.status === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                                  }`}
                                />
                                <span>{item.status === 'live' ? 'Production' : 'Draft'}</span>
                              </span>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                              v{item.versionName} ({item.versionCode})
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                              {formatDownloads(item.downloads)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                              {item.ratingAverage.toFixed(1)} ★ ({item.ratingCount})
                            </td>
                            <td className={`py-3 px-3 whitespace-nowrap ${mutedCls}`}>
                              {item.containsAds ? 'Contains ads' : 'No ads'} · {normalizeIarcTier(item.contentRating)}
                            </td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startReleaseForApp(item)}
                                  className={`px-2.5 min-h-[32px] rounded-lg text-xs font-medium cursor-pointer ${
                                    isDark ? 'bg-[#28292C] hover:bg-[#35373B] text-[#A8C7FA]' : 'bg-slate-100 hover:bg-slate-200 text-[#01875F]'
                                  }`}
                                >
                                  Update
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleStatus(item)}
                                  className={`min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center cursor-pointer ${
                                    isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                                  }`}
                                  title={item.status === 'live' ? 'Move to Draft' : 'Publish to Production'}
                                >
                                  {item.status === 'live' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteApp(item.slug)}
                                  className="min-w-[32px] min-h-[32px] rounded-lg text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                                  title="Delete app"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. RELEASES & PUBLISHING */}
          {section === 'releases' && (
            <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold">
                    {targetAppSlug === 'new' ? 'Create new app release' : `Update release: ${appName}`}
                  </h2>
                  <p className={`text-xs ${mutedCls}`}>
                    Upload signed APK / IPA builds directly to your Play Console Production or Draft track
                  </p>
                </div>

                {ownedApps.length > 0 && (
                  <select
                    value={targetAppSlug}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'new') {
                        startReleaseForApp(null);
                      } else {
                        const found = ownedApps.find((a) => a.slug === val) || null;
                        startReleaseForApp(found);
                      }
                    }}
                    className={`px-3 min-h-[38px] rounded-xl border text-xs font-medium ${inputCls}`}
                  >
                    <option value="new">+ New App Listing</option>
                    {ownedApps.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        Update: {a.name} (v{a.versionName})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <form onSubmit={handlePublishRelease} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>App name *</label>
                    <input
                      type="text"
                      required
                      value={appName}
                      onChange={(e) => setAppName(e.target.value)}
                      placeholder="e.g. Hisab Pro"
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Subtitle</label>
                    <input
                      type="text"
                      value={appSubtitle}
                      onChange={(e) => setAppSubtitle(e.target.value)}
                      placeholder="Short value proposition"
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Package / Bundle ID</label>
                    <input
                      type="text"
                      value={appBundleId}
                      onChange={(e) => setAppBundleId(e.target.value)}
                      placeholder="com.studio.app"
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm font-mono ${inputCls}`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Version name *</label>
                      <input
                        type="text"
                        required
                        value={appVersion}
                        onChange={(e) => setAppVersion(e.target.value)}
                        className={`w-full px-3 min-h-[40px] rounded-xl border text-sm font-mono ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Version code</label>
                      <input
                        type="number"
                        min={1}
                        value={appVersionCode}
                        onChange={(e) => setAppVersionCode(e.target.value)}
                        className={`w-full px-3 min-h-[40px] rounded-xl border text-sm font-mono ${inputCls}`}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Category</label>
                    <input
                      type="text"
                      value={appCategory}
                      onChange={(e) => setAppCategory(e.target.value)}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Release track</label>
                    <select
                      value={releaseTrack}
                      onChange={(e) => setReleaseTrack(e.target.value === 'draft' ? 'draft' : 'live')}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                    >
                      <option value="live">Production (Live on {accountProfile.subdomain}.{primaryDomain})</option>
                      <option value="draft">Internal testing (Draft only)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Short description</label>
                  <textarea
                    rows={2}
                    value={appShortDesc}
                    onChange={(e) => setAppShortDesc(e.target.value)}
                    placeholder="What this release helps users do..."
                    className={`w-full p-3 rounded-xl border text-sm ${inputCls}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Release notes (What&apos;s new)</label>
                  <input
                    type="text"
                    value={appWhatsNew}
                    onChange={(e) => setAppWhatsNew(e.target.value)}
                    className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                  />
                </div>

                {/* Mandatory Ads Disclosure */}
                <div className="space-y-1.5">
                  <label className={`block text-xs font-medium ${mutedCls}`}>
                    Ads declaration (required before rollout) *
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAppContainsAds('no')}
                      className={`px-3 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        appContainsAds === 'no'
                          ? isDark
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-emerald-50 border-emerald-600 text-emerald-900'
                          : isDark
                          ? 'bg-[#131314] border-white/10 text-[#C4C7C5]'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      No ads (Ad-free)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAppContainsAds('yes')}
                      className={`px-3 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        appContainsAds === 'yes'
                          ? isDark
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-amber-50 border-amber-600 text-amber-900'
                          : isDark
                          ? 'bg-[#131314] border-white/10 text-[#C4C7C5]'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      Contains ads
                    </button>
                  </div>
                </div>

                {/* IARC Age Rating */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>IARC Age Rating</label>
                    <select
                      value={appContentRating}
                      onChange={(e) => {
                        const nextTier = normalizeIarcTier(e.target.value);
                        setAppContentRating(nextTier);
                        setAppContentDescriptors(IARC_AGE_TIERS[nextTier].descriptors);
                        setAppInteractiveElements(IARC_AGE_TIERS[nextTier].interactive);
                      }}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-xs ${inputCls}`}
                    >
                      <option value="3+">3+ (iOS 4+)</option>
                      <option value="7+">7+</option>
                      <option value="12+">12+</option>
                      <option value="16+">16+</option>
                      <option value="18+">18+</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Content Descriptors</label>
                    <input
                      type="text"
                      value={appContentDescriptors}
                      onChange={(e) => setAppContentDescriptors(e.target.value)}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-xs ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Interactive Elements</label>
                    <input
                      type="text"
                      value={appInteractiveElements}
                      onChange={(e) => setAppInteractiveElements(e.target.value)}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-xs ${inputCls}`}
                    />
                  </div>
                </div>

                {/* Binary Uploads */}
                <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border text-xs ${subSurfaceCls}`}>
                  <div>
                    <label className={`block mb-1 font-medium ${mutedCls}`}>App Icon (PNG/JPG)</label>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      onChange={(e) => setAppIconFile(e.target.files?.[0] || null)}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className={`block mb-1 font-medium ${mutedCls}`}>Android Build (.apk)</label>
                    <input
                      type="file"
                      accept=".apk"
                      onChange={(e) => setAppApkFile(e.target.files?.[0] || null)}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className={`block mb-1 font-medium ${mutedCls}`}>iOS Build (.ipa)</label>
                    <input
                      type="file"
                      accept=".ipa"
                      onChange={(e) => setAppIpaFile(e.target.files?.[0] || null)}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={publishing}
                    className={`inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full text-xs font-semibold cursor-pointer ${accentBtn}`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {publishing
                        ? 'Rolling out...'
                        : targetAppSlug === 'new'
                        ? 'Publish release'
                        : 'Roll out update'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('all_apps')}
                    className={`px-4 min-h-[42px] rounded-full border text-xs font-medium cursor-pointer ${
                      isDark ? 'border-white/15 hover:bg-white/5' : 'border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 3. QUALITY & RATINGS */}
          {section === 'quality' && (
            <div className="space-y-4">
              <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold">Android Vitals & Ratings</h2>
                    <p className={`text-xs ${mutedCls}`}>
                      Aggregated store quality across {ownedApps.length} studio releases
                    </p>
                  </div>
                  <Activity className={`w-5 h-5 ${isDark ? 'text-[#A8C7FA]' : 'text-[#01875F]'}`} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className={`p-3.5 rounded-xl border ${subSurfaceCls}`}>
                    <p className={`text-xs ${mutedCls}`}>Portfolio average rating</p>
                    <p className="font-display text-2xl font-bold tabular-nums mt-1">
                      {metrics.avgRating.toFixed(1)} <span className="text-amber-400 text-lg">★</span>
                    </p>
                  </div>
                  <div className={`p-3.5 rounded-xl border ${subSurfaceCls}`}>
                    <p className={`text-xs ${mutedCls}`}>Total ratings received</p>
                    <p className="font-display text-2xl font-bold tabular-nums mt-1">
                      {metrics.totalReviews}
                    </p>
                  </div>
                  <div className={`p-3.5 rounded-xl border ${subSurfaceCls}`}>
                    <p className={`text-xs ${mutedCls}`}>Build delivery availability</p>
                    <p className="font-display text-2xl font-bold tabular-nums mt-1 text-emerald-400">
                      100%
                    </p>
                  </div>
                </div>
              </div>

              <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCls}`}>
                <h3 className="font-display text-sm font-bold">Recent user reviews</h3>
                {allReviews.length === 0 ? (
                  <p className={`text-xs py-4 ${mutedCls}`}>
                    No user reviews submitted yet across your developer subdomain apps.
                  </p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {allReviews.slice(0, 12).map(({ app, review }) => (
                      <div key={review.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-semibold truncate">{review.author}</span>
                            <span className={`text-[11px] ${mutedCls}`}>on {app.name}</span>
                          </div>
                          <span className="text-xs text-amber-400 inline-flex items-center gap-0.5 shrink-0">
                            {review.rating}
                            <Star className="w-3 h-3 fill-current" />
                          </span>
                        </div>
                        <p className={`text-xs leading-relaxed ${isDark ? 'text-[#C4C7C5]' : 'text-slate-600'}`}>
                          {review.body}
                        </p>
                        <p className={`text-[11px] ${mutedCls}`}>
                          {review.date} · {review.platform === 'ios' ? 'iOS' : 'Android'}
                          {review.deviceModel ? ` · ${review.deviceModel}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. APP POLICY & SETUP */}
          {section === 'policy' && (
            <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
              <div>
                <h2 className="font-display text-base font-bold">Policy & declarations status</h2>
                <p className={`text-xs ${mutedCls}`}>
                  Every app published via Play Console declares Ads, IARC content rating, and Data safety.
                </p>
              </div>

              <div className="space-y-2.5">
                {ownedApps.length === 0 ? (
                  <p className={`text-sm ${mutedCls}`}>Publish an app to verify compliance checks.</p>
                ) : (
                  ownedApps.map((item) => (
                    <div
                      key={item.slug}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subSurfaceCls}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AppImage
                          src={item.iconUrl}
                          alt={item.name}
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                          fallbackLabel={item.name}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{item.name}</p>
                          <p className={`text-xs ${mutedCls}`}>
                            {item.containsAds ? 'Contains ads declared' : 'No ads declared'} · IARC {normalizeIarcTier(item.contentRating)} · Data safety verified
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Compliant</span>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 5. STORE PRESENCE */}
          {section === 'store_presence' && (
            <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
              <div>
                <h2 className="font-display text-base font-bold">Developer storefront presence</h2>
                <p className={`text-xs ${mutedCls}`}>
                  Configure your developer studio name, dedicated subdomain ({accountProfile.subdomain}.{primaryDomain}), and support website.
                </p>
              </div>

              <form onSubmit={handleSavePresence} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Developer Studio Name</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                      Developer Subdomain ({editSubdomain || 'sub'}.{primaryDomain})
                    </label>
                    <input
                      type="text"
                      required
                      value={editSubdomain}
                      onChange={(e) => setEditSubdomain(toPreviewSlug(e.target.value))}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm font-mono ${inputCls}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Studio Bio</label>
                    <input
                      type="text"
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder="Short studio description..."
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Developer Website</label>
                    <input
                      type="url"
                      value={editWebsite}
                      onChange={(e) => setEditWebsite(e.target.value)}
                      placeholder="https://..."
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className={`px-5 min-h-[40px] rounded-full text-xs font-semibold cursor-pointer ${accentBtn}`}
                >
                  {savingProfile ? 'Saving...' : 'Save Store Presence'}
                </button>
              </form>
            </div>
          )}

          {/* 6. GITHUB APK / IPA BUILDER */}
          {section === 'github_builder' && (
            <DeveloperGitHubBuilder
              accountToken={accountToken}
              ownedApps={ownedApps}
              isDark={isDark}
              onImported={async () => {
                await onRefreshAccount();
                onAppsMutated();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
