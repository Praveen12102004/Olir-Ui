import { useEffect, useRef, useState } from 'react';
import { triggerBlobDownload } from '@/modules/documents';
import { Badge, Button, Card } from '@/shared/components/ui';
import {
  assembleScannerPdf,
  buildScannerWsEndpointUrl,
  closeScannerRoom,
  createScannerRoom,
  fetchScannerFrameContent,
  listScannerFrames,
  type CreateScannerRoomDto,
  type ScannerFrameDto,
} from '@/shared/services/publicApiService';
import { formatBytes } from '@/shared/utils/format';

interface LoadedPreviewFrame extends ScannerFrameDto {
  previewUrl: string;
}

export function QrScannerBridgePanel() {
  const [room, setRoom] = useState<CreateScannerRoomDto | null>(null);
  const [frames, setFrames] = useState<LoadedPreviewFrame[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const previewMapRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const mapSnapshot = previewMapRef.current;
    return () => {
      for (const u of mapSnapshot.values()) {
        URL.revokeObjectURL(u);
      }
      mapSnapshot.clear();
    };
  }, []);

  async function syncRoomFrames(activeRoom: CreateScannerRoomDto) {
    try {
      const res = await listScannerFrames(activeRoom.room_id, activeRoom.pairing_token);
      if (res.closed) {
        setRoom(null);
        setFrames([]);
        return;
      }
      const nextList: LoadedPreviewFrame[] = [];
      for (const f of res.frames) {
        let previewUrl = previewMapRef.current.get(f.frame_id);
        if (!previewUrl) {
          const jpgBytes = await fetchScannerFrameContent(
            activeRoom.room_id,
            f.frame_id,
            activeRoom.pairing_token,
          );
          const safeCopy = new Uint8Array(jpgBytes.byteLength);
          safeCopy.set(jpgBytes);
          previewUrl = URL.createObjectURL(new Blob([safeCopy.buffer], { type: 'image/jpeg' }));
          previewMapRef.current.set(f.frame_id, previewUrl);
        }
        nextList.push({ ...f, previewUrl });
      }
      setFrames(nextList);
    } catch {
      // Room may have expired or closed
    }
  }

  const effectiveWsConnected = Boolean(room) && wsConnected;

  useEffect(() => {
    if (!room) {
      return;
    }

    const activeRoom = room;
    let ws: WebSocket | null = null;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;

    if (typeof WebSocket !== 'undefined') {
      connectTimer = globalThis.setTimeout(() => {
        try {
          ws = new WebSocket(
            buildScannerWsEndpointUrl(activeRoom.room_id, activeRoom.pairing_token),
          );
          ws.onopen = () => {
            setWsConnected(true);
          };
          ws.onclose = () => {
            setWsConnected(false);
          };
          ws.onmessage = (evt) => {
            try {
              const msg = JSON.parse(String(evt.data)) as { type?: string };
              if (msg.type === 'frame_added') {
                void syncRoomFrames(activeRoom);
              } else if (msg.type === 'room_closed') {
                setRoom(null);
                setFrames([]);
              }
            } catch {
              // Ignore malformed keepalive frames
            }
          };
        } catch {
          // Fallback polling continues every 3s if WebSocket creation fails
        }
      }, 40);
    }

    const pollId = globalThis.setInterval(() => {
      void syncRoomFrames(activeRoom);
    }, 3000);

    return () => {
      if (connectTimer !== null) {
        globalThis.clearTimeout(connectTimer);
      }
      globalThis.clearInterval(pollId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [room]);

  async function handleStartBridge() {
    setErrorMsg(null);
    setCopiedUrl(false);
    for (const u of previewMapRef.current.values()) {
      URL.revokeObjectURL(u);
    }
    previewMapRef.current.clear();
    setFrames([]);
    try {
      setIsBusy(true);
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      const created = await createScannerRoom(origin);
      setRoom(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start mobile scanner room.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleAssemblePdf() {
    if (!room) return;
    setErrorMsg(null);
    try {
      setIsBuildingPdf(true);
      const artifact = await assembleScannerPdf(
        room.room_id,
        room.pairing_token,
        'mobile_bridge_scan.pdf',
      );
      const safeBytes = new Uint8Array(artifact.bytes.byteLength);
      safeBytes.set(artifact.bytes);
      triggerBlobDownload(
        new Blob([safeBytes.buffer], { type: 'application/pdf' }),
        artifact.filename,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed building PDF from captures.');
    } finally {
      setIsBuildingPdf(false);
    }
  }

  async function handleCloseRoom() {
    if (!room) return;
    try {
      await closeScannerRoom(room.room_id, room.pairing_token);
    } catch {
      // Ignore already expired
    }
    for (const u of previewMapRef.current.values()) {
      URL.revokeObjectURL(u);
    }
    previewMapRef.current.clear();
    setRoom(null);
    setFrames([]);
  }

  return (
    <Card className="border-[var(--color-info-border)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Live QR Bridge</Badge>
            <Badge variant={effectiveWsConnected ? 'success' : 'neutral'}>
              {effectiveWsConnected ? 'Real-Time Socket Linked' : 'Ephemeral 10-Min Room'}
            </Badge>
          </div>
          <h2 className="mt-2 text-lg font-bold text-[var(--color-text-primary)]">
            Scan With Your Phone Camera → Instant Desktop PDF
          </h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Point any smartphone camera at the QR code below. Snapped pages strip camera GPS/EXIF
            metadata automatically and appear live on your desktop.
          </p>
        </div>

        {!room ? (
          <Button
            size="md"
            variant="primary"
            isLoading={isBusy}
            onClick={() => {
              void handleStartBridge();
            }}
          >
            Generate Phone QR Bridge
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void handleCloseRoom();
            }}
          >
            Close &amp; Purge Room
          </Button>
        )}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)]"
        >
          {errorMsg}
        </div>
      ) : null}

      {room ? (
        <div className="grid gap-5 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col items-center rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-white p-3">
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(room.qr_svg)}`}
              alt="QR code for pairing mobile phone camera to PDFOLIR scanner"
              className="h-44 w-44 object-contain"
            />
            <span className="mt-1 text-[11px] font-semibold text-black">
              Max {room.max_frames} pages · Auto-purged in 10 min
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                readOnly
                aria-label="Mobile scanner pairing URL"
                value={room.qr_payload}
                className="flex-1 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-1.5 font-mono text-xs text-[var(--color-text-primary)]"
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(room.qr_payload).then(() => {
                    setCopiedUrl(true);
                  });
                }}
              >
                {copiedUrl ? 'Copied' : 'Copy URL'}
              </Button>
              <a
                href={room.mobile_path}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-accent-primary-text)] hover:bg-[var(--color-bg-subtle)]"
              >
                Open Mobile View ↗
              </a>
            </div>

            {frames.length === 0 ? (
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-default)] p-6 text-center text-xs text-[var(--color-text-muted)]">
                Waiting for captured pages from mobile camera... (captured sheets appear here
                automatically)
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {frames.map((frame, idx) => (
                    <div
                      key={frame.frame_id}
                      className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]"
                    >
                      <img
                        src={frame.previewUrl}
                        alt={`Scanned page ${String(idx + 1)}`}
                        className="h-28 w-full object-cover"
                      />
                      <div className="px-2 py-1 text-[10px] text-[var(--color-text-secondary)]">
                        Page {idx + 1} · {formatBytes(frame.byte_size)}
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  size="lg"
                  variant="primary"
                  isLoading={isBuildingPdf}
                  disabled={isBuildingPdf}
                  onClick={() => {
                    void handleAssemblePdf();
                  }}
                >
                  {isBuildingPdf
                    ? 'Building Clean Multi-Page PDF...'
                    : `Download Assembled PDF (${String(frames.length)} page(s))`}
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
