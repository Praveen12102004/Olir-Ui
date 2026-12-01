import { useState, type SyntheticEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAdCampaign,
  createAdvertiser,
  createRevenueEntry,
  deleteRevenueEntry,
  fetchAdminLeads,
  fetchAdminRevenue,
  updateAdminLead,
  updateRevenueEntry,
  type AdminLeadItem,
  type LeadStatus,
  type RevenueBillingCycle,
  type RevenueSourceType,
  type RevenueStatus,
} from '../services/adminService';
import { Badge, Button, Card, Input, Spinner } from '@/shared/components/ui';
import { formatUsdCents } from '@/shared/utils/format';

export function AdminLeadsTab({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all');
  const [dealInputs, setDealInputs] = useState<Record<string, string>>({});

  const leadsQ = useQuery({
    queryKey: ['admin-leads', statusFilter],
    queryFn: () => fetchAdminLeads(statusFilter === 'all' ? undefined : statusFilter),
  });

  const updateLeadMut = useMutation({
    mutationFn: (p: { id: string; status?: LeadStatus; estimated_deal_cents?: number }) =>
      updateAdminLead(p.id, { status: p.status, estimated_deal_cents: p.estimated_deal_cents }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-leads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Lead status & pipeline updated.');
    },
  });

  const queueAdApprovalMut = useMutation({
    mutationFn: async (lead: AdminLeadItem) => {
      const sponsorName = (lead.company || lead.name).trim() || 'Partner Sponsor';
      const adv = await createAdvertiser({
        name: sponsorName,
        contact_email: lead.email,
        require_approval: true,
      });
      await createAdCampaign({
        advertiser_id: adv.id,
        title: `${sponsorName} Sponsorship`,
        placement: 'starting',
        priority: 10,
        headline: `${sponsorName} — PDFOLIR Partner`,
        body_text:
          lead.message?.slice(0, 280) ||
          'Privacy-isolated sponsor placement awaiting Admin review.',
        cta_label: 'Visit Sponsor',
        target_url: 'https://pdfolir.example.com/partner',
        badge_text: 'SPONSORED',
        flat_fee_cents: lead.estimated_deal_cents,
        require_approval: true,
      });
      await updateAdminLead(lead.id, { status: 'qualified' });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-leads'] });
      void qc.invalidateQueries({ queryKey: ['admin-ads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify(
        'Lead queued in Pending Admin Approval! Open Ad Maintenance to review & approve before it enters the Ad Loop.',
      );
    },
  });

  const logLeadRevenueMut = useMutation({
    mutationFn: async (lead: AdminLeadItem) => {
      const sponsorName = (lead.company || lead.name).trim() || 'Partner Deal';
      await createRevenueEntry({
        title: `${sponsorName} Deal`,
        source_type: lead.interest_type === 'enterprise_api' ? 'partner_api' : 'sponsor_deal',
        counterparty: sponsorName,
        amount_cents: lead.estimated_deal_cents > 0 ? lead.estimated_deal_cents : 25000,
        currency: 'USD',
        billing_cycle: 'monthly',
        status: 'pending',
        notes: `Converted from inbound lead (${lead.email})`,
      });
      await updateAdminLead(lead.id, { status: 'qualified' });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-revenue'] });
      void qc.invalidateQueries({ queryKey: ['admin-leads'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Pending invoice created in Revenue Ledger & lead marked qualified.');
    },
  });

  if (leadsQ.isLoading) {
    return (
      <Card className="flex items-center gap-2 p-6 text-sm text-[var(--color-text-secondary)]">
        <Spinner /> Loading inbound leads...
      </Card>
    );
  }

  const data = leadsQ.data;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Total Leads</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
            {String(data?.total ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">New / Uncontacted</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-warning-text)]">
            {String(data?.new_count ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Qualified Deals</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-success-text)]">
            {String(data?.qualified_count ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Active Pipeline Value</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-accent-primary-text)]">
            {formatUsdCents(data?.pipeline_value_cents ?? 0)}
          </p>
        </Card>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[var(--color-text-primary)]">
            Sponsor, Workspace &amp; API Leads
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'new', 'contacted', 'qualified', 'archived'] as const).map((s) => (
              <Button
                key={s}
                size="sm"
                variant={statusFilter === s ? 'primary' : 'secondary'}
                onClick={() => {
                  setStatusFilter(s);
                }}
              >
                {s.toUpperCase()}
              </Button>
            ))}
          </div>
        </div>

        {!data || data.items.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
            No leads recorded under this filter yet.
          </p>
        ) : (
          <div className="space-y-3">
            {data.items.map((lead) => {
              const dealVal = dealInputs[lead.id] ?? (lead.estimated_deal_cents / 100).toFixed(0);
              return (
                <div
                  key={lead.id}
                  className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {lead.name}
                      </span>
                      <Badge
                        variant={
                          lead.status === 'qualified'
                            ? 'success'
                            : lead.status === 'new'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {lead.status}
                      </Badge>
                      <Badge variant="accent">{lead.interest_type.replaceAll('_', ' ')}</Badge>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {lead.email}
                      {lead.company ? ` · ${lead.company}` : ''} · Source: {lead.source_path}
                    </p>
                    {lead.message ? (
                      <p className="text-xs text-[var(--color-text-muted)]">{lead.message}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                      <span>Est $</span>
                      <input
                        type="number"
                        min={0}
                        aria-label={`Estimated deal value for ${lead.name}`}
                        value={dealVal}
                        onChange={(e) => {
                          setDealInputs((prev) => ({ ...prev, [lead.id]: e.target.value }));
                        }}
                        className="w-24 rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
                      />
                    </label>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const parsed = Math.max(0, Math.round(Number(dealVal || '0') * 100));
                        updateLeadMut.mutate({ id: lead.id, estimated_deal_cents: parsed });
                      }}
                    >
                      Save $
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        updateLeadMut.mutate({ id: lead.id, status: 'contacted' });
                      }}
                    >
                      Contacted
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        updateLeadMut.mutate({ id: lead.id, status: 'qualified' });
                      }}
                    >
                      Qualify
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={queueAdApprovalMut.isPending}
                      onClick={() => {
                        queueAdApprovalMut.mutate(lead);
                      }}
                    >
                      Queue Ad Approval
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={logLeadRevenueMut.isPending}
                      onClick={() => {
                        logLeadRevenueMut.mutate(lead);
                      }}
                    >
                      Log Revenue
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        updateLeadMut.mutate({ id: lead.id, status: 'archived' });
                      }}
                    >
                      Archive
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AdminRevenueTab({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState<RevenueSourceType>('sponsor_deal');
  const [counterparty, setCounterparty] = useState('');
  const [amountUsd, setAmountUsd] = useState('250');
  const [billingCycle, setBillingCycle] = useState<RevenueBillingCycle>('monthly');
  const [status, setStatus] = useState<RevenueStatus>('received');
  const [referenceCode, setReferenceCode] = useState('');
  const [notes, setNotes] = useState('');

  const revQ = useQuery({ queryKey: ['admin-revenue'], queryFn: fetchAdminRevenue });

  const createRevMut = useMutation({
    mutationFn: createRevenueEntry,
    onSuccess: () => {
      setTitle('');
      setCounterparty('');
      setReferenceCode('');
      setNotes('');
      void qc.invalidateQueries({ queryKey: ['admin-revenue'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Revenue entry recorded cleanly.');
    },
  });

  const updateRevMut = useMutation({
    mutationFn: (p: { id: string; status: RevenueStatus }) =>
      updateRevenueEntry(p.id, { status: p.status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-revenue'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Revenue status updated.');
    },
  });

  const deleteRevMut = useMutation({
    mutationFn: deleteRevenueEntry,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-revenue'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      onNotify('Revenue entry removed.');
    },
  });

  const handleCreate = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cents = Math.max(0, Math.round(Number(amountUsd || '0') * 100));
    createRevMut.mutate({
      title: title.trim(),
      source_type: sourceType,
      counterparty: counterparty.trim() || undefined,
      amount_cents: cents,
      currency: 'USD',
      billing_cycle: billingCycle,
      status,
      reference_code: referenceCode.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  if (revQ.isLoading) {
    return (
      <Card className="flex items-center gap-2 p-6 text-sm text-[var(--color-text-secondary)]">
        <Spinner /> Loading revenue telemetry...
      </Card>
    );
  }

  const rev = revQ.data;
  const totalRevDenom = Math.max(1, rev?.total_revenue_cents ?? 1);
  const directSharePct = Math.min(
    100,
    Math.round(((rev?.direct_received_cents ?? 0) / totalRevDenom) * 100),
  );
  const adSharePct = Math.min(
    100 - directSharePct,
    Math.round(((rev?.ad_estimated_cents ?? 0) / totalRevDenom) * 100),
  );

  const handleExportCsv = () => {
    if (!rev || rev.items.length === 0) return;
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v);
      const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const header = [
      'Title',
      'Source Type',
      'Counterparty',
      'Amount USD',
      'Currency',
      'Billing Cycle',
      'Status',
      'Reference Code',
      'Recorded At',
    ].join(',');
    const rows = rev.items.map((item) =>
      [
        esc(item.title),
        esc(item.source_type),
        esc(item.counterparty ?? ''),
        esc((item.amount_cents / 100).toFixed(2)),
        esc(item.currency),
        esc(item.billing_cycle),
        esc(item.status),
        esc(item.reference_code ?? ''),
        esc(item.recorded_at),
      ].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pdfolir-revenue-ledger.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify('Revenue ledger CSV exported cleanly.');
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Total Revenue</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-success-text)]">
            {formatUsdCents(rev?.total_revenue_cents ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Direct Received</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
            {formatUsdCents(rev?.direct_received_cents ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Ad Slot Estimated</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-accent-primary-text)]">
            {formatUsdCents(rev?.ad_estimated_cents ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Pending Invoices</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-warning-text)]">
            {formatUsdCents(rev?.direct_pending_cents ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Monthly Recurring</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
            {formatUsdCents(rev?.monthly_recurring_cents ?? 0)}
          </p>
        </Card>
      </div>

      <Card className="space-y-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--color-text-primary)]">
            Revenue Mix (Direct Contracts vs Ad Loop)
          </span>
          <span className="text-[var(--color-text-secondary)]">
            Direct: {String(directSharePct)}% · Ad Loop: {String(adSharePct)}%
          </span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-border-default)]">
          <div className="h-full bg-emerald-600" style={{ width: `${String(directSharePct)}%` }} />
          <div
            className="h-full bg-[var(--color-accent-primary)]"
            style={{ width: `${String(adSharePct)}%` }}
          />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="space-y-3 p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-[var(--color-text-primary)]">
            Record Sponsor or Enterprise Revenue
          </h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <Input
              label="Entry Title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
              }}
              placeholder="e.g. Cloud Partner Starting Slot"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="rev-source-type"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  Source Type
                </label>
                <select
                  id="rev-source-type"
                  value={sourceType}
                  onChange={(e) => {
                    setSourceType(e.target.value as RevenueSourceType);
                  }}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
                >
                  <option value="sponsor_deal">Sponsor Deal</option>
                  <option value="ad_settlement">Ad Settlement</option>
                  <option value="enterprise_license">Enterprise License</option>
                  <option value="partner_api">Partner API</option>
                  <option value="support_grant">Support Grant</option>
                </select>
              </div>
              <Input
                label="Amount (USD)"
                type="number"
                min="0"
                step="0.01"
                value={amountUsd}
                onChange={(e) => {
                  setAmountUsd(e.target.value);
                }}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="rev-cycle"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  Billing Cycle
                </label>
                <select
                  id="rev-cycle"
                  value={billingCycle}
                  onChange={(e) => {
                    setBillingCycle(e.target.value as RevenueBillingCycle);
                  }}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
                >
                  <option value="one_time">One-Time</option>
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="rev-status"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  Status
                </label>
                <select
                  id="rev-status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as RevenueStatus);
                  }}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
                >
                  <option value="received">Received</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Counterparty (optional)"
                value={counterparty}
                onChange={(e) => {
                  setCounterparty(e.target.value);
                }}
                placeholder="Sponsor Org"
              />
              <Input
                label="Invoice / Ref Code"
                value={referenceCode}
                onChange={(e) => {
                  setReferenceCode(e.target.value);
                }}
                placeholder="INV-2026-01"
              />
            </div>

            <Input
              label="Notes (optional)"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
              }}
              placeholder="Privacy-isolated placement term notes"
            />

            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={title.trim().length < 2 || createRevMut.isPending}
              isLoading={createRevMut.isPending}
            >
              Add Revenue Record
            </Button>
          </form>
        </Card>

        <Card className="space-y-4 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Revenue Ledger Entries
            </h2>
            {rev && rev.items.length > 0 ? (
              <Button size="sm" variant="secondary" onClick={handleExportCsv}>
                Export CSV
              </Button>
            ) : null}
          </div>
          {!rev || rev.items.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
              No manual revenue entries logged yet.
            </p>
          ) : (
            <div className="space-y-3">
              {rev.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {item.title}
                      </span>
                      <Badge
                        variant={
                          item.status === 'received'
                            ? 'success'
                            : item.status === 'pending'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {item.status}
                      </Badge>
                      <Badge variant="accent">{item.billing_cycle}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                      {formatUsdCents(item.amount_cents, item.currency)} ·{' '}
                      {item.source_type.replaceAll('_', ' ')}
                      {item.counterparty ? ` · ${item.counterparty}` : ''}
                      {item.reference_code ? ` · ${item.reference_code}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {item.status !== 'received' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          updateRevMut.mutate({ id: item.id, status: 'received' });
                        }}
                      >
                        Mark Received
                      </Button>
                    ) : null}
                    {item.status !== 'refunded' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          updateRevMut.mutate({ id: item.id, status: 'refunded' });
                        }}
                      >
                        Refund
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        deleteRevMut.mutate(item.id);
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
    </div>
  );
}
