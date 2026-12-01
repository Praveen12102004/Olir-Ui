import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { OcrPageWordLineDto } from '@/shared/services/publicApiService';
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

/**
 * Sample the paper background color around a bounding box by picking the lightest
 * opaque pixel among perimeter sample points so nearby text ink or table borders
 * never darken whiteout patches.
 */
export function sampleRegionBackgroundColor(
  canvas: HTMLCanvasElement | null | undefined,
  leftRatio: number,
  topRatio: number,
  widthRatio = 0.04,
  heightRatio = 0.02,
): string {
  try {
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || canvas.width < 2 || canvas.height < 2) {
      return '#FFFFFF';
    }
    const coords: Array<[number, number]> = [
      [leftRatio * canvas.width - 2, topRatio * canvas.height - 2],
      [(leftRatio + widthRatio) * canvas.width + 2, topRatio * canvas.height - 2],
      [leftRatio * canvas.width - 2, (topRatio + heightRatio) * canvas.height + 2],
      [(leftRatio + widthRatio) * canvas.width + 2, (topRatio + heightRatio) * canvas.height + 2],
      [leftRatio * canvas.width + 1, topRatio * canvas.height + 1],
    ];
    let bestLum = -1;
    let bestHex = '#FFFFFF';
    for (const [rawX, rawY] of coords) {
      const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(rawX)));
      const py = Math.max(0, Math.min(canvas.height - 1, Math.floor(rawY)));
      const pixel = ctx.getImageData(px, py, 1, 1).data;
      const r = pixel[0] ?? 255;
      const g = pixel[1] ?? 255;
      const b = pixel[2] ?? 255;
      const a = pixel[3] ?? 255;
      if (a < 200) continue;
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      if (lum > bestLum) {
        bestLum = lum;
        bestHex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
      }
    }
    return bestLum >= 0 ? bestHex : '#FFFFFF';
  } catch {
    return '#FFFFFF';
  }
}

function parseHexLuminance(hex: string): number {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return 255;
  const r = Number.parseInt(cleaned.slice(0, 2), 16) || 255;
  const g = Number.parseInt(cleaned.slice(2, 4), 16) || 255;
  const b = Number.parseInt(cleaned.slice(4, 6), 16) || 255;
  return r * 0.299 + g * 0.587 + b * 0.114;
}

/**
 * Sample the dominant ink foreground color inside a normalized bounding box,
 * ignoring paper background pixels so blue headings or dark printed text stay matched.
 */
export function sampleRegionInkColor(
  canvas: HTMLCanvasElement | null | undefined,
  leftRatio: number,
  topRatio: number,
  widthRatio: number,
  heightRatio: number,
  bgColorHex?: string,
): string {
  try {
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || canvas.width < 2 || canvas.height < 2) {
      return '#111827';
    }
    const bgLum = parseHexLuminance(
      bgColorHex ??
        sampleRegionBackgroundColor(canvas, leftRatio, topRatio, widthRatio, heightRatio),
    );
    const x0 = Math.max(0, Math.floor(leftRatio * canvas.width));
    const y0 = Math.max(0, Math.floor(topRatio * canvas.height));
    const x1 = Math.min(canvas.width, Math.ceil((leftRatio + widthRatio) * canvas.width));
    const y1 = Math.min(canvas.height, Math.ceil((topRatio + heightRatio) * canvas.height));
    const sw = Math.max(1, x1 - x0);
    const sh = Math.max(1, y1 - y0);
    const data = ctx.getImageData(x0, y0, sw, sh).data;

    let bestDiff = 40;
    let bestHex = '#111827';
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;
    const step = Math.max(1, Math.floor((sw * sh) / 600));
    for (let i = 0; i < sw * sh; i += step) {
      const idx = i * 4;
      const a = data[idx + 3] ?? 0;
      if (a < 180) continue;
      const r = data[idx] ?? 0;
      const g = data[idx + 1] ?? 0;
      const b = data[idx + 2] ?? 0;
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const diff = Math.abs(lum - bgLum);
      if (diff >= 55) {
        sumR += r;
        sumG += g;
        sumB += b;
        count += 1;
        if (diff > bestDiff) {
          bestDiff = diff;
          bestHex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
        }
      }
    }
    if (count > 0) {
      const avgR = Math.round(sumR / count);
      const avgG = Math.round(sumG / count);
      const avgB = Math.round(sumB / count);
      // Avoid near-mid gray blending on thin anti-aliased strokes: prefer rich crisp color
      if (Math.abs(avgR - avgG) > 25 || Math.abs(avgG - avgB) > 25) {
        return `#${toHexByte(avgR)}${toHexByte(avgG)}${toHexByte(avgB)}`;
      }
      return bestHex;
    }
    return '#111827';
  } catch {
    return '#111827';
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

    const bgColor = sampleRegionBackgroundColor(renderedCanvas, normX, normY, normW, normH);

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
      source: 'native',
    };
  });
}

function estimatePagePaperLuminance(data: Uint8ClampedArray, w: number, h: number): number {
  const samples: number[] = [];
  const stepX = Math.max(8, Math.floor(w / 24));
  const stepY = Math.max(8, Math.floor(h / 24));
  for (let y = 4; y < h - 4; y += stepY) {
    for (let x = 4; x < w - 4; x += stepX) {
      const idx = (y * w + x) * 4;
      if ((data[idx + 3] ?? 255) < 180) continue;
      const r = data[idx] ?? 255;
      const g = data[idx + 1] ?? 255;
      const b = data[idx + 2] ?? 255;
      samples.push(r * 0.299 + g * 0.587 + b * 0.114);
    }
  }
  if (samples.length === 0) return 255;
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length * 0.8)] ?? 255;
}

/**
 * Pure client-side pixel line/phrase detector for scanned, rasterized, or font-outlined
 * PDFs that contain zero native PDF text objects. Filters out frame borders & giant graphics.
 */
export function detectVisualTextBlocksFromCanvas(params: {
  canvas: HTMLCanvasElement | null | undefined;
  pageIndex: number;
  renderScale: number;
}): ExtractedTextBlock[] {
  const { canvas, pageIndex, renderScale } = params;
  try {
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || canvas.width < 40 || canvas.height < 40) {
      return [];
    }
    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    const bgLum = estimatePagePaperLuminance(data, w, h);

    // Build column ink histogram to ignore continuous page/table vertical border lines cleanly
    const colTotalInk = new Int32Array(w);
    const inkMask = new Uint8Array(w * h);
    const rowInkCounts = new Int32Array(h);

    for (let y = 0; y < h; y += 1) {
      let rowHits = 0;
      const rowOffset = y * w;
      for (let x = 0; x < w; x += 1) {
        const idx = (rowOffset + x) * 4;
        const a = data[idx + 3] ?? 0;
        if (a < 180) continue;
        const lum =
          (data[idx] ?? 255) * 0.299 +
          (data[idx + 1] ?? 255) * 0.587 +
          (data[idx + 2] ?? 255) * 0.114;
        if (Math.abs(lum - bgLum) >= 42) {
          inkMask[rowOffset + x] = 1;
          colTotalInk[x] = (colTotalInk[x] ?? 0) + 1;
          rowHits += 1;
        }
      }
      rowInkCounts[y] = rowHits;
    }

    const borderColThreshold = Math.round(h * 0.45);
    const borderRowThreshold = Math.round(w * 0.68);
    const minBandH = Math.max(6, Math.round(renderScale * 4));
    const maxBandH = Math.max(Math.round(renderScale * 34), Math.round(h * 0.14));

    const isBorderCol = (x: number): boolean => (colTotalInk[x] ?? 0) > borderColThreshold;

    // Collect vertical text bands ignoring solid full-width horizontal frame lines
    const lineBands: Array<{ y0: number; y1: number }> = [];
    let activeY0 = -1;
    let lastInkY = -1;
    const maxRowGap = Math.max(1, Math.round(renderScale * 1.5));

    for (let y = 2; y < h - 2; y += 1) {
      let nonBorderHits = 0;
      const rowHits = rowInkCounts[y] ?? 0;
      if (rowHits >= 3 && rowHits < borderRowThreshold) {
        const rowOffset = y * w;
        for (let x = 2; x < w - 2; x += 1) {
          if (inkMask[rowOffset + x] === 1 && !isBorderCol(x)) {
            nonBorderHits += 1;
          }
        }
      }
      if (nonBorderHits >= 3) {
        if (activeY0 < 0) {
          activeY0 = y;
        }
        lastInkY = y;
      } else if (activeY0 >= 0 && y - lastInkY > maxRowGap) {
        const bandH = lastInkY - activeY0 + 1;
        if (bandH >= minBandH && bandH <= maxBandH) {
          lineBands.push({ y0: activeY0, y1: lastInkY });
        }
        activeY0 = -1;
      }
    }
    if (activeY0 >= 0) {
      const bandH = lastInkY - activeY0 + 1;
      if (bandH >= minBandH && bandH <= maxBandH) {
        lineBands.push({ y0: activeY0, y1: lastInkY });
      }
    }

    const blocks: ExtractedTextBlock[] = [];
    for (const band of lineBands) {
      const bandH = band.y1 - band.y0 + 1;
      const maxWordGap = Math.max(12, Math.round(bandH * 1.45));

      let segX0 = -1;
      let lastSegX = -1;
      let segInkCount = 0;

      const pushSegment = (x0: number, x1: number, inkPixels: number): void => {
        const segW = x1 - x0 + 1;
        if (segW < Math.max(12, Math.round(bandH * 0.7)) || segW > w * 0.92) return;
        const fillRatio = inkPixels / Math.max(1, segW * bandH);
        if (fillRatio < 0.025 || fillRatio > 0.85) return;

        const padX = Math.max(2, Math.round(renderScale * 2));
        const padY = Math.max(2, Math.round(renderScale * 1.5));
        const bx0 = Math.max(0, x0 - padX);
        const by0 = Math.max(0, band.y0 - padY);
        const bx1 = Math.min(w, x1 + padX + 1);
        const by1 = Math.min(h, band.y1 + padY + 1);

        const normX = bx0 / w;
        const normY = by0 / h;
        const normW = Math.max(0.02, Math.min(1 - normX, (bx1 - bx0) / w));
        const normH = Math.max(0.014, Math.min(1 - normY, (by1 - by0) / h));
        const bgColor = sampleRegionBackgroundColor(canvas, normX, normY, normW, normH);
        const inkColor = sampleRegionInkColor(canvas, normX, normY, normW, normH, bgColor);
        const estPt = Math.max(8, Math.min(46, Math.round((bandH / renderScale) * 0.88)));

        blocks.push({
          id: `txtblk-vis-${String(pageIndex)}-${String(blocks.length)}`,
          pageIndex,
          x: normX,
          y: normY,
          width: normW,
          height: normH,
          baselineY: Math.min(1, normY + normH * 0.8),
          fontSize: estPt,
          fontFamily: 'helvetica',
          isBold: fillRatio > 0.28 || estPt >= 16,
          isItalic: false,
          originalText: '',
          editedText: '',
          color: inkColor,
          bgColor,
          isDeleted: false,
          source: 'visual',
        });
      };

      for (let x = 2; x < w - 2; x += 1) {
        if (isBorderCol(x)) continue;
        let colHits = 0;
        for (let y = band.y0; y <= band.y1; y += 1) {
          if (inkMask[y * w + x] === 1) {
            colHits += 1;
          }
        }
        if (colHits > 0) {
          if (segX0 < 0) {
            segX0 = x;
            segInkCount = 0;
          }
          lastSegX = x;
          segInkCount += colHits;
        } else if (segX0 >= 0 && x - lastSegX > maxWordGap) {
          pushSegment(segX0, lastSegX, segInkCount);
          segX0 = -1;
          segInkCount = 0;
        }
      }
      if (segX0 >= 0) {
        pushSegment(segX0, lastSegX, segInkCount);
      }
      if (blocks.length >= 120) break;
    }

    return blocks;
  } catch {
    return [];
  }
}

export interface SnappedWordRegion {
  relX: number;
  relY: number;
  coverWidth: number;
  coverHeight: number;
  bgColor: string;
  inkColor: string;
  suggestedFontSize: number;
}

/**
 * When the user clicks directly on printed/scanned ink on a canvas without dragging a box,
 * snap outward to cover the local word/phrase glyphs cleanly so replacement whites it out
 * instead of floating un-masked transparent text on top. Returns null on empty white margin.
 */
export function snapCanvasWordAtPoint(params: {
  canvas: HTMLCanvasElement | null | undefined;
  relX: number;
  relY: number;
  renderScale: number;
}): SnappedWordRegion | null {
  const { canvas, relX, relY, renderScale } = params;
  try {
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || canvas.width < 20 || canvas.height < 20) {
      return null;
    }
    const w = canvas.width;
    const h = canvas.height;
    const cx = Math.max(0, Math.min(w - 1, Math.round(relX * w)));
    const cy = Math.max(0, Math.min(h - 1, Math.round(relY * h)));

    const data = ctx.getImageData(0, 0, w, h).data;
    const bgLum = estimatePagePaperLuminance(data, w, h);
    const isInkAt = (px: number, py: number): boolean => {
      if (px < 1 || px >= w - 1 || py < 1 || py >= h - 1) return false;
      const idx = (py * w + px) * 4;
      if ((data[idx + 3] ?? 0) < 180) return false;
      const lum =
        (data[idx] ?? 255) * 0.299 +
        (data[idx + 1] ?? 255) * 0.587 +
        (data[idx + 2] ?? 255) * 0.114;
      return Math.abs(lum - bgLum) >= 42;
    };

    // Confirm nearby ink within a tight click neighborhood; return null if user clicked blank space
    const searchRad = Math.max(7, Math.round(renderScale * 6));
    let seedY = -1;
    let minSeedDist = Number.POSITIVE_INFINITY;
    for (let dy = -searchRad; dy <= searchRad; dy += 1) {
      for (let dx = -searchRad; dx <= searchRad; dx += 1) {
        if (isInkAt(cx + dx, cy + dy)) {
          const dist = dx * dx + dy * dy;
          if (dist < minSeedDist) {
            minSeedDist = dist;
            seedY = cy + dy;
          }
        }
      }
    }
    if (seedY < 0) {
      return null;
    }

    // Expand vertically across text row band around seedY
    const maxBandHalf = Math.max(12, Math.round(h * 0.045));
    const maxRowGap = Math.max(2, Math.round(renderScale * 1.5));
    const bandWidthProbe = Math.max(36, Math.round(renderScale * 36));
    const probeX0 = Math.max(1, cx - bandWidthProbe);
    const probeX1 = Math.min(w - 2, cx + bandWidthProbe);

    const rowHasLocalInk = (py: number): boolean => {
      let hits = 0;
      for (let px = probeX0; px <= probeX1; px += 1) {
        if (isInkAt(px, py)) hits += 1;
      }
      return hits >= 2 && hits < w * 0.72;
    };

    let yTop = seedY;
    let gapUp = 0;
    while (yTop > 1 && seedY - yTop < maxBandHalf) {
      if (rowHasLocalInk(yTop - 1)) {
        yTop -= 1;
        gapUp = 0;
      } else if (gapUp < maxRowGap) {
        yTop -= 1;
        gapUp += 1;
      } else {
        break;
      }
    }
    yTop += gapUp;

    let yBot = seedY;
    let gapDown = 0;
    while (yBot < h - 2 && yBot - seedY < maxBandHalf) {
      if (rowHasLocalInk(yBot + 1)) {
        yBot += 1;
        gapDown = 0;
      } else if (gapDown < maxRowGap) {
        yBot += 1;
        gapDown += 1;
      } else {
        break;
      }
    }
    yBot -= gapDown;

    const bandH = Math.max(8, yBot - yTop + 1);
    const maxCharWordGap = Math.max(2, Math.round(bandH * 0.28));

    const colHasInk = (px: number): boolean => {
      if (px < 2 || px >= w - 2) return false;
      for (let py = yTop; py <= yBot; py += 1) {
        if (isInkAt(px, py)) return true;
      }
      return false;
    };

    let xLeft = cx;
    let gapL = 0;
    while (xLeft > 2 && cx - xLeft < w * 0.45) {
      if (colHasInk(xLeft - 1)) {
        xLeft -= 1;
        gapL = 0;
      } else if (gapL < maxCharWordGap) {
        xLeft -= 1;
        gapL += 1;
      } else {
        break;
      }
    }
    xLeft += gapL;

    let xRight = cx;
    let gapR = 0;
    while (xRight < w - 3 && xRight - cx < w * 0.45) {
      if (colHasInk(xRight + 1)) {
        xRight += 1;
        gapR = 0;
      } else if (gapR < maxCharWordGap) {
        xRight += 1;
        gapR += 1;
      } else {
        break;
      }
    }
    xRight -= gapR;

    const padX = Math.max(3, Math.round(renderScale * 2.5));
    const padY = Math.max(2, Math.round(renderScale * 2));
    const bx0 = Math.max(0, xLeft - padX);
    const by0 = Math.max(0, yTop - padY);
    const bx1 = Math.min(w, xRight + padX + 1);
    const by1 = Math.min(h, yBot + padY + 1);

    if (bx1 - bx0 < 8) return null;

    const normX = bx0 / w;
    const normY = by0 / h;
    const coverWidth = Math.max(0.025, Math.min(1 - normX, (bx1 - bx0) / w));
    const coverHeight = Math.max(0.016, Math.min(1 - normY, (by1 - by0) / h));
    const bgColor = sampleRegionBackgroundColor(canvas, normX, normY, coverWidth, coverHeight);
    const inkColor = sampleRegionInkColor(canvas, normX, normY, coverWidth, coverHeight, bgColor);
    const suggestedFontSize = Math.max(8, Math.min(48, Math.round((bandH / renderScale) * 0.88)));

    return {
      relX: normX,
      relY: normY,
      coverWidth,
      coverHeight,
      bgColor,
      inkColor,
      suggestedFontSize,
    };
  } catch {
    return null;
  }
}

export function buildOcrTextBlocksFromServerLines(params: {
  lines: OcrPageWordLineDto[];
  pageIndex: number;
  basePageHeightPt: number;
  renderedCanvas?: HTMLCanvasElement | null;
}): ExtractedTextBlock[] {
  const { lines, pageIndex, basePageHeightPt, renderedCanvas } = params;
  const pageH = Math.max(400, basePageHeightPt || 842);

  return lines.map((line, idx): ExtractedTextBlock => {
    const bgColor = sampleRegionBackgroundColor(
      renderedCanvas,
      line.x,
      line.y,
      line.width,
      line.height,
    );
    const inkColor = sampleRegionInkColor(
      renderedCanvas,
      line.x,
      line.y,
      line.width,
      line.height,
      bgColor,
    );
    const estPt = Math.max(7, Math.min(48, Math.round(line.height * pageH * 0.78)));

    return {
      id: `txtblk-ocr-${String(pageIndex)}-${String(idx)}`,
      pageIndex,
      x: line.x,
      y: line.y,
      width: line.width,
      height: line.height,
      baselineY: line.baseline_y,
      fontSize: estPt,
      fontFamily: 'helvetica',
      isBold: estPt >= 14,
      isItalic: false,
      originalText: line.text,
      editedText: line.text,
      color: inkColor,
      bgColor,
      isDeleted: false,
      source: 'ocr',
    };
  });
}

let measureCanvas: HTMLCanvasElement | null = null;

/**
 * Compute exact character index inside a single text line corresponding to the pixel click offset
 * so clicking on any specific word places the blinking cursor right inside that word.
 */
export function computeClickCaretIndex(params: {
  text: string;
  relClickXInBox: number;
  boxWidthPx: number;
  fontSizePx: number;
  fontFamily: EditorFontFamily;
  isBold: boolean;
  isItalic: boolean;
}): number {
  const { text, relClickXInBox, fontSizePx, fontFamily, isBold, isItalic } = params;
  const clampedRel = Math.max(0, Math.min(1, relClickXInBox));
  if (!text) return 0;
  if (clampedRel <= 0.01) return 0;
  if (clampedRel >= 0.99) return text.length;

  try {
    if (typeof document !== 'undefined') {
      measureCanvas ??= document.createElement('canvas');
      const ctx = measureCanvas.getContext('2d');
      if (ctx) {
        const familyStr =
          fontFamily === 'times'
            ? 'Georgia, "Times New Roman", serif'
            : fontFamily === 'courier'
              ? '"Courier New", monospace'
              : 'Arial, Helvetica, sans-serif';
        ctx.font = `${isItalic ? 'italic ' : ''}${isBold ? 'bold ' : ''}${String(Math.max(8, fontSizePx))}px ${familyStr}`;
        const totalMeasured = ctx.measureText(text).width;
        if (totalMeasured > 1) {
          const targetWidth = clampedRel * totalMeasured;
          let bestIdx = 0;
          let bestDist = targetWidth;
          for (let i = 1; i <= text.length; i += 1) {
            const w = ctx.measureText(text.slice(0, i)).width;
            const d = Math.abs(w - targetWidth);
            if (d <= bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
          return bestIdx;
        }
      }
    }
  } catch {
    // Headless DOM without 2d canvas falls back gracefully to linear approximation
  }
  return Math.max(0, Math.min(text.length, Math.round(clampedRel * text.length)));
}
