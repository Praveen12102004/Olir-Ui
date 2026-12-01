import { Link, useParams } from 'react-router-dom';
import { TOOL_CATALOG } from '@/modules/home/data/toolCatalog';
import { AdSlot } from '@/shared/components/common';
import { Alert, Badge, Button, Card } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';

const LIVE_ALTERNATIVES = [
  { label: 'Edit PDF (Word Mode + Annotate)', to: ROUTES.TOOL_PDF_EDITOR, badge: 'Popular' },
  { label: 'Merge PDF', to: ROUTES.TOOL_MERGE, badge: 'Live Free' },
  { label: 'Compress PDF', to: ROUTES.TOOL_COMPRESS, badge: 'Live Free' },
];

export function ComingSoonToolPage() {
  const { toolSlug } = useParams<{ toolSlug: string }>();
  const tool = TOOL_CATALOG.find(
    (item) => item.key === toolSlug || item.route === `/tool/${toolSlug ?? ''}`,
  );

  const displayTitle =
    tool?.label ??
    (toolSlug
      ? toolSlug
          .split('-')
          .map((w) => (w ? w.slice(0, 1).toUpperCase() + w.slice(1) : ''))
          .join(' ')
      : 'Upcoming PDF Tool');

  const displayDescription =
    tool?.description ??
    'This tool is actively planned on the PDFOLIR public roadmap and will launch 100% free with zero paywalls.';

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Card className="p-6 text-center sm:p-10">
        <div
          className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-3xl shadow-lg"
          style={{ backgroundColor: tool?.iconBg ?? '#9A3412' }}
        >
          <span aria-hidden="true">{tool?.icon ?? '🛠'}</span>
        </div>

        <div className="mb-3 flex flex-wrap justify-center gap-2">
          <Badge variant="warning">Scheduled Roadmap Module</Badge>
          <Badge variant="success">Will Launch 100% Free</Badge>
        </div>

        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)]">{displayTitle}</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--color-text-secondary)]">
          {displayDescription}
        </p>

        <div className="mt-6 text-left">
          <Alert variant="info" title="Honest Engineering Status">
            In accordance with PDFOLIR standards, this tool will only accept uploads once its
            dedicated server/sandbox conversion engine is fully implemented and verified — zero
            placeholder or fake buttons. No paid subscription will ever be required.
          </Alert>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to={ROUTES.HOME}>
            <Button variant="primary">← Back to All Free Tools</Button>
          </Link>
          <Link to={ROUTES.LOGIN}>
            <Button variant="secondary">Sign In to Workspace</Button>
          </Link>
        </div>
      </Card>

      <div className="space-y-3">
        <h2 className="text-center text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Try Ready-Now Free Tools
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {LIVE_ALTERNATIVES.map((item) => (
            <Link key={item.to} to={item.to}>
              <Card className="flex h-full flex-col justify-between gap-2 p-4 transition-colors hover:border-[var(--color-accent-primary)]">
                <Badge variant="accent">{item.badge}</Badge>
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {item.label}
                </span>
                <span className="text-xs text-[var(--color-accent-primary-text)]">Open tool →</span>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      <AdSlot placement="starting" />
    </div>
  );
}
