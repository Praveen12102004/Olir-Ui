import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/modules/auth/hooks/authContext';
import { AdminDashboardPage } from '@/modules/admin';
import { PublicToolPage } from '@/modules/tools';
import { AdminRoute } from '@/app/router/AdminRoute';
import { SponsorBookingPage } from '@/modules/home';
import { AdSlot } from '@/shared/components/common';

function buildAuthCtx(role: 'user' | 'admin'): AuthContextValue {
  return {
    status: 'authenticated',
    user: {
      id: 'u-1',
      email: 'praveen@pdfolir.example',
      display_name: 'Praveen',
      given_name: 'Praveen',
      family_name: null,
      avatar_url: null,
      locale: 'en-IN',
      timezone: 'UTC',
      platform_role: role,
      status: 'active',
      email_verified: true,
      created_at: '2026-01-01T00:00:00Z',
      last_login_at: null,
    },
    organisations: [
      {
        id: 'org-1',
        name: 'Personal',
        slug: 'personal',
        organisation_type: 'personal',
        status: 'active',
        role: 'owner',
        joined_at: '2026-01-01T00:00:00Z',
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
    session: {
      id: 'sess-1',
      created_at: '2026-01-01T00:00:00Z',
      expires_at: '2026-12-01T00:00:00Z',
      last_seen_at: '2026-01-01T00:00:00Z',
      ip_address: null,
      user_agent: 'Vitest',
      is_current: true,
    },
    error: null,
    isSessionExpired: false,
    clearSessionExpired: vi.fn(),
    loginWithPassword: vi.fn(),
    isLoggingInPassword: false,
    passwordLoginError: null,
    loginWithGoogle: vi.fn(),
    isLoggingIn: false,
    loginError: null,
    logout: vi.fn(),
    isLoggingOut: false,
    refetchSession: vi.fn().mockResolvedValue(undefined),
  };
}

describe('Phase A/B/C/D Public Worker Tools, Live AdSlot, and Admin RBAC', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks non-admin from /admin via AdminRoute and renders metrics/ads for platform_role=admin', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.includes('/api/v1/admin/overview')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              total_users: 12,
              total_organisations: 12,
              total_documents: 34,
              total_jobs: 56,
              completed_jobs: 54,
              failed_jobs: 2,
              published_reviews: 4,
              active_ad_campaigns: 1,
              total_ad_impressions: 90,
              total_ad_clicks: 11,
              total_leads: 7,
              new_leads: 3,
              qualified_leads: 2,
              leads_pipeline_cents: 250000,
              total_revenue_cents: 145000,
              ad_estimated_revenue_cents: 45000,
              direct_revenue_cents: 100000,
              pending_revenue_cents: 15000,
              active_custom_features: 2,
              maintenance_mode: false,
              ads_global_enabled: true,
              top_tools: [{ tool_key: 'compress_pdf', job_count: 20 }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/leads')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                {
                  id: 'lead-1',
                  name: 'Priya Enterprise',
                  email: 'priya@acme.example',
                  company: 'Acme Legal',
                  interest_type: 'sponsor',
                  message: 'Interested in download slot sponsorship',
                  source_path: '/',
                  estimated_deal_cents: 120000,
                  status: 'new',
                  created_at: '2026-11-26T00:00:00Z',
                  updated_at: '2026-11-26T00:00:00Z',
                },
              ],
              total: 7,
              new_count: 3,
              qualified_count: 2,
              pipeline_value_cents: 250000,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/revenue')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              total_revenue_cents: 145000,
              direct_received_cents: 100000,
              direct_pending_cents: 15000,
              ad_estimated_cents: 45000,
              monthly_recurring_cents: 50000,
              items: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/controls/settings')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              maintenance_mode: false,
              maintenance_message: null,
              public_uploads_enabled: true,
              public_reviews_enabled: true,
              public_leads_enabled: true,
              zero_knowledge_shares_enabled: true,
              ads_global_enabled: true,
              ad_slot_starting_enabled: true,
              ad_slot_processing_enabled: true,
              ad_slot_download_enabled: true,
              updated_at: '2026-11-26T00:00:00Z',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/controls/features')) {
        return Promise.resolve(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.includes('/api/v1/admin/controls/users')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], total: 0 }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.includes('/api/v1/admin/reviews')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], total_published: 0, average_rating: 0 }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.includes('/api/v1/admin/partner-keys')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                {
                  id: 'pk-1',
                  company_name: 'DocuFlow Corp',
                  contact_email: 'api@docuflow.example',
                  use_case: 'Automate monthly invoices',
                  key_prefix: 'pk_live_abcd',
                  plan_tier: 'growth_metered',
                  approval_status: 'pending',
                  monthly_price_cents: 4900,
                  rate_limit_per_minute: 120,
                  requests_count: 0,
                  last_used_at: null,
                  approved_at: null,
                  created_at: '2026-11-26T00:00:00Z',
                },
              ],
              total: 1,
              pending_count: 1,
              approved_count: 0,
              total_requests: 0,
              monthly_committed_cents: 0,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            advertisers: [],
            campaigns: [
              {
                id: 'camp-pending-1',
                advertiser_id: 'adv-1',
                advertiser_name: 'CloudVault Co',
                title: 'CloudVault Starting Slot',
                placement: 'starting',
                status: 'pending_approval',
                approval_status: 'pending',
                priority: 10,
                headline: 'Encrypt Before Cloud Sync',
                body_text: 'Zero-trust storage sponsorship awaiting admin approval.',
                cta_label: 'Explore CloudVault',
                badge_text: 'SPONSORED',
                target_url: 'https://cloudvault.example.org',
                cpm_cents: 500,
                cpc_cents: 50,
                flat_fee_cents: 15000,
                impressions: 0,
                clicks: 0,
                ctr_percent: 0,
                estimated_revenue_cents: 0,
                created_at: '2026-11-26T00:00:00Z',
              },
            ],
            total_impressions: 90,
            total_clicks: 11,
            overall_ctr_percent: 12.22,
            total_estimated_revenue_cents: 45000,
            pending_approvals_count: 1,
            rotation_interval_seconds: 8,
            ads_global_enabled: true,
            slot_states: { starting: true, processing: true, download: true },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });

    // Non-admin redirected away
    const memberView = render(
      <QueryClientProvider client={qc}>
        <AuthContext.Provider value={buildAuthCtx('user')}>
          <MemoryRouter initialEntries={['/admin']}>
            <Routes>
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminDashboardPage />
                  </AdminRoute>
                }
              />
              <Route path="/dashboard" element={<div>Member Dashboard Redirect</div>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    expect(screen.getByText('Member Dashboard Redirect')).toBeVisible();
    memberView.unmount();

    // Admin allowed cleanly
    render(
      <QueryClientProvider client={qc}>
        <AuthContext.Provider value={buildAuthCtx('admin')}>
          <MemoryRouter initialEntries={['/admin']}>
            <AdminRoute>
              <AdminDashboardPage />
            </AdminRoute>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('PDFOLIR Leads, Revenue, Controls & Ad Maintenance')).toBeVisible();
      expect(screen.getByText('compress_pdf')).toBeVisible();
      expect(screen.getByText('$1450.00')).toBeVisible();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: /leads & pipeline/i }));
    await waitFor(() => {
      expect(screen.getByText('Priya Enterprise')).toBeVisible();
    });

    await user.click(screen.getByRole('tab', { name: /revenue ledger/i }));
    await waitFor(() => {
      expect(screen.getByText('Record Sponsor or Enterprise Revenue')).toBeVisible();
    });

    await user.click(screen.getByRole('tab', { name: /add features/i }));
    await waitFor(() => {
      expect(screen.getByText('Add New Feature / Override Built-In')).toBeVisible();
    });

    await user.click(screen.getByRole('tab', { name: /all controls & users/i }));
    await waitFor(() => {
      expect(screen.getByText('Global Operational Kill-Switches')).toBeVisible();
      expect(screen.getByText(/Clean-Room IP & Copyright Safety Verified/i)).toBeVisible();
    });

    await user.click(screen.getByRole('tab', { name: /ad maintenance/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Master Ad Kill-Switch, Placement Controls & Loop Timing/i),
      ).toBeVisible();
      expect(screen.getAllByText('Encrypt Before Cloud Sync').length).toBeGreaterThanOrEqual(1);
    });

    await user.click(screen.getByRole('tab', { name: /api keys/i }));
    await waitFor(() => {
      expect(screen.getByText('Partner B2B API Key Governance')).toBeVisible();
      expect(screen.getByText('DocuFlow Corp')).toBeVisible();
      expect(screen.getByRole('button', { name: /Approve & Issue Key/i })).toBeVisible();
    });
  });

  it('hides AdSlot automatically when backend reports ads_enabled=false during ad maintenance', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          placement: 'processing',
          active_creative: null,
          ads_enabled: false,
          maintenance_mode: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    render(<AdSlot placement="processing" />);
    await waitFor(() => {
      expect(screen.queryByLabelText('Advertisement slot: processing')).toBeNull();
    });
  });

  it('renders live creative from /api/v1/ads/slot and supports server-backed Protect PDF execution', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.includes('/api/v1/ads/slot/')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              placement: 'starting',
              active_creative: {
                campaign_id: 'c-1',
                creative_id: 'cr-1',
                advertiser_name: 'FastCloud',
                placement: 'starting',
                headline: 'Zero-Tracking Document Sponsor',
                body_text: 'Funding 100% free global PDF tools cleanly.',
                cta_label: 'Visit Sponsor',
                target_url: 'https://example.org',
                badge_text: 'SPONSORED',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/pdf/public/execute')) {
        const fakeEncryptedPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
        return Promise.resolve(
          new Response(fakeEncryptedPdf, {
            status: 200,
            headers: {
              'Content-Type': 'application/pdf',
              'Content-Disposition': 'attachment; filename="secret_protected.pdf"',
              'X-PDFOLIR-Result': JSON.stringify({
                duration_ms: 15,
                page_count: 1,
                details: { algorithm: 'AES-256' },
              }),
            },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ message: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/tool/protect-pdf']}>
        <Routes>
          <Route path="/tool/:toolSlug" element={<PublicToolPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Zero-Tracking Document Sponsor')).toBeVisible();
    });

    const validPdf = new File(['%PDF-1.4\n%%EOF'], 'secret.pdf', { type: 'application/pdf' });
    await user.upload(screen.getByLabelText<HTMLInputElement>('Select PDF files'), validPdf);
    await user.type(screen.getByLabelText(/open password/i), 'Pass1234!');
    await user.click(screen.getByRole('button', { name: /encrypt pdf now/i }));

    await waitFor(() => {
      expect(screen.getByText('Encrypted cleanly with AES-256.')).toBeVisible();
      expect(screen.getByRole('button', { name: /download secret_protected\.pdf/i })).toBeVisible();
    });

    render(<AdSlot placement="starting" />);
    await waitFor(() => {
      expect(screen.getAllByRole('link', { name: 'Visit Sponsor' }).length).toBeGreaterThanOrEqual(
        1,
      );
    });
  });

  it('cycles multiple approved companies simultaneously in AdSlot loop and submits Sponsor bookings to Pending Admin Approval', async () => {
    const impressionCalls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.includes('/api/v1/ads/slot/')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              placement: 'starting',
              active_creative: {
                campaign_id: 'c-alpha',
                creative_id: 'cr-alpha',
                advertiser_name: 'Alpha Docs',
                placement: 'starting',
                headline: 'Alpha Cloud Storage',
                body_text: 'Company One sponsor message.',
                cta_label: 'Try Alpha',
                target_url: 'https://alpha.example.org',
                badge_text: 'SPONSORED',
              },
              loop_creatives: [
                {
                  campaign_id: 'c-alpha',
                  creative_id: 'cr-alpha',
                  advertiser_name: 'Alpha Docs',
                  placement: 'starting',
                  headline: 'Alpha Cloud Storage',
                  body_text: 'Company One sponsor message.',
                  cta_label: 'Try Alpha',
                  target_url: 'https://alpha.example.org',
                  badge_text: 'SPONSORED',
                },
                {
                  campaign_id: 'c-beta',
                  creative_id: 'cr-beta',
                  advertiser_name: 'Beta Security',
                  placement: 'starting',
                  headline: 'Beta Key Vault',
                  body_text: 'Company Two sponsor message.',
                  cta_label: 'Try Beta',
                  target_url: 'https://beta.example.org',
                  badge_text: 'PARTNER',
                },
              ],
              rotation_interval_seconds: 8,
              total_active_in_slot: 2,
              ads_enabled: true,
              maintenance_mode: false,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/ads/impressions')) {
        impressionCalls.push(typeof init?.body === 'string' ? init.body : '');
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }
      if (url.includes('/api/v1/ads/sponsor-requests')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              advertiser_id: 'adv-new',
              campaign_ids: ['camp-new'],
              approval_status: 'pending',
              message: 'Queued in Pending Admin Approval.',
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/partner-keys/request')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'pk-new',
              company_name: 'Gamma ERP',
              contact_email: 'dev@gamma.example',
              use_case: null,
              key_prefix: 'pk_pending',
              plan_tier: 'growth_metered',
              approval_status: 'pending',
              monthly_price_cents: 4900,
              rate_limit_per_minute: 120,
              requests_count: 0,
              last_used_at: null,
              approved_at: null,
              created_at: '2026-11-26T00:00:00Z',
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/sponsor']}>
        <SponsorBookingPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Alpha Cloud Storage')).toBeVisible();
      expect(screen.getByText('Loop 1/2')).toBeVisible();
    });

    await user.click(screen.getByRole('button', { name: 'Next sponsor ad' }));
    await waitFor(() => {
      expect(screen.getByText('Beta Key Vault')).toBeVisible();
      expect(screen.getByText('Loop 2/2')).toBeVisible();
    });
    expect(impressionCalls.some((b) => b.includes('c-beta'))).toBe(true);

    await user.type(screen.getByLabelText(/Company \/ Brand Name/i), 'Nova Storage');
    await user.type(screen.getByLabelText(/^Contact Email$/i), 'ads@novastorage.example');
    await user.type(screen.getByLabelText(/Ad Headline/i), 'Nova Private Backup');
    await user.type(
      screen.getByLabelText(/Target Landing URL/i),
      'https://novastorage.example.org',
    );
    await user.type(
      screen.getByLabelText(/Ad Copy/i),
      'Backup enterprise PDFs securely with zero tracking.',
    );
    await user.click(screen.getByRole('button', { name: /Submit Ad for Admin Approval/i }));

    await waitFor(() => {
      expect(screen.getByText(/Queued in Pending Admin Approval/i)).toBeVisible();
    });
  });
});
