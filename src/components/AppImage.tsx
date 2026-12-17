import { useState } from 'react';
import { Smartphone } from 'lucide-react';

interface AppImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function AppImage({ src, alt, className = '', fallbackLabel }: AppImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Smartphone className="w-6 h-6 text-slate-400" />
        {fallbackLabel && (
          <span className="mt-1 px-2 text-[11px] font-medium text-slate-500 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
