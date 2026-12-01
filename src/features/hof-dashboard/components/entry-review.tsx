'use client';

import { QUIET_BUTTON_CLASS } from '@/features/hof-dashboard/components/dashboard-ui';
import { ReviewAnswer } from '@/features/hof-dashboard/components/review-answer';
import { ReviewPanel, type ReviewedEntry } from '@/features/hof-dashboard/components/review-panel';
import type { HofDashboardArea } from '@/features/hof-dashboard/constants';
import { translate } from '@/features/hof-dashboard/texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useState } from 'react';

/**
 * The reviewer's answer to a submission that waits, as in the inbox; what else can be set, and
 * an answer already given, is behind a button.
 */
export const EntryReview: React.FC<{
  entry: ReviewedEntry;
  /** What the notice calls it. */
  name: string;
  hofId: string;
  area: HofDashboardArea;
  /** Whether it still waits for an answer. */
  waits: boolean;
  /** The version that counts of a form of versions, which can be made the last one. */
  canFinalize: boolean;
  oneOfMany?: boolean;
  draft: string;
  onDraft: (text: string) => void;
  locale: Locale;
}> = ({
  entry,
  name,
  hofId,
  area,
  waits,
  canFinalize,
  oneOfMany = false,
  draft,
  onDraft,
  locale,
}) => {
  const [open, setOpen] = useState(false);
  // once opened it stays mounted, with whatever it has not saved yet
  const [opened, setOpened] = useState(false);
  const openLabel = waits ? 'moreReview' : 'changeReview';
  return (
    <div className="max-w-3xl space-y-2">
      {opened && (
        <div hidden={!open}>
          <ReviewPanel
            entry={entry}
            hofId={hofId}
            canFinalize={canFinalize}
            draft={draft}
            onDraft={onDraft}
            locale={locale}
          />
        </div>
      )}
      {!open && waits && (
        <ReviewAnswer
          hofId={hofId}
          submissionId={entry.id}
          area={area}
          final={entry.final}
          name={name}
          draft={draft}
          onDraft={onDraft}
          onDone={() => onDraft('')}
          oneOfMany={oneOfMany}
          locale={locale}
        />
      )}
      <button
        type="button"
        aria-expanded={open}
        className={cn(QUIET_BUTTON_CLASS, '-mx-3')}
        onClick={() => {
          setOpened(true);
          setOpen(!open);
        }}
      >
        {translate(open ? 'closeReview' : openLabel, locale)}
      </button>
    </div>
  );
};
