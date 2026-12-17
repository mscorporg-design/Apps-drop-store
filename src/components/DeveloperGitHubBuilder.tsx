import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Loader2,
  PackageCheck,
  Play,
  Rocket,
  Search,
  Sparkles,
} from 'lucide-react';
import type { AppListing } from '../types/app';
import { IARC_AGE_TIERS, normalizeIarcTier } from '../utils/platform';

interface ReleaseAsset {
  id: number;
  name: string;
  platform: 'android' | 'ios';
  sizeMb: number;
  downloadUrl: string;
  releaseTag: string;
  publishedAt: string;
}

interface InspectionData {
  repo: {
    owner: string;
    repo: string;
    fullName: string;
    htmlUrl: string;
    description: string;
    defaultBranch: string;
    stars: number;
    avatarUrl: string;
    language: string;
  };
  detectedStack: string;
  suggestedAppName: string;
  suggestedBundleId: string;
  suggestedVersionName: string;
  suggestedScheme: string;
  suggestedWorkspaceOrProject: string;
  existingWorkflows: string[];
  releaseAssets: ReleaseAsset[];
  recentRuns: Array<{
    id: number;
    name: string;
    status: string;
    conclusion: string | null;
    htmlUrl: string;
    createdAt: string;
  }>;
  workflows: {
    androidYaml: string;
    iosUnsignedYaml: string;
    iosSignedYaml: string;
  };
  ni554nLaunchUrl: string;
}

interface DeveloperGitHubBuilderProps {
  accountToken: string;
  ownedApps: AppListing[];
  isDark: boolean;
  onImported: () => Promise<void>;
}

export function DeveloperGitHubBuilder({
  accountToken,
  ownedApps,
  isDark,
  onImported,
}: DeveloperGitHubBuilderProps) {
  const [builderTarget, setBuilderTarget] = useState<'android' | 'ios'>('android');
  const [iosSigningMode, setIosSigningMode] = useState<'unsigned' | 'signed'>('unsigned');
  const [repoUrl, setRepoUrl] = useState('https://github.com/android/sunflower');
  const [inspecting, setInspecting] = useState(false);
  const [inspection, setInspection] = useState<InspectionData | null>(null);
  const [serverDispatchEnabled, setServerDispatchEnabled] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // GitHub Actions dispatch inputs (matching ni554n/apk-builder-action + iOS workflow)
  const [builderRepo, setBuilderRepo] = useState('ni554n/apk-builder-action');
  const [branchName, setBranchName] = useState('main');
  const [subdir, setSubdir] = useState('');
  const [jdkVersion, setJdkVersion] = useState('17');
  const [taskName, setTaskName] = useState('assembleRelease');
  const [iosScheme, setIosScheme] = useState('');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchedWorkflowUrl, setDispatchedWorkflowUrl] = useState('');
  const [copiedYaml, setCopiedYaml] = useState(false);

  // Import Release / Artifact form
  const [selectedAssetUrl, setSelectedAssetUrl] = useState('');
  const [targetAppSlug, setTargetAppSlug] = useState<'new' | string>('new');
  const [appName, setAppName] = useState('');
  const [bundleId, setBundleId] = useState('');
  const [versionName, setVersionName] = useState('1.0.0');
  const [category, setCategory] = useState('Utilities');
  const [shortDesc, setShortDesc] = useState('');
  const [containsAds, setContainsAds] = useState<'' | 'yes' | 'no'>('');
  const [contentRating, setContentRating] = useState<'3+' | '7+' | '12+' | '16+' | '18+'>('3+');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    fetch('/api/developer/github/status', {
      headers: { Authorization: `Bearer ${accountToken}` },
    })
      .then((r) => r.json())
      .then((d) => setServerDispatchEnabled(Boolean(d.serverCloudDispatchEnabled)))
      .catch(() => {});
  }, [accountToken]);

  async function runInspect(urlToCheck: string) {
    setStatusError('');
    setStatusMsg('');
    setDispatchedWorkflowUrl('');
    setInspecting(true);
    try {
      const res = await fetch('/api/developer/github/inspect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountToken}`,
        },
        body: JSON.stringify({ repoUrl: urlToCheck }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error || 'Could not inspect GitHub repository.');
        return;
      }
      setInspection(data);
      setBranchName(data.repo.defaultBranch || 'main');
      setAppName(data.suggestedAppName || '');
      setBundleId(data.suggestedBundleId || '');
      setVersionName(data.suggestedVersionName || '1.0.0');
      setShortDesc(data.repo.description || '');
      setIosScheme(data.suggestedScheme || data.repo.name);

      const matchingAsset = (data.releaseAssets || []).find(
        (a: ReleaseAsset) => a.platform === builderTarget
      ) || (data.releaseAssets || [])[0];
      setSelectedAssetUrl(matchingAsset ? matchingAsset.downloadUrl : '');
    } catch {
      setStatusError('Network error inspecting GitHub repository.');
    } finally {
      setInspecting(false);
    }
  }

  function handleInspectSubmit(e: FormEvent) {
    e.preventDefault();
    runInspect(repoUrl);
  }

  const activeYaml = inspection
    ? builderTarget === 'android'
      ? inspection.workflows.androidYaml
      : iosSigningMode === 'unsigned'
      ? inspection.workflows.iosUnsignedYaml
      : inspection.workflows.iosSignedYaml
    : '';

  async function handleCopyYaml() {
    if (!activeYaml) return;
    try {
      await navigator.clipboard.writeText(activeYaml);
      setCopiedYaml(true);
      setTimeout(() => setCopiedYaml(false), 1800);
    } catch {
      setCopiedYaml(false);
    }
  }

  function handleDownloadYaml() {
    if (!activeYaml) return;
    const filename =
      builderTarget === 'android' ? 'build-apk.yaml' : 'build-ios-ipa.yaml';
    const blob = new Blob([activeYaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleTriggerCloudBuild() {
    if (!inspection) return;
    setStatusError('');
    setStatusMsg('');
    setDispatching(true);
    try {
      const res = await fetch('/api/developer/github/trigger-build', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountToken}`,
        },
        body: JSON.stringify({
          builderRepo:
            builderTarget === 'android'
              ? builderRepo
              : inspection.repo.fullName,
          workflowFile:
            builderTarget === 'android' ? 'build-apk.yaml' : 'build-ios-ipa.yaml',
          ref: branchName || 'main',
          inputs:
            builderTarget === 'android'
              ? {
                  repository: inspection.repo.htmlUrl,
                  branchName,
                  subdir,
                  jdkVersion,
                  taskName,
                }
              : {
                  repository: inspection.repo.htmlUrl,
                  branchName,
                  scheme: iosScheme || inspection.suggestedScheme,
                },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error || 'Could not trigger workflow.');
        return;
      }
      setDispatchedWorkflowUrl(data.workflowUrl);
      setStatusMsg('GitHub Actions cloud build started! Watch workflow progress and import the generated artifact once complete.');
    } catch {
      setStatusError('Failed to trigger cloud build.');
    } finally {
      setDispatching(false);
    }
  }

  async function handleImportAsset(e: FormEvent) {
    e.preventDefault();
    setStatusError('');
    setStatusMsg('');
    if (!selectedAssetUrl.trim()) {
      setStatusError('Paste or select a GitHub .apk / .ipa release or artifact download URL.');
      return;
    }
    if (!containsAds) {
      setStatusError('Ads declaration is required (No ads or Contains ads) before publishing.');
      return;
    }
    setImporting(true);
    try {
      const res = await fetch('/api/developer/github/import-asset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountToken}`,
        },
        body: JSON.stringify({
          assetUrl: selectedAssetUrl.trim(),
          platform: builderTarget,
          name: appName.trim() || inspection?.suggestedAppName || 'GitHub Build App',
          subtitle: `Built from ${inspection?.repo.fullName || 'GitHub'}`,
          bundleId: bundleId.trim(),
          versionName: versionName.trim() || '1.0.0',
          category,
          shortDescription: shortDesc.trim(),
          containsAds: containsAds === 'yes',
          contentRating,
          contentDescriptors: IARC_AGE_TIERS[contentRating].descriptors,
          interactiveElements: IARC_AGE_TIERS[contentRating].interactive,
          targetAppSlug,
          sourceRepoUrl: inspection?.repo.htmlUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error || 'Failed to download and publish GitHub build.');
        return;
      }
      setStatusMsg(
        `${data.app.name} (${builderTarget === 'ios' ? 'iOS .ipa + manifest.plist' : 'Android .apk'}) imported and published live!`
      );
      await onImported();
    } catch {
      setStatusError('Network error importing binary from GitHub.');
    } finally {
      setImporting(false);
    }
  }

  const surfaceCls = isDark
    ? 'bg-[#1E1F22] border-white/10 text-[#E3E3E3]'
    : 'bg-white border-slate-200 text-slate-900';
  const subCls = isDark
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
      {/* Header + Android / iOS Builder Mode Switch */}
      <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold">
              GitHub Cloud Builder (Android APK & iOS IPA)
            </h2>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Build `.apk` via <span className="font-mono">ni554n/apk-builder-action</span> or iOS `.ipa` via <span className="font-mono">macos-latest xcodebuild</span> &amp; <span className="font-mono">sparkfabrik/ios-build-action</span> directly from any GitHub repo.
            </p>
          </div>

          <div className={`flex p-1 rounded-xl shrink-0 ${isDark ? 'bg-[#131314]' : 'bg-slate-100'}`}>
            <button
              type="button"
              onClick={() => {
                setBuilderTarget('android');
                if (repoUrl.includes('firefox-ios')) {
                  setRepoUrl('https://github.com/android/sunflower');
                }
              }}
              className={`px-3.5 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                builderTarget === 'android'
                  ? isDark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-white text-[#01875F] shadow-sm'
                  : mutedCls
              }`}
            >
              Android APK Builder
            </button>
            <button
              type="button"
              onClick={() => {
                setBuilderTarget('ios');
                if (repoUrl.includes('sunflower')) {
                  setRepoUrl('https://github.com/mozilla-mobile/firefox-ios');
                }
              }}
              className={`px-3.5 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                builderTarget === 'ios'
                  ? isDark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-white text-[#007AFF] shadow-sm'
                  : mutedCls
              }`}
            >
              iOS IPA Builder
            </button>
          </div>
        </div>

        {/* Repository URL Inspector Form */}
        <form onSubmit={handleInspectSubmit} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <GitBranch className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="url"
                required
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className={`w-full pl-9 pr-3 min-h-[42px] rounded-xl border text-sm font-mono focus:outline-none focus:ring-2 ${inputCls}`}
              />
            </div>
            <button
              type="submit"
              disabled={inspecting}
              className={`inline-flex items-center justify-center gap-2 px-5 min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${accentBtn}`}
            >
              {inspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{inspecting ? 'Inspecting...' : 'Inspect GitHub Repo'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className={mutedCls}>Quick samples:</span>
            {(builderTarget === 'android'
              ? [
                  { label: 'android/sunflower', url: 'https://github.com/android/sunflower' },
                  { label: 'TeamNewPipe/NewPipe', url: 'https://github.com/TeamNewPipe/NewPipe' },
                  { label: 'ni554n/apk-builder-action', url: 'https://github.com/ni554n/apk-builder-action' },
                ]
              : [
                  { label: 'mozilla-mobile/firefox-ios', url: 'https://github.com/mozilla-mobile/firefox-ios' },
                  { label: 'AudioKit/Cookbook', url: 'https://github.com/AudioKit/Cookbook' },
                  { label: 'sparkfabrik/ios-build-action', url: 'https://github.com/sparkfabrik/ios-build-action' },
                ]
            ).map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setRepoUrl(sample.url);
                  runInspect(sample.url);
                }}
                className={`px-2.5 py-1 rounded-lg border font-mono cursor-pointer ${
                  isDark ? 'border-white/10 hover:bg-white/5 text-[#A8C7FA]' : 'border-slate-200 hover:bg-slate-50 text-[#007AFF]'
                }`}
              >
                {sample.label}
              </button>
            ))}
          </div>
        </form>

        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-400">
            {statusMsg}
          </div>
        )}
        {statusError && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-400">
            {statusError}
          </div>
        )}
      </div>

      {/* Inspected Repo Details + Cloud Builder Workflow */}
      {inspection && (
        <>
          <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                {inspection.repo.avatarUrl && (
                  <img
                    src={inspection.repo.avatarUrl}
                    alt=""
                    className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/10"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-bold truncate">
                      {inspection.repo.fullName}
                    </h3>
                    <span className={`text-xs ${mutedCls}`}>· {inspection.detectedStack}</span>
                  </div>
                  <p className={`text-xs truncate ${mutedCls}`}>
                    {inspection.repo.description || `Branch: ${inspection.repo.defaultBranch}`}
                  </p>
                </div>
              </div>

              <a
                href={inspection.repo.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl border text-xs font-medium shrink-0 ${
                  isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>Open on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Cloud Build Configuration Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Branch</label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className={`w-full px-3 min-h-[38px] rounded-xl border text-xs font-mono ${inputCls}`}
                />
              </div>

              {builderTarget === 'android' ? (
                <>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Gradle Task</label>
                    <select
                      value={taskName}
                      onChange={(e) => setTaskName(e.target.value)}
                      className={`w-full px-3 min-h-[38px] rounded-xl border text-xs font-mono ${inputCls}`}
                    >
                      <option value="assembleRelease">assembleRelease (Signed w/ debug key)</option>
                      <option value="assembleDebug">assembleDebug</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>JDK Version</label>
                    <select
                      value={jdkVersion}
                      onChange={(e) => setJdkVersion(e.target.value)}
                      className={`w-full px-3 min-h-[38px] rounded-xl border text-xs font-mono ${inputCls}`}
                    >
                      <option value="17">OpenJDK 17</option>
                      <option value="21">OpenJDK 21</option>
                      <option value="11">OpenJDK 11</option>
                      <option value="8">OpenJDK 8</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Builder Fork (owner/repo)</label>
                    <input
                      type="text"
                      value={builderRepo}
                      onChange={(e) => setBuilderRepo(e.target.value)}
                      placeholder="username/apk-builder-action"
                      className={`w-full px-3 min-h-[38px] rounded-xl border text-xs font-mono ${inputCls}`}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Xcode Scheme</label>
                    <input
                      type="text"
                      value={iosScheme}
                      onChange={(e) => setIosScheme(e.target.value)}
                      className={`w-full px-3 min-h-[38px] rounded-xl border text-xs font-mono ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>iOS Signing Workflow</label>
                    <select
                      value={iosSigningMode}
                      onChange={(e) => setIosSigningMode(e.target.value as 'unsigned' | 'signed')}
                      className={`w-full px-3 min-h-[38px] rounded-xl border text-xs ${inputCls}`}
                    >
                      <option value="unsigned">Unsigned Sideload IPA (No Apple cert)</option>
                      <option value="signed">Signed Ad-Hoc OTA (sparkfabrik/ios-build-action)</option>
                    </select>
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Detected Project</label>
                    <input
                      type="text"
                      readOnly
                      value={inspection.suggestedWorkspaceOrProject}
                      className={`w-full px-3 min-h-[38px] rounded-xl border text-xs font-mono opacity-80 ${inputCls}`}
                    />
                  </div>
                </>
              )}
            </div>

            {/* Workflow YAML Preview & Action Buttons */}
            <div className={`rounded-xl border p-3.5 space-y-3 ${subCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Code2 className="w-4 h-4 text-[#A8C7FA]" />
                  <span>
                    {builderTarget === 'android'
                      ? '.github/workflows/build-apk.yaml (ni554n/apk-builder-action pattern)'
                      : iosSigningMode === 'unsigned'
                      ? '.github/workflows/build-ios-ipa.yaml (macos-latest xcodebuild unsigned)'
                      : '.github/workflows/build-ios-ipa.yaml (sparkfabrik/ios-build-action@v2 signed)'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyYaml}
                    className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border text-xs font-medium cursor-pointer ${
                      isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-300 bg-white hover:bg-slate-100'
                    }`}
                  >
                    {copiedYaml ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedYaml ? 'Copied YAML' : 'Copy YAML'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadYaml}
                    className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border text-xs font-medium cursor-pointer ${
                      isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-300 bg-white hover:bg-slate-100'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Workflow</span>
                  </button>

                  {builderTarget === 'android' && (
                    <a
                      href={inspection.ni554nLaunchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border text-xs font-medium ${
                        isDark ? 'border-white/10 hover:bg-white/5 text-[#A8C7FA]' : 'border-slate-300 bg-white text-[#01875F]'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>ni554n Builder Action</span>
                    </a>
                  )}

                  {serverDispatchEnabled && (
                    <button
                      type="button"
                      disabled={dispatching}
                      onClick={handleTriggerCloudBuild}
                      className={`inline-flex items-center gap-1.5 px-3.5 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${accentBtn}`}
                    >
                      {dispatching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{dispatching ? 'Dispatching...' : 'Run Cloud Build'}</span>
                    </button>
                  )}
                </div>
              </div>

              {dispatchedWorkflowUrl && (
                <p className="text-xs text-emerald-400">
                  Workflow started:{' '}
                  <a href={dispatchedWorkflowUrl} target="_blank" rel="noopener noreferrer" className="underline">
                    {dispatchedWorkflowUrl}
                  </a>
                </p>
              )}

              <pre className={`p-3 rounded-lg border text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed ${isDark ? 'bg-[#0B0C0E] border-white/10 text-[#C4C7C5]' : 'bg-white border-slate-200 text-slate-700'}`}>
                {activeYaml}
              </pre>
            </div>
          </div>

          {/* Import Built .apk / .ipa From GitHub Releases or Workflow Artifact directly into Store */}
          <form onSubmit={handleImportAsset} className={`rounded-2xl border p-5 space-y-4 ${surfaceCls}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-emerald-400" />
                  <span>Import Built {builderTarget === 'ios' ? 'iOS .ipa' : 'Android .apk'} to Developer Store</span>
                </h3>
                <p className={`text-xs ${mutedCls}`}>
                  Select a discovered GitHub Release asset below or paste your GitHub Actions artifact `.zip` / `.apk` / `.ipa` URL to publish straight to your subdomain.
                </p>
              </div>
              {ownedApps.length > 0 && (
                <select
                  value={targetAppSlug}
                  onChange={(e) => setTargetAppSlug(e.target.value)}
                  className={`px-3 min-h-[36px] rounded-xl border text-xs ${inputCls}`}
                >
                  <option value="new">+ Create New App</option>
                  {ownedApps.map((a) => (
                    <option key={a.slug} value={a.slug}>
                      Attach to: {a.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {inspection.releaseAssets.length > 0 && (
              <div className="space-y-1.5">
                <p className={`text-xs font-medium ${mutedCls}`}>
                  Detected GitHub Release binaries ({inspection.releaseAssets.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {inspection.releaseAssets.map((asset) => {
                    const active = selectedAssetUrl === asset.downloadUrl;
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => {
                          setSelectedAssetUrl(asset.downloadUrl);
                          setBuilderTarget(asset.platform);
                          setVersionName(asset.releaseTag.replace(/^v/i, '') || versionName);
                        }}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? isDark
                              ? 'bg-[#004A77]/50 border-[#A8C7FA] text-white'
                              : 'bg-emerald-50 border-[#01875F] text-slate-900'
                            : `${subCls}`
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span className="truncate">{asset.name}</span>
                          <span className="shrink-0 uppercase font-mono text-[10px]">
                            {asset.platform} · {asset.sizeMb} MB
                          </span>
                        </div>
                        <p className={`text-[11px] mt-0.5 ${mutedCls}`}>
                          Tag {asset.releaseTag} · {asset.publishedAt}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                  GitHub Release / Artifact Download URL (.apk, .ipa, or workflow .zip) *
                </label>
                <input
                  type="url"
                  required
                  value={selectedAssetUrl}
                  onChange={(e) => setSelectedAssetUrl(e.target.value)}
                  placeholder={`https://github.com/${inspection.repo.fullName}/releases/download/...`}
                  className={`w-full px-3 min-h-[40px] rounded-xl border text-xs font-mono ${inputCls}`}
                />
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>App Name *</label>
                <input
                  type="text"
                  required
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Version</label>
                  <input
                    type="text"
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    className={`w-full px-3 min-h-[40px] rounded-xl border text-sm font-mono ${inputCls}`}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Category</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                  />
                </div>
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Bundle / Package ID</label>
                <input
                  type="text"
                  value={bundleId}
                  onChange={(e) => setBundleId(e.target.value)}
                  className={`w-full px-3 min-h-[40px] rounded-xl border text-sm font-mono ${inputCls}`}
                />
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>IARC Age Rating</label>
                <select
                  value={contentRating}
                  onChange={(e) => setContentRating(normalizeIarcTier(e.target.value))}
                  className={`w-full px-3 min-h-[40px] rounded-xl border text-sm ${inputCls}`}
                >
                  <option value="3+">3+ (iOS 4+)</option>
                  <option value="7+">7+</option>
                  <option value="12+">12+</option>
                  <option value="16+">16+</option>
                  <option value="18+">18+</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-medium ${mutedCls}`}>
                Does this build contain ads? *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setContainsAds('no')}
                  className={`px-3 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer ${
                    containsAds === 'no'
                      ? isDark
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-600 text-emerald-900'
                      : `${subCls}`
                  }`}
                >
                  No ads (Ad-free)
                </button>
                <button
                  type="button"
                  onClick={() => setContainsAds('yes')}
                  className={`px-3 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer ${
                    containsAds === 'yes'
                      ? isDark
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-amber-50 border-amber-600 text-amber-900'
                      : `${subCls}`
                  }`}
                >
                  Contains ads
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={importing}
              className={`inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full text-xs font-semibold cursor-pointer ${accentBtn}`}
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
              <span>
                {importing
                  ? 'Downloading & Publishing...'
                  : `Import & Publish ${builderTarget === 'ios' ? 'iOS IPA' : 'Android APK'}`}
              </span>
            </button>
          </form>
        </>
      )}
    </div>
  );
}
