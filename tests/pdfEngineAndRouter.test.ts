import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { validatePdfFileBeforeUpload } from '@/modules/documents';
import {
  browserDeletePages,
  browserExtractPages,
  browserMergePdfs,
  browserReorderPages,
  browserRotatePages,
  browserSplitPdf,
  decideClientProcessingRoute,
} from '@/modules/studio';

async function makeSamplePdfBytes(widths: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const w of widths) {
    doc.addPage([w, 600]);
  }
  return doc.save();
}

describe('Frontend PDF client validation, Hybrid Router, and pdf-lib engine', () => {
  it('validates %PDF- signature, extension, and size before upload', async () => {
    const emptyFile = new File([], 'empty.pdf', { type: 'application/pdf' });
    expect((await validatePdfFileBeforeUpload(emptyFile)).valid).toBe(false);

    const wrongExt = new File(['%PDF-1.7\nhello'], 'notes.txt', { type: 'text/plain' });
    expect((await validatePdfFileBeforeUpload(wrongExt)).valid).toBe(false);

    const spoofed = new File(['MZnotapdf'], 'fake.pdf', { type: 'application/pdf' });
    const spoofRes = await validatePdfFileBeforeUpload(spoofed);
    expect(spoofRes.valid).toBe(false);
    expect(spoofRes.error).toMatch(/%PDF-/);

    const realBytes = await makeSamplePdfBytes([300, 400]);
    const validFile = new File([new Uint8Array(realBytes)], 'valid.pdf', {
      type: 'application/pdf',
    });
    expect(await validatePdfFileBeforeUpload(validFile)).toEqual({ valid: true, error: null });
  });

  it('routes lightweight operations to browser and heavy/encrypted jobs to cloud worker', () => {
    const light = decideClientProcessingRoute({
      operation: 'rotate_pages',
      totalBytes: 2 * 1024 * 1024,
      pageCount: 12,
      fileCount: 1,
    });
    expect(light.selectedEngine).toBe('browser');
    expect(light.browserEligible).toBe(true);

    const oversized = decideClientProcessingRoute({
      operation: 'merge_pdfs',
      totalBytes: 30 * 1024 * 1024,
      pageCount: 12,
      fileCount: 2,
    });
    expect(oversized.selectedEngine).toBe('cloud');
    expect(oversized.browserEligible).toBe(false);

    const encrypted = decideClientProcessingRoute({
      operation: 'delete_pages',
      totalBytes: 500_000,
      pageCount: 5,
      isEncrypted: true,
    });
    expect(encrypted.selectedEngine).toBe('cloud');

    const plannedCloud = decideClientProcessingRoute({
      operation: 'ocr_pdf',
      totalBytes: 500_000,
      pageCount: 2,
    });
    expect(plannedCloud.selectedEngine).toBe('cloud');
    expect(plannedCloud.browserEligible).toBe(false);
  });

  it('executes real delete, reorder, rotate, extract, merge, and split via pdf-lib', async () => {
    const pdf4 = await makeSamplePdfBytes([200, 300, 400, 500]);

    const delArt = await browserDeletePages(pdf4, [2]);
    const delLoaded = await PDFDocument.load(delArt.bytes);
    expect(delLoaded.getPageCount()).toBe(3);
    expect(delLoaded.getPages().map((p) => p.getWidth())).toEqual([200, 400, 500]);

    await expect(browserDeletePages(pdf4, [1, 2, 3, 4])).rejects.toThrow(
      /cannot delete every page/i,
    );

    const reordArt = await browserReorderPages(pdf4, [4, 2, 1, 3]);
    const reordLoaded = await PDFDocument.load(reordArt.bytes);
    expect(reordLoaded.getPages().map((p) => p.getWidth())).toEqual([500, 300, 200, 400]);

    const rotArt = await browserRotatePages(pdf4, { pageRotations: { 1: 90, 3: 180 } });
    const rotLoaded = await PDFDocument.load(rotArt.bytes);
    expect(rotLoaded.getPages().map((p) => p.getRotation().angle)).toEqual([90, 0, 180, 0]);

    const extArt = await browserExtractPages(pdf4, [3, 1]);
    const extLoaded = await PDFDocument.load(extArt.bytes);
    expect(extLoaded.getPages().map((p) => p.getWidth())).toEqual([400, 200]);

    const pdf2 = await makeSamplePdfBytes([600, 700]);
    const mergedArt = await browserMergePdfs([pdf4, pdf2]);
    expect(mergedArt.pageCount).toBe(6);

    const splitParts = await browserSplitPdf(pdf4, {
      mode: 'ranges',
      ranges: ['1-2', '3,4'],
    });
    expect(splitParts).toHaveLength(2);
    expect(splitParts[0]?.pageCount).toBe(2);
    expect(splitParts[1]?.pageCount).toBe(2);
  });
});
