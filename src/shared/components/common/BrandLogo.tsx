import logoUrl from '@/assets/pdf-olir-logo.jpg';
import { env } from '@/config/env';

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

const IMAGE_SIZES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
};

export function BrandLogo({ size = 'sm', showTagline = false }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-3">
      <div
        className={`shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-black p-0.5 shadow-[var(--shadow-accent-glow)] ${IMAGE_SIZES[size]}`}
      >
        <img
          src={logoUrl}
          alt={`${env.VITE_APP_NAME} logo`}
          className="h-full w-full rounded-[var(--radius-sm)] object-cover"
        />
      </div>
      <div className="flex flex-col text-left">
        <span className="text-base font-bold tracking-tight text-white">{env.VITE_APP_NAME}</span>
        {showTagline ? (
          <span className="text-xs text-[var(--color-text-secondary)]">
            Free Global PDF &amp; Document Intelligence
          </span>
        ) : null}
      </div>
    </div>
  );
}
