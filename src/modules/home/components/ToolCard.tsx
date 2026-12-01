import type { KeyboardEvent } from 'react';
import type { ToolEntry } from '../data/toolCatalog';

export interface ToolCardProps {
  tool: ToolEntry;
  onSelect: (tool: ToolEntry) => void;
}

export function ToolCard({ tool, onSelect }: ToolCardProps) {
  const isLive = tool.status === 'live';

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(tool);
    }
  };

  return (
    <button
      type="button"
      aria-label={`${tool.label}${isLive ? '' : ' (planned roadmap tool)'} — ${tool.description}`}
      onClick={() => {
        onSelect(tool);
      }}
      onKeyDown={handleKeyDown}
      className={[
        'group flex w-full cursor-pointer touch-manipulation flex-row items-start gap-4 rounded-2xl border p-5 text-left shadow-[var(--shadow-card)] transition-all duration-150 sm:min-h-[196px] sm:flex-col sm:justify-between sm:gap-0 sm:p-6',
        'border-[var(--color-border-default)]',
        isLive
          ? 'bg-white hover:-translate-y-0.5 hover:border-[var(--color-accent-primary)] hover:shadow-[var(--shadow-accent-glow)]'
          : 'bg-white/80 opacity-85 hover:border-[var(--color-border-strong)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-primary)]',
      ].join(' ')}
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-bg-peach)]/85 text-xl text-[var(--color-accent-primary)] transition-transform group-hover:scale-105 sm:mb-4 sm:h-12 sm:w-12 sm:text-2xl">
        <span aria-hidden="true">{tool.icon}</span>
      </div>

      <div className="min-w-0 flex-1 sm:w-full">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--color-text-primary)] sm:text-lg lg:text-[19px]">
            {tool.label}
          </h3>

          {tool.isNew || !isLive ? (
            <span
              className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
              style={
                isLive
                  ? {
                      backgroundColor: 'var(--color-accent-primary-soft)',
                      color: 'var(--color-accent-primary-text)',
                      border: '1px solid var(--color-info-border)',
                    }
                  : {
                      backgroundColor: 'var(--color-bg-subtle)',
                      color: 'var(--color-text-muted)',
                      border: '1px solid var(--color-border-default)',
                    }
              }
            >
              {isLive ? 'New' : 'Planned'}
            </span>
          ) : null}
        </div>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-[15px]">
          {tool.description}
        </p>
      </div>
    </button>
  );
}
