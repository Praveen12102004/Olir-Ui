import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';
import { executePurePdfWorkerOp, type PurePdfWorkerRequest } from './purePdfTransformOps';

/**
 * Dispatch heavy pdf-lib CPU transforms to an isolated dedicated Web Worker thread
 * so main-thread UI animations and progress bars remain 60 FPS, seamlessly falling
 * back in environments without Worker globals (e.g. Vitest/JSDOM).
 */
export async function runPurePdfOffThread(
  req: PurePdfWorkerRequest,
  signal?: AbortSignal,
): Promise<BrowserGeneratedArtifact[]> {
  if (signal?.aborted) {
    throw new Error('Operation cancelled by user.');
  }
  if (typeof Worker === 'undefined') {
    return executePurePdfWorkerOp(req);
  }

  let worker: Worker;
  try {
    worker = new Worker(new URL('./pdfToolWorker.ts', import.meta.url), {
      type: 'module',
    });
  } catch {
    return executePurePdfWorkerOp(req);
  }

  return await new Promise<BrowserGeneratedArtifact[]>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Operation cancelled by user.'));
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    worker.onmessage = (
      event: MessageEvent<
        | { status: 'ok'; artifacts: BrowserGeneratedArtifact[] }
        | { status: 'error'; message: string }
      >,
    ) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (event.data.status === 'ok') {
        resolve(event.data.artifacts);
      } else {
        reject(new Error(event.data.message));
      }
    };

    worker.onerror = (evt) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(evt.message || 'Background PDF Web Worker failed.'));
    };

    worker.postMessage(req);
  });
}
