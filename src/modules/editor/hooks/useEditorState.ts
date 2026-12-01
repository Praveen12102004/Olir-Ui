import { useCallback, useReducer } from 'react';
import type {
  Annotation,
  EditorFontFamily,
  EditorHistorySnapshot,
  EditorState,
  EditorTool,
  ExtractedTextBlock,
  PageNumberConfig,
  StampType,
  WatermarkConfig,
} from '../types/editor';

type Action =
  | { type: 'SET_TOOL'; tool: EditorTool }
  | { type: 'SET_COLOR'; color: string }
  | { type: 'SET_FONT_SIZE'; size: number }
  | { type: 'SET_FONT_FAMILY'; family: EditorFontFamily }
  | { type: 'SET_BOLD'; bold: boolean }
  | { type: 'SET_ITALIC'; italic: boolean }
  | { type: 'SET_STROKE_WIDTH'; width: number }
  | { type: 'SET_STAMP_TYPE'; stampType: StampType }
  | { type: 'ADD_ANNOTATION'; annotation: Annotation }
  | { type: 'UPDATE_ANNOTATION'; id: string; updates: Partial<Annotation>; recordHistory?: boolean }
  | { type: 'DELETE_ANNOTATION'; id: string }
  | { type: 'SELECT_ANNOTATION'; id: string | null }
  | { type: 'REGISTER_PAGE_TEXT_BLOCKS'; pageIndex: number; blocks: ExtractedTextBlock[] }
  | { type: 'SELECT_TEXT_BLOCK'; id: string | null }
  | {
      type: 'UPDATE_TEXT_BLOCK';
      pageIndex: number;
      id: string;
      updates: Partial<ExtractedTextBlock>;
    }
  | { type: 'RESTORE_TEXT_BLOCK'; pageIndex: number; id: string }
  | { type: 'SET_WATERMARK'; watermark: WatermarkConfig }
  | { type: 'SET_PAGE_NUMBERS'; pageNumbers: PageNumberConfig }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'CLEAR_PAGE'; pageIndex: number }
  | { type: 'RESET_ALL' }
  | { type: 'SET_PAGE'; pageIndex: number };

const initialState: EditorState = {
  activeTool: 'edit-text',
  activeColor: '#111827',
  activeFontSize: 15,
  activeFontFamily: 'helvetica',
  activeBold: false,
  activeItalic: false,
  activeStrokeWidth: 2,
  activeStampType: 'approved',
  annotations: [],
  textBlocksByPage: {},
  selectedAnnotationId: null,
  selectedTextBlockId: null,
  undoStack: [],
  redoStack: [],
  currentPageIndex: 0,
  watermark: {
    enabled: false,
    text: 'CONFIDENTIAL',
    opacity: 0.2,
    fontSize: 44,
    color: '#9A3412',
    angleDegrees: 35,
  },
  pageNumbers: {
    enabled: false,
    format: 'page-of',
    position: 'bottom-center',
    fontSize: 11,
    color: '#374151',
  },
};

function takeSnapshot(state: EditorState): EditorHistorySnapshot {
  return {
    annotations: state.annotations,
    textBlocksByPage: state.textBlocksByPage,
  };
}

function editorReducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case 'SET_TOOL':
      return {
        ...state,
        activeTool: action.tool,
        selectedAnnotationId: null,
        selectedTextBlockId: null,
      };

    case 'SET_COLOR':
      return { ...state, activeColor: action.color };

    case 'SET_FONT_SIZE':
      return { ...state, activeFontSize: action.size };

    case 'SET_FONT_FAMILY':
      return { ...state, activeFontFamily: action.family };

    case 'SET_BOLD':
      return { ...state, activeBold: action.bold };

    case 'SET_ITALIC':
      return { ...state, activeItalic: action.italic };

    case 'SET_STROKE_WIDTH':
      return { ...state, activeStrokeWidth: action.width };

    case 'SET_STAMP_TYPE':
      return { ...state, activeStampType: action.stampType };

    case 'ADD_ANNOTATION':
      return {
        ...state,
        undoStack: [...state.undoStack, takeSnapshot(state)],
        redoStack: [],
        annotations: [...state.annotations, action.annotation],
        selectedAnnotationId: action.annotation.id.startsWith('mask-')
          ? null
          : action.annotation.id,
      };

    case 'UPDATE_ANNOTATION':
      return {
        ...state,
        undoStack: action.recordHistory
          ? [...state.undoStack, takeSnapshot(state)]
          : state.undoStack,
        redoStack: action.recordHistory ? [] : state.redoStack,
        annotations: state.annotations.map((ann) =>
          ann.id === action.id ? ({ ...ann, ...action.updates } as Annotation) : ann,
        ),
      };

    case 'DELETE_ANNOTATION':
      return {
        ...state,
        undoStack: [...state.undoStack, takeSnapshot(state)],
        redoStack: [],
        annotations: state.annotations.filter((ann) => ann.id !== action.id),
        selectedAnnotationId:
          state.selectedAnnotationId === action.id ? null : state.selectedAnnotationId,
      };

    case 'SELECT_ANNOTATION':
      return {
        ...state,
        selectedAnnotationId: action.id,
        selectedTextBlockId: action.id ? null : state.selectedTextBlockId,
      };

    case 'REGISTER_PAGE_TEXT_BLOCKS': {
      // Preserve user edits or already-extracted native/OCR text blocks,
      // while allowing real OCR / native extraction to upgrade pure visual placeholders cleanly.
      const existing = state.textBlocksByPage[action.pageIndex];
      if (existing !== undefined) {
        const existingIsPristinePlaceholder =
          existing.length === 0 ||
          existing.every(
            (b) => b.source === 'visual' && !b.isDeleted && b.editedText === b.originalText,
          );
        const incomingHasRecognizedText = action.blocks.some(
          (b) => b.source !== 'visual' && b.originalText.trim().length > 0,
        );
        if (!existingIsPristinePlaceholder || !incomingHasRecognizedText) {
          return state;
        }
      }
      return {
        ...state,
        textBlocksByPage: {
          ...state.textBlocksByPage,
          [action.pageIndex]: action.blocks,
        },
      };
    }

    case 'SELECT_TEXT_BLOCK':
      return {
        ...state,
        selectedTextBlockId: action.id,
        selectedAnnotationId: action.id ? null : state.selectedAnnotationId,
      };

    case 'UPDATE_TEXT_BLOCK': {
      const currentList = state.textBlocksByPage[action.pageIndex] ?? [];
      return {
        ...state,
        undoStack: [...state.undoStack, takeSnapshot(state)],
        redoStack: [],
        textBlocksByPage: {
          ...state.textBlocksByPage,
          [action.pageIndex]: currentList.map((blk) =>
            blk.id === action.id ? { ...blk, ...action.updates } : blk,
          ),
        },
      };
    }

    case 'RESTORE_TEXT_BLOCK': {
      const currentList = state.textBlocksByPage[action.pageIndex] ?? [];
      return {
        ...state,
        undoStack: [...state.undoStack, takeSnapshot(state)],
        redoStack: [],
        textBlocksByPage: {
          ...state.textBlocksByPage,
          [action.pageIndex]: currentList.map((blk) =>
            blk.id === action.id ? { ...blk, editedText: blk.originalText, isDeleted: false } : blk,
          ),
        },
      };
    }

    case 'SET_WATERMARK':
      return { ...state, watermark: action.watermark };

    case 'SET_PAGE_NUMBERS':
      return { ...state, pageNumbers: action.pageNumbers };

    case 'UNDO': {
      const prev = state.undoStack[state.undoStack.length - 1];
      if (!prev) {
        return state;
      }
      return {
        ...state,
        annotations: prev.annotations,
        textBlocksByPage: prev.textBlocksByPage,
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, takeSnapshot(state)],
        selectedAnnotationId: null,
        selectedTextBlockId: null,
      };
    }

    case 'REDO': {
      const next = state.redoStack[state.redoStack.length - 1];
      if (!next) {
        return state;
      }
      return {
        ...state,
        annotations: next.annotations,
        textBlocksByPage: next.textBlocksByPage,
        redoStack: state.redoStack.slice(0, -1),
        undoStack: [...state.undoStack, takeSnapshot(state)],
        selectedAnnotationId: null,
        selectedTextBlockId: null,
      };
    }

    case 'CLEAR_PAGE': {
      const pageBlocks = state.textBlocksByPage[action.pageIndex];
      const resetBlocks = pageBlocks
        ? pageBlocks.map((b) => ({ ...b, editedText: b.originalText, isDeleted: false }))
        : undefined;
      return {
        ...state,
        undoStack: [...state.undoStack, takeSnapshot(state)],
        redoStack: [],
        annotations: state.annotations.filter((ann) => ann.pageIndex !== action.pageIndex),
        textBlocksByPage:
          resetBlocks !== undefined
            ? { ...state.textBlocksByPage, [action.pageIndex]: resetBlocks }
            : state.textBlocksByPage,
        selectedAnnotationId: null,
        selectedTextBlockId: null,
      };
    }

    case 'RESET_ALL':
      return { ...initialState };

    case 'SET_PAGE':
      return {
        ...state,
        currentPageIndex: action.pageIndex,
        selectedAnnotationId: null,
        selectedTextBlockId: null,
      };
  }
}

export interface EditorActions {
  setTool: (tool: EditorTool) => void;
  setColor: (color: string) => void;
  setFontSize: (size: number) => void;
  setFontFamily: (family: EditorFontFamily) => void;
  setBold: (bold: boolean) => void;
  setItalic: (italic: boolean) => void;
  setStrokeWidth: (width: number) => void;
  setStampType: (stampType: StampType) => void;
  addAnnotation: (ann: Annotation) => void;
  updateAnnotation: (id: string, updates: Partial<Annotation>, recordHistory?: boolean) => void;
  deleteAnnotation: (id: string) => void;
  selectAnnotation: (id: string | null) => void;
  registerPageTextBlocks: (pageIndex: number, blocks: ExtractedTextBlock[]) => void;
  selectTextBlock: (id: string | null) => void;
  updateTextBlock: (pageIndex: number, id: string, updates: Partial<ExtractedTextBlock>) => void;
  restoreTextBlock: (pageIndex: number, id: string) => void;
  setWatermark: (watermark: WatermarkConfig) => void;
  setPageNumbers: (pageNumbers: PageNumberConfig) => void;
  undo: () => void;
  redo: () => void;
  clearPage: (pageIndex: number) => void;
  resetAll: () => void;
  setPage: (pageIndex: number) => void;
}

export function useEditorState(): EditorState & EditorActions {
  const [state, dispatch] = useReducer(editorReducer, initialState);

  const setTool = useCallback((tool: EditorTool) => {
    dispatch({ type: 'SET_TOOL', tool });
  }, []);
  const setColor = useCallback((color: string) => {
    dispatch({ type: 'SET_COLOR', color });
  }, []);
  const setFontSize = useCallback((size: number) => {
    dispatch({ type: 'SET_FONT_SIZE', size });
  }, []);
  const setFontFamily = useCallback((family: EditorFontFamily) => {
    dispatch({ type: 'SET_FONT_FAMILY', family });
  }, []);
  const setBold = useCallback((bold: boolean) => {
    dispatch({ type: 'SET_BOLD', bold });
  }, []);
  const setItalic = useCallback((italic: boolean) => {
    dispatch({ type: 'SET_ITALIC', italic });
  }, []);
  const setStrokeWidth = useCallback((width: number) => {
    dispatch({ type: 'SET_STROKE_WIDTH', width });
  }, []);
  const setStampType = useCallback((stampType: StampType) => {
    dispatch({ type: 'SET_STAMP_TYPE', stampType });
  }, []);
  const addAnnotation = useCallback((annotation: Annotation) => {
    dispatch({ type: 'ADD_ANNOTATION', annotation });
  }, []);
  const updateAnnotation = useCallback(
    (id: string, updates: Partial<Annotation>, recordHistory = false) => {
      dispatch({ type: 'UPDATE_ANNOTATION', id, updates, recordHistory });
    },
    [],
  );
  const deleteAnnotation = useCallback((id: string) => {
    dispatch({ type: 'DELETE_ANNOTATION', id });
  }, []);
  const selectAnnotation = useCallback((id: string | null) => {
    dispatch({ type: 'SELECT_ANNOTATION', id });
  }, []);
  const registerPageTextBlocks = useCallback((pageIndex: number, blocks: ExtractedTextBlock[]) => {
    dispatch({ type: 'REGISTER_PAGE_TEXT_BLOCKS', pageIndex, blocks });
  }, []);
  const selectTextBlock = useCallback((id: string | null) => {
    dispatch({ type: 'SELECT_TEXT_BLOCK', id });
  }, []);
  const updateTextBlock = useCallback(
    (pageIndex: number, id: string, updates: Partial<ExtractedTextBlock>) => {
      dispatch({ type: 'UPDATE_TEXT_BLOCK', pageIndex, id, updates });
    },
    [],
  );
  const restoreTextBlock = useCallback((pageIndex: number, id: string) => {
    dispatch({ type: 'RESTORE_TEXT_BLOCK', pageIndex, id });
  }, []);
  const setWatermark = useCallback((watermark: WatermarkConfig) => {
    dispatch({ type: 'SET_WATERMARK', watermark });
  }, []);
  const setPageNumbers = useCallback((pageNumbers: PageNumberConfig) => {
    dispatch({ type: 'SET_PAGE_NUMBERS', pageNumbers });
  }, []);
  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
  }, []);
  const redo = useCallback(() => {
    dispatch({ type: 'REDO' });
  }, []);
  const clearPage = useCallback((pageIndex: number) => {
    dispatch({ type: 'CLEAR_PAGE', pageIndex });
  }, []);
  const resetAll = useCallback(() => {
    dispatch({ type: 'RESET_ALL' });
  }, []);
  const setPage = useCallback((pageIndex: number) => {
    dispatch({ type: 'SET_PAGE', pageIndex });
  }, []);

  return {
    ...state,
    setTool,
    setColor,
    setFontSize,
    setFontFamily,
    setBold,
    setItalic,
    setStrokeWidth,
    setStampType,
    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
    selectAnnotation,
    registerPageTextBlocks,
    selectTextBlock,
    updateTextBlock,
    restoreTextBlock,
    setWatermark,
    setPageNumbers,
    undo,
    redo,
    clearPage,
    resetAll,
    setPage,
  };
}
