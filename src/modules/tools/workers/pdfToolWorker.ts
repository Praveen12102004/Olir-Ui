import { executePurePdfWorkerOp, type PurePdfWorkerRequest } from './purePdfTransformOps';

interface WorkerScopeHandle {
  onmessage: ((event: MessageEvent<PurePdfWorkerRequest>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
}

const workerScope = globalThis as unknown as WorkerScopeHandle;

workerScope.onmessage = (event: MessageEvent<PurePdfWorkerRequest>) => {
  void (async () => {
    try {
      const artifacts = await executePurePdfWorkerOp(event.data);
      const transferables = artifacts.map((art) => art.bytes.buffer);
      workerScope.postMessage({ status: 'ok', artifacts }, transferables);
    } catch (err) {
      workerScope.postMessage({
        status: 'error',
        message: err instanceof Error ? err.message : 'PDF worker transformation failed.',
      });
    }
  })();
};
