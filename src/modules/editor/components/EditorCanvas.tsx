import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdfPageToCanvas } from '@/modules/studio/engines/pdfJsRenderer';
import { recognizePageWordsOcr } from '@/shared/services/publicApiService';
import { Button, Spinner } from '@/shared/components/ui';
import {
  buildOcrTextBlocksFromServerLines,
  computeClickCaretIndex,
  detectVisualTextBlocksFromCanvas,
  extractEditableTextBlocks,
  sampleRegionBackgroundColor,
  sampleRegionInkColor,
  snapCanvasWordAtPoint,
} from '../engines/pdfTextExtractor';
import type {
  Annotation,
  DrawPath,
  EditorFontFamily,
  EditorTool,
  ExtractedTextBlock,
  ShapeAnnotation,
  StampAnnotation,
  StampType,
  TextAnnotation,
} from '../types/editor';

export interface EditorCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  currentPageIndex: number;
  zoom: number;
  annotations: Annotation[];
  textBlocks: ExtractedTextBlock[];
  activeTool: EditorTool;
  activeColor: string;
  activeFontSize: number;
  activeFontFamily: EditorFontFamily;
  activeBold: boolean;
  activeItalic: boolean;
  activeStrokeWidth: number;
  activeStampType: StampType;
  selectedAnnotationId: string | null;
  selectedTextBlockId: string | null;
  onPageSizeDetected: (size: { width: number; height: number }) => void;
  onTextBlocksExtracted: (pageIndex: number, blocks: ExtractedTextBlock[]) => void;
  onUpdateTextBlock: (pageIndex: number, id: string, updates: Partial<ExtractedTextBlock>) => void;
  onRestoreTextBlock: (pageIndex: number, id: string) => void;
  onSelectTextBlock: (id: string | null) => void;
  onAddAnnotation: (ann: Annotation) => void;
  onSelectAnnotation: (id: string | null) => void;
  onUpdateAnnotation: (id: string, updates: Partial<Annotation>, recordHistory?: boolean) => void;
  onDeleteAnnotation: (id: string) => void;
  onOcrStatusChange?: (
    pageIndex: number,
    status: 'idle' | 'scanning' | 'done' | 'unavailable',
  ) => void;
  ocrRetryTick?: number;
}

interface PendingTextPrompt {
  relX: number;
  relY: number;
  coverWidth?: number;
  coverHeight?: number;
  bgColor?: string;
  suggestedFontSize?: number;
  suggestedColor?: string;
}

function genId(prefix = 'ann'): string {
  return `${prefix}-${String(Date.now())}-${Math.random().toString(36).slice(2, 8)}`;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function getRelativePoint(
  e: PointerEvent<HTMLElement>,
  container: HTMLElement,
): { x: number; y: number } {
  const rect = container.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);
  const cx = Number.isFinite(e.clientX) ? e.clientX : rect.left;
  const cy = Number.isFinite(e.clientY) ? e.clientY : rect.top;
  return {
    x: clamp01((cx - rect.left) / w),
    y: clamp01((cy - rect.top) / h),
  };
}

function cssFontFamily(family: EditorFontFamily): string {
  switch (family) {
    case 'times':
      return 'Georgia, "Times New Roman", Times, serif';
    case 'courier':
      return '"Courier New", Courier, monospace';
    default:
      return 'system-ui, -apple-system, Arial, Helvetica, sans-serif';
  }
}

function stampLabel(stampType: StampType): string {
  return stampType.toUpperCase();
}

function stampColor(stampType: StampType): string {
  switch (stampType) {
    case 'approved':
      return '#10B981';
    case 'rejected':
      return '#EF4444';
    case 'confidential':
      return '#F59E0B';
    case 'draft':
      return '#3B82F6';
    case 'final':
      return '#9A3412';
  }
}

function findAnnotationAt(
  pt: { x: number; y: number },
  annotations: Annotation[],
): Annotation | null {
  const TOL = 0.035;
  for (let i = annotations.length - 1; i >= 0; i -= 1) {
    const ann = annotations[i];
    if (!ann) continue;
    if (ann.type === 'text' || ann.type === 'stamp') {
      if (Math.abs(ann.x - pt.x) < 0.14 && Math.abs(ann.y - pt.y) < 0.05) {
        return ann;
      }
    } else if (ann.type === 'draw') {
      for (const p of ann.points) {
        if (Math.abs(p.x - pt.x) < TOL && Math.abs(p.y - pt.y) < TOL) {
          return ann;
        }
      }
    } else if (ann.type === 'image') {
      if (
        pt.x >= ann.x - 0.01 &&
        pt.x <= ann.x + ann.width + 0.01 &&
        pt.y >= ann.y - 0.01 &&
        pt.y <= ann.y + ann.height + 0.01
      ) {
        return ann;
      }
    } else if (ann.type === 'arrow') {
      const minX = Math.min(ann.x, ann.x + ann.width) - TOL;
      const maxX = Math.max(ann.x, ann.x + ann.width) + TOL;
      const minY = Math.min(ann.y, ann.y + ann.height) - TOL;
      const maxY = Math.max(ann.y, ann.y + ann.height) + TOL;
      if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) {
        return ann;
      }
    } else {
      if (
        pt.x >= ann.x - TOL &&
        pt.x <= ann.x + ann.width + TOL &&
        pt.y >= ann.y - TOL &&
        pt.y <= ann.y + ann.height + TOL
      ) {
        return ann;
      }
    }
  }
  return null;
}

export function EditorCanvas({
  pdfDoc,
  currentPageIndex,
  zoom,
  annotations,
  textBlocks,
  activeTool,
  activeColor,
  activeFontSize,
  activeFontFamily,
  activeBold,
  activeItalic,
  activeStrokeWidth,
  activeStampType,
  selectedAnnotationId,
  selectedTextBlockId,
  onPageSizeDetected,
  onTextBlocksExtracted,
  onUpdateTextBlock,
  onRestoreTextBlock,
  onSelectTextBlock,
  onAddAnnotation,
  onSelectAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onOcrStatusChange,
  ocrRetryTick = 0,
}: EditorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const newTextInputRef = useRef<HTMLInputElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const inlineTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingCaretIndexRef = useRef<number | null>(null);
  const pendingVisualAnchorRef = useRef<{
    pageIndex: number;
    x: number;
    y: number;
    width: number;
    height: number;
    relClickX: number;
  } | null>(null);
  const selectedTextBlockIdRef = useRef(selectedTextBlockId);
  const editingBlockDraftRef = useRef('');
  const zoomRef = useRef(zoom);
  const onPageSizeDetectedRef = useRef(onPageSizeDetected);
  const onTextBlocksExtractedRef = useRef(onTextBlocksExtracted);
  const onOcrStatusChangeRef = useRef(onOcrStatusChange);
  const onSelectTextBlockRef = useRef(onSelectTextBlock);
  const ocrAttemptedPagesRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    onPageSizeDetectedRef.current = onPageSizeDetected;
    onTextBlocksExtractedRef.current = onTextBlocksExtracted;
    onOcrStatusChangeRef.current = onOcrStatusChange;
    onSelectTextBlockRef.current = onSelectTextBlock;
  }, [onPageSizeDetected, onTextBlocksExtracted, onOcrStatusChange, onSelectTextBlock]);

  useEffect(() => {
    selectedTextBlockIdRef.current = selectedTextBlockId;
  }, [selectedTextBlockId]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    ocrAttemptedPagesRef.current.clear();
  }, [pdfDoc]);

  const [displaySize, setDisplaySize] = useState({ width: 595, height: 842 });
  const [isRendering, setIsRendering] = useState(false);

  // Interactive new annotation states
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [shapeStart, setShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [shapeCurrent, setShapeCurrent] = useState<{ x: number; y: number } | null>(null);
  const [regionDrag, setRegionDrag] = useState<{
    start: { x: number; y: number };
    current: { x: number; y: number };
    mode: 'replace-text' | 'whiteout';
  } | null>(null);
  const regionDragRef = useRef<{
    start: { x: number; y: number };
    mode: 'replace-text' | 'whiteout';
  } | null>(null);
  const [newTextPrompt, setNewTextPrompt] = useState<PendingTextPrompt | null>(null);
  const [newTextValue, setNewTextValue] = useState('');

  // Editing an existing annotation (text box resize/re-edit or drag-move)
  const [editingNewTextId, setEditingNewTextId] = useState<string | null>(null);
  const [editingNewTextDraft, setEditingNewTextDraft] = useState('');
  const [editingBlockDraft, setEditingBlockDraft] = useState('');
  useEffect(() => {
    editingBlockDraftRef.current = editingBlockDraft;
  }, [editingBlockDraft]);
  const [dragState, setDragState] = useState<{
    id: string;
    startRelX: number;
    startRelY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const pageAnnotations = useMemo(
    () => annotations.filter((a) => a.pageIndex === currentPageIndex),
    [annotations, currentPageIndex],
  );

  // Render actual PDF.js page + extract Word-like text blocks once rendered
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const abortController = new AbortController();
    const isCancelled = (): boolean => abortController.signal.aborted;
    let cancelRender: (() => void) | null = null;
    const renderScale = Math.max(1, zoom) * 1.5;

    void Promise.resolve().then(() => {
      if (!isCancelled()) {
        setIsRendering(true);
      }
    });

    pdfDoc
      .getPage(currentPageIndex + 1)
      .then(async (page) => {
        if (isCancelled()) return;
        const baseVp = page.getViewport({ scale: 1 });
        const scaledW = Math.round(baseVp.width * zoom);
        const scaledH = Math.round(baseVp.height * zoom);
        setDisplaySize({ width: scaledW, height: scaledH });
        onPageSizeDetectedRef.current({ width: baseVp.width, height: baseVp.height });

        const task = await renderPdfPageToCanvas({
          pdfDoc,
          pageNumber: currentPageIndex + 1,
          canvas,
          scale: renderScale,
        });
        cancelRender = task.cancel;
        await task.done;

        if (isCancelled()) return;
        const nativeBlocks = await extractEditableTextBlocks({
          pdfDoc,
          pageIndex: currentPageIndex,
          renderScale,
          renderedCanvas: canvas,
        });
        if (isCancelled()) return;

        if (nativeBlocks.length > 0) {
          onTextBlocksExtractedRef.current(currentPageIndex, nativeBlocks);
          onOcrStatusChangeRef.current?.(currentPageIndex, 'idle');
          setIsRendering(false);
          return;
        }

        // Scanned / image / outlined PDF page: detect visual ink line regions immediately (0ms),
        // then run single-page stateless OCR in the background to populate editable words.
        const visualBlocks = detectVisualTextBlocksFromCanvas({
          canvas,
          pageIndex: currentPageIndex,
          renderScale,
        });
        onTextBlocksExtractedRef.current(currentPageIndex, visualBlocks);
        setIsRendering(false);

        if (
          ocrAttemptedPagesRef.current.has(currentPageIndex) ||
          typeof canvas.toBlob !== 'function'
        ) {
          return;
        }
        ocrAttemptedPagesRef.current.add(currentPageIndex);
        onOcrStatusChangeRef.current?.(currentPageIndex, 'scanning');

        const pngBlob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => {
            resolve(b);
          }, 'image/png');
        });
        if (!pngBlob || isCancelled()) {
          if (!isCancelled()) {
            onOcrStatusChangeRef.current?.(currentPageIndex, 'idle');
          }
          return;
        }

        try {
          const ocrResult = await recognizePageWordsOcr(pngBlob, abortController.signal);
          if (isCancelled()) return;
          if (ocrResult.lines.length > 0) {
            const ocrBlocks = buildOcrTextBlocksFromServerLines({
              lines: ocrResult.lines,
              pageIndex: currentPageIndex,
              basePageHeightPt: baseVp.height,
              renderedCanvas: canvas,
            });
            onTextBlocksExtractedRef.current(currentPageIndex, ocrBlocks);

            // If user clicked a visual placeholder before fast OCR finished, seamlessly populate
            // its text and position the cursor right at the clicked word offset.
            const anchor = pendingVisualAnchorRef.current;
            if (
              anchor &&
              anchor.pageIndex === currentPageIndex &&
              selectedTextBlockIdRef.current?.startsWith('txtblk-vis-') &&
              editingBlockDraftRef.current === ''
            ) {
              const anchorMidY = anchor.y + anchor.height / 2;
              const match = ocrBlocks.find(
                (ob) =>
                  anchorMidY >= ob.y - 0.012 &&
                  anchorMidY <= ob.y + ob.height + 0.012 &&
                  ob.x <= anchor.x + anchor.width + 0.02 &&
                  ob.x + ob.width >= anchor.x - 0.02,
              );
              if (match) {
                pendingCaretIndexRef.current = computeClickCaretIndex({
                  text: match.editedText,
                  relClickXInBox: anchor.relClickX,
                  boxWidthPx: Math.max(40, match.width * scaledW),
                  fontSizePx: Math.max(8, Math.round(match.fontSize * zoomRef.current)),
                  fontFamily: match.fontFamily,
                  isBold: match.isBold,
                  isItalic: match.isItalic,
                });
                pendingVisualAnchorRef.current = null;
                setEditingBlockDraft(match.editedText);
                onSelectTextBlockRef.current(match.id);
              }
            }
          }
          onOcrStatusChangeRef.current?.(currentPageIndex, 'done');
        } catch {
          if (!isCancelled()) {
            onOcrStatusChangeRef.current?.(currentPageIndex, 'unavailable');
          }
        }
      })
      .catch(() => {
        if (!isCancelled()) {
          setIsRendering(false);
        }
      });

    return () => {
      abortController.abort();
      cancelRender?.();
    };
  }, [pdfDoc, currentPageIndex, zoom]);

  // Support explicit manual retry when the user clicks "Auto-Read Words (OCR)" in banner
  const lastRetryTickRef = useRef(0);
  const currentPageIndexRef = useRef(currentPageIndex);
  const basePageHeightRef = useRef(842);

  useEffect(() => {
    currentPageIndexRef.current = currentPageIndex;
  }, [currentPageIndex]);

  useEffect(() => {
    basePageHeightRef.current = displaySize.height / Math.max(0.25, zoom);
  }, [displaySize.height, zoom]);

  useEffect(() => {
    if (ocrRetryTick <= 0 || ocrRetryTick === lastRetryTickRef.current) return;
    lastRetryTickRef.current = ocrRetryTick;
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.toBlob !== 'function') return;

    const targetPageIdx = currentPageIndexRef.current;
    const controller = new AbortController();
    const isRetryAborted = (): boolean => controller.signal.aborted;
    ocrAttemptedPagesRef.current.add(targetPageIdx);
    onOcrStatusChangeRef.current?.(targetPageIdx, 'scanning');

    void new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => {
        resolve(b);
      }, 'image/png');
    }).then(async (pngBlob) => {
      if (!pngBlob || isRetryAborted()) return;
      try {
        const ocrResult = await recognizePageWordsOcr(pngBlob, controller.signal);
        if (isRetryAborted()) return;
        if (ocrResult.lines.length > 0) {
          const ocrBlocks = buildOcrTextBlocksFromServerLines({
            lines: ocrResult.lines,
            pageIndex: targetPageIdx,
            basePageHeightPt: basePageHeightRef.current,
            renderedCanvas: canvas,
          });
          onTextBlocksExtractedRef.current(targetPageIdx, ocrBlocks);
        }
        onOcrStatusChangeRef.current?.(targetPageIdx, 'done');
      } catch {
        if (!isRetryAborted()) {
          onOcrStatusChangeRef.current?.(targetPageIdx, 'unavailable');
        }
      }
    });

    return () => {
      controller.abort();
    };
  }, [ocrRetryTick]);

  useEffect(() => {
    if (newTextPrompt && newTextInputRef.current) {
      newTextInputRef.current.focus();
    }
  }, [newTextPrompt]);

  useEffect(() => {
    if (!selectedTextBlockId) return;
    const target = inlineInputRef.current ?? inlineTextareaRef.current;
    if (!target) return;
    target.focus({ preventScroll: true });
    const caretIdx = pendingCaretIndexRef.current;
    if (caretIdx !== null) {
      const clamped = Math.max(0, Math.min(target.value.length, caretIdx));
      target.setSelectionRange(clamped, clamped);
      pendingCaretIndexRef.current = null;
    }
  }, [selectedTextBlockId]);

  const commitNewText = useCallback(() => {
    if (!newTextPrompt || !newTextValue.trim()) {
      setNewTextPrompt(null);
      setNewTextValue('');
      return;
    }
    const resolvedColor =
      activeColor !== '#111827' ? activeColor : (newTextPrompt.suggestedColor ?? activeColor);
    const ann: TextAnnotation = {
      id: genId('txt'),
      type: 'text',
      x: newTextPrompt.relX,
      y: newTextPrompt.relY,
      text: newTextValue.trimEnd(),
      fontSize: newTextPrompt.suggestedFontSize ?? activeFontSize,
      fontFamily: activeFontFamily,
      color: resolvedColor,
      fontWeight: activeBold ? 'bold' : 'normal',
      fontStyle: activeItalic ? 'italic' : 'normal',
      ...(newTextPrompt.bgColor && newTextPrompt.coverWidth && newTextPrompt.coverHeight
        ? {
            bgColor: newTextPrompt.bgColor,
            coverWidth: newTextPrompt.coverWidth,
            coverHeight: newTextPrompt.coverHeight,
          }
        : {}),
      pageIndex: currentPageIndex,
    };
    onAddAnnotation(ann);
    setNewTextPrompt(null);
    setNewTextValue('');
  }, [
    newTextPrompt,
    newTextValue,
    activeFontSize,
    activeFontFamily,
    activeColor,
    activeBold,
    activeItalic,
    currentPageIndex,
    onAddAnnotation,
  ]);

  const commitWhiteoutOnly = useCallback(() => {
    if (!newTextPrompt?.bgColor || !newTextPrompt.coverWidth || !newTextPrompt.coverHeight) {
      setNewTextPrompt(null);
      setNewTextValue('');
      return;
    }
    const mask: ShapeAnnotation = {
      id: genId('mask'),
      type: 'rectangle',
      x: newTextPrompt.relX,
      y: newTextPrompt.relY,
      width: newTextPrompt.coverWidth,
      height: newTextPrompt.coverHeight,
      color: newTextPrompt.bgColor,
      fillColor: newTextPrompt.bgColor,
      opacity: 1,
      strokeWidth: 0,
      pageIndex: currentPageIndex,
    };
    onAddAnnotation(mask);
    setNewTextPrompt(null);
    setNewTextValue('');
  }, [newTextPrompt, currentPageIndex, onAddAnnotation]);

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const overlay = overlayRef.current;
      if (!overlay) return;

      // In scroll/select or edit-text mode, let text-block clicks be handled directly by block overlays
      if (activeTool === 'draw') {
        e.currentTarget.setPointerCapture(e.pointerId);
        const pt = getRelativePoint(e, overlay);
        setIsDrawing(true);
        setDrawingPoints([pt]);
        return;
      }

      if (
        activeTool === 'rectangle' ||
        activeTool === 'circle' ||
        activeTool === 'arrow' ||
        activeTool === 'highlight' ||
        activeTool === 'underline' ||
        activeTool === 'strikethrough'
      ) {
        e.currentTarget.setPointerCapture(e.pointerId);
        const pt = getRelativePoint(e, overlay);
        setIsDrawing(true);
        setShapeStart(pt);
        setShapeCurrent(pt);
        return;
      }

      const pt = getRelativePoint(e, overlay);

      if (activeTool === 'text' || activeTool === 'edit-text') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic events ignore capture
        }
        onSelectTextBlock(null);
        regionDragRef.current = { start: pt, mode: 'replace-text' };
        setRegionDrag({ start: pt, current: pt, mode: 'replace-text' });
        return;
      }

      if (activeTool === 'stamp') {
        const ann: StampAnnotation = {
          id: genId('stmp'),
          type: 'stamp',
          stampType: activeStampType,
          x: pt.x,
          y: pt.y,
          pageIndex: currentPageIndex,
        };
        onAddAnnotation(ann);
        return;
      }

      if (activeTool === 'eraser') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic events ignore capture
        }
        onSelectTextBlock(null);
        regionDragRef.current = { start: pt, mode: 'whiteout' };
        setRegionDrag({ start: pt, current: pt, mode: 'whiteout' });
        return;
      }

      if (activeTool === 'select') {
        const hit = findAnnotationAt(pt, pageAnnotations);
        if (hit) {
          onSelectAnnotation(hit.id);
          if (hit.type !== 'draw') {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragState({
              id: hit.id,
              startRelX: pt.x,
              startRelY: pt.y,
              origX: hit.x,
              origY: hit.y,
            });
          }
        } else {
          onSelectAnnotation(null);
          onSelectTextBlock(null);
        }
      }
    },
    [
      activeTool,
      activeStampType,
      currentPageIndex,
      pageAnnotations,
      onAddAnnotation,
      onSelectAnnotation,
      onSelectTextBlock,
    ],
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const overlay = overlayRef.current;
      if (!overlay) return;
      const pt = getRelativePoint(e, overlay);

      if (dragState) {
        const dx = pt.x - dragState.startRelX;
        const dy = pt.y - dragState.startRelY;
        onUpdateAnnotation(dragState.id, {
          x: clamp01(dragState.origX + dx),
          y: clamp01(dragState.origY + dy),
        });
        return;
      }

      if (regionDragRef.current) {
        const { start, mode } = regionDragRef.current;
        setRegionDrag({ start, current: pt, mode });
        return;
      }

      if (!isDrawing) return;

      if (activeTool === 'draw') {
        setDrawingPoints((prev) => [...prev, pt]);
        return;
      }

      if (shapeStart) {
        setShapeCurrent(pt);
      }
    },
    [dragState, isDrawing, activeTool, shapeStart, onUpdateAnnotation],
  );

  const handlePointerUp = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (dragState) {
        setDragState(null);
        return;
      }

      const overlay = overlayRef.current;
      if (!overlay) return;
      const pt = getRelativePoint(e, overlay);

      if (regionDragRef.current) {
        const { start, mode } = regionDragRef.current;
        regionDragRef.current = null;
        setRegionDrag(null);
        const dx = Math.abs(pt.x - start.x);
        const dy = Math.abs(pt.y - start.y);
        const draggedBox = dx >= 0.014 || dy >= 0.01;

        if (mode === 'whiteout') {
          if (!draggedBox) {
            const visibleAnns = pageAnnotations.filter((a) => !a.id.startsWith('mask-'));
            const hit = findAnnotationAt(pt, visibleAnns);
            if (hit) {
              onDeleteAnnotation(hit.id);
              return;
            }
            const snappedErase = snapCanvasWordAtPoint({
              canvas: canvasRef.current,
              relX: pt.x,
              relY: pt.y,
              renderScale: Math.max(1, zoom) * 1.5,
            });
            if (snappedErase) {
              onAddAnnotation({
                id: genId('mask'),
                type: 'rectangle',
                x: snappedErase.relX,
                y: snappedErase.relY,
                width: snappedErase.coverWidth,
                height: snappedErase.coverHeight,
                color: snappedErase.bgColor,
                fillColor: snappedErase.bgColor,
                opacity: 1,
                strokeWidth: 0,
                pageIndex: currentPageIndex,
              });
              return;
            }
            const hitBlk = textBlocks.find(
              (b) =>
                !b.isDeleted &&
                pt.x >= b.x &&
                pt.x <= b.x + b.width &&
                pt.y >= b.y &&
                pt.y <= b.y + b.height,
            );
            if (hitBlk) {
              onUpdateTextBlock(currentPageIndex, hitBlk.id, {
                editedText: '',
                isDeleted: true,
              });
              return;
            }
            const rw = 0.055;
            const rh = 0.024;
            const rx = clamp01(pt.x - rw / 2);
            const ry = clamp01(pt.y - rh / 2);
            const bg = sampleRegionBackgroundColor(canvasRef.current, rx, ry, rw, rh);
            onAddAnnotation({
              id: genId('mask'),
              type: 'rectangle',
              x: rx,
              y: ry,
              width: rw,
              height: rh,
              color: bg,
              fillColor: bg,
              opacity: 1,
              strokeWidth: 0,
              pageIndex: currentPageIndex,
            });
            return;
          }
          const rx = Math.min(start.x, pt.x);
          const ry = Math.min(start.y, pt.y);
          const rw = Math.max(0.015, dx);
          const rh = Math.max(0.01, dy);
          const bg = sampleRegionBackgroundColor(canvasRef.current, rx, ry, rw, rh);
          const mask: ShapeAnnotation = {
            id: genId('mask'),
            type: 'rectangle',
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            color: bg,
            fillColor: bg,
            opacity: 1,
            strokeWidth: 0,
            pageIndex: currentPageIndex,
          };
          onAddAnnotation(mask);
          return;
        }

        if (!draggedBox) {
          if (activeTool === 'edit-text') {
            const snapped = snapCanvasWordAtPoint({
              canvas: canvasRef.current,
              relX: pt.x,
              relY: pt.y,
              renderScale: Math.max(1, zoom) * 1.5,
            });
            if (snapped) {
              setNewTextPrompt({
                relX: snapped.relX,
                relY: snapped.relY,
                coverWidth: snapped.coverWidth,
                coverHeight: snapped.coverHeight,
                bgColor: snapped.bgColor,
                suggestedFontSize: snapped.suggestedFontSize,
                suggestedColor: snapped.inkColor,
              });
              setNewTextValue('');
              return;
            }
          }
          setNewTextPrompt({ relX: pt.x, relY: pt.y });
          setNewTextValue('');
          return;
        }
        const rx = Math.min(start.x, pt.x);
        const ry = Math.min(start.y, pt.y);
        const rw = Math.max(0.02, dx);
        const rh = Math.max(0.014, dy);
        const bg = sampleRegionBackgroundColor(canvasRef.current, rx, ry, rw, rh);
        const ink = sampleRegionInkColor(canvasRef.current, rx, ry, rw, rh, bg);
        const basePageH = displaySize.height / Math.max(0.25, zoom);
        const fitFontPt = Math.max(8, Math.min(48, Math.round(rh * basePageH * 0.72)));
        setNewTextPrompt({
          relX: rx,
          relY: ry,
          coverWidth: rw,
          coverHeight: rh,
          bgColor: bg,
          suggestedFontSize: fitFontPt,
          suggestedColor: ink,
        });
        setNewTextValue('');
        return;
      }

      if (!isDrawing) return;
      setIsDrawing(false);

      if (activeTool === 'draw' && drawingPoints.length > 1) {
        const ann: DrawPath = {
          id: genId('drw'),
          type: 'draw',
          points: [...drawingPoints, pt],
          color: activeColor,
          width: activeStrokeWidth,
          pageIndex: currentPageIndex,
        };
        onAddAnnotation(ann);
        setDrawingPoints([]);
        return;
      }

      if (shapeStart && shapeCurrent) {
        const dx = pt.x - shapeStart.x;
        const dy = pt.y - shapeStart.y;
        const movedEnough = Math.abs(dx) > 0.008 || Math.abs(dy) > 0.008;
        if (movedEnough) {
          const shapeType =
            activeTool === 'rectangle' ||
            activeTool === 'circle' ||
            activeTool === 'arrow' ||
            activeTool === 'highlight' ||
            activeTool === 'underline' ||
            activeTool === 'strikethrough'
              ? activeTool
              : 'rectangle';

          const ann: ShapeAnnotation =
            shapeType === 'arrow'
              ? {
                  id: genId('shp'),
                  type: 'arrow',
                  x: shapeStart.x,
                  y: shapeStart.y,
                  width: dx,
                  height: dy,
                  color: activeColor,
                  opacity: 1,
                  strokeWidth: activeStrokeWidth,
                  pageIndex: currentPageIndex,
                }
              : {
                  id: genId('shp'),
                  type: shapeType,
                  x: Math.min(shapeStart.x, pt.x),
                  y: Math.min(shapeStart.y, pt.y),
                  width: Math.abs(dx),
                  height: Math.max(
                    shapeType === 'underline' || shapeType === 'strikethrough' ? 0.02 : 0.005,
                    Math.abs(dy),
                  ),
                  color: activeTool === 'highlight' ? '#FACC15' : activeColor,
                  opacity: activeTool === 'highlight' ? 0.38 : 1,
                  strokeWidth: activeStrokeWidth,
                  pageIndex: currentPageIndex,
                };
          onAddAnnotation(ann);
        }
      }

      setShapeStart(null);
      setShapeCurrent(null);
      setDrawingPoints([]);
    },
    [
      dragState,
      pageAnnotations,
      textBlocks,
      displaySize.height,
      zoom,
      isDrawing,
      activeTool,
      drawingPoints,
      activeColor,
      activeStrokeWidth,
      currentPageIndex,
      shapeStart,
      shapeCurrent,
      onAddAnnotation,
      onDeleteAnnotation,
      onUpdateTextBlock,
    ],
  );

  const selectedAnnotation = useMemo(
    () => pageAnnotations.find((a) => a.id === selectedAnnotationId) ?? null,
    [pageAnnotations, selectedAnnotationId],
  );

  const pageW = displaySize.width;
  const pageH = displaySize.height;

  const cursorStyle =
    activeTool === 'text' || activeTool === 'edit-text'
      ? 'text'
      : activeTool === 'select'
        ? 'default'
        : 'crosshair';

  const touchBehavior =
    activeTool === 'select' || activeTool === 'edit-text' ? 'pan-x pan-y' : 'none';

  return (
    <div className="relative flex flex-col items-center">
      {selectedAnnotation ? (
        <div
          className="mb-2 flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-bg-elevated)] px-3 py-1.5 text-xs text-[var(--color-text-primary)] shadow-lg"
          role="region"
          aria-label="Selected item controls"
        >
          <span className="font-medium text-[var(--color-accent-primary-text)]">
            Selected: {selectedAnnotation.type}
          </span>
          {selectedAnnotation.type === 'text' ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setEditingNewTextId(selectedAnnotation.id);
                setEditingNewTextDraft(selectedAnnotation.text);
              }}
            >
              Edit Text
            </Button>
          ) : null}
          {selectedAnnotation.type === 'image' ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  onUpdateAnnotation(
                    selectedAnnotation.id,
                    {
                      width: clamp01(selectedAnnotation.width * 1.15),
                      height: clamp01(selectedAnnotation.height * 1.15),
                    },
                    true,
                  );
                }}
              >
                Bigger +
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  onUpdateAnnotation(
                    selectedAnnotation.id,
                    {
                      width: Math.max(0.05, selectedAnnotation.width * 0.85),
                      height: Math.max(0.04, selectedAnnotation.height * 0.85),
                    },
                    true,
                  );
                }}
              >
                Smaller -
              </Button>
            </>
          ) : null}
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              onDeleteAnnotation(selectedAnnotation.id);
            }}
          >
            🗑 Delete
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onSelectAnnotation(null);
            }}
          >
            Done
          </Button>
        </div>
      ) : null}

      <div
        className="relative overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-white shadow-2xl"
        style={{ width: pageW, height: pageH }}
      >
        <canvas ref={canvasRef} style={{ width: pageW, height: pageH, display: 'block' }} />

        {isRendering ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#F6EFE6]/70">
            <Spinner label="Rendering PDF page..." />
          </div>
        ) : null}

        {/* Word-style PDF Existing Text Overlay Layer */}
        <div className="pointer-events-none absolute inset-0 z-20">
          {textBlocks.map((blk) => {
            const isEdited = blk.editedText !== blk.originalText;
            const isSelected = blk.id === selectedTextBlockId;
            const canClickText = activeTool === 'edit-text' || activeTool === 'select';
            const scaledFontPx = Math.max(8, Math.round(blk.fontSize * zoom));

            return (
              <div
                key={blk.id}
                onPointerDown={(e) => {
                  if (canClickText) {
                    e.stopPropagation();
                  }
                }}
                style={{
                  position: 'absolute',
                  left: `${String(blk.x * 100)}%`,
                  top: `${String(blk.y * 100)}%`,
                  ...(isSelected || isEdited || blk.isDeleted
                    ? {
                        minWidth: `${String(blk.width * 100)}%`,
                        minHeight: `${String(Math.max(2.2, blk.height * 100))}%`,
                      }
                    : {
                        width: `${String(Math.max(2, blk.width * 100))}%`,
                        height: `${String(Math.max(2.2, blk.height * 100))}%`,
                      }),
                  maxWidth: `${String(Math.max(15, (1 - blk.x) * 100 - 2.5))}%`,
                  pointerEvents: canClickText ? 'auto' : 'none',
                }}
              >
                {isSelected ? (
                  <div
                    className="relative z-40 rounded border border-[var(--color-accent-primary)] shadow-lg"
                    style={{ backgroundColor: blk.bgColor, padding: 0 }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <div
                      className="absolute left-0 z-50 flex items-center gap-1 whitespace-nowrap rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-brand-dark)] px-1.5 py-0.5 text-[11px] shadow-xl"
                      style={
                        blk.y < 0.08 ? { top: 'calc(100% + 4px)' } : { bottom: 'calc(100% + 4px)' }
                      }
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateTextBlock(currentPageIndex, blk.id, {
                            editedText: editingBlockDraft,
                            isDeleted: editingBlockDraft.length === 0,
                          });
                          onSelectTextBlock(null);
                        }}
                        className="rounded bg-[var(--color-accent-primary)] px-2 py-0.5 font-semibold text-white"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateTextBlock(currentPageIndex, blk.id, {
                            editedText: '',
                            isDeleted: true,
                          });
                          onSelectTextBlock(null);
                        }}
                        className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white"
                      >
                        Erase Line
                      </button>
                      {isEdited || blk.isDeleted ? (
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreTextBlock(currentPageIndex, blk.id);
                            onSelectTextBlock(null);
                          }}
                          className="rounded bg-neutral-700 px-2 py-0.5 text-white"
                        >
                          Revert
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTextBlock(null);
                        }}
                        className="rounded px-1.5 py-0.5 text-neutral-300"
                      >
                        Cancel
                      </button>
                    </div>
                    {!editingBlockDraft.includes('\n') && !blk.originalText.includes('\n') ? (
                      <input
                        ref={inlineInputRef}
                        type="text"
                        value={editingBlockDraft}
                        placeholder={
                          blk.source === 'visual' ? 'Type replacement text...' : 'Edit text...'
                        }
                        onChange={(e) => {
                          setEditingBlockDraft(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && e.shiftKey) {
                            e.preventDefault();
                            setEditingBlockDraft((prev) => `${prev}\n`);
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            onUpdateTextBlock(currentPageIndex, blk.id, {
                              editedText: editingBlockDraft,
                              isDeleted: editingBlockDraft.length === 0,
                            });
                            onSelectTextBlock(null);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            onSelectTextBlock(null);
                          }
                        }}
                        aria-label="Edit PDF text content"
                        style={{
                          width: Math.max(96, blk.width * pageW + 18),
                          height: Math.max(16, Math.round(blk.height * pageH + 2)),
                          fontSize: scaledFontPx,
                          fontFamily: cssFontFamily(blk.fontFamily),
                          fontWeight: blk.isBold ? 'bold' : 'normal',
                          fontStyle: blk.isItalic ? 'italic' : 'normal',
                          color: blk.color,
                          backgroundColor: 'transparent',
                          border: 'none',
                          padding: '0 2px',
                          margin: 0,
                          outline: 'none',
                          lineHeight: 1.05,
                        }}
                      />
                    ) : (
                      <textarea
                        ref={inlineTextareaRef}
                        value={editingBlockDraft}
                        placeholder={
                          blk.source === 'visual' ? 'Type replacement text...' : 'Edit text...'
                        }
                        onChange={(e) => {
                          setEditingBlockDraft(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            onUpdateTextBlock(currentPageIndex, blk.id, {
                              editedText: editingBlockDraft,
                              isDeleted: editingBlockDraft.length === 0,
                            });
                            onSelectTextBlock(null);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            onSelectTextBlock(null);
                          }
                        }}
                        rows={Math.max(1, editingBlockDraft.split('\n').length)}
                        aria-label="Edit PDF text content"
                        style={{
                          width: Math.max(120, blk.width * pageW + 18),
                          fontSize: scaledFontPx,
                          fontFamily: cssFontFamily(blk.fontFamily),
                          fontWeight: blk.isBold ? 'bold' : 'normal',
                          fontStyle: blk.isItalic ? 'italic' : 'normal',
                          color: blk.color,
                          backgroundColor: 'transparent',
                          padding: '0 2px',
                          outline: 'none',
                          resize: 'both',
                          lineHeight: 1.12,
                        }}
                      />
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={
                      blk.originalText
                        ? `Edit existing text: ${blk.originalText.slice(0, 40)}`
                        : `Replace detected region on page ${String(currentPageIndex + 1)}`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      const btnRect = e.currentTarget.getBoundingClientRect();
                      const boxW = Math.max(1, btnRect.width || blk.width * pageW);
                      const relClickX =
                        Number.isFinite(e.clientX) && btnRect.width > 0
                          ? clamp01((e.clientX - btnRect.left) / boxW)
                          : 0;
                      const initialDraft = blk.isDeleted ? '' : blk.editedText;
                      pendingCaretIndexRef.current = computeClickCaretIndex({
                        text: initialDraft,
                        relClickXInBox: relClickX,
                        boxWidthPx: boxW,
                        fontSizePx: scaledFontPx,
                        fontFamily: blk.fontFamily,
                        isBold: blk.isBold,
                        isItalic: blk.isItalic,
                      });
                      if (blk.source === 'visual' && !blk.isDeleted && blk.editedText === '') {
                        pendingVisualAnchorRef.current = {
                          pageIndex: currentPageIndex,
                          x: blk.x,
                          y: blk.y,
                          width: blk.width,
                          height: blk.height,
                          relClickX,
                        };
                      } else {
                        pendingVisualAnchorRef.current = null;
                      }
                      setNewTextPrompt(null);
                      setEditingBlockDraft(initialDraft);
                      onSelectTextBlock(blk.id);
                    }}
                    title={blk.isDeleted ? 'Erased (click to restore or edit)' : undefined}
                    className={`block h-full w-full text-left transition-colors ${
                      blk.isDeleted
                        ? 'hover:border hover:border-dashed hover:border-red-400/75'
                        : activeTool === 'edit-text'
                          ? 'border border-dashed border-[#9A3412]/55 hover:border-[#9A3412] hover:bg-[#9A3412]/10'
                          : ''
                    }`}
                    style={{
                      cursor: activeTool === 'edit-text' ? 'text' : 'pointer',
                      lineHeight: 1.15,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      backgroundColor: isEdited || blk.isDeleted ? blk.bgColor : 'transparent',
                      color: blk.color,
                      fontSize: scaledFontPx,
                      fontFamily: cssFontFamily(blk.fontFamily),
                      fontWeight: blk.isBold ? 'bold' : 'normal',
                      fontStyle: blk.isItalic ? 'italic' : 'normal',
                    }}
                  >
                    {blk.isDeleted ? '' : isEdited ? blk.editedText : ''}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Drawing & Annotations Interaction Layer */}
        <div
          ref={overlayRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 10,
            touchAction: touchBehavior,
            cursor: cursorStyle,
            pointerEvents: 'auto',
          }}
        >
          <svg
            width={pageW}
            height={pageH}
            style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
          >
            {pageAnnotations.map((ann) => {
              const isSelected = ann.id === selectedAnnotationId;
              if (ann.type === 'draw') {
                const pts = ann.points
                  .map((p) => `${String(p.x * pageW)},${String(p.y * pageH)}`)
                  .join(' ');
                return (
                  <polyline
                    key={ann.id}
                    points={pts}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={ann.width * zoom}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={isSelected ? { filter: 'drop-shadow(0 0 4px #9A3412)' } : undefined}
                  />
                );
              }
              if (ann.type === 'rectangle') {
                if (ann.strokeWidth === 0 && ann.fillColor) {
                  return null;
                }
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * pageW}
                    y={ann.y * pageH}
                    width={ann.width * pageW}
                    height={ann.height * pageH}
                    fill={ann.fillColor ?? 'none'}
                    opacity={ann.opacity}
                    stroke={isSelected ? '#9A3412' : ann.strokeWidth > 0 ? ann.color : 'none'}
                    strokeWidth={
                      ann.strokeWidth > 0 ? ann.strokeWidth * zoom : isSelected ? 1.5 : 0
                    }
                    strokeDasharray={isSelected ? '5,3' : undefined}
                  />
                );
              }
              if (ann.type === 'circle') {
                return (
                  <ellipse
                    key={ann.id}
                    cx={(ann.x + ann.width / 2) * pageW}
                    cy={(ann.y + ann.height / 2) * pageH}
                    rx={(ann.width / 2) * pageW}
                    ry={(ann.height / 2) * pageH}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={ann.strokeWidth * zoom}
                    strokeDasharray={isSelected ? '5,3' : undefined}
                  />
                );
              }
              if (ann.type === 'highlight') {
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * pageW}
                    y={ann.y * pageH}
                    width={ann.width * pageW}
                    height={ann.height * pageH}
                    fill={ann.color}
                    opacity={ann.opacity}
                    stroke={isSelected ? '#9A3412' : 'none'}
                    strokeWidth={1.5}
                  />
                );
              }
              if (ann.type === 'underline') {
                const y = (ann.y + ann.height) * pageH;
                return (
                  <line
                    key={ann.id}
                    x1={ann.x * pageW}
                    y1={y}
                    x2={(ann.x + ann.width) * pageW}
                    y2={y}
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth) * zoom}
                  />
                );
              }
              if (ann.type === 'strikethrough') {
                const y = (ann.y + ann.height / 2) * pageH;
                return (
                  <line
                    key={ann.id}
                    x1={ann.x * pageW}
                    y1={y}
                    x2={(ann.x + ann.width) * pageW}
                    y2={y}
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth) * zoom}
                  />
                );
              }
              if (ann.type === 'arrow') {
                const x1 = ann.x * pageW;
                const y1 = ann.y * pageH;
                const x2 = (ann.x + ann.width) * pageW;
                const y2 = (ann.y + ann.height) * pageH;
                const markerId = `arrow-${ann.id}`;
                return (
                  <g key={ann.id}>
                    <defs>
                      <marker
                        id={markerId}
                        markerWidth="10"
                        markerHeight="7"
                        refX="9"
                        refY="3.5"
                        orient="auto"
                      >
                        <polygon points="0 0, 10 3.5, 0 7" fill={ann.color} />
                      </marker>
                    </defs>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={ann.color}
                      strokeWidth={Math.max(1.5, ann.strokeWidth) * zoom}
                      markerEnd={`url(#${markerId})`}
                    />
                  </g>
                );
              }
              if (ann.type === 'stamp') {
                const lbl = stampLabel(ann.stampType);
                const clr = stampColor(ann.stampType);
                const rw = (lbl.length * 10 + 18) * zoom;
                const rh = 26 * zoom;
                return (
                  <g key={ann.id}>
                    <rect
                      x={ann.x * pageW}
                      y={ann.y * pageH}
                      width={rw}
                      height={rh}
                      fill="none"
                      stroke={clr}
                      strokeWidth={2 * zoom}
                      rx={3}
                    />
                    <text
                      x={ann.x * pageW + 8 * zoom}
                      y={ann.y * pageH + 18 * zoom}
                      fill={clr}
                      fontSize={14 * zoom}
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      {lbl}
                    </text>
                  </g>
                );
              }
              return null;
            })}

            {/* Active live freehand stroke preview */}
            {isDrawing && activeTool === 'draw' && drawingPoints.length > 1 ? (
              <polyline
                points={drawingPoints
                  .map((p) => `${String(p.x * pageW)},${String(p.y * pageH)}`)
                  .join(' ')}
                fill="none"
                stroke={activeColor}
                strokeWidth={activeStrokeWidth * zoom}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}

            {/* Active live shape drag preview */}
            {isDrawing && shapeStart && shapeCurrent ? (
              activeTool === 'arrow' ? (
                <line
                  x1={shapeStart.x * pageW}
                  y1={shapeStart.y * pageH}
                  x2={shapeCurrent.x * pageW}
                  y2={shapeCurrent.y * pageH}
                  stroke={activeColor}
                  strokeWidth={activeStrokeWidth * zoom}
                  strokeDasharray="4,2"
                />
              ) : (
                <rect
                  x={Math.min(shapeStart.x, shapeCurrent.x) * pageW}
                  y={Math.min(shapeStart.y, shapeCurrent.y) * pageH}
                  width={Math.abs(shapeCurrent.x - shapeStart.x) * pageW}
                  height={Math.abs(shapeCurrent.y - shapeStart.y) * pageH}
                  fill={activeTool === 'highlight' ? '#FACC15' : 'none'}
                  opacity={activeTool === 'highlight' ? 0.35 : 1}
                  stroke={activeTool === 'highlight' ? '#F59E0B' : activeColor}
                  strokeWidth={2}
                  strokeDasharray="4,2"
                />
              )
            ) : null}
            {/* Live whiteout / replace-word region preview */}
            {regionDrag &&
            (Math.abs(regionDrag.current.x - regionDrag.start.x) >= 0.014 ||
              Math.abs(regionDrag.current.y - regionDrag.start.y) >= 0.01) ? (
              <rect
                x={Math.min(regionDrag.start.x, regionDrag.current.x) * pageW}
                y={Math.min(regionDrag.start.y, regionDrag.current.y) * pageH}
                width={Math.abs(regionDrag.current.x - regionDrag.start.x) * pageW}
                height={Math.abs(regionDrag.current.y - regionDrag.start.y) * pageH}
                fill={
                  regionDrag.mode === 'whiteout' ? 'rgba(255,255,255,0.85)' : 'rgba(154,52,18,0.18)'
                }
                stroke="#9A3412"
                strokeWidth={2}
                strokeDasharray="4,2"
              />
            ) : null}
          </svg>

          {/* Image & Text Annotations (crisp HTML overlays so re-editing and moving are effortless) */}
          {pageAnnotations.map((ann) => {
            const isSelected = ann.id === selectedAnnotationId;
            if (ann.type === 'image') {
              return (
                <div
                  key={ann.id}
                  style={{
                    position: 'absolute',
                    left: `${String(ann.x * 100)}%`,
                    top: `${String(ann.y * 100)}%`,
                    width: `${String(ann.width * 100)}%`,
                    height: `${String(ann.height * 100)}%`,
                    outline: isSelected ? '2px dashed #9A3412' : 'none',
                  }}
                >
                  <img
                    src={ann.dataUrl}
                    alt="Inserted PDF image"
                    draggable={false}
                    className="h-full w-full object-contain"
                  />
                </div>
              );
            }
            if (ann.type === 'text') {
              if (editingNewTextId === ann.id) {
                return (
                  <textarea
                    key={ann.id}
                    value={editingNewTextDraft}
                    onChange={(e) => {
                      setEditingNewTextDraft(e.target.value);
                    }}
                    onBlur={() => {
                      if (editingNewTextDraft.trim()) {
                        onUpdateAnnotation(ann.id, { text: editingNewTextDraft.trimEnd() }, true);
                      }
                      setEditingNewTextId(null);
                    }}
                    autoFocus
                    style={{
                      position: 'absolute',
                      left: `${String(ann.x * 100)}%`,
                      top: `${String(ann.y * 100)}%`,
                      fontSize: ann.fontSize * zoom,
                      fontFamily: cssFontFamily(ann.fontFamily),
                      fontWeight: ann.fontWeight,
                      fontStyle: ann.fontStyle,
                      color: ann.color,
                      background: 'rgba(255,255,255,0.92)',
                      border: '2px solid #9A3412',
                      borderRadius: 4,
                      padding: '2px 4px',
                      minWidth: 120,
                      zIndex: 35,
                    }}
                  />
                );
              }
              return (
                <div
                  key={ann.id}
                  style={{
                    position: 'absolute',
                    left: `${String(ann.x * 100)}%`,
                    top: `${String(ann.y * 100)}%`,
                    ...(ann.bgColor && ann.coverWidth && ann.coverHeight
                      ? {
                          minWidth: ann.coverWidth * pageW,
                          minHeight: ann.coverHeight * pageH,
                          backgroundColor: ann.bgColor,
                        }
                      : {}),
                    fontSize: ann.fontSize * zoom,
                    fontFamily: cssFontFamily(ann.fontFamily),
                    fontWeight: ann.fontWeight,
                    fontStyle: ann.fontStyle,
                    color: ann.color,
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.25,
                    outline: isSelected ? '2px dashed #9A3412' : 'none',
                    padding: '1px 3px',
                    borderRadius: 3,
                  }}
                >
                  {ann.text}
                </div>
              );
            }
            return null;
          })}
        </div>

        {/* Whiteout Erase Masks Layer above textBlocks so Erase works over BOTH PDF pixels & edited blocks */}
        <svg
          width={pageW}
          height={pageH}
          className="pointer-events-none absolute inset-0"
          style={{ zIndex: 25, overflow: 'visible' }}
        >
          {pageAnnotations
            .filter(
              (ann): ann is ShapeAnnotation =>
                ann.type === 'rectangle' && ann.strokeWidth === 0 && Boolean(ann.fillColor),
            )
            .map((mask) => (
              <rect
                key={mask.id}
                x={mask.x * pageW}
                y={mask.y * pageH}
                width={mask.width * pageW}
                height={mask.height * pageH}
                fill={mask.fillColor ?? '#FFFFFF'}
                opacity={mask.opacity}
              />
            ))}
        </svg>

        {/* Inline Add-New-Text Prompt (topmost stacking context z-40 so typing works over any page) */}
        {newTextPrompt ? (
          <div
            style={{
              position: 'absolute',
              left: `${String(Math.min(82, newTextPrompt.relX * 100))}%`,
              top: `${String(Math.min(88, newTextPrompt.relY * 100))}%`,
              zIndex: 40,
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
          >
            <div
              className="absolute left-0 z-50 flex items-center gap-1 whitespace-nowrap rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-brand-dark)] px-1.5 py-0.5 text-xs shadow-xl"
              style={
                newTextPrompt.relY < 0.08
                  ? { top: 'calc(100% + 4px)' }
                  : { bottom: 'calc(100% + 4px)' }
              }
            >
              <button
                type="button"
                onClick={commitNewText}
                className="rounded bg-[var(--color-accent-primary)] px-2 py-0.5 font-semibold text-white"
              >
                {newTextPrompt.bgColor ? 'Replace Text' : 'Add'}
              </button>
              {newTextPrompt.bgColor ? (
                <button
                  type="button"
                  onClick={commitWhiteoutOnly}
                  className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white"
                >
                  Erase Only
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setNewTextPrompt(null);
                  setNewTextValue('');
                }}
                className="rounded px-1.5 py-0.5 text-neutral-300"
              >
                Cancel
              </button>
            </div>
            <input
              ref={newTextInputRef}
              type="text"
              value={newTextValue}
              onChange={(e) => {
                setNewTextValue(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitNewText();
                }
                if (e.key === 'Escape') {
                  setNewTextPrompt(null);
                  setNewTextValue('');
                }
              }}
              placeholder="Type text..."
              style={{
                minWidth: newTextPrompt.coverWidth
                  ? Math.max(84, newTextPrompt.coverWidth * pageW + 8)
                  : 120,
                height: newTextPrompt.coverHeight
                  ? Math.max(18, Math.round(newTextPrompt.coverHeight * pageH + 2))
                  : Math.max(
                      22,
                      Math.round((newTextPrompt.suggestedFontSize ?? activeFontSize) * zoom * 1.3),
                    ),
                fontSize: (newTextPrompt.suggestedFontSize ?? activeFontSize) * zoom,
                fontFamily: cssFontFamily(activeFontFamily),
                fontWeight: activeBold ? 'bold' : 'normal',
                fontStyle: activeItalic ? 'italic' : 'normal',
                color:
                  activeColor !== '#111827' && activeColor !== '#1C1917'
                    ? activeColor
                    : (newTextPrompt.suggestedColor ?? activeColor),
                background: newTextPrompt.bgColor ?? 'rgba(255,255,255,0.95)',
                border: '1.5px solid #9A3412',
                borderRadius: 3,
                padding: '0 4px',
                outline: 'none',
                lineHeight: 1.05,
              }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
