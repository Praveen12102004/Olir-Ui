import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { triggerBlobDownload } from '@/modules/documents';
import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';
import { Badge, Button, Card, ProgressBar } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import {
  buildAutoPiiScanRunner,
  readMetric,
  runServerWorkerTool,
} from '../engines/serverWorkerToolsEngine';
import { consumeStagedToolFiles } from '../utils/toolChainTransfer';
import { ToolChainNextBar } from './ToolChainNextBar';
import { AdSlot } from '@/shared/components/common';
import { generateSamplePiiTestPdfFile } from '../utils/samplePdfGenerator';

interface PiiScanCategories {
  emails: string[];
  phones: string[];
  financial_cards: string[];
  government_ids: string[];
  urls: string[];
}

interface PiiInspectionReport {
  page_count: number;
  categories: PiiScanCategories;
  metadata_keys: string[];
  suggested_terms: string[];
  total_sensitive_matches: number;
  has_metadata_risk: boolean;
}

const CATEGORY_LABELS: Array<{
  key: keyof PiiScanCategories;
  label: string;
  tone: 'danger' | 'warning' | 'accent';
}> = [
  { key: 'financial_cards', label: 'Payment Cards (Luhn-Verified)', tone: 'danger' },
  { key: 'government_ids', label: 'Government IDs (SSN / PAN / Aadhaar)', tone: 'danger' },
  { key: 'emails', label: 'Email Addresses', tone: 'warning' },
  { key: 'phones', label: 'Phone Numbers', tone: 'warning' },
  { key: 'urls', label: 'URLs & Internal Links', tone: 'accent' },
];

export function AutoPiiShieldPublicView() {
  const [searchParams] = useSearchParams();
  const isChainedOpen = searchParams.get('chained') === '1';
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!isChainedOpen) return;
    const staged = consumeStagedToolFiles();
    const first = staged[0];
    if (!first) return;
    void Promise.resolve().then(() => {
      setFile((prev) => prev ?? first);
    });
  }, [isChainedOpen]);
  const [scanReport, setScanReport] = useState<PiiInspectionReport | null>(null);
  const [selectedTerms, setSelectedTerms] = useState<Set<string>>(new Set());
  const [extraTermsText, setExtraTermsText] = useState('');
  const [wipeMetadata, setWipeMetadata] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scrubbedResult, setScrubbedResult] = useState<{
    artifact: BrowserGeneratedArtifact;
    summary: string;
  } | null>(null);

  async function handleRunPiiScan() {
    if (!file) return;
    setErrorMsg(null);
    setScrubbedResult(null);
    setProgressPct(15);
    try {
      setIsScanning(true);
      const res = await buildAutoPiiScanRunner([file], {
        onProgress: (pct) => {
          setProgressPct(pct);
        },
      });
      const report = res.inspectionReport as unknown as PiiInspectionReport | undefined;
      if (!report) {
        throw new Error('PII scanner returned no inspection report.');
      }
      setScanReport(report);
      setSelectedTerms(new Set(report.suggested_terms));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to scan PDF for PII.');
    } finally {
      setIsScanning(false);
    }
  }

  function toggleTerm(term: string) {
    setSelectedTerms((prev) => {
      const next = new Set(prev);
      if (next.has(term)) next.delete(term);
      else next.add(term);
      return next;
    });
  }

  async function handleScrubCheckedPii() {
    if (!file) return;
    setErrorMsg(null);
    setProgressPct(20);
    const customTerms = extraTermsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const terms = Array.from(new Set([...selectedTerms, ...customTerms]));
    try {
      setIsScrubbing(true);
      const stem = file.name.replace(/\.pdf$/i, '') || 'document';
      const out = await runServerWorkerTool({
        operation: 'redact_pdf',
        files: [file],
        toolParams: {
          terms,
          wipe_metadata: wipeMetadata,
          output_filename: `${stem}_pii_scrubbed.pdf`,
        },
        defaultFilename: `${stem}_pii_scrubbed.pdf`,
        summaryBuilder: (d) =>
          `Permanently scrubbed ${readMetric(d, 'matched_words_count', '0')} sensitive token occurrence(s) & flattened ${readMetric(d, 'flattened_redacted_pages', '0')} page(s).`,
        hooks: {
          onProgress: (pct) => {
            setProgressPct(pct);
          },
        },
      });
      const artifact = out.artifacts[0];
      if (!artifact) {
        throw new Error('Redaction worker returned no PDF artifact.');
      }
      setScrubbedResult({ artifact, summary: out.summary });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed scrubbing detected PII.');
    } finally {
      setIsScrubbing(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="space-y-3 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge variant="accent">Auto-PII Scrub Shield</Badge>
          <Badge variant="success">Destructive Stream Redaction</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
          Pre-Send PII Shield &amp; Metadata Wiper
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Automatically detect Email addresses, Phone numbers, Luhn-verified cards, SSN/PAN/Aadhaar
          numbers, and hidden DocInfo/XMP metadata — review checkboxes and permanently scrub in 1
          click.
        </p>
      </div>

      <AdSlot placement="starting" />

      <Card className="space-y-5 p-6">
        <div>
          <label
            htmlFor="pii-shield-input"
            className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
          >
            Select PDF to Audit Before Sharing
          </label>
          <input
            id="pii-shield-input"
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              setScanReport(null);
              setScrubbedResult(null);
              setErrorMsg(null);
            }}
            className="block w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] file:mr-3 file:rounded file:border-0 file:bg-[var(--color-accent-primary)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void generateSamplePiiTestPdfFile().then((sample) => {
                  setFile(sample);
                  setScanReport(null);
                  setScrubbedResult(null);
                  setErrorMsg(null);
                });
              }}
            >
              Try Sample PII PDF
            </Button>
            {file ? (
              <p className="text-xs text-[var(--color-success-text)]">
                Ready in memory: <strong>{file.name}</strong>
              </p>
            ) : null}
          </div>
        </div>

        {isScanning || isScrubbing ? (
          <ProgressBar
            percent={progressPct}
            label={
              isScanning
                ? 'Scanning PDF streams for sensitive PII...'
                : 'Scrubbing & flattening redacted pages...'
            }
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

        <div className="flex flex-wrap gap-3">
          <Button
            size="lg"
            variant="primary"
            disabled={!file || isScanning || isScrubbing}
            isLoading={isScanning}
            onClick={() => {
              void handleRunPiiScan();
            }}
          >
            1. Scan PDF for Sensitive PII
          </Button>
          {scanReport ? (
            <Button
              size="lg"
              variant="secondary"
              disabled={isScanning || isScrubbing}
              isLoading={isScrubbing}
              onClick={() => {
                void handleScrubCheckedPii();
              }}
            >
              2. Scrub Checked ({String(selectedTerms.size)}) &amp; Wipe Metadata
            </Button>
          ) : null}
        </div>
      </Card>

      {scanReport ? (
        <Card className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
                Detected Candidates ({scanReport.total_sensitive_matches})
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Metadata keys present:{' '}
                {scanReport.metadata_keys.length > 0 ? scanReport.metadata_keys.join(', ') : 'None'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const all = new Set<string>();
                  CATEGORY_LABELS.forEach(({ key }) => {
                    scanReport.categories[key].forEach((v) => all.add(v));
                  });
                  setSelectedTerms(all);
                }}
              >
                Select All Including URLs
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSelectedTerms(new Set());
                }}
              >
                Clear Selection
              </Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {CATEGORY_LABELS.map(({ key, label, tone }) => {
              const items = scanReport.categories[key];
              return (
                <div
                  key={key}
                  className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {label}
                    </span>
                    <Badge variant={items.length > 0 ? tone : 'neutral'}>
                      {String(items.length)} found
                    </Badge>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-[var(--color-text-muted)]">No matches found</p>
                  ) : (
                    <div className="max-h-36 space-y-1 overflow-auto pr-1">
                      {items.map((term) => (
                        <label
                          key={`${key}:${term}`}
                          className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)]"
                        >
                          <input
                            type="checkbox"
                            checked={selectedTerms.has(term)}
                            onChange={() => {
                              toggleTerm(term);
                            }}
                            className="h-3.5 w-3.5 accent-[var(--color-accent-primary)]"
                          />
                          <span className="truncate font-mono">{term}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-3 border-t border-[var(--color-border-default)] pt-3">
            <label className="flex items-center gap-2 text-xs text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                checked={wipeMetadata}
                onChange={(e) => {
                  setWipeMetadata(e.target.checked);
                }}
                className="h-4 w-4 accent-[var(--color-accent-primary)]"
              />
              Strip DocInfo &amp; XMP XML author/software metadata streams
            </label>
            <textarea
              rows={2}
              value={extraTermsText}
              onChange={(e) => {
                setExtraTermsText(e.target.value);
              }}
              placeholder="Optional extra terms or client names to scrub (comma separated)..."
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
            />
          </div>
        </Card>
      ) : null}

      {scrubbedResult ? (
        <Card className="border-[var(--color-success-border)] p-6 text-center space-y-3">
          <Badge variant="success">Destructive Redaction Complete</Badge>
          <h3 className="text-xl font-bold text-[var(--color-text-primary)]">
            {scrubbedResult.summary}
          </h3>
          <Button
            size="lg"
            variant="primary"
            onClick={() => {
              const copy = new Uint8Array(scrubbedResult.artifact.bytes.byteLength);
              copy.set(scrubbedResult.artifact.bytes);
              triggerBlobDownload(
                new Blob([copy.buffer], { type: 'application/pdf' }),
                scrubbedResult.artifact.filename,
              );
            }}
          >
            ⬇ Download {scrubbedResult.artifact.filename}
          </Button>
          <ToolChainNextBar
            artifact={scrubbedResult.artifact}
            currentRoute={ROUTES.TOOL_PII_SHIELD}
          />
        </Card>
      ) : null}
    </div>
  );
}
