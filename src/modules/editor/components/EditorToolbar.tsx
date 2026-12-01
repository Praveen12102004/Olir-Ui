import { useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/shared/components/ui';
import type {
  EditorFontFamily,
  EditorTool,
  PageNumberConfig,
  StampType,
  WatermarkConfig,
} from '../types/editor';

export interface EditorToolbarProps {
  activeTool: EditorTool;
  activeColor: string;
  activeFontSize: number;
  activeFontFamily: EditorFontFamily;
  activeBold: boolean;
  activeItalic: boolean;
  activeStrokeWidth: number;
  activeStampType: StampType;
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
  canUndo: boolean;
  canRedo: boolean;
  onToolChange: (tool: EditorTool) => void;
  onColorChange: (color: string) => void;
  onFontSizeChange: (size: number) => void;
  onFontFamilyChange: (family: EditorFontFamily) => void;
  onBoldChange: (bold: boolean) => void;
  onItalicChange: (italic: boolean) => void;
  onStrokeWidthChange: (width: number) => void;
  onStampTypeChange: (stampType: StampType) => void;
  onInsertImageFile: (file: File) => void;
  onWatermarkChange: (wm: WatermarkConfig) => void;
  onPageNumbersChange: (pn: PageNumberConfig) => void;
  onClearPage: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

interface ToolDef {
  id: EditorTool;
  label: string;
  icon: string;
  shortLabel: string;
}

const ALL_TOOLS: ToolDef[] = [
  { id: 'edit-text', label: 'Edit / Replace Words', icon: 'Aa', shortLabel: 'Edit Text' },
  { id: 'text', label: 'Add Text Box', icon: 'T', shortLabel: 'Add Text' },
  { id: 'select', label: 'Select / Scroll', icon: '↖', shortLabel: 'Select' },
  { id: 'draw', label: 'Freehand / Sign', icon: '✏', shortLabel: 'Draw' },
  { id: 'highlight', label: 'Highlight', icon: '🖍', shortLabel: 'Highlight' },
  { id: 'underline', label: 'Underline', icon: 'U', shortLabel: 'Underline' },
  { id: 'strikethrough', label: 'Strikethrough', icon: 'S', shortLabel: 'Strike' },
  { id: 'rectangle', label: 'Rectangle', icon: '□', shortLabel: 'Box' },
  { id: 'circle', label: 'Circle / Ellipse', icon: '○', shortLabel: 'Circle' },
  { id: 'arrow', label: 'Arrow', icon: '→', shortLabel: 'Arrow' },
  { id: 'stamp', label: 'Stamp', icon: '🔖', shortLabel: 'Stamp' },
  { id: 'eraser', label: 'Erase / Whiteout', icon: '✕', shortLabel: 'Erase' },
];

const MOBILE_PRIMARY: EditorTool[] = ['edit-text', 'text', 'select', 'draw', 'highlight'];

const COLOR_PRESETS = [
  '#1C1917',
  '#9A3412',
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#EC4899',
  '#FFFFFF',
];

const STAMP_TYPES: StampType[] = ['approved', 'rejected', 'confidential', 'draft', 'final'];

export function EditorToolbar({
  activeTool,
  activeColor,
  activeFontSize,
  activeFontFamily,
  activeBold,
  activeItalic,
  activeStrokeWidth,
  activeStampType,
  watermark,
  pageNumbers,
  canUndo,
  canRedo,
  onToolChange,
  onColorChange,
  onFontSizeChange,
  onFontFamilyChange,
  onBoldChange,
  onItalicChange,
  onStrokeWidthChange,
  onStampTypeChange,
  onInsertImageFile,
  onWatermarkChange,
  onPageNumbersChange,
  onClearPage,
  onUndo,
  onRedo,
}: EditorToolbarProps) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onInsertImageFile(file);
      e.target.value = '';
    }
  };

  const renderInspectorControls = (compactMobile = false) => (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Color
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {COLOR_PRESETS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              onClick={() => {
                onColorChange(c);
              }}
              className={`h-7 w-7 rounded-full border-2 transition-transform ${
                activeColor === c
                  ? 'scale-110 border-[var(--color-accent-primary)]'
                  : 'border-[var(--color-border-strong)]'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
          <input
            type="color"
            aria-label="Custom color"
            value={activeColor}
            onChange={(e) => {
              onColorChange(e.target.value);
            }}
            className="h-7 w-7 cursor-pointer rounded border border-[var(--color-border-strong)] bg-transparent p-0"
          />
        </div>
      </div>

      {activeTool === 'text' || activeTool === 'edit-text' ? (
        <div className="space-y-3 border-t border-[var(--color-border-default)] pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Typography
          </p>
          <select
            aria-label="Font family"
            value={activeFontFamily}
            onChange={(e) => {
              onFontFamilyChange(e.target.value as EditorFontFamily);
            }}
            className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
          >
            <option value="helvetica">Helvetica (Sans)</option>
            <option value="times">Times Roman (Serif)</option>
            <option value="courier">Courier (Monospace)</option>
          </select>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--color-text-secondary)]">
              Size: {String(activeFontSize)}pt
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label="Decrease font size"
                onClick={() => {
                  onFontSizeChange(Math.max(8, activeFontSize - 2));
                }}
                className="min-h-[32px] min-w-[32px] rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-peach)]/40"
              >
                -
              </button>
              <button
                type="button"
                aria-label="Increase font size"
                onClick={() => {
                  onFontSizeChange(Math.min(64, activeFontSize + 2));
                }}
                className="min-h-[32px] min-w-[32px] rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-peach)]/40"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={activeBold}
              onClick={() => {
                onBoldChange(!activeBold);
              }}
              className={`min-h-[36px] flex-1 rounded border text-xs font-bold ${
                activeBold
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
              }`}
            >
              B
            </button>
            <button
              type="button"
              aria-pressed={activeItalic}
              onClick={() => {
                onItalicChange(!activeItalic);
              }}
              className={`min-h-[36px] flex-1 rounded border text-xs italic ${
                activeItalic
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
              }`}
            >
              I
            </button>
          </div>
        </div>
      ) : null}

      {activeTool === 'draw' ||
      activeTool === 'rectangle' ||
      activeTool === 'circle' ||
      activeTool === 'arrow' ||
      activeTool === 'underline' ||
      activeTool === 'strikethrough' ? (
        <div className="space-y-2 border-t border-[var(--color-border-default)] pt-3">
          <label className="block text-xs text-[var(--color-text-secondary)]">
            Stroke Width: {String(activeStrokeWidth)}px
          </label>
          <input
            type="range"
            min={1}
            max={12}
            value={activeStrokeWidth}
            onChange={(e) => {
              onStrokeWidthChange(Number(e.target.value));
            }}
            className="w-full accent-[var(--color-accent-primary)]"
          />
        </div>
      ) : null}

      {activeTool === 'stamp' ? (
        <div className="space-y-2 border-t border-[var(--color-border-default)] pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Stamp Text
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STAMP_TYPES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  onStampTypeChange(st);
                }}
                className={`rounded border px-2 py-1 text-[11px] font-semibold uppercase ${
                  activeStampType === st
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-2 border-t border-[var(--color-border-default)] pt-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Insert &amp; Document Options
        </p>

        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          onClick={() => imageInputRef.current?.click()}
        >
          🖼 Add Image / Logo
        </Button>

        <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2.5">
          <label className="flex items-center justify-between text-xs font-medium text-[var(--color-text-primary)]">
            <span>Watermark</span>
            <input
              type="checkbox"
              checked={watermark.enabled}
              onChange={(e) => {
                onWatermarkChange({ ...watermark, enabled: e.target.checked });
              }}
              className="h-4 w-4 accent-[var(--color-accent-primary)]"
            />
          </label>
          {watermark.enabled ? (
            <input
              type="text"
              value={watermark.text}
              aria-label="Watermark text"
              onChange={(e) => {
                onWatermarkChange({ ...watermark, text: e.target.value });
              }}
              placeholder="Watermark text"
              className="w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
            />
          ) : null}
        </div>

        <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2.5">
          <label className="flex items-center justify-between text-xs font-medium text-[var(--color-text-primary)]">
            <span>Page Numbers</span>
            <input
              type="checkbox"
              checked={pageNumbers.enabled}
              onChange={(e) => {
                onPageNumbersChange({ ...pageNumbers, enabled: e.target.checked });
              }}
              className="h-4 w-4 accent-[var(--color-accent-primary)]"
            />
          </label>
          {pageNumbers.enabled ? (
            <select
              aria-label="Page number position"
              value={pageNumbers.position}
              onChange={(e) => {
                onPageNumbersChange({
                  ...pageNumbers,
                  position: e.target.value as PageNumberConfig['position'],
                });
              }}
              className="w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
            >
              <option value="bottom-center">Bottom Center</option>
              <option value="bottom-right">Bottom Right</option>
              <option value="top-right">Top Right</option>
            </select>
          ) : null}
        </div>

        {!compactMobile ? (
          <Button size="sm" variant="danger" className="w-full" onClick={onClearPage}>
            Clear Page Edits
          </Button>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleImagePick}
        className="sr-only"
        aria-label="Upload image to embed into PDF"
      />

      {/* Desktop Left Tools + Right Properties */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:gap-4 lg:rounded-[var(--radius-lg)] lg:border lg:border-[var(--color-border-default)] lg:bg-[var(--color-bg-surface)] lg:p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Editor Tools
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              aria-label="Undo"
              disabled={!canUndo}
              onClick={onUndo}
              className="min-h-[32px] min-w-[32px] rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-sm text-[var(--color-text-primary)] disabled:opacity-35"
            >
              ↩
            </button>
            <button
              type="button"
              aria-label="Redo"
              disabled={!canRedo}
              onClick={onRedo}
              className="min-h-[32px] min-w-[32px] rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-sm text-[var(--color-text-primary)] disabled:opacity-35"
            >
              ↪
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {ALL_TOOLS.map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onToolChange(tool.id);
                }}
                className={`flex min-h-[40px] items-center gap-2 rounded-[var(--radius-md)] border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] font-semibold text-[var(--color-accent-primary-text)]'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                <span className={tool.id === 'underline' ? 'underline' : undefined}>
                  {tool.icon}
                </span>
                <span className="truncate">{tool.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-[var(--color-border-default)] pt-3">
          {renderInspectorControls(false)}
        </div>
      </aside>

      {/* Mobile Bottom Fixed Bar (< lg) */}
      <nav
        aria-label="Mobile PDF editor toolbar"
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center gap-1.5 overflow-x-auto border-t border-[var(--color-border-strong)] bg-[var(--color-bg-surface)]/95 px-2 backdrop-blur lg:hidden"
      >
        <button
          type="button"
          aria-label="Undo"
          disabled={!canUndo}
          onClick={onUndo}
          className="flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-base text-[var(--color-text-primary)] disabled:opacity-35"
        >
          ↩
        </button>

        {MOBILE_PRIMARY.map((toolId) => {
          const tool = ALL_TOOLS.find((t) => t.id === toolId);
          if (!tool) return null;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                onToolChange(tool.id);
              }}
              className={`flex h-11 min-w-[54px] shrink-0 flex-col items-center justify-center rounded-[var(--radius-md)] border px-2 text-[11px] font-medium ${
                active
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] font-semibold text-[var(--color-accent-primary-text)]'
                  : 'border-transparent text-[var(--color-text-secondary)]'
              }`}
            >
              <span className="text-sm leading-none">{tool.icon}</span>
              <span className="mt-0.5 leading-none">{tool.shortLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          aria-label="Insert image"
          onClick={() => imageInputRef.current?.click()}
          className="flex h-11 min-w-[52px] shrink-0 flex-col items-center justify-center rounded-[var(--radius-md)] px-2 text-[11px] text-[var(--color-text-secondary)]"
        >
          <span className="text-sm leading-none">🖼</span>
          <span className="mt-0.5 leading-none">Image</span>
        </button>

        <button
          type="button"
          aria-label="More editor tools"
          onClick={() => {
            setMobileSheetOpen((v) => !v);
          }}
          className={`flex h-11 min-w-[52px] shrink-0 flex-col items-center justify-center rounded-[var(--radius-md)] border px-2 text-[11px] font-medium ${
            mobileSheetOpen
              ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-text)]'
              : 'border-[var(--color-border-strong)] text-[var(--color-text-primary)]'
          }`}
        >
          <span className="text-sm leading-none">⋯</span>
          <span className="mt-0.5 leading-none">More</span>
        </button>
      </nav>

      {/* Mobile Slide-Up Bottom Sheet */}
      {mobileSheetOpen ? (
        <div
          role="dialog"
          aria-label="All editing tools and options"
          className="fixed inset-x-0 bottom-16 z-40 flex max-h-[65vh] flex-col gap-4 overflow-y-auto rounded-t-2xl border-t border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-4 shadow-2xl lg:hidden"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              All Tools &amp; Styles
            </h2>
            <button
              type="button"
              onClick={() => {
                setMobileSheetOpen(false);
              }}
              className="min-h-[36px] rounded px-3 text-xs font-medium text-[var(--color-text-secondary)]"
            >
              Close ✕
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {ALL_TOOLS.map((tool) => {
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    onToolChange(tool.id);
                    setMobileSheetOpen(false);
                  }}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border px-2 py-2 text-xs font-medium ${
                    active
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] font-semibold text-[var(--color-accent-primary-text)]'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  <span>{tool.icon}</span>
                  <span>{tool.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {renderInspectorControls(true)}

          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!canRedo}
              onClick={onRedo}
              className="flex-1"
            >
              ↪ Redo
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                onClearPage();
                setMobileSheetOpen(false);
              }}
              className="flex-1"
            >
              Clear Page
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
