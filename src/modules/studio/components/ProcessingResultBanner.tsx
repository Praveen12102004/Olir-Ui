import { triggerBlobDownload } from '@/modules/documents';
import { AdSlot } from '@/shared/components/common';
import { Alert, Badge, Button, Card } from '@/shared/components/ui';
import { processingService } from '../services/processingService';
import type { BrowserGeneratedArtifact, ProcessingJobDetail } from '../types/processing';

export interface ProcessingResultBannerProps {
  organisationId: string;
  cloudJob: ProcessingJobDetail | null;
  browserArtifacts: BrowserGeneratedArtifact[];
  errorMessage: string | null;
}

function toArrayBufferBlob(bytes: Uint8Array, mimeType: string): Blob {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  return new Blob([safeCopy.buffer], { type: mimeType });
}

export function ProcessingResultBanner({
  organisationId,
  cloudJob,
  browserArtifacts,
  errorMessage,
}: ProcessingResultBannerProps) {
  if (errorMessage) {
    return (
      <Alert variant="danger" title="Processing error">
        {errorMessage}
      </Alert>
    );
  }

  if (cloudJob) {
    return (
      <Card className="border-[var(--color-success-border)] bg-[var(--color-bg-surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="success">Verified Cloud Worker Output</Badge>
              <Badge variant="neutral">Job {cloudJob.status}</Badge>
            </div>
            <h3 className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
              {cloudJob.tool_key.replaceAll('_', ' ')} completed
            </h3>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {String(cloudJob.outputs.length)} verified artifact
              {cloudJob.outputs.length === 1 ? '' : 's'} ready for secure download.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {cloudJob.outputs.map((out) => (
            <Button
              key={out.id}
              size="sm"
              variant="primary"
              onClick={() =>
                void processingService.downloadOutput(organisationId, out.id, out.filename)
              }
            >
              Download {out.filename}
              {out.page_count ? ` (${String(out.page_count)}p)` : ''}
            </Button>
          ))}
        </div>

        <AdSlot placement="download" className="mt-4" />
      </Card>
    );
  }

  if (browserArtifacts.length > 0) {
    return (
      <Card className="border-[var(--color-info-border)] bg-[var(--color-bg-surface)] p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">Browser Sandbox Output (pdf-lib)</Badge>
          <Badge variant="success">Instant Local Generation</Badge>
        </div>
        <h3 className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
          Your processed PDF is verified and ready
        </h3>
        <div className="mt-4 flex flex-wrap gap-2">
          {browserArtifacts.map((item) => (
            <Button
              key={item.filename}
              size="sm"
              variant="primary"
              onClick={() => {
                triggerBlobDownload(toArrayBufferBlob(item.bytes, item.mimeType), item.filename);
              }}
            >
              Download {item.filename} ({String(item.pageCount)} pages)
            </Button>
          ))}
        </div>

        <AdSlot placement="download" className="mt-4" />
      </Card>
    );
  }

  return null;
}
