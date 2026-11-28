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
        'group flex min-h-[164px] w-full flex-col justify-between rounded-[var(--radius-lg)] border p-5 text-left transition-all duration-150 cursor-pointer touch-manipulation',
        'border-[var(--color-border-default)]',
        isLive
          ? 'bg-[var(--color-bg-surface)] hover:border-[var(--color-accent-primary)] hover:bg-[var(--color-bg-elevated)] hover:shadow-[var(--shadow-accent-glow)]'
          : 'bg-[var(--color-bg-surface)]/75 opacity-85 hover:border-[var(--color-border-strong)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-primary)]',
      ].join(' ')}
    >
      <div>
        <div className="mb-3.5 flex items-start justify-between gap-2">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl shadow-md transition-transform group-hover:scale-105"
            style={{ backgroundColor: tool.iconBg }}
            aria-hidden="true"
          >
            {tool.icon}
          </div>

          <div className="flex flex-wrap justify-end gap-1">
            {tool.isNew ? (
              <span
                className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                style={{
                  backgroundColor: 'var(--color-accent-primary-soft)',
                  color: 'var(--color-accent-primary-text)',
                  border: '1px solid var(--color-info-border)',
                }}
              >
                New!
              </span>
            ) : null}

            <span
              className="rounded px-2 py-0.5 text-[10px] font-semibold"
              style={
                isLive
                  ? {
                      backgroundColor: 'var(--color-success-bg)',
                      color: 'var(--color-success-text)',
                      border: '1px solid var(--color-success-border)',
                    }
                  : {
                      backgroundColor: 'var(--color-bg-subtle)',
                      color: 'var(--color-text-muted)',
                      border: '1px solid var(--color-border-default)',
                    }
              }
            >
              {isLive ? 'Free · Live' : 'Soon · Free'}
            </span>
          </div>
        </div>

        <h3 className="text-base font-bold text-white">{tool.label}</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          {tool.description}
        </p>
      </div>

      {tool.wasPremiumElsewhere ? (
        <div className="mt-3 pt-1">
          <span className="text-[11px] font-medium text-[var(--color-accent-primary-text)]">
            Free here (No Pro lock)
          </span>
        </div>
      ) : null}
    </button>
  );
}
