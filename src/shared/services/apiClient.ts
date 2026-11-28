import { env } from '@/config/env';
import type { ApiErrorEnvelope } from '@/shared/types/api';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly details: Record<string, unknown> | null;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    requestId?: string | null;
    details?: Record<string, unknown> | null;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId ?? null;
    this.details = params.details ?? null;
  }
}

type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;
let memoryCsrfToken: string | null = null;

export function setUnauthorizedListener(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

export function setMemoryCsrfToken(token: string | null): void {
  memoryCsrfToken = token && token.trim() ? token.trim() : null;
}

export function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const encodedPrefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(encodedPrefix)) {
      return decodeURIComponent(trimmed.slice(encodedPrefix.length));
    }
  }
  return null;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  suppressUnauthorizedEvent?: boolean;
  signal?: AbortSignal;
}

export interface BinaryResponse {
  blob: Blob;
  filename: string | null;
  contentType: string;
  toolResultHeader: string | null;
  responseHeaders?: Headers;
}

export function buildApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${env.VITE_API_BASE_URL}${normalizedPath}`;
}

function parseFilenameFromDisposition(header: string | null): string | null {
  if (!header) {
    return null;
  }
  const match = /filename="([^"]+)"/i.exec(header);
  return match?.[1] ?? null;
}

async function performFetch(
  path: string,
  options: RequestOptions,
  acceptHeader: string,
): Promise<Response> {
  const method = options.method ?? 'GET';
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => {
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  if (options.signal) {
    options.signal.addEventListener(
      'abort',
      () => {
        controller.abort();
      },
      { once: true },
    );
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: acceptHeader,
    ...options.headers,
  };

  if (options.body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (MUTATING_METHODS.has(method)) {
    const csrfToken = readCookie(env.VITE_CSRF_COOKIE_NAME) ?? memoryCsrfToken;
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  const requestBody: BodyInit | undefined = isFormData
    ? (options.body as FormData)
    : options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined;

  try {
    const response = await fetch(buildApiUrl(path), {
      method,
      credentials: 'include',
      headers,
      body: requestBody,
      signal: controller.signal,
    });

    const headerCsrf = response.headers.get('X-CSRF-Token');
    if (headerCsrf) {
      setMemoryCsrfToken(headerCsrf);
    }

    if (!response.ok) {
      if (response.status === 401) {
        setMemoryCsrfToken(null);
        if (!options.suppressUnauthorizedEvent) {
          unauthorizedListener?.();
        }
      }
      const contentType = response.headers.get('content-type') ?? '';
      const isJson = contentType.includes('application/json');
      const payload: unknown = isJson ? await response.json().catch(() => null) : null;
      const envelope = payload as Partial<ApiErrorEnvelope> | null;
      const errorDetail = envelope?.error;
      throw new ApiError({
        status: response.status,
        code: errorDetail?.code ?? `HTTP_${String(response.status)}`,
        message: errorDetail?.message ?? `Request failed with status ${String(response.status)}.`,
        requestId: errorDetail?.request_id ?? response.headers.get('x-request-id'),
        details: errorDetail?.details ?? null,
      });
    }

    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError({
        status: 408,
        code: 'REQUEST_TIMEOUT',
        message: 'The request timed out. Please try again.',
      });
    }
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your connection and try again.',
    });
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await performFetch(path, options, 'application/json');
  if (response.status === 204) {
    return undefined as T;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function apiRequestBinary(
  path: string,
  options: RequestOptions = {},
): Promise<BinaryResponse> {
  const response = await performFetch(
    path,
    { timeoutMs: options.timeoutMs ?? 60_000, ...options },
    '*/*',
  );
  const blob = await response.blob();
  return {
    blob,
    filename: parseFilenameFromDisposition(response.headers.get('content-disposition')),
    contentType: response.headers.get('content-type') ?? 'application/octet-stream',
    toolResultHeader: response.headers.get('x-pdfolir-result'),
    responseHeaders: response.headers,
  };
}

export async function apiExecuteMultipartTool(
  path: string,
  formData: FormData,
  signal?: AbortSignal,
): Promise<{ kind: 'json'; data: unknown } | { kind: 'binary'; response: BinaryResponse }> {
  const response = await performFetch(
    path,
    {
      method: 'POST',
      body: formData,
      timeoutMs: 90_000,
      suppressUnauthorizedEvent: true,
      ...(signal ? { signal } : {}),
    },
    '*/*',
  );
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return { kind: 'json', data: await response.json() };
  }
  const blob = await response.blob();
  return {
    kind: 'binary',
    response: {
      blob,
      filename: parseFilenameFromDisposition(response.headers.get('content-disposition')),
      contentType: contentType || 'application/octet-stream',
      toolResultHeader: response.headers.get('x-pdfolir-result'),
    },
  };
}
