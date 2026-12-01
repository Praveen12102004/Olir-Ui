import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import { PageHeader } from '@/shared/components/common';
import { Badge, Button, Card } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { formatUtcDate } from '@/shared/utils/format';

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, organisations, session } = useAuth();
  const activeOrganisation = organisations[0];

  if (!user) {
    return null;
  }

  return (
    <section className="space-y-6">
      <PageHeader
        title={`Welcome, ${user.display_name}`}
        description="PDFOLIR Free Global PDF & Document Intelligence Workspace."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                void navigate(ROUTES.TOOL_PDF_EDITOR);
              }}
            >
              ✏️ Edit PDF
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigate(ROUTES.STUDIO);
              }}
            >
              Open PDF Studio
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigate(ROUTES.LIBRARY);
              }}
            >
              Upload PDF
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="flex flex-col justify-between gap-4 border-[var(--color-info-border)] p-5">
          <div>
            <Badge variant="accent">Page Organizer</Badge>
            <h2 className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
              Organize &amp; Preview
            </h2>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Preview PDFs via PDF.js, generate thumbnails, delete, reorder, rotate, and extract
              pages.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              void navigate(`${ROUTES.STUDIO}?tab=organize`);
            }}
          >
            Open Organizer
          </Button>
        </Card>

        <Card className="flex flex-col justify-between gap-4 p-5">
          <div>
            <Badge variant="success">Multi-File</Badge>
            <h2 className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
              Merge &amp; Split PDFs
            </h2>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Combine PDFs in sequence or split by individual pages and ranges with ZIP packaging.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigate(`${ROUTES.STUDIO}?tab=merge`);
            }}
          >
            Merge / Split
          </Button>
        </Card>

        <Card className="flex flex-col justify-between gap-4 p-5">
          <div>
            <Badge variant="neutral">Library</Badge>
            <h2 className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
              Document Library
            </h2>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Drag-and-drop uploads with signature checks, structure flags, and secure downloads.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigate(ROUTES.LIBRARY);
            }}
          >
            View Library
          </Button>
        </Card>

        <Card className="flex flex-col justify-between gap-4 p-5">
          <div>
            <Badge variant="neutral">Job Ledger</Badge>
            <h2 className="mt-3 text-base font-semibold text-[var(--color-text-primary)]">
              Processing History
            </h2>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Inspect browser &amp; isolated cloud worker job timelines and re-download outputs.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigate(ROUTES.HISTORY);
            }}
          >
            View History
          </Button>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="p-6">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            Account Status
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge variant="success">{user.status}</Badge>
            {user.platform_role === 'admin' ? <Badge variant="accent">Platform Admin</Badge> : null}
            {user.email_verified ? <Badge variant="accent">Verified Identity</Badge> : null}
          </div>
          <p className="mt-3 text-sm text-[var(--color-text-secondary)]">{user.email}</p>
        </Card>

        <Card className="p-6">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            Active Workspace
          </p>
          {activeOrganisation ? (
            <div className="mt-3 space-y-2">
              <p className="text-base font-semibold text-[var(--color-text-primary)]">
                {activeOrganisation.name}
              </p>
              <div className="flex items-center gap-2">
                <Badge variant="accent">{activeOrganisation.organisation_type}</Badge>
                <Badge variant="neutral">Role: {activeOrganisation.role}</Badge>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--color-text-secondary)]">No active workspace</p>
          )}
        </Card>

        <Card className="p-6">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            Session Security
          </p>
          {session ? (
            <div className="mt-3 space-y-1 text-sm text-[var(--color-text-secondary)]">
              <p>Signed in: {formatUtcDate(session.created_at)}</p>
              <p>Expires: {formatUtcDate(session.expires_at)}</p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--color-text-secondary)]">Session active</p>
          )}
        </Card>
      </div>
    </section>
  );
}
