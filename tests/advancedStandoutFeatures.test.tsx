import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument } from 'pdf-lib';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  exportEditedPdf,
  wrapTextParagraphToWidth,
} from '@/modules/editor/engines/pdfEditorExporter';
import type { ExtractedTextBlock } from '@/modules/editor/types/editor';
import { EditorCanvas } from '@/modules/editor/components/EditorCanvas';
import * as pdfJsRenderer from '@/modules/studio/engines/pdfJsRenderer';
import * as pdfTextExtractor from '@/modules/editor/engines/pdfTextExtractor';
import { LeadCaptureCard } from '@/modules/home/components/LeadCaptureCard';
import { EphemeralSharePanel, ShareRedeemPage } from '@/modules/shares';
import { QrScannerBridgePanel, MobileScannerPage } from '@/modules/scanner';
import {
  AutoPiiShieldPublicView,
  CompareDiffInteractiveView,
  PublicToolPage,
  QaHealthAndFixPublicView,
  VerifySignaturePage,
} from '@/modules/tools';
import {
  generateSampleEditablePdfFile,
  generateSamplePiiTestPdfFile,
  generateSampleSignedPdfFile,
} from '@/modules/tools/utils/samplePdfGenerator';
import {
  consumeStagedToolFiles,
  stageFilesForNextTool,
} from '@/modules/tools/utils/toolChainTransfer';
import { runPurePdfOffThread } from '@/modules/tools/workers/workerClient';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { decryptBytesZeroKnowledge, encryptBytesZeroKnowledge } from '@/shared/utils/clientCrypto';

describe('Standout Speed, Security & Differentiator Features', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('wraps long Word-mode paragraphs inside bounding width and exports cleanly', async () => {
    const wrapped = wrapTextParagraphToWidth(
      'This contract paragraph contains many terms that must wrap cleanly without overflowing the right page margin.',
      (candidate) => candidate.length * 6,
      140,
    );
    expect(wrapped.length).toBeGreaterThanOrEqual(4);
    for (const line of wrapped) {
      expect(line.length * 6).toBeLessThanOrEqual(140);
    }

    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    const pdfBytes = await doc.save();

    const block: ExtractedTextBlock = {
      id: 'wrap-1',
      pageIndex: 0,
      x: 0.1,
      y: 0.12,
      width: 0.25,
      height: 0.03,
      baselineY: 0.14,
      fontSize: 12,
      fontFamily: 'helvetica',
      isBold: false,
      isItalic: false,
      originalText: 'Short headline',
      editedText:
        'A much longer legal amendment clause inserted by the user in Word-like mode requiring automatic multi-line wrapping without clipping off the right boundary.',
      color: '#111827',
      bgColor: '#FFFFFF',
      isDeleted: false,
    };

    const exported = await exportEditedPdf({
      originalPdfBytes: pdfBytes,
      annotations: [],
      textBlocksByPage: { 0: [block] },
    });
    expect(exported.length).toBeGreaterThan(200);
    const outDoc = await PDFDocument.load(exported);
    expect(outDoc.getPageCount()).toBe(1);
  });

  it('encrypts and decrypts payloads client-side with WebCrypto AES-256-GCM', async () => {
    const plaintext = new TextEncoder().encode('%PDF-1.7 zero knowledge confidential payload');
    const sealed = await encryptBytesZeroKnowledge(plaintext);
    expect(sealed.ivB64.length).toBeGreaterThanOrEqual(16);
    expect(sealed.keyFragmentB64.length).toBeGreaterThanOrEqual(40);
    expect(sealed.ciphertext.byteLength).toBeGreaterThan(plaintext.byteLength);

    const decrypted = await decryptBytesZeroKnowledge(
      sealed.ciphertext,
      sealed.ivB64,
      sealed.keyFragmentB64,
    );
    expect(new TextDecoder().decode(decrypted)).toBe(
      '%PDF-1.7 zero knowledge confidential payload',
    );

    const tamperedKey = `${sealed.keyFragmentB64.slice(0, -2)}AA`;
    await expect(
      decryptBytesZeroKnowledge(sealed.ciphertext, sealed.ivB64, tamperedKey),
    ).rejects.toThrow();
  });

  it('runs pure PDF worker operations cleanly with main-thread fallback in JSDOM', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.addPage([595, 842]);
    const pdfBytes = await doc.save();

    const [wmArtifact] = await runPurePdfOffThread({
      type: 'watermark',
      input: pdfBytes,
      filename: 'brief.pdf',
      text: 'CONFIDENTIAL',
      fontSize: 40,
      opacity: 0.3,
      colorHex: '#8B5CF6',
      angleDegrees: 35,
      position: 'diagonal-center',
    });
    expect(wmArtifact?.filename).toBe('brief_watermarked.pdf');
    expect(wmArtifact?.pageCount).toBe(2);

    const splitParts = await runPurePdfOffThread({
      type: 'split',
      input: pdfBytes,
      mode: 'individual',
      prefix: 'part',
    });
    expect(splitParts).toHaveLength(2);
  });

  it('renders Auto-PII Shield, Synced Diff, QA Auto-Fix, Zero-Knowledge Share, and QR Scanner UIs', () => {
    render(
      <MemoryRouter initialEntries={['/tool/pii-shield']}>
        <Routes>
          <Route path="/tool/:toolSlug" element={<PublicToolPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Pre-Send PII Shield/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan PDF for Sensitive PII/i })).toBeInTheDocument();

    render(
      <MemoryRouter>
        <AutoPiiShieldPublicView />
        <CompareDiffInteractiveView />
        <QaHealthAndFixPublicView />
        <EphemeralSharePanel />
        <QrScannerBridgePanel />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Compare PDF Versions Side-by-Side/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Fix All Issues Automatically/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Zero-Knowledge AES-256-GCM/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate Phone QR Bridge/i })).toBeInTheDocument();

    render(
      <MemoryRouter initialEntries={['/share/demo']}>
        <Routes>
          <Route path="/share/:shareId" element={<ShareRedeemPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(/End-to-End Encrypted Transfer/i)).toBeInTheDocument();

    render(
      <MemoryRouter initialEntries={['/mobile-scan/room-1#t=tok-123']}>
        <Routes>
          <Route path="/mobile-scan/:roomId" element={<MobileScannerPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Send Document Pages to Desktop/i)).toBeInTheDocument();
  });

  it('verifies local PDF SHA-256 signatures, updates SEO metadata, stages chained files, and submits LeadCaptureCard', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const sampleDoc = await PDFDocument.create();
    sampleDoc.addPage([595, 842]);
    const pdfBytes = await sampleDoc.save();
    const safeBytes = new Uint8Array(new ArrayBuffer(pdfBytes.byteLength));
    safeBytes.set(pdfBytes);
    const pdfFile = new File([safeBytes], 'signed.pdf', { type: 'application/pdf' });

    const digestBuf = await crypto.subtle.digest('SHA-256', safeBytes);
    const expectedHex = Array.from(new Uint8Array(digestBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <VerifySignaturePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText<HTMLInputElement>(/Select PDF to Verify/i), pdfFile);
    await user.type(
      screen.getByLabelText(/Expected SHA-256/i),
      `PDFOLIR-ESIGN|SHA256:${expectedHex}`,
    );

    await waitFor(() => {
      expect(screen.getByText(/QR SHA-256 Verified Match/i)).toBeVisible();
    });

    // SEO Hook & JSON-LD
    renderHook(() => {
      usePageSeo({
        title: 'Custom Tool SEO Title',
        description: 'Custom SEO description',
        canonicalPath: '/tool/sign-pdf',
        jsonLdToolName: 'PDFOLIR Sign PDF',
      });
    });
    expect(document.title).toContain('Custom Tool SEO Title');
    expect(document.getElementById('pdfolir-route-jsonld')?.textContent).toContain(
      'PDFOLIR Sign PDF',
    );

    // In-memory chain transfer
    stageFilesForNextTool([pdfFile]);
    const taken = consumeStagedToolFiles();
    expect(taken).toHaveLength(1);
    expect(taken[0]?.name).toBe('signed.pdf');

    // LeadCaptureCard POST /api/v1/leads
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'lead-99', status: 'new' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    render(<LeadCaptureCard />);
    await user.type(screen.getByLabelText(/Full Name/i), 'Ananya Rao');
    await user.type(screen.getByLabelText(/Work or Contact Email/i), 'ananya@acme.example');
    await user.click(screen.getByRole('button', { name: /Send Inquiry/i }));
    await waitFor(() => {
      expect(screen.getByText(/Inquiry submitted!/i)).toBeVisible();
    });
  });

  it('allows clicking empty or scanned canvas in edit-text mode without re-triggering PDF render on callback change', async () => {
    const renderSpy = vi
      .spyOn(pdfJsRenderer, 'renderPdfPageToCanvas')
      .mockResolvedValue({ cancel: vi.fn(), done: Promise.resolve() });
    vi.spyOn(pdfTextExtractor, 'extractEditableTextBlocks').mockResolvedValue([]);

    const fakeDoc = {
      numPages: 1,
      getPage: vi.fn().mockResolvedValue({
        getViewport: ({ scale }: { scale: number }) => ({
          width: 595 * scale,
          height: 842 * scale,
        }),
      }),
    } as unknown as Parameters<typeof EditorCanvas>[0]['pdfDoc'];

    const commonProps = {
      pdfDoc: fakeDoc,
      currentPageIndex: 0,
      zoom: 1,
      annotations: [],
      textBlocks: [],
      activeTool: 'edit-text' as const,
      activeColor: '#8B5CF6',
      activeFontSize: 16,
      activeFontFamily: 'helvetica' as const,
      activeBold: false,
      activeItalic: false,
      activeStrokeWidth: 2,
      activeStampType: 'approved' as const,
      selectedAnnotationId: null,
      selectedTextBlockId: null,
      onSelectAnnotation: vi.fn(),
      onSelectTextBlock: vi.fn(),
      onUpdateTextBlock: vi.fn(),
      onDeleteTextBlock: vi.fn(),
      onRestoreTextBlock: vi.fn(),
      onAddAnnotation: vi.fn(),
      onUpdateAnnotation: vi.fn(),
      onDeleteAnnotation: vi.fn(),
      onTextBlocksExtracted: vi.fn(),
      onPageSizeDetected: vi.fn(),
    };

    const { rerender } = render(<EditorCanvas {...commonProps} />);
    await waitFor(() => {
      expect(renderSpy).toHaveBeenCalledTimes(1);
    });

    // Recreating parent callbacks MUST NOT abort or re-run renderPdfPageToCanvas
    rerender(
      <EditorCanvas
        {...commonProps}
        onPageSizeDetected={vi.fn()}
        onTextBlocksExtracted={vi.fn()}
      />,
    );
    await Promise.resolve();
    expect(renderSpy).toHaveBeenCalledTimes(1);

    const overlayDiv = document.querySelector('svg')?.parentElement ?? null;
    expect(overlayDiv).not.toBeNull();
    if (overlayDiv) {
      overlayDiv.getBoundingClientRect = () => ({
        left: 0,
        top: 0,
        width: 595,
        height: 842,
        right: 595,
        bottom: 842,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      fireEvent.pointerDown(overlayDiv, { clientX: 150, clientY: 200, pointerId: 1 });
      fireEvent.pointerUp(overlayDiv, { clientX: 150, clientY: 200, pointerId: 1 });
    }

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Type text...')).toBeVisible();
    });

    if (overlayDiv) {
      fireEvent.pointerDown(overlayDiv, { clientX: 120, clientY: 260, pointerId: 2 });
      fireEvent.pointerMove(overlayDiv, { clientX: 280, clientY: 288, pointerId: 2 });
      fireEvent.pointerUp(overlayDiv, { clientX: 280, clientY: 288, pointerId: 2 });
    }

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Replace Text' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Erase Only' })).toBeVisible();
    });

    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('Type text...'), 'Updated Report Date');
    await user.click(screen.getByRole('button', { name: 'Replace Text' }));
    expect(commonProps.onAddAnnotation).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'text',
        text: 'Updated Report Date',
        bgColor: '#FFFFFF',
      }),
    );
  });

  it('generates real browser-side sample PDFs for Word Mode, Auto-PII Shield, QA Health, and Signature Verify', async () => {
    const editableSample = await generateSampleEditablePdfFile();
    expect(editableSample.name).toBe('pdfolir-sample-editable.pdf');
    expect(editableSample.size).toBeGreaterThan(200);

    const piiSample = await generateSamplePiiTestPdfFile();
    expect(piiSample.name).toBe('pdfolir-sample-pii-audit.pdf');
    expect(piiSample.size).toBeGreaterThan(200);

    const { file: signedSample, expectedSha256 } = await generateSampleSignedPdfFile();
    expect(signedSample.name).toBe('pdfolir-sample-signed.pdf');
    expect(expectedSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('detects visual ink line blocks and snaps clicked words on scanned canvas pixels cleanly', () => {
    const W = 240;
    const H = 160;
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i += 1) {
      rgba[i * 4] = 255;
      rgba[i * 4 + 1] = 255;
      rgba[i * 4 + 2] = 255;
      rgba[i * 4 + 3] = 255;
    }

    // Paint dark printed-text stripes inside y=[50..64], x=[40..150] (checkered ink glyphs, not solid bar)
    for (let y = 50; y <= 64; y += 1) {
      for (let x = 40; x <= 150; x += 1) {
        if ((x - 40) % 18 < 12 && ((x + y) % 3 !== 0 || y % 4 === 0)) {
          const idx = (y * W + x) * 4;
          rgba[idx] = 17;
          rgba[idx + 1] = 24;
          rgba[idx + 2] = 39;
        }
      }
    }
    // Paint a full-height 1px vertical page frame rule at x=8 that must be ignored cleanly
    for (let y = 4; y < H - 4; y += 1) {
      const idx = (y * W + 8) * 4;
      rgba[idx] = 20;
      rgba[idx + 1] = 20;
      rgba[idx + 2] = 20;
    }

    const fakeCanvas = {
      width: W,
      height: H,
      getContext: () => ({
        getImageData: (sx: number, sy: number, sw: number, sh: number) => {
          const slice = new Uint8ClampedArray(sw * sh * 4);
          for (let yy = 0; yy < sh; yy += 1) {
            for (let xx = 0; xx < sw; xx += 1) {
              const srcX = Math.max(0, Math.min(W - 1, sx + xx));
              const srcY = Math.max(0, Math.min(H - 1, sy + yy));
              const sIdx = (srcY * W + srcX) * 4;
              const dIdx = (yy * sw + xx) * 4;
              slice[dIdx] = rgba[sIdx] ?? 255;
              slice[dIdx + 1] = rgba[sIdx + 1] ?? 255;
              slice[dIdx + 2] = rgba[sIdx + 2] ?? 255;
              slice[dIdx + 3] = rgba[sIdx + 3] ?? 255;
            }
          }
          return { data: slice };
        },
      }),
    } as unknown as HTMLCanvasElement;

    const visualBlocks = pdfTextExtractor.detectVisualTextBlocksFromCanvas({
      canvas: fakeCanvas,
      pageIndex: 0,
      renderScale: 1.5,
    });
    expect(visualBlocks.length).toBeGreaterThanOrEqual(1);
    expect(visualBlocks[0]?.source).toBe('visual');
    expect(visualBlocks[0]?.bgColor.toLowerCase()).toBe('#ffffff');

    // Click right on the ink word -> snaps tightly around that word; click on blank margin -> null
    const snapped = pdfTextExtractor.snapCanvasWordAtPoint({
      canvas: fakeCanvas,
      relX: 80 / W,
      relY: 57 / H,
      renderScale: 1.5,
    });
    expect(snapped).not.toBeNull();
    expect(snapped?.bgColor.toLowerCase()).toBe('#ffffff');
    expect(snapped?.coverWidth).toBeGreaterThan(0.03);
    expect(snapped?.coverWidth).toBeLessThan(0.18);

    // Caret index tracks where inside a line the user clicked
    const startCaret = pdfTextExtractor.computeClickCaretIndex({
      text: 'Security solutions 2024',
      relClickXInBox: 0.05,
      boxWidthPx: 220,
      fontSizePx: 14,
      fontFamily: 'helvetica',
      isBold: false,
      isItalic: false,
    });
    const endCaret = pdfTextExtractor.computeClickCaretIndex({
      text: 'Security solutions 2024',
      relClickXInBox: 0.85,
      boxWidthPx: 220,
      fontSizePx: 14,
      fontFamily: 'helvetica',
      isBold: false,
      isItalic: false,
    });
    expect(startCaret).toBeLessThan(4);
    expect(endCaret).toBeGreaterThan(16);

    const blankMarginClick = pdfTextExtractor.snapCanvasWordAtPoint({
      canvas: fakeCanvas,
      relX: 200 / W,
      relY: 130 / H,
      renderScale: 1.5,
    });
    expect(blankMarginClick).toBeNull();

    const ocrBlocks = pdfTextExtractor.buildOcrTextBlocksFromServerLines({
      lines: [
        {
          text: 'APRIL - 2024',
          x: 40 / W,
          y: 50 / H,
          width: 110 / W,
          height: 16 / H,
          baseline_y: 62 / H,
        },
      ],
      pageIndex: 0,
      basePageHeightPt: 842,
      renderedCanvas: fakeCanvas,
    });
    expect(ocrBlocks[0]?.source).toBe('ocr');
    expect(ocrBlocks[0]?.originalText).toBe('APRIL - 2024');
  });
});
