import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont } from 'pdf-lib';
import type {
  Annotation,
  EditorFontFamily,
  ExtractedTextBlock,
  PageNumberConfig,
  StampType,
  WatermarkConfig,
} from '../types/editor';

function parseHexRgb(hex: string) {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : cleaned;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) {
    return rgb(0.07, 0.09, 0.15);
  }
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

function resolveStandardFontEnum(
  family: EditorFontFamily,
  bold: boolean,
  italic: boolean,
): StandardFonts {
  if (family === 'times') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'courier') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

export function wrapTextParagraphToWidth(
  rawText: string,
  measureWidth: (candidate: string) => number,
  maxWidth: number,
): string[] {
  const safeMaxWidth = Math.max(40, maxWidth);
  const outLines: string[] = [];

  for (const paragraph of rawText.split('\n')) {
    if (!paragraph.trim()) {
      outLines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/).filter(Boolean);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measureWidth(candidate) <= safeMaxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          outLines.push(currentLine);
        }
        if (measureWidth(word) <= safeMaxWidth) {
          currentLine = word;
        } else {
          let chunk = '';
          for (const ch of word) {
            if (chunk && measureWidth(chunk + ch) > safeMaxWidth) {
              outLines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine) {
      outLines.push(currentLine);
    }
  }
  return outLines.length > 0 ? outLines : [''];
}

function getStampStyle(stampType: StampType): { label: string; color: string } {
  switch (stampType) {
    case 'approved':
      return { label: 'APPROVED', color: '#10B981' };
    case 'rejected':
      return { label: 'REJECTED', color: '#EF4444' };
    case 'confidential':
      return { label: 'CONFIDENTIAL', color: '#F59E0B' };
    case 'draft':
      return { label: 'DRAFT', color: '#3B82F6' };
    case 'final':
      return { label: 'FINAL', color: '#8B5CF6' };
  }
}

export async function exportEditedPdf(params: {
  originalPdfBytes: Uint8Array;
  annotations: Annotation[];
  textBlocksByPage: Record<number, ExtractedTextBlock[]>;
  watermark?: WatermarkConfig;
  pageNumbers?: PageNumberConfig;
}): Promise<Uint8Array> {
  const { originalPdfBytes, annotations, textBlocksByPage, watermark, pageNumbers } = params;
  const pdfDoc = await PDFDocument.load(originalPdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  const fontCache = new Map<StandardFonts, PDFFont>();
  const getFont = async (
    family: EditorFontFamily,
    bold: boolean,
    italic: boolean,
  ): Promise<PDFFont> => {
    const key = resolveStandardFontEnum(family, bold, italic);
    const existing = fontCache.get(key);
    if (existing) {
      return existing;
    }
    const embedded = await pdfDoc.embedFont(key);
    fontCache.set(key, embedded);
    return embedded;
  };

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx += 1) {
    const page = pages[pageIdx];
    if (!page) {
      continue;
    }
    const { width: pageW, height: pageH } = page.getSize();

    // 1. Word-style modified or deleted existing text blocks
    const blocks = textBlocksByPage[pageIdx] ?? [];
    for (const blk of blocks) {
      const isModified = blk.isDeleted || blk.editedText !== blk.originalText;
      if (!isModified) {
        continue;
      }

      const coverX = Math.max(0, blk.x * pageW - 2);
      const coverTopY = blk.y * pageH - 1;
      const coverW = Math.min(pageW - coverX, blk.width * pageW + 6);
      const coverH = blk.height * pageH + 4;
      const pdfBottomY = Math.max(0, pageH - coverTopY - coverH);

      page.drawRectangle({
        x: coverX,
        y: pdfBottomY,
        width: coverW,
        height: coverH,
        color: parseHexRgb(blk.bgColor),
      });

      if (!blk.isDeleted && blk.editedText.length > 0) {
        const font = await getFont(blk.fontFamily, blk.isBold, blk.isItalic);
        const drawX = blk.x * pageW;
        const drawY = Math.max(2, pageH - blk.baselineY * pageH);
        const lineHeight = blk.fontSize * 1.22;
        const maxWrapWidth = Math.max(80, pageW - drawX - 18);
        const wrappedLines = wrapTextParagraphToWidth(
          blk.editedText,
          (txt) => font.widthOfTextAtSize(txt, blk.fontSize),
          maxWrapWidth,
        );
        const widestLine = wrappedLines.reduce(
          (best, line) => Math.max(best, font.widthOfTextAtSize(line, blk.fontSize)),
          blk.width * pageW,
        );
        const expandedCoverW = Math.min(pageW - coverX, Math.max(coverW, widestLine + 6));
        const expandedCoverH = Math.max(coverH, wrappedLines.length * lineHeight + 6);
        const expandedBottomY = Math.max(0, pageH - coverTopY - expandedCoverH);

        if (expandedCoverW > coverW || expandedCoverH > coverH) {
          page.drawRectangle({
            x: coverX,
            y: expandedBottomY,
            width: expandedCoverW,
            height: expandedCoverH,
            color: parseHexRgb(blk.bgColor),
          });
        }

        wrappedLines.forEach((line, lineIdx) => {
          page.drawText(line, {
            x: drawX,
            y: Math.max(2, drawY - lineIdx * lineHeight),
            size: blk.fontSize,
            font,
            color: parseHexRgb(blk.color),
          });
        });
      }
    }

    // 2. Added annotations on this page
    const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIdx);
    for (const ann of pageAnnotations) {
      switch (ann.type) {
        case 'text': {
          const font = await getFont(
            ann.fontFamily,
            ann.fontWeight === 'bold',
            ann.fontStyle === 'italic',
          );
          const color = parseHexRgb(ann.color);
          const lineHeight = ann.fontSize * 1.25;
          const lines = ann.text.split('\n');
          if (ann.bgColor && ann.coverWidth && ann.coverHeight) {
            const widestText = lines.reduce(
              (best, l) => Math.max(best, font.widthOfTextAtSize(l, ann.fontSize)),
              0,
            );
            const cw = Math.max(8, ann.coverWidth * pageW, widestText + 6);
            const ch = Math.max(8, ann.coverHeight * pageH, lines.length * lineHeight + 4);
            const cx = Math.max(0, ann.x * pageW - 1);
            const cy = Math.max(0, pageH - ann.y * pageH - ch - 1);
            page.drawRectangle({
              x: cx,
              y: cy,
              width: Math.min(pageW - cx, cw + 2),
              height: ch + 2,
              color: parseHexRgb(ann.bgColor),
            });
          }
          const baseY = pageH - ann.y * pageH - ann.fontSize;
          lines.forEach((line, idx) => {
            page.drawText(line, {
              x: ann.x * pageW,
              y: Math.max(2, baseY - idx * lineHeight),
              size: ann.fontSize,
              font,
              color,
            });
          });
          break;
        }
        case 'image': {
          const embeddedImage =
            ann.mimeType === 'image/jpeg'
              ? await pdfDoc.embedJpg(ann.bytes)
              : await pdfDoc.embedPng(ann.bytes);
          const w = ann.width * pageW;
          const h = ann.height * pageH;
          const x = ann.x * pageW;
          const y = pageH - ann.y * pageH - h;
          page.drawImage(embeddedImage, { x, y, width: w, height: h });
          break;
        }
        case 'draw': {
          const color = parseHexRgb(ann.color);
          for (let i = 1; i < ann.points.length; i += 1) {
            const p0 = ann.points[i - 1];
            const p1 = ann.points[i];
            if (!p0 || !p1) {
              continue;
            }
            page.drawLine({
              start: { x: p0.x * pageW, y: pageH - p0.y * pageH },
              end: { x: p1.x * pageW, y: pageH - p1.y * pageH },
              thickness: ann.width,
              color,
            });
          }
          break;
        }
        case 'highlight':
        case 'rectangle': {
          const w = ann.width * pageW;
          const h = ann.height * pageH;
          const x = ann.x * pageW;
          const y = pageH - ann.y * pageH - h;
          if (ann.type === 'highlight') {
            page.drawRectangle({
              x,
              y,
              width: w,
              height: h,
              color: parseHexRgb(ann.color),
              opacity: ann.opacity,
            });
          } else if (ann.fillColor) {
            page.drawRectangle({
              x,
              y,
              width: w,
              height: h,
              color: parseHexRgb(ann.fillColor),
              opacity: ann.opacity,
              ...(ann.strokeWidth > 0
                ? { borderColor: parseHexRgb(ann.color), borderWidth: ann.strokeWidth }
                : {}),
            });
          } else {
            page.drawRectangle({
              x,
              y,
              width: w,
              height: h,
              borderColor: parseHexRgb(ann.color),
              borderWidth: ann.strokeWidth,
            });
          }
          break;
        }
        case 'circle': {
          const xScale = (ann.width * pageW) / 2;
          const yScale = (ann.height * pageH) / 2;
          const cx = (ann.x + ann.width / 2) * pageW;
          const cy = pageH - (ann.y + ann.height / 2) * pageH;
          page.drawEllipse({
            x: cx,
            y: cy,
            xScale: Math.max(1, xScale),
            yScale: Math.max(1, yScale),
            borderColor: parseHexRgb(ann.color),
            borderWidth: ann.strokeWidth,
          });
          break;
        }
        case 'underline': {
          const y = pageH - (ann.y + ann.height) * pageH;
          page.drawLine({
            start: { x: ann.x * pageW, y },
            end: { x: (ann.x + ann.width) * pageW, y },
            thickness: Math.max(1.5, ann.strokeWidth),
            color: parseHexRgb(ann.color),
          });
          break;
        }
        case 'strikethrough': {
          const y = pageH - (ann.y + ann.height / 2) * pageH;
          page.drawLine({
            start: { x: ann.x * pageW, y },
            end: { x: (ann.x + ann.width) * pageW, y },
            thickness: Math.max(1.5, ann.strokeWidth),
            color: parseHexRgb(ann.color),
          });
          break;
        }
        case 'arrow': {
          const x1 = ann.x * pageW;
          const y1 = pageH - ann.y * pageH;
          const x2 = (ann.x + ann.width) * pageW;
          const y2 = pageH - (ann.y + ann.height) * pageH;
          const color = parseHexRgb(ann.color);
          const thickness = Math.max(1.5, ann.strokeWidth);
          page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color });

          const angle = Math.atan2(y2 - y1, x2 - x1);
          const headLen = 10;
          page.drawLine({
            start: { x: x2, y: y2 },
            end: {
              x: x2 - headLen * Math.cos(angle - Math.PI / 6),
              y: y2 - headLen * Math.sin(angle - Math.PI / 6),
            },
            thickness,
            color,
          });
          page.drawLine({
            start: { x: x2, y: y2 },
            end: {
              x: x2 - headLen * Math.cos(angle + Math.PI / 6),
              y: y2 - headLen * Math.sin(angle + Math.PI / 6),
            },
            thickness,
            color,
          });
          break;
        }
        case 'stamp': {
          const style = getStampStyle(ann.stampType);
          const font = await getFont('courier', true, false);
          const color = parseHexRgb(style.color);
          const label = style.label;
          const rectW = label.length * 10 + 18;
          const rectH = 26;
          const sx = ann.x * pageW;
          const sy = Math.max(6, pageH - ann.y * pageH - rectH);

          page.drawRectangle({
            x: sx,
            y: sy,
            width: rectW,
            height: rectH,
            borderColor: color,
            borderWidth: 2,
          });
          page.drawText(label, {
            x: sx + 8,
            y: sy + 7,
            size: 14,
            font,
            color,
          });
          break;
        }
      }
    }

    // 3. Optional watermark
    if (watermark?.enabled && watermark.text.trim()) {
      const font = await getFont('helvetica', true, false);
      const wmText = watermark.text.trim();
      const approxWidth = font.widthOfTextAtSize(wmText, watermark.fontSize);
      page.drawText(wmText, {
        x: Math.max(20, pageW / 2 - approxWidth * 0.35),
        y: Math.max(40, pageH / 2 - watermark.fontSize * 0.25),
        size: watermark.fontSize,
        font,
        color: parseHexRgb(watermark.color),
        opacity: Math.max(0.05, Math.min(0.9, watermark.opacity)),
        rotate: degrees(watermark.angleDegrees),
      });
    }

    // 4. Optional page numbers
    if (pageNumbers?.enabled) {
      const font = await getFont('helvetica', false, false);
      const numLabel =
        pageNumbers.format === 'number'
          ? String(pageIdx + 1)
          : pageNumbers.format === 'of'
            ? `${String(pageIdx + 1)} / ${String(totalPages)}`
            : `Page ${String(pageIdx + 1)} of ${String(totalPages)}`;
      const textWidth = font.widthOfTextAtSize(numLabel, pageNumbers.fontSize);
      const marginX = 28;
      const x =
        pageNumbers.position === 'bottom-center'
          ? Math.max(12, (pageW - textWidth) / 2)
          : Math.max(12, pageW - textWidth - marginX);
      const y = pageNumbers.position === 'top-right' ? pageH - 24 : 18;
      page.drawText(numLabel, {
        x,
        y,
        size: pageNumbers.fontSize,
        font,
        color: parseHexRgb(pageNumbers.color),
      });
    }
  }

  return pdfDoc.save({ useObjectStreams: true });
}
