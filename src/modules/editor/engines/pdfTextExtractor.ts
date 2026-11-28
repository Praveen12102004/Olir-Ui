import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { EditorFontFamily, ExtractedTextBlock } from '../types/editor';

interface RawRun {
  text: string;
  xPx: number;
  yBaselinePx: number;
  heightPx: number;
  widthPx: number;
  fontSizePt: number;
  fontFamily: EditorFontFamily;
  isBold: boolean;
  isItalic: boolean;
}

function classifyFontMeta(
  rawFontName: string,
  styles: Record<string, { fontFamily?: string }>,
): { fontFamily: EditorFontFamily; isBold: boolean; isItalic: boolean } {
  const styleEntry = styles[rawFontName];
  const combined = `${rawFontName} ${styleEntry?.fontFamily ?? ''}`.toLowerCase();
  const isBold =
    combined.includes('bold') || combined.includes('black') || combined.includes('heavy');
  const isItalic = combined.includes('italic') || combined.includes('oblique');
  let fontFamily: EditorFontFamily = 'helvetica';
  if (combined.includes('courier') || combined.includes('mono') || combined.includes('consol')) {
    fontFamily = 'courier';
  } else if (
    combined.includes('times') ||
    combined.includes('serif') ||
    combined.includes('garamond')
  ) {
    fontFamily = 'times';
  }
  return { fontFamily, isBold, isItalic };
}

function toHexByte(v: number): string {
  return Math.max(0, Math.min(255, Math.round(v)))
    .toString(16)
    .padStart(2, '0');
}

function sampleCanvasBackgroundColor(
  canvas: HTMLCanvasElement,
  leftRatio: number,
  topRatio: number,
): string {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx || canvas.width < 2 || canvas.height < 2) {
      return '#FFFFFF';
    }
    const px = Math.max(1, Math.min(canvas.width - 2, Math.floor(leftRatio * canvas.width) - 2));
    const py = Math.max(1, Math.min(canvas.height - 2, Math.floor(topRatio * canvas.height) + 2));
    const pixel = ctx.getImageData(px, py, 1, 1).data;
    const r = pixel[0] ?? 255;
    const g = pixel[1] ?? 255;
    const b = pixel[2] ?? 255;
    const a = pixel[3] ?? 255;
    if (a < 200) {
      return '#FFFFFF';
    }
    return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
  } catch {
    return '#FFFFFF';
  }
}

/**
 * Extracts normalized, baseline-grouped editable text lines from a PDF.js page
 * so users can click and edit/delete existing PDF text similarly to a word processor.
 */
export async function extractEditableTextBlocks(params: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageIndex: number;
  renderScale: number;
  renderedCanvas?: HTMLCanvasElement | null;
}): Promise<ExtractedTextBlock[]> {
  const { pdfDoc, pageIndex, renderScale, renderedCanvas } = params;
  const page = await pdfDoc.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale: renderScale });
  const textContent = await page.getTextContent();
  const stylesRecord = textContent.styles as Record<string, { fontFamily?: string }>;

  const runs: RawRun[] = [];
  for (const item of textContent.items) {
    if (!('str' in item) || !item.str.trim()) {
      continue;
    }
    const rawTransform = item.transform as number[];
    const tx = pdfjsLib.Util.transform(viewport.transform, rawTransform) as number[];
    const fontHeightPx = Math.max(8, Math.hypot(tx[2] ?? 0, tx[3] ?? 0));
    const xPx = tx[4] ?? 0;
    const yBaselinePx = tx[5] ?? 0;
    const estRunWidth =
      item.width > 0
        ? item.width * renderScale
        : Math.max(12, item.str.length * fontHeightPx * 0.52);
    const widthPx = Math.max(8, estRunWidth);
    const fontMeta = classifyFontMeta(item.fontName, stylesRecord);

    runs.push({
      text: item.str,
      xPx,
      yBaselinePx,
      heightPx: fontHeightPx,
      widthPx,
      fontSizePt: Math.max(6, Math.round((fontHeightPx / renderScale) * 10) / 10),
      ...fontMeta,
    });
  }

  // Group runs sharing roughly the same baseline and near-adjacent horizontal positions
  runs.sort((a, b) => {
    if (Math.abs(a.yBaselinePx - b.yBaselinePx) <= Math.max(a.heightPx, b.heightPx) * 0.45) {
      return a.xPx - b.xPx;
    }
    return a.yBaselinePx - b.yBaselinePx;
  });

  const groupedLines: RawRun[][] = [];
  for (const run of runs) {
    const prevGroup = groupedLines[groupedLines.length - 1];
    const prevLast = prevGroup?.[prevGroup.length - 1];
    if (
      prevGroup &&
      prevLast &&
      Math.abs(prevLast.yBaselinePx - run.yBaselinePx) <=
        Math.max(prevLast.heightPx, run.heightPx) * 0.45 &&
      run.xPx - (prevLast.xPx + prevLast.widthPx) < Math.max(16, run.heightPx * 1.15) &&
      run.xPx >= prevLast.xPx - 4
    ) {
      prevGroup.push(run);
    } else {
      groupedLines.push([run]);
    }
  }

  const vpWidth = Math.max(1, viewport.width);
  const vpHeight = Math.max(1, viewport.height);

  return groupedLines.map((group, idx): ExtractedTextBlock => {
    const first = group[0];
    if (!first) {
      throw new Error('Unexpected empty text group.');
    }
    let minX = first.xPx;
    let maxX = first.xPx + first.widthPx;
    let maxHeight = first.heightPx;
    let totalBaseline = 0;

    let combinedText = '';
    for (let i = 0; i < group.length; i += 1) {
      const part = group[i];
      if (!part) {
        continue;
      }
      minX = Math.min(minX, part.xPx);
      maxX = Math.max(maxX, part.xPx + part.widthPx);
      maxHeight = Math.max(maxHeight, part.heightPx);
      totalBaseline += part.yBaselinePx;

      if (i > 0) {
        const prev = group[i - 1];
        const gap = prev ? part.xPx - (prev.xPx + prev.widthPx) : 0;
        if (
          gap > part.heightPx * 0.18 &&
          !combinedText.endsWith(' ') &&
          !part.text.startsWith(' ')
        ) {
          combinedText += ' ';
        }
      }
      combinedText += part.text;
    }

    const avgBaseline = totalBaseline / group.length;
    const topPx = Math.max(0, avgBaseline - maxHeight * 0.92);
    const boxHeightPx = maxHeight * 1.18;

    const normX = Math.max(0, Math.min(0.98, minX / vpWidth));
    const normY = Math.max(0, Math.min(0.98, topPx / vpHeight));
    const normW = Math.max(0.02, Math.min(1 - normX, (maxX - minX) / vpWidth));
    const normH = Math.max(0.015, Math.min(1 - normY, boxHeightPx / vpHeight));
    const normBaselineY = Math.max(0, Math.min(1, avgBaseline / vpHeight));

    const bgColor = renderedCanvas
      ? sampleCanvasBackgroundColor(renderedCanvas, normX, normY)
      : '#FFFFFF';

    return {
      id: `txtblk-${String(pageIndex)}-${String(idx)}`,
      pageIndex,
      x: normX,
      y: normY,
      width: normW,
      height: normH,
      baselineY: normBaselineY,
      fontSize: first.fontSizePt,
      fontFamily: first.fontFamily,
      isBold: first.isBold,
      isItalic: first.isItalic,
      originalText: combinedText,
      editedText: combinedText,
      color: '#111827',
      bgColor,
      isDeleted: false,
    };
  });
}
