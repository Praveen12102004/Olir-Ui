import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import { BrandLogo } from '@/shared/components/common';
import { Badge, Button } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';

export interface DashboardLayoutProps {
  children: ReactNode;
}

const NAV_LINKS = [
  { to: ROUTES.HOME, label: 'Free Tools' },
  { to: ROUTES.DASHBOARD, label: 'Overview' },
  { to: ROUTES.STUDIO, label: 'PDF Studio' },
  { to: ROUTES.TOOL_PDF_EDITOR, label: 'Edit PDF' },
  { to: ROUTES.LIBRARY, label: 'Library' },
  { to: ROUTES.TOOLS, label: 'All Tools' },
  { to: ROUTES.HISTORY, label: 'History' },
  { to: ROUTES.PROFILE, label: 'Profile & Security' },
] as const;

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const { user, organisations, logout, isLoggingOut } = useAuth();
  const activeOrg = organisations[0];
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNavLinks =
    user?.platform_role === 'admin'
      ? [...NAV_LINKS, { to: ROUTES.ADMIN, label: 'Admin' }]
      : NAV_LINKS;

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1560px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-4">
            <NavLink to={ROUTES.HOME} className="focus-visible:outline-none">
              <BrandLogo size="sm" />
            </NavLink>

            <nav
              aria-label="Main navigation"
              className="hidden flex-wrap items-center gap-1 lg:flex"
            >
              {visibleNavLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded-[var(--radius-md)] px-2.5 py-1.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'border border-[var(--color-info-border)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {activeOrg ? (
              <Badge variant="accent" className="hidden xl:inline-flex">
                {activeOrg.name}
              </Badge>
            ) : null}
            {user ? (
              <span className="hidden text-sm font-medium text-[var(--color-text-secondary)] sm:inline">
                {user.display_name}
              </span>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              isLoading={isLoggingOut}
              onClick={() => {
                logout();
              }}
              className="hidden sm:inline-flex"
            >
              Sign out
            </Button>

            <button
              type="button"
              aria-label="Open workspace navigation"
              aria-expanded={mobileMenuOpen}
              onClick={() => {
                setMobileMenuOpen((v) => !v);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-xl text-[var(--color-text-primary)] lg:hidden"
            >
              {mobileMenuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen ? (
        <div
          role="dialog"
          aria-label="Workspace mobile menu"
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--color-bg-canvas)] p-6 lg:hidden"
        >
          <div className="mb-6 flex items-center justify-between border-b border-[var(--color-border-default)] pb-4">
            <BrandLogo size="sm" />
            <button
              type="button"
              aria-label="Close workspace navigation"
              onClick={() => {
                setMobileMenuOpen(false);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] text-lg text-[var(--color-text-primary)]"
            >
              ✕
            </button>
          </div>

          <nav className="flex flex-1 flex-col gap-2">
            {visibleNavLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => {
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[46px] items-center rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-sm font-medium text-[var(--color-text-primary)]"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="mt-6 border-t border-[var(--color-border-default)] pt-4">
            <Button
              size="lg"
              variant="secondary"
              isLoading={isLoggingOut}
              onClick={() => {
                logout();
                setMobileMenuOpen(false);
              }}
              className="w-full"
            >
              Sign out
            </Button>
          </div>
        </div>
      ) : null}

      <main className="mx-auto w-full max-w-[1560px] px-4 py-8 sm:px-6 lg:px-10">{children}</main>
    </div>
  );
}
