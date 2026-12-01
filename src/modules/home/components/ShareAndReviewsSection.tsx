import { useEffect, useState, type SyntheticEvent } from 'react';
import { Badge, Button, Card } from '@/shared/components/ui';
import { ApiError } from '@/shared/services/apiClient';
import { fetchPublicReviews, submitPublicReview } from '@/shared/services/publicApiService';
import { LeadCaptureCard } from './LeadCaptureCard';

interface UserFeedbackItem {
  id: string;
  reviewerName: string;
  toolUsed: string;
  rating: number;
  comment: string;
  createdAtLabel: string;
}

export function ShareAndReviewsSection() {
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const [reviewerName, setReviewerName] = useState('');
  const [toolUsed, setToolUsed] = useState('Edit PDF (Word Mode)');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittedReviews, setSubmittedReviews] = useState<UserFeedbackItem[]>([]);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [totalPublished, setTotalPublished] = useState<number>(0);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicReviews(20)
      .then((res) => {
        if (cancelled) return;
        setAverageRating(res.average_rating);
        setTotalPublished(res.total_published);
        setSubmittedReviews(
          res.items.map((item) => ({
            id: item.id,
            reviewerName: item.author_name,
            toolUsed: item.tool_used,
            rating: item.rating,
            comment: item.comment,
            createdAtLabel: new Date(item.created_at).toLocaleDateString(),
          })),
        );
      })
      .catch(() => {
        // Offline/test environments cleanly retain empty/preview state without throwing
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://pdfolir.app';

  const shareMessage =
    'Try PDFOLIR — free all-in-one PDF Editor (Word text editing), Merge, Split, Compress & Converter with zero subscriptions.';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedLink(true);
      globalThis.setTimeout(() => {
        setCopiedLink(false);
      }, 2500);
    } catch {
      setShareNote(`Share link: ${currentUrl}`);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'PDFOLIR — Free Global PDF Tools',
          text: shareMessage,
          url: currentUrl,
        });
      } catch {
        // User dismissed share sheet cleanly
      }
      return;
    }
    await handleCopyLink();
  };

  const handleReviewSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedComment = comment.trim();
    if (cleanedComment.length < 5) {
      setFormNotice('Please write at least 5 characters describing your experience.');
      return;
    }
    const cleanAuthor = reviewerName.trim() || 'Community Member';
    setIsSubmittingReview(true);
    setFormNotice(null);
    try {
      const created = await submitPublicReview({
        author_name: cleanAuthor,
        rating,
        tool_used: toolUsed,
        comment: cleanedComment,
      });
      const persistedItem: UserFeedbackItem = {
        id: created.id,
        reviewerName: created.author_name,
        toolUsed: created.tool_used,
        rating: created.rating,
        comment: created.comment,
        createdAtLabel: 'Published',
      };
      setSubmittedReviews((prev) => [persistedItem, ...prev]);
      setTotalPublished((n) => n + 1);
      setComment('');
      setReviewerName('');
      setFormNotice('Thank you! Your review has been saved and published cleanly.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status !== 0) {
        setFormNotice(err.message);
      } else {
        const previewItem: UserFeedbackItem = {
          id: `rev-${String(Date.now())}`,
          reviewerName: cleanAuthor,
          toolUsed,
          rating,
          comment: cleanedComment,
          createdAtLabel: 'Local Preview (API Offline)',
        };
        setSubmittedReviews((prev) => [previewItem, ...prev]);
        setComment('');
        setReviewerName('');
        setFormNotice(
          'Thank you! Displayed locally (connect backend API to persist across sessions).',
        );
      }
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareMessage} ${currentUrl}`)}`;
  const linkedInHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(currentUrl)}`;
  const xShareHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage)}&url=${encodeURIComponent(currentUrl)}`;

  const shareCtaBanner = (
    <div className="rounded-3xl bg-[#9A3412] px-5 py-10 text-center text-white shadow-[var(--shadow-accent-glow)] sm:px-12 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-3">
        <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Know someone who fights with PDFs?
        </h2>
        <p className="text-sm text-orange-100/95">
          Share PDFOLIR with friends, students and teams — 100% free editing, compression, and
          conversions without subscriptions or file tracking.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              void handleNativeShare();
            }}
            className="min-h-[44px] cursor-pointer rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-[#1C1917] shadow-sm transition hover:bg-[#FAF6F0]"
          >
            Share now
          </button>
          <button
            type="button"
            onClick={() => {
              void handleCopyLink();
            }}
            className="min-h-[44px] cursor-pointer rounded-full border border-white/45 bg-transparent px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
          >
            {copiedLink ? '✓ Link copied!' : 'Copy link'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-white/25 px-3 py-1 text-xs font-medium text-orange-50 transition hover:bg-white/10"
          >
            WhatsApp
          </a>
          <a
            href={linkedInHref}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-white/25 px-3 py-1 text-xs font-medium text-orange-50 transition hover:bg-white/10"
          >
            LinkedIn
          </a>
          <a
            href={xShareHref}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-white/25 px-3 py-1 text-xs font-medium text-orange-50 transition hover:bg-white/10"
          >
            X / Share
          </a>
        </div>

        {shareNote ? <p className="pt-2 text-xs text-orange-100">{shareNote}</p> : null}
      </div>
    </div>
  );

  return (
    <section
      id="reviews"
      aria-label="Share PDFOLIR and leave product feedback"
      className="mx-auto w-full max-w-[1680px] space-y-10 px-4 sm:px-6 lg:px-8"
    >
      {/* Honest Interactive Feedback & Review Section */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-5">
          <Badge variant="success">User Feedback</Badge>
          <h2 className="mt-3 text-lg font-bold text-[var(--color-text-primary)]">
            Rate &amp; Review Your Experience
          </h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Tell us how PDFOLIR worked on your PDFs and which feature you want prioritized next.
          </p>

          <form
            onSubmit={(e) => {
              void handleReviewSubmit(e);
            }}
            className="mt-4 space-y-3"
          >
            <div>
              <span className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]">
                Your Rating
              </span>
              <div className="flex gap-1.5" role="group" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${String(star)} star${star === 1 ? '' : 's'}`}
                    aria-pressed={rating >= star}
                    onClick={() => {
                      setRating(star);
                    }}
                    className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border text-lg transition-transform hover:scale-105 ${
                      rating >= star
                        ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="review-tool"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Tool Used
              </label>
              <select
                id="review-tool"
                value={toolUsed}
                onChange={(e) => {
                  setToolUsed(e.target.value);
                }}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="Edit PDF (Word Mode)">Edit PDF (Word Mode)</option>
                <option value="Merge PDF">Merge PDF</option>
                <option value="Split PDF">Split PDF</option>
                <option value="Compress PDF">Compress PDF</option>
                <option value="PDF to JPG / Images to PDF">PDF to JPG / Images to PDF</option>
                <option value="Organize / Rotate Pages">Organize / Rotate Pages</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="review-name"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Name (optional)
              </label>
              <input
                id="review-name"
                type="text"
                value={reviewerName}
                onChange={(e) => {
                  setReviewerName(e.target.value);
                }}
                placeholder="e.g. Karthik R."
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
              />
            </div>

            <div>
              <label
                htmlFor="review-comment"
                className="mb-1 block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Your Review
              </label>
              <textarea
                id="review-comment"
                rows={3}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                }}
                placeholder="How did editing or organizing your PDF work for you?"
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
              />
            </div>

            {formNotice ? (
              <p
                role="status"
                className="text-xs font-medium text-[var(--color-accent-primary-text)]"
              >
                {formNotice}
              </p>
            ) : null}

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={isSubmittingReview}
              isLoading={isSubmittingReview}
              className="min-h-[44px] w-full font-semibold"
            >
              Submit Review
            </Button>
          </form>
        </Card>

        <Card className="flex flex-col justify-between p-6 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                Recent Feedback
              </h3>
              <Badge variant="neutral">
                {submittedReviews.length > 0
                  ? `${String(Math.max(totalPublished, submittedReviews.length))} review${Math.max(totalPublished, submittedReviews.length) === 1 ? '' : 's'}${averageRating > 0 ? ` · ${averageRating.toFixed(1)}★` : ''}`
                  : 'Verified Honest Board (Zero Fake Quotes)'}
              </Badge>
            </div>

            {submittedReviews.length === 0 ? (
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-6 text-center">
                <p className="text-sm font-medium text-[var(--color-text-primary)]">
                  Be the first in this session to leave an honest review!
                </p>
                <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
                  PDFOLIR never displays fabricated customer testimonials or fake star counts. Try
                  Edit PDF, Merge, Split, or Compress and let us know what you think.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {submittedReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {rev.reviewerName}
                      </span>
                      <span className="text-xs text-amber-600">
                        {'★'.repeat(rev.rating)}
                        {'☆'.repeat(5 - rev.rating)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-[var(--color-accent-primary-text)]">
                      {rev.toolUsed} · {rev.createdAtLabel}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                      {rev.comment}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <LeadCaptureCard />
      {shareCtaBanner}
    </section>
  );
}
