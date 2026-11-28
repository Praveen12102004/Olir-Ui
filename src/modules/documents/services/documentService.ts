import { API_ENDPOINTS } from '@/shared/constants/routes';
import { apiRequest, apiRequestBinary } from '@/shared/services/apiClient';
import type { PaginatedResponse } from '@/shared/types/api';
import type { DocumentDetail, DocumentSummary } from '../types/document';

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    globalThis.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 10_000);
  }
}

export const documentService = {
  uploadPdf(organisationId: string, file: File): Promise<DocumentDetail> {
    const formData = new FormData();
    formData.append('organisation_id', organisationId);
    formData.append('file', file);
    return apiRequest<DocumentDetail>(API_ENDPOINTS.DOCUMENTS_UPLOAD, {
      method: 'POST',
      body: formData,
      timeoutMs: 120_000,
    });
  },

  listDocuments(params: {
    organisationId: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<DocumentSummary>> {
    const query = new URLSearchParams({
      organisation_id: params.organisationId,
      limit: String(params.limit ?? 30),
      offset: String(params.offset ?? 0),
    });
    if (params.search && params.search.trim()) {
      query.set('search', params.search.trim());
    }
    return apiRequest<PaginatedResponse<DocumentSummary>>(
      `${API_ENDPOINTS.DOCUMENTS}?${query.toString()}`,
    );
  },

  getDocumentDetail(organisationId: string, documentId: string): Promise<DocumentDetail> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    return apiRequest<DocumentDetail>(
      `${API_ENDPOINTS.DOCUMENTS}/${encodeURIComponent(documentId)}?${query.toString()}`,
    );
  },

  async fetchPdfBytes(organisationId: string, documentId: string): Promise<Uint8Array> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    const res = await apiRequestBinary(
      `${API_ENDPOINTS.DOCUMENTS}/${encodeURIComponent(documentId)}/content?${query.toString()}`,
    );
    const buffer = await res.blob.arrayBuffer();
    return new Uint8Array(buffer);
  },

  async fetchThumbnailObjectUrl(
    organisationId: string,
    documentId: string,
    pageNumber: number,
    width = 240,
    signal?: AbortSignal,
  ): Promise<string> {
    const query = new URLSearchParams({
      organisation_id: organisationId,
      width: String(width),
    });
    const res = await apiRequestBinary(
      `${API_ENDPOINTS.DOCUMENTS}/${encodeURIComponent(documentId)}/thumbnails/${String(pageNumber)}?${query.toString()}`,
      { signal },
    );
    return URL.createObjectURL(res.blob);
  },

  async downloadSourceDocument(
    organisationId: string,
    documentId: string,
    fallbackName: string,
  ): Promise<void> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    const res = await apiRequestBinary(
      `${API_ENDPOINTS.DOCUMENTS}/${encodeURIComponent(documentId)}/download?${query.toString()}`,
    );
    triggerBlobDownload(res.blob, res.filename ?? fallbackName);
  },

  deleteDocument(organisationId: string, documentId: string): Promise<{ message: string }> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    return apiRequest<{ message: string }>(
      `${API_ENDPOINTS.DOCUMENTS}/${encodeURIComponent(documentId)}?${query.toString()}`,
      { method: 'DELETE' },
    );
  },
};
