import { useMemo, useState } from 'react';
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
  const [activeTab, setActiveTab] = useState<TabFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {/* Scrollable Category Pills */}
        <div
          role="tablist"
          aria-label="Filter PDF tools by category"
          className="flex items-center gap-2 overflow-x-auto pb-1"
          style={{ scrollbarWidth: 'none' }}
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
                className={`min-h-[38px] shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer sm:text-sm ${
                  active
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-white shadow-[var(--shadow-accent-glow)]'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Quick Search */}
        <div className="w-full md:w-64">
          <input
            type="search"
            aria-label="Search PDF tools"
            placeholder="Search tools (e.g. Edit, Merge, JPG)..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
            }}
            className="min-h-[40px] w-full rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs text-white placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none sm:text-sm"
          />
        </div>
      </div>

      {/* 4-column Responsive Grid */}
      {visibleTools.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
          <p className="text-sm text-[var(--color-text-secondary)]">
            No tools matched "{searchQuery}". Clear search to inspect all tools.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleTools.map((tool) => (
            <ToolCard key={tool.key} tool={tool} onSelect={onSelectTool} />
          ))}

          {activeTab === 'all' || activeTab === 'workflows' ? (
            <Link
              to={ROUTES.STUDIO}
              className="flex min-h-[164px] flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--color-info-border)] bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.22),#111111_70%)] p-5 transition-all hover:border-[var(--color-accent-primary)] hover:shadow-[var(--shadow-accent-glow)]"
            >
              <div>
                <span className="inline-block rounded bg-[var(--color-accent-primary-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent-primary-text)]">
                  Cloud + Local Workspace
                </span>
                <h3 className="mt-3 text-base font-bold text-white">Open Full PDF Studio</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  Save uploaded PDFs, view thumbnails, run isolated cloud jobs, and inspect your
                  processing history.
                </p>
              </div>
              <span className="mt-3 text-xs font-semibold text-[var(--color-accent-primary-text)]">
                Launch Studio →
              </span>
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
