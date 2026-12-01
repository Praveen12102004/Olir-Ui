export type EditorTool =
  | 'select'
  | 'edit-text'
  | 'text'
  | 'image'
  | 'draw'
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'rectangle'
  | 'circle'
  | 'arrow'
  | 'stamp'
  | 'eraser';

export type StampType = 'approved' | 'rejected' | 'confidential' | 'draft' | 'final';

export type EditorFontFamily = 'helvetica' | 'times' | 'courier';

export interface TextAnnotation {
  id: string;
  type: 'text';
  x: number; // 0..1 relative to page width
  y: number; // 0..1 relative to top of text block relative to page height
  text: string;
  fontSize: number; // in PDF points (~display scale 1x)
  fontFamily: EditorFontFamily;
  color: string;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  bgColor?: string; // opaque paper mask behind text when replacing scanned/image words
  coverWidth?: number; // 0..1 normalized whiteout box width
  coverHeight?: number; // 0..1 normalized whiteout box height
  pageIndex: number;
}

export interface ImageAnnotation {
  id: string;
  type: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
  bytes: Uint8Array;
  pageIndex: number;
}

export interface DrawPath {
  id: string;
  type: 'draw';
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
  pageIndex: number;
}

export interface ShapeAnnotation {
  id: string;
  type: 'rectangle' | 'circle' | 'arrow' | 'highlight' | 'underline' | 'strikethrough';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fillColor?: string;
  opacity: number;
  strokeWidth: number;
  pageIndex: number;
}

export interface StampAnnotation {
  id: string;
  type: 'stamp';
  stampType: StampType;
  x: number;
  y: number;
  pageIndex: number;
}

export type Annotation =
  TextAnnotation | ImageAnnotation | DrawPath | ShapeAnnotation | StampAnnotation;

export interface ExtractedTextBlock {
  id: string;
  pageIndex: number;
  x: number; // normalized 0..1 left
  y: number; // normalized 0..1 top
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  baselineY: number; // normalized 0..1 baseline
  fontSize: number; // approximate PDF points
  fontFamily: EditorFontFamily;
  isBold: boolean;
  isItalic: boolean;
  originalText: string;
  editedText: string;
  color: string;
  bgColor: string;
  isDeleted: boolean;
  source?: 'native' | 'ocr' | 'visual';
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  opacity: number;
  fontSize: number;
  color: string;
  angleDegrees: number;
}

export interface PageNumberConfig {
  enabled: boolean;
  format: 'number' | 'of' | 'page-of';
  position: 'bottom-center' | 'bottom-right' | 'top-right';
  fontSize: number;
  color: string;
}

export interface EditorHistorySnapshot {
  annotations: Annotation[];
  textBlocksByPage: Record<number, ExtractedTextBlock[]>;
}

export interface EditorState {
  activeTool: EditorTool;
  activeColor: string;
  activeFontSize: number;
  activeFontFamily: EditorFontFamily;
  activeBold: boolean;
  activeItalic: boolean;
  activeStrokeWidth: number;
  activeStampType: StampType;
  annotations: Annotation[];
  textBlocksByPage: Record<number, ExtractedTextBlock[]>;
  selectedAnnotationId: string | null;
  selectedTextBlockId: string | null;
  undoStack: EditorHistorySnapshot[];
  redoStack: EditorHistorySnapshot[];
  currentPageIndex: number;
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
}
