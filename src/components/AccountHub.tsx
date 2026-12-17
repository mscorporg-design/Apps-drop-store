import { useEffect, useState, type FormEvent } from 'react';
import {
  ExternalLink,
  Globe,
  LogOut,
  User,
} from 'lucide-react';
import type { AccountRole, AppListing, PlatformMode, PublicProfile } from '../types/app';
import { DeveloperConsoleView } from './DeveloperConsoleView';
import { PersonalProfilePanel } from './PersonalProfilePanel';

interface AccountHubProps {
  accountToken: string | null;
  accountProfile: PublicProfile | null;
  catalogApps?: AppListing[];
  primaryDomain: string;
  isDark: boolean;
  onAuthSuccess: (token: string, profile: PublicProfile) => void;
  onProfileUpdated: (profile: PublicProfile) => void;
  onLogout: () => void;
  onOpenUserSlug: (slug: string) => void;
  onOpenDeveloperSubdomain: (subdomain: string) => void;
  onOpenApp: (app: AppListing) => void;
  onInstallApk?: (app: AppListing) => void;
  onInstallIos?: (app: AppListing) => void;
  onAppsMutated: () => void;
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

function toPreviewSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function AccountHub({
  accountToken,
  accountProfile,
  catalogApps = [],
  primaryDomain,
  isDark,
  onAuthSuccess,
  onProfileUpdated,
  onLogout,
  onOpenUserSlug,
  onOpenDeveloperSubdomain,
  onOpenApp,
  onInstallApk,
  onInstallIos,
  onAppsMutated,
  onSubmitQuickReview,
}: AccountHubProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [role, setRole] = useState<AccountRole>('user');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [subdomainInput, setSubdomainInput] = useState('');
  const [bio, setBio] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [directoryDevs, setDirectoryDevs] = useState<PublicProfile[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<PublicProfile[]>([]);

  // Signed-in user state
  const [ownedApps, setOwnedApps] = useState<AppListing[]>([]);
  const [showUserEdit, setShowUserEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editBio, setEditBio] = useState('');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  useEffect(() => {
    fetch('/api/profiles/directory')
      .then((r) => r.json())
      .then((data) => {
        setDirectoryDevs(data.developers || []);
        setDirectoryUsers(data.users || []);
      })
      .catch(() => {});
  }, [accountProfile]);

  async function refreshMyAccount(token: string) {
    try {
      const res = await fetch('/api/accounts/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setOwnedApps(data.apps || []);
      if (data.profile) {
        onProfileUpdated(data.profile);
        setEditName(data.profile.displayName || '');
        setEditSlug(data.profile.slug || '');
        setEditBio(data.profile.bio || '');
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (accountToken && accountProfile) {
      setEditName(accountProfile.displayName);
      setEditSlug(accountProfile.slug);
      setEditBio(accountProfile.bio || '');
      refreshMyAccount(accountToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountToken]);

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        const res = await fetch('/api/accounts/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role,
            displayName,
            email,
            password,
            slug: slugInput || displayName,
            subdomain: role === 'developer' ? subdomainInput || slugInput || displayName : undefined,
            bio,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error || 'Could not create account.');
          return;
        }
        setPassword('');
        onAuthSuccess(data.token, data.profile);
      } else {
        const res = await fetch('/api/accounts/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error || 'Invalid credentials.');
          return;
        }
        setPassword('');
        onAuthSuccess(data.token, data.profile);
      }
    } catch {
      setAuthError('Network error while contacting server.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveUserProfile(e: FormEvent) {
    e.preventDefault();
    if (!accountToken) return;
    setProfileMsg('');
    setProfileErr('');
    try {
      const res = await fetch('/api/accounts/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountToken}`,
        },
        body: JSON.stringify({
          displayName: editName,
          slug: editSlug,
          bio: editBio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileErr(data.error || 'Failed to update profile.');
        return;
      }
      onProfileUpdated(data.profile);
      onAppsMutated();
      setProfileMsg('Personal profile updated.');
    } catch {
      setProfileErr('Unable to save profile.');
    }
  }

  const cardCls = isDark
    ? 'bg-[#1E1F22] border-white/10 text-[#E3E3E3]'
    : 'bg-white border-slate-200 text-slate-900';
  const inputCls = isDark
    ? 'bg-[#131314] border-white/10 text-white placeholder-[#9AA0A6] focus:ring-[#A8C7FA]'
    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:ring-slate-900';
  const mutedCls = isDark ? 'text-[#9AA0A6]' : 'text-slate-500';

  const previewSlug = toPreviewSlug(slugInput || displayName) || 'your-name';
  const previewSub = toPreviewSlug(subdomainInput || slugInput || displayName) || 'your-studio';

  // Signed-in views: Developer -> Google Play Console; User -> Personal Play Profile
  if (accountToken && accountProfile) {
    if (accountProfile.role === 'developer') {
      return (
        <DeveloperConsoleView
          accountToken={accountToken}
          accountProfile={accountProfile}
          ownedApps={ownedApps}
          primaryDomain={primaryDomain}
          isDark={isDark}
          onRefreshAccount={() => refreshMyAccount(accountToken)}
          onProfileUpdated={onProfileUpdated}
          onAppsMutated={onAppsMutated}
          onLogout={onLogout}
          onOpenDeveloperSubdomain={onOpenDeveloperSubdomain}
          onOpenApp={onOpenApp}
        />
      );
    }

    return (
      <div className="space-y-5">
        {showUserEdit && (
          <div className={`rounded-2xl border p-5 space-y-4 ${cardCls}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold">Personal Profile Settings</h2>
                <p className={`text-xs ${mutedCls}`}>
                  Update your name, personal slug (/{editSlug || accountProfile.slug}), or sign out.
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                  isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            <form onSubmit={handleSaveUserProfile} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Your Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className={`w-full px-3 min-h-[40px] rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputCls}`}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                    Profile Slug (/{editSlug || 'slug'})
                  </label>
                  <input
                    type="text"
                    required
                    value={editSlug}
                    onChange={(e) => setEditSlug(toPreviewSlug(e.target.value))}
                    className={`w-full px-3 min-h-[40px] rounded-xl border text-sm font-mono focus:outline-none focus:ring-2 ${inputCls}`}
                  />
                </div>
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Bio</label>
                <input
                  type="text"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Short bio..."
                  className={`w-full px-3 min-h-[40px] rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputCls}`}
                />
              </div>

              {profileMsg && <p className="text-xs text-emerald-400">{profileMsg}</p>}
              {profileErr && <p className="text-xs text-red-400">{profileErr}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className={`px-4 min-h-[38px] rounded-full text-xs font-semibold cursor-pointer ${
                    isDark ? 'bg-[#A8C7FA] text-[#041E49]' : 'bg-slate-900 text-white'
                  }`}
                >
                  Save Profile
                </button>
                <button
                  type="button"
                  onClick={() => setShowUserEdit(false)}
                  className={`px-4 min-h-[38px] rounded-full text-xs font-medium cursor-pointer ${mutedCls}`}
                >
                  Done
                </button>
              </div>
            </form>
          </div>
        )}

        <PersonalProfilePanel
          profile={accountProfile}
          savedApps={ownedApps}
          catalogApps={catalogApps}
          platform={isDark ? 'android' : 'ios'}
          isOwnAccount={true}
          onSelectApp={onOpenApp}
          onInstallApk={(app) => (onInstallApk ? onInstallApk(app) : onOpenApp(app))}
          onInstallIos={(app) => (onInstallIos ? onInstallIos(app) : onOpenApp(app))}
          onOpenUserSlug={onOpenUserSlug}
          onToggleEdit={() => setShowUserEdit((v) => !v)}
          editOpen={showUserEdit}
          onSubmitQuickReview={onSubmitQuickReview}
        />

        {!showUserEdit && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={onLogout}
              className={`inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full border text-xs font-medium cursor-pointer ${
                isDark ? 'border-white/10 text-[#9AA0A6] hover:bg-white/5' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out of {accountProfile.displayName}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // Signed-out Registration / Sign In + Profile Directory
  return (
    <div className="space-y-5">
      <div className={`rounded-2xl border p-5 space-y-4 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">
              User & Developer Accounts
            </h2>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Users get a main-domain slug (<span className="font-mono">/your-slug</span>); Developers get Play Console & subdomain (<span className="font-mono">studio.{primaryDomain}</span>).
            </p>
          </div>
          <div className={`flex p-1 rounded-xl ${isDark ? 'bg-[#131314]' : 'bg-slate-100'}`}>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError('');
              }}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                authMode === 'register'
                  ? isDark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-white text-slate-900 shadow-sm'
                  : mutedCls
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
              }}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                authMode === 'login'
                  ? isDark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-white text-slate-900 shadow-sm'
                  : mutedCls
              }`}
            >
              Sign In
            </button>
          </div>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-3">
          {authMode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('user')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    role === 'user'
                      ? isDark
                        ? 'bg-[#004A77]/40 border-[#A8C7FA] text-white'
                        : 'bg-blue-50 border-[#007AFF] text-slate-900'
                      : isDark
                      ? 'bg-[#131314] border-white/10 text-[#C4C7C5]'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <User className="w-4 h-4" />
                    <span>Personal User Profile</span>
                  </div>
                  <p className={`text-[11px] mt-1 font-mono truncate ${mutedCls}`}>
                    /{previewSlug}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('developer')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    role === 'developer'
                      ? isDark
                        ? 'bg-[#004A77]/40 border-[#A8C7FA] text-white'
                        : 'bg-emerald-50 border-[#01875F] text-slate-900'
                      : isDark
                      ? 'bg-[#131314] border-white/10 text-[#C4C7C5]'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Globe className="w-4 h-4" />
                    <span>Developer Console</span>
                  </div>
                  <p className={`text-[11px] mt-1 font-mono truncate ${mutedCls}`}>
                    {previewSub}.{primaryDomain}
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder={role === 'developer' ? 'Developer / Studio Name *' : 'Your Name *'}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className={`px-3 min-h-[42px] rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputCls}`}
                />
                {role === 'developer' ? (
                  <input
                    type="text"
                    placeholder="Subdomain (e.g. hisabpro)"
                    value={subdomainInput}
                    onChange={(e) => setSubdomainInput(e.target.value)}
                    className={`px-3 min-h-[42px] rounded-xl border text-sm font-mono focus:outline-none focus:ring-2 ${inputCls}`}
                  />
                ) : (
                  <input
                    type="text"
                    placeholder="Profile Slug (e.g. syed-zeeshan)"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    className={`px-3 min-h-[42px] rounded-xl border text-sm font-mono focus:outline-none focus:ring-2 ${inputCls}`}
                  />
                )}
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="email"
              required
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`px-3 min-h-[42px] rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputCls}`}
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (min 6 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`px-3 min-h-[42px] rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputCls}`}
            />
          </div>

          {authMode === 'register' && (
            <input
              type="text"
              placeholder={role === 'developer' ? 'Studio bio (optional)' : 'Short bio (optional)'}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={`w-full px-3 min-h-[42px] rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputCls}`}
            />
          )}

          {authError && <p className="text-xs text-red-400">{authError}</p>}

          <button
            type="submit"
            disabled={authBusy}
            className={`w-full sm:w-auto px-6 min-h-[42px] rounded-full text-sm font-semibold transition-colors cursor-pointer ${
              isDark ? 'bg-[#A8C7FA] hover:bg-[#8AB4F8] text-[#041E49]' : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            {authBusy
              ? 'Please wait...'
              : authMode === 'register'
              ? role === 'developer'
                ? 'Open Play Console Studio'
                : 'Create Personal Profile'
              : 'Sign In'}
          </button>
        </form>
      </div>

      {/* Live Public Directory of User Slugs & Developer Subdomains */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`rounded-2xl border p-4 space-y-2.5 ${cardCls}`}>
          <h3 className="font-display text-sm font-semibold">Developer Subdomains (Play Console)</h3>
          <div className="divide-y divide-white/10">
            {directoryDevs.map((dev) => (
              <button
                key={dev.id}
                type="button"
                onClick={() => dev.subdomain && onOpenDeveloperSubdomain(dev.subdomain)}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{dev.displayName}</p>
                  <p className={`text-xs font-mono truncate ${isDark ? 'text-[#A8C7FA]' : 'text-[#01875F]'}`}>
                    {dev.subdomain}.{primaryDomain}
                  </p>
                </div>
                <ExternalLink className={`w-4 h-4 shrink-0 ${mutedCls}`} />
              </button>
            ))}
          </div>
        </div>

        <div className={`rounded-2xl border p-4 space-y-2.5 ${cardCls}`}>
          <h3 className="font-display text-sm font-semibold">Personal User Profiles</h3>
          <div className="divide-y divide-white/10">
            {directoryUsers.map((usr) => (
              <button
                key={usr.id}
                type="button"
                onClick={() => onOpenUserSlug(usr.slug)}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{usr.displayName}</p>
                  <p className={`text-xs font-mono truncate ${isDark ? 'text-[#A8C7FA]' : 'text-[#007AFF]'}`}>
                    /{usr.slug}
                  </p>
                </div>
                <ExternalLink className={`w-4 h-4 shrink-0 ${mutedCls}`} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
