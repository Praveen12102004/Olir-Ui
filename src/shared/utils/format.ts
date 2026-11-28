export function sanitizeInternalPath(
  candidate: string | null | undefined,
  fallback = '/dashboard',
): string {
  if (!candidate) {
    return fallback;
  }
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}

export function formatUtcDate(isoString: string | null | undefined): string {
  if (!isoString) {
    return 'Never';
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return 'Unknown';
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatUsdCents(cents: number, currency = 'USD'): string {
  const dollars = (cents / 100).toFixed(2);
  return currency === 'USD' ? `$${dollars}` : `${currency} ${dollars}`;
}
