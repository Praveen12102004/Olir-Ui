import type { ReactNode } from 'react';

export interface BadgeProps {
  variant?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  children: ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<NonNullable<BadgeProps['variant']>, string> = {
  neutral:
    'border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]',
  accent:
    'border border-[var(--color-info-border)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]',
  success:
    'border border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success-text)]',
  warning:
    'border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning-text)]',
  danger:
    'border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger-text)]',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
