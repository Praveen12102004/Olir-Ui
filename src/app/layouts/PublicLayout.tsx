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
  { label: 'JPG to PDF', to: ROUTES.TOOL_JPG_TO_PDF },
  { label: 'Scan to PDF', to: ROUTES.TOOL_SCAN_TO_PDF },
  { label: 'Word to PDF', to: '/tool/word-to-pdf' },
  { label: 'PowerPoint to PDF', to: '/tool/powerpoint-to-pdf' },
  { label: 'Excel to PDF', to: '/tool/excel-to-pdf' },
];

const CONVERT_FROM_ITEMS = [
  { label: 'PDF to JPG', to: ROUTES.TOOL_PDF_TO_JPG },
  { label: 'PDF to PNG', to: ROUTES.TOOL_PDF_TO_PNG },
  { label: 'PDF to Markdown', to: ROUTES.TOOL_PDF_TO_MARKDOWN },
  { label: 'PDF to Text', to: ROUTES.TOOL_PDF_TO_TXT },
  { label: 'PDF to Word', to: '/tool/pdf-to-word' },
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
        className="sticky top-0 z-40 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/95 backdrop-blur"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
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
                to={ROUTES.TOOL_MERGE}
                className="rounded-[var(--radius-md)] px-3 py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-white"
              >
                Merge PDF
              </NavLink>
              <NavLink
                to={ROUTES.TOOL_SPLIT}
                className="rounded-[var(--radius-md)] px-3 py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-white"
              >
                Split PDF
              </NavLink>
              <NavLink
                to={ROUTES.TOOL_COMPRESS}
                className="rounded-[var(--radius-md)] px-3 py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-white"
              >
                Compress PDF
              </NavLink>
              <NavLink
                to={ROUTES.TOOL_PDF_EDITOR}
                className="rounded-[var(--radius-md)] px-3 py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-accent-primary-text)] hover:bg-[var(--color-accent-primary-soft)] hover:text-white"
              >
                Edit PDF
              </NavLink>

              <div className="relative">
                <button
                  type="button"
                  aria-expanded={openMenu === 'convert'}
                  onClick={() => {
                    setOpenMenu((cur) => (cur === 'convert' ? null : 'convert'));
                  }}
                  className="flex items-center gap-1 rounded-[var(--radius-md)] px-3 py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-white cursor-pointer"
                >
                  Convert PDF <span aria-hidden="true">▾</span>
                </button>

                {openMenu === 'convert' ? (
                  <div className="absolute left-0 top-full mt-2 grid w-[440px] grid-cols-2 gap-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-5 shadow-2xl">
                    <div>
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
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
                              className="block rounded px-2.5 py-1.5 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-primary-soft)] hover:text-white"
                            >
                              {item.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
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
                              className="block rounded px-2.5 py-1.5 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-primary-soft)] hover:text-white"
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

              <div className="relative">
                <button
                  type="button"
                  aria-expanded={openMenu === 'all'}
                  onClick={() => {
                    setOpenMenu((cur) => (cur === 'all' ? null : 'all'));
                  }}
                  className="flex items-center gap-1 rounded-[var(--radius-md)] px-3 py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-white cursor-pointer"
                >
                  All PDF Tools <span aria-hidden="true">▾</span>
                </button>

                {openMenu === 'all' ? (
                  <div className="absolute left-0 top-full mt-2 w-[540px] rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-5 shadow-2xl">
                    <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Ready-Now Free Tools ({String(liveTools.length)})
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {liveTools.map((tool) => (
                        <Link
                          key={tool.key}
                          to={tool.route}
                          onClick={() => {
                            setOpenMenu(null);
                          }}
                          className="flex items-center gap-2 rounded-[var(--radius-md)] px-2.5 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-primary-soft)] hover:text-white"
                        >
                          <span>{tool.icon}</span>
                          <span className="truncate">{tool.label}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to={ROUTES.DASHBOARD}>
                  <Button size="sm" variant="primary">
                    Workspace Studio
                  </Button>
                </Link>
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
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to={ROUTES.LOGIN}>
                  <Button size="sm" variant="ghost">
                    Login
                  </Button>
                </Link>
                <Link to={ROUTES.LOGIN}>
                  <Button size="sm" variant="primary">
                    Sign up Free
                  </Button>
                </Link>
              </div>
            )}

            {/* Mobile quick Edit button + Hamburger toggle */}
            <Link to={ROUTES.TOOL_PDF_EDITOR} className="lg:hidden">
              <Button size="sm" variant="primary">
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
              className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-xl text-white lg:hidden"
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
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--color-bg-canvas)] p-5 lg:hidden"
        >
          <div className="mb-6 flex items-center justify-between border-b border-[var(--color-border-default)] pb-4">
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
              className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] text-lg text-white"
            >
              ✕
            </button>
          </div>

          <div className="space-y-6 flex-1">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                Ready-Now Free Tools
              </p>
              <div className="grid grid-cols-2 gap-2">
                {liveTools.map((tool) => (
                  <Link
                    key={tool.key}
                    to={tool.route}
                    onClick={() => {
                      setMobileDrawerOpen(false);
                    }}
                    className="flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-medium leading-tight text-white"
                  >
                    <span className="shrink-0">{tool.icon}</span>
                    <span>{tool.label}</span>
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
                    <Button size="lg" variant="primary" className="w-full">
                      Open Workspace Studio
                    </Button>
                  </Link>
                  <Button
                    size="lg"
                    variant="secondary"
                    className="w-full"
                    onClick={() => {
                      logout();
                      setMobileDrawerOpen(false);
                    }}
                  >
                    Sign out ({user.display_name})
                  </Button>
                </>
              ) : (
                <>
                  <Link
                    to={ROUTES.LOGIN}
                    onClick={() => {
                      setMobileDrawerOpen(false);
                    }}
                  >
                    <Button size="lg" variant="primary" className="w-full">
                      Sign In / Workspace Access
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {platformConfigQuery.data?.maintenance_mode ? (
        <div
          role="status"
          className="border-b border-amber-500/40 bg-amber-950/70 px-4 py-2 text-center text-xs font-medium text-amber-200"
        >
          🛠 Maintenance Notice:{' '}
          {platformConfigQuery.data.maintenance_message ||
            'Platform controls are temporarily in scheduled maintenance mode.'}
        </div>
      ) : null}

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-12 text-xs text-[var(--color-text-secondary)] sm:px-6">
        <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-3">
            <BrandLogo size="sm" />
            <p className="text-[var(--color-text-muted)]">
              PDFOLIR is an independent global PDF productivity platform offering core and advanced
              document tools free of subscriptions.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Organize</h3>
            <ul className="space-y-1.5">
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
                <Link to={ROUTES.TOOL_ORGANIZE} className="hover:text-white">
                  Organize PDF
                </Link>
              </li>
              <li>
                <Link to={ROUTES.TOOL_ROTATE} className="hover:text-white">
                  Rotate PDF
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Edit &amp; Optimize
            </h3>
            <ul className="space-y-1.5">
              <li>
                <Link to={ROUTES.TOOL_PDF_EDITOR} className="hover:text-white">
                  Edit PDF (Word Mode)
                </Link>
              </li>
              <li>
                <Link to={ROUTES.TOOL_COMPRESS} className="hover:text-white">
                  Compress PDF
                </Link>
              </li>
              <li>
                <Link to={ROUTES.TOOL_WATERMARK} className="hover:text-white">
                  Watermark PDF
                </Link>
              </li>
              <li>
                <Link to={ROUTES.TOOL_PAGE_NUMBERS} className="hover:text-white">
                  Page Numbers
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Convert &amp; Account
            </h3>
            <ul className="space-y-1.5">
              <li>
                <Link to={ROUTES.TOOL_PDF_TO_JPG} className="hover:text-white">
                  PDF to JPG / PNG
                </Link>
              </li>
              <li>
                <Link to={ROUTES.TOOL_JPG_TO_PDF} className="hover:text-white">
                  JPG / Scan to PDF
                </Link>
              </li>
              <li>
                <Link to={ROUTES.TOOL_PDF_TO_MARKDOWN} className="hover:text-white">
                  PDF to Markdown
                </Link>
              </li>
              <li>
                <Link to={ROUTES.STUDIO} className="hover:text-white">
                  Workspace Studio
                </Link>
              </li>
              <li>
                <Link to={ROUTES.SPONSOR} className="text-[#c4b5fd] hover:text-white">
                  Sponsor &amp; Partner API
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-6 text-[var(--color-text-muted)] sm:flex-row">
          <p>&copy; 2026 PDFOLIR &middot; Free PDF Tools Worldwide</p>
          <p>Privacy-First Architecture &middot; Ads Never Access Documents</p>
        </div>
      </footer>
    </div>
  );
}
