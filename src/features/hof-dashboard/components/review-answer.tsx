'use client';

import { textInputClassName } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/features/hof-dashboard/components/dashboard-ui';
import { MATERIAL_AREA, type HofDashboardArea } from '@/features/hof-dashboard/constants';
import { useReloadReviews } from '@/features/hof-dashboard/hooks/use-reload-reviews';
import { translate } from '@/features/hof-dashboard/texts';
import { notifyFailure } from '@/features/hof-dashboard/utils/notify-failure';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import type React from 'react';
import { useId, useRef, useState } from 'react';

import { useMutation } from '@tanstack/react-query';

/** The reviewer's answer to one submission: accepted, or sent back with what to change. */
export const ReviewAnswer: React.FC<{
  hofId: string;
  submissionId: string;
  area: HofDashboardArea;
  final: boolean;
  /** What the notice calls it. */
  name: string;
  /** Kept outside, so a look at another submission loses nothing. */
  draft: string;
  onDraft: (text: string) => void;
  /** Once the server has it, before the lists that show it are loaded again. */
  onDone: () => void;
  /** One of several on a screen, which are the same and so none of them the main thing. */
  oneOfMany?: boolean;
  locale: Locale;
}> = ({
  hofId,
  submissionId,
  area,
  final,
  name,
  draft,
  onDraft,
  onDone,
  oneOfMany = false,
  locale,
}) => {
  const trpc = useTRPC();
  const reload = useReloadReviews();
  const review = useMutation(trpc.hofDashboard.updateSubmissionReview.mutationOptions());
  const [missing, setMissing] = useState(false);
  const commentId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const comment = draft.trim();

  const send = async (status: 'accepted' | 'revisionRequired'): Promise<void> => {
    if (status === 'revisionRequired' && comment === '') {
      // sent back without a word, the Hof would not know what to change
      setMissing(true);
      field.current?.focus();
      return;
    }
    try {
      await review.mutateAsync({
        hofId,
        submissionId,
        status,
        // an order is confirmed with its acceptance, as under the material orders; one sent back
        // has to take a new version
        final: status === 'accepted' && (final || area === MATERIAL_AREA),
        ...(comment === '' ? {} : { comment }),
      });
      toast.success(
        translate(status === 'accepted' ? 'reviewAccepted' : 'reviewSentBack', locale, { name }),
      );
      onDone();
    } catch {
      notifyFailure(locale, 'reviewFailed');
    }
    // after a failure too: somebody else may have answered it
    await reload(hofId);
  };

  return (
    <div className="border-line space-y-3 border-t pt-5">
      <div className="space-y-1.5">
        <label htmlFor={commentId} className="block text-sm font-semibold text-green-900">
          {translate('commentLabel', locale)}
        </label>
        <textarea
          ref={field}
          id={commentId}
          rows={2}
          maxLength={5000}
          value={draft}
          aria-invalid={missing}
          aria-describedby={missing ? `${commentId}-missing` : undefined}
          onChange={(event) => {
            onDraft(event.target.value);
            setMissing(false);
          }}
          className={textInputClassName}
        />
        {missing && (
          <p id={`${commentId}-missing`} role="alert" className="text-danger-text text-sm">
            {translate('commentNeeded', locale)}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={oneOfMany ? SECONDARY_BUTTON_CLASS : PRIMARY_BUTTON_CLASS}
          disabled={review.isPending}
          onClick={() => void send('accepted')}
        >
          {translate(area === MATERIAL_AREA ? 'acceptOrder' : 'accept', locale)}
        </button>
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={review.isPending}
          onClick={() => void send('revisionRequired')}
        >
          {translate('sendBack', locale)}
        </button>
      </div>
    </div>
  );
};
