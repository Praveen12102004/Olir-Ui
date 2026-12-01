import { useContext, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createWorkflowTemplate,
  deleteWorkflowTemplate,
  listWorkflows,
  runWorkflowTemplate,
} from '@/modules/admin/services/adminService';
import { AuthContext } from '@/modules/auth/hooks/authContext';
import { useDocumentsQuery } from '@/modules/documents';
import { Alert, Badge, Button, Card, Input } from '@/shared/components/ui';

export function WorkflowAutomationCard() {
  const auth = useContext(AuthContext);
  const orgId = auth?.organisations[0]?.id ?? '';
  const qc = useQueryClient();

  const docsQ = useDocumentsQuery(orgId);
  const workflowsQ = useQuery({
    queryKey: ['workflows', orgId],
    queryFn: () => listWorkflows(orgId),
    enabled: Boolean(orgId),
  });

  const [name, setName] = useState('Sanitize + Compress + Number');
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [includeProtect, setIncludeProtect] = useState(false);
  const [protectPassword, setProtectPassword] = useState('');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: createWorkflowTemplate,
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['workflows', orgId] });
      setNotice(`Workflow "${created.name}" saved.`);
    },
  });

  const runMut = useMutation({
    mutationFn: runWorkflowTemplate,
    onSuccess: (job) => {
      void qc.invalidateQueries({ queryKey: ['processing-jobs', orgId] });
      setNotice(
        `Pipeline completed cleanly (Job ${job.id.slice(0, 8)} · ${job.status}). Check History or Library!`,
      );
    },
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteWorkflowTemplate(id, orgId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workflows', orgId] });
    },
  });

  const docs = docsQ.data?.items ?? [];
  const activeDocId = selectedDocId || (docs[0]?.id ?? '');

  return (
    <Card className="space-y-4 border-[var(--color-info-border)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Badge variant="accent">Multi-Step Workflows</Badge>
          <h2 className="mt-1 text-base font-bold text-[var(--color-text-primary)]">
            Automated Sequential PDF Pipelines
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Chain sanitize, compress, watermark, page numbering, and encryption in one tracked
            worker job.
          </p>
        </div>
      </div>

      {notice ? (
        <Alert variant="success" title="Workflow Status">
          {notice}
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
          <Input
            label="Pipeline Template Name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
          <Input
            label="Watermark Text"
            value={watermarkText}
            onChange={(e) => {
              setWatermarkText(e.target.value);
            }}
          />
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={includeProtect}
              onChange={(e) => {
                setIncludeProtect(e.target.checked);
              }}
            />
            Finish pipeline with AES-256 password protection
          </label>
          {includeProtect ? (
            <Input
              label="Output Open Password"
              type="password"
              value={protectPassword}
              onChange={(e) => {
                setProtectPassword(e.target.value);
              }}
            />
          ) : null}
          <Button
            size="sm"
            variant="primary"
            disabled={
              !orgId || createMut.isPending || (includeProtect && protectPassword.length < 4)
            }
            onClick={() => {
              const steps: {
                operation: string;
                parameters: Record<string, string | boolean | number | null>;
              }[] = [
                { operation: 'sanitize_pdf', parameters: { strip_metadata: true } },
                { operation: 'compress_pdf', parameters: { level: 'balanced' } },
                {
                  operation: 'watermark_pdf',
                  parameters: { text_value: watermarkText.trim() || 'CONFIDENTIAL' },
                },
                { operation: 'page_numbers', parameters: { position: 'bottom-center' } },
              ];
              if (includeProtect) {
                steps.push({
                  operation: 'protect_pdf',
                  parameters: { user_password: protectPassword },
                });
              }
              createMut.mutate({
                organisation_id: orgId,
                name: name.trim() || 'Automated Workflow',
                steps,
              });
            }}
          >
            Save Workflow Template
          </Button>
        </div>

        <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
              Target Document to Process
            </span>
            <select
              aria-label="Target document for workflow"
              value={activeDocId}
              onChange={(e) => {
                setSelectedDocId(e.target.value);
              }}
              className="max-w-xs rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
            >
              {docs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.original_filename}
                </option>
              ))}
            </select>
          </div>

          {workflowsQ.data && workflowsQ.data.length > 0 ? (
            <div className="space-y-2">
              {workflowsQ.data.map((wf) => (
                <div
                  key={wf.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {wf.name}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {wf.steps.map((s) => s.operation).join(' → ')}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!activeDocId || runMut.isPending}
                      onClick={() => {
                        if (!activeDocId) return;
                        runMut.mutate({
                          workflowId: wf.id,
                          organisation_id: orgId,
                          document_id: activeDocId,
                        });
                      }}
                    >
                      Run Now
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        delMut.mutate(wf.id);
                      }}
                    >
                      ✕
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--color-text-muted)]">
              Save a workflow template on the left, then execute it on any uploaded document
              cleanly.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
