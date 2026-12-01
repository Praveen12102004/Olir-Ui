import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { useAuth } from '@/modules/auth';
import {
  documentService,
  readBlobUint8Array,
  triggerBlobDownload,
  useDocumentsQuery,
  validatePdfFileBeforeUpload,
} from '@/modules/documents';
import { EphemeralSharePanel } from '@/modules/shares';
import { loadPdfJsDocument } from '@/modules/studio/engines/pdfJsRenderer';
import {
  consumeStagedToolFiles,
  stageFilesForNextTool,
} from '@/modules/tools/utils/toolChainTransfer';
import { generateSampleEditablePdfFile } from '@/modules/tools/utils/samplePdfGenerator';
import { ToolChainNextBar } from '@/modules/tools/components/ToolChainNextBar';
import { AdSlot } from '@/shared/components/common';
import { Alert, Badge, Button, Card, ProgressBar } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { EditorCanvas } from '../components/EditorCanvas';
import { EditorPagePanel } from '../components/EditorPagePanel';
import { EditorToolbar } from '../components/EditorToolbar';
import { exportEditedPdf } from '../engines/pdfEditorExporter';
import { useEditorState } from '../hooks/useEditorState';
import type { ImageAnnotation } from '../types/editor';

type EditorStage = 'starting' | 'loading' | 'editing' | 'exporting' | 'download';

async function normalizeImageToEmbeddable(file: File): Promise<{
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  dataUrl: string;
  aspectRatio: number;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => {
        resolve(el);
      };
      el.onerror = () => {
        reject(new Error('Could not decode image file.'));
      };
      el.src = objectUrl;
    });

    const aspectRatio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1.5;

    if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
      const bytes = await readBlobUint8Array(file);
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(800, img.naturalWidth);
      canvas.height = Math.round(canvas.width / aspectRatio);
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
      return {
        bytes,
        mimeType: 'image/jpeg',
        dataUrl: canvas.toDataURL('image/jpeg', 0.9),
        aspectRatio,
      };
    }

    // Normalize PNG / WebP into crisp PNG bytes cleanly via canvas
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1200, img.naturalWidth || 400);
    canvas.height = Math.max(1, Math.round(canvas.width / aspectRatio));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing canvas is unavailable.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode PNG image.'));
      }, 'image/png');
    });
    const pngBytes = await readBlobUint8Array(pngBlob);
    return {
      bytes: pngBytes,
      mimeType: 'image/png',
      dataUrl,
      aspectRatio,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function PdfEditorPage() {
  usePageSeo({
    title: 'Edit PDF Free Online (Word Mode)',
    description:
      'Edit or erase existing PDF text inline like Word, add annotations, signatures, shapes, watermarks, and page numbers 100% locally in your browser.',
    canonicalPath: ROUTES.TOOL_PDF_EDITOR,
    jsonLdToolName: 'PDFOLIR Edit PDF (Word Mode)',
  });

  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isAnnotatorRoute = location.pathname === ROUTES.TOOL_ANNOTATOR;
  const requestedDocId = searchParams.get('doc');
  const isChainedOpen = searchParams.get('chained') === '1';
  const { user, organisations } = useAuth();
  const activeOrg = organisations[0];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stage, setStage] = useState<EditorStage>('starting');
  const [loadingPct, setLoadingPct] = useState(0);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [sourceFilename, setSourceFilename] = useState('document.pdf');
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [pdfDocProxy, setPdfDocProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [basePageWidth, setBasePageWidth] = useState(595);
  const [zoom, setZoom] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 0.56 : 0.95,
  );

  const [exportedBytes, setExportedBytes] = useState<Uint8Array | null>(null);
  const [showZeroKnowledgeShare, setShowZeroKnowledgeShare] = useState(false);
  const [isSavingToLibrary, setIsSavingToLibrary] = useState(false);
  const [librarySaveSuccess, setLibrarySaveSuccess] = useState(false);
  const [ocrStatusByPage, setOcrStatusByPage] = useState<
    Record<number, 'idle' | 'scanning' | 'done' | 'unavailable'>
  >({});
  const [ocrRetryTick, setOcrRetryTick] = useState(0);

  const docsQuery = useDocumentsQuery(activeOrg?.id, '');
  const editor = useEditorState();
  const resetEditorAll = editor.resetAll;
  const setEditorTool = editor.setTool;
  const undoEditor = editor.undo;
  const redoEditor = editor.redo;
  const deleteSelectedAnnotation = editor.deleteAnnotation;
  const selectedAnnotationId = editor.selectedAnnotationId;

  const openPdfBytes = useCallback(
    async (bytes: Uint8Array, filename: string) => {
      setStage('loading');
      setLoadingPct(25);
      setLoadingLabel('Reading PDF document & page layout...');
      setErrorMessage(null);
      setExportedBytes(null);
      setShowZeroKnowledgeShare(false);
      setLibrarySaveSuccess(false);
      try {
        setLoadingPct(60);
        setLoadingLabel('Preparing interactive Word-mode canvas...');
        const doc = await loadPdfJsDocument(bytes);
        setLoadingPct(95);
        resetEditorAll();
        if (isAnnotatorRoute) {
          setEditorTool('highlight');
        }
        setOcrStatusByPage({});
        setOcrRetryTick(0);
        setSourceBytes(bytes);
        setSourceFilename(filename);
        setPdfDocProxy(doc);
        setPageCount(doc.numPages);
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          const fitZoom = Math.max(0.42, Math.min(1, (window.innerWidth - 36) / 595));
          setZoom(Number(fitZoom.toFixed(2)));
        }
        setLoadingPct(100);
        setStage('editing');
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to open this PDF for editing.',
        );
        setStage('starting');
      }
    },
    [isAnnotatorRoute, resetEditorAll, setEditorTool],
  );

  const handlePageSizeDetected = useCallback((size: { width: number; height: number }) => {
    setBasePageWidth(size.width);
  }, []);

  const handleOcrStatusChange = useCallback(
    (pageIdx: number, status: 'idle' | 'scanning' | 'done' | 'unavailable') => {
      setOcrStatusByPage((prev) =>
        prev[pageIdx] === status ? prev : { ...prev, [pageIdx]: status },
      );
    },
    [],
  );

  useEffect(() => {
    if (!isChainedOpen || sourceBytes !== null) {
      return;
    }
    const staged = consumeStagedToolFiles();
    const first = staged[0];
    if (!first) return;
    void readBlobUint8Array(first).then((bytes) => openPdfBytes(bytes, first.name));
  }, [isChainedOpen, sourceBytes, openPdfBytes]);

  useEffect(() => {
    if (stage !== 'editing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoEditor();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        e.preventDefault();
        redoEditor();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationId) {
        e.preventDefault();
        deleteSelectedAnnotation(selectedAnnotationId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [stage, undoEditor, redoEditor, deleteSelectedAnnotation, selectedAnnotationId]);

  // If navigated with ?doc=<id> while authenticated, auto-load workspace PDF cleanly
  useEffect(() => {
    if (!requestedDocId || !activeOrg?.id || sourceBytes !== null) {
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) setStage('loading');
    });
    documentService
      .fetchPdfBytes(activeOrg.id, requestedDocId)
      .then((bytes) => {
        if (!cancelled) {
          const matching = docsQuery.data?.items.find((d) => d.id === requestedDocId);
          void openPdfBytes(bytes, matching?.original_filename ?? 'workspace-document.pdf');
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMessage(err instanceof Error ? err.message : 'Could not load workspace PDF.');
          setStage('starting');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requestedDocId, activeOrg?.id, sourceBytes, docsQuery.data?.items, openPdfBytes]);

  const handleSelectedFile = async (file: File) => {
    const check = await validatePdfFileBeforeUpload(file);
    if (!check.valid) {
      setErrorMessage(check.error ?? 'Invalid PDF file.');
      return;
    }
    const bytes = await readBlobUint8Array(file);
    await openPdfBytes(bytes, file.name);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      void handleSelectedFile(file);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleSelectedFile(file);
      e.target.value = '';
    }
  };

  const handleInsertImageFile = async (file: File) => {
    try {
      const normalized = await normalizeImageToEmbeddable(file);
      const widthFrac = 0.28;
      const heightFrac = Math.min(0.4, widthFrac / normalized.aspectRatio);
      const ann: ImageAnnotation = {
        id: `img-${String(Date.now())}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        x: 0.35,
        y: 0.3,
        width: widthFrac,
        height: heightFrac,
        dataUrl: normalized.dataUrl,
        mimeType: normalized.mimeType,
        bytes: normalized.bytes,
        pageIndex: editor.currentPageIndex,
      };
      editor.addAnnotation(ann);
      editor.setTool('select');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not insert image.');
    }
  };

  const handleExportPdf = async () => {
    if (!sourceBytes) return;
    setStage('exporting');
    setLoadingPct(28);
    setLoadingLabel('Embedding edits, annotations & typography into PDF...');
    setErrorMessage(null);
    const ticker = window.setInterval(() => {
      setLoadingPct((prev) => (prev < 88 ? Math.min(88, prev + 12) : prev));
    }, 180);
    try {
      const outBytes = await exportEditedPdf({
        originalPdfBytes: sourceBytes,
        annotations: editor.annotations,
        textBlocksByPage: editor.textBlocksByPage,
        watermark: editor.watermark,
        pageNumbers: editor.pageNumbers,
      });
      setLoadingPct(100);
      setExportedBytes(outBytes);
      setStage('download');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export edited PDF.');
      setStage('editing');
    } finally {
      window.clearInterval(ticker);
    }
  };

  const triggerEditedDownload = () => {
    if (!exportedBytes) return;
    const baseName = sourceFilename.replace(/\.pdf$/i, '') || 'document';
    const copy = new Uint8Array(exportedBytes.byteLength);
    copy.set(exportedBytes);
    triggerBlobDownload(
      new Blob([copy.buffer], { type: 'application/pdf' }),
      `${baseName}-edited.pdf`,
    );
  };

  const handleSaveToWorkspace = async () => {
    if (!exportedBytes || !activeOrg?.id) return;
    setIsSavingToLibrary(true);
    setErrorMessage(null);
    try {
      const baseName = sourceFilename.replace(/\.pdf$/i, '') || 'document';
      const copy = new Uint8Array(exportedBytes.byteLength);
      copy.set(exportedBytes);
      const file = new File([copy.buffer], `${baseName}-edited.pdf`, { type: 'application/pdf' });
      await documentService.uploadPdf(activeOrg.id, file);
      setLibrarySaveSuccess(true);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save to workspace library.');
    } finally {
      setIsSavingToLibrary(false);
    }
  };

  const editsCountByPage = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const ann of editor.annotations) {
      counts[ann.pageIndex] = (counts[ann.pageIndex] ?? 0) + 1;
    }
    for (const [pageIdxStr, blocks] of Object.entries(editor.textBlocksByPage)) {
      const pageIdx = Number(pageIdxStr);
      const changed = blocks.filter((b) => b.isDeleted || b.editedText !== b.originalText).length;
      if (changed > 0) {
        counts[pageIdx] = (counts[pageIdx] ?? 0) + changed;
      }
    }
    return counts;
  }, [editor.annotations, editor.textBlocksByPage]);

  const currentBlocks = editor.textBlocksByPage[editor.currentPageIndex] ?? [];
  const currentOcrStatus = ocrStatusByPage[editor.currentPageIndex] ?? 'idle';
  const hasNativeOrOcrBlocks = currentBlocks.some((b) => b.source !== 'visual');
  const hasVisualBlocksOnly = currentBlocks.length > 0 && !hasNativeOrOcrBlocks;

  return (
    <div className="mx-auto w-full max-w-[1560px] px-3 py-5 sm:px-6 sm:py-8 lg:px-10">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Choose PDF file to edit"
      />

      {errorMessage ? (
        <div className="mb-4">
          <Alert variant="danger" title="PDF Editor Notice">
            {errorMessage}
          </Alert>
        </div>
      ) : null}

      {/* STAGE 1: Starting / Hero Upload Screen (warm cream editorial theme) */}
      {stage === 'starting' ? (
        <div className="space-y-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge variant="accent">100% Free · Browser Private · Mobile &amp; Desktop</Badge>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-5xl">
              Edit PDF Documents
            </h1>
            <p className="mt-3 text-sm text-[var(--color-text-secondary)] sm:text-base">
              Edit or erase existing PDF text just like Word, add new text boxes, insert images or
              signatures, highlight, draw freehand, add stamps, watermarks, and page numbers — free
              forever.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => {
              setIsDragOver(false);
            }}
            onDrop={handleDrop}
            className={`mx-auto max-w-2xl rounded-2xl border-2 border-dashed p-8 text-center transition-all sm:p-12 ${
              isDragOver
                ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] shadow-[var(--shadow-accent-glow)]'
                : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] hover:border-[var(--color-accent-primary)]'
            }`}
          >
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                variant="primary"
                className="min-h-[54px] w-full px-8 text-base font-bold sm:w-auto"
                onClick={() => fileInputRef.current?.click()}
              >
                Select PDF file
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="min-h-[54px] w-full px-6 text-sm font-semibold sm:w-auto"
                onClick={() => {
                  void generateSampleEditablePdfFile().then((sample) => handleSelectedFile(sample));
                }}
              >
                Try Sample Editable PDF
              </Button>
            </div>
            <p className="mt-3 text-xs text-[var(--color-text-muted)]">
              or drag and drop your PDF anywhere inside this box (up to 50 MiB, runs privately on
              your device)
            </p>

            {user && activeOrg && (docsQuery.data?.items.length ?? 0) > 0 ? (
              <div className="mt-6 border-t border-[var(--color-border-default)] pt-4">
                <p className="mb-2 text-xs font-medium text-[var(--color-text-secondary)]">
                  Or pick a PDF from your {activeOrg.name} Library:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {docsQuery.data?.items.slice(0, 5).map((doc) => (
                    <Button
                      key={doc.id}
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        void documentService
                          .fetchPdfBytes(activeOrg.id, doc.id)
                          .then((bytes) => openPdfBytes(bytes, doc.original_filename));
                      }}
                    >
                      📄 {doc.title} ({String(doc.page_count)}p)
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <AdSlot placement="starting" />
        </div>
      ) : null}

      {/* STAGE 2: Loading / Exporting */}
      {stage === 'loading' || stage === 'exporting' ? (
        <div className="space-y-6 py-8">
          <Card className="mx-auto max-w-2xl space-y-4 border-[var(--color-info-border)] p-6 sm:p-8">
            <ProgressBar
              percent={loadingPct || 25}
              label={
                loadingLabel ||
                (stage === 'loading'
                  ? 'Preparing PDF pages & editable text blocks...'
                  : 'Generating your edited PDF...')
              }
            />
            <p className="text-center text-xs text-[var(--color-text-muted)]">
              Running cleanly inside your browser — never shared with advertisers.
            </p>
          </Card>
          <AdSlot placement="processing" />
        </div>
      ) : null}

      {/* STAGE 3: Active Word-Style & Annotation PDF Editor */}
      {stage === 'editing' && pdfDocProxy ? (
        <div className="space-y-4 pb-24 lg:pb-6">
          {/* Compact Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setStage('starting');
                  setSourceBytes(null);
                  setPdfDocProxy(null);
                }}
              >
                ← Change File
              </Button>
              <span className="truncate text-xs font-semibold text-[var(--color-text-primary)] sm:text-sm">
                {sourceFilename}
              </span>
              <Badge variant="accent">
                Page {String(editor.currentPageIndex + 1)} / {String(pageCount)}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={editor.currentPageIndex <= 0}
                onClick={() => {
                  editor.setPage(editor.currentPageIndex - 1);
                }}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={editor.currentPageIndex >= pageCount - 1}
                onClick={() => {
                  editor.setPage(editor.currentPageIndex + 1);
                }}
              >
                Next
              </Button>

              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => {
                  setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))));
                }}
                className="min-h-[34px] min-w-[34px] rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-peach)]/50"
              >
                -
              </button>
              <span className="px-1 text-xs text-[var(--color-text-secondary)]">
                {String(Math.round(zoom * 100))}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => {
                  setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))));
                }}
                className="min-h-[34px] min-w-[34px] rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-peach)]/50"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => {
                  const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
                  const targetW = vw < 1024 ? vw - 36 : Math.min(820, vw - 440);
                  const fit = Math.max(0.4, Math.min(1.6, targetW / Math.max(200, basePageWidth)));
                  setZoom(Number(fit.toFixed(2)));
                }}
                className="min-h-[34px] rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                Fit
              </button>

              <Button
                size="sm"
                variant="primary"
                className="font-bold"
                onClick={() => {
                  void handleExportPdf();
                }}
              >
                Save &amp; Download PDF
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-info-bg)] px-3 py-2 text-xs text-[var(--color-info-text)]">
            <span>
              {editor.activeTool === 'edit-text'
                ? currentOcrStatus === 'scanning'
                  ? `Reading Page ${String(editor.currentPageIndex + 1)} words via offline OCR... You can already click any outlined box or drag across any word below.`
                  : currentBlocks.length > 0
                    ? hasNativeOrOcrBlocks
                      ? `Word Mode Active (${String(currentBlocks.length)} editable lines on Page ${String(editor.currentPageIndex + 1)}): Click any outlined text line to edit/erase directly like Word, or drag across any area to replace.`
                      : `Visual Word Mode Active (${String(currentBlocks.length)} detected text regions on Page ${String(editor.currentPageIndex + 1)}): Click any dashed line box or word directly to whiteout & replace, or click Re-scan Page Words (OCR).`
                    : `Page ${String(editor.currentPageIndex + 1)} is image/scanned (0 lines detected): Click or drag across any word below to whiteout & replace it directly.`
                : editor.activeTool === 'eraser'
                  ? 'Whiteout & Erase Mode: Click added items or existing words to whiteout, or drag across any area to erase it.'
                  : editor.activeTool === 'text'
                    ? 'Tap anywhere to type, or drag across an existing word to cover & replace it.'
                    : editor.activeTool === 'select'
                      ? 'Select / Scroll Mode: Drag added items to move them, or scroll comfortably on mobile.'
                      : `Active tool: ${editor.activeTool}. Draw or tap on the page canvas.`}
            </span>
            {editor.activeTool === 'edit-text' &&
            (currentBlocks.length === 0 || hasVisualBlocksOnly) ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={currentOcrStatus === 'scanning'}
                  onClick={() => {
                    setOcrRetryTick((t) => t + 1);
                  }}
                >
                  Auto-Read Page Words (OCR)
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (sourceBytes) {
                      const copy = new Uint8Array(sourceBytes.byteLength);
                      copy.set(sourceBytes);
                      stageFilesForNextTool([
                        new File([copy], sourceFilename, { type: 'application/pdf' }),
                      ]);
                    }
                    void navigate(`${ROUTES.TOOL_OCR}?chained=1`);
                  }}
                >
                  OCR Full PDF
                </Button>
              </div>
            ) : null}
          </div>

          {/* Workspace Columns */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <EditorPagePanel
              pdfDoc={pdfDocProxy}
              pageCount={pageCount}
              currentPageIndex={editor.currentPageIndex}
              editsCountByPage={editsCountByPage}
              onSelectPage={(idx) => {
                editor.setPage(idx);
              }}
            />

            <div className="min-w-0 flex-1 overflow-auto rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[#EDE5D8] p-3 sm:p-6">
              <EditorCanvas
                pdfDoc={pdfDocProxy}
                currentPageIndex={editor.currentPageIndex}
                zoom={zoom}
                annotations={editor.annotations}
                textBlocks={currentBlocks}
                activeTool={editor.activeTool}
                activeColor={editor.activeColor}
                activeFontSize={editor.activeFontSize}
                activeFontFamily={editor.activeFontFamily}
                activeBold={editor.activeBold}
                activeItalic={editor.activeItalic}
                activeStrokeWidth={editor.activeStrokeWidth}
                activeStampType={editor.activeStampType}
                selectedAnnotationId={editor.selectedAnnotationId}
                selectedTextBlockId={editor.selectedTextBlockId}
                onPageSizeDetected={handlePageSizeDetected}
                onTextBlocksExtracted={editor.registerPageTextBlocks}
                onUpdateTextBlock={editor.updateTextBlock}
                onRestoreTextBlock={editor.restoreTextBlock}
                onSelectTextBlock={editor.selectTextBlock}
                onAddAnnotation={editor.addAnnotation}
                onSelectAnnotation={editor.selectAnnotation}
                onUpdateAnnotation={editor.updateAnnotation}
                onDeleteAnnotation={editor.deleteAnnotation}
                onOcrStatusChange={handleOcrStatusChange}
                ocrRetryTick={ocrRetryTick}
              />
            </div>

            <EditorToolbar
              activeTool={editor.activeTool}
              activeColor={editor.activeColor}
              activeFontSize={editor.activeFontSize}
              activeFontFamily={editor.activeFontFamily}
              activeBold={editor.activeBold}
              activeItalic={editor.activeItalic}
              activeStrokeWidth={editor.activeStrokeWidth}
              activeStampType={editor.activeStampType}
              watermark={editor.watermark}
              pageNumbers={editor.pageNumbers}
              canUndo={editor.undoStack.length > 0}
              canRedo={editor.redoStack.length > 0}
              onToolChange={editor.setTool}
              onColorChange={editor.setColor}
              onFontSizeChange={editor.setFontSize}
              onFontFamilyChange={editor.setFontFamily}
              onBoldChange={editor.setBold}
              onItalicChange={editor.setItalic}
              onStrokeWidthChange={editor.setStrokeWidth}
              onStampTypeChange={editor.setStampType}
              onInsertImageFile={(file) => {
                void handleInsertImageFile(file);
              }}
              onWatermarkChange={editor.setWatermark}
              onPageNumbersChange={editor.setPageNumbers}
              onClearPage={() => {
                editor.clearPage(editor.currentPageIndex);
              }}
              onUndo={editor.undo}
              onRedo={editor.redo}
            />
          </div>

          <AdSlot placement="processing" className="mt-2" />
        </div>
      ) : null}

      {/* STAGE 4: Verified Download Screen + Download Ad Slot */}
      {stage === 'download' && exportedBytes ? (
        <div className="mx-auto max-w-2xl space-y-6 py-6 text-center">
          <Card className="border-[var(--color-success-border)] p-8 space-y-5">
            <div className="flex justify-center">
              <Badge variant="success">Ready for Download · 100% Free</Badge>
            </div>
            <h2 className="text-2xl font-bold text-[var(--color-text-primary)] sm:text-3xl">
              Your edited PDF is ready!
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Output size: {(exportedBytes.byteLength / 1024).toFixed(1)} KB · Generated safely
              inside your browser sandbox.
            </p>

            <div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
              <Button
                size="lg"
                variant="primary"
                className="min-h-[50px] px-8 font-bold"
                onClick={triggerEditedDownload}
              >
                ⬇ Download Edited PDF
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="min-h-[50px]"
                onClick={() => {
                  setShowZeroKnowledgeShare((v) => !v);
                }}
              >
                {showZeroKnowledgeShare ? 'Hide Share Link' : '🔥 Burn-After-Download Link'}
              </Button>
              <Button
                size="lg"
                variant="ghost"
                onClick={() => {
                  setStage('editing');
                }}
              >
                ← Continue Editing
              </Button>
            </div>

            {showZeroKnowledgeShare ? (
              <div className="text-left">
                <EphemeralSharePanel
                  presetArtifact={{
                    filename: `${sourceFilename.replace(/\.pdf$/i, '') || 'document'}-edited.pdf`,
                    mimeType: 'application/pdf',
                    bytes: exportedBytes,
                  }}
                />
              </div>
            ) : null}

            <ToolChainNextBar
              artifact={{
                filename: `${sourceFilename.replace(/\.pdf$/i, '') || 'document'}-edited.pdf`,
                mimeType: 'application/pdf',
                bytes: exportedBytes,
              }}
              currentRoute={ROUTES.TOOL_PDF_EDITOR}
            />

            {user && activeOrg ? (
              <div className="border-t border-[var(--color-border-default)] pt-4">
                {librarySaveSuccess ? (
                  <p className="text-xs font-medium text-[var(--color-success-text)]">
                    Saved to {activeOrg.name} Library!{' '}
                    <Link to={ROUTES.LIBRARY} className="underline">
                      Open Library
                    </Link>
                  </p>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={isSavingToLibrary}
                    onClick={() => {
                      void handleSaveToWorkspace();
                    }}
                  >
                    ☁ Save Edited Copy to Workspace Library
                  </Button>
                )}
              </div>
            ) : null}
          </Card>

          <AdSlot placement="download" />
        </div>
      ) : null}
    </div>
  );
}
