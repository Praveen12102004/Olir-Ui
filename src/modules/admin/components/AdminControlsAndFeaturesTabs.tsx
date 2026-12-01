import { useState, type SyntheticEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  approveAdCampaign,
  approveAdminPartnerKey,
  createAdCampaign,
  createAdminFeature,
  createAdvertiser,
  createRevenueEntry,
  deleteAdCampaign,
  deleteAdminFeature,
  fetchAdminAdsOverview,
  fetchAdminFeatures,
  fetchAdminPartnerKeys,
  fetchAdminUsers,
  fetchPlatformControls,
  rejectAdCampaign,
  revokeAdminPartnerKey,
  updateAdminFeature,
  updateAdminUserControl,
  updateAdvertiserStatus,
  updateCampaignDetails,
  updatePlatformControls,
  type AdminCampaignItem,
  type PartnerApiKeyIssuedResponse,
} from '../services/adminService';
import { Badge, Button, Card, Input, Spinner } from '@/shared/components/ui';
import { invalidatePlatformConfig } from '@/shared/hooks/usePlatformConfig';
import { formatUsdCents } from '@/shared/utils/format';
import type {
  AdPlacementStage,
  PlatformFeatureCategory,
  PlatformFeatureExecutionMode,
  PlatformFeatureStatus,
} from '@/shared/services/publicApiService';

export function AdminFeaturesTab({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const [featureKey, setFeatureKey] = useState('');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<PlatformFeatureCategory>('security');
  const [icon, setIcon] = useState('⚡');
  const [iconBg, setIconBg] = useState('#9A3412');
  const [routePath, setRoutePath] = useState('/tools');
  const [executionMode, setExecutionMode] = useState<PlatformFeatureExecutionMode>('hybrid');
  const [status, setStatus] = useState<PlatformFeatureStatus>('live');
  const [isNew, setIsNew] = useState(true);

  const featuresQ = useQuery({ queryKey: ['admin-features'], queryFn: fetchAdminFeatures });

  const createFeatMut = useMutation({
    mutationFn: createAdminFeature,
    onSuccess: (created) => {
      setFeatureKey('');
      setLabel('');
      setDescription('');
      void qc.invalidateQueries({ queryKey: ['admin-features'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      invalidatePlatformConfig();
      onNotify(`Feature "${created.label}" added to platform catalog!`);
    },
  });

  const updateFeatMut = useMutation({
    mutationFn: (p: { id: string; status: PlatformFeatureStatus }) =>
      updateAdminFeature(p.id, { status: p.status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-features'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      invalidatePlatformConfig();
      onNotify('Feature status updated.');
    },
  });

  const deleteFeatMut = useMutation({
    mutationFn: deleteAdminFeature,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-features'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      invalidatePlatformConfig();
      onNotify('Feature removed from dynamic registry.');
    },
  });

  const handleSubmit = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    createFeatMut.mutate({
      feature_key: featureKey.trim().toLowerCase(),
      label: label.trim(),
      description: description.trim(),
      category,
      icon: icon.trim() || '✨',
      icon_bg: iconBg,
      route_path: routePath.trim() || '/tools',
      execution_mode: executionMode,
      status,
      is_new: isNew,
      is_public: true,
      sort_order: 50,
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="space-y-3 p-5 lg:col-span-5">
        <Badge variant="accent">Dynamic Feature Registry</Badge>
        <h2 className="text-base font-bold text-[var(--color-text-primary)]">
          Add New Feature / Override Built-In
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Publish new workflows or toggle an existing tool key (e.g. <code>compress-pdf</code>) to
          maintenance, beta, or disabled live without redeploys.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Feature Key (slug)"
              value={featureKey}
              onChange={(e) => {
                setFeatureKey(e.target.value);
              }}
              placeholder="e.g. batch-stamp"
              required
            />
            <Input
              label="Display Title"
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
              }}
              placeholder="Batch Stamp PDF"
              required
            />
          </div>

          <Input
            label="Short Description"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
            }}
            placeholder="Describe what this PDF feature accomplishes..."
            required
          />

          <div className="grid grid-cols-3 gap-2">
            <Input
              label="Icon"
              value={icon}
              onChange={(e) => {
                setIcon(e.target.value);
              }}
            />
            <Input
              label="Accent Hex"
              value={iconBg}
              onChange={(e) => {
                setIconBg(e.target.value);
              }}
            />
            <Input
              label="Route Path"
              value={routePath}
              onChange={(e) => {
                setRoutePath(e.target.value);
              }}
              placeholder="/tool/sign-pdf"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="feat-cat"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Category
              </label>
              <select
                id="feat-cat"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as PlatformFeatureCategory);
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="organize">Organize</option>
                <option value="optimize">Optimize</option>
                <option value="edit">Edit</option>
                <option value="convert-from-pdf">Convert From</option>
                <option value="convert-to-pdf">Convert To</option>
                <option value="security">Security</option>
                <option value="ai">Intelligence</option>
                <option value="platform">Platform</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="feat-mode"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Engine Mode
              </label>
              <select
                id="feat-mode"
                value={executionMode}
                onChange={(e) => {
                  setExecutionMode(e.target.value as PlatformFeatureExecutionMode);
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="hybrid">Hybrid</option>
                <option value="browser">Browser</option>
                <option value="cloud">Worker</option>
                <option value="roadmap">Roadmap</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="feat-status"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Initial State
              </label>
              <select
                id="feat-status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as PlatformFeatureStatus);
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="live">Live</option>
                <option value="beta">Beta</option>
                <option value="coming-soon">Coming Soon</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--color-text-primary)]">
            <input
              type="checkbox"
              checked={isNew}
              onChange={(e) => {
                setIsNew(e.target.checked);
              }}
              className="h-4 w-4 accent-[var(--color-accent-primary)]"
            />
            Show &quot;New!&quot; highlight badge on Homepage
          </label>

          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={
              featureKey.trim().length < 2 ||
              label.trim().length < 2 ||
              description.trim().length < 6 ||
              createFeatMut.isPending
            }
            isLoading={createFeatMut.isPending}
          >
            Add Feature Flag
          </Button>
        </form>
      </Card>

      <Card className="space-y-4 p-5 lg:col-span-7">
        <h2 className="text-base font-bold text-[var(--color-text-primary)]">
          Managed Platform Features
        </h2>
        {featuresQ.isLoading ? (
          <Spinner />
        ) : (featuresQ.data?.length ?? 0) === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
            No custom feature flags added yet. Built-in tools remain live by default.
          </p>
        ) : (
          <div className="space-y-3">
            {featuresQ.data?.map((feat) => (
              <div
                key={feat.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {feat.icon} {feat.label}
                    </span>
                    <Badge
                      variant={
                        feat.status === 'live'
                          ? 'success'
                          : feat.status === 'maintenance' || feat.status === 'disabled'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {feat.status}
                    </Badge>
                    <Badge variant="neutral">{feat.feature_key}</Badge>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {feat.description} ({feat.route_path})
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      updateFeatMut.mutate({ id: feat.id, status: 'live' });
                    }}
                  >
                    Live
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      updateFeatMut.mutate({ id: feat.id, status: 'maintenance' });
                    }}
                  >
                    Maintenance
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      updateFeatMut.mutate({ id: feat.id, status: 'disabled' });
                    }}
                  >
                    Disable
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      deleteFeatMut.mutate(feat.id);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AdminControlsTab({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const [userSearch, setUserSearch] = useState('');
  const [bannerDraft, setBannerDraft] = useState<string | null>(null);

  const controlsQ = useQuery({
    queryKey: ['admin-controls-settings'],
    queryFn: fetchPlatformControls,
  });
  const usersQ = useQuery({
    queryKey: ['admin-controls-users', userSearch],
    queryFn: () => fetchAdminUsers(userSearch),
  });

  const updateControlsMut = useMutation({
    mutationFn: updatePlatformControls,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-controls-settings'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      invalidatePlatformConfig();
      onNotify('Platform control switch saved immediately.');
    },
  });

  const updateUserMut = useMutation({
    mutationFn: (p: {
      id: string;
      status?: 'active' | 'suspended';
      platform_role?: 'user' | 'admin';
    }) => updateAdminUserControl(p.id, { status: p.status, platform_role: p.platform_role }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-controls-users'] });
      onNotify('User access control updated cleanly.');
    },
  });

  const ctrl = controlsQ.data;
  const activeBanner = bannerDraft ?? ctrl?.maintenance_message ?? '';

  type BooleanControlKey =
    | 'maintenance_mode'
    | 'public_uploads_enabled'
    | 'public_reviews_enabled'
    | 'public_leads_enabled'
    | 'zero_knowledge_shares_enabled';

  const SWITCHES: Array<{
    key: BooleanControlKey;
    label: string;
    detail: string;
  }> = [
    {
      key: 'maintenance_mode',
      label: 'Global Maintenance Banner',
      detail: 'Displays notice banner across public pages while preserving read access.',
    },
    {
      key: 'public_uploads_enabled',
      label: 'Public Cloud Worker Uploads',
      detail: 'Allow or pause public server worker execution (/api/v1/pdf/public/execute).',
    },
    {
      key: 'public_reviews_enabled',
      label: 'Community Reviews Intake',
      detail: 'Allow or temporarily pause new public review submissions.',
    },
    {
      key: 'public_leads_enabled',
      label: 'Sponsor & Enterprise Lead Form',
      detail: 'Allow or pause public lead submissions on the homepage.',
    },
    {
      key: 'zero_knowledge_shares_enabled',
      label: 'Burn-After-Download Share Creation',
      detail: 'Allow or pause encrypted ephemeral file link creation.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="space-y-4 p-5 lg:col-span-6">
          <h2 className="text-base font-bold text-[var(--color-text-primary)]">
            Global Operational Kill-Switches
          </h2>
          {!ctrl ? (
            <Spinner />
          ) : (
            <div className="space-y-3">
              {SWITCHES.map((sw) => {
                const enabled = ctrl[sw.key];
                return (
                  <div
                    key={sw.key}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {sw.label}
                      </p>
                      <p className="text-xs text-[var(--color-text-muted)]">{sw.detail}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={enabled ? 'primary' : 'secondary'}
                      onClick={() => {
                        updateControlsMut.mutate({ [sw.key]: !enabled });
                      }}
                    >
                      {enabled ? 'Enabled' : 'Disabled'}
                    </Button>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-end gap-2 border-t border-[var(--color-border-default)] pt-3">
                <div className="min-w-[200px] flex-1">
                  <Input
                    label="Maintenance Notice Copy"
                    value={activeBanner}
                    onChange={(e) => {
                      setBannerDraft(e.target.value);
                    }}
                    placeholder="Scheduled security & PDF worker upgrade in progress..."
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    updateControlsMut.mutate({
                      maintenance_message: activeBanner.trim() || null,
                    });
                  }}
                >
                  Save Banner Text
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-4 p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              User Access &amp; Role Controls
            </h2>
            <Badge variant="neutral">{String(usersQ.data?.total ?? 0)} accounts</Badge>
          </div>
          <Input
            label="Filter accounts by email or display name"
            value={userSearch}
            onChange={(e) => {
              setUserSearch(e.target.value);
            }}
            placeholder="Search user..."
          />
          <div className="max-h-96 space-y-2.5 overflow-auto pr-1">
            {usersQ.data?.items.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {u.display_name}
                    </span>
                    <Badge variant={u.platform_role === 'admin' ? 'accent' : 'neutral'}>
                      {u.platform_role}
                    </Badge>
                    <Badge variant={u.status === 'active' ? 'success' : 'danger'}>{u.status}</Badge>
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)]">{u.email}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      updateUserMut.mutate({
                        id: u.id,
                        status: u.status === 'active' ? 'suspended' : 'active',
                      });
                    }}
                  >
                    {u.status === 'active' ? 'Suspend' : 'Activate'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      updateUserMut.mutate({
                        id: u.id,
                        platform_role: u.platform_role === 'admin' ? 'user' : 'admin',
                      });
                    }}
                  >
                    {u.platform_role === 'admin' ? 'Demote' : 'Make Admin'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="border-[var(--color-success-border)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Badge variant="success">Clean-Room IP &amp; Copyright Safety Verified</Badge>
            <h3 className="mt-2 text-sm font-bold text-[var(--color-text-primary)]">
              Original Brand Identity &amp; Permissive Dependency Posture
            </h3>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              PDFOLIR runs strictly on permissive dependencies (MIT, BSD-3-Clause, Apache-2.0,
              MPL-2.0; zero AGPL copyleft engines). Ad slots and sponsor copy never ingest user
              documents or third-party trademarked branding.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function AdminAdsTab({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const [advName, setAdvName] = useState('');
  const [advWebsite, setAdvWebsite] = useState('https://example.org');

  const [campAdvId, setCampAdvId] = useState('');
  const [campTitle, setCampTitle] = useState('');
  const [campPlacement, setCampPlacement] = useState<AdPlacementStage>('starting');
  const [campHeadline, setCampHeadline] = useState('');
  const [campBody, setCampBody] = useState('');
  const [campCta, setCampCta] = useState('Learn More');
  const [campTargetUrl, setCampTargetUrl] = useState('https://example.org');
  const [cpmUsd, setCpmUsd] = useState('4.50');
  const [cpcUsd, setCpcUsd] = useState('0.25');
  const [flatUsd, setFlatUsd] = useState('0');
  const [queueForApproval, setQueueForApproval] = useState(true);
  const [loopSecondsDraft, setLoopSecondsDraft] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const adsQ = useQuery({ queryKey: ['admin-ads'], queryFn: fetchAdminAdsOverview });
  const controlsQ = useQuery({
    queryKey: ['admin-controls-settings'],
    queryFn: fetchPlatformControls,
  });

  const toggleSlotCtrlMut = useMutation({
    mutationFn: updatePlatformControls,
    onSuccess: () => {
      setLoopSecondsDraft(null);
      void qc.invalidateQueries({ queryKey: ['admin-controls-settings'] });
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      void qc.invalidateQueries({ queryKey: ['public-platform-config'] });
      onNotify('Ad slot maintenance & loop rotation interval updated live.');
    },
  });

  const createAdvMut = useMutation({
    mutationFn: createAdvertiser,
    onSuccess: (created) => {
      setAdvName('');
      setCampAdvId(created.id);
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      onNotify(`Advertiser "${created.name}" created cleanly.`);
    },
  });

  const toggleAdvMut = useMutation({
    mutationFn: (p: {
      id: string;
      status: 'pending_approval' | 'active' | 'paused' | 'archived' | 'rejected';
    }) => updateAdvertiserStatus(p.id, p.status),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      onNotify('Sponsor status updated.');
    },
  });

  const createCampMut = useMutation({
    mutationFn: createAdCampaign,
    onSuccess: (created) => {
      setCampTitle('');
      setCampHeadline('');
      setCampBody('');
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      void qc.invalidateQueries({ queryKey: ['admin-revenue'] });
      onNotify(
        created.approval_status === 'pending'
          ? 'Sponsor creative submitted to Pending Admin Approval queue!'
          : 'Sponsor campaign activated cleanly in Ad Loop!',
      );
    },
  });

  const approveCampMut = useMutation({
    mutationFn: approveAdCampaign,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Campaign approved and added to live simultaneous Ad Loop!');
    },
  });

  const approveAndRevMut = useMutation({
    mutationFn: async (camp: AdminCampaignItem) => {
      const approved = await approveAdCampaign(camp.id);
      const feeCents =
        (camp.flat_fee_cents ?? 0) > 0 ? (camp.flat_fee_cents ?? 0) : (camp.budget_cents ?? 0);
      if (feeCents > 0) {
        await createRevenueEntry({
          title: camp.title,
          source_type: 'sponsor_deal',
          counterparty: camp.advertiser_name,
          amount_cents: feeCents,
          currency: 'USD',
          billing_cycle: 'monthly',
          status: 'received',
          notes: `Approved ad loop placement (${camp.placement})`,
        });
      }
      return approved;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      void qc.invalidateQueries({ queryKey: ['admin-revenue'] });
      onNotify('Campaign approved for Ad Loop and fee logged in Revenue Ledger.');
    },
  });

  const rejectCampMut = useMutation({
    mutationFn: (p: { id: string; reason: string }) => rejectAdCampaign(p.id, p.reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Campaign rejected and blocked from public Ad Loop slots.');
    },
  });

  const updateCampMut = useMutation({
    mutationFn: (p: {
      id: string;
      status?: 'active' | 'paused' | 'ended';
      placement?: AdPlacementStage;
    }) => updateCampaignDetails(p.id, { status: p.status, placement: p.placement }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Campaign updated.');
    },
  });

  const deleteCampMut = useMutation({
    mutationFn: deleteAdCampaign,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      void qc.invalidateQueries({ queryKey: ['admin-revenue'] });
      onNotify('Campaign deleted.');
    },
  });

  const ctrl = controlsQ.data;
  const pendingCampaigns =
    adsQ.data?.campaigns.filter(
      (c) => c.approval_status === 'pending' || c.status === 'pending_approval',
    ) ?? [];
  const activeApprovedLoopCount =
    adsQ.data?.campaigns.filter(
      (c) =>
        c.status === 'active' &&
        (c.approval_status === undefined || c.approval_status === 'approved'),
    ).length ?? 0;
  const loopIntervalValue =
    loopSecondsDraft ??
    String(ctrl?.ad_rotation_interval_seconds ?? adsQ.data?.rotation_interval_seconds ?? 8);

  return (
    <div className="space-y-6">
      {/* Ad Maintenance Slot Toggles & Multi-Company Loop Speed */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Badge variant="accent">Ad Slot Maintenance &amp; Multi-Company Loop</Badge>
            <h2 className="mt-1 text-base font-bold text-[var(--color-text-primary)]">
              Master Ad Kill-Switch, Placement Controls &amp; Loop Timing
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">
              Active Approved Loop: {String(activeApprovedLoopCount)} company slot(s)
            </Badge>
            {adsQ.data ? (
              <Badge variant="success">
                Est. Ad Revenue: {formatUsdCents(adsQ.data.total_estimated_revenue_cents ?? 0)} ·
                CTR {(adsQ.data.overall_ctr_percent ?? 0).toFixed(2)}%
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              { key: 'ads_global_enabled', title: 'Master Global Ads' },
              { key: 'ad_slot_starting_enabled', title: 'Starting Slot' },
              { key: 'ad_slot_processing_enabled', title: 'Processing Slot' },
              { key: 'ad_slot_download_enabled', title: 'Download Slot' },
            ] as const
          ).map((slot) => {
            const on = ctrl ? ctrl[slot.key] : true;
            return (
              <div
                key={slot.key}
                className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
              >
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {slot.title}
                </span>
                <Button
                  size="sm"
                  variant={on ? 'primary' : 'danger'}
                  onClick={() => {
                    toggleSlotCtrlMut.mutate({ [slot.key]: !on });
                  }}
                >
                  {on ? 'Active' : 'Paused'}
                </Button>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end gap-3 border-t border-[var(--color-border-default)] pt-3">
          <div className="w-56">
            <Input
              label="Simultaneous Ad Loop Interval (sec, 3-120)"
              type="number"
              min={3}
              max={120}
              value={loopIntervalValue}
              onChange={(e) => {
                setLoopSecondsDraft(e.target.value);
              }}
            />
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={toggleSlotCtrlMut.isPending}
            onClick={() => {
              const clamped = Math.min(
                120,
                Math.max(3, Math.round(Number(loopIntervalValue) || 8)),
              );
              toggleSlotCtrlMut.mutate({ ad_rotation_interval_seconds: clamped });
            }}
          >
            Save Loop Speed
          </Button>
          <p className="text-xs text-[var(--color-text-muted)]">
            Rotates all approved active company sponsors fairly across placements every{' '}
            {loopIntervalValue}s.
          </p>
        </div>
      </Card>

      {/* Pending Admin Approval Queue */}
      <Card className="space-y-4 border-amber-500/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Badge variant={pendingCampaigns.length > 0 ? 'warning' : 'success'}>
              Admin Approval Gate ({String(pendingCampaigns.length)} pending)
            </Badge>
            <h2 className="mt-1 text-base font-bold text-[var(--color-text-primary)]">
              Pending Sponsor Campaigns (Must Approve Before Ad Loop)
            </h2>
          </div>
        </div>

        {pendingCampaigns.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)]">
            No sponsor creatives waiting in the approval queue right now. Self-serve submissions
            from
            <code> /sponsor </code> automatically pause here until you approve them.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingCampaigns.map((camp) => {
              const reasonVal = rejectReasons[camp.id] ?? 'Does not meet brand guidelines';
              return (
                <div
                  key={camp.id}
                  className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-warning-border)] bg-[var(--color-bg-subtle)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--color-text-primary)]">
                          {camp.headline}
                        </span>
                        <Badge variant="warning">Pending Approval</Badge>
                        <Badge variant="accent">{camp.placement}</Badge>
                      </div>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Company:{' '}
                        <strong className="text-[var(--color-text-primary)]">
                          {camp.advertiser_name}
                        </strong>{' '}
                        · Title: {camp.title} · URL: {camp.target_url}
                      </p>
                      <p className="text-xs text-[var(--color-text-muted)]">{camp.body_text}</p>
                      <p className="text-[11px] font-medium text-[var(--color-success-text)]">
                        Proposed Terms: Flat {formatUsdCents(camp.flat_fee_cents ?? 0)} · CPM{' '}
                        {formatUsdCents(camp.cpm_cents ?? 0)} · CPC{' '}
                        {formatUsdCents(camp.cpc_cents ?? 0)}
                        {camp.budget_cents
                          ? ` · Budget Cap ${formatUsdCents(camp.budget_cents)}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={approveCampMut.isPending}
                      onClick={() => {
                        approveCampMut.mutate(camp.id);
                      }}
                    >
                      Approve &amp; Enter Ad Loop
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={approveAndRevMut.isPending}
                      onClick={() => {
                        approveAndRevMut.mutate(camp);
                      }}
                    >
                      Approve + Log Revenue
                    </Button>
                    <input
                      type="text"
                      aria-label={`Rejection reason for ${camp.headline}`}
                      value={reasonVal}
                      onChange={(e) => {
                        setRejectReasons((prev) => ({ ...prev, [camp.id]: e.target.value }));
                      }}
                      className="min-w-[180px] flex-1 rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                    />
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={rejectCampMut.isPending}
                      onClick={() => {
                        rejectCampMut.mutate({
                          id: camp.id,
                          reason: reasonVal.trim() || 'Rejected by Admin',
                        });
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              1. Add Sponsor Organization
            </h2>
            <Input
              label="Sponsor Name"
              value={advName}
              onChange={(e) => {
                setAdvName(e.target.value);
              }}
              placeholder="e.g. CloudDocs Partner"
            />
            <Input
              label="Website URL"
              value={advWebsite}
              onChange={(e) => {
                setAdvWebsite(e.target.value);
              }}
            />
            <Button
              variant="primary"
              size="sm"
              disabled={advName.trim().length < 2 || createAdvMut.isPending}
              onClick={() => {
                createAdvMut.mutate({
                  name: advName.trim(),
                  website_url: advWebsite.trim() || undefined,
                });
              }}
            >
              Create Advertiser
            </Button>
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              2. Launch Sponsor Creative &amp; Revenue Rates
            </h2>
            <select
              aria-label="Advertiser selector"
              value={campAdvId || (adsQ.data?.advertisers[0]?.id ?? '')}
              onChange={(e) => {
                setCampAdvId(e.target.value);
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
            >
              <option value="">Select Sponsor...</option>
              {adsQ.data?.advertisers.map((adv) => (
                <option key={adv.id} value={adv.id}>
                  {adv.name} ({adv.status})
                </option>
              ))}
            </select>
            <Input
              label="Campaign Title"
              value={campTitle}
              onChange={(e) => {
                setCampTitle(e.target.value);
              }}
              placeholder="Processing Sponsor Q4"
            />
            <select
              aria-label="Ad placement stage"
              value={campPlacement}
              onChange={(e) => {
                setCampPlacement(e.target.value as AdPlacementStage);
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
            >
              <option value="starting">Starting Stage</option>
              <option value="processing">Processing / Upload Stage</option>
              <option value="download">Download Complete Stage</option>
            </select>
            <Input
              label="Ad Headline"
              value={campHeadline}
              onChange={(e) => {
                setCampHeadline(e.target.value);
              }}
              placeholder="Fast Private Document Storage"
            />
            <Input
              label="Body Copy"
              value={campBody}
              onChange={(e) => {
                setCampBody(e.target.value);
              }}
              placeholder="Zero PII tracking. Powers free tools globally."
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="CTA Label"
                value={campCta}
                onChange={(e) => {
                  setCampCta(e.target.value);
                }}
              />
              <Input
                label="Target URL"
                value={campTargetUrl}
                onChange={(e) => {
                  setCampTargetUrl(e.target.value);
                }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Input
                label="CPM ($/1k views)"
                type="number"
                min="0"
                step="0.01"
                value={cpmUsd}
                onChange={(e) => {
                  setCpmUsd(e.target.value);
                }}
              />
              <Input
                label="CPC ($/click)"
                type="number"
                min="0"
                step="0.01"
                value={cpcUsd}
                onChange={(e) => {
                  setCpcUsd(e.target.value);
                }}
              />
              <Input
                label="Flat Fee ($)"
                type="number"
                min="0"
                step="1"
                value={flatUsd}
                onChange={(e) => {
                  setFlatUsd(e.target.value);
                }}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                checked={queueForApproval}
                onChange={(e) => {
                  setQueueForApproval(e.target.checked);
                }}
                className="h-4 w-4 accent-[var(--color-accent-primary)]"
              />
              Queue in Pending Admin Approval (recommended before live loop)
            </label>
            <Button
              variant="primary"
              size="sm"
              disabled={createCampMut.isPending}
              onClick={() => {
                const chosenAdv = campAdvId || adsQ.data?.advertisers[0]?.id;
                if (!chosenAdv) return;
                createCampMut.mutate({
                  advertiser_id: chosenAdv,
                  title: campTitle || campHeadline,
                  placement: campPlacement,
                  priority: 10,
                  headline: campHeadline,
                  body_text: campBody,
                  cta_label: campCta || 'Learn More',
                  target_url: campTargetUrl,
                  badge_text: 'SPONSORED',
                  cpm_cents: Math.max(0, Math.round(Number(cpmUsd || '0') * 100)),
                  cpc_cents: Math.max(0, Math.round(Number(cpcUsd || '0') * 100)),
                  flat_fee_cents: Math.max(0, Math.round(Number(flatUsd || '0') * 100)),
                  require_approval: queueForApproval,
                });
              }}
            >
              {queueForApproval ? 'Submit to Pending Approval' : 'Publish Straight to Ad Loop'}
            </Button>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-7">
          <Card className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Live Sponsorship Telemetry &amp; Maintenance
              </h2>
              <Badge variant="neutral">
                {String(adsQ.data?.total_impressions ?? 0)} views ·{' '}
                {String(adsQ.data?.total_clicks ?? 0)} clicks
              </Badge>
            </div>
            <div className="space-y-3">
              {adsQ.data?.campaigns.map((camp) => {
                const isPendingOrRejected =
                  camp.approval_status === 'pending' ||
                  camp.approval_status === 'rejected' ||
                  camp.status === 'pending_approval' ||
                  camp.status === 'rejected';
                return (
                  <div
                    key={camp.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                          {camp.headline}
                        </span>
                        <Badge
                          variant={
                            camp.status === 'active'
                              ? 'success'
                              : camp.status === 'pending_approval'
                                ? 'warning'
                                : camp.status === 'rejected'
                                  ? 'danger'
                                  : 'neutral'
                          }
                        >
                          {camp.status}
                        </Badge>
                        {camp.approval_status ? (
                          <Badge
                            variant={
                              camp.approval_status === 'approved'
                                ? 'success'
                                : camp.approval_status === 'pending'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {camp.approval_status}
                          </Badge>
                        ) : null}
                        <Badge variant="accent">{camp.placement}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                        {camp.advertiser_name} · {String(camp.impressions)} views ·{' '}
                        {String(camp.clicks)} clicks ({(camp.ctr_percent ?? 0).toFixed(1)}% CTR) ·
                        Est. {formatUsdCents(camp.estimated_revenue_cents ?? 0)}
                      </p>
                      {camp.rejection_reason ? (
                        <p className="mt-1 text-[11px] text-rose-300">
                          Rejection reason: {camp.rejection_reason}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {isPendingOrRejected ? (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            approveCampMut.mutate(camp.id);
                          }}
                        >
                          Approve Now
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            updateCampMut.mutate({
                              id: camp.id,
                              status: camp.status === 'active' ? 'paused' : 'active',
                            });
                          }}
                        >
                          {camp.status === 'active' ? 'Pause' : 'Activate'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          deleteCampMut.mutate(camp.id);
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              Registered Sponsors
            </h2>
            <div className="space-y-2">
              {adsQ.data?.advertisers.map((adv) => (
                <div
                  key={adv.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {adv.name}
                      </span>
                      <Badge variant={adv.status === 'active' ? 'success' : 'warning'}>
                        {adv.status}
                      </Badge>
                    </div>
                    {adv.website_url ? (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {adv.website_url}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      toggleAdvMut.mutate({
                        id: adv.id,
                        status: adv.status === 'active' ? 'paused' : 'active',
                      });
                    }}
                  >
                    {adv.status === 'active' ? 'Pause Sponsor' : 'Activate'}
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function AdminPartnerApiKeysTab({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const [issuedKeyBanner, setIssuedKeyBanner] = useState<PartnerApiKeyIssuedResponse | null>(null);

  const keysQ = useQuery({ queryKey: ['admin-partner-keys'], queryFn: fetchAdminPartnerKeys });

  const approveMut = useMutation({
    mutationFn: (keyId: string) => approveAdminPartnerKey(keyId),
    onSuccess: (issued) => {
      setIssuedKeyBanner(issued);
      void qc.invalidateQueries({ queryKey: ['admin-partner-keys'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify(
        `Partner API Key approved for ${issued.key.company_name}. Copy the one-time token shown above!`,
      );
    },
  });

  const revokeMut = useMutation({
    mutationFn: revokeAdminPartnerKey,
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: ['admin-partner-keys'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify(`Partner key ${updated.key_prefix}... marked ${updated.approval_status}.`);
    },
  });

  if (keysQ.isLoading) {
    return (
      <Card className="flex items-center gap-2 p-6 text-sm text-[var(--color-text-secondary)]">
        <Spinner /> Loading Partner B2B API keys...
      </Card>
    );
  }

  const data = keysQ.data;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Pending Key Requests</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-warning-text)]">
            {String(data?.pending_count ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Approved Partner Keys</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-success-text)]">
            {String(data?.approved_count ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Partner API Requests</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
            {String(data?.total_requests ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Monthly Committed B2B MRR</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-accent-primary-text)]">
            {formatUsdCents(data?.monthly_committed_cents ?? 0)}
          </p>
        </Card>
      </div>

      {issuedKeyBanner ? (
        <Card className="space-y-2 border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="success">One-Time Secret API Key Issued</Badge>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setIssuedKeyBanner(null);
              }}
            >
              Dismiss
            </Button>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Copy and deliver this bearer token to{' '}
            <strong className="text-[var(--color-text-primary)]">
              {issuedKeyBanner.key.company_name}
            </strong>{' '}
            (header <code>X-API-Key</code>). It cannot be retrieved in plaintext again:
          </p>
          <div className="flex flex-wrap items-center gap-2 rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-3">
            <code className="flex-1 break-all font-mono text-xs text-[var(--color-success-text)]">
              {issuedKeyBanner.plaintext_api_key}
            </code>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard.writeText(issuedKeyBanner.plaintext_api_key);
                onNotify('API key copied to clipboard.');
              }}
            >
              Copy Key
            </Button>
          </div>
        </Card>
      ) : null}

      <Card className="space-y-4 p-5">
        <h2 className="text-base font-bold text-[var(--color-text-primary)]">
          Partner B2B API Key Governance
        </h2>
        {!data || data.items.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
            No Partner API Key applications submitted yet. Applications from <code>/sponsor</code>{' '}
            appear here in Pending Approval.
          </p>
        ) : (
          <div className="space-y-3">
            {data.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {item.company_name}
                    </span>
                    <Badge
                      variant={
                        item.approval_status === 'approved'
                          ? 'success'
                          : item.approval_status === 'pending'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {item.approval_status}
                    </Badge>
                    <Badge variant="accent">{item.plan_tier}</Badge>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {item.key_prefix}***
                    </span>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {item.contact_email} · {formatUsdCents(item.monthly_price_cents)}/mo ·{' '}
                    {String(item.rate_limit_per_minute)} req/min · {String(item.requests_count)}{' '}
                    calls made
                  </p>
                  {item.use_case ? (
                    <p className="text-xs text-[var(--color-text-muted)]">{item.use_case}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.approval_status === 'pending' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={approveMut.isPending}
                      onClick={() => {
                        approveMut.mutate(item.id);
                      }}
                    >
                      Approve &amp; Issue Key
                    </Button>
                  ) : null}
                  {item.approval_status === 'pending' || item.approval_status === 'approved' ? (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={revokeMut.isPending}
                      onClick={() => {
                        revokeMut.mutate(item.id);
                      }}
                    >
                      {item.approval_status === 'pending' ? 'Reject' : 'Revoke'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
