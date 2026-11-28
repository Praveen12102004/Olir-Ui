import { PDFDocument, degrees } from 'pdf-lib';
import type { BrowserGeneratedArtifact } from '../types/processing';

function normalizeFilename(name: string | undefined, fallback: string): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned) {
    return fallback;
  }
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

export function parseBrowserPageRanges(specs: string[], totalPages: number): number[][] {
  if (specs.length === 0) {
    throw new Error('Provide at least one page range (for example 1-2, 3).');
  }
  const groups: number[][] = [];
  for (const rawSpec of specs) {
    const trimmed = rawSpec.trim();
    if (!trimmed) {
      throw new Error('Empty page range entry is not allowed.');
    }
    const group: number[] = [];
    for (const partRaw of trimmed.split(',')) {
      const part = partRaw.trim();
      if (!part) {
        throw new Error(`Invalid range syntax in "${rawSpec}".`);
      }
      if (part.includes('-')) {
        const [startStr, endStr, extra] = part.split('-');
        if (
          extra !== undefined ||
          !startStr ||
          !endStr ||
          !/^\d+$/.test(startStr) ||
          !/^\d+$/.test(endStr)
        ) {
          throw new Error(`Invalid range "${part}". Use integer spans such as 1-3.`);
        }
        const start = Number(startStr);
        const end = Number(endStr);
        if (start < 1 || end > totalPages || start > end) {
          throw new Error(`Range "${part}" is outside valid bounds 1..${String(totalPages)}.`);
        }
        for (let p = start; p <= end; p += 1) {
          group.push(p);
        }
      } else {
        if (!/^\d+$/.test(part)) {
          throw new Error(`Invalid page number "${part}".`);
        }
        const page = Number(part);
        if (page < 1 || page > totalPages) {
          throw new Error(`Page ${String(page)} is outside bounds 1..${String(totalPages)}.`);
        }
        group.push(page);
      }
    }
    if (group.length === 0) {
      throw new Error('Range selected zero pages.');
    }
    groups.push(group);
  }
  return groups;
}

export async function browserDeletePages(
  inputBytes: Uint8Array,
  pagesToDelete: number[],
  outputFilename = 'edited.pdf',
): Promise<BrowserGeneratedArtifact> {
  const src = await PDFDocument.load(inputBytes);
  const total = src.getPageCount();
  const deleteSet = new Set(pagesToDelete);
  if (deleteSet.size === 0) {
    throw new Error('Select at least one page to delete.');
  }
  const keptIndices: number[] = [];
  for (let i = 1; i <= total; i += 1) {
    if (!deleteSet.has(i)) {
      keptIndices.push(i - 1);
    }
  }
  if (keptIndices.length === 0) {
    throw new Error('Cannot delete every page in the document.');
  }

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keptIndices);
  for (const page of copied) {
    out.addPage(page);
  }
  const bytes = await out.save();
  return {
    filename: normalizeFilename(outputFilename, 'edited.pdf'),
    mimeType: 'application/pdf',
    bytes,
    pageCount: out.getPageCount(),
  };
}

export async function browserReorderPages(
  inputBytes: Uint8Array,
  pageOrder: number[],
  outputFilename = 'reordered.pdf',
): Promise<BrowserGeneratedArtifact> {
  const src = await PDFDocument.load(inputBytes);
  const total = src.getPageCount();
  const unique = new Set(pageOrder);
  if (pageOrder.length !== total || unique.size !== total) {
    throw new Error(`Page order must include every page 1..${String(total)} once.`);
  }
  const indices = pageOrder.map((page) => {
    if (page < 1 || page > total) {
      throw new Error(`Page ${String(page)} is outside 1..${String(total)}.`);
    }
    return page - 1;
  });

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  for (const page of copied) {
    out.addPage(page);
  }
  const bytes = await out.save();
  return {
    filename: normalizeFilename(outputFilename, 'reordered.pdf'),
    mimeType: 'application/pdf',
    bytes,
    pageCount: out.getPageCount(),
  };
}

export async function browserRotatePages(
  inputBytes: Uint8Array,
  options: {
    pageRotations?: Record<number, number>;
    rotateAllDegrees?: number;
    outputFilename?: string;
  },
): Promise<BrowserGeneratedArtifact> {
  const doc = await PDFDocument.load(inputBytes);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    const perPage = options.pageRotations?.[pageNum];
    const delta = perPage ?? options.rotateAllDegrees ?? 0;
    if (delta !== 0) {
      const current = page.getRotation().angle;
      const nextAngle = (((current + delta) % 360) + 360) % 360;
      page.setRotation(degrees(nextAngle));
    }
  });

  const bytes = await doc.save();
  return {
    filename: normalizeFilename(options.outputFilename, 'rotated.pdf'),
    mimeType: 'application/pdf',
    bytes,
    pageCount: total,
  };
}

export async function browserExtractPages(
  inputBytes: Uint8Array,
  pagesToExtract: number[],
  outputFilename = 'extracted.pdf',
): Promise<BrowserGeneratedArtifact> {
  if (pagesToExtract.length === 0) {
    throw new Error('Select at least one page to extract.');
  }
  const src = await PDFDocument.load(inputBytes);
  const total = src.getPageCount();
  const indices = pagesToExtract.map((page) => {
    if (page < 1 || page > total) {
      throw new Error(`Page ${String(page)} is outside 1..${String(total)}.`);
    }
    return page - 1;
  });

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  for (const page of copied) {
    out.addPage(page);
  }
  const bytes = await out.save();
  return {
    filename: normalizeFilename(outputFilename, 'extracted.pdf'),
    mimeType: 'application/pdf',
    bytes,
    pageCount: out.getPageCount(),
  };
}

export async function browserMergePdfs(
  inputs: Uint8Array[],
  outputFilename = 'merged.pdf',
): Promise<BrowserGeneratedArtifact> {
  if (inputs.length < 2) {
    throw new Error('Select at least 2 PDF files to merge.');
  }
  const out = await PDFDocument.create();
  for (const bytes of inputs) {
    const src = await PDFDocument.load(bytes);
    const copied = await out.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      out.addPage(page);
    }
  }
  const mergedBytes = await out.save();
  return {
    filename: normalizeFilename(outputFilename, 'merged.pdf'),
    mimeType: 'application/pdf',
    bytes: mergedBytes,
    pageCount: out.getPageCount(),
  };
}

export async function browserSplitPdf(
  inputBytes: Uint8Array,
  options: {
    mode: 'individual' | 'ranges';
    ranges?: string[];
    outputPrefix?: string;
  },
): Promise<BrowserGeneratedArtifact[]> {
  const src = await PDFDocument.load(inputBytes);
  const total = src.getPageCount();
  const prefix = (options.outputPrefix ?? 'split').trim() || 'split';

  const groups: number[][] =
    options.mode === 'individual'
      ? Array.from({ length: total }, (_, idx) => [idx + 1])
      : parseBrowserPageRanges(options.ranges ?? [], total);

  const outputs: BrowserGeneratedArtifact[] = [];
  for (let idx = 0; idx < groups.length; idx += 1) {
    const group = groups[idx];
    if (!group) {
      continue;
    }
    const partDoc = await PDFDocument.create();
    const copied = await partDoc.copyPages(
      src,
      group.map((p) => p - 1),
    );
    for (const page of copied) {
      partDoc.addPage(page);
    }
    const bytes = await partDoc.save();
    outputs.push({
      filename: `${prefix}_part_${String(idx + 1).padStart(3, '0')}.pdf`,
      mimeType: 'application/pdf',
      bytes,
      pageCount: partDoc.getPageCount(),
    });
  }
  return outputs;
}
