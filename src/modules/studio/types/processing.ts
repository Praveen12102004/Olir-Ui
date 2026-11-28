export type ExecutionMode = 'browser' | 'cloud';
export type PrivacyPreference = 'auto' | 'browser_preferred' | 'cloud_required';

export type JobStatus =
  | 'queued'
  | 'validating'
  | 'processing'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface RouteDecisionResponse {
  operation: string;
  selected_engine: ExecutionMode;
  browser_eligible: boolean;
  cloud_eligible: boolean;
  reason: string;
  fallback_engine: ExecutionMode | null;
  limits: Record<string, number>;
}

export interface CapabilityItem {
  tool_key: string;
  family: string;
  label: string;
  description: string;
  status: 'implemented' | 'planned';
  browser_supported: boolean;
  cloud_supported: boolean;
  min_files: number;
  max_files: number;
}

export interface CapabilityListResponse {
  capabilities: CapabilityItem[];
  limits: Record<string, number>;
}

export interface ProcessingJobEvent {
  id: string;
  status: JobStatus;
  progress_percent: number;
  message: string;
  created_at: string;
}

export interface ProcessingOutput {
  id: string;
  output_index: number;
  filename: string;
  mime_type: string;
  byte_size: number;
  sha256_checksum: string;
  page_count: number | null;
  verified: boolean;
  created_at: string;
}

export interface ProcessingErrorItem {
  id: string;
  error_code: string;
  safe_message: string;
  retryable: boolean;
  details: Record<string, unknown>;
  created_at: string;
}

export interface ProcessingJobSummary {
  id: string;
  organisation_id: string;
  created_by_user_id: string;
  tool_key: string;
  execution_mode: ExecutionMode;
  status: JobStatus;
  progress_percent: number;
  input_summary: Record<string, unknown>;
  parameters: Record<string, unknown>;
  result_summary: Record<string, unknown>;
  output_count: number;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProcessingJobDetail extends ProcessingJobSummary {
  events: ProcessingJobEvent[];
  outputs: ProcessingOutput[];
  errors: ProcessingErrorItem[];
}

export interface DownloadTokenResponse {
  output_id: string;
  download_url: string;
  expires_at: string;
}

export interface BrowserGeneratedArtifact {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  pageCount: number;
}
