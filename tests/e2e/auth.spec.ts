import { expect, test } from '@playwright/test';

test.describe('PDF OLIR Auth & Workspace Shell', () => {
  test('unauthenticated visitor is redirected to Google login screen', async ({ page }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'AUTH_REQUIRED', message: 'Authentication is required.' },
        }),
      });
    });

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /sign in to your workspace/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible();
  });

  test('authenticated user sees dashboard, navigates to profile, and signs out', async ({
    page,
  }) => {
    let loggedOut = false;

    await page.route('**/api/v1/auth/me', async (route) => {
      if (loggedOut) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            error: { code: 'AUTH_REQUIRED', message: 'Authentication is required.' },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            id: '11111111-1111-1111-1111-111111111111',
            email: 'e2e@pdfolir.in',
            display_name: 'E2E User',
            given_name: 'E2E',
            family_name: 'User',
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
              name: "E2E User's Workspace",
              slug: 'e2e-user-ws',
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
            user_agent: 'Playwright',
            is_current: true,
          },
          csrf_token: 'e2e-csrf',
        }),
      });
    });

    await page.route('**/api/v1/users/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '11111111-1111-1111-1111-111111111111',
          email: 'e2e@pdfolir.in',
          display_name: 'E2E User',
          given_name: 'E2E',
          family_name: 'User',
          avatar_url: null,
          locale: 'en-IN',
          timezone: 'Asia/Kolkata',
          platform_role: 'user',
          status: 'active',
          email_verified: true,
          created_at: '2026-11-25T00:00:00Z',
          last_login_at: '2026-11-25T05:00:00Z',
        }),
      });
    });

    await page.route('**/api/v1/auth/sessions', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ sessions: [] }),
      });
    });

    await page.route('**/api/v1/auth/logout', async (route) => {
      loggedOut = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Logged out successfully.' }),
      });
    });

    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /welcome, e2e user/i })).toBeVisible();

    await page.getByRole('link', { name: /profile & security/i }).click();
    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByRole('heading', { name: /profile & security/i })).toBeVisible();

    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
