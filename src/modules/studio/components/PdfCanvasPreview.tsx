import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { documentService } from '@/modules/documents';
import { Alert, Badge, Button, Spinner } from '@/shared/components/ui';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '../engines/pdfJsRenderer';

export interface PdfCanvasPreviewProps {
  organisationId: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function PdfCanvasPreview({
  organisationId,
  documentId,
  documentTitle,
  pageNumber,
  totalPages,
  onPageChange,
}: PdfCanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scale, setScale] = useState(1.1);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  const bytesQuery = useQuery({
    queryKey: ['documents', 'content-bytes', organisationId, documentId],
    queryFn: () => documentService.fetchPdfBytes(organisationId, documentId),
    staleTime: 60_000,
  });

  useEffect(() => {
    const pdfBytes = bytesQuery.data;
    const canvas = canvasRef.current;
    if (!pdfBytes || !canvas || totalPages <= 0) {
      return;
    }

    const abortController = new AbortController();
    const isCancelled = (): boolean => abortController.signal.aborted;
    let cancelRender: (() => void) | null = null;
    let loadedProxy: Awaited<ReturnType<typeof loadPdfJsDocument>> | null = null;

    void Promise.resolve().then(() => {
      if (!isCancelled()) {
        setIsRendering(true);
        setRenderError(null);
      }
    });

    loadPdfJsDocument(pdfBytes)
      .then(async (doc) => {
        loadedProxy = doc;
        if (isCancelled()) {
          return;
        }
        const safePage = Math.max(1, Math.min(doc.numPages, pageNumber));
        const task = await renderPdfPageToCanvas({
          pdfDoc: doc,
          pageNumber: safePage,
          canvas,
          scale,
        });
        cancelRender = task.cancel;
        await task.done;
        if (!isCancelled()) {
          setIsRendering(false);
        }
      })
      .catch((err: unknown) => {
        if (!isCancelled()) {
          const msg = err instanceof Error ? err.message : 'PDF preview rendering failed.';
          if (!msg.toLowerCase().includes('cancel')) {
            setRenderError(msg);
          }
          setIsRendering(false);
        }
      });

    return () => {
      abortController.abort();
      cancelRender?.();
      void loadedProxy?.destroy();
    };
  }, [bytesQuery.data, pageNumber, scale, totalPages]);

  const activeError = useMemo(() => {
    if (bytesQuery.isError) {
      return bytesQuery.error instanceof Error
        ? bytesQuery.error.message
        : 'Unable to fetch PDF stream.';
    }
    return renderError;
  }, [bytesQuery.isError, bytesQuery.error, renderError]);

  const isBusy = bytesQuery.isPending || isRendering;

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="accent">PDF.js Preview</Badge>
          <span className="truncate text-sm font-medium text-[var(--color-text-primary)]">
            {documentTitle}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={pageNumber <= 1}
            onClick={() => {
              onPageChange(pageNumber - 1);
            }}
          >
            Prev
          </Button>
          <span className="px-2 text-xs text-[var(--color-text-secondary)]">
            Page {String(pageNumber)} / {String(Math.max(1, totalPages))}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={pageNumber >= totalPages}
            onClick={() => {
              onPageChange(pageNumber + 1);
            }}
          >
            Next
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))));
            }}
          >
            -
          </Button>
          <span className="text-xs text-[var(--color-text-muted)]">
            {String(Math.round(scale * 100))}%
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setScale((s) => Math.min(2.2, Number((s + 0.2).toFixed(2))));
            }}
          >
            +
          </Button>
        </div>
      </div>

      {activeError ? (
        <Alert variant="warning" title="Preview unavailable">
          {activeError}
        </Alert>
      ) : (
        <div className="relative flex min-h-[340px] items-center justify-center overflow-auto rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
          {isBusy ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/75">
              <Spinner label="Rendering PDF page..." />
            </div>
          ) : null}
          <canvas ref={canvasRef} className="max-w-full rounded shadow-lg" />
        </div>
      )}
    </div>
  );
}
