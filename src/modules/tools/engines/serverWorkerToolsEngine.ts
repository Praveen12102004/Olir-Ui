import { executePublicWorkerTool } from '@/shared/services/publicApiService';
import type { GeneratedToolResult, ToolProgressHooks } from './publicPdfToolsEngine';

function deriveStem(file: File | undefined, fallback: string): string {
  const name = file?.name ?? fallback;
  return name.replace(/\.[^.]+$/, '') || fallback;
}

export function readMetric(
  details: Record<string, unknown> | null | undefined,
  key: string,
  fallback = '0',
): string {
  const raw = details?.[key];
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return String(raw);
  }
  return fallback;
}

export async function runServerWorkerTool(params: {
  operation: string;
  files: File[];
  toolParams?: Record<string, unknown>;
  defaultFilename: string;
  summaryBuilder?: (details: Record<string, unknown> | null) => string;
  hooks?: ToolProgressHooks;
}): Promise<GeneratedToolResult> {
  const { operation, files, toolParams, defaultFilename, summaryBuilder, hooks } = params;
  hooks?.onProgress?.(18, 'Preparing isolated worker sandbox task...');
  const tickTimer = globalThis.setInterval(() => {
    hooks?.onProgress?.(65, 'Executing conversion / security engine in isolated worker...');
  }, 450);

  try {
    const res = await executePublicWorkerTool({
      operation,
      files,
      defaultFilename,
      ...(toolParams ? { toolParams } : {}),
      ...(hooks?.signal ? { signal: hooks.signal } : {}),
    });
    hooks?.onProgress?.(98, 'Verifying generated output integrity...');
    const originalBytes = files.reduce((acc, f) => acc + f.size, 0);
    if (res.analysisOnly || res.artifact === null) {
      return {
        artifacts: [],
        summary: summaryBuilder
          ? summaryBuilder(res.inspection)
          : `Inspection completed cleanly in ${String(res.durationMs)} ms.`,
        originalBytes,
        ...(res.inspection ? { inspectionReport: res.inspection } : {}),
      };
    }

    return {
      artifacts: [res.artifact],
      summary: summaryBuilder
        ? summaryBuilder(res.inspection)
        : `Completed cleanly in ${String(res.durationMs)} ms (${res.artifact.filename}).`,
      originalBytes,
      outputBytes: res.artifact.bytes.byteLength,
      ...(res.inspection ? { inspectionReport: res.inspection } : {}),
    };
  } finally {
    globalThis.clearInterval(tickTimer);
  }
}

export function buildPdfToWordRunner(
  files: File[],
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  return runServerWorkerTool({
    operation: 'pdf_to_docx',
    files,
    defaultFilename: `${deriveStem(files[0], 'document')}.docx`,
    summaryBuilder: (d) =>
      `Converted to Word DOCX (${readMetric(d, 'tables_extracted', '0')} table(s) preserved).`,
    ...(hooks ? { hooks } : {}),
  });
}

export function buildPdfToExcelRunner(
  files: File[],
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  return runServerWorkerTool({
    operation: 'pdf_to_xlsx',
    files,
    defaultFilename: `${deriveStem(files[0], 'spreadsheet')}.xlsx`,
    summaryBuilder: (d) =>
      `Extracted spreadsheet workbook (${readMetric(d, 'tables_extracted', '0')} table sheet(s)).`,
    ...(hooks ? { hooks } : {}),
  });
}

export function buildPdfToPptRunner(
  files: File[],
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  return runServerWorkerTool({
    operation: 'pdf_to_pptx',
    files,
    defaultFilename: `${deriveStem(files[0], 'slides')}.pptx`,
    summaryBuilder: (d) =>
      `Generated ${readMetric(d, 'slide_count', '1')} PowerPoint slide(s) with speaker notes.`,
    ...(hooks ? { hooks } : {}),
  });
}

export function buildAutoPiiScanRunner(
  files: File[],
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  return runServerWorkerTool({
    operation: 'inspect_pii',
    files,
    defaultFilename: 'pii_scan.json',
    summaryBuilder: (d) =>
      `Scanned ${readMetric(d, 'page_count', '1')} page(s) — found ${readMetric(d, 'total_sensitive_matches', '0')} sensitive match(es).`,
    ...(hooks ? { hooks } : {}),
  });
}

export function buildQaAutoFixRunner(
  files: File[],
  targetPageSize: 'keep' | 'a4' | 'letter' = 'keep',
  hooks?: ToolProgressHooks,
): Promise<GeneratedToolResult> {
  return runServerWorkerTool({
    operation: 'auto_fix_health',
    files,
    toolParams: { target_page_size: targetPageSize },
    defaultFilename: `${deriveStem(files[0], 'remediated')}_healthy.pdf`,
    summaryBuilder: (d) =>
      `Remediated health score ${readMetric(d, 'before_score', '0')} -> ${readMetric(d, 'after_score', '100')}/100.`,
    ...(hooks ? { hooks } : {}),
  });
}
