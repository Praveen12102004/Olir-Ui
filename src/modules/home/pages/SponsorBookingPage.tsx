import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '@/shared/services/apiClient';
import { AdSlot } from '@/shared/components/common';
import { Badge, Button, Card, Input } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import {
  requestPartnerApiKey,
  submitSponsorBooking,
  type PartnerPlanTier,
  type SponsorPlacementScope,
} from '@/shared/services/publicApiService';

const PACKAGES: Array<{
  scope: SponsorPlacementScope;
  title: string;
  priceLabel: string;
  flatCents: number;
  cpmCents: number;
  cpcCents: number;
  detail: string;
}> = [
  {
    scope: 'starting',
    title: 'Starter Rotating Slot',
    priceLabel: '$99/mo + $3.00 CPM',
    flatCents: 9900,
    cpmCents: 300,
    cpcCents: 20,
    detail: 'Shared multi-company loop on tool landing & upload screens.',
  },
  {
    scope: 'processing',
    title: 'Growth Processing Loop',
    priceLabel: '$199/mo + $4.50 CPM',
    flatCents: 19900,
    cpmCents: 450,
    cpcCents: 35,
    detail: 'High-attention loop displayed while documents process in worker/browser.',
  },
  {
    scope: 'all_stages',
    title: 'Full Simultaneous 3-Stage Loop',
    priceLabel: '$399/mo + $5.00 CPM',
    flatCents: 39900,
    cpmCents: 500,
    cpcCents: 40,
    detail: 'Rotates across Starting, Processing, AND Download screens with fair exposure.',
  },
];

export function SponsorBookingPage() {
  usePageSeo({
    title: 'Sponsor PDFOLIR & B2B API Access — Privacy-Safe Ad Loop',
    description:
      'Apply for privacy-isolated multi-company sponsorship loops or Partner PDF API keys. All submissions enter Admin review before going live.',
    canonicalPath: ROUTES.SPONSOR,
  });

  const [companyName, setCompanyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [placementScope, setPlacementScope] = useState<SponsorPlacementScope>('all_stages');
  const [headline, setHeadline] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Learn More');
  const [targetUrl, setTargetUrl] = useState('');
  const [flatUsd, setFlatUsd] = useState('399');
  const [isSubmittingAd, setIsSubmittingAd] = useState(false);
  const [adNotice, setAdNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  const [apiCompany, setApiCompany] = useState('');
  const [apiEmail, setApiEmail] = useState('');
  const [apiTier, setApiTier] = useState<PartnerPlanTier>('growth_metered');
  const [apiUseCase, setApiUseCase] = useState('');
  const [isSubmittingKey, setIsSubmittingKey] = useState(false);
  const [keyNotice, setKeyNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  const selectedPkg = PACKAGES.find((p) => p.scope === placementScope) ?? PACKAGES[2];

  const handleSubmitAd = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAdNotice(null);
    setIsSubmittingAd(true);
    try {
      const cleanWebsite = websiteUrl.trim();
      const res = await submitSponsorBooking({
        company_name: companyName.trim(),
        contact_email: contactEmail.trim(),
        website_url: cleanWebsite.length > 8 ? cleanWebsite : undefined,
        placement_scope: placementScope,
        headline: headline.trim(),
        body_text: bodyText.trim(),
        cta_label: ctaLabel.trim() || 'Learn More',
        target_url: targetUrl.trim(),
        proposed_flat_fee_cents: Math.max(0, Math.round(Number(flatUsd || '0') * 100)),
        proposed_cpm_cents: selectedPkg?.cpmCents ?? 400,
        proposed_cpc_cents: selectedPkg?.cpcCents ?? 25,
      });
      setCompanyName('');
      setContactEmail('');
      setHeadline('');
      setBodyText('');
      setAdNotice({ kind: 'success', text: res.message });
    } catch (err: unknown) {
      setAdNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to submit sponsor booking right now.',
      });
    } finally {
      setIsSubmittingAd(false);
    }
  };

  const handleSubmitApiKey = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setKeyNotice(null);
    setIsSubmittingKey(true);
    try {
      const res = await requestPartnerApiKey({
        company_name: apiCompany.trim(),
        contact_email: apiEmail.trim(),
        plan_tier: apiTier,
        use_case: apiUseCase.trim() || undefined,
      });
      setApiCompany('');
      setApiEmail('');
      setApiUseCase('');
      setKeyNotice({
        kind: 'success',
        text: `Application saved for ${res.company_name} (status: ${res.approval_status}). Keys activate only after PDFOLIR Admin approval.`,
      });
    } catch (err: unknown) {
      setKeyNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to submit Partner API request.',
      });
    } finally {
      setIsSubmittingKey(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <div className="space-y-3 text-center">
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="accent">Privacy-First Monetization</Badge>
          <Badge variant="success">Admin-Approved Simultaneous Ad Loop</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-5xl">
          Sponsor Free PDF Tools or Request Partner API Access
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          PDFOLIR keeps user tools 100% free without tracking cookies or leaking document data.
          Approved sponsors rotate fairly across our simultaneous multi-company Ad Loop. Every ad
          and API key enters an Admin Approval Queue before activation.
        </p>
      </div>

      <AdSlot placement="starting" />

      {/* Transparent Packages */}
      <div className="grid gap-4 md:grid-cols-3">
        {PACKAGES.map((pkg) => {
          const active = placementScope === pkg.scope;
          return (
            <button
              key={pkg.scope}
              type="button"
              onClick={() => {
                setPlacementScope(pkg.scope);
                setFlatUsd(String(Math.round(pkg.flatCents / 100)));
              }}
              className={`rounded-[var(--radius-lg)] border p-5 text-left transition-all cursor-pointer ${
                active
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] shadow-[var(--shadow-accent-glow)]'
                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-strong)]'
              }`}
            >
              <Badge variant={active ? 'accent' : 'neutral'}>{pkg.priceLabel}</Badge>
              <h2 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
                {pkg.title}
              </h2>
              <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">{pkg.detail}</p>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Sponsor Ad Request Form -> Pending Approval */}
        <Card className="space-y-4 p-6 lg:col-span-7">
          <div className="space-y-1">
            <Badge variant="warning">Requires Admin Approval Before Going Live</Badge>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
              Submit Sponsorship Ad Creative
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Approved creatives enter our continuous rotating Ad Loop alongside other verified
              companies — no single sponsor monopolizes placement slots.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              void handleSubmitAd(e);
            }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <Input
              label="Company / Brand Name"
              value={companyName}
              onChange={(e) => {
                setCompanyName(e.target.value);
              }}
              placeholder="Acme Cloud Storage"
              required
            />
            <Input
              label="Contact Email"
              type="email"
              value={contactEmail}
              onChange={(e) => {
                setContactEmail(e.target.value);
              }}
              placeholder="partners@acme.example"
              required
            />
            <Input
              label="Ad Headline (max 140 chars)"
              value={headline}
              onChange={(e) => {
                setHeadline(e.target.value);
              }}
              placeholder="Encrypted Backup Built for Privacy Teams"
              required
            />
            <Input
              label="Target Landing URL"
              value={targetUrl}
              onChange={(e) => {
                setTargetUrl(e.target.value);
              }}
              placeholder="https://acme.example/pdf-backup"
              required
            />
            <div className="sm:col-span-2">
              <Input
                label="Ad Copy (concise, zero deceptive claims)"
                value={bodyText}
                onChange={(e) => {
                  setBodyText(e.target.value);
                }}
                placeholder="Zero trackers. Keeps PDFOLIR tools 100% free worldwide."
                required
              />
            </div>
            <Input
              label="CTA Button Label"
              value={ctaLabel}
              onChange={(e) => {
                setCtaLabel(e.target.value);
              }}
              placeholder="Explore Plan"
            />
            <Input
              label="Proposed Monthly Budget / Flat Fee (USD)"
              type="number"
              min="0"
              value={flatUsd}
              onChange={(e) => {
                setFlatUsd(e.target.value);
              }}
            />
            <Input
              label="Company Website (optional)"
              value={websiteUrl}
              onChange={(e) => {
                setWebsiteUrl(e.target.value);
              }}
              placeholder="https://acme.example"
            />
            <div>
              <label
                htmlFor="sponsor-slot-scope"
                className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Ad Loop Placement Scope
              </label>
              <select
                id="sponsor-slot-scope"
                value={placementScope}
                onChange={(e) => {
                  setPlacementScope(e.target.value as SponsorPlacementScope);
                }}
                className="min-h-[42px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="starting">Starting Stage Loop</option>
                <option value="processing">Processing Stage Loop</option>
                <option value="download">Download Stage Loop</option>
                <option value="all_stages">All 3 Stages (Full Loop)</option>
              </select>
            </div>

            {adNotice ? (
              <p
                role={adNotice.kind === 'error' ? 'alert' : 'status'}
                className={`sm:col-span-2 text-xs ${
                  adNotice.kind === 'error'
                    ? 'text-[var(--color-danger-text)]'
                    : 'text-[var(--color-success-text)]'
                }`}
              >
                {adNotice.text}
              </p>
            ) : null}

            <div className="sm:col-span-2 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSubmittingAd}
                disabled={isSubmittingAd}
              >
                Submit Ad for Admin Approval
              </Button>
            </div>
          </form>
        </Card>

        {/* B2B Partner API Key Request Form -> Pending Approval */}
        <Card className="space-y-4 p-6 lg:col-span-5">
          <div className="space-y-1">
            <Badge variant="accent">B2B PDF Processing API</Badge>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
              Request Metered API Key
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Automate Auto-PII Scrubbing, QA Health Auto-Fix, Office conversions, and Compress PDF
              via <code>POST /api/v1/external/pdf/execute</code>. Activated only after Admin
              approval.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              void handleSubmitApiKey(e);
            }}
            className="space-y-3"
          >
            <Input
              label="Organization Name"
              value={apiCompany}
              onChange={(e) => {
                setApiCompany(e.target.value);
              }}
              placeholder="LegalTech Workflows Inc."
              required
            />
            <Input
              label="Developer Contact Email"
              type="email"
              value={apiEmail}
              onChange={(e) => {
                setApiEmail(e.target.value);
              }}
              placeholder="engineering@company.example"
              required
            />
            <div>
              <label
                htmlFor="api-plan-tier"
                className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Plan Tier
              </label>
              <select
                id="api-plan-tier"
                value={apiTier}
                onChange={(e) => {
                  setApiTier(e.target.value as PartnerPlanTier);
                }}
                className="min-h-[42px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="sandbox_free">Sandbox Test ($0 · 30 req/min)</option>
                <option value="growth_metered">Growth API ($49/mo · 180 req/min)</option>
                <option value="enterprise_unlimited">Enterprise ($249/mo · 1,200 req/min)</option>
              </select>
            </div>
            <Input
              label="Intended Workflow / Use Case"
              value={apiUseCase}
              onChange={(e) => {
                setApiUseCase(e.target.value);
              }}
              placeholder="Pre-upload PII scrubbing & invoice compression"
            />

            {keyNotice ? (
              <p
                role={keyNotice.kind === 'error' ? 'alert' : 'status'}
                className={`text-xs ${
                  keyNotice.kind === 'error'
                    ? 'text-[var(--color-danger-text)]'
                    : 'text-[var(--color-success-text)]'
                }`}
              >
                {keyNotice.text}
              </p>
            ) : null}

            <Button
              type="submit"
              variant="secondary"
              size="md"
              className="w-full"
              isLoading={isSubmittingKey}
              disabled={isSubmittingKey}
            >
              Request API Key (Admin Approval)
            </Button>
          </form>

          <div className="border-t border-[var(--color-border-default)] pt-3 text-center text-xs text-[var(--color-text-muted)]">
            <Link to={ROUTES.HOME} className="text-[var(--color-accent-primary-text)] underline">
              ← Back to Free PDF Tools
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
