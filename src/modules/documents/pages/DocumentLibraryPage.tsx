import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import { EmptyState, PageHeader } from '@/shared/components/common';
import { Alert, Badge, Button, Card, Input, Spinner } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { formatUtcDate } from '@/shared/utils/format';
import { PdfUploadDropzone } from '../components/PdfUploadDropzone';
import {
  useDeleteDocumentMutation,
  useDocumentsQuery,
  useUploadDocumentMutation,
} from '../hooks/useDocuments';
import { documentService } from '../services/documentService';

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${String(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentLibraryPage() {
  const navigate = useNavigate();
  const { organisations } = useAuth();
  const activeOrg = organisations[0];
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const docsQuery = useDocumentsQuery(activeOrg?.id, search);
  const uploadMutation = useUploadDocumentMutation(activeOrg?.id);
  const deleteMutation = useDeleteDocumentMutation(activeOrg?.id);

  const handleDownload = async (docId: string, filename: string) => {
    if (!activeOrg) {
      return;
    }
    setActionError(null);
    try {
      await documentService.downloadSourceDocument(activeOrg.id, docId, filename);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  return (
    <section className="space-y-6">
      <PageHeader
        title="Document Library"
        description="Upload, inspect, preview, and organize PDFs inside your isolated workspace."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              void navigate(ROUTES.STUDIO);
            }}
          >
            Open PDF Studio
          </Button>
        }
      />

      <Card className="p-6">
        <PdfUploadDropzone
          onUploadFile={(file) => uploadMutation.mutateAsync(file)}
          onUploaded={() => {
            void docsQuery.refetch();
          }}
        />
      </Card>

      {actionError ? (
        <Alert variant="danger" title="Action failed">
          {actionError}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <Input
            label="Filter documents"
            placeholder="Search by title or filename..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
        </div>
        {docsQuery.data ? (
          <p className="text-xs text-[var(--color-text-muted)]">
            Showing {docsQuery.data.items.length} of {docsQuery.data.total} active documents
          </p>
        ) : null}
      </div>

      {docsQuery.isPending ? (
        <Card className="flex items-center justify-center p-12">
          <Spinner label="Loading workspace documents..." />
        </Card>
      ) : docsQuery.isError ? (
        <Alert variant="danger" title="Could not load document library">
          {docsQuery.error.message}
        </Alert>
      ) : docsQuery.data.items.length === 0 ? (
        <EmptyState
          title="No documents found"
          description="Upload a valid PDF above to inspect pages, view thumbnails, reorder, rotate, merge, or split."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {docsQuery.data.items.map((doc) => (
            <Card key={doc.id} className="flex flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-[var(--color-text-primary)]">
                      {doc.title}
                    </h2>
                    <p className="truncate text-xs text-[var(--color-text-muted)]">
                      {doc.original_filename}
                    </p>
                  </div>
                  <Badge variant={doc.is_encrypted ? 'warning' : 'success'}>
                    {doc.is_encrypted ? 'Encrypted' : `${String(doc.page_count)} pages`}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-2 text-xs text-[var(--color-text-secondary)]">
                  <span>{formatBytes(doc.byte_size)}</span>
                  <span>·</span>
                  <span>Uploaded {formatUtcDate(doc.created_at)}</span>
                </div>

                {(doc.has_javascript || doc.has_embedded_files) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {doc.has_javascript ? (
                      <Badge variant="warning">Contains /JS (Disabled)</Badge>
                    ) : null}
                    {doc.has_embedded_files ? (
                      <Badge variant="neutral">Embedded Files Detected</Badge>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border-default)] pt-3">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    void navigate(`${ROUTES.STUDIO}?doc=${encodeURIComponent(doc.id)}`);
                  }}
                >
                  Open in Studio
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleDownload(doc.id, doc.original_filename)}
                >
                  Download
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  isLoading={deleteMutation.isPending && deleteMutation.variables === doc.id}
                  onClick={() => void deleteMutation.mutateAsync(doc.id)}
                >
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
