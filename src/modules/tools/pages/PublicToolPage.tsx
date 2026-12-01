import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { TOOL_CATALOG } from '@/modules/home/data/toolCatalog';
import { readBlobUint8Array } from '@/modules/documents';
import { QrScannerBridgePanel } from '@/modules/scanner';
import { EphemeralSharePanel } from '@/modules/shares';
import { Badge, Input } from '@/shared/components/ui';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { ToolWorkflowShell } from '../components/ToolWorkflowShell';
import {
  runCompressTool,
  runCropTool,
  runImagesToPdfTool,
  runMergeTool,
  runOrganizeActionsTool,
  runPageNumbersTool,
  runPdfToImagesTool,
  runPdfToTextOrMarkdownTool,
  runRotateTool,
  runSplitTool,
  runWatermarkTool,
} from '../engines/publicPdfToolsEngine';
import {
  AutoPiiShieldPublicView,
  ComparePdfPublicView,
  HtmlOrUrlToPdfPublicView,
  IntelligenceOrQaPublicView,
  OcrPdfPublicView,
  OfficeFromPdfPublicView,
  OfficeToPdfPublicView,
  PdfFormsPublicView,
  ProtectPdfPublicView,
  RedactPdfPublicView,
  RepairPdfPublicView,
  SignPdfPublicView,
  UnlockPdfPublicView,
} from '../components/AdvancedPublicToolViews';
import { readMetric, runServerWorkerTool } from '../engines/serverWorkerToolsEngine';
import {
  DeleteOrExtractPagesPublicView,
  ExtendedDocToPdfPublicView,
  FlattenPdfPublicView,
  PdfConverterHubPublicView,
} from '../components/ExtendedConversionAndOrganizeViews';
import {
  AiQuestionGeneratorPublicView,
  ChatAndAssistantPdfPublicView,
  PdfReaderPublicView,
  RequestSignaturesPublicView,
  TranslatePdfPublicView,
} from '../components/InteractiveReaderAndAiViews';
import {
  SafeSendPurposeShieldView,
  SmartCleanAndDuplexView,
  SolveMyPdfProblemView,
  TargetSizePortalFitterView,
} from '../components/EasyProblemSolverViews';
import { ComingSoonToolPage } from './ComingSoonToolPage';

function MergePublicView() {
  const [outputName, setOutputName] = useState('merged.pdf');
  return (
    <ToolWorkflowShell
      title="Merge PDF"
      description="Combine multiple PDFs in the exact order you choose. Fast, mobile-friendly, completely free."
      multiple
      minFiles={2}
      primaryActionLabel="Merge PDFs Now"
      renderOptions={() => (
        <Input
          label="Output Filename"
          value={outputName}
          onChange={(e) => {
            setOutputName(e.target.value);
          }}
        />
      )}
      onRun={(files, hooks) => runMergeTool(files, outputName, hooks)}
    />
  );
}

function SplitPublicView() {
  const [mode, setMode] = useState<'individual' | 'ranges'>('ranges');
  const [rangesText, setRangesText] = useState('1-2; 3');
  const [prefix, setPrefix] = useState('split');

  return (
    <ToolWorkflowShell
      title="Split PDF"
      description="Separate pages into standalone PDF files by custom page ranges or split every single page with instant ZIP download."
      multiple={false}
      primaryActionLabel="Split PDF Now"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="pub-split-mode"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Split Mode
            </label>
            <select
              id="pub-split-mode"
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as 'individual' | 'ranges');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="ranges">Custom Ranges</option>
              <option value="individual">Every Page Separate</option>
            </select>
          </div>
          {mode === 'ranges' ? (
            <Input
              label="Ranges (separate parts by ;)"
              value={rangesText}
              onChange={(e) => {
                setRangesText(e.target.value);
              }}
              placeholder="1-2; 3-5"
            />
          ) : null}
          <Input
            label="Output Prefix"
            value={prefix}
            onChange={(e) => {
              setPrefix(e.target.value);
            }}
          />
        </div>
      )}
      onRun={(files, hooks) =>
        runSplitTool(
          {
            file: files[0] as File,
            mode,
            rangesText,
            prefix,
          },
          hooks,
        )
      }
    />
  );
}

function RotatePublicView() {
  const [degreesDelta, setDegreesDelta] = useState<number>(90);
  const [pageRange, setPageRange] = useState('');

  return (
    <ToolWorkflowShell
      title="Rotate PDF"
      description="Rotate all pages or selected page ranges cleanly by 90°, 180°, or 270° with zero quality loss."
      multiple={false}
      primaryActionLabel="Rotate PDF Now"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="pub-rotate-angle"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Rotation Angle
            </label>
            <select
              id="pub-rotate-angle"
              value={degreesDelta}
              onChange={(e) => {
                setDegreesDelta(Number(e.target.value));
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value={90}>Clockwise 90°</option>
              <option value={180}>Flip 180°</option>
              <option value={270}>Counter-Clockwise 90° (270°)</option>
            </select>
          </div>
          <Input
            label="Page Range (leave blank for all pages)"
            value={pageRange}
            onChange={(e) => {
              setPageRange(e.target.value);
            }}
            placeholder="e.g. 1-3, 5"
          />
        </div>
      )}
      onRun={(files) =>
        runRotateTool({
          file: files[0] as File,
          degreesDelta,
          pageRange,
        })
      }
    />
  );
}

function OrganizePublicView() {
  const [action, setAction] = useState<'reorder' | 'delete' | 'extract'>('delete');
  const [pagesInput, setPagesInput] = useState('1');
  const [orderInput, setOrderInput] = useState('');

  return (
    <ToolWorkflowShell
      title="Organize PDF"
      description="Reorder, delete, or extract PDF pages directly in your browser. For visual thumbnails + cloud workers, sign in to PDF Studio."
      multiple={false}
      primaryActionLabel="Apply Page Changes"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="pub-org-action"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Operation
            </label>
            <select
              id="pub-org-action"
              value={action}
              onChange={(e) => {
                setAction(e.target.value as 'reorder' | 'delete' | 'extract');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="delete">Delete Specified Pages</option>
              <option value="extract">Extract Only Specified Pages</option>
              <option value="reorder">Reorder Full Page Sequence</option>
            </select>
          </div>

          {action === 'reorder' ? (
            <Input
              label="New Page Order (comma-separated all pages)"
              value={orderInput}
              onChange={(e) => {
                setOrderInput(e.target.value);
              }}
              placeholder="e.g. 3, 1, 2"
            />
          ) : (
            <Input
              label={action === 'delete' ? 'Pages to Delete (comma-separated)' : 'Pages to Extract'}
              value={pagesInput}
              onChange={(e) => {
                setPagesInput(e.target.value);
              }}
              placeholder="e.g. 1, 3"
            />
          )}
        </div>
      )}
      onRun={async (files) => {
        const file = files[0] as File;
        const buf = await readBlobUint8Array(file);
        const doc = await PDFDocument.load(buf);
        const total = doc.getPageCount();
        const defaultOrder = Array.from({ length: total }, (_, idx) => idx + 1);

        const parseNums = (raw: string): number[] =>
          raw
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => !Number.isNaN(n) && n >= 1 && n <= total);

        if (action === 'extract') {
          const target = parseNums(pagesInput);
          return runOrganizeActionsTool({
            file,
            pageOrder: defaultOrder,
            rotations: {},
            deletedPages: [],
            extractOnlyPages: target,
            outputFilename: 'extracted.pdf',
          });
        }
        if (action === 'reorder') {
          const customOrder = parseNums(orderInput);
          return runOrganizeActionsTool({
            file,
            pageOrder: customOrder.length === total ? customOrder : defaultOrder,
            rotations: {},
            deletedPages: [],
            outputFilename: 'reordered.pdf',
          });
        }
        return runOrganizeActionsTool({
          file,
          pageOrder: defaultOrder,
          rotations: {},
          deletedPages: parseNums(pagesInput),
          outputFilename: 'organized.pdf',
        });
      }}
    />
  );
}

function CompressPublicView() {
  const [level, setLevel] = useState<'lossless' | 'balanced' | 'strong'>('balanced');
  const [engineMode, setEngineMode] = useState<'browser' | 'server'>('browser');

  return (
    <ToolWorkflowShell
      title="Compress PDF"
      description="Reduce PDF file size while keeping clean readability — completely free with zero size limits or Pro locks."
      executionLocationLabel={
        engineMode === 'server'
          ? 'Isolated Server Worker (Pikepdf + JPEG Recompression)'
          : 'Private Browser Processing'
      }
      multiple={false}
      primaryActionLabel="Compress PDF Now"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="pub-compress-level"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Compression Level
            </label>
            <select
              id="pub-compress-level"
              value={level}
              onChange={(e) => {
                setLevel(e.target.value as 'lossless' | 'balanced' | 'strong');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="lossless">Lossless Structure Cleanup (Keeps crisp vector text)</option>
              <option value="balanced">
                Balanced Optimization (Recommended — great for large scans)
              </option>
              <option value="strong">Maximum Compression (Smallest file size)</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="pub-compress-engine"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Optimization Engine
            </label>
            <select
              id="pub-compress-engine"
              value={engineMode}
              onChange={(e) => {
                setEngineMode(e.target.value as 'browser' | 'server');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="browser">Instant Browser (Zero upload, private)</option>
              <option value="server">Server Pikepdf Engine (Deep image recompression)</option>
            </select>
          </div>
        </div>
      )}
      onRun={(files, hooks) => {
        if (engineMode === 'server') {
          const mappedLevel =
            level === 'lossless' ? 'low' : level === 'strong' ? 'extreme' : 'balanced';
          const src = files[0] as File;
          return runServerWorkerTool({
            operation: 'compress_pdf',
            files,
            toolParams: {
              level: mappedLevel,
              output_filename: `${src.name.replace(/\.pdf$/i, '')}_compressed.pdf`,
            },
            defaultFilename: 'compressed.pdf',
            summaryBuilder: (d) =>
              `Reduced by ${readMetric(d, 'saved_percent', '0')}% via Pikepdf isolated worker.`,
            hooks,
          });
        }
        return runCompressTool({ file: files[0] as File, level }, hooks);
      }}
    />
  );
}

function PdfToImagePublicView({ defaultFormat }: { defaultFormat: 'jpeg' | 'png' }) {
  const [format, setFormat] = useState<'jpeg' | 'png'>(defaultFormat);
  const [scale, setScale] = useState<number>(2);
  const [pageRange, setPageRange] = useState('');

  return (
    <ToolWorkflowShell
      title={format === 'png' ? 'PDF to PNG' : 'PDF to JPG'}
      description="Convert PDF pages into crisp high-resolution images with automatic ZIP packaging for multi-page documents."
      multiple={false}
      primaryActionLabel={`Convert to ${format.toUpperCase()}`}
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="pub-img-format"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Image Format
            </label>
            <select
              id="pub-img-format"
              value={format}
              onChange={(e) => {
                setFormat(e.target.value as 'jpeg' | 'png');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="jpeg">JPG (Smaller size)</option>
              <option value="png">PNG (Lossless crisp)</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="pub-img-quality"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Resolution
            </label>
            <select
              id="pub-img-quality"
              value={scale}
              onChange={(e) => {
                setScale(Number(e.target.value));
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value={1.5}>Standard (150%)</option>
              <option value={2}>High Quality (200%)</option>
              <option value={2.5}>Print Ultra (250%)</option>
            </select>
          </div>
          <Input
            label="Page Range (optional)"
            value={pageRange}
            onChange={(e) => {
              setPageRange(e.target.value);
            }}
            placeholder="All pages if empty"
          />
        </div>
      )}
      onRun={(files, hooks) =>
        runPdfToImagesTool(
          {
            file: files[0] as File,
            format,
            scale,
            pageRange,
          },
          hooks,
        )
      }
    />
  );
}

function ImagesToPdfPublicView({ isScan }: { isScan: boolean }) {
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginPt, setMarginPt] = useState<number>(20);

  return (
    <>
      {isScan ? (
        <div className="mx-auto max-w-4xl px-4 pt-6">
          <QrScannerBridgePanel />
        </div>
      ) : null}
      <ToolWorkflowShell
        title={isScan ? 'Scan to PDF' : 'JPG to PDF'}
        description={
          isScan
            ? 'Capture photos or scanned document images directly from your mobile camera into a clean PDF.'
            : 'Turn JPG, PNG, or WebP images into a custom PDF with adjustable page size, orientation, and margins.'
        }
        accept="image/jpeg,image/png,image/webp"
        fileKindLabel="Image"
        multiple
        enableCameraCapture={isScan}
        primaryActionLabel="Create PDF"
        renderOptions={() => (
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="pub-i2p-size"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Page Size
              </label>
              <select
                id="pub-i2p-size"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(e.target.value as 'fit' | 'a4' | 'letter');
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
              >
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
                <option value="fit">Fit to Image Size</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="pub-i2p-orient"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Orientation
              </label>
              <select
                id="pub-i2p-orient"
                value={orientation}
                onChange={(e) => {
                  setOrientation(e.target.value as 'auto' | 'portrait' | 'landscape');
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
              >
                <option value="auto">Auto Detect</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="pub-i2p-margin"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Margins
              </label>
              <select
                id="pub-i2p-margin"
                value={marginPt}
                onChange={(e) => {
                  setMarginPt(Number(e.target.value));
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
              >
                <option value={0}>No Margin</option>
                <option value={20}>Small Margin</option>
                <option value={44}>Wide Margin</option>
              </select>
            </div>
          </div>
        )}
        onRun={(files) =>
          runImagesToPdfTool({
            files,
            pageSize,
            orientation,
            marginPt,
          })
        }
      />
    </>
  );
}

function WatermarkPublicView() {
  const [text, setText] = useState('CONFIDENTIAL');
  const [fontSize, setFontSize] = useState(46);
  const [opacity, setOpacity] = useState(0.25);
  const [colorHex, setColorHex] = useState('#9A3412');
  const [position, setPosition] = useState<'diagonal-center' | 'top-header' | 'bottom-footer'>(
    'diagonal-center',
  );

  return (
    <ToolWorkflowShell
      title="Watermark PDF"
      description="Stamp text watermarks with custom opacity, size, color, and position across every page."
      multiple={false}
      primaryActionLabel="Apply Watermark"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Watermark Text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
            }}
          />
          <div>
            <label
              htmlFor="wm-pos"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Placement
            </label>
            <select
              id="wm-pos"
              value={position}
              onChange={(e) => {
                setPosition(e.target.value as 'diagonal-center' | 'top-header' | 'bottom-footer');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="diagonal-center">Center Diagonal</option>
              <option value="top-header">Top Header</option>
              <option value="bottom-footer">Bottom Footer</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="wm-opacity"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Opacity: {String(Math.round(opacity * 100))}%
            </label>
            <input
              id="wm-opacity"
              type="range"
              min={0.05}
              max={0.9}
              step={0.05}
              value={opacity}
              onChange={(e) => {
                setOpacity(Number(e.target.value));
              }}
              className="mt-2 w-full accent-[var(--color-accent-primary)]"
            />
          </div>
          <div className="flex items-end gap-2">
            <Input
              label="Font Size"
              type="number"
              value={String(fontSize)}
              onChange={(e) => {
                setFontSize(Math.max(12, Math.min(120, Number(e.target.value) || 40)));
              }}
            />
            <input
              type="color"
              aria-label="Watermark color"
              value={colorHex}
              onChange={(e) => {
                setColorHex(e.target.value);
              }}
              className="h-10 w-10 shrink-0 cursor-pointer rounded border border-[var(--color-border-strong)] bg-transparent"
            />
          </div>
        </div>
      )}
      onRun={(files) =>
        runWatermarkTool({
          file: files[0] as File,
          text,
          fontSize,
          opacity,
          colorHex,
          angleDegrees: position === 'diagonal-center' ? 35 : 0,
          position,
        })
      }
    />
  );
}

function PageNumbersPublicView() {
  const [position, setPosition] = useState<
    'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right'
  >('bottom-center');
  const [format, setFormat] = useState<'number' | 'of' | 'page-of'>('page-of');
  const [startNumber, setStartNumber] = useState(1);
  const [skipFirstPage, setSkipFirstPage] = useState(false);

  return (
    <ToolWorkflowShell
      title="Add Page Numbers"
      description="Insert clean page numbering across PDF pages with custom format, position, and cover-page skip."
      multiple={false}
      primaryActionLabel="Add Page Numbers"
      renderOptions={() => (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="pn-pos"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Position
            </label>
            <select
              id="pn-pos"
              value={position}
              onChange={(e) => {
                setPosition(
                  e.target.value as
                    'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right',
                );
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="bottom-center">Bottom Center</option>
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="top-center">Top Center</option>
              <option value="top-right">Top Right</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="pn-fmt"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Format
            </label>
            <select
              id="pn-fmt"
              value={format}
              onChange={(e) => {
                setFormat(e.target.value as 'number' | 'of' | 'page-of');
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="page-of">Page 1 of 10</option>
              <option value="of">1 / 10</option>
              <option value="number">1</option>
            </select>
          </div>
          <Input
            label="Starting Number"
            type="number"
            value={String(startNumber)}
            onChange={(e) => {
              setStartNumber(Math.max(1, Number(e.target.value) || 1));
            }}
          />
          <label className="flex items-center gap-2 pt-6 text-xs text-[var(--color-text-primary)]">
            <input
              type="checkbox"
              checked={skipFirstPage}
              onChange={(e) => {
                setSkipFirstPage(e.target.checked);
              }}
              className="h-4 w-4 accent-[var(--color-accent-primary)]"
            />
            Skip cover page (p.1)
          </label>
        </div>
      )}
      onRun={(files) =>
        runPageNumbersTool({
          file: files[0] as File,
          position,
          format,
          startNumber,
          fontSize: 11,
          colorHex: '#1F2937',
          skipFirstPage,
        })
      }
    />
  );
}

function CropPublicView() {
  const [topPct, setTopPct] = useState(5);
  const [rightPct, setRightPct] = useState(5);
  const [bottomPct, setBottomPct] = useState(5);
  const [leftPct, setLeftPct] = useState(5);

  return (
    <ToolWorkflowShell
      title="Crop PDF"
      description="Trim unwanted whitespace or margins across your PDF pages cleanly by percentage."
      multiple={false}
      primaryActionLabel="Crop PDF Pages"
      renderOptions={() => (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Input
            label="Top Margin (%)"
            type="number"
            value={String(topPct)}
            onChange={(e) => {
              setTopPct(Math.max(0, Math.min(40, Number(e.target.value) || 0)));
            }}
          />
          <Input
            label="Right Margin (%)"
            type="number"
            value={String(rightPct)}
            onChange={(e) => {
              setRightPct(Math.max(0, Math.min(40, Number(e.target.value) || 0)));
            }}
          />
          <Input
            label="Bottom Margin (%)"
            type="number"
            value={String(bottomPct)}
            onChange={(e) => {
              setBottomPct(Math.max(0, Math.min(40, Number(e.target.value) || 0)));
            }}
          />
          <Input
            label="Left Margin (%)"
            type="number"
            value={String(leftPct)}
            onChange={(e) => {
              setLeftPct(Math.max(0, Math.min(40, Number(e.target.value) || 0)));
            }}
          />
        </div>
      )}
      onRun={(files) =>
        runCropTool({
          file: files[0] as File,
          topPct,
          rightPct,
          bottomPct,
          leftPct,
        })
      }
    />
  );
}

function PdfToMarkdownPublicView({ format }: { format: 'md' | 'txt' }) {
  return (
    <ToolWorkflowShell
      title={format === 'md' ? 'PDF to Markdown' : 'PDF to Text'}
      description={
        format === 'md'
          ? 'Extract structured text & headings from text-based PDFs cleanly into Markdown (.md) for notes, documentation, and AI workflows.'
          : 'Extract selectable text from PDF documents into clean plain text (.txt).'
      }
      multiple={false}
      primaryActionLabel={format === 'md' ? 'Convert to Markdown' : 'Extract Text'}
      onRun={(files, hooks) =>
        runPdfToTextOrMarkdownTool({ file: files[0] as File, format }, hooks)
      }
    />
  );
}

function EphemeralSharePublicView() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-3 text-center">
        <div className="flex justify-center gap-2">
          <Badge variant="accent">Zero-Knowledge Transfer</Badge>
          <Badge variant="success">Client-Side AES-256-GCM</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
          Burn-After-Download File Share
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Seal any PDF or file in browser memory before upload. Keys never leave your URL{' '}
          <code>#fragment</code>, and ciphertext burns automatically after download.
        </p>
      </div>
      <EphemeralSharePanel />
    </div>
  );
}

export function PublicToolPage() {
  const { toolSlug } = useParams<{ toolSlug: string }>();
  const matchedTool = TOOL_CATALOG.find((t) => t.route === `/tool/${toolSlug ?? ''}`);

  usePageSeo({
    title: matchedTool ? `${matchedTool.label} — Free Online PDF Tool` : 'Free Online PDF Tool',
    description:
      matchedTool?.description ??
      'Process, edit, compress, inspect, or secure PDF files privately with zero paywalls.',
    canonicalPath: matchedTool?.route ?? `/tool/${toolSlug ?? ''}`,
    jsonLdToolName: matchedTool ? `PDFOLIR ${matchedTool.label}` : undefined,
  });

  switch (toolSlug) {
    case 'merge-pdf':
      return <MergePublicView />;
    case 'split-pdf':
      return <SplitPublicView />;
    case 'organize-pdf':
      return <OrganizePublicView />;
    case 'rotate-pdf':
      return <RotatePublicView />;
    case 'compress-pdf':
      return <CompressPublicView />;
    case 'pdf-to-jpg':
      return <PdfToImagePublicView defaultFormat="jpeg" />;
    case 'pdf-to-png':
      return <PdfToImagePublicView defaultFormat="png" />;
    case 'jpg-to-pdf':
      return <ImagesToPdfPublicView isScan={false} />;
    case 'scan-pdf':
      return <ImagesToPdfPublicView isScan />;
    case 'watermark':
      return <WatermarkPublicView />;
    case 'page-numbers':
      return <PageNumbersPublicView />;
    case 'crop-pdf':
      return <CropPublicView />;
    case 'pdf-to-markdown':
      return <PdfToMarkdownPublicView format="md" />;
    case 'pdf-to-txt':
      return <PdfToMarkdownPublicView format="txt" />;
    case 'protect-pdf':
      return <ProtectPdfPublicView />;
    case 'unlock-pdf':
      return <UnlockPdfPublicView />;
    case 'repair-pdf':
      return <RepairPdfPublicView />;
    case 'redact-pdf':
      return <RedactPdfPublicView />;
    case 'pii-shield':
      return <AutoPiiShieldPublicView />;
    case 'ephemeral-share':
      return <EphemeralSharePublicView />;
    case 'pdf-to-word':
      return <OfficeFromPdfPublicView format="docx" />;
    case 'pdf-to-excel':
      return <OfficeFromPdfPublicView format="xlsx" />;
    case 'pdf-to-powerpoint':
      return <OfficeFromPdfPublicView format="pptx" />;
    case 'pdf-to-pdfa':
      return <OfficeFromPdfPublicView format="pdfa" />;
    case 'word-to-pdf':
      return <OfficeToPdfPublicView format="docx" />;
    case 'excel-to-pdf':
      return <OfficeToPdfPublicView format="xlsx" />;
    case 'powerpoint-to-pdf':
      return <OfficeToPdfPublicView format="pptx" />;
    case 'html-to-pdf':
      return <HtmlOrUrlToPdfPublicView />;
    case 'compare-pdf':
      return <ComparePdfPublicView />;
    case 'ocr-pdf':
      return <OcrPdfPublicView />;
    case 'sign-pdf':
      return <SignPdfPublicView />;
    case 'pdf-forms':
      return <PdfFormsPublicView />;
    case 'ai-summarizer':
      return <IntelligenceOrQaPublicView mode="summarize" />;
    case 'pdf-qa':
      return <IntelligenceOrQaPublicView mode="qa" />;
    case 'pdf-converter':
      return <PdfConverterHubPublicView />;
    case 'odt-to-pdf':
      return <ExtendedDocToPdfPublicView format="odt" />;
    case 'ods-to-pdf':
      return <ExtendedDocToPdfPublicView format="ods" />;
    case 'odp-to-pdf':
      return <ExtendedDocToPdfPublicView format="odp" />;
    case 'rtf-to-pdf':
      return <ExtendedDocToPdfPublicView format="rtf" />;
    case 'epub-to-pdf':
      return <ExtendedDocToPdfPublicView format="epub" />;
    case 'pages-to-pdf':
      return <ExtendedDocToPdfPublicView format="pages" />;
    case 'hwp-to-pdf':
      return <ExtendedDocToPdfPublicView format="hwp" />;
    case 'txt-to-pdf':
      return <ExtendedDocToPdfPublicView format="txt" />;
    case 'csv-to-pdf':
      return <ExtendedDocToPdfPublicView format="csv" />;
    case 'zip-to-pdf':
      return <ExtendedDocToPdfPublicView format="zip" />;
    case 'delete-pages':
      return <DeleteOrExtractPagesPublicView mode="delete" />;
    case 'extract-pages':
      return <DeleteOrExtractPagesPublicView mode="extract" />;
    case 'flatten-pdf':
      return <FlattenPdfPublicView />;
    case 'pdf-reader':
      return <PdfReaderPublicView />;
    case 'request-signatures':
      return <RequestSignaturesPublicView />;
    case 'chat-pdf':
      return <ChatAndAssistantPdfPublicView mode="chat" />;
    case 'ai-pdf-assistant':
      return <ChatAndAssistantPdfPublicView mode="assistant" />;
    case 'ai-question-generator':
      return <AiQuestionGeneratorPublicView />;
    case 'translate-pdf':
      return <TranslatePdfPublicView />;
    case 'target-size-pdf':
      return <TargetSizePortalFitterView />;
    case 'safe-send':
      return <SafeSendPurposeShieldView />;
    case 'smart-clean-pdf':
      return <SmartCleanAndDuplexView />;
    case 'solve-problem':
      return <SolveMyPdfProblemView />;
    default:
      return <ComingSoonToolPage />;
  }
}
