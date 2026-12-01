import { useNavigate } from 'react-router-dom';
import { useCapabilitiesQuery, WorkflowAutomationCard } from '@/modules/studio';
import { PageHeader } from '@/shared/components/common';
import { Alert, Badge, Button, Card, Spinner } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';
import { usePageSeo } from '@/shared/hooks/usePageSeo';

function toolDestination(toolKey: string): string {
  const mapping: Record<string, string> = {
    merge_pdfs: `${ROUTES.STUDIO}?tab=merge`,
    split_pdf: `${ROUTES.STUDIO}?tab=split`,
    compress_pdf: ROUTES.TOOL_COMPRESS,
    convert_office: ROUTES.TOOL_PDF_TO_WORD,
    protect_pdf: ROUTES.TOOL_PROTECT,
    unlock_pdf: ROUTES.TOOL_UNLOCK,
    repair_pdf: ROUTES.TOOL_REPAIR,
    redact_pdf: ROUTES.TOOL_REDACT,
    compare_pdfs: ROUTES.TOOL_COMPARE,
    ocr_pdf: ROUTES.TOOL_OCR,
    pdf_forms: ROUTES.TOOL_FORMS,
    sign_pdf: ROUTES.TOOL_SIGN,
    watermark_pdf: ROUTES.TOOL_WATERMARK,
    page_numbers: ROUTES.TOOL_PAGE_NUMBERS,
    pdf_qa: ROUTES.TOOL_QA,
    extract_intelligence: ROUTES.TOOL_AI_SUMMARIZER,
  };
  return mapping[toolKey] ?? `${ROUTES.STUDIO}?tab=organize`;
}

export function ToolsCatalogPage() {
  usePageSeo({
    title: 'All PDF Tools Directory',
    description:
      'Explore all free PDFOLIR browser and isolated worker tools: Edit PDF, Merge, Split, Compress, Auto-PII Shield, QA Audit, and Sign.',
    canonicalPath: ROUTES.TOOLS,
  });

  const navigate = useNavigate();
  const capabilitiesQuery = useCapabilitiesQuery();

  const items = capabilitiesQuery.data?.capabilities ?? [];
  const activeTools = items.filter((item) => item.status === 'implemented');
  const plannedTools = items.filter((item) => item.status === 'planned');

  return (
    <section className="space-y-6">
      <PageHeader
        title="All PDF Tools"
        description="Every launched PDFOLIR tool is 100% free with zero subscription locks or artificial daily caps. Planned roadmap capabilities are clearly labeled until verified."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                void navigate(ROUTES.TOOL_PDF_EDITOR);
              }}
            >
              ✏️ Open PDF Editor (Word Mode)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigate(ROUTES.HOME);
              }}
            >
              View Public Tool Directory →
            </Button>
          </div>
        }
      />

      {capabilitiesQuery.isPending ? (
        <Card className="flex items-center justify-center p-12">
          <Spinner label="Loading tool capabilities..." />
        </Card>
      ) : capabilitiesQuery.isError ? (
        <Alert variant="danger" title="Could not load capabilities">
          {capabilitiesQuery.error.message}
        </Alert>
      ) : (
        <>
          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
              Ready Now (Full Free Platform)
            </h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {activeTools.map((tool) => (
                <Card
                  key={tool.tool_key}
                  className="flex flex-col justify-between gap-4 border-[var(--color-border-strong)] p-5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="success">Active · Free</Badge>
                      <Badge variant="accent">
                        {tool.browser_supported ? 'Browser + Cloud' : 'Cloud Worker'}
                      </Badge>
                    </div>
                    <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                      {tool.label}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                      {tool.description}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      void navigate(toolDestination(tool.tool_key));
                    }}
                  >
                    Launch Tool
                  </Button>
                </Card>
              ))}
            </div>
          </div>

          <WorkflowAutomationCard />

          <div className="space-y-3 pt-4">
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
              Upcoming / External API Modules
            </h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {plannedTools.map((tool) => (
                <Card
                  key={tool.tool_key}
                  className="flex flex-col justify-between gap-3 border-[var(--color-border-default)] p-5 opacity-85"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="neutral">Planned</Badge>
                      <Badge variant="neutral">Family {tool.family}</Badge>
                    </div>
                    <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                      {tool.label}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                      {tool.description}
                    </p>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
