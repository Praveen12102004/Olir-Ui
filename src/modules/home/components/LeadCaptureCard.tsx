import { useState, type SyntheticEvent } from 'react';
import { ApiError } from '@/shared/services/apiClient';
import { Badge, Button, Card, Input } from '@/shared/components/ui';
import { submitPublicLead, type LeadInterestType } from '@/shared/services/publicApiService';

export function LeadCaptureCard() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [interestType, setInterestType] = useState<LeadInterestType>('sponsor');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      setNotice({ kind: 'error', text: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
      setNotice({ kind: 'error', text: 'Please enter a valid email address.' });
      return;
    }

    setIsSubmitting(true);
    setNotice(null);
    try {
      await submitPublicLead({
        name: trimmedName,
        email: trimmedEmail,
        company: company.trim() || undefined,
        interest_type: interestType,
        message: message.trim() || undefined,
        source_path: typeof window !== 'undefined' ? window.location.pathname : '/',
      });
      setName('');
      setEmail('');
      setCompany('');
      setMessage('');
      setNotice({
        kind: 'success',
        text: 'Inquiry submitted! Our partnerships & workspace team has received your request.',
      });
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status !== 0) {
        setNotice({ kind: 'error', text: err.message });
      } else {
        setNotice({
          kind: 'error',
          text: 'Could not reach the server right now. Please try again shortly.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="border-[var(--color-border-strong)] p-6">
      <div className="mb-4 space-y-1.5">
        <Badge variant="accent">Sponsor · Enterprise · Product Updates</Badge>
        <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
          Partner With PDFOLIR or Request Access
        </h3>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Interested in privacy-safe sponsorship slots, team workspaces, API integration, or release
          updates? Send a direct inquiry without trackers.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="grid gap-3 md:grid-cols-2"
      >
        <Input
          label="Full Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
          placeholder="Your name"
          required
        />
        <Input
          label="Work or Contact Email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
          }}
          placeholder="you@company.com"
          required
        />
        <Input
          label="Company / Organization (optional)"
          value={company}
          onChange={(e) => {
            setCompany(e.target.value);
          }}
          placeholder="Organization name"
        />
        <div>
          <label
            htmlFor="lead-interest-type"
            className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
          >
            Inquiry Topic
          </label>
          <select
            id="lead-interest-type"
            value={interestType}
            onChange={(e) => {
              setInterestType(e.target.value as LeadInterestType);
            }}
            className="min-h-[42px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
          >
            <option value="sponsor">Privacy-Safe Ad Sponsorship</option>
            <option value="business_workspace">Business / Team Workspace</option>
            <option value="enterprise_api">Isolated Worker / Enterprise API</option>
            <option value="newsletter">New Feature Alerts</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="lead-message"
            className="mb-1.5 block text-xs font-medium text-[var(--color-text-primary)]"
          >
            Notes / Goals (optional)
          </label>
          <textarea
            id="lead-message"
            rows={2}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
            }}
            placeholder="Share target placement, volume, or workspace goals..."
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
          />
        </div>

        {notice ? (
          <p
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`md:col-span-2 text-xs ${
              notice.kind === 'error'
                ? 'text-[var(--color-danger-text)]'
                : 'text-[var(--color-success-text)]'
            }`}
          >
            {notice.text}
          </p>
        ) : null}

        <div className="md:col-span-2 flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={isSubmitting}
            isLoading={isSubmitting}
            className="min-h-[44px] px-6 font-semibold"
          >
            Send Inquiry
          </Button>
        </div>
      </form>
    </Card>
  );
}
