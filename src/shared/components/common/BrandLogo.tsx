import logoUrl from '@/assets/pdf-olir-logo.png';
import { env } from '@/config/env';

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  tone?: 'light' | 'dark';
}

const IMAGE_SIZES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
};

export function BrandLogo({ size = 'sm', showTagline = false, tone = 'light' }: BrandLogoProps) {
  const titleColor = tone === 'dark' ? 'text-white' : 'text-[var(--color-text-primary)]';
  const taglineColor = tone === 'dark' ? 'text-stone-300' : 'text-[var(--color-text-secondary)]';

  return (
    <div className="inline-flex items-center gap-2.5">
      <div className={`shrink-0 overflow-hidden rounded-lg ${IMAGE_SIZES[size]}`}>
        <img
          src={logoUrl}
          alt={`${env.VITE_APP_NAME} logo`}
          className="h-full w-full object-contain"
        />
      </div>
      <div className="flex flex-col text-left leading-none">
        <span className={`text-lg font-extrabold lowercase tracking-tight ${titleColor}`}>
          pdfolir
        </span>
        {showTagline ? (
          <span className={`mt-1 text-xs font-medium ${taglineColor}`}>
            Free Global PDF &amp; Document Intelligence
          </span>
        ) : null}
      </div>
    </div>
  );
}
