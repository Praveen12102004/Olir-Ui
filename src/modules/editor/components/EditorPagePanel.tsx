import { useEffect, useRef, useState } from 'react';
import type * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdfPageToCanvas } from '@/modules/studio/engines/pdfJsRenderer';

export interface EditorPagePanelProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageCount: number;
  currentPageIndex: number;
  editsCountByPage: Record<number, number>;
  onSelectPage: (index: number) => void;
}

function ClientPageThumb({
  pdfDoc,
  pageNumber,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
}) {
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  const [thumbDataUrl, setThumbDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (isVisible || !thumbRef.current || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' },
    );
    observer.observe(thumbRef.current);
    return () => {
      observer.disconnect();
    };
  }, [isVisible]);

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const abortController = new AbortController();
    const isCancelled = (): boolean => abortController.signal.aborted;
    const offscreenCanvas = document.createElement('canvas');

    renderPdfPageToCanvas({
      pdfDoc,
      pageNumber,
      canvas: offscreenCanvas,
      scale: 0.25,
    })
      .then((task) => task.done)
      .then(() => {
        if (!isCancelled()) {
          setThumbDataUrl(offscreenCanvas.toDataURL('image/jpeg', 0.7));
        }
      })
      .catch(() => null);

    return () => {
      abortController.abort();
    };
  }, [isVisible, pdfDoc, pageNumber]);

  if (!thumbDataUrl) {
    return (
      <div
        ref={thumbRef}
        className="flex aspect-[3/4] w-full items-center justify-center rounded border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-xs text-[var(--color-text-muted)]"
      >
        P.{String(pageNumber)}
      </div>
    );
  }

  return (
    <div ref={thumbRef} className="w-full">
      <img
        src={thumbDataUrl}
        alt={`Page ${String(pageNumber)}`}
        className="aspect-[3/4] w-full rounded bg-white object-contain"
      />
    </div>
  );
}

export function EditorPagePanel({
  pdfDoc,
  pageCount,
  currentPageIndex,
  editsCountByPage,
  onSelectPage,
}: EditorPagePanelProps) {
  const pageIndices = Array.from({ length: Math.min(pageCount, 30) }, (_, i) => i);

  return (
    <aside
      aria-label="Document pages"
      className="flex gap-2 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2.5 lg:max-h-[78vh] lg:w-32 lg:shrink-0 lg:flex-col lg:overflow-y-auto"
    >
      {pageIndices.map((idx) => {
        const active = idx === currentPageIndex;
        const editCount = editsCountByPage[idx] ?? 0;
        return (
          <button
            key={idx}
            type="button"
            onClick={() => {
              onSelectPage(idx);
            }}
            className={`flex w-20 shrink-0 flex-col items-center gap-1 rounded-[var(--radius-md)] border p-1.5 transition-colors lg:w-full ${
              active
                ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)]'
                : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-border-strong)]'
            }`}
          >
            <ClientPageThumb pdfDoc={pdfDoc} pageNumber={idx + 1} />
            <div className="flex w-full items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--color-text-primary)]">
                P.{String(idx + 1)}
              </span>
              {editCount > 0 ? (
                <span className="rounded bg-[var(--color-accent-primary)] px-1 text-[10px] text-white">
                  {String(editCount)}
                </span>
              ) : null}
            </div>
          </button>
        );
      })}
      {pageCount > 30 ? (
        <span className="self-center px-2 text-[11px] text-[var(--color-text-muted)]">
          Use Next/Prev above for pages 31–{String(pageCount)}
        </span>
      ) : null}
    </aside>
  );
}
