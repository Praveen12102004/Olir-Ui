import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type ApiError,
  apiRequest,
  setMemoryCsrfToken,
  setUnauthorizedListener,
} from '@/shared/services/apiClient';

describe('apiClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setUnauthorizedListener(null);
    setMemoryCsrfToken(null);
    document.cookie = 'pdf_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('attaches credentials and X-CSRF-Token on mutating requests', async () => {
    document.cookie = 'pdf_csrf=csrf-test-token-value; path=/';

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiRequest<{ ok: boolean }>('/api/v1/users/me', {
      method: 'PATCH',
      body: { display_name: 'Alice' },
    });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const callInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(callInit.credentials).toBe('include');
    expect(callInit.headers).toMatchObject({
      'Content-Type': 'application/json',
      'X-CSRF-Token': 'csrf-test-token-value',
    });
  });

  it('parses standardized backend error envelope and notifies unauthorized listener on 401', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedListener(onUnauthorized);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'AUTH_SESSION_EXPIRED',
            message: 'Your session has expired.',
            request_id: 'req-123',
          },
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/api/v1/users/me')).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_SESSION_EXPIRED',
      message: 'Your session has expired.',
      requestId: 'req-123',
    } satisfies Partial<ApiError>);

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('captures X-CSRF-Token in memory for separated cross-origin UI/API calls when cookie is unreadable', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrf_token: 'cross-origin-csrf-1' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': 'cross-origin-csrf-1',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/api/v1/auth/me');
    await apiRequest('/api/v1/users/me', { method: 'PATCH', body: { display_name: 'Maya' } });

    const secondCallInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(secondCallInit.credentials).toBe('include');
    expect(secondCallInit.headers).toMatchObject({
      'X-CSRF-Token': 'cross-origin-csrf-1',
    });
  });
});
