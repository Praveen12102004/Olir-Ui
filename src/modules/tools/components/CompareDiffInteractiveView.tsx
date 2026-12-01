import { useEffect, useRef, useState } from 'react';
import { readBlobUint8Array, triggerBlobDownload } from '@/modules/documents';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '@/modules/studio/engines/pdfJsRenderer';
import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';
import { AdSlot } from '@/shared/components/common';
import { Badge, Button, Card, ProgressBar } from '@/shared/components/ui';
import { readMetric, runServerWorkerTool } from '../engines/serverWorkerToolsEngine';

interface DiffHunk {
  op: 'add' | 'del' | 'eq';
  text: string;
}

interface ComparePageDetail {
  page_number: number;
  changed: boolean;
  added_chars: number;
  removed_chars: number;
  visual_diff_percent: number;
  hunks?: DiffHunk[];
}

interface CompareReportDetails {
  left_page_count: number;
  right_page_count: number;
  changed_pages: number[];
  identical_pages: number[];
  total_changed_pages: number;
  pages: ComparePageDetail[];
}

export function CompareDiffInteractiveView() {
  const [leftFile, setLeftFile] = useState<File | null>(null);
  const [rightFile, setRightFile] = useState<File | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<CompareReportDetails | null>(null);
  const [reportPdf, setReportPdf] = useState<BrowserGeneratedArtifact | null>(null);
  const [summary, setSummary] = useState('');
  const [activePageNum, setActivePageNum] = useState(1);

  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderSeqRef = useRef(0);

  async function handleRunCompare() {
    if (!leftFile || !rightFile) return;
    setErrorMsg(null);
    setProgressPct(20);
    try {
      setIsComparing(true);
      const out = await runServerWorkerTool({
        operation: 'compare_pdfs',
        files: [leftFile, rightFile],
        toolParams: { output_filename: 'comparison_report.pdf' },
        defaultFilename: 'comparison_report.pdf',
        summaryBuilder: (d) =>
          `Detected differences on ${readMetric(d, 'total_changed_pages', '0')} page(s).`,
        hooks: {
          onProgress: (pct) => {
            setProgressPct(pct);
          },
        },
      });
      const details = (out.inspectionReport ?? null) as CompareReportDetails | null;
      setReport(details);
      setReportPdf(out.artifacts[0] ?? null);
      setSummary(out.summary);
      setActivePageNum(details?.changed_pages[0] ?? 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF comparison failed.');
    } finally {
      setIsComparing(false);
    }
  }

  useEffect(() => {
    const seq = ++renderSeqRef.current;
    async function renderSyncedCanvases() {
      if (!leftFile || !rightFile || !report) return;
      try {
        const [leftBytes, rightBytes] = await Promise.all([
          readBlobUint8Array(leftFile),
          readBlobUint8Array(rightFile),
        ]);
        const [leftDoc, rightDoc] = await Promise.all([
          loadPdfJsDocument(leftBytes),
          loadPdfJsDocument(rightBytes),
        ]);
        try {
          if (renderSeqRef.current !== seq) return;
          if (leftCanvasRef.current && activePageNum <= leftDoc.numPages) {
            const leftTask = await renderPdfPageToCanvas({
              pdfDoc: leftDoc,
              pageNumber: activePageNum,
              canvas: leftCanvasRef.current,
              scale: 0.85,
            });
            await leftTask.done;
          } else if (leftCanvasRef.current) {
            const ctx = leftCanvasRef.current.getContext('2d');
            ctx?.clearRect(0, 0, leftCanvasRef.current.width, leftCanvasRef.current.height);
          }

          if (renderSeqRef.current !== seq) return;
          if (rightCanvasRef.current && activePageNum <= rightDoc.numPages) {
            const rightTask = await renderPdfPageToCanvas({
              pdfDoc: rightDoc,
              pageNumber: activePageNum,
              canvas: rightCanvasRef.current,
              scale: 0.85,
            });
            await rightTask.done;
          } else if (rightCanvasRef.current) {
            const ctx = rightCanvasRef.current.getContext('2d');
            ctx?.clearRect(0, 0, rightCanvasRef.current.width, rightCanvasRef.current.height);
          }
        } finally {
          await Promise.all([leftDoc.destroy(), rightDoc.destroy()]);
        }
      } catch {
        // Silent in non-canvas JSDOM test environments
      }
    }
    void renderSyncedCanvases();
    return () => {
      renderSeqRef.current += 1;
    };
  }, [leftFile, rightFile, report, activePageNum]);

  const currentDetail = report?.pages.find((p) => p.page_number === activePageNum) ?? null;
  const changedPages = report?.changed_pages ?? [];
  const changeCursor = changedPages.indexOf(activePageNum);
  const maxPages = Math.max(report?.left_page_count ?? 1, report?.right_page_count ?? 1);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div className="space-y-3 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge variant="accent">Interactive Diff Studio</Badge>
          <Badge variant="success">Synced Split-Screen Viewer</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
          Compare PDF Versions Side-by-Side
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Inspect visual pixel changes and color-coded semantic text additions/deletions across any
          two contracts or drafts with 1-click change navigation.
        </p>
      </div>

      <AdSlot placement="starting" />

      <Card className="space-y-4 p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="cmp-left"
              className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Baseline Document (Version A)
            </label>
            <input
              id="cmp-left"
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                setLeftFile(e.target.files?.[0] ?? null);
                setReport(null);
              }}
              className="block w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] file:mr-3 file:rounded file:border-0 file:bg-[var(--color-accent-primary)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
          </div>
          <div>
            <label
              htmlFor="cmp-right"
              className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Revised Document (Version B)
            </label>
            <input
              id="cmp-right"
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                setRightFile(e.target.files?.[0] ?? null);
                setReport(null);
              }}
              className="block w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] file:mr-3 file:rounded file:border-0 file:bg-[var(--color-accent-primary)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
          </div>
        </div>

        {isComparing ? (
          <ProgressBar
            percent={progressPct}
            label="Running visual & text diff in isolated worker..."
          />
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            size="lg"
            variant="primary"
            isLoading={isComparing}
            disabled={!leftFile || !rightFile || isComparing}
            onClick={() => {
              void handleRunCompare();
            }}
          >
            Compare Both PDFs
          </Button>

          {reportPdf ? (
            <Button
              size="md"
              variant="secondary"
              onClick={() => {
                const safe = new Uint8Array(reportPdf.bytes.byteLength);
                safe.set(reportPdf.bytes);
                triggerBlobDownload(
                  new Blob([safe.buffer], { type: 'application/pdf' }),
                  reportPdf.filename,
                );
              }}
            >
              ⬇ Download Visual Diff Report (.pdf)
            </Button>
          ) : null}
        </div>
      </Card>

      {report ? (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] pb-3">
            <div>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">{summary}</h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Viewing Page {String(activePageNum)} of {String(maxPages)} · Visual diff:{' '}
                {String(currentDetail?.visual_diff_percent ?? 0)}% · +
                {String(currentDetail?.added_chars ?? 0)} / -
                {String(currentDetail?.removed_chars ?? 0)} chars
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={activePageNum <= 1}
                onClick={() => {
                  setActivePageNum((p) => Math.max(1, p - 1));
                }}
              >
                ← Prev Page
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={activePageNum >= maxPages}
                onClick={() => {
                  setActivePageNum((p) => Math.min(maxPages, p + 1));
                }}
              >
                Next Page →
              </Button>
              {changedPages.length > 0 ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    const nextIdx =
                      changeCursor >= 0 ? (changeCursor + 1) % changedPages.length : 0;
                    setActivePageNum(changedPages[nextIdx] ?? 1);
                  }}
                >
                  Next Change ({String(changeCursor >= 0 ? changeCursor + 1 : 1)}/
                  {String(changedPages.length)})
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-[var(--color-text-secondary)]">
                Baseline · {leftFile?.name} (Page {String(activePageNum)})
              </p>
              <div className="flex min-h-[260px] items-center justify-center overflow-auto rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2">
                <canvas ref={leftCanvasRef} className="max-w-full rounded bg-white shadow" />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-[var(--color-accent-primary-text)]">
                Revised · {rightFile?.name} (Page {String(activePageNum)})
              </p>
              <div className="flex min-h-[260px] items-center justify-center overflow-auto rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2">
                <canvas ref={rightCanvasRef} className="max-w-full rounded bg-white shadow" />
              </div>
            </div>
          </div>

          {currentDetail?.hunks && currentDetail.hunks.length > 0 ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-accent-primary-text)]">
                Page {String(activePageNum)} Inline Semantic Diff
              </p>
              <div className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed">
                {currentDetail.hunks.map((hunk, idx) => {
                  if (hunk.op === 'add') {
                    return (
                      <span
                        key={idx}
                        className="rounded bg-[var(--color-success-bg)] px-0.5 text-[var(--color-success-text)]"
                      >
                        {hunk.text}
                      </span>
                    );
                  }
                  if (hunk.op === 'del') {
                    return (
                      <span
                        key={idx}
                        className="rounded bg-[var(--color-danger-bg)] px-0.5 text-[var(--color-danger-text)] line-through"
                      >
                        {hunk.text}
                      </span>
                    );
                  }
                  return (
                    <span key={idx} className="text-[var(--color-text-secondary)]">
                      {hunk.text}
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
