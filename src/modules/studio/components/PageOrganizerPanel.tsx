import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { documentService, type DocumentSummary } from '@/modules/documents';
import { AdSlot } from '@/shared/components/common';
import { Alert, Badge, Button, Card, Input, ProgressBar } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import {
  browserDeletePages,
  browserExtractPages,
  browserReorderPages,
  browserRotatePages,
} from '../engines/browserPdfEngine';
import { decideClientProcessingRoute, detectDeviceMemoryGb } from '../engines/hybridRouter';
import { useInvalidateJobsMutation } from '../hooks/useProcessing';
import { processingService } from '../services/processingService';
import type {
  BrowserGeneratedArtifact,
  PrivacyPreference,
  ProcessingJobDetail,
} from '../types/processing';
import { PdfCanvasPreview } from './PdfCanvasPreview';
import { PdfThumbnailTile, type PageOrganizerItem } from './PdfThumbnailTile';
import { ProcessingResultBanner } from './ProcessingResultBanner';

export interface PageOrganizerPanelProps {
  organisationId: string;
  documents: DocumentSummary[];
  initialDocumentId?: string | null;
}

interface OrganizerWorkspaceProps {
  organisationId: string;
  activeDoc: DocumentSummary;
  preference: PrivacyPreference;
  outputFilename: string;
}

type OrganizerToolKey = 'delete_pages' | 'extract_pages' | 'reorder_pages' | 'rotate_pages';
const THUMBNAIL_PAGE_WINDOW = 24;

function scrollResultIntoView(el: HTMLDivElement | null): void {
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function OrganizerWorkspace({
  organisationId,
  activeDoc,
  preference,
  outputFilename,
}: OrganizerWorkspaceProps) {
  const navigate = useNavigate();
  const resultRef = useRef<HTMLDivElement | null>(null);
  const invalidateJobs = useInvalidateJobsMutation();
  const [pages, setPages] = useState<PageOrganizerItem[]>(() =>
    Array.from({ length: Math.max(0, activeDoc.page_count) }, (_, idx) => ({
      originalPageNumber: idx + 1,
      rotationDelta: 0,
    })),
  );
  const [selectedPageNums, setSelectedPageNums] = useState<Set<number>>(new Set());
  const [previewPage, setPreviewPage] = useState(1);
  const [rangeExpression, setRangeExpression] = useState('');
  const [pageWindowIndex, setPageWindowIndex] = useState(0);
  const [showAllThumbnails, setShowAllThumbnails] = useState(false);

  const [busyTool, setBusyTool] = useState<OrganizerToolKey | null>(null);
  const [cloudJob, setCloudJob] = useState<ProcessingJobDetail | null>(null);
  const [browserArtifacts, setBrowserArtifacts] = useState<BrowserGeneratedArtifact[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const routeDecision = useMemo(
    () =>
      decideClientProcessingRoute({
        operation: 'reorder_pages',
        totalBytes: activeDoc.byte_size,
        pageCount: activeDoc.page_count,
        fileCount: 1,
        isEncrypted: activeDoc.is_encrypted,
        deviceMemoryGb: detectDeviceMemoryGb(),
        preference,
      }),
    [activeDoc, preference],
  );

  const toggleSelect = (pageNumber: number) => {
    setSelectedPageNums((prev) => {
      const next = new Set(prev);
      if (next.has(pageNumber)) {
        next.delete(pageNumber);
      } else {
        next.add(pageNumber);
      }
      return next;
    });
  };

  const applyRangeSelection = () => {
    const next = new Set<number>();
    for (const partRaw of rangeExpression.split(',')) {
      const part = partRaw.trim();
      if (!part) {
        continue;
      }
      if (part.includes('-')) {
        const [aStr, bStr] = part.split('-');
        const start = Number(aStr);
        const end = Number(bStr);
        if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
          for (let p = Math.max(1, start); p <= Math.min(activeDoc.page_count, end); p += 1) {
            next.add(p);
          }
        }
      } else {
        const p = Number(part);
        if (!Number.isNaN(p) && p >= 1 && p <= activeDoc.page_count) {
          next.add(p);
        }
      }
    }
    setSelectedPageNums(next);
  };

  const movePage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= pages.length) {
      return;
    }
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      if (moved) {
        next.splice(toIndex, 0, moved);
      }
      return next;
    });
  };

  const rotatePage = (pageNumber: number, delta: number) => {
    setPages((prev) =>
      prev.map((item) =>
        item.originalPageNumber === pageNumber
          ? { ...item, rotationDelta: (item.rotationDelta + delta) % 360 }
          : item,
      ),
    );
  };

  const rotateSelected = (delta: number) => {
    const targetSet =
      selectedPageNums.size > 0
        ? selectedPageNums
        : new Set(pages.map((p) => p.originalPageNumber));
    setPages((prev) =>
      prev.map((item) =>
        targetSet.has(item.originalPageNumber)
          ? { ...item, rotationDelta: (item.rotationDelta + delta) % 360 }
          : item,
      ),
    );
  };

  const runTool = async (toolKey: OrganizerToolKey) => {
    setBusyTool(toolKey);
    setErrorMessage(null);
    setCloudJob(null);
    setBrowserArtifacts([]);

    try {
      const selectedSorted = Array.from(selectedPageNums).sort((a, b) => a - b);
      const useBrowser =
        routeDecision.selectedEngine === 'browser' && preference !== 'cloud_required';

      if (useBrowser) {
        const startedAt = performance.now();
        const bytes = await documentService.fetchPdfBytes(organisationId, activeDoc.id);
        let artifact: BrowserGeneratedArtifact;
        let params: Record<string, unknown> = {};

        if (toolKey === 'delete_pages') {
          artifact = await browserDeletePages(bytes, selectedSorted, outputFilename);
          params = { pages_to_delete: selectedSorted };
        } else if (toolKey === 'extract_pages') {
          artifact = await browserExtractPages(bytes, selectedSorted, outputFilename);
          params = { pages: selectedSorted };
        } else if (toolKey === 'reorder_pages') {
          const order = pages.map((p) => p.originalPageNumber);
          artifact = await browserReorderPages(bytes, order, outputFilename);
          params = { page_order: order };
        } else {
          const rotationMap: Record<number, number> = {};
          for (const item of pages) {
            if (item.rotationDelta !== 0) {
              rotationMap[item.originalPageNumber] = item.rotationDelta;
            }
          }
          artifact = await browserRotatePages(bytes, {
            pageRotations: rotationMap,
            outputFilename,
          });
          params = { page_rotations: rotationMap };
        }

        const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
        setBrowserArtifacts([artifact]);
        scrollResultIntoView(resultRef.current);

        await processingService
          .recordBrowserJob({
            organisation_id: organisationId,
            tool_key: toolKey,
            input_document_ids: [activeDoc.id],
            parameters: params,
            output_page_count: artifact.pageCount,
            output_byte_size: artifact.bytes.byteLength,
            duration_ms: durationMs,
            status: 'completed',
          })
          .catch(() => null);
        invalidateJobs();
      } else {
        let job: ProcessingJobDetail;
        if (toolKey === 'delete_pages') {
          job = await processingService.deletePages({
            organisation_id: organisationId,
            document_id: activeDoc.id,
            pages_to_delete: selectedSorted,
            output_filename: outputFilename,
          });
        } else if (toolKey === 'extract_pages') {
          job = await processingService.extractPages({
            organisation_id: organisationId,
            document_id: activeDoc.id,
            pages: selectedSorted,
            output_filename: outputFilename,
          });
        } else if (toolKey === 'reorder_pages') {
          job = await processingService.reorderPages({
            organisation_id: organisationId,
            document_id: activeDoc.id,
            page_order: pages.map((p) => p.originalPageNumber),
            output_filename: outputFilename,
          });
        } else {
          const rotationMap: Record<number, number> = {};
          for (const item of pages) {
            if (item.rotationDelta !== 0) {
              rotationMap[item.originalPageNumber] = item.rotationDelta;
            }
          }
          job = await processingService.rotatePages({
            organisation_id: organisationId,
            document_id: activeDoc.id,
            page_rotations: Object.keys(rotationMap).length > 0 ? rotationMap : undefined,
            rotate_all_degrees: Object.keys(rotationMap).length === 0 ? 90 : undefined,
            output_filename: outputFilename,
          });
        }
        setCloudJob(job);
        invalidateJobs();
        scrollResultIntoView(resultRef.current);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF operation failed.');
      invalidateJobs();
    } finally {
      setBusyTool(null);
    }
  };

  const totalBatches = Math.max(1, Math.ceil(pages.length / THUMBNAIL_PAGE_WINDOW));
  const safeBatchIndex = Math.min(pageWindowIndex, totalBatches - 1);
  const startOffset = showAllThumbnails ? 0 : safeBatchIndex * THUMBNAIL_PAGE_WINDOW;
  const visiblePages = showAllThumbnails
    ? pages
    : pages.slice(startOffset, startOffset + THUMBNAIL_PAGE_WINDOW);

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-3 text-xs text-[var(--color-text-secondary)]">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={routeDecision.selectedEngine === 'browser' ? 'accent' : 'success'}>
            Active Engine:{' '}
            {routeDecision.selectedEngine === 'browser'
              ? 'Browser (pdf-lib)'
              : 'Cloud Isolated Worker'}
          </Badge>
          <span>{routeDecision.reason}</span>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void navigate(`${ROUTES.TOOL_PDF_EDITOR}?doc=${encodeURIComponent(activeDoc.id)}`);
          }}
        >
          ✏️ Open in Full PDF Editor
        </Button>
      </div>

      {activeDoc.is_encrypted ? (
        <div className="mt-4">
          <Alert variant="warning" title="Encrypted PDF detected">
            This PDF is password-protected. Page extraction, deletion, rotation, and reordering are
            disabled until decryption support is unlocked in Milestone 6.
          </Alert>
        </div>
      ) : null}

      <div ref={resultRef} className="mt-4 space-y-3">
        {busyTool !== null ? (
          <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--color-info-border)] bg-[var(--color-bg-subtle)] p-4">
            <ProgressBar
              percent={routeDecision.selectedEngine === 'browser' ? 55 : 45}
              label={`Executing ${busyTool.replaceAll('_', ' ')} (${routeDecision.selectedEngine === 'browser' ? 'Browser Sandbox' : 'Isolated Cloud Worker'})...`}
            />
            <AdSlot placement="processing" />
          </div>
        ) : null}
        <ProcessingResultBanner
          organisationId={organisationId}
          cloudJob={cloudJob}
          browserArtifacts={browserArtifacts}
          errorMessage={errorMessage}
        />
      </div>

      {!activeDoc.is_encrypted ? (
        <div className="mt-5 grid gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            <Card className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSelectedPageNums(new Set(pages.map((p) => p.originalPageNumber)));
                    }}
                  >
                    Select All
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSelectedPageNums(new Set());
                    }}
                  >
                    Clear ({String(selectedPageNums.size)})
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSelectedPageNums(
                        new Set(
                          pages
                            .filter((p) => p.originalPageNumber % 2 === 1)
                            .map((p) => p.originalPageNumber),
                        ),
                      );
                    }}
                  >
                    Odd
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSelectedPageNums(
                        new Set(
                          pages
                            .filter((p) => p.originalPageNumber % 2 === 0)
                            .map((p) => p.originalPageNumber),
                        ),
                      );
                    }}
                  >
                    Even
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="Page range selection"
                    placeholder="e.g. 1-3, 5"
                    value={rangeExpression}
                    onChange={(e) => {
                      setRangeExpression(e.target.value);
                    }}
                    className="w-28 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
                  />
                  <Button size="sm" variant="secondary" onClick={applyRangeSelection}>
                    Select Range
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-[var(--color-border-default)] pt-3">
                <Button
                  size="sm"
                  variant="danger"
                  isLoading={busyTool === 'delete_pages'}
                  disabled={
                    busyTool !== null ||
                    selectedPageNums.size === 0 ||
                    selectedPageNums.size >= pages.length
                  }
                  onClick={() => {
                    void runTool('delete_pages');
                  }}
                >
                  Delete Selected
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={busyTool === 'extract_pages'}
                  disabled={busyTool !== null || selectedPageNums.size === 0}
                  onClick={() => {
                    void runTool('extract_pages');
                  }}
                >
                  Extract Selected
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyTool !== null}
                  onClick={() => {
                    rotateSelected(90);
                  }}
                >
                  Rotate +90° Preview
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={busyTool === 'rotate_pages'}
                  disabled={busyTool !== null}
                  onClick={() => {
                    void runTool('rotate_pages');
                  }}
                >
                  Save Rotations
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={busyTool === 'reorder_pages'}
                  disabled={busyTool !== null}
                  onClick={() => {
                    void runTool('reorder_pages');
                  }}
                >
                  Save New Order
                </Button>
              </div>

              {pages.length > THUMBNAIL_PAGE_WINDOW ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)] pt-3 text-xs text-[var(--color-text-secondary)]">
                  <span>
                    Showing thumbnails {String(startOffset + 1)}–
                    {String(startOffset + visiblePages.length)} of {String(pages.length)} pages
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!showAllThumbnails ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={safeBatchIndex === 0}
                          onClick={() => {
                            setPageWindowIndex((idx) => Math.max(0, idx - 1));
                          }}
                        >
                          Prev 24
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={safeBatchIndex >= totalBatches - 1}
                          onClick={() => {
                            setPageWindowIndex((idx) => Math.min(totalBatches - 1, idx + 1));
                          }}
                        >
                          Next 24
                        </Button>
                      </>
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setShowAllThumbnails((v) => !v);
                      }}
                    >
                      {showAllThumbnails ? 'Paginate (24/view)' : 'Show All Pages'}
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {visiblePages.map((item, idx) => (
                <PdfThumbnailTile
                  key={item.originalPageNumber}
                  organisationId={organisationId}
                  documentId={activeDoc.id}
                  item={item}
                  slotIndex={startOffset + idx}
                  totalSlots={pages.length}
                  isSelected={selectedPageNums.has(item.originalPageNumber)}
                  isActivePreview={previewPage === item.originalPageNumber}
                  onToggleSelect={toggleSelect}
                  onPreviewPage={(pageNum) => {
                    setPreviewPage(pageNum);
                  }}
                  onRotatePage={rotatePage}
                  onMovePage={movePage}
                />
              ))}
            </div>
          </div>

          <div className="xl:col-span-5">
            <PdfCanvasPreview
              organisationId={organisationId}
              documentId={activeDoc.id}
              documentTitle={activeDoc.title}
              pageNumber={previewPage}
              totalPages={activeDoc.page_count}
              onPageChange={(pageNum) => {
                setPreviewPage(pageNum);
              }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

export function PageOrganizerPanel({
  organisationId,
  documents,
  initialDocumentId,
}: PageOrganizerPanelProps) {
  const [selectedDocId, setSelectedDocId] = useState<string>(() =>
    initialDocumentId && documents.some((d) => d.id === initialDocumentId)
      ? initialDocumentId
      : (documents[0]?.id ?? ''),
  );
  const [preference, setPreference] = useState<PrivacyPreference>('auto');
  const [outputFilename, setOutputFilename] = useState('organized.pdf');

  const activeDoc = useMemo(() => {
    if (selectedDocId) {
      const matched = documents.find((d) => d.id === selectedDocId);
      if (matched) {
        return matched;
      }
    }
    return documents[0] ?? null;
  }, [documents, selectedDocId]);

  if (!activeDoc) {
    return (
      <Alert variant="info" title="No documents uploaded yet">
        Upload a PDF in your Document Library or using the dropzone above to open Page Organizer.
      </Alert>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="grid gap-4 lg:grid-cols-3">
          <div>
            <label
              htmlFor="studio-doc-select"
              className="mb-1.5 block text-sm font-medium text-[var(--color-text-primary)]"
            >
              Source PDF Document
            </label>
            <select
              id="studio-doc-select"
              value={activeDoc.id}
              onChange={(e) => {
                setSelectedDocId(e.target.value);
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} ({String(doc.page_count)} pages)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="engine-preference-select"
              className="mb-1.5 block text-sm font-medium text-[var(--color-text-primary)]"
            >
              Hybrid Execution Mode
            </label>
            <select
              id="engine-preference-select"
              value={preference}
              onChange={(e) => {
                setPreference(e.target.value as PrivacyPreference);
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="auto">Auto Hybrid Router (Recommended)</option>
              <option value="browser_preferred">Browser Sandbox (pdf-lib)</option>
              <option value="cloud_required">Isolated Cloud Worker (Saved Job)</option>
            </select>
          </div>

          <Input
            label="Output Filename"
            value={outputFilename}
            onChange={(e) => {
              setOutputFilename(e.target.value);
            }}
            placeholder="organized.pdf"
          />
        </div>

        <OrganizerWorkspace
          key={activeDoc.id}
          organisationId={organisationId}
          activeDoc={activeDoc}
          preference={preference}
          outputFilename={outputFilename}
        />
      </Card>
    </div>
  );
}
