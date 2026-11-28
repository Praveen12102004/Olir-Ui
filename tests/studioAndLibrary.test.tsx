import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PdfUploadDropzone } from '@/modules/documents';
import { ToolsCatalogPage } from '@/modules/tools';
import { apiRequest } from '@/shared/services/apiClient';

describe('Document upload, multipart API client, and Tools catalog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.cookie = 'pdf_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('sends FormData uploads with X-CSRF-Token without JSON Content-Type header', async () => {
    document.cookie = 'pdf_csrf=csrf-upload-token; path=/';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'doc-1' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const fd = new FormData();
    fd.append('organisation_id', 'org-1');
    await apiRequest('/api/v1/documents/upload', { method: 'POST', body: fd });

    const callInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = callInit.headers as Record<string, string>;
    expect(headers['X-CSRF-Token']).toBe('csrf-upload-token');
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('blocks spoofed non-PDF files on PdfUploadDropzone and uploads valid %PDF- files', async () => {
    const onUploadFile = vi.fn().mockResolvedValue({
      id: 'doc-1',
      organisation_id: 'org-1',
      uploaded_by_user_id: 'usr-1',
      original_filename: 'real.pdf',
      title: 'real',
      mime_type: 'application/pdf',
      byte_size: 128,
      sha256_checksum: 'a'.repeat(64),
      page_count: 1,
      status: 'ready',
      is_encrypted: false,
      has_javascript: false,
      has_embedded_files: false,
      warnings: [],
      created_at: '2026-11-25T00:00:00Z',
      updated_at: '2026-11-25T00:00:00Z',
      latest_version_id: 'ver-1',
      version_number: 1,
      metadata: { page_boxes: [], security_flags: {} },
    });

    render(<PdfUploadDropzone onUploadFile={onUploadFile} />);
    const input = screen.getByLabelText<HTMLInputElement>('Upload PDF document');

    const fakePdf = new File(['not-a-pdf-body'], 'spoof.pdf', { type: 'application/pdf' });
    await userEvent.upload(input, fakePdf);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/valid %PDF- file signature/i);
    });
    expect(onUploadFile).not.toHaveBeenCalled();

    const realPdf = new File(['%PDF-1.7\n1 0 obj\n<<>>\nendobj'], 'real.pdf', {
      type: 'application/pdf',
    });
    await userEvent.upload(input, realPdf);

    await waitFor(() => {
      expect(onUploadFile).toHaveBeenCalledTimes(1);
    });
  });

  it('renders active free tools separately from planned roadmap items with zero fake controls', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          capabilities: [
            {
              tool_key: 'merge_pdfs',
              family: 'A',
              label: 'Merge PDFs',
              description: 'Combine multiple PDFs.',
              status: 'implemented',
              browser_supported: true,
              cloud_supported: true,
              min_files: 2,
              max_files: 20,
            },
            {
              tool_key: 'ocr_pdf',
              family: 'G',
              label: 'OCR & Searchable PDF',
              description: 'Convert scans to text.',
              status: 'planned',
              browser_supported: false,
              cloud_supported: true,
              min_files: 1,
              max_files: 1,
            },
          ],
          limits: {},
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ToolsCatalogPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Merge PDFs')).toBeVisible();
    });
    expect(screen.getByRole('button', { name: /launch tool/i })).toBeVisible();
    expect(screen.getByText('OCR & Searchable PDF')).toBeVisible();
    expect(screen.getByText('Planned')).toBeVisible();
  });
});
