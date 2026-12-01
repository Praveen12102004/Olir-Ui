import { useMemo, useState } from 'react';
import { documentService, type DocumentSummary } from '@/modules/documents';
import { Alert, Badge, Button, Card, Input } from '@/shared/components/ui';
import { browserMergePdfs, browserSplitPdf } from '../engines/browserPdfEngine';
import { decideClientProcessingRoute, detectDeviceMemoryGb } from '../engines/hybridRouter';
import { useInvalidateJobsMutation } from '../hooks/useProcessing';
import { processingService } from '../services/processingService';
import type {
  BrowserGeneratedArtifact,
  PrivacyPreference,
  ProcessingJobDetail,
} from '../types/processing';
import { ProcessingResultBanner } from './ProcessingResultBanner';

export interface MergeSplitPanelProps {
  organisationId: string;
  documents: DocumentSummary[];
  initialMode?: 'merge' | 'split';
}

export function MergeSplitPanel({
  organisationId,
  documents,
  initialMode = 'merge',
}: MergeSplitPanelProps) {
  const invalidateJobs = useInvalidateJobsMutation();
  const [subMode, setSubMode] = useState<'merge' | 'split'>(initialMode);
  const [preference, setPreference] = useState<PrivacyPreference>('auto');

  // Merge state
  const [mergeDocIds, setMergeDocIds] = useState<string[]>(() =>
    documents.slice(0, 2).map((d) => d.id),
  );
  const [mergeFilename, setMergeFilename] = useState('merged.pdf');

  // Split state
  const [splitDocId, setSplitDocId] = useState<string>(documents[0]?.id ?? '');
  const [splitStrategy, setSplitStrategy] = useState<'individual' | 'ranges'>('ranges');
  const [splitRangesText, setSplitRangesText] = useState('1-2, 3');
  const [splitPrefix, setSplitPrefix] = useState('split');

  const [isBusy, setIsBusy] = useState(false);
  const [cloudJob, setCloudJob] = useState<ProcessingJobDetail | null>(null);
  const [browserArtifacts, setBrowserArtifacts] = useState<BrowserGeneratedArtifact[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const readyDocs = useMemo(() => documents.filter((doc) => !doc.is_encrypted), [documents]);

  const activeSplitDoc = useMemo(
    () => readyDocs.find((d) => d.id === splitDocId) ?? readyDocs[0] ?? null,
    [readyDocs, splitDocId],
  );

  const mergeDocs = useMemo(
    () =>
      mergeDocIds
        .map((id) => readyDocs.find((d) => d.id === id))
        .filter((item): item is DocumentSummary => Boolean(item)),
    [mergeDocIds, readyDocs],
  );

  const routeDecision = useMemo(() => {
    if (subMode === 'merge') {
      return decideClientProcessingRoute({
        operation: 'merge_pdfs',
        totalBytes: mergeDocs.reduce((acc, d) => acc + d.byte_size, 0),
        pageCount: mergeDocs.reduce((acc, d) => acc + d.page_count, 0),
        fileCount: mergeDocs.length,
        deviceMemoryGb: detectDeviceMemoryGb(),
        preference,
      });
    }
    return decideClientProcessingRoute({
      operation: 'split_pdf',
      totalBytes: activeSplitDoc?.byte_size ?? 0,
      pageCount: activeSplitDoc?.page_count ?? 1,
      fileCount: 1,
      deviceMemoryGb: detectDeviceMemoryGb(),
      preference,
    });
  }, [subMode, mergeDocs, activeSplitDoc, preference]);

  const toggleMergeDoc = (docId: string) => {
    setMergeDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId],
    );
  };

  const moveMergeDoc = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= mergeDocIds.length) {
      return;
    }
    setMergeDocIds((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      if (item) {
        next.splice(target, 0, item);
      }
      return next;
    });
  };

  const handleMerge = async () => {
    if (mergeDocs.length < 2) {
      setErrorMessage('Select at least 2 unencrypted PDF documents to merge.');
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    setCloudJob(null);
    setBrowserArtifacts([]);

    try {
      const useBrowser =
        routeDecision.selectedEngine === 'browser' && preference !== 'cloud_required';
      if (useBrowser) {
        const startedAt = performance.now();
        const byteArrays = await Promise.all(
          mergeDocs.map((doc) => documentService.fetchPdfBytes(organisationId, doc.id)),
        );
        const artifact = await browserMergePdfs(byteArrays, mergeFilename);
        const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
        setBrowserArtifacts([artifact]);
        await processingService
          .recordBrowserJob({
            organisation_id: organisationId,
            tool_key: 'merge_pdfs',
            input_document_ids: mergeDocs.map((d) => d.id),
            parameters: { output_filename: artifact.filename },
            output_page_count: artifact.pageCount,
            output_byte_size: artifact.bytes.byteLength,
            duration_ms: durationMs,
            status: 'completed',
          })
          .catch(() => null);
      } else {
        const job = await processingService.mergePdfs({
          organisation_id: organisationId,
          document_ids: mergeDocs.map((d) => d.id),
          output_filename: mergeFilename,
        });
        setCloudJob(job);
      }
      invalidateJobs();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF merge failed.');
      invalidateJobs();
    } finally {
      setIsBusy(false);
    }
  };

  const handleSplit = async () => {
    if (!activeSplitDoc) {
      setErrorMessage('Select an unencrypted PDF to split.');
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    setCloudJob(null);
    setBrowserArtifacts([]);

    const parsedRanges = splitRangesText
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    const rangeGroups =
      parsedRanges.length > 1
        ? parsedRanges
        : splitRangesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

    try {
      // If user requests cloud worker OR zip output is desired for multi-part bundle cleanly
      const useBrowser =
        routeDecision.selectedEngine === 'browser' && preference !== 'cloud_required';
      if (useBrowser) {
        const startedAt = performance.now();
        const bytes = await documentService.fetchPdfBytes(organisationId, activeSplitDoc.id);
        const parts = await browserSplitPdf(bytes, {
          mode: splitStrategy,
          ranges: splitStrategy === 'ranges' ? rangeGroups : undefined,
          outputPrefix: splitPrefix,
        });
        const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
        setBrowserArtifacts(parts);
        await processingService
          .recordBrowserJob({
            organisation_id: organisationId,
            tool_key: 'split_pdf',
            input_document_ids: [activeSplitDoc.id],
            parameters: { mode: splitStrategy, ranges: rangeGroups },
            output_page_count: parts.reduce((acc, p) => acc + p.pageCount, 0),
            output_byte_size: parts.reduce((acc, p) => acc + p.bytes.byteLength, 0),
            duration_ms: durationMs,
            status: 'completed',
          })
          .catch(() => null);
      } else {
        const job = await processingService.splitPdf({
          organisation_id: organisationId,
          document_id: activeSplitDoc.id,
          mode: splitStrategy,
          ranges: splitStrategy === 'ranges' ? rangeGroups : undefined,
          output_prefix: splitPrefix,
          include_zip: true,
        });
        setCloudJob(job);
      }
      invalidateJobs();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF split failed.');
      invalidateJobs();
    } finally {
      setIsBusy(false);
    }
  };

  if (readyDocs.length === 0) {
    return (
      <Alert variant="info" title="No unencrypted documents available">
        Upload unencrypted PDF files to merge multiple documents or split pages.
      </Alert>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={subMode === 'merge' ? 'primary' : 'secondary'}
            onClick={() => {
              setSubMode('merge');
            }}
          >
            Merge PDFs
          </Button>
          <Button
            size="sm"
            variant={subMode === 'split' ? 'primary' : 'secondary'}
            onClick={() => {
              setSubMode('split');
            }}
          >
            Split PDF
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={routeDecision.selectedEngine === 'browser' ? 'accent' : 'success'}>
            {routeDecision.selectedEngine === 'browser'
              ? 'Browser Engine (pdf-lib)'
              : 'Isolated Cloud Worker'}
          </Badge>
          <select
            aria-label="Merge Split engine preference"
            value={preference}
            onChange={(e) => {
              setPreference(e.target.value as PrivacyPreference);
            }}
            className="rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
          >
            <option value="auto">Auto Hybrid</option>
            <option value="browser_preferred">Browser</option>
            <option value="cloud_required">Cloud Worker (ZIP / History)</option>
          </select>
        </div>
      </div>

      <ProcessingResultBanner
        organisationId={organisationId}
        cloudJob={cloudJob}
        browserArtifacts={browserArtifacts}
        errorMessage={errorMessage}
      />

      {subMode === 'merge' ? (
        <Card className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                Select &amp; Order PDFs to Merge
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Choose 2 or more PDFs and arrange them in exact concatenation sequence.
              </p>
            </div>
            <Input
              label="Merged filename"
              value={mergeFilename}
              onChange={(e) => {
                setMergeFilename(e.target.value);
              }}
            />
          </div>

          <div className="space-y-2">
            {readyDocs.map((doc) => {
              const orderIdx = mergeDocIds.indexOf(doc.id);
              const isSelected = orderIdx !== -1;
              return (
                <div
                  key={doc.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border p-3 ${
                    isSelected
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)]'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-3 text-sm text-[var(--color-text-primary)]">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {
                        toggleMergeDoc(doc.id);
                      }}
                      className="h-4 w-4 accent-[var(--color-accent-primary)]"
                    />
                    <span className="font-medium">{doc.title}</span>
                    <Badge variant="neutral">{String(doc.page_count)} pages</Badge>
                  </label>

                  {isSelected ? (
                    <div className="flex items-center gap-1.5">
                      <Badge variant="accent">#{String(orderIdx + 1)}</Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={orderIdx === 0}
                        onClick={() => {
                          moveMergeDoc(orderIdx, -1);
                        }}
                      >
                        Up
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={orderIdx >= mergeDocIds.length - 1}
                        onClick={() => {
                          moveMergeDoc(orderIdx, 1);
                        }}
                      >
                        Down
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <Button
            variant="primary"
            isLoading={isBusy}
            disabled={mergeDocs.length < 2}
            onClick={() => void handleMerge()}
          >
            Merge {String(mergeDocs.length)} Selected PDFs
          </Button>
        </Card>
      ) : (
        <Card className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="split-doc-select"
                className="mb-1.5 block text-sm font-medium text-[var(--color-text-primary)]"
              >
                PDF Document to Split
              </label>
              <select
                id="split-doc-select"
                value={activeSplitDoc?.id ?? ''}
                onChange={(e) => {
                  setSplitDocId(e.target.value);
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
              >
                {readyDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title} ({String(doc.page_count)} pages)
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Output prefix"
              value={splitPrefix}
              onChange={(e) => {
                setSplitPrefix(e.target.value);
              }}
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              size="sm"
              variant={splitStrategy === 'ranges' ? 'primary' : 'secondary'}
              onClick={() => {
                setSplitStrategy('ranges');
              }}
            >
              Split by Page Ranges
            </Button>
            <Button
              size="sm"
              variant={splitStrategy === 'individual' ? 'primary' : 'secondary'}
              onClick={() => {
                setSplitStrategy('individual');
              }}
            >
              Split Every Page Separately
            </Button>
          </div>

          {splitStrategy === 'ranges' ? (
            <Input
              label="Page ranges"
              value={splitRangesText}
              onChange={(e) => {
                setSplitRangesText(e.target.value);
              }}
              helperText="Separate output parts with commas or semicolons, e.g. '1-2, 3-4' or '1,3; 2,4'."
            />
          ) : null}

          <Button
            variant="primary"
            isLoading={isBusy}
            disabled={!activeSplitDoc}
            onClick={() => void handleSplit()}
          >
            Execute Split PDF
          </Button>
        </Card>
      )}
    </div>
  );
}
