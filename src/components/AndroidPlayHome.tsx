import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Calculator,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Download,
  Film,
  GraduationCap,
  Heart,
  LayoutGrid,
  MessageSquare,
  Navigation,
  Palette,
  Receipt,
  Search,
  Shapes,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smile,
  Star,
  TrendingUp,
  User,
  Users,
  Video,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppListing, PublicProfile } from '../types/app';
import { formatDownloads, normalizeIarcTier } from '../utils/platform';
import kidsHeroImg from '../assets/images/kids_teacher_approved_hero_1797499602530.jpg';
import { AppImage } from './AppImage';
import { AccountHub } from './AccountHub';

export type PlayTab = 'apps' | 'search' | 'you';
type AppsSection = 'for_you' | 'top_charts' | 'kids' | 'categories';
type ChartSortMode = 'top_free' | 'top_rated' | 'newest';
type KidsAgeBucket = 'all' | 'up_to_5' | '6_to_8' | '9_to_12';

interface AndroidPlayHomeProps {
  apps: AppListing[];
  activeTab: PlayTab;
  onTabChange: (tab: PlayTab) => void;
  onSelectApp: (app: AppListing) => void;
  onInstallApk: (app: AppListing) => void;
  onOpenShare: (app: AppListing) => void;
  onSwitchToIos: () => void;
  onOpenAdmin: () => void;
  primaryDomain: string;
  accountToken: string | null;
  accountProfile: PublicProfile | null;
  onAuthSuccess: (token: string, profile: PublicProfile) => void;
  onProfileUpdated: (profile: PublicProfile) => void;
  onAccountLogout: () => void;
  onOpenUserSlug: (slug: string) => void;
  onOpenDeveloperSubdomain: (subdomain: string) => void;
  onAppsMutated: () => void;
  onSubmitQuickReview?: (
    slug: string,
    payload: {
      author: string;
      rating: number;
      title: string;
      body: string;
      deviceModel: string;
      platform: 'android' | 'ios';
    }
  ) => Promise<void>;
}

const EXPLORE_CATEGORIES = [
  { label: 'Business', icon: Briefcase, color: 'text-[#60A5FA]' },
  { label: 'Finance', icon: Wallet, color: 'text-[#34D399]' },
  { label: 'Productivity', icon: TrendingUp, color: 'text-[#FBBF24]' },
  { label: 'Utilities', icon: Wrench, color: 'text-[#A78BFA]' },
  { label: 'POS & Billing', icon: Receipt, color: 'text-[#F472B6]' },
  { label: 'Accounting', icon: Calculator, color: 'text-[#38BDF8]' },
];

const PLAY_CATEGORIES: { label: string; icon: LucideIcon }[] = [
  { label: 'Android Auto', icon: Navigation },
  { label: 'Art & Design', icon: Palette },
  { label: 'Auto & Vehicles', icon: Car },
  { label: 'Beauty', icon: Smile },
  { label: 'Books & Reference', icon: BookOpen },
  { label: 'Business', icon: Briefcase },
  { label: 'Comics', icon: Shapes },
  { label: 'Communication', icon: MessageSquare },
  { label: 'Dating', icon: Heart },
  { label: 'Education', icon: GraduationCap },
  { label: 'Entertainment', icon: Film },
  { label: 'Finance', icon: Wallet },
  { label: 'Productivity', icon: TrendingUp },
  { label: 'Shopping', icon: ShoppingBag },
  { label: 'Social', icon: Users },
  { label: 'Tools', icon: Wrench },
  { label: 'Utilities', icon: Calculator },
  { label: 'Video Players & Editors', icon: Video },
];

const CHART_MODE_LABELS: Record<ChartSortMode, string> = {
  top_free: 'Top free',
  top_rated: 'Top rated',
  newest: 'Newest',
};

export function AndroidPlayHome({
  apps,
  activeTab,
  onTabChange,
  onSelectApp,
  onInstallApk,
  onOpenShare,
  onSwitchToIos,
  onOpenAdmin,
  primaryDomain,
  accountToken,
  accountProfile,
  onAuthSuccess,
  onProfileUpdated,
  onAccountLogout,
  onOpenUserSlug,
  onOpenDeveloperSubdomain,
  onAppsMutated,
  onSubmitQuickReview,
}: AndroidPlayHomeProps) {
  const [appsSection, setAppsSection] = useState<AppsSection>('for_you');
  const [chipFilter, setChipFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Top Charts state
  const [chartSort, setChartSort] = useState<ChartSortMode>('top_free');
  const [chartCategory, setChartCategory] = useState<string>('all');
  const [openChartMenu, setOpenChartMenu] = useState<'sort' | 'category' | null>(null);

  // Kids state
  const [kidsAge, setKidsAge] = useState<KidsAgeBucket>('all');
  const [showTeacherInfo, setShowTeacherInfo] = useState(false);
  const [kidsBannerError, setKidsBannerError] = useState(false);

  // Categories drill-in state
  const [activeCategoryList, setActiveCategoryList] = useState<string | null>(null);

  const featuredApp = apps[0] || null;

  const availableCategories = useMemo(() => {
    return Array.from(new Set(apps.map((a) => a.category).filter(Boolean)));
  }, [apps]);

  const mergedCategories = useMemo(() => {
    const known = new Set(PLAY_CATEGORIES.map((c) => c.label.toLowerCase()));
    const extras = availableCategories
      .filter((c) => !known.has(c.toLowerCase()))
      .map((label) => ({ label, icon: LayoutGrid }));
    return [...PLAY_CATEGORIES, ...extras];
  }, [availableCategories]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const app of apps) {
      const key = app.category.toLowerCase();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [apps]);

  const filteredApps = useMemo(() => {
    if (chipFilter === 'all') return apps;
    return apps.filter((a) => a.category.toLowerCase() === chipFilter.toLowerCase());
  }, [apps, chipFilter]);

  const topChartsApps = useMemo(() => {
    const base =
      chartCategory === 'all'
        ? [...apps]
        : apps.filter((a) => a.category.toLowerCase() === chartCategory.toLowerCase());
    if (chartSort === 'top_rated') {
      return base.sort((a, b) => b.ratingAverage - a.ratingAverage || b.downloads - a.downloads);
    }
    if (chartSort === 'newest') {
      return base.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return base.sort((a, b) => b.downloads - a.downloads || b.ratingAverage - a.ratingAverage);
  }, [apps, chartCategory, chartSort]);

  const kidsApps = useMemo(() => {
    return apps.filter((a) => {
      const tier = normalizeIarcTier(a.contentRating);
      if (kidsAge === 'up_to_5' || kidsAge === '6_to_8') {
        return tier === '3+';
      }
      if (kidsAge === '9_to_12') {
        return tier === '3+' || tier === '7+';
      }
      return tier === '3+' || tier === '7+';
    });
  }, [apps, kidsAge]);

  const categoryDrillApps = useMemo(() => {
    if (!activeCategoryList) return [];
    return apps.filter((a) => a.category.toLowerCase() === activeCategoryList.toLowerCase());
  }, [apps, activeCategoryList]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((a) => {
      const matchesCat =
        !selectedCategory ||
        a.category.toLowerCase().includes(selectedCategory.toLowerCase()) ||
        (selectedCategory === 'POS & Billing' &&
          `${a.name} ${a.subtitle} ${a.shortDescription}`.toLowerCase().includes('pos')) ||
        (selectedCategory === 'Accounting' &&
          `${a.name} ${a.subtitle} ${a.shortDescription}`.toLowerCase().includes('khata'));

      if (!matchesCat) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.developer.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.bundleId.toLowerCase().includes(q)
      );
    });
  }, [apps, searchQuery, selectedCategory]);

  function openSection(section: AppsSection) {
    setAppsSection(section);
    setOpenChartMenu(null);
    if (section !== 'categories') {
      setActiveCategoryList(null);
    }
  }

  return (
    <div
      className="min-h-[calc(100vh-52px)] bg-[#131314] text-[#E3E3E3] pb-20"
      onClick={() => {
        if (openChartMenu) setOpenChartMenu(null);
      }}
    >
      {/* Desktop Top Sub-Navigation */}
      <div className="hidden md:block border-b border-white/10 bg-[#1A1B1E]">
        <div className="max-w-5xl mx-auto px-6 flex items-center justify-between h-12">
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'apps', label: 'Apps', icon: LayoutGrid },
                { id: 'search', label: 'Search', icon: Search },
                { id: 'you', label: 'You', icon: User },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onTabChange(t.id);
                    if (t.id === 'apps') setAppsSection('for_you');
                  }}
                  className={`inline-flex items-center gap-2 px-4 min-h-[36px] rounded-full text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#004A77] text-[#C2E7FF]'
                      : 'text-[#C4C7C5] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          <span className="text-xs text-[#9AA0A6]">Direct Android APK Storefront</span>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-6">
        {/* TAB 1: APPS */}
        {activeTab === 'apps' && (
          <>
            {/* Quick Play Store Sub-View Chips */}
            {appsSection === 'for_you' && (
              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setAppsSection('for_you');
                    setChipFilter('all');
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chipFilter === 'all'
                      ? 'bg-[#004A77] border-[#004A77] text-[#C2E7FF]'
                      : 'bg-[#1E1F22] border-white/10 text-[#E3E3E3] hover:bg-[#28292C]'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>For you</span>
                </button>

                <button
                  type="button"
                  onClick={() => openSection('top_charts')}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium border bg-[#1E1F22] border-white/10 text-[#E3E3E3] hover:bg-[#28292C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Top charts</span>
                </button>

                <button
                  type="button"
                  onClick={() => openSection('kids')}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium border bg-[#1E1F22] border-white/10 text-[#E3E3E3] hover:bg-[#28292C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Smile className="w-3.5 h-3.5" />
                  <span>Kids</span>
                </button>

                <button
                  type="button"
                  onClick={() => openSection('categories')}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium border bg-[#1E1F22] border-white/10 text-[#E3E3E3] hover:bg-[#28292C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Categories</span>
                </button>

                {availableCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setChipFilter(cat)}
                    className={`inline-flex items-center px-4 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chipFilter === cat
                        ? 'bg-[#004A77] border-[#004A77] text-[#C2E7FF]'
                        : 'bg-[#1E1F22] border-white/10 text-[#E3E3E3] hover:bg-[#28292C]'
                    }`}
                  >
                    <span>{cat}</span>
                  </button>
                ))}
              </div>
            )}

            {/* SUB-VIEW 1: FOR YOU */}
            {appsSection === 'for_you' && (
              <>
                {featuredApp && (
                  <section className="rounded-3xl overflow-hidden bg-[#1E1F22] border border-white/8">
                    <div
                      onClick={() => onSelectApp(featuredApp)}
                      className="relative h-56 sm:h-72 w-full overflow-hidden cursor-pointer group bg-gradient-to-br from-[#0F2D7A] via-[#172554] to-[#064E3B]"
                    >
                      <AppImage
                        src={featuredApp.screenshots[1] || featuredApp.screenshots[0]}
                        alt={`${featuredApp.name} featured preview`}
                        className="w-full h-full object-cover object-center opacity-85 group-hover:scale-[1.02] transition-transform duration-300"
                        fallbackLabel={featuredApp.name}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#131314] via-[#131314]/55 to-transparent" />

                      <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-6 sm:right-6">
                        <p className="text-xs font-medium text-[#A8C7FA] mb-1">
                          Featured release · v{featuredApp.versionName}
                        </p>
                        <h1 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug text-balance">
                          {featuredApp.name} — {featuredApp.subtitle}
                        </h1>
                      </div>
                    </div>

                    <div className="p-4 sm:px-6 flex items-center justify-between gap-4 bg-[#1E1F22]">
                      <button
                        type="button"
                        onClick={() => onSelectApp(featuredApp)}
                        className="flex items-center gap-3.5 min-w-0 text-left cursor-pointer"
                      >
                        <AppImage
                          src={featuredApp.iconUrl}
                          alt={featuredApp.name}
                          className="w-12 h-12 rounded-2xl object-cover shrink-0 border border-white/10"
                          fallbackLabel={featuredApp.name}
                        />
                        <div className="min-w-0">
                          <p className="text-sm sm:text-base font-semibold text-white truncate">
                            {featuredApp.name}
                          </p>
                          <p className="text-xs text-[#C4C7C5] truncate tabular-nums">
                            {featuredApp.category} · {featuredApp.ratingAverage.toFixed(1)} ★ ·{' '}
                            {featuredApp.containsAds ? 'Contains ads' : 'No ads'} ·{' '}
                            {featuredApp.apkSizeMb ? `${featuredApp.apkSizeMb} MB` : 'Direct APK'}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {featuredApp.apkFileName && featuredApp.apkDownloadUrl ? (
                          <button
                            type="button"
                            onClick={() => onInstallApk(featuredApp)}
                            className="px-5 min-h-[40px] rounded-full bg-[#A8C7FA] hover:bg-[#8AB4F8] text-[#041E49] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Install
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectApp(featuredApp)}
                            className="px-5 min-h-[40px] rounded-full bg-[#28292C] hover:bg-[#35373B] text-[#E3E3E3] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                          >
                            View
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-semibold text-[#E3E3E3]">
                      Suggested for you
                    </h2>
                    <span className="text-xs text-[#9AA0A6] tabular-nums">
                      {filteredApps.length} {filteredApps.length === 1 ? 'app' : 'apps'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {filteredApps.map((item) => (
                      <div
                        key={item.slug}
                        className="flex items-center justify-between gap-3 p-3 rounded-2xl hover:bg-[#1E1F22] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectApp(item)}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <AppImage
                            src={item.iconUrl}
                            alt={item.name}
                            className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-white/10"
                            fallbackLabel={item.name}
                          />
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm sm:text-base font-medium text-[#E3E3E3] truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-[#C4C7C5] truncate">
                              {item.category} ·{' '}
                              {item.developerSlug ? (
                                <span
                                  role="link"
                                  tabIndex={0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenDeveloperSubdomain(item.developerSlug!);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.stopPropagation();
                                      onOpenDeveloperSubdomain(item.developerSlug!);
                                    }
                                  }}
                                  className="text-[#A8C7FA] hover:underline"
                                >
                                  {item.developer}
                                </span>
                              ) : (
                                item.developer
                              )}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-[#9AA0A6] tabular-nums pt-0.5">
                              <span className="inline-flex items-center gap-0.5">
                                <span>{item.ratingAverage.toFixed(1)}</span>
                                <Star className="w-3 h-3 fill-[#9AA0A6] text-[#9AA0A6]" />
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{item.apkSizeMb ? `${item.apkSizeMb} MB` : 'APK'}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.containsAds ? 'Contains ads' : 'No ads'}</span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.apkFileName && item.apkDownloadUrl && (
                            <button
                              type="button"
                              onClick={() => onInstallApk(item)}
                              className="px-4 min-h-[38px] rounded-full bg-[#004A77] hover:bg-[#005B91] text-[#C2E7FF] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Install
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenShare(item)}
                            aria-label={`Share ${item.name}`}
                            className="min-w-[38px] min-h-[38px] rounded-full text-[#C4C7C5] hover:bg-[#28292C] flex items-center justify-center cursor-pointer"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* SUB-VIEW 2: TOP CHARTS (Screenshot 1) */}
            {appsSection === 'top_charts' && (
              <section className="space-y-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openSection('for_you')}
                    aria-label="Back to For you"
                    className="min-w-[44px] min-h-[44px] -ml-2 rounded-full flex items-center justify-center text-[#E3E3E3] hover:bg-white/10 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h1 className="font-display text-xl sm:text-2xl font-medium text-[#E3E3E3]">
                    Top Charts
                  </h1>
                </div>

                {/* Filter Dropdown Controls */}
                <div className="flex items-center gap-2.5 flex-wrap relative">
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenChartMenu(openChartMenu === 'sort' ? null : 'sort')
                      }
                      className="inline-flex items-center gap-2 px-4 min-h-[38px] rounded-lg bg-[#004A77] text-[#C2E7FF] text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>{CHART_MODE_LABELS[chartSort]}</span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    {openChartMenu === 'sort' && (
                      <div className="absolute left-0 mt-1.5 w-48 rounded-2xl bg-[#28292C] border border-white/10 shadow-2xl py-1.5 z-30">
                        {(['top_free', 'top_rated', 'newest'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              setChartSort(mode);
                              setOpenChartMenu(null);
                            }}
                            className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between text-[#E3E3E3] hover:bg-white/8 cursor-pointer"
                          >
                            <span>{CHART_MODE_LABELS[mode]}</span>
                            {chartSort === mode && <Check className="w-4 h-4 text-[#A8C7FA]" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenChartMenu(openChartMenu === 'category' ? null : 'category')
                      }
                      className={`inline-flex items-center gap-2 px-4 min-h-[38px] rounded-lg border text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer ${
                        chartCategory !== 'all'
                          ? 'bg-[#004A77] border-[#004A77] text-[#C2E7FF]'
                          : 'bg-[#1E1F22] border-white/20 text-[#E3E3E3] hover:bg-[#28292C]'
                      }`}
                    >
                      <span>{chartCategory === 'all' ? 'Categories' : chartCategory}</span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    {openChartMenu === 'category' && (
                      <div className="absolute left-0 mt-1.5 w-52 max-h-64 overflow-y-auto rounded-2xl bg-[#28292C] border border-white/10 shadow-2xl py-1.5 z-30">
                        <button
                          type="button"
                          onClick={() => {
                            setChartCategory('all');
                            setOpenChartMenu(null);
                          }}
                          className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between text-[#E3E3E3] hover:bg-white/8 cursor-pointer"
                        >
                          <span>All categories</span>
                          {chartCategory === 'all' && <Check className="w-4 h-4 text-[#A8C7FA]" />}
                        </button>
                        {availableCategories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setChartCategory(cat);
                              setOpenChartMenu(null);
                            }}
                            className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between text-[#E3E3E3] hover:bg-white/8 cursor-pointer"
                          >
                            <span>{cat}</span>
                            {chartCategory === cat && <Check className="w-4 h-4 text-[#A8C7FA]" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Numbered Leaderboard Rows */}
                {topChartsApps.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#1E1F22] text-center text-sm text-[#9AA0A6]">
                    No apps match this Top Charts filter yet.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {topChartsApps.map((item, idx) => (
                      <div
                        key={item.slug}
                        className="flex items-center justify-between gap-3 py-3.5 px-1 hover:bg-[#1E1F22]/70 rounded-2xl transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectApp(item)}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="w-6 text-center text-sm font-medium text-[#9AA0A6] tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <AppImage
                            src={item.iconUrl}
                            alt={item.name}
                            className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-white/10"
                            fallbackLabel={item.name}
                          />
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm sm:text-base font-medium text-[#E3E3E3] truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-[#C4C7C5] truncate">
                              {item.category} · {item.developer}
                            </p>
                            <p className="text-xs text-[#9AA0A6] tabular-nums truncate">
                              {item.ratingAverage.toFixed(1)} ★ ·{' '}
                              {item.apkSizeMb ? `${item.apkSizeMb} MB` : 'Direct APK'} ·{' '}
                              {item.containsAds ? 'Contains ads' : 'No ads'} ·{' '}
                              {formatDownloads(item.downloads)} installs
                            </p>
                          </div>
                        </button>

                        {item.apkFileName && item.apkDownloadUrl ? (
                          <button
                            type="button"
                            onClick={() => onInstallApk(item)}
                            className="px-4 min-h-[38px] rounded-full bg-[#004A77] hover:bg-[#005B91] text-[#C2E7FF] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Install
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectApp(item)}
                            className="px-4 min-h-[38px] rounded-full bg-[#1E1F22] hover:bg-[#28292C] text-[#E3E3E3] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            View
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* SUB-VIEW 3: KIDS (Teacher Approved, Screenshot 2) */}
            {appsSection === 'kids' && (
              <section className="space-y-6">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openSection('for_you')}
                    aria-label="Back to For you"
                    className="min-w-[44px] min-h-[44px] -ml-2 rounded-full flex items-center justify-center text-[#E3E3E3] hover:bg-white/10 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h1 className="font-display text-xl sm:text-2xl font-medium text-[#E3E3E3]">
                    Kids
                  </h1>
                </div>

                {/* Teacher Approved Hero Banner */}
                <div className="rounded-3xl bg-[#1E1F22]/70 border border-white/8 overflow-hidden text-center pb-6">
                  <div className="relative h-48 sm:h-60 w-full bg-gradient-to-b from-[#1A2E22] to-[#131314] overflow-hidden">
                    {!kidsBannerError ? (
                      <img
                        src={kidsHeroImg}
                        alt="Teacher Approved kids artwork"
                        referrerPolicy="no-referrer"
                        onError={() => setKidsBannerError(true)}
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ShieldCheck className="w-16 h-16 text-[#34D399]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1E1F22]/90 via-transparent to-transparent" />
                  </div>

                  <div className="px-6 -mt-2 relative space-y-4 max-w-md mx-auto">
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white leading-tight text-balance">
                      Everything here is Teacher Approved
                    </h2>
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowTeacherInfo((v) => !v)}
                        className="px-6 min-h-[40px] rounded-full bg-[#A8C7FA] hover:bg-[#8AB4F8] text-[#041E49] text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {showTeacherInfo ? 'Hide details' : 'Learn more'}
                      </button>
                    </div>

                    {showTeacherInfo && (
                      <div className="p-4 rounded-2xl bg-[#131314] border border-white/10 text-left text-xs sm:text-sm text-[#C4C7C5] leading-relaxed space-y-1.5">
                        <p className="font-semibold text-white">Teacher Approved Family Standards</p>
                        <p>
                          Apps shown here carry IARC 3+ or 7+ age ratings, explicit Ads/No-Ads declarations, and verified HTTPS APK/IPA packages.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Browse by Age Chips */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-medium text-[#E3E3E3]">
                      Browse by age
                    </h2>
                    {kidsAge !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setKidsAge('all')}
                        className="text-xs text-[#A8C7FA] hover:underline cursor-pointer"
                      >
                        Show all ages
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {(
                      [
                        { id: 'up_to_5', label: 'Ages up to 5' },
                        { id: '6_to_8', label: 'Ages 6-8' },
                        { id: '9_to_12', label: 'Ages 9-12' },
                      ] as const
                    ).map((bucket) => {
                      const active = kidsAge === bucket.id;
                      return (
                        <button
                          key={bucket.id}
                          type="button"
                          onClick={() => setKidsAge(active ? 'all' : bucket.id)}
                          className={`px-4 min-h-[40px] rounded-lg border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#004A77] border-[#004A77] text-[#C2E7FF]'
                              : 'bg-transparent border-white/25 text-[#E3E3E3] hover:bg-white/5'
                          }`}
                        >
                          {bucket.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Family & Kids-Safe Apps */}
                <div className="space-y-3">
                  <h3 className="text-sm font-medium text-[#9AA0A6]">
                    Family-safe apps ({kidsApps.length})
                  </h3>
                  {kidsApps.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-[#1E1F22] text-sm text-[#9AA0A6] text-center">
                      No 3+ or 7+ rated apps match this age group yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {kidsApps.map((item) => (
                        <button
                          key={item.slug}
                          type="button"
                          onClick={() => onSelectApp(item)}
                          className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#1E1F22] hover:bg-[#28292C] text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <AppImage
                              src={item.iconUrl}
                              alt={item.name}
                              className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-white/10"
                              fallbackLabel={item.name}
                            />
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-sm sm:text-base font-medium text-white truncate">
                                {item.name}
                              </p>
                              <p className="text-xs text-[#C4C7C5] truncate">
                                Rated for {normalizeIarcTier(item.contentRating)} ·{' '}
                                {item.containsAds ? 'Contains ads' : 'No ads'}
                              </p>
                              <p className="text-xs text-[#9AA0A6] truncate">
                                {item.category} · {item.ratingAverage.toFixed(1)} ★
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#9AA0A6] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* SUB-VIEW 4: CATEGORIES (Screenshot 3) */}
            {appsSection === 'categories' && (
              <section className="space-y-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeCategoryList) {
                        setActiveCategoryList(null);
                      } else {
                        openSection('for_you');
                      }
                    }}
                    aria-label={activeCategoryList ? 'Back to Categories' : 'Back to For you'}
                    className="min-w-[44px] min-h-[44px] -ml-2 rounded-full flex items-center justify-center text-[#E3E3E3] hover:bg-white/10 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h1 className="font-display text-xl sm:text-2xl font-medium text-[#E3E3E3]">
                    {activeCategoryList || 'Categories'}
                  </h1>
                </div>

                {!activeCategoryList ? (
                  <div className="divide-y divide-white/5">
                    {mergedCategories.map((cat) => {
                      const Icon = cat.icon;
                      const count = categoryCounts.get(cat.label.toLowerCase()) || 0;
                      return (
                        <button
                          key={cat.label}
                          type="button"
                          onClick={() => setActiveCategoryList(cat.label)}
                          className="w-full flex items-center justify-between gap-4 px-2 py-3.5 min-h-[54px] text-left hover:bg-[#1E1F22] rounded-xl transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-5 min-w-0">
                            <Icon className="w-5 h-5 text-[#C4C7C5] shrink-0" />
                            <span className="text-sm sm:text-base font-normal text-[#E3E3E3] truncate">
                              {cat.label}
                            </span>
                          </div>
                          {count > 0 && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#9AA0A6] tabular-nums shrink-0">
                              <span>{count}</span>
                              <ChevronRight className="w-4 h-4" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {categoryDrillApps.length === 0 ? (
                      <div className="p-8 rounded-2xl bg-[#1E1F22] text-center space-y-3">
                        <p className="text-sm text-[#9AA0A6]">
                          No apps hosted in {activeCategoryList} yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveCategoryList(null)}
                          className="px-4 min-h-[38px] rounded-full bg-[#28292C] text-xs font-medium text-[#E3E3E3] cursor-pointer"
                        >
                          Browse all categories
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {categoryDrillApps.map((item) => (
                          <button
                            key={item.slug}
                            type="button"
                            onClick={() => onSelectApp(item)}
                            className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#1E1F22]/70 hover:bg-[#1E1F22] text-left transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <AppImage
                                src={item.iconUrl}
                                alt={item.name}
                                className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-white/10"
                                fallbackLabel={item.name}
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[#E3E3E3] truncate">
                                  {item.name}
                                </p>
                                <p className="text-xs text-[#C4C7C5] truncate">
                                  {item.developer} · {item.containsAds ? 'Contains ads' : 'No ads'}
                                </p>
                                <p className="text-xs text-[#9AA0A6] tabular-nums mt-0.5">
                                  {item.ratingAverage.toFixed(1)} ★ ·{' '}
                                  {item.apkSizeMb ? `${item.apkSizeMb} MB` : 'APK'}
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#9AA0A6] shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* TAB 2: SEARCH */}
        {activeTab === 'search' && (
          <div className="space-y-6">
            <div className="flex items-center gap-3 px-4 h-12 rounded-full bg-[#28292C] border border-white/5 focus-within:ring-2 focus-within:ring-[#A8C7FA]">
              <Search className="w-5 h-5 text-[#C4C7C5] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search apps, packages & developers"
                aria-label="Search apps"
                className="flex-1 bg-transparent text-sm text-white placeholder-[#9AA0A6] focus:outline-none"
              />
              {(searchQuery || selectedCategory) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory(null);
                  }}
                  aria-label="Clear search"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[#C4C7C5] hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#E3E3E3]">
                  Explore categories
                </h2>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="text-xs text-[#A8C7FA] hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {EXPLORE_CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const active = selectedCategory === cat.label;
                  return (
                    <button
                      key={cat.label}
                      type="button"
                      onClick={() => setSelectedCategory(active ? null : cat.label)}
                      className={`flex items-center justify-between px-4 min-h-[60px] rounded-xl transition-colors text-left cursor-pointer ${
                        active
                          ? 'bg-[#004A77] text-[#C2E7FF]'
                          : 'bg-[#1E1F22] hover:bg-[#28292C] text-[#E3E3E3]'
                      }`}
                    >
                      <span className="text-sm font-medium truncate pr-2">{cat.label}</span>
                      <Icon className={`w-6 h-6 shrink-0 ${active ? 'text-[#C2E7FF]' : cat.color}`} />
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-base font-semibold text-[#E3E3E3]">
                {selectedCategory ? `${selectedCategory} apps` : searchQuery ? 'Search results' : 'All hosted apps'}
              </h2>
              {searchResults.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#1E1F22] text-sm text-[#9AA0A6] text-center">
                  No matching apps found. Try clearing your filter or upload a new build in Admin.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {searchResults.map((item) => (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() => onSelectApp(item)}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#1E1F22]/60 hover:bg-[#1E1F22] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <AppImage
                          src={item.iconUrl}
                          alt={item.name}
                          className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-white/10"
                          fallbackLabel={item.name}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#E3E3E3] truncate">{item.name}</p>
                          <p className="text-xs text-[#C4C7C5] truncate">{item.subtitle}</p>
                          <p className="text-xs text-[#9AA0A6] tabular-nums mt-0.5">
                            {item.ratingAverage.toFixed(1)} ★ · {item.apkSizeMb ? `${item.apkSizeMb} MB` : 'APK'} ·{' '}
                            {item.containsAds ? 'Contains ads' : 'No ads'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#9AA0A6] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: YOU */}
        {activeTab === 'you' && (
          <div className="space-y-6">
            <AccountHub
              accountToken={accountToken}
              accountProfile={accountProfile}
              catalogApps={apps}
              primaryDomain={primaryDomain}
              isDark={true}
              onAuthSuccess={onAuthSuccess}
              onProfileUpdated={onProfileUpdated}
              onLogout={onAccountLogout}
              onOpenUserSlug={onOpenUserSlug}
              onOpenDeveloperSubdomain={onOpenDeveloperSubdomain}
              onOpenApp={onSelectApp}
              onInstallApk={onInstallApk}
              onAppsMutated={onAppsMutated}
              onSubmitQuickReview={onSubmitQuickReview}
            />

            {accountProfile?.role !== 'user' && (
              <section className="bg-[#1E1F22] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#E3E3E3]">
                    Ready to install on Android
                  </h2>
                  <span className="text-xs text-[#9AA0A6] tabular-nums">
                    {apps.length} {apps.length === 1 ? 'app' : 'apps'}
                  </span>
                </div>
                <div className="divide-y divide-white/5">
                  {apps.map((item) => (
                    <div key={item.slug} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectApp(item)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <AppImage
                          src={item.iconUrl}
                          alt={item.name}
                          className="w-12 h-12 rounded-xl object-cover shrink-0"
                          fallbackLabel={item.name}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{item.name}</p>
                          <p className="text-xs text-[#9AA0A6] tabular-nums">
                            v{item.versionName} · {item.apkSizeMb ? `${item.apkSizeMb} MB` : 'No APK'} ·{' '}
                            {item.containsAds ? 'Contains ads' : 'No ads'}
                          </p>
                        </div>
                      </button>
                      {item.apkFileName && item.apkDownloadUrl && (
                        <button
                          type="button"
                          onClick={() => onInstallApk(item)}
                          className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-[#A8C7FA] hover:bg-[#8AB4F8] text-[#041E49] text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Install</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onSwitchToIos}
                className="p-4 rounded-2xl bg-[#1E1F22] hover:bg-[#28292C] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-white">Switch to iOS Store View</p>
                  <p className="text-xs text-[#9AA0A6] mt-0.5">
                    OTA manifest.plist & TestFlight mode
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#9AA0A6] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenAdmin}
                className="p-4 rounded-2xl bg-[#1E1F22] hover:bg-[#28292C] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#A8C7FA] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-white">Upload New APK / IPA</p>
                    <p className="text-xs text-[#9AA0A6] mt-0.5">Open /admin.php release console</p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[#9AA0A6] shrink-0" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Fixed Bottom Navigation Bar on Mobile */}
      <nav
        aria-label="Play Store sections"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#1E1F22]/95 backdrop-blur-md border-t border-white/10"
      >
        <div className="grid grid-cols-3 h-full items-center">
          {(
            [
              { id: 'apps', label: 'Apps', icon: LayoutGrid },
              { id: 'search', label: 'Search', icon: Search },
              { id: 'you', label: 'You', icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onTabChange(tab.id);
                  if (tab.id === 'apps') setAppsSection('for_you');
                }}
                className="flex flex-col items-center justify-center h-full gap-1 cursor-pointer"
              >
                <span
                  className={`px-4 py-1 rounded-full transition-colors ${
                    active ? 'bg-[#004A77] text-[#C2E7FF]' : 'text-[#C4C7C5]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span
                  className={`text-[11px] font-medium leading-none ${
                    active ? 'text-[#C2E7FF]' : 'text-[#C4C7C5]'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
