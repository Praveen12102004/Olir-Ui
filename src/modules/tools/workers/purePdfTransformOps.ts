import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  browserMergePdfs,
  browserSplitPdf,
  parseBrowserPageRanges,
} from '@/modules/studio/engines/browserPdfEngine';
import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';

function parseHexRgbColor(hex: string) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '8B', 16) / 255;
  const g = parseInt(clean.slice(2, 4) || '5C', 16) / 255;
  const b = parseInt(clean.slice(4, 6) || 'F6', 16) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0.55,
    Number.isFinite(g) ? g : 0.36,
    Number.isFinite(b) ? b : 0.96,
  );
}

export type PurePdfWorkerRequest =
  | {
      type: 'merge';
      inputs: Uint8Array[];
      outputName: string;
    }
  | {
      type: 'split';
      input: Uint8Array;
      mode: 'individual' | 'ranges';
      rangeSpecs?: string[];
      prefix: string;
    }
  | {
      type: 'watermark';
      input: Uint8Array;
      filename: string;
      text: string;
      fontSize: number;
      opacity: number;
      colorHex: string;
      angleDegrees: number;
      position: 'diagonal-center' | 'top-header' | 'bottom-footer';
    }
  | {
      type: 'page-numbers';
      input: Uint8Array;
      filename: string;
      position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';
      format: 'number' | 'of' | 'page-of';
      startNumber: number;
      fontSize: number;
      colorHex: string;
      skipFirstPage: boolean;
    }
  | {
      type: 'crop';
      input: Uint8Array;
      filename: string;
      topPct: number;
      rightPct: number;
      bottomPct: number;
      leftPct: number;
      pageRange?: string;
    };

export async function executePurePdfWorkerOp(
  req: PurePdfWorkerRequest,
): Promise<BrowserGeneratedArtifact[]> {
  if (req.type === 'merge') {
    return [await browserMergePdfs(req.inputs, req.outputName)];
  }
  if (req.type === 'split') {
    return await browserSplitPdf(req.input, {
      mode: req.mode,
      ...(req.rangeSpecs ? { ranges: req.rangeSpecs } : {}),
      outputPrefix: req.prefix,
    });
  }
  if (req.type === 'watermark') {
    const doc = await PDFDocument.load(req.input);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const color = parseHexRgbColor(req.colorHex);
    const text = req.text.trim();
    const pages = doc.getPages();

    for (const page of pages) {
      const { width, height } = page.getSize();
      const tw = font.widthOfTextAtSize(text, req.fontSize);

      if (req.position === 'top-header') {
        page.drawText(text, {
          x: Math.max(16, (width - tw) / 2),
          y: Math.max(20, height - req.fontSize - 18),
          size: req.fontSize,
          font,
          color,
          opacity: req.opacity,
        });
      } else if (req.position === 'bottom-footer') {
        page.drawText(text, {
          x: Math.max(16, (width - tw) / 2),
          y: 22,
          size: req.fontSize,
          font,
          color,
          opacity: req.opacity,
        });
      } else {
        page.drawText(text, {
          x: Math.max(20, width / 2 - tw * 0.35),
          y: Math.max(30, height / 2 - req.fontSize * 0.25),
          size: req.fontSize,
          font,
          color,
          opacity: req.opacity,
          rotate: degrees(req.angleDegrees),
        });
      }
    }

    const outBytes = await doc.save({ useObjectStreams: true });
    return [
      {
        filename: `${req.filename.replace(/\.pdf$/i, '')}_watermarked.pdf`,
        mimeType: 'application/pdf',
        bytes: outBytes,
        pageCount: pages.length,
      },
    ];
  }
  if (req.type === 'page-numbers') {
    const doc = await PDFDocument.load(req.input);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const color = parseHexRgbColor(req.colorHex);
    const pages = doc.getPages();
    const total = pages.length;

    pages.forEach((page, idx) => {
      if (req.skipFirstPage && idx === 0) {
        return;
      }
      const num = req.startNumber + idx;
      const totalShown = req.startNumber + total - 1;
      const label =
        req.format === 'number'
          ? String(num)
          : req.format === 'of'
            ? `${String(num)} / ${String(totalShown)}`
            : `Page ${String(num)} of ${String(totalShown)}`;

      const { width, height } = page.getSize();
      const tw = font.widthOfTextAtSize(label, req.fontSize);
      const margin = 28;
      const y = req.position.startsWith('top') ? height - req.fontSize - 18 : 20;
      const x = req.position.endsWith('center')
        ? Math.max(12, (width - tw) / 2)
        : req.position.endsWith('right')
          ? Math.max(12, width - tw - margin)
          : margin;

      page.drawText(label, { x, y, size: req.fontSize, font, color });
    });

    const outBytes = await doc.save({ useObjectStreams: true });
    return [
      {
        filename: `${req.filename.replace(/\.pdf$/i, '')}_numbered.pdf`,
        mimeType: 'application/pdf',
        bytes: outBytes,
        pageCount: total,
      },
    ];
  }

  // 'crop'
  const doc = await PDFDocument.load(req.input);
  const pages = doc.getPages();
  const total = pages.length;
  const targetPages =
    req.pageRange && req.pageRange.trim()
      ? new Set(parseBrowserPageRanges([req.pageRange.trim()], total)[0] ?? [])
      : null;

  pages.forEach((page, idx) => {
    if (targetPages && !targetPages.has(idx + 1)) {
      return;
    }
    const { width, height } = page.getSize();
    const cropX = (req.leftPct / 100) * width;
    const cropY = (req.bottomPct / 100) * height;
    const cropW = Math.max(20, width * (1 - (req.leftPct + req.rightPct) / 100));
    const cropH = Math.max(20, height * (1 - (req.topPct + req.bottomPct) / 100));
    page.setCropBox(cropX, cropY, cropW, cropH);
    page.setMediaBox(cropX, cropY, cropW, cropH);
  });

  const outBytes = await doc.save({ useObjectStreams: true });
  return [
    {
      filename: `${req.filename.replace(/\.pdf$/i, '')}_cropped.pdf`,
      mimeType: 'application/pdf',
      bytes: outBytes,
      pageCount: total,
    },
  ];
}
