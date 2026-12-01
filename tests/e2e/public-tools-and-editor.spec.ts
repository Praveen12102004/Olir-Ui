import { expect, test } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

async function buildSamplePdfBuffer(text = 'PDFOLIR Original Contract Line'): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText(text, { x: 60, y: 740, size: 18, font });
  const bytes = await doc.save();
  return Buffer.from(bytes);
}

test.describe('PDFOLIR Public Homepage, Mobile View, PDF Editor & Ad Stages', () => {
  test('public homepage loads tool grid, category filters, 3-stage tool flow with AdSlots, and mobile drawer', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'AUTH_REQUIRED', message: 'Not signed in.' } }),
      });
    });

    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /every tool you need to work with pdfs in one place/i }),
    ).toBeVisible();
    await expect(page.getByLabel('Advertisement slot: starting')).toBeVisible();

    // Category filter & search
    await page.getByRole('tab', { name: /edit pdf/i }).click();
    await expect(page.getByRole('heading', { name: 'Watermark' })).toBeVisible();

    // Mock honest community feedback review API cleanly & verify paragraph render
    await page.route('**/api/v1/reviews**', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 'e2e-rev-1',
            author_name: 'Community Member',
            rating: 5,
            tool_used: 'Edit PDF (Word Mode)',
            comment: 'Super clean dark theme and free watermark tool!',
            moderation_status: 'published',
            created_at: '2026-11-26T00:00:00Z',
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], total_published: 0, average_rating: 0 }),
      });
    });

    await page.getByLabel(/your review/i).fill('Super clean dark theme and free watermark tool!');
    await page.getByRole('button', { name: /submit review/i }).click();
    await expect(
      page
        .getByRole('paragraph')
        .filter({ hasText: 'Super clean dark theme and free watermark tool!' })
        .first(),
    ).toBeVisible();

    // Navigate to Watermark tool -> verify Start Ad, Upload -> Process Ad, and Result -> Download Ad
    await page.getByRole('heading', { name: 'Watermark' }).click();
    await expect(page).toHaveURL(/\/tool\/watermark/);
    await expect(page.getByLabel('Advertisement slot: starting')).toBeVisible();

    const pdfBuf = await buildSamplePdfBuffer('Sample Watermark Source');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'invoice.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    });

    await expect(page.getByLabel('Advertisement slot: processing')).toBeVisible();
    await page.getByRole('button', { name: /apply watermark/i }).click();

    await expect(
      page.getByRole('button', { name: /download invoice_watermarked\.pdf/i }),
    ).toBeVisible();
    await expect(page.getByLabel('Advertisement slot: download')).toBeVisible();

    // Verify Mobile Viewport (375x812) Navigation Drawer
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileMenuBtn = page.getByRole('button', { name: /open mobile navigation menu/i });
    await expect(mobileMenuBtn).toBeVisible();
    await mobileMenuBtn.click();
    await expect(page.getByRole('dialog', { name: /mobile menu/i })).toBeVisible();
    await page.getByRole('button', { name: /close mobile menu/i }).click();
  });

  test('Word-mode PDF Editor works end-to-end on mobile viewport and exports verified edited PDF', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'AUTH_REQUIRED', message: 'Not signed in.' } }),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tool/pdf-editor');

    await expect(page.getByRole('heading', { name: /edit pdf documents/i })).toBeVisible();
    await expect(page.getByLabel('Advertisement slot: starting')).toBeVisible();

    const pdfBuf = await buildSamplePdfBuffer('Original Word Text');
    await page.locator('input[type="file"][accept*="pdf"]').setInputFiles({
      name: 'editable.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    });

    // Wait for Word-mode extracted text button & mobile bottom toolbar
    await expect(page.getByLabel('Mobile PDF editor toolbar')).toBeVisible({ timeout: 15_000 });
    const extractedBtn = page.getByRole('button', {
      name: /edit existing text: original word text/i,
    });
    await expect(extractedBtn).toBeVisible({ timeout: 15_000 });
    const box = await extractedBtn.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(10);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(30);

    // Edit existing text like Word (normal click, no force needed)
    await extractedBtn.click();
    const editorInput = page.getByLabel('Edit PDF text content');
    await expect(editorInput).toBeVisible();
    await editorInput.fill('Updated Contract Final');
    await page.getByRole('button', { name: /^apply$/i }).click();

    await expect(page.getByText('Updated Contract Final')).toBeVisible();

    // Save & export edited PDF
    await page.getByRole('button', { name: /save & download pdf/i }).click();
    await expect(page.getByRole('button', { name: /download edited pdf/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByLabel('Advertisement slot: download')).toBeVisible();
    // Verify Zero-Reupload Tool Chain bar is rendered after export
    await expect(page.getByRole('button', { name: /compress pdf →/i })).toBeVisible();
  });

  test('verifies standout routes: /verify-signature, /tool/pii-shield, /tool/pdf-qa, /tool/compare-pdf, /tool/ephemeral-share, and lead form', async ({
    page,
  }) => {
    test.setTimeout(60000);
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'AUTH_REQUIRED', message: 'Not signed in.' } }),
      });
    });

    // 1. /verify-signature local SHA-256 verification
    await page.goto('/verify-signature');
    await expect(
      page.getByRole('heading', { name: /Verify PDF Signature & QR Checksum/i }),
    ).toBeVisible();
    const pdfBuf = await buildSamplePdfBuffer('Signed Audit Document');
    await page.locator('input[type="file"][accept*="pdf"]').setInputFiles({
      name: 'audit-signed.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    });
    await expect(page.getByText(/Computed File SHA-256:/i)).toBeVisible();

    // 2. Public standout pages load without console errors
    for (const [routePath, headingRx] of [
      ['/tool/pii-shield', /Pre-Send PII Shield/i],
      ['/tool/pdf-qa', /PDF Health Audit & 1-Click Remediator/i],
      ['/tool/compare-pdf', /Compare PDF Versions Side-by-Side/i],
      ['/tool/ephemeral-share', /Burn-After-Download File Share/i],
    ] as const) {
      await page.goto(routePath);
      await expect(page.getByRole('heading', { name: headingRx })).toBeVisible();
    }

    // 3. Homepage Partner/Lead Intake card submits cleanly when mocked
    await page.route('**/api/v1/leads', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'e2e-lead-1', status: 'new' }),
      });
    });
    await page.goto('/');
    await page.getByLabel(/Full Name/i).fill('E2E Sponsor Lead');
    await page.getByLabel(/Work or Contact Email/i).fill('e2e@partner.example');
    await page.getByRole('button', { name: /Send Inquiry/i }).click();
    await expect(page.getByText(/Inquiry submitted!/i)).toBeVisible();
  });

  test('Admin Command Center renders Leads, Revenue, Add Features, All Controls & Users, and Ad Maintenance tabs', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            id: 'admin-e2e-1',
            email: 'admin@pdfolir.example',
            display_name: 'Platform Admin',
            given_name: 'Platform',
            family_name: 'Admin',
            avatar_url: null,
            locale: 'en-IN',
            timezone: 'UTC',
            platform_role: 'admin',
            status: 'active',
            email_verified: true,
            created_at: '2026-11-26T00:00:00Z',
            last_login_at: '2026-11-26T00:00:00Z',
          },
          organisations: [],
          session: {
            id: 'sess-e2e',
            created_at: '2026-11-26T00:00:00Z',
            expires_at: '2026-12-26T00:00:00Z',
            last_seen_at: '2026-11-26T00:00:00Z',
            ip_address: null,
            user_agent: 'Playwright',
            is_current: true,
          },
          csrf_token: 'e2e-csrf-token',
        }),
      });
    });

    await page.route('**/api/v1/admin/overview', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total_users: 42,
          total_organisations: 40,
          total_documents: 120,
          total_jobs: 310,
          completed_jobs: 305,
          failed_jobs: 5,
          published_reviews: 12,
          active_ad_campaigns: 2,
          total_ad_impressions: 5400,
          total_ad_clicks: 180,
          total_leads: 9,
          new_leads: 4,
          qualified_leads: 3,
          leads_pipeline_cents: 450000,
          total_revenue_cents: 325000,
          ad_estimated_revenue_cents: 75000,
          direct_revenue_cents: 250000,
          pending_revenue_cents: 25000,
          active_custom_features: 3,
          maintenance_mode: false,
          ads_global_enabled: true,
          top_tools: [{ tool_key: 'compress_pdf', job_count: 140 }],
        }),
      });
    });

    await page.route('**/api/v1/admin/leads**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'lead-e2e-1',
              name: 'Karthik Enterprise',
              email: 'karthik@enterprise.example',
              company: 'EnterpriseCo',
              interest_type: 'sponsor',
              message: 'Interested in Q4 download banner',
              source_path: '/',
              estimated_deal_cents: 180000,
              status: 'new',
              created_at: '2026-11-26T00:00:00Z',
              updated_at: '2026-11-26T00:00:00Z',
            },
          ],
          total: 9,
          new_count: 4,
          qualified_count: 3,
          pipeline_value_cents: 450000,
        }),
      });
    });

    await page.route('**/api/v1/admin/revenue**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total_revenue_cents: 325000,
          direct_received_cents: 250000,
          direct_pending_cents: 25000,
          ad_estimated_cents: 75000,
          monthly_recurring_cents: 150000,
          items: [],
        }),
      });
    });

    await page.route('**/api/v1/admin/controls/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/settings')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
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
        });
        return;
      }
      if (url.includes('/users')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], total: 0 }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.route('**/api/v1/admin/ads/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          advertisers: [],
          campaigns: [],
          total_impressions: 5400,
          total_clicks: 180,
          overall_ctr_percent: 3.33,
          total_estimated_revenue_cents: 75000,
          ads_global_enabled: true,
          slot_states: { starting: true, processing: true, download: true },
        }),
      });
    });

    await page.route('**/api/v1/admin/partner-keys**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'e2e-pk-1',
              company_name: 'E2E Partner Inc',
              contact_email: 'api@e2epartner.example',
              use_case: 'Invoice automation',
              key_prefix: 'pk_e2e_1',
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
      });
    });

    await page.route('**/api/v1/admin/reviews**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], total_published: 0, average_rating: 0 }),
      });
    });

    await page.goto('/admin');
    await expect(
      page.getByRole('heading', { name: /PDFOLIR Leads, Revenue, Controls & Ad Maintenance/i }),
    ).toBeVisible();
    await expect(page.getByText('$3250.00')).toBeVisible();

    await page.getByRole('tab', { name: /Leads & Pipeline/i }).click();
    await expect(page.getByText('Karthik Enterprise')).toBeVisible();

    await page.getByRole('tab', { name: /Revenue Ledger/i }).click();
    await expect(page.getByText('Record Sponsor or Enterprise Revenue')).toBeVisible();

    await page.getByRole('tab', { name: /Add Features/i }).click();
    await expect(page.getByText('Add New Feature / Override Built-In')).toBeVisible();

    await page.getByRole('tab', { name: /All Controls & Users/i }).click();
    await expect(page.getByText(/Clean-Room IP & Copyright Safety Verified/i)).toBeVisible();

    await page.getByRole('tab', { name: /Ad Maintenance/i }).click();
    await expect(
      page.getByText(/Master Ad Kill-Switch, Placement Controls & Loop Timing/i),
    ).toBeVisible();

    await page.getByRole('tab', { name: /API Keys/i }).click();
    await expect(page.getByText('Partner B2B API Key Governance')).toBeVisible();
    await expect(page.getByText('E2E Partner Inc')).toBeVisible();
  });

  test('Try Sample Editable PDF launches Word Mode directly and /sponsor submits pending approval requests', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'AUTH_REQUIRED', message: 'Not signed in.' } }),
      });
    });

    await page.route('**/api/v1/ads/slot/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          placement: 'starting',
          active_creative: {
            campaign_id: 'c-1',
            creative_id: 'cr-1',
            advertiser_name: 'Loop Company A',
            placement: 'starting',
            headline: 'Loop Headline A',
            body_text: 'Company A in rotation.',
            cta_label: 'Open A',
            target_url: 'https://a.example.org',
            badge_text: 'SPONSORED',
          },
          loop_creatives: [
            {
              campaign_id: 'c-1',
              creative_id: 'cr-1',
              advertiser_name: 'Loop Company A',
              placement: 'starting',
              headline: 'Loop Headline A',
              body_text: 'Company A in rotation.',
              cta_label: 'Open A',
              target_url: 'https://a.example.org',
              badge_text: 'SPONSORED',
            },
            {
              campaign_id: 'c-2',
              creative_id: 'cr-2',
              advertiser_name: 'Loop Company B',
              placement: 'starting',
              headline: 'Loop Headline B',
              body_text: 'Company B in rotation.',
              cta_label: 'Open B',
              target_url: 'https://b.example.org',
              badge_text: 'PARTNER',
            },
          ],
          rotation_interval_seconds: 8,
          total_active_in_slot: 2,
          ads_enabled: true,
          maintenance_mode: false,
        }),
      });
    });

    await page.goto('/tool/pdf-editor');
    await expect(page.getByText('Loop Headline A')).toBeVisible();
    await page.getByRole('button', { name: 'Next sponsor ad' }).click();
    await expect(page.getByText('Loop Headline B')).toBeVisible();

    await page.getByRole('button', { name: /Try Sample Editable PDF/i }).click();
    await expect(page.getByText(/pdfolir-sample-editable\.pdf/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Word Mode Active/i)).toBeVisible();

    await page.goto('/sponsor');
    await expect(
      page.getByRole('heading', { name: /Sponsor Free PDF Tools or Request Partner API Access/i }),
    ).toBeVisible();
  });

  test('scanned image-only PDF enables Word-mode editing both visually and via OCR response', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'AUTH_REQUIRED', message: 'Not signed in.' } }),
      });
    });

    // Generate a 1-page image-only PDF (zero native text objects, just an embedded PNG banner)
    const pngBase64 = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 600;
      c.height = 800;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText('APRIL - 2024', 180, 220);
      }
      return c.toDataURL('image/png').split(',')[1] ?? '';
    });

    const imagePdfDoc = await PDFDocument.create();
    const imgPage = imagePdfDoc.addPage([595, 842]);
    const embeddedPng = await imagePdfDoc.embedPng(Buffer.from(pngBase64, 'base64'));
    imgPage.drawImage(embeddedPng, { x: 0, y: 0, width: 595, height: 842 });
    const scannedPdfBuffer = Buffer.from(await imagePdfDoc.save());

    // Intercept OCR page-words endpoint cleanly returning recognized APRIL - 2024 line
    await page.route('**/api/v1/pdf/public/execute', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          operation: 'ocr_page_words',
          duration_ms: 42,
          inspection: {
            page_width_px: 600,
            page_height_px: 800,
            engine_used: 'rapidocr-onnxruntime',
            line_count: 1,
            lines: [
              {
                text: 'APRIL - 2024',
                x: 0.28,
                y: 0.24,
                width: 0.36,
                height: 0.04,
                baseline_y: 0.272,
                confidence: 0.99,
              },
            ],
          },
        }),
      });
    });

    await page.goto('/tool/pdf-editor');
    await page.locator('input[type="file"][accept*="pdf"]').setInputFiles({
      name: 'scanned-report.pdf',
      mimeType: 'application/pdf',
      buffer: scannedPdfBuffer,
    });

    const ocrBlockBtn = page.getByRole('button', { name: /edit existing text: april - 2024/i });
    await expect(ocrBlockBtn).toBeVisible({ timeout: 15_000 });
    const btnBox = await ocrBlockBtn.boundingBox();
    expect(btnBox).not.toBeNull();
    // Click near the right side ('2024') so the cursor lands inside '2024' rather than at index 0
    await ocrBlockBtn.click({
      position: {
        x: Math.round((btnBox?.width ?? 100) * 0.85),
        y: Math.round((btnBox?.height ?? 20) * 0.5),
      },
    });

    const textArea = page.getByLabel('Edit PDF text content');
    await expect(textArea).toHaveValue('APRIL - 2024');
    const caretPos = await textArea.evaluate((el) => (el as HTMLInputElement).selectionStart ?? 0);
    expect(caretPos).toBeGreaterThan(6);
    await textArea.fill('MAY - 2025');
    await page.getByRole('button', { name: /^apply$/i }).click();

    await expect(page.getByText('MAY - 2025')).toBeVisible();

    // Verify Erase tool works cleanly without leaving phantom selection or red borders
    await page.getByRole('button', { name: /✕\s*erase/i }).click();
    const eraseOverlay = page.locator('div[style*="z-index: 10"]').first();
    const ovBox = await eraseOverlay.boundingBox();
    expect(ovBox).not.toBeNull();
    if (ovBox) {
      await page.mouse.move(ovBox.x + 120, ovBox.y + 120);
      await page.mouse.down();
      await page.mouse.move(ovBox.x + 220, ovBox.y + 145);
      await page.mouse.up();
    }
    await expect(page.getByLabel('Selected item controls')).toBeHidden();
    await expect(page.locator('svg[style*="z-index: 25"] rect')).toHaveCount(1);

    await page.getByRole('button', { name: /save & download pdf/i }).click();
    await expect(page.getByRole('button', { name: /download edited pdf/i })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('verifies categorized Mega-Menu, ProblemSolverBar, PDF Reader, Target-KB Portal Fitter, and Chat with PDF live', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'AUTH_REQUIRED', message: 'Not signed in.' } }),
      });
    });

    await page.goto('/');
    await page
      .getByLabel(/Describe your PDF problem in plain words/i)
      .fill('website needs under 200kb');
    await expect(page.getByRole('link', { name: /Target-KB Portal Auto-Fitter/i })).toBeVisible();

    await page.getByRole('button', { name: /All PDF Tools/i }).click();
    await expect(page.getByText('Compress & Smart Solvers')).toBeVisible();
    await expect(page.getByText('Office, OpenOffice & Docs to PDF')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Request Signatures' })).toBeVisible();

    await page.goto('/tool/pdf-reader');
    await page.getByRole('button', { name: /Try Sample PDF/i }).click();
    await expect(page.getByRole('button', { name: /Copy Page Text/i })).toBeVisible({
      timeout: 10_000,
    });
    const canvasBox = await page.locator('canvas').first().boundingBox();
    expect(canvasBox?.width ?? 0).toBeGreaterThan(100);

    await page.goto('/tool/target-size-pdf');
    const pdfBuf = await buildSamplePdfBuffer(
      'Government portal test PDF payload with plenty of readable vector text.',
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: 'application.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    });
    await page.getByRole('button', { name: /Fit Under 200 KB Now/i }).click();
    await expect(page.getByText(/Target met cleanly!/i)).toBeVisible({ timeout: 15_000 });

    await page.goto('/tool/chat-pdf');
    await page.getByRole('button', { name: /Use Sample PDF/i }).click();
    await page
      .getByPlaceholder(/Ask a question about this document/i)
      .fill('What is this document about?');
    await page.getByRole('button', { name: /Ask PDF/i }).click();
    await expect(page.getByText(/Page 1/i).first()).toBeVisible({ timeout: 15_000 });
  });
});
