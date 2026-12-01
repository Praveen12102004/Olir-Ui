import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Input } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { TOOL_CATALOG, type ToolEntry } from '@/modules/home/data/toolCatalog';
import { formatBytes } from '@/shared/utils/format';
import { readMetric, runServerWorkerTool } from '../engines/serverWorkerToolsEngine';
import { stageFilesForNextTool } from '../utils/toolChainTransfer';
import { ToolWorkflowShell } from './ToolWorkflowShell';

function deriveStem(file: File | undefined, fallback: string): string {
  return (file?.name ?? fallback).replace(/\.[^.]+$/, '') || fallback;
}

export function TargetSizePortalFitterView() {
  const [targetKb, setTargetKb] = useState<number>(200);
  const [normalizeA4, setNormalizeA4] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [flattenLayers, setFlattenLayers] = useState(false);

  return (
    <ToolWorkflowShell
      title="Exact Target-KB Portal Auto-Fitter"
      description="Never get rejected by strict job, exam, bank, or visa portals again. Pick an exact KB size limit (100 KB, 200 KB, 500 KB, 1 MB) + auto-fit to A4 portrait in 1 click."
      executionLocationLabel="Deterministic Byte-Budget Compression Worker"
      primaryActionLabel={`Fit Under ${String(targetKb)} KB Now`}
      faqItems={[
        {
          q: 'How does PDFOLIR guarantee my target KB?',
          a: 'Our isolated engine searches vector stream cleanup, image JPEG quality, and adaptive render resolution sequentially — stopping immediately on the sharpest output strictly under your chosen KB limit.',
        },
        {
          q: 'Should I keep Normalize A4 Portrait checked?',
          a: 'Yes for phone scans or mixed landscape/letter PDFs submitted to government or HR upload portals that require uniform upright A4 dimensions.',
        },
      ]}
      renderOptions={() => (
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--color-text-primary)]">
              Quick Portal Size Presets
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { kb: 100, label: 'Under 100 KB (Exam / Govt)' },
                { kb: 200, label: 'Under 200 KB (Job Portal)' },
                { kb: 500, label: 'Under 500 KB (Visa / Bank)' },
                { kb: 1024, label: 'Under 1 MB' },
                { kb: 2048, label: 'Under 2 MB' },
              ].map((preset) => (
                <button
                  key={preset.kb}
                  type="button"
                  onClick={() => {
                    setTargetKb(preset.kb);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    targetKb === preset.kb
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-white'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Custom Max File Size (KB)"
              type="number"
              min={20}
              max={50000}
              value={String(targetKb)}
              onChange={(e) => {
                setTargetKb(Math.max(20, Math.min(50000, Number(e.target.value) || 200)));
              }}
            />
            <div className="space-y-2 pt-2 text-xs text-[var(--color-text-secondary)]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={normalizeA4}
                  onChange={(e) => {
                    setNormalizeA4(e.target.checked);
                  }}
                />
                Normalize all pages cleanly to A4 Portrait
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={autoRotate}
                  onChange={(e) => {
                    setAutoRotate(e.target.checked);
                  }}
                />
                Auto-rotate sideways landscape phone scans upright
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={flattenLayers}
                  onChange={(e) => {
                    setFlattenLayers(e.target.checked);
                  }}
                />
                Strip interactive scripts &amp; flatten forms
              </label>
            </div>
          </div>
        </div>
      )}
      onRun={(files, hooks) =>
        runServerWorkerTool({
          operation: 'fit_target_size',
          files,
          toolParams: {
            target_kb: targetKb,
            normalize_a4_portrait: normalizeA4,
            auto_rotate_landscape: autoRotate,
            flatten_layers: flattenLayers,
            output_filename: `${deriveStem(files[0], 'portal')}_under_${String(targetKb)}kb.pdf`,
          },
          defaultFilename: 'portal_fitted.pdf',
          summaryBuilder: (d) => {
            const met = d?.target_met === true;
            const origBytes = Number(d?.original_bytes ?? 0);
            const finalBytes = Number(d?.final_bytes ?? 0);
            const prefix = met
              ? 'Target met cleanly!'
              : 'Compressed to smallest physically readable size:';
            return `${prefix} ${formatBytes(origBytes)} -> ${formatBytes(finalBytes)} (${readMetric(d, 'page_count', '1')} pages).`;
          },
          hooks,
        })
      }
    />
  );
}

export function SafeSendPurposeShieldView() {
  const navigate = useNavigate();
  const [purpose, setPurpose] = useState('Bank KYC Verification');
  const [scrubPii, setScrubPii] = useState(true);
  const [wipeMetadata, setWipeMetadata] = useState(true);
  const [flatten, setFlatten] = useState(true);
  const [lastProtectedFile, setLastProtectedFile] = useState<File | null>(null);

  return (
    <div className="space-y-4">
      <ToolWorkflowShell
        title="1-Click Safe-Send ID & Contract Shield"
        description="Protect ID cards, bank statements, payslips, and NDAs before sharing: stamps a dated recipient watermark, masks Emails/Phones/Cards, wipes GPS/Author metadata, and locks layers."
        executionLocationLabel="All-in-One Safe-Send Privacy Worker"
        primaryActionLabel="Shield Document for Safe Sending"
        renderOptions={() => (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                'Bank KYC Verification',
                'Visa Application',
                'Apartment Lease Application',
                'Employer Onboarding Only',
                'Confidential NDA Review',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setPurpose(preset);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                    purpose === preset
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <Input
              label="Recipient / Shared Purpose (printed + dated across every page)"
              value={purpose}
              onChange={(e) => {
                setPurpose(e.target.value);
              }}
              placeholder="e.g. Acme Finance KYC Only"
            />

            <div className="flex flex-wrap gap-4 text-xs text-[var(--color-text-secondary)]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={scrubPii}
                  onChange={(e) => {
                    setScrubPii(e.target.checked);
                  }}
                />
                Auto-mask detected Emails, Phones &amp; Cards
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={wipeMetadata}
                  onChange={(e) => {
                    setWipeMetadata(e.target.checked);
                  }}
                />
                Wipe Author, Device &amp; XMP metadata
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={flatten}
                  onChange={(e) => {
                    setFlatten(e.target.checked);
                  }}
                />
                Flatten visually (stops watermark removal)
              </label>
            </div>
          </div>
        )}
        onRun={async (files, hooks) => {
          if (purpose.trim().length < 3) {
            throw new Error('Enter a recipient or purpose label (min 3 chars).');
          }
          const result = await runServerWorkerTool({
            operation: 'safe_send_shield',
            files,
            toolParams: {
              recipient_purpose: purpose.trim(),
              scrub_pii: scrubPii,
              wipe_metadata: wipeMetadata,
              flatten,
              output_filename: `${deriveStem(files[0], 'document')}_safe_send.pdf`,
            },
            defaultFilename: 'safe_send.pdf',
            summaryBuilder: (d) =>
              `Stamped "${readMetric(d, 'watermark_text', 'COPY ONLY')}", scrubbed ${readMetric(d, 'pii_scrubbed_matches', '0')} sensitive match(es), & locked layers.`,
            hooks,
          });
          const outArt = result.artifacts[0];
          if (outArt) {
            const safeCopy = new Uint8Array(outArt.bytes.byteLength);
            safeCopy.set(outArt.bytes);
            setLastProtectedFile(
              new File([safeCopy.buffer], outArt.filename, { type: outArt.mimeType }),
            );
          }
          return result;
        }}
      />

      {lastProtectedFile ? (
        <div className="mx-auto max-w-4xl px-4 pb-6">
          <Card className="flex flex-wrap items-center justify-between gap-3 border-[var(--color-info-border)] bg-[var(--color-bg-peach)]/35 p-4">
            <div className="text-xs text-[var(--color-text-secondary)]">
              Want an extra layer so your file self-destructs after 1 view?
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                stageFilesForNextTool([lastProtectedFile]);
                void navigate(`${ROUTES.TOOL_EPHEMERAL_SHARE}?chained=1`);
              }}
            >
              🔥 Lock Inside Burn-After-Download Link &rarr;
            </Button>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

export function SmartCleanAndDuplexView() {
  const [action, setAction] = useState<'remove_blanks' | 'duplex_collate' | 'two_up_booklet'>(
    'remove_blanks',
  );
  const [reverseBacks, setReverseBacks] = useState(true);

  const actionMeta = {
    remove_blanks: {
      title: 'Smart Clean: Auto-Remove Blank Pages',
      desc: 'Detects empty scanner sheets automatically across your entire PDF while keeping all written or inked pages intact.',
      btn: 'Remove Blank Pages Now',
    },
    duplex_collate: {
      title: 'Smart Clean: Front + Back Duplex Scan Fix',
      desc: 'Scanned fronts as File 1 and backs as File 2 on a single-sided feeder? Upload both PDFs to interleave pages 1, 2, 3, 4... cleanly.',
      btn: 'Collate Front & Back PDFs',
    },
    two_up_booklet: {
      title: 'Smart Clean: 2-Up Paper & Ink Saver',
      desc: 'Place every two consecutive pages side-by-side cleanly on Landscape A4 — cutting paper & ink costs by 50%.',
      btn: 'Build 2-Up Eco PDF',
    },
  }[action];

  return (
    <ToolWorkflowShell
      title={actionMeta.title}
      description={actionMeta.desc}
      multiple={action === 'duplex_collate'}
      minFiles={action === 'duplex_collate' ? 2 : 1}
      executionLocationLabel="Smart Layout & Clean Worker"
      primaryActionLabel={actionMeta.btn}
      renderOptions={() => (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['remove_blanks', '🧹 Auto-Remove Blank Pages'],
                ['duplex_collate', '🔀 Collate Front + Back Scans'],
                ['two_up_booklet', '📖 2-Up Paper Saver (50% fewer sheets)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setAction(key);
                }}
                className={`rounded-[var(--radius-md)] border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  action === key
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-white'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {action === 'duplex_collate' ? (
            <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-bg-subtle)] p-3 text-xs text-[var(--color-text-secondary)]">
              <p>Upload order: File 1 = Odd / Front pages PDF, File 2 = Even / Back pages PDF.</p>
              <label className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <input
                  type="checkbox"
                  checked={reverseBacks}
                  onChange={(e) => {
                    setReverseBacks(e.target.checked);
                  }}
                />
                Backs PDF was scanned upside-down / in reverse order (reverse before merging)
              </label>
            </div>
          ) : null}
        </div>
      )}
      onRun={(files, hooks) =>
        runServerWorkerTool({
          operation: 'smart_clean',
          files,
          toolParams: {
            action,
            reverse_backs: reverseBacks,
            output_filename: `${deriveStem(files[0], 'cleaned')}_${action}.pdf`,
          },
          defaultFilename: 'smart_cleaned.pdf',
          summaryBuilder: (d) => {
            if (action === 'remove_blanks') {
              return `Removed ${readMetric(d, 'removed_count', '0')} blank page(s); kept ${readMetric(d, 'kept_pages', '1')} content page(s).`;
            }
            if (action === 'duplex_collate') {
              return `Collated ${readMetric(d, 'total_pages', '2')} pages cleanly in reading order.`;
            }
            return `Arranged ${readMetric(d, 'source_pages', '2')} pages onto ${readMetric(d, 'sheet_pages', '1')} 2-Up sheet(s) (${readMetric(d, 'paper_saved_percent', '50')}% paper saved).`;
          },
          hooks,
        })
      }
    />
  );
}

interface ProblemIntentPreset {
  id: string;
  problemText: string;
  solutionLabel: string;
  route: string;
  keywords: string[];
}

const PROBLEM_PRESETS: ProblemIntentPreset[] = [
  {
    id: 'too-big',
    problemText: 'Website rejected my PDF because KB size is too big / needs A4 Portrait',
    solutionLabel: 'Target-KB Portal Auto-Fitter (<100KB / <200KB)',
    route: ROUTES.TOOL_TARGET_SIZE,
    keywords: ['size', 'kb', 'mb', 'portal', 'reject', 'govt', 'exam', 'visa', 'a4', 'shrink'],
  },
  {
    id: 'cant-edit-scan',
    problemText: "I uploaded a scanned PDF and can't edit or replace the existing words",
    solutionLabel: 'Edit PDF (Word Mode + 1-Click OCR / Whiteout Erase)',
    route: ROUTES.TOOL_PDF_EDITOR,
    keywords: ['edit', 'scan', 'word', 'text', 'cursor', 'erase', 'typo', 'change'],
  },
  {
    id: 'safe-id',
    problemText: 'Sending PAN / Aadhaar / Passport / Bank PDF — want watermark + hide info',
    solutionLabel: '1-Click Safe-Send Purpose Shield',
    route: ROUTES.TOOL_SAFE_SEND,
    keywords: [
      'id',
      'aadhaar',
      'pan',
      'passport',
      'kyc',
      'safe',
      'leak',
      'hide',
      'watermark',
      'bank',
    ],
  },
  {
    id: 'blank-or-duplex',
    problemText: 'Scanner left empty blank pages or Front & Back pages are in two separate PDFs',
    solutionLabel: 'Smart Clean & Duplex Scanner Fix',
    route: ROUTES.TOOL_SMART_CLEAN,
    keywords: ['blank', 'empty', 'front', 'back', 'duplex', 'feeder', '2-up', 'booklet'],
  },
  {
    id: 'burn-share',
    problemText: 'Share a private file with a link that deletes itself after opening',
    solutionLabel: 'Zero-Knowledge Burn-After-Download Share',
    route: ROUTES.TOOL_EPHEMERAL_SHARE,
    keywords: ['share', 'link', 'expire', 'burn', 'encrypt', 'secret'],
  },
  {
    id: 'study-chat',
    problemText: 'Understand a huge PDF quickly or make study MCQ quiz questions',
    solutionLabel: 'Chat with PDF (Page Cited) or AI Question Generator',
    route: ROUTES.TOOL_CHAT_PDF,
    keywords: ['chat', 'question', 'study', 'exam', 'summary', 'explain', 'ai', 'quiz'],
  },
];

export function ProblemSolverBar() {
  const [query, setQuery] = useState('');

  const suggested = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PROBLEM_PRESETS.slice(0, 4);
    const presetMatches = PROBLEM_PRESETS.filter(
      (p) =>
        p.problemText.toLowerCase().includes(q) ||
        p.solutionLabel.toLowerCase().includes(q) ||
        p.keywords.some((kw) => q.includes(kw)),
    );
    if (presetMatches.length > 0) return presetMatches;
    const toolMatches: ProblemIntentPreset[] = TOOL_CATALOG.filter(
      (t: ToolEntry) =>
        t.label.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
    )
      .slice(0, 4)
      .map((t) => ({
        id: t.key,
        problemText: t.description,
        solutionLabel: `${t.icon} ${t.label}`,
        route: t.route,
        keywords: [],
      }));
    return toolMatches;
  }, [query]);

  return (
    <Card className="space-y-4 border-[var(--color-info-border)] bg-[var(--color-bg-surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="accent">Instant Problem Solver</Badge>
          <span className="text-xs font-semibold text-[var(--color-text-primary)]">
            Tell us your PDF issue — skip technical jargon
          </span>
        </div>
        <Link
          to={ROUTES.TOOL_SOLVE_PROBLEM}
          className="text-xs font-semibold text-[var(--color-accent-primary-text)] hover:underline"
        >
          Open Full Solver Wizard &rarr;
        </Link>
      </div>

      <Input
        label="What PDF problem are you trying to solve?"
        aria-label="Describe your PDF problem in plain words"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
        }}
        placeholder="e.g. website needs under 200KB, remove blank pages, edit scanned text, share ID safely..."
      />

      <div className="grid gap-2 sm:grid-cols-2">
        {suggested.map((item) => (
          <Link
            key={item.id}
            to={item.route}
            className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3 text-left transition hover:border-[var(--color-accent-primary)] hover:bg-[var(--color-bg-surface)]"
          >
            <span className="text-xs text-[var(--color-text-secondary)]">{item.problemText}</span>
            <span className="mt-1.5 text-xs font-bold text-[var(--color-accent-primary-text)]">
              &rarr; {item.solutionLabel}
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

export function SolveMyPdfProblemView() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-2 text-center">
        <Badge variant="accent">PDFOLIR Smart Problem Solver</Badge>
        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)] sm:text-4xl">
          Fix Any PDF Problem the Easy Way
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Don&apos;t waste time hunting technical tool names. Describe what went wrong or pick your
          situation below — every solver runs 100% free.
        </p>
      </div>
      <ProblemSolverBar />
      <div className="grid gap-3 sm:grid-cols-2">
        {PROBLEM_PRESETS.map((p) => (
          <Card key={p.id} className="flex flex-col justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                {p.problemText}
              </p>
            </div>
            <Link to={p.route}>
              <Button size="sm" variant="primary" className="w-full">
                {p.solutionLabel} &rarr;
              </Button>
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
