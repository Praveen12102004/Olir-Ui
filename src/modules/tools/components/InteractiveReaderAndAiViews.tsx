import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  readBlobUint8Array,
  triggerBlobDownload,
  validatePdfFileBeforeUpload,
} from '@/modules/documents';
import { loadPdfJsDocument } from '@/modules/studio/engines/pdfJsRenderer';
import { AdSlot } from '@/shared/components/common';
import { Alert, Badge, Button, Card, Input, Spinner } from '@/shared/components/ui';
import { createEphemeralShare } from '@/shared/services/publicApiService';
import { ROUTES } from '@/shared/constants/routes';
import { encryptBytesZeroKnowledge } from '@/shared/utils/clientCrypto';
import { generateSampleEditablePdfFile } from '../utils/samplePdfGenerator';
import { runServerWorkerTool } from '../engines/serverWorkerToolsEngine';

interface ReaderSearchMatch {
  page: number;
  snippet: string;
}

interface ReaderOutlineEntry {
  title: string;
  pageNumber: number | null;
}

export function PdfReaderPublicView() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.1);
  const [pageText, setPageText] = useState('');
  const [copiedPage, setCopiedPage] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [matches, setMatches] = useState<ReaderSearchMatch[]>([]);
  const [outline, setOutline] = useState<ReaderOutlineEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openPdfFile = async (target: File) => {
    setErrorMsg(null);
    const check = await validatePdfFileBeforeUpload(target);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Invalid PDF file.');
      return;
    }
    setIsLoading(true);
    try {
      const bytes = await readBlobUint8Array(target);
      const doc = await loadPdfJsDocument(bytes);
      setPdfProxy(doc);
      setFile(target);
      setPageCount(doc.numPages);
      setCurrentPage(1);
      setMatches([]);

      const rawOutline = await doc.getOutline().catch(() => null);
      if (rawOutline && rawOutline.length > 0) {
        const resolved: ReaderOutlineEntry[] = [];
        for (const item of rawOutline.slice(0, 30)) {
          let pageNum: number | null = null;
          try {
            if (Array.isArray(item.dest) && item.dest[0]) {
              const idx = await doc.getPageIndex(
                item.dest[0] as Parameters<typeof doc.getPageIndex>[0],
              );
              pageNum = idx + 1;
            }
          } catch {
            pageNum = null;
          }
          resolved.push({ title: item.title || 'Section', pageNumber: pageNum });
        }
        setOutline(resolved);
      } else {
        setOutline([]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open PDF document.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!pdfProxy) return;
    const ac = new AbortController();
    const isCancelled = (): boolean => ac.signal.aborted;
    void (async () => {
      const page = await pdfProxy.getPage(currentPage);
      if (isCancelled()) return;
      const viewport = page.getViewport({ scale: zoom });
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport }).promise;
        }
      }
      const txtContent = await page.getTextContent();
      if (!isCancelled()) {
        const lines = txtContent.items
          .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
          .filter(Boolean);
        setPageText(lines.join(' '));
      }
    })();
    return () => {
      ac.abort();
    };
  }, [pdfProxy, currentPage, zoom]);

  const handleSearchDocument = async () => {
    if (!pdfProxy || !searchTerm.trim()) {
      setMatches([]);
      return;
    }
    const q = searchTerm.trim().toLowerCase();
    const found: ReaderSearchMatch[] = [];
    for (let p = 1; p <= Math.min(pdfProxy.numPages, 100); p += 1) {
      const pg = await pdfProxy.getPage(p);
      const tc = await pg.getTextContent();
      const joined = tc.items
        .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
        .join(' ');
      const pos = joined.toLowerCase().indexOf(q);
      if (pos >= 0) {
        const start = Math.max(0, pos - 35);
        const end = Math.min(joined.length, pos + 75);
        found.push({ page: p, snippet: joined.slice(start, end).trim() });
      }
    }
    setMatches(found);
    if (found[0]) {
      setCurrentPage(found[0].page);
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) {
      void openPdfFile(picked);
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-2 text-center">
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="accent">Private Browser Reader</Badge>
          <Badge variant="success">Search &bull; Outline &bull; Copy &bull; Print</Badge>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] sm:text-4xl">
          PDF Reader
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Read PDFs cleanly with distraction-free reading controls, instant multi-page search,
          bookmarks outline, text copy, and one-click printing — 0 KB uploaded.
        </p>
      </div>

      {!pdfProxy ? (
        <Card className="p-8 text-center space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={handleFileInput}
          />
          <p className="text-sm text-[var(--color-text-secondary)]">
            Choose a PDF from your device or test immediately with a sample file.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              size="lg"
              variant="primary"
              isLoading={isLoading}
              onClick={() => {
                fileInputRef.current?.click();
              }}
            >
              Open PDF in Reader
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => {
                void generateSampleEditablePdfFile().then((f) => openPdfFile(f));
              }}
            >
              Try Sample PDF
            </Button>
          </div>
          {errorMsg ? (
            <Alert variant="danger" title="Reader Error">
              {errorMsg}
            </Alert>
          ) : null}
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {file?.name}
              </span>
              <Badge variant="neutral">
                Page {String(currentPage)} / {String(pageCount)}
              </Badge>
              <Button
                size="sm"
                variant="secondary"
                disabled={currentPage <= 1}
                onClick={() => {
                  setCurrentPage((p) => Math.max(1, p - 1));
                }}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={currentPage >= pageCount}
                onClick={() => {
                  setCurrentPage((p) => Math.min(pageCount, p + 1));
                }}
              >
                Next
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))));
                }}
              >
                -
              </Button>
              <span className="text-xs text-[var(--color-text-secondary)]">
                {String(Math.round(zoom * 100))}%
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))));
                }}
              >
                +
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (!pageText) return;
                  void navigator.clipboard
                    .writeText(pageText)
                    .then(() => {
                      setCopiedPage(true);
                      globalThis.setTimeout(() => {
                        setCopiedPage(false);
                      }, 1800);
                    })
                    .catch(() => undefined);
                }}
              >
                {copiedPage ? 'Copied Page Text ✓' : 'Copy Page Text'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  window.print();
                }}
              >
                Print
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPdfProxy(null);
                  setFile(null);
                }}
              >
                Close
              </Button>
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
            <div className="space-y-4">
              <Card className="p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                  Find in PDF
                </p>
                <div className="flex gap-2">
                  <Input
                    label="Find in document"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                    }}
                    placeholder="Search text..."
                    aria-label="Search text inside PDF"
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      void handleSearchDocument();
                    }}
                  >
                    Find
                  </Button>
                </div>
                {matches.length > 0 ? (
                  <div className="max-h-52 space-y-1.5 overflow-y-auto">
                    {matches.map((m, idx) => (
                      <button
                        key={`${String(m.page)}-${String(idx)}`}
                        type="button"
                        onClick={() => {
                          setCurrentPage(m.page);
                        }}
                        className="w-full cursor-pointer rounded border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2 text-left text-[11px] text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)]"
                      >
                        <strong className="text-[var(--color-accent-primary-text)]">
                          Page {String(m.page)}:
                        </strong>{' '}
                        {m.snippet}
                      </button>
                    ))}
                  </div>
                ) : null}
              </Card>

              <Card className="p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                  Bookmarks Outline
                </p>
                {outline.length === 0 ? (
                  <p className="text-xs text-[var(--color-text-muted)]">
                    No embedded outline bookmarks in this PDF.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {outline.map((entry, idx) => (
                      <li key={`${entry.title}-${String(idx)}`}>
                        <button
                          type="button"
                          onClick={() => {
                            if (entry.pageNumber) setCurrentPage(entry.pageNumber);
                          }}
                          className="w-full cursor-pointer truncate rounded px-2 py-1 text-left text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
                        >
                          {entry.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <Card className="flex flex-col items-center overflow-auto bg-[var(--color-bg-subtle)] p-4">
              <canvas ref={canvasRef} className="max-w-full rounded shadow-xl" />
            </Card>
          </div>
        </div>
      )}

      <AdSlot placement="download" />
    </div>
  );
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  citations?: Array<{ page: number; score: number; excerpt: string }>;
}

export function ChatAndAssistantPdfPublicView({ mode }: { mode: 'chat' | 'assistant' }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([
    'Summarize the key points in this PDF',
    'List monetary amounts, dates, or deadlines',
    'Find contact emails or website links',
  ]);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const askQuestion = async (promptText: string) => {
    const clean = promptText.trim();
    if (!file || clean.length < 2) return;
    setErrorMsg(null);
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setQuestion('');
    setIsBusy(true);
    try {
      const res = await runServerWorkerTool({
        operation: 'chat_with_pdf',
        files: [file],
        toolParams: { question: clean },
        defaultFilename: 'chat.json',
      });
      const report = res.inspectionReport ?? {};
      const answer = typeof report.answer === 'string' ? report.answer : res.summary;
      const citations = Array.isArray(report.citations)
        ? (report.citations as Array<{ page: number; score: number; excerpt: string }>)
        : [];
      const nextSugg = Array.isArray(report.suggested_questions)
        ? (report.suggested_questions as string[])
        : [];
      if (nextSugg.length > 0) setSuggestions(nextSugg);
      setMessages((prev) => [...prev, { role: 'assistant', text: answer, citations }]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to answer question for this PDF.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-2 text-center">
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="accent">Local Cited AI Engine</Badge>
          <Badge variant="success">Auto-OCR Support &bull; 100% Free</Badge>
        </div>
        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)] sm:text-4xl">
          {mode === 'assistant' ? 'AI PDF Assistant' : 'Chat with PDF'}
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Ask natural questions about any contract, manual, or scanned document — answers come with
          exact page-cited clauses and zero hallucinations.
        </p>
      </div>

      <Card className="p-5 space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) {
              setFile(picked);
              setMessages([]);
            }
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--color-text-secondary)]">
            {file ? `Active PDF: ${file.name}` : 'No PDF selected yet'}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                inputRef.current?.click();
              }}
            >
              {file ? 'Change PDF' : 'Upload PDF'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void generateSampleEditablePdfFile().then((f) => {
                  setFile(f);
                  setMessages([]);
                });
              }}
            >
              Use Sample PDF
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={!file || isBusy}
              onClick={() => {
                void askQuestion(s);
              }}
              className="cursor-pointer rounded-full border border-[var(--color-info-border)] bg-[var(--color-bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--color-accent-primary-text)] hover:bg-[var(--color-bg-peach)]/50 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>

        <div className="min-h-[200px] max-h-[420px] space-y-3 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
          {messages.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Upload a PDF (or load the sample) and ask anything below to receive cited answers.
            </p>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={`${msg.role}-${String(idx)}`}
                className={`rounded-lg p-3 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-auto max-w-[85%] bg-[var(--color-accent-primary-soft)] font-medium text-[var(--color-text-primary)]'
                    : 'border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]'
                }`}
              >
                <p className="whitespace-pre-line">{msg.text}</p>
                {msg.citations && msg.citations.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {msg.citations.map((c, cIdx) => (
                      <Badge key={`${String(c.page)}-${String(cIdx)}`} variant="neutral">
                        Page {String(c.page)}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
          {isBusy ? <Spinner label="Searching PDF & cited clauses..." /> : null}
        </div>

        {errorMsg ? (
          <Alert variant="danger" title="Chat Error">
            {errorMsg}
          </Alert>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askQuestion(question);
          }}
          className="flex items-end gap-2"
        >
          <div className="flex-1">
            <Input
              label="Ask this PDF"
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
              }}
              placeholder="Ask a question about this document..."
              disabled={!file || isBusy}
            />
          </div>
          <Button type="submit" size="md" variant="primary" disabled={!file || isBusy}>
            Ask PDF
          </Button>
        </form>
      </Card>

      <AdSlot placement="download" />
    </div>
  );
}

interface GeneratedQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correct_index: number;
  answer: string;
  explanation: string;
  source_page: number;
}

export function AiQuestionGeneratorPublicView() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [questions, setQuestions] = useState<GeneratedQuizQuestion[]>([]);
  const [chosenAnswers, setChosenAnswers] = useState<Record<string, number>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runGenerator = async (target: File) => {
    setErrorMsg(null);
    setFile(target);
    setChosenAnswers({});
    setIsBusy(true);
    try {
      const res = await runServerWorkerTool({
        operation: 'generate_questions',
        files: [target],
        toolParams: { max_questions: 10 },
        defaultFilename: 'quiz.json',
      });
      const qs = Array.isArray(res.inspectionReport?.questions)
        ? (res.inspectionReport.questions as GeneratedQuizQuestion[])
        : [];
      setQuestions(qs);
      if (qs.length === 0) {
        setErrorMsg(
          'Document contained too few complete factual sentences to generate quiz items.',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate study questions.');
    } finally {
      setIsBusy(false);
    }
  };

  const scoreCount = questions.filter((q) => chosenAnswers[q.id] === q.correct_index).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-2 text-center">
        <Badge variant="accent">Interactive Study Quiz &amp; Flashcards</Badge>
        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)] sm:text-4xl">
          AI Question Generator
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Turn notes, manuals, or study PDFs into interactive Multiple-Choice Questions grounded
          directly in document facts with page citations.
        </p>
      </div>

      <Card className="p-5 flex flex-wrap items-center justify-between gap-3">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) void runGenerator(picked);
          }}
        />
        <span className="text-xs text-[var(--color-text-secondary)]">
          {file ? `Quiz source: ${file.name}` : 'Upload any study PDF or contract'}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="primary"
            isLoading={isBusy}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            Upload PDF &amp; Generate Quiz
          </Button>
          {questions.length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const text = questions
                  .map(
                    (q, i) =>
                      `${String(i + 1)}. ${q.prompt}\n${q.options.map((o, j) => `  ${String.fromCharCode(65 + j)}) ${o}`).join('\n')}\nAnswer: ${q.answer} (Page ${String(q.source_page)})\n`,
                  )
                  .join('\n');
                triggerBlobDownload(new Blob([text], { type: 'text/plain' }), 'pdfolir_quiz.txt');
              }}
            >
              Download Quiz &amp; Key (.txt)
            </Button>
          ) : null}
        </div>
      </Card>

      {errorMsg ? (
        <Alert variant="warning" title="Notice">
          {errorMsg}
        </Alert>
      ) : null}

      {questions.length > 0 ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--color-text-primary)]">
            <span>{String(questions.length)} generated question(s)</span>
            <Badge variant="success">
              Score: {String(scoreCount)} / {String(questions.length)}
            </Badge>
          </div>
          {questions.map((q, qIdx) => {
            const picked = chosenAnswers[q.id];
            return (
              <Card key={q.id} className="p-5 space-y-3">
                <p className="whitespace-pre-line text-sm font-semibold text-[var(--color-text-primary)]">
                  Q{String(qIdx + 1)}. {q.prompt}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = picked === optIdx;
                    const isCorrect = optIdx === q.correct_index;
                    let cls =
                      'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]';
                    if (picked !== undefined) {
                      if (isCorrect)
                        cls =
                          'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success-text)]';
                      else if (isSelected)
                        cls =
                          'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger-text)]';
                    }
                    return (
                      <button
                        key={`${q.id}-${String(optIdx)}`}
                        type="button"
                        onClick={() => {
                          setChosenAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                        }}
                        className={`rounded-[var(--radius-md)] border px-3 py-2 text-left text-xs font-medium cursor-pointer ${cls}`}
                      >
                        {String.fromCharCode(65 + optIdx)}) {opt}
                      </button>
                    );
                  })}
                </div>
                {picked !== undefined ? (
                  <p className="text-[11px] font-medium text-[var(--color-accent-primary-text)]">
                    {q.explanation}
                  </p>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

interface ChromeTranslatorInstance {
  translate: (text: string) => Promise<string>;
}

interface ChromeTranslatorApi {
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<ChromeTranslatorInstance>;
}

export function TranslatePdfPublicView() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [targetLang, setTargetLang] = useState('es');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [translatedText, setTranslatedText] = useState<string>('');
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runTranslate = async (file: File) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setTranslatedText('');
    setIsBusy(true);
    try {
      const res = await runServerWorkerTool({
        operation: 'extract_translation_segments',
        files: [file],
        toolParams: { target_language: targetLang },
        defaultFilename: 'segments.json',
      });
      const report = res.inspectionReport ?? {};
      const serverPages = Array.isArray(report.translated_pages)
        ? (report.translated_pages as Array<{ page_number: number; translated_text: string }>)
        : [];

      if (serverPages.length > 0) {
        const joined = serverPages
          .map((p) => `--- Page ${String(p.page_number)} ---\n${p.translated_text}`)
          .join('\n\n');
        setTranslatedText(joined);
        setStatusMsg('Translated cleanly via configured LibreTranslate server.');
        return;
      }

      const rawPages = Array.isArray(report.pages)
        ? (report.pages as Array<{ page_number: number; paragraphs: string[] }>)
        : [];
      const chromeTranslator = (globalThis as unknown as { Translator?: ChromeTranslatorApi })
        .Translator;

      if (chromeTranslator && rawPages.length > 0) {
        const instance = await chromeTranslator.create({
          sourceLanguage: 'en',
          targetLanguage: targetLang,
        });
        const outBlocks: string[] = [];
        for (const pg of rawPages.slice(0, 15)) {
          const translatedParas: string[] = [];
          for (const para of pg.paragraphs) {
            translatedParas.push(await instance.translate(para));
          }
          outBlocks.push(`--- Page ${String(pg.page_number)} ---\n${translatedParas.join('\n\n')}`);
        }
        setTranslatedText(outBlocks.join('\n\n'));
        setStatusMsg('Translated 100% offline using your Chrome browser built-in Translator API.');
        return;
      }

      const sourceExport = rawPages
        .map((pg) => `--- Page ${String(pg.page_number)} ---\n${pg.paragraphs.join('\n\n')}`)
        .join('\n\n');
      setTranslatedText(sourceExport);
      setStatusMsg(
        'Extracted page text ready. To enable offline neural translation in Chrome without paid keys, turn on chrome://flags/#translation-api or configure PDFOLIR_TRANSLATE_API_URL on the backend.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process translation.');
    } finally {
      setIsBusy(false);
    }
  };

  const downloadTranslatedPdf = async () => {
    if (!translatedText.trim()) return;
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    let page = pdfDoc.addPage([595, 842]);
    let y = 795;
    for (const rawLine of translatedText.split('\n')) {
      const safeLine = rawLine.replace(/[^\x20-\x7E]/g, ' ');
      if (y < 54) {
        page = pdfDoc.addPage([595, 842]);
        y = 795;
      }
      page.drawText(safeLine.slice(0, 92), { x: 42, y, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
      y -= 15;
    }
    const bytes = await pdfDoc.save();
    triggerBlobDownload(
      new Blob([new Uint8Array(bytes).buffer], { type: 'application/pdf' }),
      `translated_${targetLang}.pdf`,
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-2 text-center">
        <Badge variant="accent">Free Browser On-Device + Optional Server Engine</Badge>
        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)] sm:text-4xl">
          Translate PDF
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Extract PDF paragraphs (including scanned OCR pages) and translate using Chrome&apos;s
          built-in on-device Translator API or your configured LibreTranslate server.
        </p>
      </div>

      <Card className="p-5 space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) void runTranslate(picked);
          }}
        />
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <label
              htmlFor="translate-lang"
              className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
            >
              Target Language
            </label>
            <select
              id="translate-lang"
              value={targetLang}
              onChange={(e) => {
                setTargetLang(e.target.value);
              }}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              <option value="es">Spanish (es)</option>
              <option value="fr">French (fr)</option>
              <option value="de">German (de)</option>
              <option value="hi">Hindi (hi)</option>
              <option value="ta">Tamil (ta)</option>
              <option value="pt">Portuguese (pt)</option>
              <option value="ja">Japanese (ja)</option>
              <option value="ar">Arabic (ar)</option>
            </select>
          </div>
          <Button
            size="md"
            variant="primary"
            isLoading={isBusy}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            Upload PDF &amp; Translate
          </Button>
          {translatedText ? (
            <Button
              size="md"
              variant="secondary"
              onClick={() => {
                void downloadTranslatedPdf();
              }}
            >
              Download PDF Output
            </Button>
          ) : null}
        </div>
        {statusMsg ? (
          <Alert variant="info" title="Translation Status">
            {statusMsg}
          </Alert>
        ) : null}
        {errorMsg ? (
          <Alert variant="danger" title="Error">
            {errorMsg}
          </Alert>
        ) : null}
        {translatedText ? (
          <textarea
            readOnly
            rows={12}
            value={translatedText}
            aria-label="Extracted and translated document text"
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-3 text-xs text-[var(--color-text-primary)]"
          />
        ) : null}
      </Card>
    </div>
  );
}

export function RequestSignaturesPublicView() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [messageNote, setMessageNote] = useState('Please review and sign this PDF cleanly.');
  const [signUrl, setSignUrl] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateSignRequest = async () => {
    setErrorMsg(null);
    if (!file) {
      setErrorMsg('Upload a PDF document first.');
      return;
    }
    setIsSending(true);
    try {
      const bytes = await readBlobUint8Array(file);
      const encrypted = await encryptBytesZeroKnowledge(bytes);
      const created = await createEphemeralShare({
        ciphertext: encrypted.ciphertext,
        ivB64: encrypted.ivB64,
        mimeType: 'application/pdf',
        encryptedFilename: file.name || 'contract_for_signature.pdf',
        ttlHours: 72,
        maxDownloads: 5,
      });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setSignUrl(
        `${origin}${ROUTES.SHARE_REDEEM.replace(':shareId', created.share_id)}?action=sign#k=${encrypted.keyFragmentB64}`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create encrypted signature link.',
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-2 text-center">
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="accent">Zero-Account Encrypted Signing Link</Badge>
          <Badge variant="success">Client-Side AES-256-GCM</Badge>
        </div>
        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)] sm:text-4xl">
          Request Signatures
        </h1>
        <p className="mx-auto max-w-xl text-sm text-[var(--color-text-secondary)]">
          Send any contract via a private zero-knowledge signing link. The recipient opens your
          link, decrypts in browser, and signs directly in Sign PDF with SHA-256 verification.
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) setFile(picked);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-3">
          <span className="text-xs font-medium text-[var(--color-text-primary)]">
            {file ? file.name : 'Select PDF requiring signature'}
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            Choose PDF
          </Button>
        </div>

        <Input
          label="Signer Email (optional — used for quick Mailto draft)"
          type="email"
          value={recipientEmail}
          onChange={(e) => {
            setRecipientEmail(e.target.value);
          }}
          placeholder="signer@company.com"
        />
        <Input
          label="Instruction Note for Signer"
          value={messageNote}
          onChange={(e) => {
            setMessageNote(e.target.value);
          }}
        />

        {errorMsg ? (
          <Alert variant="danger" title="Error">
            {errorMsg}
          </Alert>
        ) : null}

        <Button
          size="lg"
          variant="primary"
          className="w-full"
          isLoading={isSending}
          onClick={() => {
            void handleCreateSignRequest();
          }}
        >
          Generate Encrypted Signing Link
        </Button>

        {signUrl ? (
          <Card className="space-y-3 border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-4">
            <p className="text-xs font-semibold text-[var(--color-success-text)]">
              Signing Request Link Ready (72h window, key never stored on server):
            </p>
            <input
              readOnly
              value={signUrl}
              aria-label="Encrypted signing request link"
              className="w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 font-mono text-xs text-[var(--color-text-primary)]"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(signUrl).catch(() => undefined);
                }}
              >
                Copy Sign Link
              </Button>
              {recipientEmail.trim() ? (
                <a
                  href={`mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(`Signature Request: ${file?.name ?? 'Document'}`)}&body=${encodeURIComponent(`${messageNote}\n\nOpen & sign securely:\n${signUrl}`)}`}
                >
                  <Button size="sm" variant="primary" type="button">
                    Open Email Draft
                  </Button>
                </a>
              ) : null}
            </div>
          </Card>
        ) : null}
      </Card>
    </div>
  );
}
