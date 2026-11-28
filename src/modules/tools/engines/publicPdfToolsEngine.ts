import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { readBlobUint8Array } from '@/modules/documents';
import {
  browserDeletePages,
  browserExtractPages,
  browserReorderPages,
  browserRotatePages,
  parseBrowserPageRanges,
} from '@/modules/studio/engines/browserPdfEngine';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '@/modules/studio/engines/pdfJsRenderer';
import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';
import { runPurePdfOffThread } from '../workers/workerClient';

export interface ToolProgressHooks {
  onProgress?: (pct: number, statusText: string) => void;
  signal?: AbortSignal;
}

export interface GeneratedToolResult {
  artifacts: BrowserGeneratedArtifact[];
  summary: string;
  originalBytes?: number;
  outputBytes?: number;
  inspectionReport?: Record<string, unknown>;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error('Operation cancelled by user.');
  }
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, 0);
  });
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    const entry = CRC32_TABLE[(crc ^ byte) & 0xff] ?? 0;
    crc = entry ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pure TypeScript ZIP (STORE method) archive builder so multi-file Split / PDF-to-JPG
 * exports download cleanly in browser with zero external ZIP dependencies.
 */
export function buildStoredZipArchive(
  entries: Array<{ filename: string; bytes: Uint8Array }>,
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.filename);
    const data = entry.bytes;
    const crc = computeCrc32(data);

    // Local file header (30 bytes + nameLen)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression 0 = STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    // Central directory header (46 bytes + nameLen)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, data);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const part of centralParts) {
    centralSize += part.length;
  }

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + endRecord.length;
  const archive = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  archive.set(endRecord, cursor);
  return archive;
}

function canvasToBytes(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number,
): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode canvas image.'));
          return;
        }
        readBlobUint8Array(blob)
          .then(resolve)
          .catch((err: unknown) => {
            reject(err instanceof Error ? err : new Error('Failed reading image buffer.'));
          });
      },
      mime,
      quality,
    );
  });
}

export async function runMergeTool(
  files: File[],
  outputName: string,
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  hooks?.onProgress?.(15, `Reading ${String(files.length)} PDF files...`);
  const byteArrays: Uint8Array[] = [];
  for (let i = 0; i < files.length; i += 1) {
    throwIfAborted(hooks?.signal);
    const f = files[i];
    if (!f) continue;
    byteArrays.push(await readBlobUint8Array(f));
    hooks?.onProgress?.(
      15 + Math.round(((i + 1) / Math.max(1, files.length)) * 45),
      `Loaded file ${String(i + 1)} of ${String(files.length)}...`,
    );
    await yieldToUi();
  }
  hooks?.onProgress?.(75, 'Combining pages in Web Worker...');
  const [artifact] = await runPurePdfOffThread(
    { type: 'merge', inputs: byteArrays, outputName },
    hooks?.signal,
  );
  if (!artifact) {
    throw new Error('Web Worker returned no merged PDF artifact.');
  }
  hooks?.onProgress?.(100, 'Complete!');
  const totalIn = files.reduce((acc, f) => acc + f.size, 0);
  return {
    artifacts: [artifact],
    summary: `Merged ${String(files.length)} PDFs into ${String(artifact.pageCount)} pages.`,
    originalBytes: totalIn,
    outputBytes: artifact.bytes.byteLength,
  };
}

export async function runSplitTool(
  params: {
    file: File;
    mode: 'individual' | 'ranges';
    rangesText: string;
    prefix: string;
  },
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  hooks?.onProgress?.(15, 'Reading PDF structure...');
  const inputBytes = await readBlobUint8Array(params.file);
  throwIfAborted(hooks?.signal);
  hooks?.onProgress?.(55, 'Splitting PDF pages in Web Worker...');
  const rangeSpecs =
    params.mode === 'ranges'
      ? params.rangesText
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
  const parts = await runPurePdfOffThread(
    {
      type: 'split',
      input: inputBytes,
      mode: params.mode,
      ...(rangeSpecs ? { rangeSpecs } : {}),
      prefix: params.prefix,
    },
    hooks?.signal,
  );
  hooks?.onProgress?.(85, 'Packaging outputs...');

  if (parts.length > 1) {
    const zipBytes = buildStoredZipArchive(
      parts.map((p) => ({ filename: p.filename, bytes: p.bytes })),
    );
    const zipArtifact: BrowserGeneratedArtifact = {
      filename: `${params.prefix || 'split'}_bundle.zip`,
      mimeType: 'application/zip',
      bytes: zipBytes,
      pageCount: parts.reduce((acc, p) => acc + p.pageCount, 0),
    };
    hooks?.onProgress?.(100, 'Complete!');
    return {
      artifacts: [zipArtifact, ...parts],
      summary: `Split into ${String(parts.length)} separate PDF files (+ bundled ZIP archive).`,
      originalBytes: params.file.size,
      outputBytes: zipBytes.byteLength,
    };
  }

  hooks?.onProgress?.(100, 'Complete!');
  return {
    artifacts: parts,
    summary: `Split into ${String(parts.length)} output PDF.`,
    originalBytes: params.file.size,
    outputBytes: parts[0]?.bytes.byteLength,
  };
}

export async function runRotateTool(params: {
  file: File;
  degreesDelta: number;
  pageRange?: string;
  outputFilename?: string;
}): Promise<GeneratedToolResult> {
  const inputBytes = await readBlobUint8Array(params.file);
  const doc = await PDFDocument.load(inputBytes);
  const total = doc.getPageCount();

  if (params.pageRange && params.pageRange.trim()) {
    const groups = parseBrowserPageRanges([params.pageRange.trim()], total);
    const targetPages = groups[0] ?? [];
    const rotMap: Record<number, number> = {};
    for (const p of targetPages) {
      rotMap[p] = params.degreesDelta;
    }
    const artifact = await browserRotatePages(inputBytes, {
      pageRotations: rotMap,
      outputFilename: params.outputFilename ?? 'rotated.pdf',
    });
    return {
      artifacts: [artifact],
      summary: `Rotated ${String(targetPages.length)} selected page(s) by ${String(params.degreesDelta)}°.`,
      originalBytes: params.file.size,
      outputBytes: artifact.bytes.byteLength,
    };
  }

  const artifact = await browserRotatePages(inputBytes, {
    rotateAllDegrees: params.degreesDelta,
    outputFilename: params.outputFilename ?? 'rotated.pdf',
  });
  return {
    artifacts: [artifact],
    summary: `Rotated all ${String(total)} pages by ${String(params.degreesDelta)}°.`,
    originalBytes: params.file.size,
    outputBytes: artifact.bytes.byteLength,
  };
}

export async function runOrganizeActionsTool(params: {
  file: File;
  pageOrder: number[];
  rotations: Record<number, number>;
  deletedPages: number[];
  extractOnlyPages?: number[];
  outputFilename?: string;
}): Promise<GeneratedToolResult> {
  const inputBytes = await readBlobUint8Array(params.file);
  let currentBytes: Uint8Array = inputBytes;

  if (params.extractOnlyPages && params.extractOnlyPages.length > 0) {
    const extracted = await browserExtractPages(
      currentBytes,
      params.extractOnlyPages,
      params.outputFilename ?? 'extracted.pdf',
    );
    return {
      artifacts: [extracted],
      summary: `Extracted ${String(extracted.pageCount)} selected page(s).`,
      originalBytes: params.file.size,
      outputBytes: extracted.bytes.byteLength,
    };
  }

  // Apply rotations first (matching original 1-based page numbers)
  if (Object.keys(params.rotations).length > 0) {
    const rotated = await browserRotatePages(currentBytes, {
      pageRotations: params.rotations,
      outputFilename: 'step1.pdf',
    });
    currentBytes = rotated.bytes;
  }

  // Filter deleted pages out of the desired order
  const deleteSet = new Set(params.deletedPages);
  const keptOrder = params.pageOrder.filter((p) => !deleteSet.has(p));
  if (keptOrder.length === 0) {
    throw new Error('Cannot delete all pages from the document.');
  }

  const reordered = await browserReorderPages(
    currentBytes,
    params.pageOrder,
    params.outputFilename ?? 'organized.pdf',
  );
  currentBytes = reordered.bytes;

  if (deleteSet.size > 0) {
    const mappedToDelete: number[] = [];
    params.pageOrder.forEach((origPage, idx) => {
      if (deleteSet.has(origPage)) {
        mappedToDelete.push(idx + 1);
      }
    });
    const afterDelete = await browserDeletePages(
      currentBytes,
      mappedToDelete,
      params.outputFilename ?? 'organized.pdf',
    );
    currentBytes = afterDelete.bytes;
  }

  const doc = await PDFDocument.load(currentBytes);
  return {
    artifacts: [
      {
        filename: params.outputFilename ?? 'organized.pdf',
        mimeType: 'application/pdf',
        bytes: currentBytes,
        pageCount: doc.getPageCount(),
      },
    ],
    summary: `Organized document (${String(doc.getPageCount())} pages).`,
    originalBytes: params.file.size,
    outputBytes: currentBytes.byteLength,
  };
}

export async function runPdfToImagesTool(
  params: {
    file: File;
    format: 'jpeg' | 'png';
    scale: number;
    pageRange?: string;
  },
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  hooks?.onProgress?.(5, 'Reading PDF pages...');
  const inputBytes = await readBlobUint8Array(params.file);
  const pdfDoc = await loadPdfJsDocument(inputBytes);
  try {
    const total = pdfDoc.numPages;
    const targetPages =
      params.pageRange && params.pageRange.trim()
        ? (parseBrowserPageRanges([params.pageRange.trim()], total)[0] ?? [])
        : Array.from({ length: total }, (_, idx) => idx + 1);

    const mime = params.format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = params.format === 'png' ? 'png' : 'jpg';
    const imageArtifacts: BrowserGeneratedArtifact[] = [];
    const baseName = params.file.name.replace(/\.pdf$/i, '') || 'page';

    for (let i = 0; i < targetPages.length; i += 1) {
      throwIfAborted(hooks?.signal);
      const pageNumber = targetPages[i] ?? 1;
      const pct = 10 + Math.round(((i + 1) / Math.max(1, targetPages.length)) * 80);
      hooks?.onProgress?.(
        pct,
        `Rendering page ${String(pageNumber)} (${String(i + 1)} of ${String(targetPages.length)})...`,
      );
      const canvas = document.createElement('canvas');
      try {
        const task = await renderPdfPageToCanvas({
          pdfDoc,
          pageNumber,
          canvas,
          scale: params.scale,
        });
        await task.done;
        const imgBytes = await canvasToBytes(canvas, mime, 0.9);
        imageArtifacts.push({
          filename: `${baseName}_page_${String(pageNumber).padStart(3, '0')}.${ext}`,
          mimeType: mime,
          bytes: imgBytes,
          pageCount: 1,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
      await yieldToUi();
    }

    if (imageArtifacts.length > 1) {
      hooks?.onProgress?.(95, 'Packaging ZIP archive...');
      const zipBytes = buildStoredZipArchive(
        imageArtifacts.map((a) => ({ filename: a.filename, bytes: a.bytes })),
      );
      const zipArtifact: BrowserGeneratedArtifact = {
        filename: `${baseName}_images.zip`,
        mimeType: 'application/zip',
        bytes: zipBytes,
        pageCount: imageArtifacts.length,
      };
      hooks?.onProgress?.(100, 'Complete!');
      return {
        artifacts: [zipArtifact, ...imageArtifacts.slice(0, 6)],
        summary: `Converted ${String(imageArtifacts.length)} page(s) to ${ext.toUpperCase()} (+ ZIP archive).`,
        originalBytes: params.file.size,
        outputBytes: zipBytes.byteLength,
      };
    }

    hooks?.onProgress?.(100, 'Complete!');
    return {
      artifacts: imageArtifacts,
      summary: `Converted ${String(imageArtifacts.length)} page to ${ext.toUpperCase()}.`,
      originalBytes: params.file.size,
      outputBytes: imageArtifacts[0]?.bytes.byteLength,
    };
  } finally {
    await pdfDoc.destroy();
  }
}

export async function runImagesToPdfTool(params: {
  files: File[];
  pageSize: 'fit' | 'a4' | 'letter';
  orientation: 'auto' | 'portrait' | 'landscape';
  marginPt: number;
  outputFilename?: string;
}): Promise<GeneratedToolResult> {
  if (params.files.length === 0) {
    throw new Error('Select at least one image file (JPG, PNG, or WebP).');
  }

  const outDoc = await PDFDocument.create();
  for (const file of params.files) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => {
          resolve(el);
        };
        el.onerror = () => {
          reject(new Error(`Unable to read image "${file.name}".`));
        };
        el.src = objectUrl;
      });

      const isJpeg =
        file.type === 'image/jpeg' ||
        file.name.toLowerCase().endsWith('.jpg') ||
        file.name.toLowerCase().endsWith('.jpeg');

      let embedded;
      if (isJpeg) {
        const bytes = await readBlobUint8Array(file);
        embedded = await outDoc.embedJpg(bytes);
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, imgEl.naturalWidth);
        canvas.height = Math.max(1, imgEl.naturalHeight);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.drawImage(imgEl, 0, 0);
        const pngBytes = await canvasToBytes(canvas, 'image/png', 1);
        embedded = await outDoc.embedPng(pngBytes);
      }

      const imgW = embedded.width;
      const imgH = embedded.height;

      let pageW = imgW + params.marginPt * 2;
      let pageH = imgH + params.marginPt * 2;

      if (params.pageSize !== 'fit') {
        const baseW = params.pageSize === 'a4' ? 595.28 : 612;
        const baseH = params.pageSize === 'a4' ? 841.89 : 792;
        const wantLandscape =
          params.orientation === 'landscape' || (params.orientation === 'auto' && imgW > imgH);
        pageW = wantLandscape ? baseH : baseW;
        pageH = wantLandscape ? baseW : baseH;
      }

      const availW = Math.max(20, pageW - params.marginPt * 2);
      const availH = Math.max(20, pageH - params.marginPt * 2);
      const scale = Math.min(availW / imgW, availH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      const page = outDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  const filename = (params.outputFilename ?? 'images_to_pdf.pdf').trim() || 'images_to_pdf.pdf';
  const totalIn = params.files.reduce((acc, f) => acc + f.size, 0);

  return {
    artifacts: [
      {
        filename: filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`,
        mimeType: 'application/pdf',
        bytes: outBytes,
        pageCount: outDoc.getPageCount(),
      },
    ],
    summary: `Created a ${String(outDoc.getPageCount())}-page PDF from ${String(params.files.length)} image(s).`,
    originalBytes: totalIn,
    outputBytes: outBytes.byteLength,
  };
}

export async function runWatermarkTool(params: {
  file: File;
  text: string;
  fontSize: number;
  opacity: number;
  colorHex: string;
  angleDegrees: number;
  position: 'diagonal-center' | 'top-header' | 'bottom-footer';
}): Promise<GeneratedToolResult> {
  if (!params.text.trim()) {
    throw new Error('Enter watermark text first.');
  }
  const inputBytes = await readBlobUint8Array(params.file);
  const [artifact] = await runPurePdfOffThread({
    type: 'watermark',
    input: inputBytes,
    filename: params.file.name,
    text: params.text.trim(),
    fontSize: params.fontSize,
    opacity: params.opacity,
    colorHex: params.colorHex,
    angleDegrees: params.angleDegrees,
    position: params.position,
  });
  if (!artifact) {
    throw new Error('Watermark worker produced no PDF.');
  }
  return {
    artifacts: [artifact],
    summary: `Applied "${params.text.trim()}" watermark to ${String(artifact.pageCount)} page(s).`,
    originalBytes: params.file.size,
    outputBytes: artifact.bytes.byteLength,
  };
}

export async function runPageNumbersTool(params: {
  file: File;
  position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';
  format: 'number' | 'of' | 'page-of';
  startNumber: number;
  fontSize: number;
  colorHex: string;
  skipFirstPage: boolean;
}): Promise<GeneratedToolResult> {
  const inputBytes = await readBlobUint8Array(params.file);
  const [artifact] = await runPurePdfOffThread({
    type: 'page-numbers',
    input: inputBytes,
    filename: params.file.name,
    position: params.position,
    format: params.format,
    startNumber: params.startNumber,
    fontSize: params.fontSize,
    colorHex: params.colorHex,
    skipFirstPage: params.skipFirstPage,
  });
  if (!artifact) {
    throw new Error('Page numbering worker produced no PDF.');
  }
  const stampedPages = params.skipFirstPage
    ? Math.max(0, artifact.pageCount - 1)
    : artifact.pageCount;
  return {
    artifacts: [artifact],
    summary: `Added page numbers to ${String(stampedPages)} page(s).`,
    originalBytes: params.file.size,
    outputBytes: artifact.bytes.byteLength,
  };
}

export async function runCropTool(params: {
  file: File;
  topPct: number;
  rightPct: number;
  bottomPct: number;
  leftPct: number;
  pageRange?: string;
}): Promise<GeneratedToolResult> {
  if (params.leftPct + params.rightPct >= 90 || params.topPct + params.bottomPct >= 90) {
    throw new Error('Crop margins cannot exceed 90% of page width or height.');
  }
  const inputBytes = await readBlobUint8Array(params.file);
  const [artifact] = await runPurePdfOffThread({
    type: 'crop',
    input: inputBytes,
    filename: params.file.name,
    topPct: params.topPct,
    rightPct: params.rightPct,
    bottomPct: params.bottomPct,
    leftPct: params.leftPct,
    ...(params.pageRange?.trim() ? { pageRange: params.pageRange.trim() } : {}),
  });
  if (!artifact) {
    throw new Error('Crop worker produced no PDF.');
  }
  return {
    artifacts: [artifact],
    summary: `Cropped ${String(artifact.pageCount)} page(s).`,
    originalBytes: params.file.size,
    outputBytes: artifact.bytes.byteLength,
  };
}

async function recompressJpegBytes(
  rawJpeg: Uint8Array,
  maxDimension: number,
  quality: number,
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const safeCopy = new Uint8Array(rawJpeg.byteLength);
  safeCopy.set(rawJpeg);
  const blobUrl = URL.createObjectURL(new Blob([safeCopy.buffer], { type: 'image/jpeg' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => {
        resolve(el);
      };
      el.onerror = () => {
        reject(new Error('Image decode skipped'));
      };
      el.src = blobUrl;
    });

    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    if (natW < 80 || natH < 80) {
      return null;
    }

    const scale = Math.min(1, maxDimension / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outBytes = await canvasToBytes(canvas, 'image/jpeg', quality);
      if (outBytes.byteLength >= rawJpeg.byteLength * 0.92) {
        return null;
      }
      return { bytes: outBytes, width: targetW, height: targetH };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function runCompressTool(
  params: {
    file: File;
    level: 'lossless' | 'balanced' | 'strong';
  },
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  hooks?.onProgress?.(5, 'Reading PDF structure...');
  const inputBytes = await readBlobUint8Array(params.file);
  throwIfAborted(hooks?.signal);
  const baseName = params.file.name.replace(/\.pdf$/i, '') || 'document';

  // Pass 1: Fast lossless structure rebuild + embedded RGB JPEG image compression
  hooks?.onProgress?.(12, 'Inspecting embedded streams & images...');
  const srcDoc = await PDFDocument.load(inputBytes);
  const totalPages = srcDoc.getPageCount();

  if (params.level !== 'lossless' && typeof document !== 'undefined') {
    const indirectObjects = srcDoc.context.enumerateIndirectObjects();
    const candidates: Array<{
      ref: (typeof indirectObjects)[number][0];
      stream: PDFRawStream;
    }> = [];

    for (const [ref, obj] of indirectObjects) {
      if (!(obj instanceof PDFRawStream)) continue;
      const dict = obj.dict;
      if (
        dict.get(PDFName.of('Subtype')) === PDFName.of('Image') &&
        dict.get(PDFName.of('Filter')) === PDFName.of('DCTDecode') &&
        dict.get(PDFName.of('ColorSpace')) === PDFName.of('DeviceRGB') &&
        !dict.has(PDFName.of('SMask')) &&
        !dict.has(PDFName.of('Mask')) &&
        !dict.has(PDFName.of('Decode')) &&
        obj.contents.byteLength > 20_000
      ) {
        candidates.push({ ref, stream: obj });
      }
    }

    const maxDim = params.level === 'balanced' ? 1280 : 860;
    const jpegQuality = params.level === 'balanced' ? 0.64 : 0.42;

    for (let idx = 0; idx < candidates.length; idx += 1) {
      throwIfAborted(hooks?.signal);
      const item = candidates[idx];
      if (!item) continue;
      const pct = 15 + Math.round(((idx + 1) / Math.max(1, candidates.length)) * 45);
      hooks?.onProgress?.(
        pct,
        `Optimizing embedded image ${String(idx + 1)} of ${String(candidates.length)}...`,
      );
      const compressedImg = await recompressJpegBytes(item.stream.contents, maxDim, jpegQuality);
      if (compressedImg) {
        const nextDict = item.stream.dict.clone(srcDoc.context);
        nextDict.set(PDFName.of('Width'), PDFNumber.of(compressedImg.width));
        nextDict.set(PDFName.of('Height'), PDFNumber.of(compressedImg.height));
        nextDict.set(PDFName.of('Length'), PDFNumber.of(compressedImg.bytes.byteLength));
        srcDoc.context.assign(item.ref, PDFRawStream.of(nextDict, compressedImg.bytes));
      }
      await yieldToUi();
    }
  }

  hooks?.onProgress?.(65, 'Rebuilding compressed PDF object streams...');
  await yieldToUi();
  const rebuiltDoc = await PDFDocument.create();
  const copied = await rebuiltDoc.copyPages(srcDoc, srcDoc.getPageIndices());
  for (const page of copied) {
    rebuiltDoc.addPage(page);
  }
  const pass1Bytes = await rebuiltDoc.save({ useObjectStreams: true });

  const pass1SavedPct = Math.round(
    ((inputBytes.byteLength - pass1Bytes.byteLength) / Math.max(1, inputBytes.byteLength)) * 100,
  );

  // If lossless OR Pass 1 already compressed noticeably OR large text PDF (>60 pages) where
  // rasterizing every page would destroy selectable text & exceed safe memory, return best copy cleanly
  if (params.level === 'lossless' || pass1SavedPct >= 5 || totalPages > 60) {
    const finalBytes = pass1Bytes.byteLength <= inputBytes.byteLength ? pass1Bytes : inputBytes;
    const savedPct = Math.max(
      0,
      Math.round(
        ((inputBytes.byteLength - finalBytes.byteLength) / Math.max(1, inputBytes.byteLength)) *
          100,
      ),
    );
    hooks?.onProgress?.(100, 'Complete!');
    return {
      artifacts: [
        {
          filename: `${baseName}_compressed.pdf`,
          mimeType: 'application/pdf',
          bytes: finalBytes,
          pageCount: totalPages,
        },
      ],
      summary:
        savedPct > 0
          ? `Compressed (${params.level}) — reduced size by ${String(savedPct)}% while keeping vector text sharp.`
          : params.level === 'lossless'
            ? 'PDF is already structurally compact in lossless mode; try Balanced or Strong optimization for image-heavy scans.'
            : `PDF streams already compact across ${String(totalPages)} pages; preserved optimal copy without blurry rasterization.`,
      originalBytes: inputBytes.byteLength,
      outputBytes: finalBytes.byteLength,
    };
  }

  // Pass 2: Raster scan resampling (for image/Flate-heavy <= 60 page PDFs where Pass 1 < 5%)
  const pdfDoc = await loadPdfJsDocument(inputBytes);
  try {
    const scale = params.level === 'balanced' ? 1.2 : 0.95;
    const jpegQuality = params.level === 'balanced' ? 0.68 : 0.44;
    const out = await PDFDocument.create();

    for (let p = 1; p <= pdfDoc.numPages; p += 1) {
      throwIfAborted(hooks?.signal);
      const pct = 68 + Math.round((p / Math.max(1, pdfDoc.numPages)) * 28);
      hooks?.onProgress?.(pct, `Optimizing page ${String(p)} of ${String(pdfDoc.numPages)}...`);
      const pdfPage = await pdfDoc.getPage(p);
      const origVp = pdfPage.getViewport({ scale: 1 });
      const canvas = document.createElement('canvas');
      try {
        const task = await renderPdfPageToCanvas({
          pdfDoc,
          pageNumber: p,
          canvas,
          scale,
        });
        await task.done;

        const jpgBytes = await canvasToBytes(canvas, 'image/jpeg', jpegQuality);
        const embeddedJpg = await out.embedJpg(jpgBytes);
        const outPage = out.addPage([origVp.width, origVp.height]);
        outPage.drawImage(embeddedJpg, {
          x: 0,
          y: 0,
          width: origVp.width,
          height: origVp.height,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        pdfPage.cleanup();
      }
      await yieldToUi();
    }

    hooks?.onProgress?.(98, 'Saving optimized PDF...');
    const pass2Bytes = await out.save({ useObjectStreams: true });
    const candidates = [inputBytes, pass1Bytes, pass2Bytes];
    const finalBytes = candidates.reduce((best, cur) =>
      cur.byteLength < best.byteLength ? cur : best,
    );
    const savedPct = Math.max(
      0,
      Math.round(
        ((inputBytes.byteLength - finalBytes.byteLength) / Math.max(1, inputBytes.byteLength)) *
          100,
      ),
    );
    hooks?.onProgress?.(100, 'Complete!');

    return {
      artifacts: [
        {
          filename: `${baseName}_compressed.pdf`,
          mimeType: 'application/pdf',
          bytes: finalBytes,
          pageCount: pdfDoc.numPages,
        },
      ],
      summary:
        savedPct > 0
          ? `Compressed (${params.level}) — reduced size by ${String(savedPct)}%.`
          : 'This file is already smaller than raster recompression; preserved smallest copy.',
      originalBytes: inputBytes.byteLength,
      outputBytes: finalBytes.byteLength,
    };
  } finally {
    await pdfDoc.destroy();
  }
}

export async function runPdfToTextOrMarkdownTool(
  params: {
    file: File;
    format: 'txt' | 'md';
  },
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  hooks?.onProgress?.(10, 'Opening PDF text stream...');
  const inputBytes = await readBlobUint8Array(params.file);
  const pdfDoc = await loadPdfJsDocument(inputBytes);
  try {
    const sections: string[] = [];
    for (let p = 1; p <= pdfDoc.numPages; p += 1) {
      throwIfAborted(hooks?.signal);
      hooks?.onProgress?.(
        10 + Math.round((p / Math.max(1, pdfDoc.numPages)) * 85),
        `Extracting text from page ${String(p)} of ${String(pdfDoc.numPages)}...`,
      );
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const rawTx = item.transform as number[];
        const y = rawTx[5] ?? 0;
        const fontHeight = Math.abs(rawTx[3] ?? 12);
        if (lastY !== null && Math.abs(lastY - y) > Math.max(4, fontHeight * 0.45)) {
          if (currentLine.trim()) {
            const text = currentLine.trim();
            lines.push(params.format === 'md' && fontHeight >= 16 ? `## ${text}` : text);
          }
          currentLine = item.str;
        } else {
          currentLine +=
            (currentLine && !currentLine.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') +
            item.str;
        }
        lastY = y;
      }
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }

      const header =
        params.format === 'md' ? `# Page ${String(p)}\n` : `=== Page ${String(p)} ===\n`;
      sections.push(
        `${header}${lines.join('\n') || '(No embedded text detected on this page — scanned PDFs will support OCR in an upcoming milestone.)'}`,
      );
      await yieldToUi();
    }

    hooks?.onProgress?.(98, 'Packaging text output...');
    const combined = sections.join('\n\n');
    const outBytes = new TextEncoder().encode(combined);
    const ext = params.format === 'md' ? 'md' : 'txt';
    const baseName = params.file.name.replace(/\.pdf$/i, '') || 'document';
    hooks?.onProgress?.(100, 'Complete!');

    return {
      artifacts: [
        {
          filename: `${baseName}.${ext}`,
          mimeType:
            params.format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
          bytes: outBytes,
          pageCount: pdfDoc.numPages,
        },
      ],
      summary: `Extracted text from ${String(pdfDoc.numPages)} page(s) to .${ext.toUpperCase()}.`,
      originalBytes: params.file.size,
      outputBytes: outBytes.byteLength,
    };
  } finally {
    await pdfDoc.destroy();
  }
}
