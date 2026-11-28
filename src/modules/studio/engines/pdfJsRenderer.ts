import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfjsWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

let workerConfigured = false;

function ensureWorkerConfigured(): void {
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
    workerConfigured = true;
  }
}

export async function loadPdfJsDocument(pdfBytes: Uint8Array): Promise<pdfjsLib.PDFDocumentProxy> {
  ensureWorkerConfigured();
  const clonedCopy = new Uint8Array(pdfBytes);
  const loadingTask = pdfjsLib.getDocument({
    data: clonedCopy,
    isEvalSupported: false,
  });
  return loadingTask.promise;
}

export async function renderPdfPageToCanvas(params: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  canvas: HTMLCanvasElement;
  scale: number;
}): Promise<{ cancel: () => void; done: Promise<void> }> {
  const page = await params.pdfDoc.getPage(params.pageNumber);
  const viewport = page.getViewport({ scale: params.scale });
  const context = params.canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas 2D rendering context is unavailable.');
  }
  params.canvas.width = Math.max(1, Math.floor(viewport.width));
  params.canvas.height = Math.max(1, Math.floor(viewport.height));

  const renderTask = page.render({
    canvasContext: context,
    viewport,
  });

  return {
    cancel: () => {
      renderTask.cancel();
    },
    done: renderTask.promise,
  };
}
