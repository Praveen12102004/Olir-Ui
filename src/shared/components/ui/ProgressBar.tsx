export interface ProgressBarProps {
  percent: number;
  label: string;
}

export function ProgressBar({ percent, label }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={label}
      className="w-full space-y-2"
    >
      <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
        <span className="truncate font-medium text-[var(--color-text-primary)]">{label}</span>
        <span className="shrink-0 font-mono text-sm font-bold text-[var(--color-accent-primary-text)] sm:text-base">
          {String(clamped)}%
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]">
        <div
          className="h-full rounded-full bg-[var(--color-accent-primary)] transition-all duration-200"
          style={{ width: `${String(clamped)}%` }}
        />
      </div>
    </div>
  );
}
