import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportEditedPdf } from '@/modules/editor/engines/pdfEditorExporter';
import { useEditorState } from '@/modules/editor/hooks/useEditorState';
import type { ExtractedTextBlock } from '@/modules/editor/types/editor';
import { HomePage } from '@/modules/home';
import { PageOrganizerPanel } from '@/modules/studio/components/PageOrganizerPanel';
import { ToolWorkflowShell } from '@/modules/tools/components/ToolWorkflowShell';
import {
  buildStoredZipArchive,
  runCompressTool,
  runCropTool,
  runOrganizeActionsTool,
  runPageNumbersTool,
  runWatermarkTool,
} from '@/modules/tools/engines/publicPdfToolsEngine';
import { AdSlot } from '@/shared/components/common';

async function createSamplePdfWithText(pageCount = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Sample PDFOLIR page ${String(i + 1)}`, {
      x: 50,
      y: 780,
      size: 16,
      font,
    });
  }
  return doc.save();
}

describe('PDFOLIR Editor, Public Tools, Organizer Bugfixes, and Homepage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('supports undo/redo across both Word-style PDF text edits and added annotations', () => {
    const { result } = renderHook(() => useEditorState());

    const block: ExtractedTextBlock = {
      id: 'txtblk-0-0',
      pageIndex: 0,
      x: 0.1,
      y: 0.1,
      width: 0.3,
      height: 0.03,
      baselineY: 0.12,
      fontSize: 14,
      fontFamily: 'helvetica',
      isBold: false,
      isItalic: false,
      originalText: 'Draft Title',
      editedText: 'Draft Title',
      color: '#111827',
      bgColor: '#FFFFFF',
      isDeleted: false,
    };

    act(() => {
      result.current.registerPageTextBlocks(0, [block]);
      result.current.updateTextBlock(0, 'txtblk-0-0', { editedText: 'Final Approved Title' });
    });
    expect(result.current.textBlocksByPage[0]?.[0]?.editedText).toBe('Final Approved Title');

    act(() => {
      result.current.addAnnotation({
        id: 'ann-1',
        type: 'text',
        x: 0.2,
        y: 0.4,
        text: 'Added Note',
        fontSize: 16,
        fontFamily: 'helvetica',
        color: '#8B5CF6',
        fontWeight: 'bold',
        fontStyle: 'normal',
        pageIndex: 0,
      });
    });
    expect(result.current.annotations).toHaveLength(1);

    // Undo annotation
    act(() => {
      result.current.undo();
    });
    expect(result.current.annotations).toHaveLength(0);
    expect(result.current.textBlocksByPage[0]?.[0]?.editedText).toBe('Final Approved Title');

    // Undo Word-style text edit
    act(() => {
      result.current.undo();
    });
    expect(result.current.textBlocksByPage[0]?.[0]?.editedText).toBe('Draft Title');

    // Redo Word-style text edit + annotation
    act(() => {
      result.current.redo();
      result.current.redo();
    });
    expect(result.current.textBlocksByPage[0]?.[0]?.editedText).toBe('Final Approved Title');
    expect(result.current.annotations).toHaveLength(1);

    // Restore original text cleanly
    act(() => {
      result.current.restoreTextBlock(0, 'txtblk-0-0');
    });
    expect(result.current.textBlocksByPage[0]?.[0]?.editedText).toBe('Draft Title');
    expect(result.current.textBlocksByPage[0]?.[0]?.isDeleted).toBe(false);

    // Visual placeholder blocks on page 1 get cleanly upgraded by incoming OCR blocks if untouched,
    // while edited blocks stay untouched
    act(() => {
      result.current.registerPageTextBlocks(1, [
        {
          id: 'vis-1-0',
          pageIndex: 1,
          x: 0.1,
          y: 0.2,
          width: 0.3,
          height: 0.03,
          baselineY: 0.224,
          fontSize: 14,
          fontFamily: 'helvetica',
          isBold: false,
          isItalic: false,
          originalText: '',
          editedText: '',
          color: '#111827',
          bgColor: '#FFFFFF',
          isDeleted: false,
          source: 'visual',
        },
      ]);
    });
    expect(result.current.textBlocksByPage[1]?.[0]?.source).toBe('visual');

    act(() => {
      result.current.registerPageTextBlocks(1, [
        {
          id: 'ocr-1-0',
          pageIndex: 1,
          x: 0.1,
          y: 0.2,
          width: 0.3,
          height: 0.03,
          baselineY: 0.224,
          fontSize: 14,
          fontFamily: 'helvetica',
          isBold: false,
          isItalic: false,
          originalText: 'APRIL - 2024',
          editedText: 'APRIL - 2024',
          color: '#111827',
          bgColor: '#FFFFFF',
          isDeleted: false,
          source: 'ocr',
        },
      ]);
    });
    expect(result.current.textBlocksByPage[1]?.[0]?.source).toBe('ocr');
    expect(result.current.textBlocksByPage[1]?.[0]?.originalText).toBe('APRIL - 2024');
  });

  it('exports edited PDF with Word-style text edits, shapes, stamps, watermark, and page numbers', async () => {
    const originalBytes = await createSamplePdfWithText(2);
    const outBytes = await exportEditedPdf({
      originalPdfBytes: originalBytes,
      annotations: [
        {
          id: 'txt-1',
          type: 'text',
          x: 0.15,
          y: 0.25,
          text: 'Verified Signature Note',
          fontSize: 14,
          fontFamily: 'times',
          color: '#111827',
          fontWeight: 'bold',
          fontStyle: 'italic',
          bgColor: '#FFFFFF',
          coverWidth: 0.25,
          coverHeight: 0.04,
          pageIndex: 0,
        },
        {
          id: 'mask-1',
          type: 'rectangle',
          x: 0.5,
          y: 0.4,
          width: 0.2,
          height: 0.03,
          color: '#FFFFFF',
          fillColor: '#FFFFFF',
          opacity: 1,
          strokeWidth: 0,
          pageIndex: 0,
        },
        {
          id: 'drw-1',
          type: 'draw',
          points: [
            { x: 0.1, y: 0.5 },
            { x: 0.2, y: 0.55 },
          ],
          color: '#8B5CF6',
          width: 2,
          pageIndex: 0,
        },
        {
          id: 'stmp-1',
          type: 'stamp',
          stampType: 'approved',
          x: 0.6,
          y: 0.2,
          pageIndex: 1,
        },
      ],
      textBlocksByPage: {
        0: [
          {
            id: 'blk-0',
            pageIndex: 0,
            x: 0.08,
            y: 0.06,
            width: 0.35,
            height: 0.03,
            baselineY: 0.075,
            fontSize: 16,
            fontFamily: 'helvetica',
            isBold: true,
            isItalic: false,
            originalText: 'Sample PDFOLIR page 1',
            editedText: 'Edited Invoice #2026',
            color: '#111827',
            bgColor: '#FFFFFF',
            isDeleted: false,
          },
        ],
      },
      watermark: {
        enabled: true,
        text: 'PDFOLIR FREE',
        opacity: 0.2,
        fontSize: 40,
        color: '#8B5CF6',
        angleDegrees: 35,
      },
      pageNumbers: {
        enabled: true,
        format: 'page-of',
        position: 'bottom-center',
        fontSize: 11,
        color: '#111827',
      },
    });

    const loaded = await PDFDocument.load(outBytes);
    expect(loaded.getPageCount()).toBe(2);
    expect(outBytes.byteLength).toBeGreaterThan(originalBytes.byteLength);
  });

  it('executes public watermark, page numbers, crop, lossless compress, organize, and ZIP builder', async () => {
    const bytes = await createSamplePdfWithText(3);
    const copyBytes = new Uint8Array(bytes.byteLength);
    copyBytes.set(bytes);
    const pdfFile = new File([copyBytes.buffer], 'sample.pdf', { type: 'application/pdf' });

    const wmRes = await runWatermarkTool({
      file: pdfFile,
      text: 'DRAFT',
      fontSize: 36,
      opacity: 0.25,
      colorHex: '#8B5CF6',
      angleDegrees: 35,
      position: 'diagonal-center',
    });
    expect(wmRes.artifacts[0]?.pageCount).toBe(3);

    const pnRes = await runPageNumbersTool({
      file: pdfFile,
      position: 'bottom-center',
      format: 'page-of',
      startNumber: 1,
      fontSize: 11,
      colorHex: '#111827',
      skipFirstPage: true,
    });
    expect(pnRes.summary).toContain('2 page(s)');

    const cropRes = await runCropTool({
      file: pdfFile,
      topPct: 10,
      rightPct: 5,
      bottomPct: 10,
      leftPct: 5,
    });
    const firstCropped = cropRes.artifacts[0];
    expect(firstCropped).toBeDefined();
    if (firstCropped) {
      const croppedDoc = await PDFDocument.load(firstCropped.bytes);
      expect(croppedDoc.getPages()[0]?.getCropBox().width).toBeCloseTo(595 * 0.9, 1);
    }

    const compressProgressEvents: number[] = [];
    const compressRes = await runCompressTool(
      { file: pdfFile, level: 'lossless' },
      {
        onProgress: (pct) => {
          compressProgressEvents.push(pct);
        },
      },
    );
    expect(compressRes.artifacts[0]?.pageCount).toBe(3);
    expect(compressProgressEvents).toContain(100);

    const cancelController = new AbortController();
    cancelController.abort();
    await expect(
      runCompressTool({ file: pdfFile, level: 'lossless' }, { signal: cancelController.signal }),
    ).rejects.toThrow(/cancelled/i);

    const orgRes = await runOrganizeActionsTool({
      file: pdfFile,
      pageOrder: [3, 1, 2],
      rotations: { 1: 90 },
      deletedPages: [2],
    });
    const orgFirst = orgRes.artifacts[0];
    expect(orgFirst).toBeDefined();
    if (orgFirst) {
      const orgDoc = await PDFDocument.load(orgFirst.bytes);
      expect(orgDoc.getPageCount()).toBe(2);
    }

    const zipBytes = buildStoredZipArchive([
      { filename: 'a.txt', bytes: new TextEncoder().encode('hello') },
      { filename: 'b.txt', bytes: new TextEncoder().encode('world') },
    ]);
    // Local file header signature PK\x03\x04 + end record signature PK\x05\x06
    expect(zipBytes[0]).toBe(0x50);
    expect(zipBytes[1]).toBe(0x4b);
  });

  it('sets loading spinner ONLY on the clicked organizer button when Delete Selected is triggered', async () => {
    const deferred: { resolve: ((value: Response) => void) | null } = { resolve: null };
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/pdf/organize/delete-pages')) {
        return new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        });
      }
      // Thumbnails & preview fetches
      return Promise.resolve(new Response(new Uint8Array(), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <PageOrganizerPanel
            organisationId="org-1"
            documents={[
              {
                id: 'doc-large',
                organisation_id: 'org-1',
                uploaded_by_user_id: 'usr-1',
                original_filename: 'large.pdf',
                title: 'Large Doc',
                mime_type: 'application/pdf',
                byte_size: 40_000_000, // forces cloud route so fetch waits deterministically
                sha256_checksum: 'b'.repeat(64),
                page_count: 80,
                status: 'ready',
                is_encrypted: false,
                has_javascript: false,
                has_embedded_files: false,
                warnings: [],
                created_at: '2026-11-25T00:00:00Z',
                updated_at: '2026-11-25T00:00:00Z',
              },
            ]}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Select page 1'));

    const deleteBtn = screen.getByRole('button', { name: /delete selected/i });
    const extractBtn = screen.getByRole('button', { name: /extract selected/i });
    const saveRotBtn = screen.getByRole('button', { name: /save rotations/i });
    const saveOrderBtn = screen.getByRole('button', { name: /save new order/i });

    await user.click(deleteBtn);

    await waitFor(() => {
      expect(deleteBtn).toHaveAttribute('aria-busy', 'true');
    });
    expect(extractBtn).not.toHaveAttribute('aria-busy', 'true');
    expect(saveRotBtn).not.toHaveAttribute('aria-busy', 'true');
    expect(saveOrderBtn).not.toHaveAttribute('aria-busy', 'true');

    // Cleanly resolve pending network request so test tears down cleanly
    deferred.resolve?.(
      new Response(
        JSON.stringify({
          id: 'job-1',
          organisation_id: 'org-1',
          user_id: 'usr-1',
          tool_key: 'delete_pages',
          execution_mode: 'cloud',
          status: 'completed',
          input_summary: {},
          parameters: {},
          output_summary: {},
          progress_pct: 100,
          created_at: '2026-11-25T00:00:00Z',
          updated_at: '2026-11-25T00:00:00Z',
          outputs: [
            {
              id: 'out-1',
              output_type: 'pdf',
              filename: 'organized.pdf',
              mime_type: 'application/pdf',
              byte_size: 1200,
              sha256_checksum: 'c'.repeat(64),
              page_count: 79,
              created_at: '2026-11-25T00:00:00Z',
            },
          ],
          errors: [],
          events: [],
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await waitFor(() => {
      expect(deleteBtn).not.toHaveAttribute('aria-busy', 'true');
      expect(screen.getByText(/download organized\.pdf/i)).toBeVisible();
    });
  });

  it('renders HomePage tool filters, privacy-isolated AdSlot stages, review composer, and 3-stage ToolWorkflowShell', async () => {
    const homeView = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /every tool you need to work with pdfs in one place/i }),
    ).toBeVisible();
    expect(screen.getByLabelText('Advertisement slot: starting')).toBeVisible();

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: /edit pdf/i }));
    expect(screen.getByRole('heading', { name: 'Watermark' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Merge PDF' })).toBeNull();

    // Submit an honest community feedback review
    await user.type(
      screen.getByLabelText(/your review/i),
      'Word-mode PDF editor worked cleanly on mobile!',
    );
    await user.click(screen.getByRole('button', { name: /submit review/i }));
    expect(screen.getByText('Word-mode PDF editor worked cleanly on mobile!')).toBeVisible();
    homeView.unmount();

    // Test 3-stage ToolWorkflowShell ad & download flow
    const bytes = await createSamplePdfWithText(1);
    const copyBytes = new Uint8Array(bytes.byteLength);
    copyBytes.set(bytes);
    const samplePdf = new File([copyBytes.buffer], 'demo.pdf', { type: 'application/pdf' });

    const { unmount } = render(
      <MemoryRouter>
        <ToolWorkflowShell
          title="Test Tool"
          description="Sample workflow test"
          primaryActionLabel="Run Test Tool"
          onRun={(files) =>
            runWatermarkTool({
              file: files[0] as File,
              text: 'FREE',
              fontSize: 32,
              opacity: 0.2,
              colorHex: '#8B5CF6',
              angleDegrees: 35,
              position: 'diagonal-center',
            })
          }
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /select pdf file/i })).toBeVisible();
    const input = screen.getByLabelText<HTMLInputElement>('Select PDF files');
    await user.upload(input, samplePdf);

    await waitFor(() => {
      expect(screen.getByLabelText('Advertisement slot: processing')).toBeVisible();
    });

    await user.click(screen.getByRole('button', { name: /run test tool/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Advertisement slot: download')).toBeVisible();
      expect(screen.getByRole('button', { name: /download demo_watermarked\.pdf/i })).toBeVisible();
    });
    unmount();

    // Test loading-mode progress percentage bar + processing AdSlot while async work runs
    const deferredRun: {
      resolve: ((val: Awaited<ReturnType<typeof runWatermarkTool>>) => void) | null;
    } = {
      resolve: null,
    };
    const loadingView = render(
      <MemoryRouter>
        <ToolWorkflowShell
          title="Compress PDF Test"
          description="Progress bar verification"
          primaryActionLabel="Compress Now"
          onRun={(_files, hooks) => {
            hooks.onProgress?.(42, 'Compressing page 2 of 5...');
            return new Promise((resolve) => {
              deferredRun.resolve = resolve;
            });
          }}
        />
      </MemoryRouter>,
    );
    await user.upload(screen.getByLabelText<HTMLInputElement>('Select PDF files'), samplePdf);
    await user.click(screen.getByRole('button', { name: /compress now/i }));

    await waitFor(() => {
      const bar = screen.getByRole('progressbar');
      expect(bar).toHaveAttribute('aria-valuenow', '42');
      expect(screen.getByText('42%')).toBeVisible();
      expect(screen.getByLabelText('Advertisement slot: processing')).toBeVisible();
    });

    const resolvedResult = await runWatermarkTool({
      file: samplePdf,
      text: 'DONE',
      fontSize: 28,
      opacity: 0.2,
      colorHex: '#8B5CF6',
      angleDegrees: 35,
      position: 'diagonal-center',
    });
    deferredRun.resolve?.(resolvedResult);

    await waitFor(() => {
      expect(screen.getByLabelText('Advertisement slot: download')).toBeVisible();
    });
    loadingView.unmount();

    // Standalone privacy isolation verification for AdSlot
    render(<AdSlot placement="download" />);
    expect(screen.getByText(/advertisement/i)).toBeVisible();
  }, 15000);
});
