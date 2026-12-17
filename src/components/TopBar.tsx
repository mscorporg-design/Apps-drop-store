import { ShieldCheck, Store } from 'lucide-react';
import appdropBrandLogo from '../assets/images/appdrop_brand_logo_1797520732564.jpg';
import type { PlatformMode } from '../types/app';

interface TopBarProps {
  platform: PlatformMode;
  onPlatformChange: (next: PlatformMode) => void;
  route: 'store' | 'admin';
  onNavigate: (next: 'store' | 'admin') => void;
}

export function TopBar({ platform, onPlatformChange, route, onNavigate }: TopBarProps) {
  const isPlayDark = route === 'store' && platform === 'android';

  return (
    <header
      className={`sticky top-0 z-30 h-[52px] backdrop-blur-md border-b transition-colors ${
        isPlayDark
          ? 'bg-[#131314]/95 border-white/10 text-[#E3E3E3]'
          : 'bg-white/95 border-slate-200/80 text-slate-900'
      }`}
    >
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Mark + Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('store')}
          className={`font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 min-h-[44px] flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 rounded-md cursor-pointer ${
            isPlayDark
              ? 'text-[#E3E3E3] focus-visible:ring-[#A8C7FA]'
              : 'text-slate-900 focus-visible:ring-slate-900'
          }`}
        >
          <span className="w-7 h-7 rounded-[8px] overflow-hidden shrink-0 ring-1 ring-black/10">
            <img
              src={appdropBrandLogo}
              alt=""
              className="w-full h-full object-cover scale-[1.52]"
            />
          </span>
          <span>AppDrop</span>
        </button>

        {/* Zone 2: Platform Icon Switcher (Android & Apple icons) */}
        <div
          className={`flex items-center p-1 rounded-lg shrink-0 ${
            isPlayDark ? 'bg-[#28292C]' : 'bg-slate-100'
          }`}
          role="tablist"
          aria-label="Store platform view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'android'}
            aria-label="Android Play Store view"
            title="Android"
            onClick={() => {
              onPlatformChange('android');
              if (route === 'admin') onNavigate('store');
            }}
            className={`inline-flex items-center justify-center min-w-[44px] min-h-[34px] px-3 rounded-md transition-colors shrink-0 cursor-pointer ${
              platform === 'android' && route === 'store'
                ? isPlayDark
                  ? 'bg-[#004A77] text-[#C2E7FF] shadow-sm'
                  : 'bg-white text-[#01875F] shadow-sm'
                : isPlayDark
                ? 'text-[#C4C7C5] hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.46 11.46 0 00-8.94 0L5.65 5.67c-.19-.28-.54-.37-.83-.22-.3.16-.42.54-.26.85l1.84 3.18C3.88 10.97 2.21 13.45 2 16.3h20c-.21-2.85-1.88-5.33-4.4-6.82zM8.5 14a1 1 0 110-2 1 1 0 010 2zm7 0a1 1 0 110-2 1 1 0 010 2z" />
            </svg>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'ios'}
            aria-label="iOS App Store view"
            title="iOS"
            onClick={() => {
              onPlatformChange('ios');
              if (route === 'admin') onNavigate('store');
            }}
            className={`inline-flex items-center justify-center min-w-[44px] min-h-[34px] px-3 rounded-md transition-colors shrink-0 cursor-pointer ${
              platform === 'ios' && route === 'store'
                ? 'bg-white text-[#007AFF] shadow-sm'
                : isPlayDark
                ? 'text-[#C4C7C5] hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
            </svg>
          </button>
        </div>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          {route === 'store' ? (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 min-h-[38px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isPlayDark
                  ? 'text-[#E3E3E3] bg-[#28292C] hover:bg-[#333539]'
                  : 'text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('store')}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 min-h-[38px] text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>Storefront</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
