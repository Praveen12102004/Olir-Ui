import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import {
  PdfUploadDropzone,
  useDocumentsQuery,
  useUploadDocumentMutation,
} from '@/modules/documents';
import { PageHeader } from '@/shared/components/common';
import { Alert, Button, Card, Spinner } from '@/shared/components/ui';
import { MergeSplitPanel } from '../components/MergeSplitPanel';
import { PageOrganizerPanel } from '../components/PageOrganizerPanel';

type StudioTab = 'organize' | 'merge' | 'split';

export function PdfStudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { organisations } = useAuth();
  const activeOrg = organisations[0];

  const initialTabRaw = searchParams.get('tab');
  const initialTab: StudioTab =
    initialTabRaw === 'merge' || initialTabRaw === 'split' ? initialTabRaw : 'organize';
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(searchParams.get('doc'));

  const docsQuery = useDocumentsQuery(activeOrg?.id, '');
  const uploadMutation = useUploadDocumentMutation(activeOrg?.id);

  const selectTab = (tab: StudioTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  if (!activeOrg) {
    return (
      <Alert variant="warning" title="Workspace loading">
        No active workspace is available for this account.
      </Alert>
    );
  }

  return (
    <section className="space-y-6">
      <PageHeader
        title="PDF Studio"
        description="Preview pages, inspect thumbnails, reorder, rotate, delete, extract, merge, and split PDFs with hybrid browser or isolated worker execution."
      />

      <Card className="p-5">
        <PdfUploadDropzone
          label="Quick Upload PDF into Studio"
          onUploadFile={(file) => uploadMutation.mutateAsync(file)}
          onUploaded={(uploaded) => {
            if (uploaded[0]) {
              setSelectedDocId(uploaded[0].id);
            }
            void docsQuery.refetch();
          }}
        />
      </Card>

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-default)] pb-3">
        <Button
          size="sm"
          variant={activeTab === 'organize' ? 'primary' : 'secondary'}
          onClick={() => {
            selectTab('organize');
          }}
        >
          Page Organizer &amp; Preview
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'merge' ? 'primary' : 'secondary'}
          onClick={() => {
            selectTab('merge');
          }}
        >
          Merge PDFs
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'split' ? 'primary' : 'secondary'}
          onClick={() => {
            selectTab('split');
          }}
        >
          Split PDF
        </Button>
      </div>

      {docsQuery.isPending ? (
        <Card className="flex items-center justify-center p-12">
          <Spinner label="Loading workspace documents..." />
        </Card>
      ) : docsQuery.isError ? (
        <Alert variant="danger" title="Failed to load workspace files">
          {docsQuery.error.message}
        </Alert>
      ) : activeTab === 'organize' ? (
        <PageOrganizerPanel
          organisationId={activeOrg.id}
          documents={docsQuery.data.items}
          initialDocumentId={selectedDocId}
        />
      ) : (
        <MergeSplitPanel
          organisationId={activeOrg.id}
          documents={docsQuery.data.items}
          initialMode={activeTab === 'split' ? 'split' : 'merge'}
        />
      )}
    </section>
  );
}
