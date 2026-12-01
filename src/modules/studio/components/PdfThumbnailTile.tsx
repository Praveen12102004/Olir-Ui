import { useEffect, useRef, useState, type DragEvent } from 'react';
import { documentService } from '@/modules/documents';
import { Spinner } from '@/shared/components/ui';
import { enqueueThumbnailTask } from '../engines/thumbnailQueue';

export interface PageOrganizerItem {
  originalPageNumber: number;
  rotationDelta: number;
}

export interface PdfThumbnailTileProps {
  organisationId: string;
  documentId: string;
  item: PageOrganizerItem;
  slotIndex: number;
  totalSlots: number;
  isSelected: boolean;
  isActivePreview: boolean;
  onToggleSelect: (pageNumber: number) => void;
  onPreviewPage: (pageNumber: number) => void;
  onRotatePage: (pageNumber: number, delta: number) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
}

export function PdfThumbnailTile({
  organisationId,
  documentId,
  item,
  slotIndex,
  totalSlots,
  isSelected,
  isActivePreview,
  onToggleSelect,
  onPreviewPage,
  onRotatePage,
  onMovePage,
}: PdfThumbnailTileProps) {
  const tileRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState(false);

  useEffect(() => {
    if (isVisible || !tileRef.current || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '180px' },
    );
    observer.observe(tileRef.current);
    return () => {
      observer.disconnect();
    };
  }, [isVisible]);

  useEffect(() => {
    if (!isVisible) {
      return;
    }

    const abortController = new AbortController();
    let createdUrl: string | null = null;
    const isAborted = (): boolean => abortController.signal.aborted;

    enqueueThumbnailTask(
      () =>
        documentService.fetchThumbnailObjectUrl(
          organisationId,
          documentId,
          item.originalPageNumber,
          220,
          abortController.signal,
        ),
      abortController.signal,
    )
      .then((url) => {
        if (isAborted()) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setThumbUrl(url);
        setThumbError(false);
      })
      .catch(() => {
        if (!isAborted()) {
          setThumbError(true);
        }
      });

    return () => {
      abortController.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isVisible, organisationId, documentId, item.originalPageNumber]);

  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    event.dataTransfer.setData('text/plain', String(slotIndex));
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const rawFrom = event.dataTransfer.getData('text/plain');
    const fromIndex = Number(rawFrom);
    if (!Number.isNaN(fromIndex) && fromIndex !== slotIndex) {
      onMovePage(fromIndex, slotIndex);
    }
  };

  return (
    <div
      ref={tileRef}
      draggable
      onDragStart={handleDragStart}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={handleDrop}
      className={`group relative flex flex-col rounded-[var(--radius-lg)] border p-2.5 transition-all ${
        isSelected
          ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] shadow-[var(--shadow-accent-glow)]'
          : isActivePreview
            ? 'border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)]'
            : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-border-strong)]'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-1 text-xs">
        <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 font-medium text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => {
              onToggleSelect(item.originalPageNumber);
            }}
            className="h-4 w-4 accent-[var(--color-accent-primary)]"
            aria-label={`Select page ${String(item.originalPageNumber)}`}
          />
          <span>
            #{String(slotIndex + 1)} (p.{String(item.originalPageNumber)})
          </span>
        </label>

        {item.rotationDelta !== 0 ? (
          <span className="rounded bg-[var(--color-accent-primary)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
            {String(item.rotationDelta)}°
          </span>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => {
          onPreviewPage(item.originalPageNumber);
        }}
        aria-label={`Preview page ${String(item.originalPageNumber)}`}
        className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-1 focus-visible:outline-2"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={`Page ${String(item.originalPageNumber)} thumbnail`}
            style={{ transform: `rotate(${String(item.rotationDelta)}deg)` }}
            className="max-h-full max-w-full object-contain transition-transform duration-200"
          />
        ) : thumbError ? (
          <span className="text-xs text-[var(--color-text-muted)]">
            Page {String(item.originalPageNumber)}
          </span>
        ) : isVisible ? (
          <Spinner size="sm" label={`Loading page ${String(item.originalPageNumber)}`} />
        ) : (
          <span className="text-xs text-[var(--color-text-muted)]">
            Page {String(item.originalPageNumber)}
          </span>
        )}
      </button>

      <div className="mt-2 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={slotIndex === 0}
            aria-label={`Move page ${String(item.originalPageNumber)} left`}
            onClick={() => {
              onMovePage(slotIndex, slotIndex - 1);
            }}
            className="min-h-[32px] min-w-[32px] rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)] disabled:opacity-35"
          >
            ←
          </button>
          <button
            type="button"
            disabled={slotIndex >= totalSlots - 1}
            aria-label={`Move page ${String(item.originalPageNumber)} right`}
            onClick={() => {
              onMovePage(slotIndex, slotIndex + 1);
            }}
            className="min-h-[32px] min-w-[32px] rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)] disabled:opacity-35"
          >
            →
          </button>
        </div>

        <button
          type="button"
          aria-label={`Rotate page ${String(item.originalPageNumber)} 90 degrees`}
          onClick={() => {
            onRotatePage(item.originalPageNumber, 90);
          }}
          className="min-h-[32px] rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)]"
        >
          ↻ 90°
        </button>
      </div>
    </div>
  );
}
