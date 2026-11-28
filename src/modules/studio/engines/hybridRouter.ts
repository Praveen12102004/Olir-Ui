import type { ExecutionMode, PrivacyPreference } from '../types/processing';

export const HYBRID_BROWSER_MAX_BYTES = 25 * 1024 * 1024;
export const HYBRID_BROWSER_MAX_PAGES = 60;
export const HYBRID_BROWSER_MAX_FILES = 5;

const BROWSER_SUPPORTED_OPERATIONS = new Set([
  'preview_render',
  'delete_pages',
  'reorder_pages',
  'rotate_pages',
  'extract_pages',
  'merge_pdfs',
  'split_pdf',
]);

export interface ClientRouteInput {
  operation: string;
  totalBytes: number;
  pageCount: number;
  fileCount?: number;
  isEncrypted?: boolean;
  deviceMemoryGb?: number | null;
  preference?: PrivacyPreference;
}

export interface ClientRouteDecision {
  selectedEngine: ExecutionMode;
  browserEligible: boolean;
  reason: string;
}

export function detectDeviceMemoryGb(): number | null {
  if (typeof navigator === 'undefined') {
    return null;
  }
  const navWithMem = navigator as Navigator & { deviceMemory?: number };
  return typeof navWithMem.deviceMemory === 'number' ? navWithMem.deviceMemory : null;
}

export function decideClientProcessingRoute(input: ClientRouteInput): ClientRouteDecision {
  const fileCount = input.fileCount ?? 1;
  const preference = input.preference ?? 'auto';
  const lowMemory = input.deviceMemoryGb != null && input.deviceMemoryGb < 2;

  const browserSupported = BROWSER_SUPPORTED_OPERATIONS.has(input.operation);
  const withinBounds =
    input.totalBytes <= HYBRID_BROWSER_MAX_BYTES &&
    input.pageCount <= HYBRID_BROWSER_MAX_PAGES &&
    fileCount <= HYBRID_BROWSER_MAX_FILES &&
    !input.isEncrypted &&
    !lowMemory;

  const browserEligible = browserSupported && withinBounds;

  if (preference === 'cloud_required') {
    return {
      selectedEngine: 'cloud',
      browserEligible,
      reason: 'Isolated cloud worker selected to retain downloadable outputs in workspace history.',
    };
  }

  if (!browserSupported) {
    return {
      selectedEngine: 'cloud',
      browserEligible: false,
      reason: 'This operation requires server-side isolated worker execution.',
    };
  }

  if (input.isEncrypted) {
    return {
      selectedEngine: 'cloud',
      browserEligible: false,
      reason: 'Encrypted PDFs require cloud validation and explicit unlock support.',
    };
  }

  if (!withinBounds) {
    const reasons: string[] = [];
    if (input.totalBytes > HYBRID_BROWSER_MAX_BYTES) {
      reasons.push('size > 25 MiB');
    }
    if (input.pageCount > HYBRID_BROWSER_MAX_PAGES) {
      reasons.push('pages > 60');
    }
    if (fileCount > HYBRID_BROWSER_MAX_FILES) {
      reasons.push('files > 5');
    }
    if (lowMemory) {
      reasons.push('device RAM < 2 GB');
    }
    return {
      selectedEngine: 'cloud',
      browserEligible: false,
      reason: `Routed to isolated cloud worker (${reasons.join(', ')}).`,
    };
  }

  return {
    selectedEngine: 'browser',
    browserEligible: true,
    reason: 'Running directly in your browser sandbox via pdf-lib (<= 25 MiB, <= 60 pages).',
  };
}
