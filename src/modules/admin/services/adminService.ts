import { API_ENDPOINTS } from '@/shared/constants/routes';
import { apiRequest } from '@/shared/services/apiClient';
import type {
  AdPlacementStage,
  LeadInterestType,
  PlatformFeatureCategory,
  PlatformFeatureExecutionMode,
  PlatformFeatureStatus,
  PublicPlatformConfigDto,
  PublicPlatformFeatureDto,
  ReviewListDto,
} from '@/shared/services/publicApiService';

export interface AdminPlatformOverview {
  total_users: number;
  total_organisations: number;
  total_documents: number;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  published_reviews: number;
  active_ad_campaigns: number;
  total_ad_impressions: number;
  total_ad_clicks: number;
  total_leads: number;
  new_leads: number;
  qualified_leads: number;
  leads_pipeline_cents: number;
  total_revenue_cents: number;
  ad_estimated_revenue_cents: number;
  direct_revenue_cents: number;
  pending_revenue_cents: number;
  active_custom_features: number;
  maintenance_mode: boolean;
  ads_global_enabled: boolean;
  pending_ad_approvals?: number;
  pending_api_key_approvals?: number;
  top_tools: { tool_key: string; job_count: number }[];
}

export interface AdvertiserItem {
  id: string;
  name: string;
  contact_email: string | null;
  website_url: string | null;
  status: string;
  created_at: string;
}

export interface AdminCampaignItem {
  id: string;
  advertiser_id: string;
  advertiser_name: string;
  title: string;
  placement: string;
  status: string;
  approval_status?: string;
  rejection_reason?: string | null;
  reviewed_at?: string | null;
  priority: number;
  headline: string;
  body_text: string;
  cta_label: string;
  badge_text: string;
  target_url: string;
  cpm_cents?: number;
  cpc_cents?: number;
  flat_fee_cents?: number;
  budget_cents?: number | null;
  impressions: number;
  clicks: number;
  ctr_percent?: number;
  estimated_revenue_cents?: number;
  created_at: string;
}

export interface AdminAdsOverview {
  advertisers: AdvertiserItem[];
  campaigns: AdminCampaignItem[];
  total_impressions: number;
  total_clicks: number;
  overall_ctr_percent?: number;
  total_estimated_revenue_cents?: number;
  pending_approvals_count?: number;
  rotation_interval_seconds?: number;
  ads_global_enabled?: boolean;
  slot_states?: Record<string, boolean>;
}

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'archived';

export interface AdminLeadItem {
  id: string;
  name: string;
  email: string;
  company: string | null;
  interest_type: LeadInterestType;
  message: string | null;
  source_path: string;
  estimated_deal_cents: number;
  status: LeadStatus;
  created_at: string;
  updated_at: string;
}

export interface AdminLeadListResponse {
  items: AdminLeadItem[];
  total: number;
  new_count: number;
  qualified_count: number;
  pipeline_value_cents: number;
}

export type PlatformControlsDto = Omit<PublicPlatformConfigDto, 'features'> & {
  updated_at: string;
};

export type RevenueSourceType =
  'sponsor_deal' | 'ad_settlement' | 'enterprise_license' | 'partner_api' | 'support_grant';

export type RevenueBillingCycle = 'one_time' | 'monthly' | 'annual';
export type RevenueStatus = 'received' | 'pending' | 'refunded';

export interface RevenueEntryItem {
  id: string;
  title: string;
  source_type: RevenueSourceType;
  counterparty: string | null;
  amount_cents: number;
  currency: string;
  billing_cycle: RevenueBillingCycle;
  status: RevenueStatus;
  reference_code: string | null;
  notes: string | null;
  recorded_at: string;
  created_at: string;
}

export interface AdminRevenueOverview {
  total_revenue_cents: number;
  direct_received_cents: number;
  direct_pending_cents: number;
  ad_estimated_cents: number;
  monthly_recurring_cents: number;
  items: RevenueEntryItem[];
}

export interface AdminUserControlItem {
  id: string;
  email: string;
  display_name: string;
  platform_role: 'user' | 'admin';
  status: 'active' | 'suspended' | 'deleted';
  created_at: string;
  last_login_at: string | null;
}

export interface AdminUserListResponse {
  items: AdminUserControlItem[];
  total: number;
}

export interface WorkflowTemplateDto {
  id: string;
  organisation_id: string;
  name: string;
  description: string | null;
  steps: { operation: string; parameters: Record<string, unknown> }[];
  is_active: boolean;
  created_at: string;
}

export async function fetchAdminOverview(): Promise<AdminPlatformOverview> {
  return apiRequest<AdminPlatformOverview>(API_ENDPOINTS.ADMIN_OVERVIEW);
}

export async function fetchAdminReviews(): Promise<ReviewListDto> {
  return apiRequest<ReviewListDto>(API_ENDPOINTS.ADMIN_REVIEWS);
}

export async function moderateAdminReview(
  reviewId: string,
  moderationStatus: 'published' | 'hidden' | 'flagged',
): Promise<void> {
  await apiRequest(`${API_ENDPOINTS.ADMIN_REVIEWS}/${reviewId}`, {
    method: 'PATCH',
    body: { moderation_status: moderationStatus },
  });
}

export async function fetchAdminLeads(status?: LeadStatus): Promise<AdminLeadListResponse> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<AdminLeadListResponse>(`${API_ENDPOINTS.ADMIN_LEADS}${qs}`);
}

export async function updateAdminLead(
  leadId: string,
  payload: { status?: LeadStatus; estimated_deal_cents?: number },
): Promise<AdminLeadItem> {
  return apiRequest<AdminLeadItem>(`${API_ENDPOINTS.ADMIN_LEADS}/${leadId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function fetchAdminAdsOverview(): Promise<AdminAdsOverview> {
  return apiRequest<AdminAdsOverview>(API_ENDPOINTS.ADMIN_ADS_OVERVIEW);
}

export interface PartnerApiKeyItem {
  id: string;
  company_name: string;
  contact_email: string;
  use_case: string | null;
  key_prefix: string;
  plan_tier: string;
  approval_status: 'pending' | 'approved' | 'rejected' | 'revoked';
  monthly_price_cents: number;
  rate_limit_per_minute: number;
  requests_count: number;
  last_used_at: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface PartnerApiKeyIssuedResponse {
  key: PartnerApiKeyItem;
  plaintext_api_key: string;
}

export interface AdminPartnerApiKeyListResponse {
  items: PartnerApiKeyItem[];
  total: number;
  pending_count: number;
  approved_count: number;
  total_requests: number;
  monthly_committed_cents: number;
}

export async function createAdvertiser(payload: {
  name: string;
  contact_email?: string;
  website_url?: string;
  require_approval?: boolean;
}): Promise<AdvertiserItem> {
  return apiRequest<AdvertiserItem>(API_ENDPOINTS.ADMIN_ADS_ADVERTISERS, {
    method: 'POST',
    body: payload,
  });
}

export async function updateAdvertiserStatus(
  advertiserId: string,
  status: 'pending_approval' | 'active' | 'paused' | 'archived' | 'rejected',
): Promise<AdvertiserItem> {
  return apiRequest<AdvertiserItem>(`${API_ENDPOINTS.ADMIN_ADS_ADVERTISERS}/${advertiserId}`, {
    method: 'PATCH',
    body: { status },
  });
}

export async function createAdCampaign(payload: {
  advertiser_id: string;
  title: string;
  placement: AdPlacementStage;
  priority: number;
  headline: string;
  body_text: string;
  cta_label: string;
  target_url: string;
  badge_text: string;
  cpm_cents?: number;
  cpc_cents?: number;
  flat_fee_cents?: number;
  budget_cents?: number | null;
  require_approval?: boolean;
}): Promise<AdminCampaignItem> {
  return apiRequest<AdminCampaignItem>(API_ENDPOINTS.ADMIN_ADS_CAMPAIGNS, {
    method: 'POST',
    body: payload,
  });
}

export async function approveAdCampaign(campaignId: string): Promise<AdminCampaignItem> {
  return apiRequest<AdminCampaignItem>(
    `${API_ENDPOINTS.ADMIN_ADS_CAMPAIGNS}/${campaignId}/approve`,
    { method: 'POST' },
  );
}

export async function rejectAdCampaign(
  campaignId: string,
  reason: string,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(
    `${API_ENDPOINTS.ADMIN_ADS_CAMPAIGNS}/${campaignId}/reject`,
    { method: 'POST', body: { reason } },
  );
}

export async function updateCampaignStatus(
  campaignId: string,
  status: 'draft' | 'active' | 'paused' | 'ended',
): Promise<void> {
  await apiRequest(`${API_ENDPOINTS.ADMIN_ADS_CAMPAIGNS}/${campaignId}`, {
    method: 'PATCH',
    body: { status },
  });
}

export async function updateCampaignDetails(
  campaignId: string,
  payload: {
    status?: 'draft' | 'active' | 'paused' | 'ended';
    placement?: AdPlacementStage;
    priority?: number;
    headline?: string;
    body_text?: string;
    cta_label?: string;
    target_url?: string;
    badge_text?: string;
    cpm_cents?: number;
    cpc_cents?: number;
    flat_fee_cents?: number;
    budget_cents?: number | null;
  },
): Promise<void> {
  await apiRequest(`${API_ENDPOINTS.ADMIN_ADS_CAMPAIGNS}/${campaignId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteAdCampaign(campaignId: string): Promise<void> {
  await apiRequest(`${API_ENDPOINTS.ADMIN_ADS_CAMPAIGNS}/${campaignId}`, {
    method: 'DELETE',
  });
}

export async function fetchPlatformControls(): Promise<PlatformControlsDto> {
  return apiRequest<PlatformControlsDto>(API_ENDPOINTS.ADMIN_CONTROLS_SETTINGS);
}

export async function updatePlatformControls(
  payload: Partial<Omit<PlatformControlsDto, 'updated_at'>>,
): Promise<PlatformControlsDto> {
  return apiRequest<PlatformControlsDto>(API_ENDPOINTS.ADMIN_CONTROLS_SETTINGS, {
    method: 'PATCH',
    body: payload,
  });
}

export async function fetchAdminFeatures(): Promise<PublicPlatformFeatureDto[]> {
  return apiRequest<PublicPlatformFeatureDto[]>(API_ENDPOINTS.ADMIN_CONTROLS_FEATURES);
}

export async function createAdminFeature(payload: {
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
}): Promise<PublicPlatformFeatureDto> {
  return apiRequest<PublicPlatformFeatureDto>(API_ENDPOINTS.ADMIN_CONTROLS_FEATURES, {
    method: 'POST',
    body: payload,
  });
}

export async function updateAdminFeature(
  featureId: string,
  payload: Partial<{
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
  }>,
): Promise<PublicPlatformFeatureDto> {
  return apiRequest<PublicPlatformFeatureDto>(
    `${API_ENDPOINTS.ADMIN_CONTROLS_FEATURES}/${featureId}`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
}

export async function deleteAdminFeature(featureId: string): Promise<void> {
  await apiRequest(`${API_ENDPOINTS.ADMIN_CONTROLS_FEATURES}/${featureId}`, {
    method: 'DELETE',
  });
}

export async function fetchAdminUsers(search = ''): Promise<AdminUserListResponse> {
  const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiRequest<AdminUserListResponse>(`${API_ENDPOINTS.ADMIN_CONTROLS_USERS}${qs}`);
}

export async function updateAdminUserControl(
  userId: string,
  payload: { status?: 'active' | 'suspended'; platform_role?: 'user' | 'admin' },
): Promise<AdminUserControlItem> {
  return apiRequest<AdminUserControlItem>(`${API_ENDPOINTS.ADMIN_CONTROLS_USERS}/${userId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function fetchAdminRevenue(): Promise<AdminRevenueOverview> {
  return apiRequest<AdminRevenueOverview>(API_ENDPOINTS.ADMIN_REVENUE);
}

export async function createRevenueEntry(payload: {
  title: string;
  source_type: RevenueSourceType;
  counterparty?: string;
  amount_cents: number;
  currency: string;
  billing_cycle: RevenueBillingCycle;
  status: RevenueStatus;
  reference_code?: string;
  notes?: string;
}): Promise<RevenueEntryItem> {
  return apiRequest<RevenueEntryItem>(API_ENDPOINTS.ADMIN_REVENUE, {
    method: 'POST',
    body: payload,
  });
}

export async function updateRevenueEntry(
  entryId: string,
  payload: { status?: RevenueStatus; amount_cents?: number; notes?: string },
): Promise<RevenueEntryItem> {
  return apiRequest<RevenueEntryItem>(`${API_ENDPOINTS.ADMIN_REVENUE}/${entryId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteRevenueEntry(entryId: string): Promise<void> {
  await apiRequest(`${API_ENDPOINTS.ADMIN_REVENUE}/${entryId}`, {
    method: 'DELETE',
  });
}

export async function listWorkflows(organisationId: string): Promise<WorkflowTemplateDto[]> {
  return apiRequest<WorkflowTemplateDto[]>(
    `${API_ENDPOINTS.PDF_WORKFLOWS}?organisation_id=${encodeURIComponent(organisationId)}`,
  );
}

export async function createWorkflowTemplate(payload: {
  organisation_id: string;
  name: string;
  description?: string;
  steps: { operation: string; parameters: Record<string, string | boolean | number | null> }[];
}): Promise<WorkflowTemplateDto> {
  return apiRequest<WorkflowTemplateDto>(API_ENDPOINTS.PDF_WORKFLOWS, {
    method: 'POST',
    body: payload,
  });
}

export async function deleteWorkflowTemplate(
  workflowId: string,
  organisationId: string,
): Promise<void> {
  await apiRequest(
    `${API_ENDPOINTS.PDF_WORKFLOWS}/${workflowId}?organisation_id=${encodeURIComponent(organisationId)}`,
    { method: 'DELETE' },
  );
}

export async function runWorkflowTemplate(payload: {
  workflowId: string;
  organisation_id: string;
  document_id: string;
}): Promise<{ id: string; status: string }> {
  return apiRequest<{ id: string; status: string }>(
    `${API_ENDPOINTS.PDF_WORKFLOWS}/${payload.workflowId}/run`,
    {
      method: 'POST',
      body: {
        organisation_id: payload.organisation_id,
        document_id: payload.document_id,
      },
    },
  );
}

export async function fetchAdminPartnerKeys(): Promise<AdminPartnerApiKeyListResponse> {
  return apiRequest<AdminPartnerApiKeyListResponse>(API_ENDPOINTS.ADMIN_PARTNER_KEYS);
}

export async function approveAdminPartnerKey(
  keyId: string,
  payload?: { monthly_price_cents?: number; rate_limit_per_minute?: number },
): Promise<PartnerApiKeyIssuedResponse> {
  return apiRequest<PartnerApiKeyIssuedResponse>(
    `${API_ENDPOINTS.ADMIN_PARTNER_KEYS}/${keyId}/approve`,
    {
      method: 'POST',
      body: payload ?? {},
    },
  );
}

export async function revokeAdminPartnerKey(keyId: string): Promise<PartnerApiKeyItem> {
  return apiRequest<PartnerApiKeyItem>(`${API_ENDPOINTS.ADMIN_PARTNER_KEYS}/${keyId}/revoke`, {
    method: 'POST',
  });
}
