import { useState } from 'react';
import { Input } from '@/shared/components/ui';
import { ToolWorkflowShell } from './ToolWorkflowShell';
import {
  buildPdfToExcelRunner,
  buildPdfToPptRunner,
  buildPdfToWordRunner,
  readMetric,
  runServerWorkerTool,
} from '../engines/serverWorkerToolsEngine';

function deriveStem(file: File | undefined, fallback: string): string {
  return (file?.name ?? fallback).replace(/\.[^.]+$/, '') || fallback;
}

export function ProtectPdfPublicView() {
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);

  return (
    <ToolWorkflowShell
      title="Protect PDF"
      description="Encrypt any PDF document with AES-256 encryption and configure printing or copy permissions."
      executionLocationLabel="Isolated Cloud Sandbox (Zero Storage)"
      primaryActionLabel="Encrypt PDF Now"
      faqItems={[
        {
          q: 'Which encryption algorithm is applied?',
          a: 'PDFOLIR uses standard AES-256 PDF encryption inside an isolated temporary worker and never stores your password or PDF file.',
        },
        {
          q: 'What if I forget the password?',
          a: 'Because we discard files immediately after returning the encrypted PDF, always keep a safe copy of your passphrase.',
        },
      ]}
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Open Password (min 4 chars)"
            type="password"
            value={userPassword}
            onChange={(e) => {
              setUserPassword(e.target.value);
            }}
            placeholder="Enter password to lock PDF"
          />
          <Input
            label="Owner Permissions Password (optional)"
            type="password"
            value={ownerPassword}
            onChange={(e) => {
              setOwnerPassword(e.target.value);
            }}
            placeholder="Defaults to open password"
          />
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={allowPrinting}
              onChange={(e) => {
                setAllowPrinting(e.target.checked);
              }}
            />
            Allow printing by recipients
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={allowCopying}
              onChange={(e) => {
                setAllowCopying(e.target.checked);
              }}
            />
            Allow text and graphics copying
          </label>
        </div>
      )}
      onRun={(files, hooks) => {
        if (userPassword.trim().length < 4) {
          return Promise.reject(new Error('Password must be at least 4 characters.'));
        }
        return runServerWorkerTool({
          operation: 'protect_pdf',
          files,
          toolParams: {
            user_password: userPassword,
            ...(ownerPassword.trim() ? { owner_password: ownerPassword.trim() } : {}),
            allow_printing: allowPrinting,
            allow_copying: allowCopying,
            output_filename: `${deriveStem(files[0], 'protected')}_protected.pdf`,
          },
          defaultFilename: 'protected.pdf',
          summaryBuilder: () => 'Encrypted cleanly with AES-256.',
          hooks,
        });
      }}
    />
  );
}

export function UnlockPdfPublicView() {
  const [password, setPassword] = useState('');

  return (
    <ToolWorkflowShell
      title="Unlock PDF"
      description="Remove password protection from an authorized PDF using your document password."
      executionLocationLabel="Isolated Cloud Sandbox (Zero Storage)"
      skipStrictPdfMagicCheck
      primaryActionLabel="Unlock PDF Now"
      faqItems={[
        {
          q: 'Do you bypass unknown passwords?',
          a: 'No. Unlock PDF verifies your authorized password directly inside an isolated worker before producing an unlocked copy.',
        },
        {
          q: 'Are uploaded files retained?',
          a: 'Never. Files are decrypted in temporary memory inside a transient child process and purged immediately.',
        },
      ]}
      renderOptions={() => (
        <Input
          label="Document Password"
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
          }}
          placeholder="Enter PDF password to unlock"
        />
      )}
      onRun={(files, hooks) => {
        if (!password) {
          return Promise.reject(new Error('Enter the PDF password to unlock.'));
        }
        return runServerWorkerTool({
          operation: 'unlock_pdf',
          files,
          toolParams: {
            password,
            output_filename: `${deriveStem(files[0], 'unlocked')}_unlocked.pdf`,
          },
          defaultFilename: 'unlocked.pdf',
          summaryBuilder: () => 'Password security removed cleanly.',
          hooks,
        });
      }}
    />
  );
}

export function RepairPdfPublicView() {
  return (
    <ToolWorkflowShell
      title="Repair PDF"
      description="Recover damaged cross-reference tables, truncated headers, and readable pages from broken PDFs."
      executionLocationLabel="Isolated Cloud Sandbox (Zero Storage)"
      skipStrictPdfMagicCheck
      primaryActionLabel="Repair PDF Now"
      faqItems={[
        {
          q: 'What types of corruption can be repaired?',
          a: 'Damaged XRef tables, leading junk bytes before %PDF-, broken page-tree pointers, and orphaned object references via libqpdf and pypdf salvage.',
        },
        {
          q: 'What if zero pages can be salvaged?',
          a: 'PDFOLIR verifies every recovered page before completing and will report an honest unrecoverable error rather than returning a broken file.',
        },
      ]}
      onRun={(files, hooks) =>
        runServerWorkerTool({
          operation: 'repair_pdf',
          files,
          toolParams: {
            output_filename: `${deriveStem(files[0], 'repaired')}_repaired.pdf`,
          },
          defaultFilename: 'repaired.pdf',
          summaryBuilder: (d) =>
            `Recovered ${readMetric(d, 'recovered_pages', '1')} page(s) via ${readMetric(d, 'recovery_method', 'qpdf')}.`,
          hooks,
        })
      }
    />
  );
}

import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/constants/routes';
import { AutoPiiShieldPublicView } from './AutoPiiShieldPublicView';
import { CompareDiffInteractiveView } from './CompareDiffInteractiveView';
import { QaHealthAndFixPublicView } from './QaHealthAndFixPublicView';

export { AutoPiiShieldPublicView, CompareDiffInteractiveView, QaHealthAndFixPublicView };

export function RedactPdfPublicView() {
  const [termsInput, setTermsInput] = useState('');
  const [wipeMetadata, setWipeMetadata] = useState(true);

  return (
    <ToolWorkflowShell
      title="Redact PDF"
      description="Permanently scrub sensitive text strings from content streams, flatten redaction zones, and wipe XMP/DocInfo metadata."
      executionLocationLabel="Destructive Redaction Worker"
      primaryActionLabel="Redact PDF Permanently"
      faqItems={[
        {
          q: 'Is text truly removed rather than covered by white/black boxes?',
          a: 'Yes. PDFOLIR rewrites PDF content streams replacing matched terms and flattens affected pages cleanly so text selection or grep cannot recover hidden data.',
        },
        {
          q: 'What metadata is removed?',
          a: 'Author, creator software history, timestamps in DocInfo, and embedded XMP XML metadata streams when Wipe Metadata is enabled.',
        },
      ]}
      renderOptions={() => (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs">
            <span className="text-[var(--color-text-secondary)]">
              Want automatic scanning for Emails, Phones, Luhn Cards &amp; SSN/PAN?
            </span>
            <Link
              to={ROUTES.TOOL_PII_SHIELD}
              className="font-semibold text-[var(--color-accent-primary-text)] hover:underline"
            >
              Open Auto-PII Scrub Shield →
            </Link>
          </div>
          <div>
            <label
              htmlFor="redact-terms"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Sensitive Terms to Scrub (comma or new-line separated)
            </label>
            <textarea
              id="redact-terms"
              rows={3}
              value={termsInput}
              onChange={(e) => {
                setTermsInput(e.target.value);
              }}
              placeholder="e.g. 123-45-6789, Confidential Project, john@example.com"
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={wipeMetadata}
              onChange={(e) => {
                setWipeMetadata(e.target.checked);
              }}
            />
            Strip XMP and Document Info metadata permanently
          </label>
        </div>
      )}
      onRun={(files, hooks) => {
        const terms = termsInput
          .split(/[\n,]+/)
          .map((t) => t.trim())
          .filter(Boolean);
        return runServerWorkerTool({
          operation: 'redact_pdf',
          files,
          toolParams: {
            terms,
            wipe_metadata: wipeMetadata,
            output_filename: `${deriveStem(files[0], 'redacted')}_redacted.pdf`,
          },
          defaultFilename: 'redacted.pdf',
          summaryBuilder: (d) =>
            `Redacted ${readMetric(d, 'matched_words_count', '0')} word occurrence(s) across ${readMetric(d, 'flattened_redacted_pages', '0')} page(s).`,
          hooks,
        });
      }}
    />
  );
}

export function OfficeFromPdfPublicView({ format }: { format: 'docx' | 'xlsx' | 'pptx' | 'pdfa' }) {
  const titleMap = {
    docx: 'PDF to Word',
    xlsx: 'PDF to Excel',
    pptx: 'PDF to PowerPoint',
    pdfa: 'PDF to PDF/A',
  };
  const descMap = {
    docx: 'Extract PDF headings, paragraphs, and multi-row tables into an editable Microsoft Word (.docx) document.',
    xlsx: 'Detect tabular data inside PDFs and export cleanly structured Microsoft Excel (.xlsx) spreadsheets.',
    pptx: 'Turn PDF pages into a clean PowerPoint (.pptx) presentation with extracted text inside speaker notes.',
    pdfa: 'Strip active triggers and embed ISO archival PDF/A-2B metadata for long-term preservation.',
  };

  return (
    <ToolWorkflowShell
      title={titleMap[format]}
      description={descMap[format]}
      executionLocationLabel="Isolated Cloud Sandbox (Zero Storage)"
      primaryActionLabel={`Convert to ${format.toUpperCase()}`}
      onRun={(files, hooks) => {
        if (format === 'docx') return buildPdfToWordRunner(files, hooks);
        if (format === 'xlsx') return buildPdfToExcelRunner(files, hooks);
        if (format === 'pptx') return buildPdfToPptRunner(files, hooks);
        return runServerWorkerTool({
          operation: 'pdf_to_pdfa',
          files,
          toolParams: { output_filename: `${deriveStem(files[0], 'archived')}_pdfa.pdf` },
          defaultFilename: 'archived_pdfa.pdf',
          summaryBuilder: () => 'Prepared PDF/A-2B archival document cleanly.',
          hooks,
        });
      }}
    />
  );
}

export function OfficeToPdfPublicView({ format }: { format: 'docx' | 'xlsx' | 'pptx' }) {
  const acceptMap = {
    docx: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };
  const labelMap = {
    docx: 'Word (.docx)',
    xlsx: 'Excel (.xlsx)',
    pptx: 'PowerPoint (.pptx)',
  };

  return (
    <ToolWorkflowShell
      title={`${labelMap[format]} to PDF`}
      description={`Convert ${labelMap[format]} documents cleanly into universally readable PDF inside an isolated worker.`}
      accept={acceptMap[format]}
      fileKindLabel={labelMap[format]}
      executionLocationLabel="Isolated Cloud Sandbox (Zero Storage)"
      skipStrictPdfMagicCheck
      primaryActionLabel="Convert to PDF"
      onRun={(files, hooks) =>
        runServerWorkerTool({
          operation: 'office_to_pdf',
          files,
          toolParams: {
            source_format: format,
            output_filename: `${deriveStem(files[0], 'converted')}.pdf`,
          },
          defaultFilename: 'converted.pdf',
          summaryBuilder: (d) =>
            `Converted to ${readMetric(d, 'page_count', '1')}-page PDF (${readMetric(d, 'engine_used', 'worker')}).`,
          hooks,
        })
      }
    />
  );
}

export function HtmlOrUrlToPdfPublicView() {
  const [sourceMode, setSourceMode] = useState<'url' | 'file'>('url');
  const [urlInput, setUrlInput] = useState('https://example.org');

  return (
    <ToolWorkflowShell
      title="HTML / Webpage to PDF"
      description="Convert live public URLs or local HTML/Markdown/SVG/CSV files into clean, sanitized PDF documents."
      accept=".html,.htm,.md,.txt,.csv,.svg,text/html,text/markdown,text/plain"
      fileKindLabel="HTML / Markup File"
      executionLocationLabel="SSRF-Protected Worker Sandbox"
      skipStrictPdfMagicCheck
      allowZeroFileMode={sourceMode === 'url'}
      minFiles={sourceMode === 'url' ? 0 : 1}
      primaryActionLabel="Convert to PDF"
      renderOptions={() => (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSourceMode('url');
              }}
              className={`rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-semibold ${
                sourceMode === 'url'
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                  : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]'
              }`}
            >
              Webpage URL Mode
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceMode('file');
              }}
              className={`rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-semibold ${
                sourceMode === 'file'
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                  : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]'
              }`}
            >
              Upload HTML / Markdown / CSV / SVG
            </button>
          </div>

          {sourceMode === 'url' ? (
            <Input
              label="Public HTTPS/HTTP URL (Private IPs blocked by SSRF policy)"
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
              }}
              placeholder="https://example.org/article"
            />
          ) : null}
        </div>
      )}
      onRun={(files, hooks) => {
        if (sourceMode === 'url') {
          return runServerWorkerTool({
            operation: 'url_to_pdf',
            files: [],
            toolParams: { url: urlInput.trim(), output_filename: 'webpage.pdf' },
            defaultFilename: 'webpage.pdf',
            summaryBuilder: (d) =>
              `Captured "${readMetric(d, 'page_title', 'Webpage')}" (${readMetric(d, 'page_count', '1')} pages).`,
            hooks,
          });
        }
        return runServerWorkerTool({
          operation: 'markup_to_pdf',
          files,
          toolParams: { output_filename: `${deriveStem(files[0], 'document')}.pdf` },
          defaultFilename: 'document.pdf',
          summaryBuilder: (d) => `Converted cleanly (${readMetric(d, 'page_count', '1')} pages).`,
          hooks,
        });
      }}
    />
  );
}

export function ComparePdfPublicView() {
  return <CompareDiffInteractiveView />;
}

export function OcrPdfPublicView() {
  const [lang, setLang] = useState('eng');
  return (
    <ToolWorkflowShell
      title="OCR PDF (Searchable)"
      description="Turn image-only scanned PDFs into selectable, searchable text PDFs powered by isolated Tesseract OCR."
      executionLocationLabel="Tesseract OCR Worker (Requires OCR Binary)"
      primaryActionLabel="Run OCR Recognition"
      renderOptions={() => (
        <Input
          label="Tesseract Language Code (e.g. eng, hin, tam, spa)"
          value={lang}
          onChange={(e) => {
            setLang(e.target.value);
          }}
        />
      )}
      onRun={(files, hooks) =>
        runServerWorkerTool({
          operation: 'ocr_pdf',
          files,
          toolParams: {
            language: lang.trim() || 'eng',
            output_filename: `${deriveStem(files[0], 'ocr')}_searchable.pdf`,
          },
          defaultFilename: 'searchable_ocr.pdf',
          hooks,
        })
      }
    />
  );
}

export function SignPdfPublicView() {
  const [signerName, setSignerName] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [reason, setReason] = useState('Approved & signed');
  const [addAuditPage, setAddAuditPage] = useState(true);

  return (
    <ToolWorkflowShell
      title="Sign PDF"
      description="Stamp an electronic signature visual seal and append a SHA-256 tamper-evident completion certificate page."
      executionLocationLabel="Simple Electronic Signature Engine"
      primaryActionLabel="Apply Signature Stamp"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Full Signer Name"
            value={signerName}
            onChange={(e) => {
              setSignerName(e.target.value);
            }}
            placeholder="e.g. Praveen Kumar"
          />
          <Input
            label="Signer Email (optional)"
            value={signerEmail}
            onChange={(e) => {
              setSignerEmail(e.target.value);
            }}
            placeholder="signer@company.com"
          />
          <Input
            label="Signing Reason"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
            }}
          />
          <label className="flex items-center gap-2 pt-5 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={addAuditPage}
              onChange={(e) => {
                setAddAuditPage(e.target.checked);
              }}
            />
            Append SHA-256 Completion Certificate Page
          </label>
        </div>
      )}
      onRun={(files, hooks) => {
        if (signerName.trim().length < 2) {
          return Promise.reject(new Error('Enter signer name (at least 2 characters).'));
        }
        return runServerWorkerTool({
          operation: 'sign_pdf',
          files,
          toolParams: {
            signer_name: signerName.trim(),
            ...(signerEmail.trim() ? { signer_email: signerEmail.trim() } : {}),
            reason: reason.trim() || 'Approved',
            add_audit_page: addAuditPage,
            output_filename: `${deriveStem(files[0], 'signed')}_signed.pdf`,
          },
          defaultFilename: 'signed.pdf',
          summaryBuilder: () => 'Signed cleanly with SHA-256 verification certificate.',
          hooks,
        });
      }}
    />
  );
}

export function PdfFormsPublicView() {
  const [mode, setMode] = useState<'inspect' | 'fill'>('inspect');
  const [fieldsJson, setFieldsJson] = useState('{"FullName": "Sample Applicant"}');

  return (
    <ToolWorkflowShell
      title="PDF Forms"
      description="Inspect interactive AcroForm fields automatically or supply JSON field values to populate fillable PDFs."
      executionLocationLabel="Isolated AcroForm Worker"
      primaryActionLabel={mode === 'inspect' ? 'Inspect Form Fields' : 'Fill Form Values'}
      renderOptions={() => (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('inspect');
              }}
              className={`rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-semibold ${
                mode === 'inspect'
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                  : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]'
              }`}
            >
              Inspect Fields
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('fill');
              }}
              className={`rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-semibold ${
                mode === 'fill'
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                  : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]'
              }`}
            >
              Fill Fields (JSON)
            </button>
          </div>
          {mode === 'fill' ? (
            <textarea
              rows={3}
              value={fieldsJson}
              onChange={(e) => {
                setFieldsJson(e.target.value);
              }}
              aria-label="Form field values JSON"
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-3 font-mono text-xs text-[var(--color-text-primary)]"
            />
          ) : null}
        </div>
      )}
      onRun={(files, hooks) => {
        if (mode === 'inspect') {
          return runServerWorkerTool({
            operation: 'inspect_forms',
            files,
            defaultFilename: 'forms.json',
            summaryBuilder: (d) => `Detected ${readMetric(d, 'field_count', '0')} form field(s).`,
            hooks,
          });
        }
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(fieldsJson) as Record<string, unknown>;
        } catch {
          return Promise.reject(new Error('Form values must be valid JSON object pairs.'));
        }
        return runServerWorkerTool({
          operation: 'fill_forms',
          files,
          toolParams: {
            field_values: parsed,
            output_filename: `${deriveStem(files[0], 'filled')}_filled.pdf`,
          },
          defaultFilename: 'filled_form.pdf',
          summaryBuilder: (d) =>
            `Updated ${readMetric(d, 'updated_fields_count', '0')} form field(s).`,
          hooks,
        });
      }}
    />
  );
}

export function IntelligenceOrQaPublicView({ mode }: { mode: 'summarize' | 'qa' }) {
  if (mode === 'qa') {
    return <QaHealthAndFixPublicView />;
  }
  return (
    <ToolWorkflowShell
      title="AI Summarizer & Key Entities"
      description="Generate extractive key summary bullet points, top keywords, emails, links, and monetary amounts transparently."
      executionLocationLabel="Deterministic Local Worker Engine"
      primaryActionLabel="Extract Summary & Entities"
      onRun={(files, hooks) =>
        runServerWorkerTool({
          operation: 'extract_intelligence',
          files,
          toolParams: { max_sentences: 7 },
          defaultFilename: 'report.json',
          summaryBuilder: (d) =>
            `Extracted ${String(Array.isArray(d?.key_points) ? d.key_points.length : 0)} key point(s) cleanly.`,
          hooks,
        })
      }
    />
  );
}
