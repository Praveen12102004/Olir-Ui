import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ProblemSolverBar } from '@/modules/tools/components/EasyProblemSolverViews';
import { AdSlot } from '@/shared/components/common';
import { ROUTES } from '@/shared/constants/routes';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { ShareAndReviewsSection } from '../components/ShareAndReviewsSection';
import { ToolGrid } from '../components/ToolGrid';
import type { ToolEntry } from '../data/toolCatalog';

const DIRECTORY_COLUMNS: Array<{
  title: string;
  links: Array<{ label: string; to: string }>;
}> = [
  {
    title: 'Organize',
    links: [
      { label: 'Merge PDF', to: ROUTES.TOOL_MERGE },
      { label: 'Split PDF', to: ROUTES.TOOL_SPLIT },
      { label: 'Organize pages', to: ROUTES.TOOL_ORGANIZE },
      { label: 'Rotate PDF', to: ROUTES.TOOL_ROTATE },
      { label: 'Delete pages', to: ROUTES.TOOL_DELETE_PAGES },
      { label: 'Extract pages', to: ROUTES.TOOL_EXTRACT_PAGES },
    ],
  },
  {
    title: 'Optimize',
    links: [
      { label: 'Compress PDF', to: ROUTES.TOOL_COMPRESS },
      { label: 'Target-KB Auto-Fitter', to: ROUTES.TOOL_TARGET_SIZE },
      { label: 'Smart Clean & Duplex', to: ROUTES.TOOL_SMART_CLEAN },
      { label: 'Repair PDF', to: ROUTES.TOOL_REPAIR },
      { label: 'QA Health Fix', to: ROUTES.TOOL_QA },
    ],
  },
  {
    title: 'Convert',
    links: [
      { label: 'PDF to Word', to: ROUTES.TOOL_PDF_TO_WORD },
      { label: 'PDF to Excel', to: ROUTES.TOOL_PDF_TO_EXCEL },
      { label: 'PDF to PowerPoint', to: ROUTES.TOOL_PDF_TO_PPT },
      { label: 'PDF to JPG', to: ROUTES.TOOL_PDF_TO_JPG },
      { label: 'JPG to PDF', to: ROUTES.TOOL_JPG_TO_PDF },
      { label: 'Word to PDF', to: ROUTES.TOOL_WORD_TO_PDF },
      { label: 'Excel to PDF', to: ROUTES.TOOL_EXCEL_TO_PDF },
      { label: 'HTML / Markdown to PDF', to: ROUTES.TOOL_HTML_TO_PDF },
      { label: 'PDF to PDF/A', to: ROUTES.TOOL_PDF_TO_PDFA },
    ],
  },
  {
    title: 'Edit & AI',
    links: [
      { label: 'Edit PDF (Word Mode)', to: ROUTES.TOOL_PDF_EDITOR },
      { label: 'Watermark PDF', to: ROUTES.TOOL_WATERMARK },
      { label: 'Page numbers', to: ROUTES.TOOL_PAGE_NUMBERS },
      { label: 'Crop PDF', to: ROUTES.TOOL_CROP },
      { label: 'Flatten PDF', to: ROUTES.TOOL_FLATTEN },
      { label: 'Chat & Summarize PDF', to: ROUTES.TOOL_CHAT_PDF },
    ],
  },
  {
    title: 'Security',
    links: [
      { label: 'Sign PDF', to: ROUTES.TOOL_SIGN },
      { label: 'Protect PDF', to: ROUTES.TOOL_PROTECT },
      { label: 'Unlock PDF', to: ROUTES.TOOL_UNLOCK },
      { label: 'Auto-PII Scrub Shield', to: ROUTES.TOOL_PII_SHIELD },
      { label: 'Safe-Send KYC Shield', to: ROUTES.TOOL_SAFE_SEND },
      { label: 'Encrypted Share Link', to: ROUTES.TOOL_EPHEMERAL_SHARE },
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Is PDFOLIR really free?',
    a: 'Yes. Every PDF editing, conversion, merge, split, compression, and security tool is 100% free — no Pro locks, no daily quota walls, and zero forced output watermarks.',
  },
  {
    q: 'Are my files safe?',
    a: 'Browser tools process your PDF locally in device RAM with zero bytes uploaded. Worker tools run in isolated ephemeral containers with immediate temp cleanup and zero telemetry access to document text.',
  },
  {
    q: 'Do I need an account?',
    a: 'No account is needed for any public PDF tool. Signing in to Workspace Studio is strictly optional when you want cloud document libraries or automated multi-step job logs.',
  },
  {
    q: 'Can I use it on my phone?',
    a: 'Yes. Every tool, including Word-mode PDF text editing, page reordering, Target-KB portal fitting, and QR phone camera scanning works smoothly on iOS, Android, tablets, and desktops.',
  },
] as const;

export function HomePage() {
  const navigate = useNavigate();
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);

  usePageSeo({
    title: 'PDFs, Made Pleasant — 100% Free PDF Editor, Merge & Converter',
    description:
      'Edit, merge, compress and convert PDFs in your browser. 100% free with Word-style existing text replacement, Target-KB portal fitter, and zero-trust privacy.',
    canonicalPath: '/',
  });

  const handleSelectTool = (tool: ToolEntry) => {
    void navigate(tool.route);
  };

  return (
    <div className="space-y-14 py-6 sm:space-y-18 sm:py-10">
      {/* 2-Column Editorial Hero */}
      <section className="mx-auto grid w-full max-w-[1680px] items-end gap-6 px-4 pt-2 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        <div className="lg:col-span-7">
          <h1 className="text-4xl font-extrabold leading-[1.03] tracking-tight text-[var(--color-text-primary)] sm:text-6xl lg:text-[72px]">
            PDFs, made <span className="block text-[var(--color-accent-primary)]">pleasant.</span>
          </h1>
        </div>

        <div className="space-y-5 lg:col-span-5 lg:pb-1">
          <p className="max-w-xl text-lg leading-relaxed text-[var(--color-text-secondary)] sm:text-xl">
            Edit, merge, compress and convert in your browser. No sign-up, no limits, no stress.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              to={ROUTES.TOOL_PDF_EDITOR}
              className="inline-flex min-h-[50px] w-full items-center justify-center rounded-full bg-[var(--color-accent-primary)] px-7 text-base font-semibold text-white shadow-[var(--shadow-accent-glow)] transition hover:bg-[var(--color-accent-primary-hover)] sm:w-auto"
            >
              Start with a tool
            </Link>
            <a
              href="#problem-solver"
              className="inline-flex min-h-[50px] w-full items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-white px-7 text-base font-semibold text-[var(--color-text-primary)] transition hover:border-[var(--color-accent-primary)] hover:bg-[var(--color-bg-subtle)] sm:w-auto"
            >
              Fix a PDF problem
            </a>
          </div>
        </div>
      </section>

      {/* Primary Interactive Tools Explorer (promoted directly under Hero) */}
      <section
        id="all-tools"
        aria-label="Browse, filter, and search all PDF tools"
        className="mx-auto w-full max-w-[1680px] scroll-mt-24 space-y-5 px-4 sm:px-6 lg:px-8"
      >
        <ToolGrid onSelectTool={handleSelectTool} />
      </section>

      {/* Simple as 1, 2, 3 */}
      <section
        id="how-it-works"
        className="mx-auto w-full max-w-[1680px] space-y-7 px-4 sm:px-6 lg:px-8"
      >
        <div className="text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-3xl lg:text-[34px]">
            Simple as 1, 2, 3
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Choose a tool',
              desc: 'Pick what you want to do with your PDF or describe your problem in plain words.',
            },
            {
              step: '02',
              title: 'Add your file',
              desc: 'Drop it cleanly in your browser on mobile or desktop — zero sign-up needed.',
            },
            {
              step: '03',
              title: 'Download',
              desc: 'Save your processed file right away or lock it inside a burn-after-download link.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="flex flex-row items-start gap-4 rounded-2xl border border-[var(--color-border-default)] bg-white p-5 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-[var(--color-accent-primary)] sm:flex-col sm:gap-0 sm:p-6"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-bg-peach)] text-base font-extrabold text-[var(--color-accent-primary)] sm:mb-4 sm:h-12 sm:w-12">
                {item.step}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-[var(--color-text-primary)] sm:text-xl">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-[15px]">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Why People Use PDFOLIR */}
      <section className="mx-auto w-full max-w-[1680px] space-y-7 px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-3xl lg:text-[34px]">
            Why people use PDFOLIR
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {[
            {
              title: 'Always free',
              desc: 'No paywalls, no daily file caps, and zero watermark traps on your outputs.',
            },
            {
              title: 'Private',
              desc: 'Core tools run locally in your browser; worker tasks purge automatically in milliseconds.',
            },
            {
              title: 'Fast',
              desc: 'Most PDF edits, merges, splits, and target-KB optimizations finish in seconds.',
            },
            {
              title: 'Any device',
              desc: 'Built responsively for phones, tablets, laptops, and high-DPI desktops.',
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-[var(--color-border-default)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6"
            >
              <h3 className="text-base font-bold text-[var(--color-text-primary)] sm:text-lg">
                {card.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-[15px]">
                {card.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Instant Problem Solver & Sponsor Banner */}
      <section
        id="problem-solver"
        aria-label="Instant PDF problem solver"
        className="mx-auto w-full max-w-[1680px] scroll-mt-24 space-y-8 px-4 sm:px-6 lg:px-8"
      >
        <ProblemSolverBar />
        <AdSlot placement="starting" className="max-w-[1680px]" />
      </section>

      {/* Questions, Answered Accordion */}
      <section id="faq" className="mx-auto w-full max-w-4xl space-y-6 px-4 sm:px-6">
        <div className="text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-3xl lg:text-[34px]">
            Questions, answered
          </h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-2xl border border-[var(--color-border-default)] bg-white shadow-xs"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setOpenFaqIdx((cur) => (cur === idx ? null : idx));
                  }}
                  className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 px-5 py-4 text-left text-base font-semibold text-[var(--color-text-primary)] transition hover:bg-[var(--color-bg-subtle)] sm:text-[17px]"
                >
                  <span
                    aria-hidden="true"
                    className={`text-sm text-[var(--color-accent-primary)] transition-transform ${isOpen ? 'rotate-90' : ''}`}
                  >
                    ▸
                  </span>
                  <span>{item.q}</span>
                </button>
                {isOpen ? (
                  <div className="border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-4 text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-[15px]">
                    {item.a}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Complete Categorized Tools Index Card (bottom quick-reference directory) */}
      <section className="mx-auto w-full max-w-[1680px] px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[var(--color-border-default)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-10">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-3xl lg:text-[34px]">
              Every tool you need to work with PDFs in one place
            </h2>
            <p className="mt-2 text-base text-[var(--color-text-secondary)]">
              All the PDF tools, sorted by what you want to do — always free and private.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            {DIRECTORY_COLUMNS.map((col) => (
              <div key={col.title} className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-accent-primary)] sm:text-sm">
                  {col.title}
                </div>
                <ul className="space-y-2">
                  {col.links.map((lnk) => (
                    <li key={lnk.to}>
                      <Link
                        to={lnk.to}
                        className="inline-flex min-h-[32px] items-center text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-accent-primary)] sm:min-h-[26px]"
                      >
                        {lnk.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Reviews, Lead Capture & Bottom Terracotta Share Banner (aligned cleanly above Dark Footer) */}
      <ShareAndReviewsSection />
    </div>
  );
}
