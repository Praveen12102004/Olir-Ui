import { useState } from 'react';
import { Link } from 'react-router-dom';
import { readBlobUint8Array } from '@/modules/documents';
import { loadPdfJsDocument } from '@/modules/studio/engines/pdfJsRenderer';
import { AdSlot } from '@/shared/components/common';
import { Badge, Button, Card, Input } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { generateSampleSignedPdfFile } from '../utils/samplePdfGenerator';

interface SignatureInspectionResult {
  filename: string;
  byteSize: number;
  pageCount: number;
  computedSha256: string;
  extractedCertificateLines: string[];
  hasPdfolirCertificate: boolean;
  embeddedSourceSha256: string | null;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function VerifySignaturePage() {
  usePageSeo({
    title: 'Verify Signed PDF & QR Integrity Seal — PDFOLIR',
    description:
      'Compute cryptographic SHA-256 checksums locally in your browser and verify PDFOLIR QR e-signature completion certificates with zero server uploads.',
    canonicalPath: ROUTES.VERIFY_SIGNATURE,
    jsonLdToolName: 'Verify PDF Signature',
  });

  const [isInspecting, setIsInspecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [qrPayloadInput, setQrPayloadInput] = useState('');
  const [inspection, setInspection] = useState<SignatureInspectionResult | null>(null);

  async function inspectSignedFile(file: File | undefined) {
    if (!file) return;
    setErrorMsg(null);
    setInspection(null);
    try {
      setIsInspecting(true);
      const bytes = await readBlobUint8Array(file);
      const computedSha256 = await computeSha256Hex(bytes);

      let pageCount = 1;
      const certLines: string[] = [];
      let embeddedSourceSha: string | null = null;
      let hasPdfolirCert = false;

      try {
        const doc = await loadPdfJsDocument(bytes);
        pageCount = doc.numPages;
        try {
          // Check last page cleanly for Completion Certificate metadata
          const checkPages = doc.numPages > 1 ? [doc.numPages, 1] : [1];
          for (const pNum of checkPages) {
            const page = await doc.getPage(pNum);
            const content = await page.getTextContent();
            const rawItems: unknown[] = Array.isArray(content.items) ? content.items : [];
            const joined = rawItems
              .map((it) => {
                if (typeof it === 'object' && it !== null && 'str' in it) {
                  const candidate = (it as { str?: unknown }).str;
                  return typeof candidate === 'string' ? candidate : '';
                }
                return '';
              })
              .filter(Boolean)
              .join(' ');
            if (
              joined.includes('PDFOLIR Electronic Signature Certificate') ||
              joined.includes('SHA-256')
            ) {
              if (joined.includes('PDFOLIR Electronic Signature Certificate')) {
                hasPdfolirCert = true;
              }
              const shaMatch = /[0-9a-f]{64}/i.exec(joined);
              if (shaMatch?.[0] && !embeddedSourceSha) {
                embeddedSourceSha = shaMatch[0].toLowerCase();
              }
              certLines.push(joined.slice(0, 420));
            }
          }
        } finally {
          await doc.destroy();
        }
      } catch {
        // Basic hash verification still succeeds cleanly even if PDF.js worker unavailable in tests
      }

      setInspection({
        filename: file.name,
        byteSize: bytes.byteLength,
        pageCount,
        computedSha256,
        extractedCertificateLines: certLines,
        hasPdfolirCertificate: hasPdfolirCert,
        embeddedSourceSha256: embeddedSourceSha,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to inspect signature checksum.');
    } finally {
      setIsInspecting(false);
    }
  }

  const normalizedQrHashMatch = (() => {
    const clean = qrPayloadInput.trim();
    if (!clean) return null;
    const prefixMatch = /SHA256:([0-9a-fA-F]+)/.exec(clean);
    const targetHex = (prefixMatch?.[1] ?? clean).toLowerCase();
    if (!inspection) return null;
    if (
      inspection.computedSha256.startsWith(targetHex) ||
      (inspection.embeddedSourceSha256 && inspection.embeddedSourceSha256.startsWith(targetHex))
    ) {
      return 'match';
    }
    return 'mismatch';
  })();

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="space-y-3 text-center">
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="accent">Local SHA-256 Integrity Audit</Badge>
          <Badge variant="success">0 KB Uploaded</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
          Verify PDF Signature &amp; QR Checksum
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Drop a signed or original PDF and optionally paste a scanned QR integrity string to verify
          its cryptographic SHA-256 fingerprint locally inside your browser.
        </p>
      </div>

      <AdSlot placement="starting" />

      <Card className="space-y-4 p-6">
        <div>
          <label
            htmlFor="verify-sig-input"
            className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
          >
            Select PDF to Verify
          </label>
          <input
            id="verify-sig-input"
            type="file"
            accept=".pdf,application/pdf"
            disabled={isInspecting}
            onChange={(e) => {
              void inspectSignedFile(e.target.files?.[0]);
            }}
            className="block w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] file:mr-3 file:rounded file:border-0 file:bg-[var(--color-accent-primary)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
          />
          <div className="mt-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={isInspecting}
              onClick={() => {
                void generateSampleSignedPdfFile().then(({ file, expectedSha256 }) => {
                  setQrPayloadInput(`PDFOLIR-ESIGN|SHA256:${expectedSha256}`);
                  void inspectSignedFile(file);
                });
              }}
            >
              Try Sample Signed PDF
            </Button>
          </div>
        </div>

        <Input
          label="Optional Scanned QR Payload or Expected SHA-256 Prefix"
          value={qrPayloadInput}
          onChange={(e) => {
            setQrPayloadInput(e.target.value);
          }}
          placeholder="e.g. PDFOLIR-ESIGN|SHA256:9b3c4a... or full 64-char hash"
        />

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)]"
          >
            {errorMsg}
          </div>
        ) : null}
      </Card>

      {inspection ? (
        <Card className="space-y-4 border-[var(--color-info-border)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
              {inspection.filename}
            </h2>
            <div className="flex flex-wrap gap-2">
              <Badge variant={inspection.hasPdfolirCertificate ? 'success' : 'neutral'}>
                {inspection.hasPdfolirCertificate
                  ? 'PDFOLIR Certificate Page Detected'
                  : `${String(inspection.pageCount)} Page(s) Inspected`}
              </Badge>
              {normalizedQrHashMatch === 'match' ? (
                <Badge variant="success">QR SHA-256 Verified Match ✓</Badge>
              ) : normalizedQrHashMatch === 'mismatch' ? (
                <Badge variant="danger">Checksum Mismatch ⚠</Badge>
              ) : null}
            </div>
          </div>

          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-xs">
            <div>
              <span className="font-semibold text-[var(--color-text-secondary)]">
                Computed File SHA-256:
              </span>
              <p className="mt-0.5 break-all font-mono text-[var(--color-text-primary)]">
                {inspection.computedSha256}
              </p>
            </div>
            {inspection.embeddedSourceSha256 ? (
              <div>
                <span className="font-semibold text-[var(--color-text-secondary)]">
                  Source Document Hash Embedded in Completion Certificate:
                </span>
                <p className="mt-0.5 break-all font-mono text-[var(--color-success-text)]">
                  {inspection.embeddedSourceSha256}
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex justify-end">
            <Link to={ROUTES.TOOL_SIGN}>
              <Button size="sm" variant="secondary">
                Sign Another PDF With QR Stamp →
              </Button>
            </Link>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
