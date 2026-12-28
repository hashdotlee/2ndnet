import { APP_CONFIG } from '@/config/app.config';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-7 w-7 rounded-[7px]',
  md: 'h-8 w-8 rounded-[8px]',
  lg: 'h-9 w-9 rounded-[10px]',
};

export function AppLogo({ size = 'md', showText = true, className = '' }: AppLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/logo.png"
        alt={APP_CONFIG.name}
        className={`${SIZE_MAP[size]} shrink-0 bg-white object-contain p-0.5 shadow-sm`}
      />
      {showText && (
        <span className="text-[18px] font-extrabold tracking-tight text-white">
          {APP_CONFIG.name}
        </span>
      )}
    </span>
  );
}
