'use client';
import { textInputClassName } from '@/components/ui/field';
import type { HofReviewLogEntry } from '@/features/hof-dashboard/api/hof-dashboard-data';
import { SECONDARY_BUTTON_CLASS } from '@/features/hof-dashboard/components/dashboard-ui';
import {
  HOF_ENTRY_STATUS_LABELS,
  HOF_REVIEW_CHOICES,
  type HofEntryStatus,
} from '@/features/hof-dashboard/constants';
import {
  useAutosaveReview,
  type AutosaveState,
} from '@/features/hof-dashboard/hooks/use-autosave-review';
import { useReloadReviews } from '@/features/hof-dashboard/hooks/use-reload-reviews';
import { translate, type TextKey } from '@/features/hof-dashboard/texts';
import { notifyFailure } from '@/features/hof-dashboard/utils/notify-failure';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Radio, RadioGroup } from '@headlessui/react';
import { Check, CloudOff } from 'lucide-react';
import type React from 'react';
import { useId } from 'react';

import { useMutation } from '@tanstack/react-query';

/** What of a submission its answer is about. */
export interface ReviewedEntry {
  id: string;
  status: HofEntryStatus;
  final: boolean;
  reviewLog: readonly HofReviewLogEntry[];
}

/**
 * A comment of the Ressort to the Hof, sent with a button rather than saved as it is typed: one
 * comment is one step of the history, never a half-written one. The same comment twice in a
 * row is no new step, so it cannot be sent again.
 */
const CommentComposer: React.FC<{
  entry: ReviewedEntry;
  hofId: string;
  draft: string;
  onDraft: (text: string) => void;
  locale: Locale;
}> = ({ entry, hofId, draft: text, onDraft: setText, locale }) => {
  const trpc = useTRPC();
  const reload = useReloadReviews();
  const mutation = useMutation(trpc.hofDashboard.addSubmissionComment.mutationOptions());
  const commentId = useId();
  const comment = text.trim();
  const latest = entry.reviewLog.findLast((change) => change.comment !== undefined)?.comment;

  const send = async (): Promise<void> => {
    try {
      await mutation.mutateAsync({ hofId, submissionId: entry.id, comment });
      setText('');
      await reload(hofId);
    } catch {
      // the text stays, to send again once there is signal
      notifyFailure(locale, 'commentFailed');
    }
  };

  return (
    <div className="space-y-2">
      <label htmlFor={commentId} className="block text-sm font-semibold text-green-900">
        {translate('commentLabel', locale)}
      </label>
      <textarea
        id={commentId}
        rows={3}
        maxLength={5000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={textInputClassName}
      />
      <button
        type="button"
        className={SECONDARY_BUTTON_CLASS}
        disabled={comment === '' || comment === latest || mutation.isPending}
        onClick={() => void send()}
      >
        {translate(mutation.isPending ? 'saving' : 'sendComment', locale)}
      </button>
    </div>
  );
};

/** "Eingereicht" first: no status of the Ressort yet, the way a new submission starts. */
const CHOICES: HofEntryStatus[] = ['submitted', ...HOF_REVIEW_CHOICES];

const AUTOSAVE_LABEL: Record<Exclude<AutosaveState, 'idle'>, TextKey> = {
  saving: 'saving',
  saved: 'saved',
  offline: 'autosaveOffline',
  error: 'autosaveError',
};

/** Where the autosave stands, beside the title; nothing before the first edit. */
const AutosaveNote: React.FC<{ state: AutosaveState; locale: Locale; onRetry: () => void }> = ({
  state,
  locale,
  onRetry,
}) => {
  if (state === 'idle') return <span aria-live="polite" />;
  const failed = state === 'error' || state === 'offline';
  return (
    <span aria-live="polite" className="flex items-center gap-2">
      <span
        className={cn(
          'inline-flex items-center gap-1 text-sm',
          failed ? 'font-semibold text-amber-800' : 'text-green-700',
        )}
      >
        {state === 'saved' && <Check className="h-3.5 w-3.5" aria-hidden />}
        {failed && <CloudOff className="h-3.5 w-3.5" aria-hidden />}
        {translate(AUTOSAVE_LABEL[state], locale)}
      </span>
      {state === 'error' && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 cursor-pointer text-sm font-semibold text-green-900 underline underline-offset-2"
        >
          {translate('retry', locale)}
        </button>
      )}
    </span>
  );
};

/**
 * Where a reviewer answers a submission: its status, as the option cards of the site's forms,
 * saved at once without a button, and a comment to the Hof, sent with one. Both land in the
 * history above, with the reviewer's name and the time.
 */
export const ReviewPanel: React.FC<{
  entry: ReviewedEntry;
  hofId: string;
  /** For the version that counts of a form of versions: it can be made the last one. */
  canFinalize: boolean;
  /** The comment typed so far, here or beside the answer this replaces. */
  draft: string;
  onDraft: (text: string) => void;
  locale: Locale;
}> = ({ entry, hofId, canFinalize, draft, onDraft, locale }) => {
  const { values, setStatus, setFinal, state, retry } = useAutosaveReview(hofId, entry.id, {
    status: entry.status === 'submitted' ? undefined : entry.status,
    final: entry.final,
  });
  const finalId = useId();
  const statusId = useId();

  return (
    <div className="border-line space-y-5 border-t pt-5">
      <RadioGroup
        value={values.status ?? 'submitted'}
        onChange={(choice: HofEntryStatus) =>
          setStatus(choice === 'submitted' ? undefined : choice)
        }
        aria-labelledby={statusId}
      >
        <div className="mb-1.5 flex min-h-6 flex-wrap items-center justify-between gap-2">
          <p id={statusId} className="text-sm font-semibold text-green-900">
            {translate('reviewTitle', locale)}
          </p>
          <AutosaveNote state={state} locale={locale} onRetry={retry} />
        </div>
        {/* one stop for the keyboard; the arrow keys move between the choices */}
        <div className="grid grid-cols-2 gap-2 @3xl:grid-cols-4">
          {CHOICES.map((choice) => (
            <Radio
              key={choice}
              value={choice}
              className="border-line data-checked:bg-tint flex min-h-11 cursor-pointer items-center justify-center rounded-lg border bg-white px-3 py-2 text-center text-sm font-semibold text-green-700 transition hover:bg-gray-50 data-checked:border-green-600 data-checked:text-green-900 data-focus:outline-2 data-focus:outline-offset-2 data-focus:outline-green-600"
            >
              {HOF_ENTRY_STATUS_LABELS[choice][locale]}
            </Radio>
          ))}
        </div>
      </RadioGroup>
      {canFinalize && (
        <div className="flex min-h-11 items-center gap-3">
          <input
            id={finalId}
            type="checkbox"
            checked={values.final}
            onChange={(event) => setFinal(event.target.checked)}
            className="accent-conveniat-green h-4 w-4 shrink-0"
          />
          <label htmlFor={finalId} className="text-base text-green-900">
            {translate('finalLabel', locale)}
          </label>
        </div>
      )}
      <CommentComposer
        entry={entry}
        hofId={hofId}
        draft={draft}
        onDraft={onDraft}
        locale={locale}
      />
    </div>
  );
};
