import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AdSlot } from '@/shared/components/common';
import { Alert, Badge, Button, ProgressBar } from '@/shared/components/ui';
import { validatePdfFileBeforeUpload } from '../schemas/uploadSchema';
import type { DocumentDetail } from '../types/document';

export interface PdfUploadDropzoneProps {
  onUploadFile: (file: File) => Promise<DocumentDetail>;
  onUploaded?: (documents: DocumentDetail[]) => void;
  multiple?: boolean;
  label?: string;
}

export function PdfUploadDropzone({
  onUploadFile,
  onUploaded,
  multiple = true,
  label = 'Drop PDF files here or browse from your device',
}: PdfUploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadLabel, setUploadLabel] = useState('');
  const [errorMessages, setErrorMessages] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) {
      return;
    }

    setErrorMessages([]);
    setStatusMessage(null);
    setIsUploading(true);
    setUploadPct(5);
    setUploadLabel(`Preparing ${String(files.length)} file(s)...`);

    const uploadedDocs: DocumentDetail[] = [];
    const errors: string[] = [];

    for (let idx = 0; idx < files.length; idx += 1) {
      const file = files[idx];
      if (!file) continue;

      const basePct = Math.round((idx / files.length) * 100);
      setUploadPct(Math.max(10, basePct + 10));
      setUploadLabel(`Validating "%PDF-" signature for "${file.name}"...`);

      const check = await validatePdfFileBeforeUpload(file);
      if (!check.valid) {
        errors.push(check.error ?? `Validation failed for ${file.name}.`);
        continue;
      }

      setUploadPct(Math.min(92, basePct + Math.round(60 / files.length)));
      setUploadLabel(`Uploading & inspecting "${file.name}"...`);

      try {
        const result = await onUploadFile(file);
        uploadedDocs.push(result);
        setUploadPct(Math.round(((idx + 1) / files.length) * 100));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : `Upload failed for ${file.name}.`;
        errors.push(msg);
      }
    }

    setUploadPct(100);
    setIsUploading(false);
    if (errors.length > 0) {
      setErrorMessages(errors);
    }
    if (uploadedDocs.length > 0) {
      setStatusMessage(
        `${String(uploadedDocs.length)} PDF document${uploadedDocs.length === 1 ? '' : 's'} validated and stored securely.`,
      );
      onUploaded?.(uploadedDocs);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    void processFiles(event.dataTransfer.files);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      void processFiles(event.target.files);
      event.target.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => {
          setIsDragOver(false);
        }}
        onDrop={handleDrop}
        className={`rounded-[var(--radius-lg)] border-2 border-dashed p-6 text-center transition-all ${
          isDragOver
            ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] shadow-[var(--shadow-accent-glow)]'
            : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-accent-primary)]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple={multiple}
          aria-label="Upload PDF document"
          onChange={handleFileChange}
          className="sr-only"
        />

        <div className="mx-auto flex max-w-md flex-col items-center gap-3">
          <Badge variant="accent">Magic-Byte &amp; Structural PDF Guard</Badge>
          <p className="text-sm font-medium text-[var(--color-text-primary)]">{label}</p>
          <p className="text-xs text-[var(--color-text-muted)]">
            Up to 50 MiB &amp; 500 pages per file · Validated safely in an isolated worker
          </p>
          <Button
            variant="primary"
            size="md"
            isLoading={isUploading}
            onClick={() => inputRef.current?.click()}
          >
            {isUploading ? `Uploading (${String(uploadPct)}%)...` : 'Select PDF File'}
          </Button>
        </div>
      </div>

      {isUploading ? (
        <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--color-info-border)] bg-[var(--color-bg-surface)] p-4">
          <ProgressBar percent={uploadPct} label={uploadLabel || 'Uploading PDF...'} />
          <AdSlot placement="processing" />
        </div>
      ) : null}

      {statusMessage ? (
        <Alert variant="success" title="Upload complete">
          {statusMessage}
        </Alert>
      ) : null}

      {errorMessages.length > 0 ? (
        <Alert variant="danger" title="Upload validation error">
          <ul className="list-disc space-y-1 pl-4">
            {errorMessages.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
    </div>
  );
}
