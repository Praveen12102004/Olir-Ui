import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchAdminOverview,
  fetchAdminReviews,
  moderateAdminReview,
} from '@/modules/admin/services/adminService';
import {
  AdminAdsTab,
  AdminControlsTab,
  AdminFeaturesTab,
  AdminPartnerApiKeysTab,
} from '../components/AdminControlsAndFeaturesTabs';
import { AdminLeadsTab, AdminRevenueTab } from '../components/AdminLeadsAndRevenueTabs';
import { Alert, Badge, Button, Card, Spinner } from '@/shared/components/ui';
import { formatUsdCents } from '@/shared/utils/format';

type AdminTab =
  'overview' | 'leads' | 'revenue' | 'features' | 'controls' | 'ads' | 'apikeys' | 'reviews';

const TAB_ITEMS: Array<{ id: AdminTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'leads', label: 'Leads & Pipeline' },
  { id: 'revenue', label: 'Revenue Ledger' },
  { id: 'features', label: 'Add Features' },
  { id: 'controls', label: 'All Controls & Users' },
  { id: 'ads', label: 'Ad Maintenance' },
  { id: 'apikeys', label: 'API Keys' },
  { id: 'reviews', label: 'Review Moderation' },
];

export function AdminDashboardPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const overviewQ = useQuery({ queryKey: ['admin-overview'], queryFn: fetchAdminOverview });
  const reviewsQ = useQuery({ queryKey: ['admin-reviews'], queryFn: fetchAdminReviews });

  const modReviewMut = useMutation({
    mutationFn: (p: { id: string; status: 'published' | 'hidden' | 'flagged' }) =>
      moderateAdminReview(p.id, p.status),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-reviews'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      setFeedbackMsg('Review moderation status updated.');
    },
  });

  const ov = overviewQ.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Badge variant="accent">Platform Command Center</Badge>
          <h1 className="mt-2 text-2xl font-bold text-[var(--color-text-primary)]">
            PDFOLIR Leads, Revenue, Controls &amp; Ad Maintenance
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Full operational controls across leads, revenue, dynamic features, user access, and
            zero-PII sponsorship placements.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Admin sections">
          {TAB_ITEMS.map((tab) => {
            const pendingCount =
              tab.id === 'ads'
                ? (ov?.pending_ad_approvals ?? 0)
                : tab.id === 'apikeys'
                  ? (ov?.pending_api_key_approvals ?? 0)
                  : 0;
            return (
              <Button
                key={tab.id}
                size="sm"
                role="tab"
                aria-selected={activeTab === tab.id}
                variant={activeTab === tab.id ? 'primary' : 'secondary'}
                onClick={() => {
                  setActiveTab(tab.id);
                }}
              >
                {tab.label}
                {pendingCount > 0 ? (
                  <span className="ml-1.5 rounded-full bg-[var(--color-warning-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-warning-text)]">
                    {String(pendingCount)}
                  </span>
                ) : null}
              </Button>
            );
          })}
        </div>
      </div>

      {feedbackMsg ? (
        <Alert variant="success" title="Updated">
          {feedbackMsg}
        </Alert>
      ) : null}

      {activeTab === 'overview' ? (
        overviewQ.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
            <Spinner /> Loading live platform telemetry...
          </div>
        ) : overviewQ.error ? (
          <Alert variant="danger" title="Metrics Error">
            {overviewQ.error.message}
          </Alert>
        ) : ov ? (
          <div className="space-y-6">
            {(ov.pending_ad_approvals ?? 0) > 0 || (ov.pending_api_key_approvals ?? 0) > 0 ? (
              <Card className="flex flex-wrap items-center justify-between gap-3 border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-4">
                <div>
                  <p className="text-xs font-bold text-[var(--color-warning-text)]">
                    Admin Approval Queue Waiting
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {String(ov.pending_ad_approvals ?? 0)} sponsor campaign(s) and{' '}
                    {String(ov.pending_api_key_approvals ?? 0)} partner API key request(s) require
                    your manual approval before going live.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(ov.pending_ad_approvals ?? 0) > 0 ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setActiveTab('ads');
                      }}
                    >
                      Review Ad Approvals ({String(ov.pending_ad_approvals ?? 0)})
                    </Button>
                  ) : null}
                  {(ov.pending_api_key_approvals ?? 0) > 0 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActiveTab('apikeys');
                      }}
                    >
                      Review API Keys ({String(ov.pending_api_key_approvals ?? 0)})
                    </Button>
                  ) : null}
                </div>
              </Card>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-[var(--color-info-border)] p-4">
                <p className="text-xs text-[var(--color-text-muted)]">Total Revenue</p>
                <p className="mt-1 text-2xl font-bold text-[var(--color-success-text)]">
                  {formatUsdCents(ov.total_revenue_cents)}
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                  Ad Est: {formatUsdCents(ov.ad_estimated_revenue_cents)} · Direct:{' '}
                  {formatUsdCents(ov.direct_revenue_cents)}
                </p>
              </Card>
              <Card className="border-[var(--color-info-border)] p-4">
                <p className="text-xs text-[var(--color-text-muted)]">Total Leads</p>
                <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
                  {String(ov.total_leads)}
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-warning-text)]">
                  {String(ov.new_leads)} new · Pipeline: {formatUsdCents(ov.leads_pipeline_cents)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-[var(--color-text-muted)]">Active Users &amp; Orgs</p>
                <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
                  {String(ov.total_users)} / {String(ov.total_organisations)}
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                  Stored Docs: {String(ov.total_documents)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-[var(--color-text-muted)]">Ad Telemetry &amp; Status</p>
                <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
                  {String(ov.total_ad_impressions)} views · {String(ov.total_ad_clicks)} clicks
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                  Master Ads: {ov.ads_global_enabled ? 'Active' : 'Maintenance Paused'} · System:{' '}
                  {ov.maintenance_mode ? 'Maintenance' : 'Normal'}
                </p>
              </Card>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Completed Jobs', val: ov.completed_jobs },
                { label: 'Published Reviews', val: ov.published_reviews },
                { label: 'Active Ad Campaigns', val: ov.active_ad_campaigns },
                { label: 'Managed Features', val: ov.active_custom_features },
              ].map((stat) => (
                <Card key={stat.label} className="p-4">
                  <p className="text-xs text-[var(--color-text-muted)]">{stat.label}</p>
                  <p className="mt-1 text-xl font-bold text-[var(--color-text-primary)]">
                    {String(stat.val)}
                  </p>
                </Card>
              ))}
            </div>

            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Top Server Tools Used
              </h2>
              {ov.top_tools.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--color-text-muted)]">No tracked jobs yet.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {ov.top_tools.map((item) => (
                    <div key={item.tool_key} className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[var(--color-text-primary)]">
                        {item.tool_key}
                      </span>
                      <Badge variant="neutral">{String(item.job_count)} jobs</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ) : null
      ) : null}

      {activeTab === 'leads' ? <AdminLeadsTab onNotify={setFeedbackMsg} /> : null}
      {activeTab === 'revenue' ? <AdminRevenueTab onNotify={setFeedbackMsg} /> : null}
      {activeTab === 'features' ? <AdminFeaturesTab onNotify={setFeedbackMsg} /> : null}
      {activeTab === 'controls' ? <AdminControlsTab onNotify={setFeedbackMsg} /> : null}
      {activeTab === 'ads' ? <AdminAdsTab onNotify={setFeedbackMsg} /> : null}
      {activeTab === 'apikeys' ? <AdminPartnerApiKeysTab onNotify={setFeedbackMsg} /> : null}

      {activeTab === 'reviews' ? (
        <Card className="space-y-4 p-5">
          <h2 className="text-base font-bold text-[var(--color-text-primary)]">
            Community Reviews Moderation
          </h2>
          {reviewsQ.data?.items.map((rev) => (
            <div
              key={rev.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {rev.author_name}
                  </span>
                  <Badge variant={rev.moderation_status === 'published' ? 'success' : 'warning'}>
                    {rev.moderation_status}
                  </Badge>
                  <span className="text-xs text-amber-400">{'★'.repeat(rev.rating)}</span>
                </div>
                <p className="text-xs text-[var(--color-accent-primary-text)]">{rev.tool_used}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">{rev.comment}</p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    modReviewMut.mutate({ id: rev.id, status: 'published' });
                  }}
                >
                  Publish
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    modReviewMut.mutate({ id: rev.id, status: 'hidden' });
                  }}
                >
                  Hide
                </Button>
              </div>
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  );
}
