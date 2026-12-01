import { useState } from 'react';
import { useAuth } from '@/modules/auth';
import {
  processingService,
  useProcessingJobDetailQuery,
  useProcessingJobsQuery,
  type JobStatus,
} from '@/modules/studio';
import { EmptyState, PageHeader } from '@/shared/components/common';
import { Alert, Badge, Button, Card, Spinner } from '@/shared/components/ui';
import { formatUtcDate } from '@/shared/utils/format';

function statusBadgeVariant(
  status: JobStatus,
): 'success' | 'danger' | 'warning' | 'accent' | 'neutral' {
  if (status === 'completed') {
    return 'success';
  }
  if (status === 'failed') {
    return 'danger';
  }
  if (status === 'cancelled' || status === 'expired') {
    return 'warning';
  }
  return 'accent';
}

export function ProcessingHistoryPage() {
  const { organisations } = useAuth();
  const activeOrg = organisations[0];
  const [statusFilter, setStatusFilter] = useState('');
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  const jobsQuery = useProcessingJobsQuery(activeOrg?.id, statusFilter);
  const jobDetailQuery = useProcessingJobDetailQuery(activeOrg?.id, expandedJobId);

  return (
    <section className="space-y-6">
      <PageHeader
        title="Processing History"
        description="Track hybrid browser executions, isolated cloud worker jobs, state transitions, and downloadable results."
        actions={
          <Button size="sm" variant="secondary" onClick={() => void jobsQuery.refetch()}>
            Refresh
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          ['', 'All Statuses'],
          ['completed', 'Completed'],
          ['failed', 'Failed'],
          ['cancelled', 'Cancelled'],
        ].map(([value, label]) => (
          <Button
            key={value || 'all'}
            size="sm"
            variant={statusFilter === value ? 'primary' : 'secondary'}
            onClick={() => {
              setStatusFilter(value ?? '');
            }}
          >
            {label}
          </Button>
        ))}
      </div>

      {jobsQuery.isPending ? (
        <Card className="flex items-center justify-center p-12">
          <Spinner label="Loading processing history..." />
        </Card>
      ) : jobsQuery.isError ? (
        <Alert variant="danger" title="Unable to load processing history">
          {jobsQuery.error.message}
        </Alert>
      ) : jobsQuery.data.items.length === 0 ? (
        <EmptyState
          title="No processing jobs recorded"
          description="Run any PDF manipulation in Studio to inspect progress timelines and download generated files."
        />
      ) : (
        <div className="space-y-4">
          {jobsQuery.data.items.map((job) => {
            const isExpanded = expandedJobId === job.id;
            return (
              <Card key={job.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold capitalize text-[var(--color-text-primary)]">
                        {job.tool_key.replaceAll('_', ' ')}
                      </span>
                      <Badge variant={statusBadgeVariant(job.status)}>{job.status}</Badge>
                      <Badge variant="neutral">
                        {job.execution_mode === 'browser' ? 'Browser (pdf-lib)' : 'Cloud Worker'}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Created {formatUtcDate(job.created_at)} · Outputs: {String(job.output_count)}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setExpandedJobId(isExpanded ? null : job.id);
                    }}
                  >
                    {isExpanded ? 'Hide Details' : 'Inspect & Download'}
                  </Button>
                </div>

                {isExpanded ? (
                  <div className="mt-4 border-t border-[var(--color-border-default)] pt-4">
                    {jobDetailQuery.isPending ? (
                      <Spinner size="sm" label="Loading job details..." />
                    ) : jobDetailQuery.data ? (
                      <div className="space-y-4">
                        {jobDetailQuery.data.errors.length > 0 ? (
                          <Alert variant="danger" title="Error details">
                            {jobDetailQuery.data.errors.map((e) => (
                              <p key={e.id}>
                                [{e.error_code}] {e.safe_message}
                              </p>
                            ))}
                          </Alert>
                        ) : null}

                        {jobDetailQuery.data.outputs.length > 0 && activeOrg ? (
                          <div className="flex flex-wrap gap-2">
                            {jobDetailQuery.data.outputs.map((out) => (
                              <Button
                                key={out.id}
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  void processingService.downloadOutput(
                                    activeOrg.id,
                                    out.id,
                                    out.filename,
                                  )
                                }
                              >
                                Download {out.filename}
                              </Button>
                            ))}
                          </div>
                        ) : null}

                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                            Pipeline Events
                          </h3>
                          <ul className="mt-2 space-y-1 text-xs text-[var(--color-text-secondary)]">
                            {jobDetailQuery.data.events.map((ev) => (
                              <li key={ev.id}>
                                <span className="font-medium text-[var(--color-text-primary)]">
                                  {ev.status}
                                </span>{' '}
                                ({String(ev.progress_percent)}%) — {ev.message}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
