import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, Input, Spinner } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import {
  consumeEphemeralShare,
  fetchEphemeralShareMetadata,
  type EphemeralShareDto,
} from '@/shared/services/publicApiService';
import { decryptBytesZeroKnowledge } from '@/shared/utils/clientCrypto';
import { triggerBlobDownload } from '@/modules/documents';
import { stageFilesForNextTool } from '@/modules/tools/utils/toolChainTransfer';
import { formatBytes } from '@/shared/utils/format';

function extractFragmentKey(hash: string): string {
  const clean = hash.replace(/^#/, '');
  const params = new URLSearchParams(clean);
  return params.get('k') ?? '';
}

export function ShareRedeemPage() {
  usePageSeo({
    title: 'Encrypted Burn-After-Download Share',
    description:
      'Decrypt zero-knowledge client-side AES-256-GCM shared files directly inside your browser.',
    canonicalPath: '/share',
  });

  const { shareId = '' } = useParams<{ shareId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const isSignAction = new URLSearchParams(location.search).get('action') === 'sign';
  const hashKey = extractFragmentKey(location.hash);
  const [manualKey, setManualKey] = useState('');
  const effectiveKey = hashKey || manualKey;
  const shouldFetch = Boolean(shareId) && shareId !== 'demo';
  const [meta, setMeta] = useState<EphemeralShareDto | null>(null);
  const [isLoading, setIsLoading] = useState(shouldFetch);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [decryptedSuccess, setDecryptedSuccess] = useState(false);
  const [decryptedFile, setDecryptedFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!shouldFetch) {
      return;
    }
    let active = true;
    void fetchEphemeralShareMetadata(shareId)
      .then((res) => {
        if (!active) return;
        setMeta(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Ephemeral share link expired or burned.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId, shouldFetch]);

  async function handleDecryptAndDownload() {
    setErrorMsg(null);
    if (!effectiveKey.trim()) {
      setErrorMsg('Decryption key missing from URL #k= fragment. Paste key manually below.');
      return;
    }
    try {
      setIsDecrypting(true);
      const consumed = await consumeEphemeralShare(shareId);
      const iv = consumed.ivB64 || meta?.iv_b64 || '';
      const plainBytes = await decryptBytesZeroKnowledge(consumed.ciphertext, iv, effectiveKey);
      const safeBuffer = new Uint8Array(plainBytes.byteLength);
      safeBuffer.set(plainBytes);
      const blob = new Blob([safeBuffer.buffer], { type: consumed.mimeType });
      triggerBlobDownload(blob, consumed.filename);
      setDecryptedFile(
        new File([safeBuffer.buffer], consumed.filename, { type: consumed.mimeType }),
      );
      setDecryptedSuccess(true);
      setMeta((prev) =>
        prev
          ? {
              ...prev,
              remaining_downloads: consumed.remainingDownloads,
              burned: consumed.remainingDownloads <= 0,
            }
          : prev,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to decrypt share payload cleanly.');
    } finally {
      setIsDecrypting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="text-center space-y-2">
        <Badge variant="accent">PDFOLIR Zero-Knowledge Share</Badge>
        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)]">
          End-to-End Encrypted Transfer
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Decryption runs exclusively inside your browser using the URL fragment key.
        </p>
      </div>

      {isLoading ? (
        <Card className="p-8 text-center">
          <Spinner label="Inspecting encrypted share status..." />
        </Card>
      ) : null}

      {!isLoading && shareId === 'demo' ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Create your own encrypted burn-after-download link cleanly from the tool studio.
          </p>
          <Link to={ROUTES.TOOL_EPHEMERAL_SHARE}>
            <Button size="md" variant="primary">
              Create Zero-Knowledge Share →
            </Button>
          </Link>
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="border-[var(--color-danger-border)] p-5 text-sm text-[var(--color-danger-text)]">
          {errorMsg}
        </Card>
      ) : null}

      {meta ? (
        <Card className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
              {meta.encrypted_filename}
            </h2>
            <Badge variant={meta.burned ? 'warning' : 'success'}>
              {meta.burned
                ? 'Burned · Storage Purged'
                : `${String(meta.remaining_downloads)} download(s) left`}
            </Badge>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Encrypted payload: {formatBytes(meta.byte_size)} · Expires{' '}
            {new Date(meta.expires_at).toLocaleString()}
          </p>

          {!meta.burned ? (
            <>
              {!hashKey ? (
                <Input
                  label="Fragment Decryption Key (#k=...)"
                  value={manualKey}
                  onChange={(e) => {
                    setManualKey(e.target.value);
                  }}
                  placeholder="Paste secret key fragment"
                />
              ) : null}

              <Button
                size="lg"
                variant="primary"
                isLoading={isDecrypting}
                disabled={isDecrypting || !effectiveKey.trim()}
                className="w-full font-bold"
                onClick={() => {
                  void handleDecryptAndDownload();
                }}
              >
                {isDecrypting
                  ? 'Downloading & Decrypting Locally...'
                  : 'Decrypt & Download Document Now'}
              </Button>
            </>
          ) : null}

          {decryptedSuccess ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[var(--color-success-text)]">
                Decrypted cleanly in browser RAM and downloaded! Server copies are purged once
                credits reach zero.
              </p>
              {decryptedFile &&
              (decryptedFile.type === 'application/pdf' ||
                decryptedFile.name.toLowerCase().endsWith('.pdf')) ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={isSignAction ? 'primary' : 'secondary'}
                    onClick={() => {
                      stageFilesForNextTool([decryptedFile]);
                      void navigate(`${ROUTES.TOOL_SIGN}?chained=1`);
                    }}
                  >
                    ✍️ Sign Document in Sign PDF &rarr;
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      stageFilesForNextTool([decryptedFile]);
                      void navigate(`${ROUTES.TOOL_PDF_EDITOR}?chained=1`);
                    }}
                  >
                    ✏️ Open in Edit PDF &rarr;
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
