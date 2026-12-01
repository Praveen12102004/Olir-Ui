import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/modules/auth/hooks/authContext';
import { PublicLayout } from '@/app/layouts/PublicLayout';
import { PublicToolPage } from '@/modules/tools';
import { ProblemSolverBar } from '@/modules/tools/components/EasyProblemSolverViews';

const UNAUTH_CTX: AuthContextValue = {
  status: 'unauthenticated',
  user: null,
  organisations: [],
  session: null,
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

function renderWithProviders(initialPath: string, element: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthContext.Provider value={UNAUTH_CTX}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/tool/:toolSlug" element={element} />
            <Route path="*" element={element} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

describe('Smallpdf Parity & Easy Problem-Solver Tools', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders dedicated headings cleanly for all parity and problem-solver slugs', () => {
    const cases: Array<[string, RegExp]> = [
      ['/tool/pdf-converter', /Universal PDF Converter/i],
      ['/tool/odt-to-pdf', /ODT to PDF/i],
      ['/tool/ods-to-pdf', /ODS to PDF/i],
      ['/tool/odp-to-pdf', /ODP to PDF/i],
      ['/tool/rtf-to-pdf', /RTF to PDF/i],
      ['/tool/epub-to-pdf', /EPUB to PDF/i],
      ['/tool/zip-to-pdf', /ZIP Archive to Combined PDF/i],
      ['/tool/pages-to-pdf', /Apple Pages to PDF/i],
      ['/tool/hwp-to-pdf', /HWP \/ HWPX to PDF/i],
      ['/tool/txt-to-pdf', /TXT to PDF/i],
      ['/tool/csv-to-pdf', /CSV to PDF/i],
      ['/tool/delete-pages', /Delete PDF Pages/i],
      ['/tool/extract-pages', /Extract PDF Pages/i],
      ['/tool/flatten-pdf', /Flatten PDF/i],
      ['/tool/pdf-reader', /PDF Reader/i],
      ['/tool/chat-pdf', /Chat with PDF/i],
      ['/tool/ai-pdf-assistant', /AI PDF Assistant/i],
      ['/tool/ai-question-generator', /AI Question Generator/i],
      ['/tool/translate-pdf', /Translate PDF/i],
      ['/tool/request-signatures', /Request Signatures/i],
      ['/tool/target-size-pdf', /Exact Target-KB Portal Auto-Fitter/i],
      ['/tool/safe-send', /1-Click Safe-Send ID & Contract Shield/i],
      ['/tool/smart-clean-pdf', /Smart Clean/i],
      ['/tool/solve-problem', /Fix Any PDF Problem the Easy Way/i],
    ];

    for (const [routePath, headingRx] of cases) {
      const { unmount } = renderWithProviders(routePath, <PublicToolPage />);
      expect(screen.getByRole('heading', { level: 1, name: headingRx })).toBeVisible();
      expect(screen.queryByText(/tool coming soon/i)).not.toBeInTheDocument();
      unmount();
    }
  });

  it('submits Target-KB Portal Auto-Fitter with chosen 100 KB limit', async () => {
    const user = userEvent.setup();
    const capturedOperations: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.includes('/api/v1/ads/slot/')) {
        return Promise.resolve(
          new Response(JSON.stringify({ placement: 'starting', active_creative: null }), {
            status: 200,
          }),
        );
      }
      if (url.includes('/api/v1/pdf/public/execute')) {
        const fd = init?.body as FormData;
        const rawOp = fd.get('operation');
        const rawParams = fd.get('params_json');
        capturedOperations.push(typeof rawOp === 'string' ? rawOp : '');
        const params = JSON.parse(typeof rawParams === 'string' ? rawParams : '{}') as {
          target_kb?: number;
        };
        expect(params.target_kb).toBe(100);
        return Promise.resolve(
          new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]), {
            status: 200,
            headers: {
              'Content-Type': 'application/pdf',
              'X-PDFOLIR-Result': JSON.stringify({
                operation: 'fit_target_size',
                duration_ms: 42,
                filename: 'fitted.pdf',
                mime_type: 'application/pdf',
                byte_size: 8,
                page_count: 1,
                details: {
                  target_met: true,
                  original_bytes: 500000,
                  final_bytes: 90000,
                  page_count: 1,
                },
              }),
            },
          }),
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    const { container } = renderWithProviders('/tool/target-size-pdf', <PublicToolPage />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const validPdf = new File(['%PDF-1.4 sample payload'], 'resume.pdf', {
      type: 'application/pdf',
    });
    await user.upload(fileInput, validPdf);

    await user.click(await screen.findByRole('button', { name: /Under 100 KB/i }));
    await user.click(screen.getByRole('button', { name: /Fit Under 100 KB Now/i }));
    await waitFor(() => {
      expect(capturedOperations).toContain('fit_target_size');
    });
    expect(screen.getByText(/Target met cleanly!/i)).toBeVisible();
  });

  it('filters ProblemSolverBar in plain English and opens categorized Mega-Menu', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));

    renderWithProviders(
      '/',
      <PublicLayout>
        <ProblemSolverBar />
      </PublicLayout>,
    );

    const searchBox = screen.getByLabelText(/Describe your PDF problem in plain words/i);
    await user.type(searchBox, '200kb');
    expect(screen.getByText(/Target-KB Portal Auto-Fitter/i)).toBeVisible();

    await user.click(screen.getByRole('button', { name: /All PDF Tools/i }));
    expect(screen.getByText(/Compress & Smart Solvers/i)).toBeVisible();
    expect(screen.getByText(/Office, OpenOffice & Docs to PDF/i)).toBeVisible();
    expect(screen.getByText(/1-Click Safe-Send Shield/i)).toBeVisible();
    expect(screen.getByText(/AI Question Generator/i)).toBeVisible();
  });
});
