import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { triggerBlobDownload } from '@/modules/documents';
import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';
import { Badge, Button, Card, ProgressBar } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { AdSlot } from '@/shared/components/common';
import {
  buildQaAutoFixRunner,
  readMetric,
  runServerWorkerTool,
} from '../engines/serverWorkerToolsEngine';
import { consumeStagedToolFiles } from '../utils/toolChainTransfer';
import { ToolChainNextBar } from './ToolChainNextBar';
import { generateSampleEditablePdfFile } from '../utils/samplePdfGenerator';

interface QaFinding {
  severity: string;
  category: string;
  message: string;
}

interface QaInspectionReport {
  health_score: number;
  page_count: number;
  has_active_javascript: boolean;
  total_images: number;
  low_dpi_images: number;
  external_links_count: number;
  findings: QaFinding[];
}

interface AutoFixSummaryDetails {
  before_score: number;
  after_score: number;
  score_delta: number;
  target_page_size: string;
  actions_applied: string[];
  before_bytes: number;
  after_bytes: number;
}

export function QaHealthAndFixPublicView() {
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
  const [targetSize, setTargetSize] = useState<'keep' | 'a4' | 'letter'>('keep');
  const [report, setReport] = useState<QaInspectionReport | null>(null);
  const [fixOutcome, setFixOutcome] = useState<{
    artifact: BrowserGeneratedArtifact;
    summary: string;
    details: AutoFixSummaryDetails | null;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleInspect() {
    if (!file) return;
    setErrorMsg(null);
    setFixOutcome(null);
    try {
      setIsBusy(true);
      setProgressPct(25);
      const res = await runServerWorkerTool({
        operation: 'inspect_pdf_health',
        files: [file],
        toolParams: {},
        defaultFilename: 'qa_report.json',
        summaryBuilder: (d) =>
          `PDF Health Score: ${readMetric(d, 'health_score', '0')}/100 across ${readMetric(d, 'page_count', '1')} page(s).`,
        hooks: {
          onProgress: (pct) => {
            setProgressPct(pct);
          },
        },
      });
      setReport((res.inspectionReport as unknown as QaInspectionReport | undefined) ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'QA inspection failed.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleAutoFix() {
    if (!file) return;
    setErrorMsg(null);
    try {
      setIsBusy(true);
      setProgressPct(25);
      const res = await buildQaAutoFixRunner([file], targetSize, {
        onProgress: (pct) => {
          setProgressPct(pct);
        },
      });
      const artifact = res.artifacts[0];
      if (!artifact) {
        throw new Error('Auto-Fix engine returned no repaired PDF artifact.');
      }
      setFixOutcome({
        artifact,
        summary: res.summary,
        details: (res.inspectionReport as unknown as AutoFixSummaryDetails | undefined) ?? null,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auto-Fix failed.');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="space-y-3 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge variant="accent">PDF Health &amp; QA Engine</Badge>
          <Badge variant="success">1-Click Auto-Fix</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
          PDF Health Audit &amp; 1-Click Remediator
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Audit broken XRefs, active JavaScript/OpenAction triggers, external links, and print DPI —
          then repair, sanitize, normalize page size, and compress in 1 click.
        </p>
      </div>

      <AdSlot placement="starting" />

      <Card className="space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="qa-file-input"
              className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Select PDF Document
            </label>
            <input
              id="qa-file-input"
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setReport(null);
                setFixOutcome(null);
                setErrorMsg(null);
              }}
              className="block w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] file:mr-3 file:rounded file:border-0 file:bg-[var(--color-accent-primary)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void generateSampleEditablePdfFile().then((sample) => {
                    setFile(sample);
                    setReport(null);
                    setFixOutcome(null);
                    setErrorMsg(null);
                  });
                }}
              >
                Try Sample Report PDF
              </Button>
              {file ? (
                <p className="text-xs text-[var(--color-success-text)]">
                  Ready in memory: <strong>{file.name}</strong>
                </p>
              ) : null}
            </div>
          </div>
          <div>
            <label
              htmlFor="qa-page-size"
              className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Auto-Fix Page Size Normalization
            </label>
            <select
              id="qa-page-size"
              value={targetSize}
              onChange={(e) => {
                setTargetSize(e.target.value as 'keep' | 'a4' | 'letter');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="keep">Keep Original Page Dimensions</option>
              <option value="a4">Uniform International A4 (Zero Crop)</option>
              <option value="letter">Uniform US Letter (Zero Crop)</option>
            </select>
          </div>
        </div>

        {isBusy ? (
          <ProgressBar
            percent={progressPct}
            label="Running deterministic QA & remediation worker..."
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
            variant="secondary"
            disabled={!file || isBusy}
            onClick={() => {
              void handleInspect();
            }}
          >
            Run Health Score Audit
          </Button>
          <Button
            size="lg"
            variant="primary"
            disabled={!file || isBusy}
            onClick={() => {
              void handleAutoFix();
            }}
          >
            ⚡ Fix All Issues Automatically
          </Button>
        </div>
      </Card>

      {report ? (
        <Card className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
              Current Score: {String(report.health_score)} / 100
            </h2>
            <Badge variant={report.health_score >= 90 ? 'success' : 'warning'}>
              {report.has_active_javascript ? 'Active Script Risk' : 'Clean Script Profile'}
            </Badge>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Pages: {String(report.page_count)} · Embedded Images: {String(report.total_images)}{' '}
            (Low-DPI: {String(report.low_dpi_images)}) · External Links:{' '}
            {String(report.external_links_count)}
          </p>
          {report.findings.length > 0 ? (
            <ul className="space-y-1.5 text-xs">
              {report.findings.map((f, idx) => (
                <li
                  key={`${f.category}-${String(idx)}`}
                  className="rounded border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-[var(--color-text-secondary)]"
                >
                  <strong className="uppercase text-[var(--color-text-primary)]">
                    [{f.severity}]
                  </strong>{' '}
                  {f.message}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--color-success-text)]">
              Zero warnings or script threats found.
            </p>
          )}
        </Card>
      ) : null}

      {fixOutcome ? (
        <Card className="space-y-4 border-[var(--color-success-border)] p-6 text-center">
          <Badge variant="success">Auto-Fix Completed</Badge>
          <h3 className="text-xl font-bold text-[var(--color-text-primary)]">
            {fixOutcome.summary}
          </h3>
          {fixOutcome.details?.actions_applied.length ? (
            <div className="flex flex-wrap justify-center gap-2">
              {fixOutcome.details.actions_applied.map((act) => (
                <Badge key={act} variant="accent">
                  {act.replaceAll('_', ' ')}
                </Badge>
              ))}
            </div>
          ) : null}
          <Button
            size="lg"
            variant="primary"
            onClick={() => {
              const safe = new Uint8Array(fixOutcome.artifact.bytes.byteLength);
              safe.set(fixOutcome.artifact.bytes);
              triggerBlobDownload(
                new Blob([safe.buffer], { type: 'application/pdf' }),
                fixOutcome.artifact.filename,
              );
            }}
          >
            ⬇ Download {fixOutcome.artifact.filename}
          </Button>
          <ToolChainNextBar artifact={fixOutcome.artifact} currentRoute={ROUTES.TOOL_QA} />
        </Card>
      ) : null}
    </div>
  );
}
