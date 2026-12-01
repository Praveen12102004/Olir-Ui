import { useState } from 'react';
import { Badge, Button, Card, Input } from '@/shared/components/ui';
import { readBlobUint8Array } from '@/modules/documents';
import { createEphemeralShare } from '@/shared/services/publicApiService';
import { encryptBytesZeroKnowledge } from '@/shared/utils/clientCrypto';

export interface EphemeralSharePanelProps {
  presetFile?: File | null;
  presetArtifact?: {
    filename: string;
    mimeType: string;
    bytes: Uint8Array;
  } | null;
}

export function EphemeralSharePanel({ presetFile, presetArtifact }: EphemeralSharePanelProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(presetFile ?? null);
  const [ttlHours, setTtlHours] = useState(24);
  const [maxDownloads, setMaxDownloads] = useState(1);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [expiresAtIso, setExpiresAtIso] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const sourceLabel = presetArtifact?.filename ?? selectedFile?.name ?? null;

  async function handleEncryptAndUpload() {
    setErrorMsg(null);
    setCopied(false);
    try {
      setIsCreating(true);
      let rawBytes: Uint8Array;
      let displayFilename: string;
      let mimeType: string;

      if (presetArtifact) {
        rawBytes = presetArtifact.bytes;
        displayFilename = presetArtifact.filename;
        mimeType = presetArtifact.mimeType;
      } else if (selectedFile) {
        rawBytes = await readBlobUint8Array(selectedFile);
        displayFilename = selectedFile.name || 'document.pdf';
        mimeType = selectedFile.type || 'application/pdf';
      } else {
        throw new Error('Select a file to encrypt before generating a zero-knowledge share link.');
      }

      const encrypted = await encryptBytesZeroKnowledge(rawBytes);
      const created = await createEphemeralShare({
        ciphertext: encrypted.ciphertext,
        ivB64: encrypted.ivB64,
        mimeType,
        encryptedFilename: displayFilename,
        ttlHours,
        maxDownloads,
      });

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setShareUrl(`${origin}/share/${created.share_id}#k=${encrypted.keyFragmentB64}`);
      setExpiresAtIso(created.expires_at);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create encrypted share.');
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <Card className="border-[var(--color-info-border)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="accent">Zero-Knowledge AES-256-GCM</Badge>
            <Badge variant="neutral">Burn After Download</Badge>
          </div>
          <h3 className="mt-2 text-lg font-bold text-[var(--color-text-primary)]">
            Encrypt Locally &amp; Share Ephemeral Link
          </h3>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Your file is encrypted inside your browser before upload. The decryption key stays
            inside the link’s <code>#k=</code> fragment and is never transmitted to PDFOLIR servers.
          </p>
        </div>
      </div>

      {!presetArtifact ? (
        <div>
          <label
            htmlFor="zk-share-file"
            className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
          >
            Document to Encrypt &amp; Send
          </label>
          <input
            id="zk-share-file"
            type="file"
            accept=".pdf,image/png,image/jpeg,application/zip"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setSelectedFile(f);
              setShareUrl(null);
            }}
            className="block w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] file:mr-3 file:rounded file:border-0 file:bg-[var(--color-accent-primary)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
          />
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="zk-ttl"
            className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
          >
            Auto-Destruct Expiry
          </label>
          <select
            id="zk-ttl"
            value={ttlHours}
            onChange={(e) => {
              setTtlHours(Number(e.target.value));
            }}
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
          >
            <option value={1}>1 Hour</option>
            <option value={12}>12 Hours</option>
            <option value={24}>24 Hours</option>
            <option value={72}>72 Hours</option>
          </select>
        </div>
        <Input
          label="Burn After N Downloads (1–25)"
          type="number"
          min={1}
          max={25}
          value={String(maxDownloads)}
          onChange={(e) => {
            setMaxDownloads(Math.max(1, Math.min(25, Number(e.target.value) || 1)));
          }}
        />
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)]"
        >
          {errorMsg}
        </div>
      ) : null}

      {shareUrl ? (
        <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-4 text-left">
          <p className="text-xs font-semibold text-[var(--color-success-text)]">
            Zero-Knowledge Share Ready · {maxDownloads} download(s) · Expires{' '}
            {expiresAtIso ? new Date(expiresAtIso).toLocaleString() : 'soon'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              readOnly
              aria-label="Encrypted Share Link"
              value={shareUrl}
              className="flex-1 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 font-mono text-xs text-[var(--color-text-primary)]"
            />
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                void navigator.clipboard.writeText(shareUrl).then(() => {
                  setCopied(true);
                });
              }}
            >
              {copied ? 'Copied!' : 'Copy Secret Link'}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex justify-end">
        <Button
          size="md"
          variant="primary"
          isLoading={isCreating}
          disabled={!sourceLabel || isCreating}
          onClick={() => {
            void handleEncryptAndUpload();
          }}
        >
          {isCreating ? 'Encrypting Locally & Uploading...' : 'Create Zero-Knowledge Share Link'}
        </Button>
      </div>
    </Card>
  );
}
