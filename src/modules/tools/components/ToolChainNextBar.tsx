import { useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { stageFilesForNextTool } from '../utils/toolChainTransfer';

export interface ToolChainSourceArtifact {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

const CHAIN_TARGETS = [
  { label: 'Edit PDF', route: ROUTES.TOOL_PDF_EDITOR },
  { label: 'Compress PDF', route: ROUTES.TOOL_COMPRESS },
  { label: 'Auto-PII Shield', route: ROUTES.TOOL_PII_SHIELD },
  { label: 'Protect PDF', route: ROUTES.TOOL_PROTECT },
  { label: 'Sign PDF', route: ROUTES.TOOL_SIGN },
  { label: 'QA Health Fix', route: ROUTES.TOOL_QA },
] as const;

export function ToolChainNextBar({
  artifact,
  currentRoute,
}: {
  artifact: ToolChainSourceArtifact;
  currentRoute?: string;
}) {
  const navigate = useNavigate();

  if (artifact.mimeType !== 'application/pdf') {
    return null;
  }

  return (
    <div className="border-t border-[var(--color-border-default)] pt-4 space-y-2 text-center">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        Continue With Another Tool (In-Memory · Zero Re-Upload)
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {CHAIN_TARGETS.filter((t) => t.route !== currentRoute).map((target) => (
          <Button
            key={target.route}
            size="sm"
            variant="secondary"
            onClick={() => {
              const copy = new Uint8Array(artifact.bytes.byteLength);
              copy.set(artifact.bytes);
              const nextFile = new File([copy.buffer], artifact.filename, {
                type: 'application/pdf',
              });
              stageFilesForNextTool([nextFile]);
              void navigate(`${target.route}?chained=1`);
            }}
          >
            {target.label} →
          </Button>
        ))}
      </div>
    </div>
  );
}
