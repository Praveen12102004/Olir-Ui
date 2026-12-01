import { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { readBlobUint8Array } from '@/modules/documents';
import { Button, Card, Input } from '@/shared/components/ui';
import { formatBytes } from '@/shared/utils/format';
import {
  runOrganizeActionsTool,
  runPdfToImagesTool,
  runPdfToTextOrMarkdownTool,
} from '../engines/publicPdfToolsEngine';
import {
  buildPdfToExcelRunner,
  buildPdfToPptRunner,
  buildPdfToWordRunner,
  readMetric,
  runServerWorkerTool,
} from '../engines/serverWorkerToolsEngine';
import { ToolWorkflowShell } from './ToolWorkflowShell';

function deriveStem(file: File | undefined, fallback: string): string {
  return (file?.name ?? fallback).replace(/\.[^.]+$/, '') || fallback;
}

export type ExtendedDocFormat =
  'odt' | 'ods' | 'odp' | 'rtf' | 'epub' | 'pages' | 'hwp' | 'txt' | 'csv' | 'zip';

const FORMAT_META: Record<
  ExtendedDocFormat,
  {
    title: string;
    description: string;
    accept: string;
    kindLabel: string;
    operation: 'office_to_pdf' | 'markup_to_pdf' | 'zip_to_pdf';
    sourceFormat: string;
  }
> = {
  odt: {
    title: 'ODT to PDF (OpenOffice Writer)',
    description:
      'Convert OpenDocument Text (.odt) headings, paragraphs, lists, and tables into universal PDF.',
    accept: '.odt,application/vnd.oasis.opendocument.text',
    kindLabel: 'OpenOffice Writer (.odt)',
    operation: 'office_to_pdf',
    sourceFormat: 'odt',
  },
  ods: {
    title: 'ODS to PDF (OpenOffice Calc)',
    description:
      'Convert OpenDocument Spreadsheets (.ods) cleanly into multi-page print-ready PDF tables.',
    accept: '.ods,application/vnd.oasis.opendocument.spreadsheet',
    kindLabel: 'OpenOffice Calc (.ods)',
    operation: 'office_to_pdf',
    sourceFormat: 'ods',
  },
  odp: {
    title: 'ODP to PDF (OpenOffice Impress)',
    description:
      'Convert OpenDocument Presentations (.odp) slides cleanly into shareable PDF pages.',
    accept: '.odp,application/vnd.oasis.opendocument.presentation',
    kindLabel: 'OpenOffice Impress (.odp)',
    operation: 'office_to_pdf',
    sourceFormat: 'odp',
  },
  rtf: {
    title: 'RTF to PDF',
    description:
      'Convert Rich Text Format (.rtf) documents cleanly into crisp PDF pages without losing text.',
    accept: '.rtf,application/rtf,text/rtf',
    kindLabel: 'Rich Text (.rtf)',
    operation: 'office_to_pdf',
    sourceFormat: 'rtf',
  },
  epub: {
    title: 'EPUB to PDF',
    description:
      'Convert DRM-free EPUB eBooks into cleanly formatted, chapter-by-chapter PDF documents.',
    accept: '.epub,application/epub+zip',
    kindLabel: 'EPUB eBook (.epub)',
    operation: 'office_to_pdf',
    sourceFormat: 'epub',
  },
  pages: {
    title: 'Apple Pages to PDF',
    description:
      'Extract embedded Apple iWork (.pages) previews or XML text directly into crisp PDF documents.',
    accept: '.pages,application/vnd.apple.pages',
    kindLabel: 'Apple Pages (.pages)',
    operation: 'office_to_pdf',
    sourceFormat: 'pages',
  },
  hwp: {
    title: 'HWP / HWPX to PDF',
    description:
      'Convert Hangul Word Processor (.hwpx & supported .hwp) documents into standard PDF files.',
    accept: '.hwpx,.hwp',
    kindLabel: 'Hangul (.hwpx / .hwp)',
    operation: 'office_to_pdf',
    sourceFormat: 'hwpx',
  },
  txt: {
    title: 'TXT to PDF',
    description: 'Turn plain .txt notes, logs, and scripts into clean paginated A4 PDF pages.',
    accept: '.txt,.log,text/plain',
    kindLabel: 'Plain Text (.txt)',
    operation: 'markup_to_pdf',
    sourceFormat: 'txt',
  },
  csv: {
    title: 'CSV to PDF',
    description:
      'Format structured CSV rows and columns into crisp, readable PDF tables automatically.',
    accept: '.csv,text/csv',
    kindLabel: 'CSV Table (.csv)',
    operation: 'markup_to_pdf',
    sourceFormat: 'csv',
  },
  zip: {
    title: 'ZIP Archive to Combined PDF',
    description:
      'Safely unpack PDFs, images, Office docs, TXT, CSV, HTML, EPUB, and ODT files inside a ZIP into one indexed PDF.',
    accept: '.zip,application/zip',
    kindLabel: 'ZIP Archive (.zip)',
    operation: 'zip_to_pdf',
    sourceFormat: 'zip',
  },
};

export function ExtendedDocToPdfPublicView({ format }: { format: ExtendedDocFormat }) {
  const cfg = FORMAT_META[format];
  return (
    <ToolWorkflowShell
      title={cfg.title}
      description={cfg.description}
      accept={cfg.accept}
      fileKindLabel={cfg.kindLabel}
      executionLocationLabel="Isolated Worker Converter Sandbox"
      skipStrictPdfMagicCheck
      primaryActionLabel="Convert to PDF Free"
      onRun={(files, hooks) => {
        const file = files[0];
        const ext = (file?.name.split('.').pop() ?? cfg.sourceFormat).toLowerCase();
        const detectedSource = format === 'hwp' && ext === 'hwp' ? 'hwp' : cfg.sourceFormat;
        return runServerWorkerTool({
          operation: cfg.operation,
          files,
          toolParams: {
            ...(cfg.operation !== 'zip_to_pdf' ? { source_format: detectedSource } : {}),
            output_filename: `${deriveStem(file, 'converted')}.pdf`,
          },
          defaultFilename: 'converted.pdf',
          summaryBuilder: (d) =>
            cfg.operation === 'zip_to_pdf'
              ? `Combined ${readMetric(d, 'converted_files', '1')} archive file(s) into ${readMetric(d, 'page_count', '1')}-page PDF.`
              : `Converted cleanly into ${readMetric(d, 'page_count', '1')}-page PDF (${readMetric(d, 'engine_used', 'worker')}).`,
          hooks,
        });
      }}
    />
  );
}

type HubPdfTarget = 'docx' | 'xlsx' | 'pptx' | 'pdfa' | 'jpg' | 'png' | 'md' | 'txt';

export function PdfConverterHubPublicView() {
  const [pdfTarget, setPdfTarget] = useState<HubPdfTarget>('docx');

  return (
    <ToolWorkflowShell
      title="Universal PDF Converter"
      description="Drop ANY document — PDF, Word, Excel, PPT, ODT/ODS/ODP, RTF, EPUB, TXT, CSV, HTML, JPG/PNG, Pages, HWPX, or ZIP — and convert effortlessly in 1 click."
      accept=".pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.rtf,.epub,.pages,.hwp,.hwpx,.txt,.md,.csv,.html,.htm,.svg,.jpg,.jpeg,.png,.webp,.zip"
      fileKindLabel="Any Supported File"
      executionLocationLabel="Smart Auto-Detect Hybrid Engine"
      skipStrictPdfMagicCheck
      primaryActionLabel="Convert File Now"
      renderOptions={(files) => {
        const first = files[0];
        const ext = (first?.name.split('.').pop() ?? '').toLowerCase();
        const isPdf = ext === 'pdf' || first?.type === 'application/pdf';
        if (!first) {
          return (
            <p className="text-xs text-[var(--color-text-secondary)]">
              Drop any file above — PDFOLIR detects whether to convert it <strong>to PDF</strong> or{' '}
              <strong>from PDF</strong> automatically.
            </p>
          );
        }
        if (!isPdf) {
          return (
            <Card className="border-[var(--color-info-border)] bg-[var(--color-bg-subtle)] p-3 text-xs text-[var(--color-text-secondary)]">
              Detected{' '}
              <strong className="text-[var(--color-text-primary)]">.{ext || 'document'}</strong> (
              {formatBytes(first.size)}) &rarr; ready to convert directly into{' '}
              <strong className="text-[var(--color-accent-primary-text)]">Standard PDF</strong>.
            </Card>
          );
        }
        const targets: Array<{ id: HubPdfTarget; label: string }> = [
          { id: 'docx', label: 'Word (.docx)' },
          { id: 'xlsx', label: 'Excel (.xlsx)' },
          { id: 'pptx', label: 'PowerPoint (.pptx)' },
          { id: 'pdfa', label: 'PDF/A Archive' },
          { id: 'jpg', label: 'JPG Images' },
          { id: 'png', label: 'PNG Images' },
          { id: 'md', label: 'Markdown (.md)' },
          { id: 'txt', label: 'Plain Text (.txt)' },
        ];
        return (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--color-text-primary)]">
              Detected <strong>PDF</strong> — choose output format:
            </p>
            <div className="flex flex-wrap gap-2">
              {targets.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPdfTarget(opt.id);
                  }}
                  className={`rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    pdfTarget === opt.id
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-white'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        );
      }}
      onRun={(files, hooks) => {
        const file = files[0] as File;
        const ext = (file.name.split('.').pop() ?? '').toLowerCase();
        const isPdf = ext === 'pdf' || file.type === 'application/pdf';

        if (!isPdf) {
          if (
            ['jpg', 'jpeg', 'png', 'webp', 'bmp'].includes(ext) ||
            file.type.startsWith('image/')
          ) {
            return runServerWorkerTool({
              operation: 'images_to_pdf',
              files,
              toolParams: { output_filename: `${deriveStem(file, 'image')}.pdf` },
              defaultFilename: 'converted.pdf',
              hooks,
            });
          }
          if (ext === 'zip') {
            return runServerWorkerTool({
              operation: 'zip_to_pdf',
              files,
              toolParams: { output_filename: `${deriveStem(file, 'bundle')}.pdf` },
              defaultFilename: 'bundle.pdf',
              hooks,
            });
          }
          if (['txt', 'md', 'markdown', 'csv', 'html', 'htm', 'svg'].includes(ext)) {
            return runServerWorkerTool({
              operation: 'markup_to_pdf',
              files,
              toolParams: {
                source_format: ext,
                output_filename: `${deriveStem(file, 'converted')}.pdf`,
              },
              defaultFilename: 'converted.pdf',
              hooks,
            });
          }
          return runServerWorkerTool({
            operation: 'office_to_pdf',
            files,
            toolParams: {
              source_format: ext,
              output_filename: `${deriveStem(file, 'converted')}.pdf`,
            },
            defaultFilename: 'converted.pdf',
            hooks,
          });
        }

        if (pdfTarget === 'docx') return buildPdfToWordRunner(files, hooks);
        if (pdfTarget === 'xlsx') return buildPdfToExcelRunner(files, hooks);
        if (pdfTarget === 'pptx') return buildPdfToPptRunner(files, hooks);
        if (pdfTarget === 'pdfa') {
          return runServerWorkerTool({
            operation: 'pdf_to_pdfa',
            files,
            toolParams: { output_filename: `${deriveStem(file, 'archived')}_pdfa.pdf` },
            defaultFilename: 'archived_pdfa.pdf',
            hooks,
          });
        }
        if (pdfTarget === 'jpg' || pdfTarget === 'png') {
          return runPdfToImagesTool(
            { file, format: pdfTarget === 'png' ? 'png' : 'jpeg', scale: 2, pageRange: '' },
            hooks,
          );
        }
        return runPdfToTextOrMarkdownTool({ file, format: pdfTarget }, hooks);
      }}
    />
  );
}

export function DeleteOrExtractPagesPublicView({ mode }: { mode: 'delete' | 'extract' }) {
  const [pagesInput, setPagesInput] = useState('1');
  const [loadedPages, setLoadedPages] = useState<number>(0);

  return (
    <ToolWorkflowShell
      title={mode === 'delete' ? 'Delete PDF Pages' : 'Extract PDF Pages'}
      description={
        mode === 'delete'
          ? 'Select or type page numbers to remove permanently — instant private browser processing.'
          : 'Pick exact pages to pull out into a clean new standalone PDF.'
      }
      primaryActionLabel={mode === 'delete' ? 'Delete Chosen Pages' : 'Extract Chosen Pages'}
      renderOptions={(files) => {
        const selectedNums = new Set(
          pagesInput
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => !Number.isNaN(n) && n >= 1),
        );

        const togglePageChip = (pg: number) => {
          const next = new Set(selectedNums);
          if (next.has(pg)) next.delete(pg);
          else next.add(pg);
          setPagesInput([...next].sort((a, b) => a - b).join(', '));
        };

        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px]">
                <Input
                  label={
                    mode === 'delete'
                      ? 'Pages to Remove (comma-separated, e.g. 2, 4)'
                      : 'Pages to Extract (comma-separated, e.g. 1, 3, 5)'
                  }
                  value={pagesInput}
                  onChange={(e) => {
                    setPagesInput(e.target.value);
                  }}
                />
              </div>
              {files[0] && loadedPages === 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const targetFile = files[0];
                    if (!targetFile) return;
                    void readBlobUint8Array(targetFile)
                      .then((buf) => PDFDocument.load(buf))
                      .then((doc) => {
                        setLoadedPages(doc.getPageCount());
                      })
                      .catch(() => {
                        setLoadedPages(0);
                      });
                  }}
                >
                  Tap-Pick Pages
                </Button>
              ) : null}
            </div>
            {loadedPages > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: Math.min(loadedPages, 60) }, (_, idx) => idx + 1).map(
                  (pg) => {
                    const active = selectedNums.has(pg);
                    return (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => {
                          togglePageChip(pg);
                        }}
                        className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          active
                            ? mode === 'delete'
                              ? 'bg-red-600 text-white'
                              : 'bg-[var(--color-accent-primary)] text-white'
                            : 'border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                        }`}
                      >
                        P.{pg}
                      </button>
                    );
                  },
                )}
              </div>
            ) : null}
          </div>
        );
      }}
      onRun={async (files) => {
        const file = files[0] as File;
        const buf = await readBlobUint8Array(file);
        const doc = await PDFDocument.load(buf);
        const total = doc.getPageCount();
        setLoadedPages(total);
        const defaultOrder = Array.from({ length: total }, (_, idx) => idx + 1);
        const chosen = pagesInput
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => !Number.isNaN(n) && n >= 1 && n <= total);

        if (chosen.length === 0) {
          throw new Error(`Enter at least one valid page number between 1 and ${String(total)}.`);
        }
        if (mode === 'delete') {
          if (chosen.length >= total) {
            throw new Error('Cannot delete every page; at least 1 page must remain.');
          }
          return runOrganizeActionsTool({
            file,
            pageOrder: defaultOrder,
            rotations: {},
            deletedPages: chosen,
            outputFilename: `${deriveStem(file, 'document')}_trimmed.pdf`,
          });
        }
        return runOrganizeActionsTool({
          file,
          pageOrder: defaultOrder,
          rotations: {},
          deletedPages: [],
          extractOnlyPages: chosen,
          outputFilename: `${deriveStem(file, 'document')}_extracted.pdf`,
        });
      }}
    />
  );
}

export function FlattenPdfPublicView() {
  const [mode, setMode] = useState<'visual' | 'forms'>('visual');
  const [dpi, setDpi] = useState<number>(150);

  return (
    <ToolWorkflowShell
      title="Flatten PDF"
      description="Lock interactive forms, signatures, redactions, and watermarks permanently so recipients cannot alter or remove layers."
      executionLocationLabel="Isolated Flattening Worker"
      primaryActionLabel="Flatten PDF Now"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="flatten-mode"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Flatten Method
            </label>
            <select
              id="flatten-mode"
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as 'visual' | 'forms');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="visual">
                Full Immutable Visual Lock (Bakes forms, stamps &amp; watermarks)
              </option>
              <option value="forms">
                Vector Lock (Keeps selectable text, strips forms &amp; scripts)
              </option>
            </select>
          </div>
          {mode === 'visual' ? (
            <div>
              <label
                htmlFor="flatten-dpi"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Visual Clarity (DPI)
              </label>
              <select
                id="flatten-dpi"
                value={dpi}
                onChange={(e) => {
                  setDpi(Number(e.target.value));
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
              >
                <option value={150}>150 DPI (Balanced sharp size)</option>
                <option value={200}>200 DPI (High print clarity)</option>
              </select>
            </div>
          ) : null}
        </div>
      )}
      onRun={(files, hooks) =>
        runServerWorkerTool({
          operation: 'flatten_pdf',
          files,
          toolParams: {
            mode,
            dpi,
            output_filename: `${deriveStem(files[0], 'flattened')}_flattened.pdf`,
          },
          defaultFilename: 'flattened.pdf',
          summaryBuilder: (d) =>
            mode === 'visual'
              ? `Visually flattened ${readMetric(d, 'page_count', '1')} page(s) into immutable static layers.`
              : `Stripped interactive forms/scripts cleanly across ${readMetric(d, 'page_count', '1')} page(s).`,
          hooks,
        })
      }
    />
  );
}
