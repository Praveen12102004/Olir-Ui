import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '@/app/router/ProtectedRoute';
import { PublicOnlyRoute } from '@/app/router/PublicOnlyRoute';
import { AuthProvider, LoginPage } from '@/modules/auth';
import { DashboardPage } from '@/modules/dashboard';
import { ROUTES } from '@/shared/constants/routes';

function renderAppWithRouter(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route
              path={ROUTES.LOGIN}
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path={ROUTES.DASHBOARD}
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('Auth flow and ProtectedRoute states', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated user to /login and shows mapped callback error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'AUTH_REQUIRED', message: 'Authentication is required.' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAppWithRouter('/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to your workspace/i })).toBeVisible();
    });

    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'AUTH_GOOGLE_UNAVAILABLE',
            message: 'Unable to reach Google authentication.',
          },
        }),
        { status: 502, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Unable to reach Google authentication.');
    });
  });

  it('renders authenticated dashboard and personal workspace when /auth/me succeeds', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: '11111111-1111-1111-1111-111111111111',
            email: 'ananya@pdfolir.in',
            display_name: 'Ananya Rao',
            given_name: 'Ananya',
            family_name: 'Rao',
            avatar_url: null,
            locale: 'en-IN',
            timezone: 'Asia/Kolkata',
            platform_role: 'user',
            status: 'active',
            email_verified: true,
            created_at: '2026-11-25T00:00:00Z',
            last_login_at: '2026-11-25T05:00:00Z',
          },
          organisations: [
            {
              id: '22222222-2222-2222-2222-222222222222',
              name: "Ananya Rao's Workspace",
              slug: 'ananya-rao-abc123',
              organisation_type: 'personal',
              status: 'active',
              role: 'owner',
              joined_at: '2026-11-25T00:00:00Z',
              created_at: '2026-11-25T00:00:00Z',
            },
          ],
          session: {
            id: '33333333-3333-3333-3333-333333333333',
            created_at: '2026-11-25T05:00:00Z',
            last_seen_at: '2026-11-25T05:00:00Z',
            expires_at: '2026-12-02T05:00:00Z',
            ip_address: '127.0.0.1',
            user_agent: 'Vitest',
            is_current: true,
          },
          csrf_token: 'csrf-token-value',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAppWithRouter('/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /welcome, ananya rao/i })).toBeVisible();
    });
    expect(screen.getAllByText("Ananya Rao's Workspace").length).toBeGreaterThan(0);
    expect(screen.getByText('ananya@pdfolir.in')).toBeVisible();
  });

  it('displays server error alert with retry when /auth/me fails with 503', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Database temporarily unavailable.' },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAppWithRouter('/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Database temporarily unavailable.');
    });
    expect(screen.getByRole('button', { name: /retry/i })).toBeVisible();
  });

  it('submits username/password login and navigates authenticated admin to dashboard', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'AUTH_REQUIRED', message: 'Authentication is required.' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: '11111111-1111-1111-1111-111111111111',
              email: 'admin@pdfolir.local',
              display_name: 'Admin User',
              given_name: 'Admin',
              family_name: 'User',
              avatar_url: null,
              locale: 'en-IN',
              timezone: 'UTC',
              platform_role: 'admin',
              status: 'active',
              email_verified: true,
              created_at: '2026-11-25T00:00:00Z',
              last_login_at: '2026-11-25T06:00:00Z',
            },
            organisations: [
              {
                id: '22222222-2222-2222-2222-222222222222',
                name: "Admin User's Workspace",
                slug: 'admin-user-ws',
                organisation_type: 'personal',
                status: 'active',
                role: 'owner',
                joined_at: '2026-11-25T00:00:00Z',
                created_at: '2026-11-25T00:00:00Z',
              },
            ],
            session: {
              id: '33333333-3333-3333-3333-333333333333',
              created_at: '2026-11-25T06:00:00Z',
              last_seen_at: '2026-11-25T06:00:00Z',
              expires_at: '2026-12-02T06:00:00Z',
              ip_address: '127.0.0.1',
              user_agent: 'Vitest',
              is_current: true,
            },
            csrf_token: 'csrf-token-value',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    renderAppWithRouter('/login');

    await waitFor(() => {
      expect(screen.getByLabelText('Username')).toBeVisible();
    });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Username'), 'adminuser');
    await user.type(screen.getByLabelText('Password'), 'SyntheticPass!123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /welcome, admin user/i })).toBeVisible();
    });
    expect(screen.getByText('Platform Admin')).toBeVisible();
  });
});
