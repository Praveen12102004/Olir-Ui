import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Badge, Button, Card, Input } from '@/shared/components/ui';
import { uploadScannerFrame } from '@/shared/services/publicApiService';

type ScanFilterMode = 'original' | 'bw-document' | 'contrast-boost';

function parseTokenFromHash(hash: string): string {
  const clean = hash.replace(/^#/, '');
  return new URLSearchParams(clean).get('t') ?? '';
}

function applyCanvasScanFilter(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  mode: ScanFilterMode,
): void {
  if (mode === 'original') return;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    if (mode === 'bw-document') {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const stretched = Math.max(0, Math.min(255, (luma - 128) * 1.55 + 142));
      data[i] = stretched;
      data[i + 1] = stretched;
      data[i + 2] = stretched;
    } else {
      data[i] = Math.max(0, Math.min(255, (r - 128) * 1.25 + 132));
      data[i + 1] = Math.max(0, Math.min(255, (g - 128) * 1.25 + 132));
      data[i + 2] = Math.max(0, Math.min(255, (b - 128) * 1.25 + 132));
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export function MobileScannerPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const location = useLocation();
  const hashToken = parseTokenFromHash(location.hash);
  const [manualToken, setManualToken] = useState('');
  const token = hashToken || manualToken;
  const [filterMode, setFilterMode] = useState<ScanFilterMode>('contrast-boost');
  const [sentCount, setSentCount] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => {
        t.stop();
      });
    };
  }, []);

  async function processAndUploadBitmap(bitmap: ImageBitmap | HTMLImageElement, name: string) {
    const rawW = bitmap instanceof ImageBitmap ? bitmap.width : bitmap.naturalWidth;
    const rawH = bitmap instanceof ImageBitmap ? bitmap.height : bitmap.naturalHeight;
    const scale = Math.min(1, 2200 / Math.max(1, rawW, rawH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable on device.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    applyCanvasScanFilter(canvas, ctx, filterMode);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Failed encoding capture JPEG.'));
        },
        'image/jpeg',
        0.9,
      );
    });

    const uploaded = await uploadScannerFrame({
      roomId,
      token: token.trim(),
      imageBlob: blob,
      filename: name,
    });
    setSentCount(uploaded.frame_count);
    setStatusMsg(`Page #${String(uploaded.frame_count)} uploaded cleanly to desktop!`);
  }

  async function handleFileInput(file: File | undefined) {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    if (!token.trim()) {
      setErrorMsg('Pairing token is required before sending scans.');
      return;
    }
    try {
      setIsSending(true);
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => {
            resolve(el);
          };
          el.onerror = () => {
            reject(new Error('Could not decode captured image.'));
          };
          el.src = url;
        });
        await processAndUploadBitmap(img, file.name || 'mobile_capture.jpg');
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed sending capture.');
    } finally {
      setIsSending(false);
    }
  }

  async function startLiveViewfinder() {
    setErrorMsg(null);
    const mediaDevices = navigator.mediaDevices as MediaDevices | undefined;
    if (typeof mediaDevices?.getUserMedia !== 'function') {
      setErrorMsg('Use "Take Photo / Choose Capture" below on this browser.');
      return;
    }
    try {
      const stream = await mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setErrorMsg('Camera permission unavailable — use "Take Photo / Choose Capture" instead.');
    }
  }

  async function snapVideoFrame() {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      setIsSending(true);
      const canvas = document.createElement('canvas');
      canvas.width = vid.videoWidth;
      canvas.height = vid.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(vid, 0, 0);
      applyCanvasScanFilter(canvas, ctx, filterMode);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => {
            if (b) {
              resolve(b);
            } else {
              reject(new Error('Failed encoding camera snapshot.'));
            }
          },
          'image/jpeg',
          0.9,
        );
      });
      const res = await uploadScannerFrame({
        roomId,
        token: token.trim(),
        imageBlob: blob,
        filename: 'live_snap.jpg',
      });
      setSentCount(res.frame_count);
      setStatusMsg(`Captured & sent page #${String(res.frame_count)} to desktop!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Snapshot upload failed.');
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-6">
      <div className="text-center space-y-2">
        <Badge variant="accent">PDFOLIR Mobile Scanner</Badge>
        <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
          Send Document Pages to Desktop
        </h1>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Room {roomId.slice(0, 8)}… · {sentCount} page(s) sent this session
        </p>
      </div>

      <Card className="space-y-4 p-4">
        {!hashToken ? (
          <Input
            label="Pairing Token"
            value={manualToken}
            onChange={(e) => {
              setManualToken(e.target.value);
            }}
            placeholder="Paste pairing token from QR URL"
          />
        ) : null}

        <div>
          <label
            htmlFor="scan-filter"
            className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
          >
            Document Clarity Enhancement
          </label>
          <select
            id="scan-filter"
            value={filterMode}
            onChange={(e) => {
              setFilterMode(e.target.value as ScanFilterMode);
            }}
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
          >
            <option value="contrast-boost">Crisp Color Document Boost (Recommended)</option>
            <option value="bw-document">Clean B&amp;W Text Contrast</option>
            <option value="original">Original Camera Colors</option>
          </select>
        </div>

        {cameraActive ? (
          <div className="space-y-2">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-brand-dark)]"
            />
            <Button
              size="lg"
              variant="primary"
              isLoading={isSending}
              className="w-full font-bold"
              onClick={() => {
                void snapVideoFrame();
              }}
            >
              Snap &amp; Send Page to Desktop
            </Button>
          </div>
        ) : (
          <Button
            size="md"
            variant="secondary"
            className="w-full"
            onClick={() => {
              void startLiveViewfinder();
            }}
          >
            Enable Live Camera Viewfinder
          </Button>
        )}

        <label className="block cursor-pointer rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-4 py-3 text-center text-sm font-bold text-white hover:opacity-95">
          {isSending ? 'Uploading Cleaned Scan...' : '📷 Take Photo / Choose Capture'}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            disabled={isSending}
            onChange={(e) => {
              void handleFileInput(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>

        {statusMsg ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-xs text-[var(--color-success-text)]">
            {statusMsg}
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)]"
          >
            {errorMsg}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
