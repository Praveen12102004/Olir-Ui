import { useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdSlot } from '@/shared/components/common';
import { Badge, Button, Card } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { ShareAndReviewsSection } from '../components/ShareAndReviewsSection';
import { ToolGrid } from '../components/ToolGrid';
import type { ToolEntry } from '../data/toolCatalog';

export function HomePage() {
  usePageSeo({
    title: 'Free Private PDF Editor, Merge, Compress & AI Suite',
    description:
      'Edit PDFs in Word Mode, Auto-PII Shield, QA Audit, Merge, Split, Compress, Sign, and Burn-After-Download Share 100% free with private browser processing.',
    canonicalPath: ROUTES.HOME,
    jsonLdToolName: 'PDFOLIR All-in-One PDF Studio',
  });

  const navigate = useNavigate();

  const handleSelectTool = useCallback(
    (tool: ToolEntry) => {
      void navigate(tool.route);
    },
    [navigate],
  );

  return (
    <div className="space-y-12 pb-16">
      {/* Compact Hero */}
      <section
        aria-label="Hero"
        className="relative overflow-hidden border-b border-[var(--color-border-default)] px-4 pt-12 pb-10 text-center sm:px-6 sm:pt-16 sm:pb-12"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 50% 15%, rgba(139,92,246,0.22) 0%, transparent 72%)',
          }}
        />

        <div className="pdfolir-animate-in relative z-10 mx-auto max-w-4xl space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge variant="accent">PDFOLIR Platform</Badge>
            <Badge variant="success">100% Free Core &amp; Pro Tools</Badge>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Every tool you need to work with PDFs in one place
          </h1>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
            Merge, split, compress, edit existing PDF text like Word, convert images, add
            watermarks, crop, number, and rotate PDFs in just a few taps — zero subscriptions, zero
            daily limits.
          </p>

          <div className="flex flex-col items-center justify-center gap-3 pt-1 sm:flex-row">
            <Link to={ROUTES.TOOL_PDF_EDITOR} className="w-full sm:w-auto">
              <Button
                size="lg"
                variant="primary"
                className="pdfolir-glow-cta min-h-[48px] w-full font-bold sm:w-auto"
              >
                ✏️ Edit PDF (Word Mode + Annotate)
              </Button>
            </Link>
            <Link to={ROUTES.TOOL_MERGE} className="w-full sm:w-auto">
              <Button size="lg" variant="secondary" className="min-h-[48px] w-full sm:w-auto">
                🔀 Merge PDFs Free
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Main Tool Directory Grid */}
      <section aria-label="PDF tools directory" className="mx-auto max-w-7xl px-4 sm:px-6">
        <ToolGrid onSelectTool={handleSelectTool} />
      </section>

      {/* Starting Stage Privacy-Isolated Ad Slot */}
      <div className="px-4 sm:px-6">
        <AdSlot placement="starting" />
      </div>

      {/* Why PDFOLIR Value Strip */}
      <section aria-label="Platform highlights" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-6">
            <h2 className="text-base font-bold text-white">No Paywalls on Core &amp; Pro Tools</h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Capabilities often locked behind subscriptions — including PDF editing, compression,
              image export, watermarks, and multi-file organization — are free for everyone.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="text-base font-bold text-white">Privacy-Isolated Sponsorships</h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              PDFOLIR is funded sustainably via clean ads rather than user fees. Uploaded filenames,
              text, and customer PII are never exposed to advertisers.
            </p>
            <div className="mt-3">
              <Link
                to={ROUTES.SPONSOR}
                className="text-xs font-semibold text-[#c4b5fd] underline-offset-4 hover:text-white hover:underline"
              >
                Sponsor Ad Loop / Apply for Partner API Key &rarr;
              </Link>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-base font-bold text-white">Desktop Power + Mobile Ready</h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Client-side browser execution handles instant edits directly on phones or laptops,
              backed by isolated cloud workers when you sign in to Workspace Studio.
            </p>
          </Card>
        </div>
      </section>

      <ShareAndReviewsSection />
    </div>
  );
}
