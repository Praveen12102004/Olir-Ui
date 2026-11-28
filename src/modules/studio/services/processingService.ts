import { triggerBlobDownload } from '@/modules/documents';
import { API_ENDPOINTS } from '@/shared/constants/routes';
import { apiRequest, apiRequestBinary } from '@/shared/services/apiClient';
import type { PaginatedResponse } from '@/shared/types/api';
import type {
  CapabilityListResponse,
  DownloadTokenResponse,
  ProcessingJobDetail,
  ProcessingJobSummary,
  RouteDecisionResponse,
} from '../types/processing';

export const processingService = {
  evaluateRoute(payload: {
    operation: string;
    total_bytes: number;
    page_count: number;
    file_count?: number;
    is_encrypted?: boolean;
    device_memory_gb?: number | null;
    privacy_mode?: 'auto' | 'browser_preferred' | 'cloud_required';
  }): Promise<RouteDecisionResponse> {
    return apiRequest<RouteDecisionResponse>(API_ENDPOINTS.PROCESSING_ROUTE, {
      method: 'POST',
      body: payload,
    });
  },

  listCapabilities(): Promise<CapabilityListResponse> {
    return apiRequest<CapabilityListResponse>(API_ENDPOINTS.PROCESSING_CAPABILITIES);
  },

  listJobs(params: {
    organisationId: string;
    status?: string;
    toolKey?: string;
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<ProcessingJobSummary>> {
    const query = new URLSearchParams({
      organisation_id: params.organisationId,
      limit: String(params.limit ?? 30),
      offset: String(params.offset ?? 0),
    });
    if (params.status) {
      query.set('status', params.status);
    }
    if (params.toolKey) {
      query.set('tool_key', params.toolKey);
    }
    return apiRequest<PaginatedResponse<ProcessingJobSummary>>(
      `${API_ENDPOINTS.PROCESSING_JOBS}?${query.toString()}`,
    );
  },

  getJobDetail(organisationId: string, jobId: string): Promise<ProcessingJobDetail> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    return apiRequest<ProcessingJobDetail>(
      `${API_ENDPOINTS.PROCESSING_JOBS}/${encodeURIComponent(jobId)}?${query.toString()}`,
    );
  },

  cancelJob(organisationId: string, jobId: string): Promise<ProcessingJobDetail> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    return apiRequest<ProcessingJobDetail>(
      `${API_ENDPOINTS.PROCESSING_JOBS}/${encodeURIComponent(jobId)}/cancel?${query.toString()}`,
      { method: 'POST' },
    );
  },

  recordBrowserJob(payload: {
    organisation_id: string;
    tool_key: string;
    input_document_ids: string[];
    parameters: Record<string, unknown>;
    output_page_count?: number | null;
    output_byte_size?: number | null;
    duration_ms: number;
    status: 'completed' | 'failed';
    error_message?: string | null;
  }): Promise<ProcessingJobDetail> {
    return apiRequest<ProcessingJobDetail>(API_ENDPOINTS.PROCESSING_RECORD_BROWSER, {
      method: 'POST',
      body: payload,
    });
  },

  createDownloadToken(organisationId: string, outputId: string): Promise<DownloadTokenResponse> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    return apiRequest<DownloadTokenResponse>(
      `${API_ENDPOINTS.PROCESSING_OUTPUTS}/${encodeURIComponent(outputId)}/download-token?${query.toString()}`,
      { method: 'POST' },
    );
  },

  async downloadOutput(
    organisationId: string,
    outputId: string,
    fallbackName: string,
  ): Promise<void> {
    const query = new URLSearchParams({ organisation_id: organisationId });
    const res = await apiRequestBinary(
      `${API_ENDPOINTS.PROCESSING_OUTPUTS}/${encodeURIComponent(outputId)}/download?${query.toString()}`,
    );
    triggerBlobDownload(res.blob, res.filename ?? fallbackName);
  },

  deletePages(payload: {
    organisation_id: string;
    document_id: string;
    pages_to_delete: number[];
    output_filename?: string;
  }): Promise<ProcessingJobDetail> {
    return apiRequest<ProcessingJobDetail>(API_ENDPOINTS.ORGANIZE_DELETE_PAGES, {
      method: 'POST',
      body: payload,
      timeoutMs: 120_000,
    });
  },

  reorderPages(payload: {
    organisation_id: string;
    document_id: string;
    page_order: number[];
    output_filename?: string;
  }): Promise<ProcessingJobDetail> {
    return apiRequest<ProcessingJobDetail>(API_ENDPOINTS.ORGANIZE_REORDER_PAGES, {
      method: 'POST',
      body: payload,
      timeoutMs: 120_000,
    });
  },

  rotatePages(payload: {
    organisation_id: string;
    document_id: string;
    page_rotations?: Record<number, number> | null;
    rotate_all_degrees?: number | null;
    output_filename?: string;
  }): Promise<ProcessingJobDetail> {
    return apiRequest<ProcessingJobDetail>(API_ENDPOINTS.ORGANIZE_ROTATE_PAGES, {
      method: 'POST',
      body: payload,
      timeoutMs: 120_000,
    });
  },

  extractPages(payload: {
    organisation_id: string;
    document_id: string;
    pages: number[];
    output_filename?: string;
  }): Promise<ProcessingJobDetail> {
    return apiRequest<ProcessingJobDetail>(API_ENDPOINTS.ORGANIZE_EXTRACT_PAGES, {
      method: 'POST',
      body: payload,
      timeoutMs: 120_000,
    });
  },

  mergePdfs(payload: {
    organisation_id: string;
    document_ids: string[];
    output_filename?: string;
  }): Promise<ProcessingJobDetail> {
    return apiRequest<ProcessingJobDetail>(API_ENDPOINTS.ORGANIZE_MERGE, {
      method: 'POST',
      body: payload,
      timeoutMs: 120_000,
    });
  },

  splitPdf(payload: {
    organisation_id: string;
    document_id: string;
    mode: 'individual' | 'ranges';
    ranges?: string[];
    output_prefix?: string;
    include_zip?: boolean;
  }): Promise<ProcessingJobDetail> {
    return apiRequest<ProcessingJobDetail>(API_ENDPOINTS.ORGANIZE_SPLIT, {
      method: 'POST',
      body: payload,
      timeoutMs: 120_000,
    });
  },
};
