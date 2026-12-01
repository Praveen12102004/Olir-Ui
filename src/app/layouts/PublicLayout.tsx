import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import { TOOL_CATALOG } from '@/modules/home/data/toolCatalog';
import { BrandLogo } from '@/shared/components/common';
import { Button } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { usePlatformConfig } from '@/shared/hooks/usePlatformConfig';

export interface PublicLayoutProps {
  children: ReactNode;
}

const CONVERT_TO_ITEMS = [
  { label: 'Universal PDF Converter', to: ROUTES.TOOL_PDF_CONVERTER },
  { label: 'JPG / Scan to PDF', to: ROUTES.TOOL_JPG_TO_PDF },
  { label: 'Word / Excel / PPT to PDF', to: ROUTES.TOOL_WORD_TO_PDF },
  { label: 'ODT / ODS / ODP to PDF', to: ROUTES.TOOL_ODT_TO_PDF },
  { label: 'TXT / CSV / RTF / EPUB to PDF', to: ROUTES.TOOL_EPUB_TO_PDF },
  { label: 'ZIP / HTML / Pages / HWP to PDF', to: ROUTES.TOOL_ZIP_TO_PDF },
];

const CONVERT_FROM_ITEMS = [
  { label: 'PDF to JPG / PNG', to: ROUTES.TOOL_PDF_TO_JPG },
  { label: 'PDF to Word', to: ROUTES.TOOL_PDF_TO_WORD },
  { label: 'PDF to Excel', to: ROUTES.TOOL_PDF_TO_EXCEL },
  { label: 'PDF to PowerPoint', to: ROUTES.TOOL_PDF_TO_PPT },
  { label: 'PDF to PDF/A', to: ROUTES.TOOL_PDF_TO_PDFA },
  { label: 'PDF to Markdown / Text', to: ROUTES.TOOL_PDF_TO_MARKDOWN },
];

const MEGA_MENU_GROUPS: Array<{
  heading: string;
  items: Array<{ label: string; to: string }>;
}> = [
  {
    heading: 'Compress & Smart Solvers',
    items: [
      { label: 'Compress PDF', to: ROUTES.TOOL_COMPRESS },
      { label: 'Target-KB Portal Fitter', to: ROUTES.TOOL_TARGET_SIZE },
      { label: '1-Click Safe-Send Shield', to: ROUTES.TOOL_SAFE_SEND },
      { label: 'Smart Clean & Duplex Fix', to: ROUTES.TOOL_SMART_CLEAN },
      { label: 'Fix My PDF Problem', to: ROUTES.TOOL_SOLVE_PROBLEM },
      { label: 'Repair PDF', to: ROUTES.TOOL_REPAIR },
    ],
  },
  {
    heading: 'Convert & From PDF',
    items: [
      { label: 'PDF Converter', to: ROUTES.TOOL_PDF_CONVERTER },
      { label: 'OCR PDF', to: ROUTES.TOOL_OCR },
      { label: 'PDF to PDF/A', to: ROUTES.TOOL_PDF_TO_PDFA },
      { label: 'PDF to JPG', to: ROUTES.TOOL_PDF_TO_JPG },
      { label: 'PDF to PNG', to: ROUTES.TOOL_PDF_TO_PNG },
      { label: 'JPG to PDF', to: ROUTES.TOOL_JPG_TO_PDF },
      { label: 'PDF to Word', to: ROUTES.TOOL_PDF_TO_WORD },
      { label: 'PDF to Excel', to: ROUTES.TOOL_PDF_TO_EXCEL },
      { label: 'PDF to PPT', to: ROUTES.TOOL_PDF_TO_PPT },
    ],
  },
  {
    heading: 'Office, OpenOffice & Docs to PDF',
    items: [
      { label: 'Word to PDF', to: ROUTES.TOOL_WORD_TO_PDF },
      { label: 'Excel to PDF', to: ROUTES.TOOL_EXCEL_TO_PDF },
      { label: 'PPT to PDF', to: ROUTES.TOOL_PPT_TO_PDF },
      { label: 'ODT to PDF', to: ROUTES.TOOL_ODT_TO_PDF },
      { label: 'ODS to PDF', to: ROUTES.TOOL_ODS_TO_PDF },
      { label: 'ODP to PDF', to: ROUTES.TOOL_ODP_TO_PDF },
      { label: 'TXT / CSV to PDF', to: ROUTES.TOOL_TXT_TO_PDF },
      { label: 'RTF / EPUB to PDF', to: ROUTES.TOOL_RTF_TO_PDF },
      { label: 'HTML / ZIP / Pages / HWP', to: ROUTES.TOOL_ZIP_TO_PDF },
    ],
  },
  {
    heading: 'Organize & Scan',
    items: [
      { label: 'Merge PDF', to: ROUTES.TOOL_MERGE },
      { label: 'Split PDF', to: ROUTES.TOOL_SPLIT },
      { label: 'Rotate PDF', to: ROUTES.TOOL_ROTATE },
      { label: 'Delete PDF Pages', to: ROUTES.TOOL_DELETE_PAGES },
      { label: 'Extract PDF Pages', to: ROUTES.TOOL_EXTRACT_PAGES },
      { label: 'Organize PDF', to: ROUTES.TOOL_ORGANIZE },
      { label: 'PDF Scanner', to: ROUTES.TOOL_SCAN_TO_PDF },
    ],
  },
  {
    heading: 'Edit & Reader',
    items: [
      { label: 'Edit PDF (Word Mode)', to: ROUTES.TOOL_PDF_EDITOR },
      { label: 'PDF Annotator', to: ROUTES.TOOL_ANNOTATOR },
      { label: 'PDF Reader', to: ROUTES.TOOL_READER },
      { label: 'Number Pages', to: ROUTES.TOOL_PAGE_NUMBERS },
      { label: 'Crop PDF', to: ROUTES.TOOL_CROP },
      { label: 'Watermark PDF', to: ROUTES.TOOL_WATERMARK },
      { label: 'PDF Form Filler', to: ROUTES.TOOL_FORMS },
      { label: 'Share PDF (Encrypted)', to: ROUTES.TOOL_EPHEMERAL_SHARE },
    ],
  },
  {
    heading: 'Fill, Sign, Protect & AI',
    items: [
      { label: 'Sign PDF', to: ROUTES.TOOL_SIGN },
      { label: 'Request Signatures', to: ROUTES.TOOL_REQUEST_SIGNATURES },
      { label: 'Unlock / Protect PDF', to: ROUTES.TOOL_PROTECT },
      { label: 'Redact & Flatten PDF', to: ROUTES.TOOL_FLATTEN },
      { label: 'AI PDF Assistant', to: ROUTES.TOOL_AI_ASSISTANT },
      { label: 'Chat with PDF', to: ROUTES.TOOL_CHAT_PDF },
      { label: 'AI Summarizer', to: ROUTES.TOOL_AI_SUMMARIZER },
      { label: 'AI Question Generator', to: ROUTES.TOOL_QUESTION_GENERATOR },
      { label: 'Translate PDF', to: ROUTES.TOOL_TRANSLATE },
    ],
  },
];

export function PublicLayout({ children }: PublicLayoutProps) {
  const { status, user, logout, isLoggingOut } = useAuth();
  const platformConfigQuery = usePlatformConfig();
  const [openMenu, setOpenMenu] = useState<'convert' | 'all' | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
    };
  }, []);

  const liveTools = TOOL_CATALOG.filter((t) => t.status === 'live');
  const isAuthenticated = status === 'authenticated' && user !== null;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <header
        ref={navRef}
        className="sticky top-0 z-40 border-b border-[var(--color-border-default)] bg-[#F6EFE6]/95 backdrop-blur"
      >
        <div className="mx-auto flex w-full max-w-[1680px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-7">
            <Link
              to={ROUTES.HOME}
              onClick={() => {
                setOpenMenu(null);
              }}
              className="shrink-0 focus-visible:outline-none"
            >
              <BrandLogo size="sm" />
            </Link>

            <nav
              aria-label="Primary tools navigation"
              className="hidden items-center gap-1 lg:flex"
            >
              <NavLink
                to={ROUTES.TOOLS}
                onClick={() => {
                  setOpenMenu(null);
                }}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)] xl:text-[15px]"
              >
                Tools
              </NavLink>

              <div className="relative">
                <button
                  type="button"
                  aria-expanded={openMenu === 'all'}
                  onClick={() => {
                    setOpenMenu((cur) => (cur === 'all' ? null : 'all'));
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)] xl:text-[15px]"
                >
                  All PDF Tools <span aria-hidden="true">▾</span>
                </button>

                {openMenu === 'all' ? (
                  <div className="fixed left-4 right-4 top-[66px] z-50 mx-auto max-w-[1680px] rounded-2xl border border-[var(--color-border-strong)] bg-white p-6 shadow-[var(--shadow-popover)]">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Ready-Now Free Tools ({String(liveTools.length)})
                      </p>
                      <Link
                        to={ROUTES.TOOL_SOLVE_PROBLEM}
                        onClick={() => {
                          setOpenMenu(null);
                        }}
                        className="text-xs font-semibold text-[var(--color-accent-primary-text)] hover:underline"
                      >
                        ⚡ Tell Us Your PDF Problem Instead &rarr;
                      </Link>
                    </div>
                    <div className="grid gap-5 md:grid-cols-3 lg:grid-cols-6">
                      {MEGA_MENU_GROUPS.map((group) => (
                        <div key={group.heading} className="space-y-1.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-accent-primary-text)]">
                            {group.heading}
                          </p>
                          <ul className="space-y-1">
                            {group.items.map((item) => (
                              <li key={`${group.heading}-${item.to}-${item.label}`}>
                                <Link
                                  to={item.to}
                                  onClick={() => {
                                    setOpenMenu(null);
                                  }}
                                  className="block truncate rounded-md px-1.5 py-1 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)]"
                                >
                                  {item.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="relative">
                <button
                  type="button"
                  aria-expanded={openMenu === 'convert'}
                  onClick={() => {
                    setOpenMenu((cur) => (cur === 'convert' ? null : 'convert'));
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)] xl:text-[15px]"
                >
                  Convert PDF <span aria-hidden="true">▾</span>
                </button>

                {openMenu === 'convert' ? (
                  <div className="absolute left-0 top-full mt-2 grid w-[min(92vw,440px)] grid-cols-2 gap-4 rounded-2xl border border-[var(--color-border-strong)] bg-white p-5 shadow-[var(--shadow-popover)]">
                    <div>
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-accent-primary-text)]">
                        Convert to PDF
                      </p>
                      <ul className="space-y-1">
                        {CONVERT_TO_ITEMS.map((item) => (
                          <li key={item.to}>
                            <Link
                              to={item.to}
                              onClick={() => {
                                setOpenMenu(null);
                              }}
                              className="block rounded-md px-2.5 py-1.5 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)]"
                            >
                              {item.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-accent-primary-text)]">
                        Convert from PDF
                      </p>
                      <ul className="space-y-1">
                        {CONVERT_FROM_ITEMS.map((item) => (
                          <li key={item.to}>
                            <Link
                              to={item.to}
                              onClick={() => {
                                setOpenMenu(null);
                              }}
                              className="block rounded-md px-2.5 py-1.5 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)]"
                            >
                              {item.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : null}
              </div>

              <a
                href="/#how-it-works"
                onClick={() => {
                  setOpenMenu(null);
                }}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)] xl:text-[15px]"
              >
                How it works
              </a>
              <a
                href="/#faq"
                onClick={() => {
                  setOpenMenu(null);
                }}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-peach)]/45 hover:text-[var(--color-text-primary)] xl:text-[15px]"
              >
                FAQ
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Button
                  size="sm"
                  variant="ghost"
                  isLoading={isLoggingOut}
                  onClick={() => {
                    logout();
                  }}
                >
                  Sign out
                </Button>
                <Link to={ROUTES.DASHBOARD}>
                  <Button size="sm" variant="primary" className="rounded-full px-4">
                    Workspace Studio
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to={ROUTES.LOGIN}>
                  <Button size="sm" variant="ghost">
                    Login
                  </Button>
                </Link>
                <Link to={ROUTES.LOGIN}>
                  <Button size="sm" variant="primary" className="rounded-full px-4">
                    Workspace Studio
                  </Button>
                </Link>
              </div>
            )}

            {/* Mobile quick Edit button + Hamburger toggle */}
            <Link to={ROUTES.TOOL_PDF_EDITOR} className="lg:hidden">
              <Button size="sm" variant="primary" className="rounded-full">
                Edit PDF
              </Button>
            </Link>
            <button
              type="button"
              aria-label="Open mobile navigation menu"
              aria-expanded={mobileDrawerOpen}
              onClick={() => {
                setMobileDrawerOpen((v) => !v);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-white text-xl text-[var(--color-text-primary)] lg:hidden"
            >
              {mobileDrawerOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>
      </header>

      {/* Fullscreen Mobile Drawer */}
      {mobileDrawerOpen ? (
        <div
          role="dialog"
          aria-label="Mobile menu"
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--color-bg-canvas)] px-4 pb-8 pt-4 lg:hidden"
        >
          <div className="sticky top-0 z-10 mb-5 flex items-center justify-between border-b border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/95 pb-3 pt-1 backdrop-blur">
            <Link
              to={ROUTES.HOME}
              onClick={() => {
                setMobileDrawerOpen(false);
              }}
            >
              <BrandLogo size="sm" />
            </Link>
            <button
              type="button"
              aria-label="Close mobile menu"
              onClick={() => {
                setMobileDrawerOpen(false);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-white text-lg text-[var(--color-text-primary)]"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 space-y-6">
            <div className="flex flex-wrap gap-2">
              <Link
                to={ROUTES.TOOLS}
                onClick={() => {
                  setMobileDrawerOpen(false);
                }}
                className="inline-flex min-h-[40px] items-center rounded-full border border-[var(--color-border-strong)] bg-white px-4 text-xs font-semibold text-[var(--color-text-primary)]"
              >
                All Tools
              </Link>
              <Link
                to={ROUTES.TOOL_SOLVE_PROBLEM}
                onClick={() => {
                  setMobileDrawerOpen(false);
                }}
                className="inline-flex min-h-[40px] items-center rounded-full border border-[var(--color-info-border)] bg-[var(--color-bg-peach)]/55 px-4 text-xs font-semibold text-[var(--color-accent-primary-text)]"
              >
                Solve PDF Problem
              </Link>
              <a
                href="/#how-it-works"
                onClick={() => {
                  setMobileDrawerOpen(false);
                }}
                className="inline-flex min-h-[40px] items-center rounded-full border border-[var(--color-border-strong)] bg-white px-4 text-xs font-semibold text-[var(--color-text-primary)]"
              >
                How it works
              </a>
              <a
                href="/#faq"
                onClick={() => {
                  setMobileDrawerOpen(false);
                }}
                className="inline-flex min-h-[40px] items-center rounded-full border border-[var(--color-border-strong)] bg-white px-4 text-xs font-semibold text-[var(--color-text-primary)]"
              >
                FAQ
              </a>
            </div>

            <div>
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                Ready-Now Free Tools
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {liveTools.map((tool) => (
                  <Link
                    key={tool.key}
                    to={tool.route}
                    onClick={() => {
                      setMobileDrawerOpen(false);
                    }}
                    className="flex min-h-[52px] items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-white px-3 py-2 text-xs font-semibold leading-tight text-[var(--color-text-primary)] shadow-xs active:scale-[0.99]"
                  >
                    <span className="shrink-0">{tool.icon}</span>
                    <span className="line-clamp-2">{tool.label}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--color-border-default)] pt-4">
              {isAuthenticated ? (
                <>
                  <Link
                    to={ROUTES.DASHBOARD}
                    onClick={() => {
                      setMobileDrawerOpen(false);
                    }}
                  >
                    <Button size="lg" variant="primary" className="w-full rounded-full">
                      Open Workspace Studio
                    </Button>
                  </Link>
                  <Button
                    size="lg"
                    variant="secondary"
                    className="w-full rounded-full"
                    onClick={() => {
                      logout();
                      setMobileDrawerOpen(false);
                    }}
                  >
                    Sign out ({user.display_name})
                  </Button>
                </>
              ) : (
                <Link
                  to={ROUTES.LOGIN}
                  onClick={() => {
                    setMobileDrawerOpen(false);
                  }}
                >
                  <Button size="lg" variant="primary" className="w-full rounded-full">
                    Sign In / Workspace Access
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {platformConfigQuery.data?.maintenance_mode ? (
        <div
          role="status"
          className="border-b border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-4 py-2 text-center text-xs font-medium text-[var(--color-warning-text)]"
        >
          🛠 Maintenance Notice:{' '}
          {platformConfigQuery.data.maintenance_message ||
            'Platform controls are temporarily in scheduled maintenance mode.'}
        </div>
      ) : null}

      <main className="flex-1">{children}</main>

      <div className="mx-auto w-full max-w-[1680px] px-4 pb-8 pt-6 sm:px-6 lg:px-8">
        <footer className="w-full rounded-3xl bg-[#292524] px-6 py-12 text-sm text-stone-300 shadow-lg sm:px-10 lg:px-12">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <BrandLogo size="sm" tone="dark" />
              <p className="max-w-xs leading-relaxed text-stone-300/90">
                Make PDFs bearable. Fast, free tools directly in your browser — no accounts, no
                paywalls, and zero tracking.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  to={ROUTES.TOOLS}
                  aria-label="Browse All Tools"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-600/80 bg-stone-800/70 text-[11px] font-semibold text-stone-200 transition hover:border-stone-400 hover:text-white"
                >
                  All
                </Link>
                <Link
                  to={ROUTES.TOOL_PDF_EDITOR}
                  aria-label="Edit PDF"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-600/80 bg-stone-800/70 text-[11px] font-semibold text-stone-200 transition hover:border-stone-400 hover:text-white"
                >
                  Ed
                </Link>
                <Link
                  to={ROUTES.TOOL_PII_SHIELD}
                  aria-label="Privacy Shield"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-600/80 bg-stone-800/70 text-[11px] font-semibold text-stone-200 transition hover:border-stone-400 hover:text-white"
                >
                  Sec
                </Link>
                <Link
                  to={ROUTES.SPONSOR}
                  aria-label="Sponsor and Partner API"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-600/80 bg-stone-800/70 text-[11px] font-semibold text-stone-200 transition hover:border-stone-400 hover:text-white"
                >
                  API
                </Link>
              </div>
            </div>

            <div className="space-y-2.5 lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Tools
              </h3>
              <ul className="space-y-2 text-stone-200">
                <li>
                  <Link to={ROUTES.TOOL_MERGE} className="hover:text-white">
                    Merge PDF
                  </Link>
                </li>
                <li>
                  <Link to={ROUTES.TOOL_SPLIT} className="hover:text-white">
                    Split PDF
                  </Link>
                </li>
                <li>
                  <Link to={ROUTES.TOOL_COMPRESS} className="hover:text-white">
                    Compress PDF
                  </Link>
                </li>
                <li>
                  <Link to={ROUTES.TOOL_PDF_EDITOR} className="hover:text-white">
                    Edit PDF
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Convert
              </h3>
              <ul className="space-y-2 text-stone-200">
                <li>
                  <Link to={ROUTES.TOOL_PDF_TO_WORD} className="hover:text-white">
                    PDF to Word
                  </Link>
                </li>
                <li>
                  <Link to={ROUTES.TOOL_PDF_TO_JPG} className="hover:text-white">
                    PDF to JPG
                  </Link>
                </li>
                <li>
                  <Link to={ROUTES.TOOL_JPG_TO_PDF} className="hover:text-white">
                    JPG to PDF
                  </Link>
                </li>
                <li>
                  <Link to={ROUTES.TOOLS} className="hover:text-white">
                    All PDF Tools
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 lg:col-span-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Platform
              </h3>
              <ul className="space-y-2 text-stone-200">
                <li>
                  <Link to={ROUTES.SPONSOR} className="text-orange-200 hover:text-white">
                    Sponsor &amp; Partner API
                  </Link>
                </li>
                <li>
                  <a href="/#reviews" className="hover:text-white">
                    Send feedback
                  </a>
                </li>
                <li>
                  <Link to={ROUTES.TOOL_SOLVE_PROBLEM} className="hover:text-white">
                    PDF Problem Solver
                  </Link>
                </li>
                <li>
                  <Link to={ROUTES.STUDIO} className="hover:text-white">
                    Workspace Studio
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-stone-700/70 pt-6 text-stone-400 sm:flex-row">
            <p>&copy; 2026 PDFOLIR &middot; Free PDF tools worldwide</p>
            <p>Privacy-first architecture &middot; Zero paywalls</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
