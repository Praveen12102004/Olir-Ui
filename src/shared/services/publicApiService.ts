import { API_ENDPOINTS } from '@/shared/constants/routes';
import { apiExecuteMultipartTool, apiRequest, apiRequestBinary, buildApiUrl } from './apiClient';
import type { BrowserGeneratedArtifact } from '@/modules/studio/types/processing';

export type AdPlacementStage = 'starting' | 'processing' | 'download';

export interface ActiveAdCreativeDto {
  campaign_id: string;
  creative_id: string;
  advertiser_name: string;
  placement: AdPlacementStage;
  headline: string;
  body_text: string;
  cta_label: string;
  target_url: string;
  badge_text: string;
}

export type SponsorPlacementScope = 'starting' | 'processing' | 'download' | 'all_stages';
export type PartnerPlanTier = 'sandbox_free' | 'growth_metered' | 'enterprise_unlimited';

export interface PublicAdSlotDto {
  placement: AdPlacementStage;
  active_creative: ActiveAdCreativeDto | null;
  loop_creatives?: ActiveAdCreativeDto[];
  rotation_interval_seconds?: number;
  total_active_in_slot?: number;
  ads_enabled?: boolean;
  maintenance_mode?: boolean;
}

export type LeadInterestType = 'sponsor' | 'business_workspace' | 'enterprise_api' | 'newsletter';

export type PlatformFeatureCategory =
  | 'organize'
  | 'convert-from-pdf'
  | 'convert-to-pdf'
  | 'edit'
  | 'security'
  | 'optimize'
  | 'ai'
  | 'platform';

export type PlatformFeatureExecutionMode = 'browser' | 'cloud' | 'hybrid' | 'roadmap';
export type PlatformFeatureStatus = 'live' | 'beta' | 'coming-soon' | 'maintenance' | 'disabled';

export interface PublicPlatformFeatureDto {
  id: string;
  feature_key: string;
  label: string;
  description: string;
  category: PlatformFeatureCategory;
  icon: string;
  icon_bg: string;
  route_path: string;
  execution_mode: PlatformFeatureExecutionMode;
  status: PlatformFeatureStatus;
  is_new: boolean;
  is_public: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PublicPlatformConfigDto {
  maintenance_mode: boolean;
  maintenance_message: string | null;
  public_uploads_enabled: boolean;
  public_reviews_enabled: boolean;
  public_leads_enabled: boolean;
  zero_knowledge_shares_enabled: boolean;
  ads_global_enabled: boolean;
  ad_slot_starting_enabled: boolean;
  ad_slot_processing_enabled: boolean;
  ad_slot_download_enabled: boolean;
  ad_rotation_interval_seconds?: number;
  features: PublicPlatformFeatureDto[];
}

export interface ReviewItemDto {
  id: string;
  author_name: string;
  rating: number;
  tool_used: string;
  comment: string;
  moderation_status: string;
  created_at: string;
}

export interface ReviewListDto {
  items: ReviewItemDto[];
  total_published: number;
  average_rating: number;
}

export interface CreateReviewPayload {
  author_name: string;
  rating: number;
  tool_used: string;
  comment: string;
}

export interface PublicWorkerExecutionOutput {
  analysisOnly: boolean;
  artifact: BrowserGeneratedArtifact | null;
  inspection: Record<string, unknown> | null;
  durationMs: number;
}

export async function fetchActiveAdSlot(
  placement: AdPlacementStage,
  surfacePath: string,
): Promise<PublicAdSlotDto> {
  const safePath = encodeURIComponent(surfacePath.slice(0, 128) || '/');
  return apiRequest<PublicAdSlotDto>(
    `${API_ENDPOINTS.ADS_SLOT}/${placement}?surface_path=${safePath}`,
    { suppressUnauthorizedEvent: true, timeoutMs: 6_000 },
  );
}

export async function recordAdClick(payload: {
  campaign_id: string;
  creative_id: string;
  placement: AdPlacementStage;
  surface_path: string;
}): Promise<void> {
  await apiRequest<{ message: string }>(API_ENDPOINTS.ADS_CLICKS, {
    method: 'POST',
    body: payload,
    suppressUnauthorizedEvent: true,
    timeoutMs: 5_000,
  });
}

export async function recordAdImpression(payload: {
  campaign_id: string;
  creative_id: string;
  placement: AdPlacementStage;
  surface_path: string;
}): Promise<void> {
  await apiRequest<{ message: string }>(API_ENDPOINTS.ADS_IMPRESSIONS, {
    method: 'POST',
    body: payload,
    suppressUnauthorizedEvent: true,
    timeoutMs: 5_000,
  });
}

export async function submitSponsorBooking(payload: {
  company_name: string;
  contact_email: string;
  website_url?: string;
  placement_scope: SponsorPlacementScope;
  headline: string;
  body_text: string;
  cta_label: string;
  target_url: string;
  badge_text?: string;
  proposed_flat_fee_cents?: number;
  proposed_cpm_cents?: number;
  proposed_cpc_cents?: number;
  proposed_budget_cents?: number | null;
}): Promise<{
  advertiser_id: string;
  campaign_ids: string[];
  approval_status: string;
  message: string;
}> {
  return apiRequest(API_ENDPOINTS.ADS_SPONSOR_REQUESTS, {
    method: 'POST',
    body: payload,
    suppressUnauthorizedEvent: true,
    timeoutMs: 10_000,
  });
}

export async function requestPartnerApiKey(payload: {
  company_name: string;
  contact_email: string;
  plan_tier: PartnerPlanTier;
  use_case?: string;
}): Promise<{
  id: string;
  company_name: string;
  approval_status: string;
  plan_tier: string;
}> {
  return apiRequest(API_ENDPOINTS.PARTNER_KEYS_REQUEST, {
    method: 'POST',
    body: payload,
    suppressUnauthorizedEvent: true,
    timeoutMs: 8_000,
  });
}

export async function fetchPublicReviews(limit = 20): Promise<ReviewListDto> {
  return apiRequest<ReviewListDto>(`${API_ENDPOINTS.REVIEWS}?limit=${String(limit)}`, {
    suppressUnauthorizedEvent: true,
    timeoutMs: 8_000,
  });
}

export async function submitPublicReview(payload: CreateReviewPayload): Promise<ReviewItemDto> {
  return apiRequest<ReviewItemDto>(API_ENDPOINTS.REVIEWS, {
    method: 'POST',
    body: payload,
    suppressUnauthorizedEvent: true,
  });
}

export async function executePublicWorkerTool(params: {
  operation: string;
  toolParams?: Record<string, unknown>;
  files: File[];
  defaultFilename: string;
  signal?: AbortSignal;
}): Promise<PublicWorkerExecutionOutput> {
  const formData = new FormData();
  formData.append('operation', params.operation);
  formData.append('params_json', JSON.stringify(params.toolParams ?? {}));
  for (const file of params.files) {
    formData.append('files', file, file.name);
  }

  const outcome = await apiExecuteMultipartTool(
    API_ENDPOINTS.PDF_PUBLIC_EXECUTE,
    formData,
    params.signal,
  );

  if (outcome.kind === 'json') {
    const parsed = outcome.data as {
      duration_ms?: number;
      inspection?: Record<string, unknown>;
    };
    return {
      analysisOnly: true,
      artifact: null,
      inspection: parsed.inspection ?? {},
      durationMs: parsed.duration_ms ?? 1,
    };
  }

  const arrayBuffer = await outcome.response.blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let headerMeta: {
    page_count?: number | null;
    details?: Record<string, unknown>;
    duration_ms?: number;
  } = {};
  if (outcome.response.toolResultHeader) {
    try {
      headerMeta = JSON.parse(outcome.response.toolResultHeader) as typeof headerMeta;
    } catch {
      headerMeta = {};
    }
  }

  const artifact: BrowserGeneratedArtifact = {
    filename: outcome.response.filename ?? params.defaultFilename,
    mimeType: outcome.response.contentType,
    bytes,
    pageCount: headerMeta.page_count ?? 1,
  };

  return {
    analysisOnly: false,
    artifact,
    inspection: headerMeta.details ?? null,
    durationMs: headerMeta.duration_ms ?? 1,
  };
}

export interface OcrPageWordLineDto {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baseline_y: number;
  confidence?: number;
}

export interface OcrPageWordsResponseDto {
  page_width_px: number;
  page_height_px: number;
  engine_used: string;
  line_count: number;
  lines: OcrPageWordLineDto[];
}

export async function recognizePageWordsOcr(
  pagePngBlob: Blob,
  signal?: AbortSignal,
): Promise<OcrPageWordsResponseDto> {
  const file = new File([pagePngBlob], 'editor-page.png', { type: 'image/png' });
  const formData = new FormData();
  formData.append('operation', 'ocr_page_words');
  formData.append('params_json', '{}');
  formData.append('files', file, file.name);

  const outcome = await apiExecuteMultipartTool(API_ENDPOINTS.PDF_PUBLIC_EXECUTE, formData, signal);
  if (outcome.kind !== 'json') {
    throw new Error('Unexpected binary response from page OCR.');
  }
  const parsed = outcome.data as { inspection?: OcrPageWordsResponseDto };
  const insp = parsed.inspection;
  return {
    page_width_px: insp?.page_width_px ?? 0,
    page_height_px: insp?.page_height_px ?? 0,
    engine_used: insp?.engine_used ?? 'ocr',
    line_count: insp?.line_count ?? 0,
    lines: Array.isArray(insp?.lines) ? insp.lines : [],
  };
}

export interface EphemeralShareDto {
  share_id: string;
  expires_at: string;
  max_downloads: number;
  remaining_downloads: number;
  byte_size: number;
  iv_b64: string;
  mime_type: string;
  encrypted_filename: string;
  burned?: boolean;
}

export async function createEphemeralShare(params: {
  ciphertext: Uint8Array;
  ivB64: string;
  mimeType: string;
  encryptedFilename: string;
  ttlHours: number;
  maxDownloads: number;
}): Promise<EphemeralShareDto> {
  const safeBytes = new Uint8Array(params.ciphertext.byteLength);
  safeBytes.set(params.ciphertext);
  const fd = new FormData();
  fd.append(
    'ciphertext',
    new Blob([safeBytes.buffer], { type: 'application/octet-stream' }),
    'cipher.bin',
  );
  fd.append('iv_b64', params.ivB64);
  fd.append('mime_type', params.mimeType);
  fd.append('encrypted_filename', params.encryptedFilename);
  fd.append('ttl_hours', String(params.ttlHours));
  fd.append('max_downloads', String(params.maxDownloads));

  const res = await apiExecuteMultipartTool(API_ENDPOINTS.SHARES, fd);
  if (res.kind !== 'json') {
    throw new Error('Unexpected binary response creating share link.');
  }
  return res.data as EphemeralShareDto;
}

export async function fetchEphemeralShareMetadata(shareId: string): Promise<EphemeralShareDto> {
  return apiRequest<EphemeralShareDto>(`${API_ENDPOINTS.SHARES}/${encodeURIComponent(shareId)}`, {
    suppressUnauthorizedEvent: true,
    timeoutMs: 10_000,
  });
}

export async function consumeEphemeralShare(shareId: string): Promise<{
  ciphertext: Uint8Array;
  ivB64: string;
  mimeType: string;
  filename: string;
  remainingDownloads: number;
}> {
  const res = await apiRequestBinary(
    `${API_ENDPOINTS.SHARES}/${encodeURIComponent(shareId)}/consume`,
    {
      method: 'POST',
      suppressUnauthorizedEvent: true,
      timeoutMs: 60_000,
    },
  );
  const buf = await res.blob.arrayBuffer();
  return {
    ciphertext: new Uint8Array(buf),
    ivB64: res.responseHeaders?.get('x-share-iv-b64') ?? '',
    mimeType: res.responseHeaders?.get('x-share-mime-type') ?? 'application/pdf',
    filename: res.responseHeaders?.get('x-share-filename') ?? 'document.pdf',
    remainingDownloads: Number(res.responseHeaders?.get('x-share-remaining-downloads') ?? '0'),
  };
}

export interface ScannerFrameDto {
  frame_id: string;
  width: number;
  height: number;
  byte_size: number;
  captured_at: string;
}

export interface CreateScannerRoomDto {
  room_id: string;
  pairing_token: string;
  mobile_path: string;
  qr_payload: string;
  qr_svg: string;
  expires_at: string;
  max_frames: number;
}

export interface ScannerRoomFramesDto {
  room_id: string;
  frame_count: number;
  max_frames: number;
  expires_at: string;
  closed: boolean;
  frames: ScannerFrameDto[];
}

export async function createScannerRoom(originHint?: string): Promise<CreateScannerRoomDto> {
  const q = originHint ? `?origin_hint=${encodeURIComponent(originHint)}` : '';
  return apiRequest<CreateScannerRoomDto>(`${API_ENDPOINTS.SCANNER_ROOMS}${q}`, {
    method: 'POST',
    suppressUnauthorizedEvent: true,
  });
}

export async function uploadScannerFrame(params: {
  roomId: string;
  token: string;
  imageBlob: Blob;
  filename?: string;
}): Promise<{ room_id: string; frame: ScannerFrameDto; frame_count: number }> {
  const fd = new FormData();
  fd.append('token', params.token);
  fd.append('image', params.imageBlob, params.filename ?? 'scan.jpg');
  const res = await apiExecuteMultipartTool(
    `${API_ENDPOINTS.SCANNER_ROOMS}/${encodeURIComponent(params.roomId)}/frames`,
    fd,
  );
  if (res.kind !== 'json') {
    throw new Error('Unexpected response uploading scan capture.');
  }
  return res.data as { room_id: string; frame: ScannerFrameDto; frame_count: number };
}

export async function listScannerFrames(
  roomId: string,
  token: string,
): Promise<ScannerRoomFramesDto> {
  return apiRequest<ScannerRoomFramesDto>(
    `${API_ENDPOINTS.SCANNER_ROOMS}/${encodeURIComponent(roomId)}/frames?token=${encodeURIComponent(token)}`,
    { suppressUnauthorizedEvent: true, timeoutMs: 8_000 },
  );
}

export async function fetchScannerFrameContent(
  roomId: string,
  frameId: string,
  token: string,
): Promise<Uint8Array> {
  const res = await apiRequestBinary(
    `${API_ENDPOINTS.SCANNER_ROOMS}/${encodeURIComponent(roomId)}/frames/${encodeURIComponent(frameId)}/content?token=${encodeURIComponent(token)}`,
    { suppressUnauthorizedEvent: true },
  );
  return new Uint8Array(await res.blob.arrayBuffer());
}

export async function assembleScannerPdf(
  roomId: string,
  token: string,
  outputFilename = 'mobile_scan.pdf',
): Promise<BrowserGeneratedArtifact> {
  const res = await apiRequestBinary(
    `${API_ENDPOINTS.SCANNER_ROOMS}/${encodeURIComponent(roomId)}/assemble-pdf`,
    {
      method: 'POST',
      body: { token, output_filename: outputFilename },
      suppressUnauthorizedEvent: true,
    },
  );
  return {
    filename: res.filename ?? outputFilename,
    mimeType: 'application/pdf',
    bytes: new Uint8Array(await res.blob.arrayBuffer()),
    pageCount: 1,
  };
}

export async function closeScannerRoom(roomId: string, token: string): Promise<void> {
  await apiRequest<undefined>(
    `${API_ENDPOINTS.SCANNER_ROOMS}/${encodeURIComponent(roomId)}?token=${encodeURIComponent(token)}`,
    {
      method: 'DELETE',
      suppressUnauthorizedEvent: true,
    },
  );
}

export function buildScannerWsEndpointUrl(roomId: string, token: string): string {
  const httpUrl = buildApiUrl(
    `${API_ENDPOINTS.SCANNER_WS}/${encodeURIComponent(roomId)}?token=${encodeURIComponent(token)}`,
  );
  if (httpUrl.startsWith('https://')) {
    return `wss://${httpUrl.slice('https://'.length)}`;
  }
  if (httpUrl.startsWith('http://')) {
    return `ws://${httpUrl.slice('http://'.length)}`;
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${httpUrl}`;
  }
  return httpUrl;
}

export async function fetchPublicPlatformConfig(): Promise<PublicPlatformConfigDto> {
  return apiRequest<PublicPlatformConfigDto>(API_ENDPOINTS.PLATFORM_CONFIG, {
    suppressUnauthorizedEvent: true,
    timeoutMs: 6_000,
  });
}

export async function submitPublicLead(payload: {
  name: string;
  email: string;
  company?: string;
  interest_type: LeadInterestType;
  message?: string;
  source_path: string;
}): Promise<{ id: string; status: string }> {
  return apiRequest<{ id: string; status: string }>(API_ENDPOINTS.LEADS, {
    method: 'POST',
    body: payload,
    suppressUnauthorizedEvent: true,
    timeoutMs: 8_000,
  });
}
