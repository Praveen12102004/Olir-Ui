import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/constants/routes';
import { usePlatformConfig } from '@/shared/hooks/usePlatformConfig';
import type { PlatformFeatureCategory } from '@/shared/services/publicApiService';
import { TOOL_CATALOG, type TabFilter, type ToolEntry } from '../data/toolCatalog';
import { ToolCard } from './ToolCard';

function mapFeatureCategory(cat: PlatformFeatureCategory): ToolEntry['category'] {
  return cat === 'platform' ? 'ai' : cat;
}

function mapFeatureTab(cat: PlatformFeatureCategory): TabFilter {
  if (cat === 'convert-from-pdf' || cat === 'convert-to-pdf') return 'convert';
  if (cat === 'platform') return 'workflows';
  return cat;
}

const FILTER_TABS: Array<{ id: TabFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'organize', label: 'Organize PDF' },
  { id: 'optimize', label: 'Optimize PDF' },
  { id: 'convert', label: 'Convert PDF' },
  { id: 'edit', label: 'Edit PDF' },
  { id: 'security', label: 'PDF Security' },
  { id: 'ai', label: 'PDF Intelligence' },
];

export interface ToolGridProps {
  onSelectTool: (tool: ToolEntry) => void;
}

export function ToolGrid({ onSelectTool }: ToolGridProps) {
  const gridRootRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<TabFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllInDefaultView, setShowAllInDefaultView] = useState(false);
  const platformConfigQuery = usePlatformConfig();

  const mergedCatalog = useMemo(() => {
    const dynamicFeatures = platformConfigQuery.data?.features ?? [];
    if (dynamicFeatures.length === 0) {
      return TOOL_CATALOG;
    }
    const builtInKeys = new Set(TOOL_CATALOG.map((t) => t.key));
    const overridesByKey = new Map(dynamicFeatures.map((f) => [f.feature_key, f]));

    const updatedBuiltIns: ToolEntry[] = TOOL_CATALOG.filter(
      (t) => overridesByKey.get(t.key)?.status !== 'disabled',
    ).map((t): ToolEntry => {
      const ov = overridesByKey.get(t.key);
      if (!ov) return t;
      const mappedStatus: ToolEntry['status'] =
        ov.status === 'live' || ov.status === 'beta' ? 'live' : 'coming-soon';
      return {
        ...t,
        label: ov.label,
        description: ov.description,
        isNew: ov.is_new,
        status: mappedStatus,
      };
    });

    const addedCustom: ToolEntry[] = dynamicFeatures
      .filter((f) => !builtInKeys.has(f.feature_key) && f.is_public && f.status !== 'disabled')
      .map((f): ToolEntry => {
        const mappedStatus: ToolEntry['status'] =
          f.status === 'live' || f.status === 'beta' ? 'live' : 'coming-soon';
        return {
          key: f.feature_key,
          label: f.label,
          description: f.description,
          icon: f.icon,
          iconBg: f.icon_bg,
          category: mapFeatureCategory(f.category),
          status: mappedStatus,
          route: f.route_path,
          isFree: true,
          isNew: f.is_new,
          tabs: [mapFeatureTab(f.category)],
        };
      });

    return [...updatedBuiltIns, ...addedCustom];
  }, [platformConfigQuery.data?.features]);

  const visibleTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedCatalog.filter((tool) => {
      const matchesTab = activeTab === 'all' || tool.tabs.includes(activeTab);
      if (!matchesTab) return false;
      if (!q) return true;
      return (
        tool.label.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.key.toLowerCase().includes(q)
      );
    });
  }, [activeTab, searchQuery, mergedCatalog]);

  const isCuratedPreview =
    activeTab === 'all' && searchQuery.trim() === '' && !showAllInDefaultView;
  const displayedTools = isCuratedPreview ? visibleTools.slice(0, 8) : visibleTools;
  const hasHiddenToolsInPreview =
    activeTab === 'all' && searchQuery.trim() === '' && visibleTools.length > 8;

  const handleToggleShowAll = () => {
    if (showAllInDefaultView) {
      setShowAllInDefaultView(false);
      gridRootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setShowAllInDefaultView(true);
    }
  };

  return (
    <div ref={gridRootRef} className="space-y-7 scroll-mt-24" style={{ overflowAnchor: 'none' }}>
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        {/* Category Pills */}
        <div
          role="tablist"
          aria-label="Filter PDF tools by category"
          className="flex flex-wrap items-center gap-2.5"
        >
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                }}
                className={`min-h-[42px] shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-all cursor-pointer sm:px-5 sm:text-[15px] ${
                  active
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-white shadow-[var(--shadow-accent-glow)]'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Quick Search (+ subtle Collapse pill when expanded) */}
        <div className="flex w-full items-center gap-2.5 lg:w-auto">
          {showAllInDefaultView && activeTab === 'all' && searchQuery.trim() === '' ? (
            <button
              type="button"
              onClick={handleToggleShowAll}
              className="min-h-[42px] shrink-0 cursor-pointer rounded-full border border-[var(--color-border-strong)] bg-white px-4 text-sm font-semibold text-[var(--color-accent-primary)] transition hover:border-[var(--color-accent-primary)]"
            >
              Show fewer ↑
            </button>
          ) : null}
          <input
            type="search"
            aria-label="Search PDF tools"
            placeholder="Search tools (e.g. Edit, Merge, JPG)..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
            }}
            className="min-h-[44px] w-full rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none lg:w-72"
          />
        </div>
      </div>

      {/* Responsive Grid */}
      {visibleTools.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
          <p className="text-base text-[var(--color-text-secondary)]">
            No tools matched "{searchQuery}". Clear search to inspect all tools.
          </p>
        </div>
      ) : (
        <div className="space-y-6" style={{ overflowAnchor: 'none' }}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {displayedTools.map((tool) => (
              <ToolCard key={tool.key} tool={tool} onSelect={onSelectTool} />
            ))}

            {activeTab === 'workflows' || (!isCuratedPreview && activeTab === 'all') ? (
              <Link
                to={ROUTES.STUDIO}
                className="flex min-h-[124px] flex-col justify-between rounded-2xl border border-[var(--color-info-border)] bg-[radial-gradient(circle_at_top_right,rgba(243,212,192,0.75),#FFFFFF_70%)] p-5 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-[var(--color-accent-primary)] hover:shadow-[var(--shadow-accent-glow)] sm:min-h-[196px] sm:p-6"
              >
                <div>
                  <span className="inline-block rounded-full bg-[var(--color-accent-primary-soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-accent-primary-text)]">
                    Cloud + Local Workspace
                  </span>
                  <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)] sm:text-lg lg:text-[19px]">
                    Open Full PDF Studio
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-[15px]">
                    Save uploaded PDFs, view thumbnails, run isolated cloud jobs, and inspect your
                    processing history.
                  </p>
                </div>
                <span className="mt-4 text-sm font-semibold text-[var(--color-accent-primary-text)]">
                  Launch Studio →
                </span>
              </Link>
            ) : null}
          </div>

          {hasHiddenToolsInPreview ? (
            <div className="flex justify-center pt-1" style={{ overflowAnchor: 'none' }}>
              <button
                type="button"
                onClick={handleToggleShowAll}
                className="inline-flex min-h-[46px] cursor-pointer items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-white px-6 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] shadow-xs transition hover:border-[var(--color-accent-primary)] hover:text-[var(--color-accent-primary)] sm:text-base"
              >
                {showAllInDefaultView
                  ? 'Show fewer featured tools ↑'
                  : `Show all ${String(visibleTools.length)} free tools ↓`}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
