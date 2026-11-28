/**
 * Bounded concurrency queue for thumbnail fetches so large PDFs (e.g. 150+ pages)
 * never saturate the browser HTTP connection pool and starve user mutations.
 */
const MAX_CONCURRENT_THUMBNAIL_TASKS = 3;

interface QueuedTask<T> {
  signal?: AbortSignal;
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

let activeCount = 0;
const pendingQueue: Array<QueuedTask<unknown>> = [];

function pumpQueue(): void {
  while (activeCount < MAX_CONCURRENT_THUMBNAIL_TASKS && pendingQueue.length > 0) {
    const next = pendingQueue.shift();
    if (!next) {
      return;
    }
    if (next.signal?.aborted) {
      next.reject(new DOMException('Thumbnail request aborted', 'AbortError'));
      continue;
    }

    activeCount += 1;
    next
      .run()
      .then((res) => {
        next.resolve(res);
      })
      .catch((err: unknown) => {
        next.reject(err);
      })
      .finally(() => {
        activeCount = Math.max(0, activeCount - 1);
        pumpQueue();
      });
  }
}

export function enqueueThumbnailTask<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Thumbnail request aborted', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    pendingQueue.push({
      signal,
      run,
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    pumpQueue();
  });
}
