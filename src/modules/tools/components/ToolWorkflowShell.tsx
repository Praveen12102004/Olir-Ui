import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { triggerBlobDownload, validatePdfFileBeforeUpload } from '@/modules/documents';
import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';
import { AdSlot } from '@/shared/components/common';
import { Alert, Badge, Button, Card, ProgressBar } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { formatBytes } from '@/shared/utils/format';
import { EphemeralSharePanel } from '@/modules/shares';
import type { GeneratedToolResult, ToolProgressHooks } from '../engines/publicPdfToolsEngine';
import { consumeStagedToolFiles } from '../utils/toolChainTransfer';
import { ToolChainNextBar } from './ToolChainNextBar';

export interface ToolFaqItem {
  q: string;
  a: string;
}

export interface ToolWorkflowShellProps {
  title: string;
  description: string;
  accept?: string;
  fileKindLabel?: string;
  executionLocationLabel?: string;
  skipStrictPdfMagicCheck?: boolean;
  allowZeroFileMode?: boolean;
  multiple?: boolean;
  minFiles?: number;
  enableCameraCapture?: boolean;
  primaryActionLabel: string;
  faqItems?: ToolFaqItem[];
  renderOptions?: (files: File[]) => ReactNode;
  onRun: (files: File[], hooks: ToolProgressHooks) => Promise<GeneratedToolResult>;
}

function toDownloadBlob(artifact: BrowserGeneratedArtifact): Blob {
  const safeCopy = new Uint8Array(artifact.bytes.byteLength);
  safeCopy.set(artifact.bytes);
  return new Blob([safeCopy.buffer], { type: artifact.mimeType });
}

export function ToolWorkflowShell({
  title,
  description,
  accept = '.pdf,application/pdf',
  fileKindLabel = 'PDF',
  executionLocationLabel = 'Private Browser Processing',
  skipStrictPdfMagicCheck = false,
  allowZeroFileMode = false,
  multiple = false,
  minFiles = 1,
  enableCameraCapture = false,
  primaryActionLabel,
  faqItems,
  renderOptions,
  onRun,
}: ToolWorkflowShellProps) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isChainedOpen = searchParams.get('chained') === '1';

  const inputRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedToolResult | null>(null);
  const [showZeroKnowledgeShare, setShowZeroKnowledgeShare] = useState(false);

  useEffect(() => {
    if (!isChainedOpen) return;
    const staged = consumeStagedToolFiles();
    if (staged.length === 0) return;
    void Promise.resolve().then(() => {
      setFiles((prev) => (prev.length > 0 ? prev : staged));
    });
  }, [isChainedOpen]);

  const acceptFiles = async (rawList: FileList | File[]) => {
    const incoming = Array.from(rawList);
    if (incoming.length === 0) return;

    setErrorMessage(null);
    setResult(null);
    setShowZeroKnowledgeShare(false);
    setIsLoadingFiles(true);
    setProgressPct(10);
    setProgressLabel(`Validating ${String(incoming.length)} selected file(s)...`);

    try {
      const validated: File[] = [];
      for (let idx = 0; idx < incoming.length; idx += 1) {
        const file = incoming[idx];
        if (!file) continue;
        setProgressPct(10 + Math.round(((idx + 1) / incoming.length) * 85));
        setProgressLabel(`Inspecting "${file.name}"...`);

        if (fileKindLabel === 'PDF' && !skipStrictPdfMagicCheck) {
          const check = await validatePdfFileBeforeUpload(file);
          if (!check.valid) {
            setErrorMessage(check.error ?? `"${file.name}" is not a valid PDF.`);
            continue;
          }
        } else if (fileKindLabel === 'Image' && !file.type.startsWith('image/')) {
          setErrorMessage(`"${file.name}" must be a JPG, PNG, or WebP image.`);
          continue;
        } else if (file.size === 0) {
          setErrorMessage(`"${file.name}" is an empty file.`);
          continue;
        }
        validated.push(file);
      }

      if (validated.length > 0) {
        setProgressPct(100);
        setFiles((prev) => (multiple ? [...prev, ...validated] : [validated[0] as File]));
      }
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    void acceptFiles(e.dataTransfer.files);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void acceptFiles(e.target.files);
      e.target.value = '';
    }
  };

  const moveFile = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= files.length) return;
    setFiles((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const executeTool = async () => {
    if (files.length < minFiles) {
      setErrorMessage(
        `Please select at least ${String(minFiles)} ${fileKindLabel} file${minFiles === 1 ? '' : 's'}.`,
      );
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setIsProcessing(true);
    setProgressPct(10);
    setProgressLabel('Starting private browser processing...');
    setErrorMessage(null);
    try {
      const output = await onRun(files, {
        signal: controller.signal,
        onProgress: (pct, text) => {
          setProgressPct(pct);
          setProgressLabel(text);
        },
      });
      setProgressPct(100);
      setResult(output);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to process document.');
    } finally {
      abortRef.current = null;
      setIsProcessing(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleFileChange}
        className="sr-only"
        aria-label={`Select ${fileKindLabel} files`}
      />

      {enableCameraCapture ? (
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Capture document image with camera"
        />
      ) : null}

      <div className="text-center">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
          <Badge variant="success">100% Free · Zero Quotas</Badge>
          <Badge variant="accent">{executionLocationLabel}</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
          {title}
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--color-text-secondary)] sm:text-base">
          {description}
        </p>
      </div>

      {errorMessage ? (
        <Alert variant="danger" title="Check your file or settings">
          {errorMessage}
        </Alert>
      ) : null}

      {/* STAGE 1B: INITIAL FILE VALIDATION LOADING + PROCESSING AD */}
      {isLoadingFiles && files.length === 0 && !result ? (
        <div className="space-y-5">
          <Card className="space-y-4 border-[var(--color-info-border)] p-6">
            <ProgressBar
              percent={progressPct}
              label={progressLabel || 'Loading selected files...'}
            />
          </Card>
          <AdSlot placement="processing" />
        </div>
      ) : null}

      {/* STAGE 1: STARTING HERO UPLOAD */}
      {files.length === 0 && !allowZeroFileMode && !result && !isLoadingFiles ? (
        <div className="space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => {
              setIsDragOver(false);
            }}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all sm:p-14 ${
              isDragOver
                ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] shadow-[var(--shadow-accent-glow)]'
                : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] hover:border-[var(--color-accent-primary)]'
            }`}
          >
            <div className="mx-auto flex max-w-md flex-col items-center gap-3">
              <Button
                size="lg"
                variant="primary"
                className="min-h-[54px] w-full px-8 text-base font-bold sm:w-auto"
                onClick={() => inputRef.current?.click()}
              >
                Select {fileKindLabel} {multiple ? 'files' : 'file'}
              </Button>

              {enableCameraCapture ? (
                <Button
                  size="md"
                  variant="secondary"
                  className="min-h-[44px] w-full sm:w-auto"
                  onClick={() => cameraRef.current?.click()}
                >
                  📷 Capture Scan from Camera
                </Button>
              ) : null}

              <p className="text-xs text-[var(--color-text-muted)]">
                or drop {fileKindLabel} {multiple ? 'files' : 'file'} here · Works cleanly on mobile
                &amp; desktop
              </p>
            </div>
          </div>

          <AdSlot placement="starting" />
        </div>
      ) : null}

      {/* STAGE 2: CONFIGURE & PROCESSING */}
      {(files.length > 0 || allowZeroFileMode) && !result ? (
        <div className="space-y-5">
          <Card className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-3">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Selected Files ({String(files.length)})
              </h2>
              <div className="flex flex-wrap gap-2">
                {multiple ? (
                  <Button size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>
                    + Add More Files
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>
                    Change File
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFiles([]);
                    setErrorMessage(null);
                  }}
                >
                  Clear All
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {files.map((file, idx) => (
                <div
                  key={`${file.name}-${String(idx)}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
                      {multiple ? `${String(idx + 1)}. ` : ''}
                      {file.name}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {multiple ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={idx === 0}
                          onClick={() => {
                            moveFile(idx, -1);
                          }}
                        >
                          ↑
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={idx >= files.length - 1}
                          onClick={() => {
                            moveFile(idx, 1);
                          }}
                        >
                          ↓
                        </Button>
                      </>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        removeFile(idx);
                      }}
                    >
                      ✕
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {renderOptions ? (
              <div className="border-t border-[var(--color-border-default)] pt-4">
                {renderOptions(files)}
              </div>
            ) : null}

            <div className="space-y-4 border-t border-[var(--color-border-default)] pt-4">
              {isProcessing ? (
                <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-bg-subtle)] p-4">
                  <ProgressBar
                    percent={progressPct}
                    label={progressLabel || 'Processing your PDF...'}
                  />
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span>Working privately inside your browser sandbox</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        abortRef.current?.abort();
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[var(--color-text-muted)]">
                  {isProcessing
                    ? 'Please keep this tab open until completion...'
                    : 'Ready · Processed privately without paywalls'}
                </span>

                <Button
                  size="lg"
                  variant="primary"
                  isLoading={isProcessing}
                  disabled={isProcessing || files.length < minFiles}
                  className="min-h-[48px] w-full font-bold sm:w-auto"
                  onClick={() => {
                    void executeTool();
                  }}
                >
                  {isProcessing ? `Processing (${String(progressPct)}%)...` : primaryActionLabel}
                </Button>
              </div>
            </div>
          </Card>

          <AdSlot placement="processing" />
        </div>
      ) : null}

      {/* STAGE 3: DOWNLOAD & RESULT */}
      {result ? (
        <div className="space-y-6">
          <Card className="border-[var(--color-success-border)] p-6 text-center sm:p-8">
            <div className="flex justify-center">
              <Badge variant="success">Completed · Ready to Download</Badge>
            </div>
            <h2 className="mt-3 text-2xl font-bold text-[var(--color-text-primary)]">
              {result.summary}
            </h2>
            {result.originalBytes !== undefined && result.outputBytes !== undefined ? (
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Input: {formatBytes(result.originalBytes)} → Output:{' '}
                {formatBytes(result.outputBytes)}
              </p>
            ) : null}

            {executionLocationLabel === 'Private Browser Processing' ? (
              <div className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-3 py-1 text-[11px] font-medium text-[var(--color-success-text)]">
                <span>🛡 0 KB Uploaded · Zero-Knowledge Privacy Receipt (100% Web Worker)</span>
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {result.artifacts.map((artifact) => (
                <Button
                  key={artifact.filename}
                  size="lg"
                  variant="primary"
                  className="min-h-[48px] font-bold"
                  onClick={() => {
                    triggerBlobDownload(toDownloadBlob(artifact), artifact.filename);
                  }}
                >
                  ⬇ Download {artifact.filename}
                </Button>
              ))}
              {result.artifacts.length > 0 ? (
                <Button
                  size="lg"
                  variant="secondary"
                  className="min-h-[48px]"
                  onClick={() => {
                    setShowZeroKnowledgeShare((v) => !v);
                  }}
                >
                  {showZeroKnowledgeShare ? 'Hide Share Link' : '🔥 Burn-After-Download Link'}
                </Button>
              ) : null}
            </div>

            {showZeroKnowledgeShare && result.artifacts[0] ? (
              <div className="mt-5 text-left">
                <EphemeralSharePanel presetArtifact={result.artifacts[0]} />
              </div>
            ) : null}

            {result.artifacts[0] ? (
              <div className="mt-5">
                <ToolChainNextBar artifact={result.artifacts[0]} currentRoute={location.pathname} />
              </div>
            ) : null}

            {result.inspectionReport ? (
              <div className="mt-6 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-left">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-accent-primary-text)]">
                  Detailed Engine Report
                </p>
                <pre className="max-h-80 overflow-auto text-xs text-[var(--color-text-secondary)]">
                  {JSON.stringify(result.inspectionReport, null, 2)}
                </pre>
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-center gap-3 border-t border-[var(--color-border-default)] pt-4">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setResult(null);
                  setShowZeroKnowledgeShare(false);
                }}
              >
                Adjust Settings
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFiles([]);
                  setResult(null);
                  setShowZeroKnowledgeShare(false);
                  setErrorMessage(null);
                }}
              >
                Process New Files
              </Button>
              <Link
                to={ROUTES.HOME}
                className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-[var(--color-accent-primary-text)] hover:underline"
              >
                All PDF Tools →
              </Link>
            </div>
          </Card>

          <AdSlot placement="download" />
        </div>
      ) : null}

      {faqItems && faqItems.length > 0 ? (
        <section aria-label={`${title} frequently asked questions`} className="space-y-3 pt-4">
          <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
            How {title} Works · FAQ
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {faqItems.map((item) => (
              <Card key={item.q} className="p-4">
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">{item.q}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.a}
                </p>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
