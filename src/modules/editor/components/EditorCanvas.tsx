import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdfPageToCanvas } from '@/modules/studio/engines/pdfJsRenderer';
import { Button, Spinner } from '@/shared/components/ui';
import { extractEditableTextBlocks } from '../engines/pdfTextExtractor';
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
  return {
    x: clamp01((e.clientX - rect.left) / w),
    y: clamp01((e.clientY - rect.top) / h),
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
      return '#8B5CF6';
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
}: EditorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const newTextInputRef = useRef<HTMLTextAreaElement | null>(null);
  const inlineTextEditRef = useRef<HTMLTextAreaElement | null>(null);
  const onPageSizeDetectedRef = useRef(onPageSizeDetected);
  const onTextBlocksExtractedRef = useRef(onTextBlocksExtracted);

  useEffect(() => {
    onPageSizeDetectedRef.current = onPageSizeDetected;
    onTextBlocksExtractedRef.current = onTextBlocksExtracted;
  }, [onPageSizeDetected, onTextBlocksExtracted]);

  const [displaySize, setDisplaySize] = useState({ width: 595, height: 842 });
  const [isRendering, setIsRendering] = useState(false);

  // Interactive new annotation states
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [shapeStart, setShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [shapeCurrent, setShapeCurrent] = useState<{ x: number; y: number } | null>(null);
  const [newTextPrompt, setNewTextPrompt] = useState<{ relX: number; relY: number } | null>(null);
  const [newTextValue, setNewTextValue] = useState('');

  // Editing an existing annotation (text box resize/re-edit or drag-move)
  const [editingNewTextId, setEditingNewTextId] = useState<string | null>(null);
  const [editingNewTextDraft, setEditingNewTextDraft] = useState('');
  const [editingBlockDraft, setEditingBlockDraft] = useState('');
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
        const blocks = await extractEditableTextBlocks({
          pdfDoc,
          pageIndex: currentPageIndex,
          renderScale,
          renderedCanvas: canvas,
        });
        if (!isCancelled()) {
          onTextBlocksExtractedRef.current(currentPageIndex, blocks);
          setIsRendering(false);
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

  useEffect(() => {
    if (newTextPrompt && newTextInputRef.current) {
      newTextInputRef.current.focus();
    }
  }, [newTextPrompt]);

  useEffect(() => {
    if (selectedTextBlockId && inlineTextEditRef.current) {
      inlineTextEditRef.current.focus();
    }
  }, [selectedTextBlockId]);

  const commitNewText = useCallback(() => {
    if (!newTextPrompt || !newTextValue.trim()) {
      setNewTextPrompt(null);
      setNewTextValue('');
      return;
    }
    const ann: TextAnnotation = {
      id: genId('txt'),
      type: 'text',
      x: newTextPrompt.relX,
      y: newTextPrompt.relY,
      text: newTextValue.trimEnd(),
      fontSize: activeFontSize,
      fontFamily: activeFontFamily,
      color: activeColor,
      fontWeight: activeBold ? 'bold' : 'normal',
      fontStyle: activeItalic ? 'italic' : 'normal',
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
        onSelectTextBlock(null);
        setNewTextPrompt({ relX: pt.x, relY: pt.y });
        setNewTextValue('');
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
        const hit = findAnnotationAt(pt, pageAnnotations);
        if (hit) {
          onDeleteAnnotation(hit.id);
        }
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
      onDeleteAnnotation,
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
      if (!isDrawing || !overlay) return;
      const pt = getRelativePoint(e, overlay);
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
      isDrawing,
      activeTool,
      drawingPoints,
      activeColor,
      activeStrokeWidth,
      currentPageIndex,
      shapeStart,
      shapeCurrent,
      onAddAnnotation,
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
        : activeTool === 'eraser'
          ? 'not-allowed'
          : 'crosshair';

  const touchBehavior =
    activeTool === 'select' || activeTool === 'edit-text' ? 'pan-x pan-y' : 'none';

  return (
    <div className="relative flex flex-col items-center">
      {selectedAnnotation ? (
        <div
          className="mb-2 flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-info-border)] bg-[var(--color-bg-elevated)] px-3 py-1.5 text-xs text-white shadow-lg"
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
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/45">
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
                    className="relative z-30 flex flex-col gap-1 rounded border-2 border-[var(--color-accent-primary)] p-1 shadow-xl"
                    style={{ backgroundColor: blk.bgColor }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <textarea
                      ref={inlineTextEditRef}
                      value={editingBlockDraft}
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
                        width: Math.max(140, blk.width * pageW + 24),
                        fontSize: scaledFontPx,
                        fontFamily: cssFontFamily(blk.fontFamily),
                        fontWeight: blk.isBold ? 'bold' : 'normal',
                        fontStyle: blk.isItalic ? 'italic' : 'normal',
                        color: blk.color,
                        backgroundColor: 'transparent',
                        outline: 'none',
                        resize: 'both',
                        lineHeight: 1.2,
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-1 bg-black/90 p-1 rounded text-[11px]">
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
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={`Edit existing text: ${blk.originalText.slice(0, 40)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setNewTextPrompt(null);
                      setEditingBlockDraft(blk.isDeleted ? '' : blk.editedText);
                      onSelectTextBlock(blk.id);
                    }}
                    className={`block h-full w-full text-left transition-colors ${
                      activeTool === 'edit-text'
                        ? 'border border-dashed border-[#8B5CF6]/55 hover:border-[#8B5CF6] hover:bg-[#8B5CF6]/15'
                        : ''
                    }`}
                    style={{
                      lineHeight: 1.15,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      textDecoration: blk.isDeleted ? 'line-through' : 'none',
                      opacity: blk.isDeleted ? 0.35 : 1,
                      backgroundColor: isEdited || blk.isDeleted ? blk.bgColor : 'transparent',
                      color: blk.color,
                      fontSize: scaledFontPx,
                      fontFamily: cssFontFamily(blk.fontFamily),
                      fontWeight: blk.isBold ? 'bold' : 'normal',
                      fontStyle: blk.isItalic ? 'italic' : 'normal',
                    }}
                  >
                    {isEdited || blk.isDeleted
                      ? blk.isDeleted
                        ? blk.originalText
                        : blk.editedText
                      : ''}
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
                    style={isSelected ? { filter: 'drop-shadow(0 0 4px #8B5CF6)' } : undefined}
                  />
                );
              }
              if (ann.type === 'rectangle') {
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * pageW}
                    y={ann.y * pageH}
                    width={ann.width * pageW}
                    height={ann.height * pageH}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={ann.strokeWidth * zoom}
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
                    stroke={isSelected ? '#8B5CF6' : 'none'}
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
                    outline: isSelected ? '2px dashed #8B5CF6' : 'none',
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
                      border: '2px solid #8B5CF6',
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
                    fontSize: ann.fontSize * zoom,
                    fontFamily: cssFontFamily(ann.fontFamily),
                    fontWeight: ann.fontWeight,
                    fontStyle: ann.fontStyle,
                    color: ann.color,
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.25,
                    outline: isSelected ? '2px dashed #8B5CF6' : 'none',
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
            <textarea
              ref={newTextInputRef}
              value={newTextValue}
              onChange={(e) => {
                setNewTextValue(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  commitNewText();
                }
                if (e.key === 'Escape') {
                  setNewTextPrompt(null);
                  setNewTextValue('');
                }
              }}
              placeholder="Type text..."
              rows={2}
              style={{
                minWidth: 150,
                fontSize: activeFontSize * zoom,
                fontFamily: cssFontFamily(activeFontFamily),
                fontWeight: activeBold ? 'bold' : 'normal',
                fontStyle: activeItalic ? 'italic' : 'normal',
                color: activeColor,
                background: 'rgba(255,255,255,0.95)',
                border: '2px solid #8B5CF6',
                borderRadius: 6,
                padding: '4px 6px',
                outline: 'none',
                lineHeight: 1.2,
              }}
            />
            <div className="mt-1 flex gap-1">
              <button
                type="button"
                onClick={commitNewText}
                className="rounded bg-[var(--color-accent-primary)] px-2.5 py-1 text-xs font-semibold text-white"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewTextPrompt(null);
                  setNewTextValue('');
                }}
                className="rounded bg-black/85 px-2.5 py-1 text-xs text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
