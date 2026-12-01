import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Badge } from '@/shared/components/ui';
import {
  fetchActiveAdSlot,
  recordAdClick,
  recordAdImpression,
  type ActiveAdCreativeDto,
  type AdPlacementStage,
} from '@/shared/services/publicApiService';

export type { AdPlacementStage };

export interface AdSlotProps {
  placement: AdPlacementStage;
  className?: string;
}

const SLOT_METADATA: Record<
  AdPlacementStage,
  { label: string; headline: string; subcopy: string; minHeightClass: string }
> = {
  starting: {
    label: 'Sponsored · Start Banner',
    headline: 'Keep PDFOLIR 100% Free for Everyone',
    subcopy:
      'Reserved privacy-safe multi-sponsor rotation slot. Uploaded filenames and document text are never shared with advertisers.',
    minHeightClass: 'min-h-[88px]',
  },
  processing: {
    label: 'Sponsored · Workspace Placement',
    headline: 'Fast Private PDF Processing Powered by Sponsored Loops',
    subcopy:
      'Non-intrusive sponsor rotation shown during upload & processing — never blocks your file controls or leaks document metadata.',
    minHeightClass: 'min-h-[84px]',
  },
  download: {
    label: 'Sponsored · Download Placement',
    headline: 'Verified Free Export · Zero Subscriptions or Daily Quotas',
    subcopy:
      'Reserved completion-stage multi-company sponsor loop alongside your download button. Zero paywalls or premium locks.',
    minHeightClass: 'min-h-[96px]',
  },
};

function useSafePathname(): string {
  try {
    return useLocation().pathname;
  } catch {
    return '/';
  }
}

/**
 * Privacy-isolated advertising placement supporting continuous multi-company rotation.
 * Accepts ONLY placement stage; never receives document content, filenames, or PII.
 */
export function AdSlot({ placement, className = '' }: AdSlotProps) {
  const meta = SLOT_METADATA[placement];
  const pathname = useSafePathname();
  const [loopCreatives, setLoopCreatives] = useState<ActiveAdCreativeDto[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [rotationSeconds, setRotationSeconds] = useState(8);
  const [adsEnabled, setAdsEnabled] = useState(true);
  const [isPausedByHover, setIsPausedByHover] = useState(false);
  const seenCampaignIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    void fetchActiveAdSlot(placement, pathname)
      .then((res) => {
        if (cancelled) return;
        setAdsEnabled(res.ads_enabled !== false);
        const loop =
          res.loop_creatives && res.loop_creatives.length > 0
            ? res.loop_creatives
            : res.active_creative
              ? [res.active_creative]
              : [];
        seenCampaignIdsRef.current = new Set(loop[0] ? [loop[0].campaign_id] : []);
        setLoopCreatives(loop);
        setActiveIndex(0);
        if (typeof res.rotation_interval_seconds === 'number') {
          setRotationSeconds(Math.max(3, Math.min(120, res.rotation_interval_seconds)));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdsEnabled(true);
          setLoopCreatives([]);
          setActiveIndex(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [placement, pathname]);

  // Continuous simultaneous multi-company ad rotation loop
  useEffect(() => {
    if (!adsEnabled || loopCreatives.length <= 1 || isPausedByHover) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % loopCreatives.length);
    }, rotationSeconds * 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [adsEnabled, loopCreatives.length, rotationSeconds, isPausedByHover]);

  const liveCreative =
    loopCreatives.length > 0 ? (loopCreatives[activeIndex % loopCreatives.length] ?? null) : null;

  // Record impression once per campaign when rotated into display during loop
  useEffect(() => {
    if (!liveCreative || seenCampaignIdsRef.current.has(liveCreative.campaign_id)) {
      return;
    }
    seenCampaignIdsRef.current.add(liveCreative.campaign_id);
    void recordAdImpression({
      campaign_id: liveCreative.campaign_id,
      creative_id: liveCreative.creative_id,
      placement,
      surface_path: pathname,
    }).catch(() => undefined);
  }, [liveCreative, placement, pathname]);

  if (!adsEnabled) {
    return null;
  }

  const labelText = liveCreative
    ? `${liveCreative.badge_text} · ${liveCreative.advertiser_name}`
    : meta.label;
  const headlineText = liveCreative ? liveCreative.headline : meta.headline;
  const bodyText = liveCreative ? liveCreative.body_text : meta.subcopy;

  return (
    <aside
      aria-label={`Advertisement slot: ${placement}`}
      data-ad-slot={placement}
      onMouseEnter={() => {
        setIsPausedByHover(true);
      }}
      onMouseLeave={() => {
        setIsPausedByHover(false);
      }}
      className={`mx-auto w-full max-w-4xl rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)]/90 px-4 py-3 text-center transition-colors ${meta.minHeightClass} ${className}`}
    >
      <div className="flex flex-col items-center justify-center gap-1.5 sm:flex-row sm:justify-between sm:text-left">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <Badge variant="neutral">Advertisement</Badge>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-accent-primary-text)]">
              {labelText}
            </span>
            {loopCreatives.length > 1 ? (
              <span className="rounded bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
                Loop {String((activeIndex % loopCreatives.length) + 1)}/
                {String(loopCreatives.length)}
              </span>
            ) : null}
          </div>
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">{headlineText}</p>
          <p className="text-xs text-[var(--color-text-muted)]">{bodyText}</p>
        </div>

        <div className="mt-2 flex shrink-0 items-center gap-2 sm:mt-0">
          {loopCreatives.length > 1 ? (
            <div className="flex items-center gap-1" aria-label="Rotate sponsor ad loop">
              <button
                type="button"
                aria-label="Previous sponsor ad"
                onClick={() => {
                  setActiveIndex((prev) => (prev === 0 ? loopCreatives.length - 1 : prev - 1));
                }}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next sponsor ad"
                onClick={() => {
                  setActiveIndex((prev) => (prev + 1) % loopCreatives.length);
                }}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                ›
              </button>
            </div>
          ) : null}

          {liveCreative ? (
            <a
              href={liveCreative.target_url}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={() => {
                void recordAdClick({
                  campaign_id: liveCreative.campaign_id,
                  creative_id: liveCreative.creative_id,
                  placement,
                  surface_path: pathname,
                }).catch(() => undefined);
              }}
              className="rounded-[var(--radius-md)] border border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
            >
              {liveCreative.cta_label}
            </a>
          ) : (
            <div className="rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-accent-primary-soft)] px-3 py-1.5 text-xs font-medium text-[var(--color-accent-primary-text)]">
              Ad Slot Ready
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
