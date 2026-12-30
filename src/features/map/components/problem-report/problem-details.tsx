'use client';

import type { PickedPhoto } from '@/components/forum/report-photos';
import { ReportPhotos } from '@/components/forum/report-photos';
import { ReportTopicChoice } from '@/components/forum/report-topic-choice';
import { ReportedHere } from '@/components/forum/reported-here';
import { Button } from '@/components/ui/buttons/button';
import { textInputClassName } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { useIsShown } from '@/hooks/use-is-shown';
import { usePublishForumPost } from '@/hooks/use-publish-forum-post';
import { useReportTopic } from '@/hooks/use-report-topic';
import { forumChangeFailedText, forumErrorTexts } from '@/lib/forum-error-texts';
import type { ForumPostSummary } from '@/lib/forum-shared';
import { FORUM_TEXT_MAX_LENGTH, FORUM_TITLE_MAX_LENGTH } from '@/lib/forum-shared';
import { problemReportText } from '@/lib/problem-report-texts';
import type { Locale } from '@/types/types';
import { userErrorMessage } from '@/utils/user-error-message';
import { Loader2 } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

/** A report that arrived. */
export interface SentReport {
  postId: string;
  topicName: string;
  /** waits for the Kernteam's approval */
  isPending: boolean;
}

/**
 * The last step of a report about a usual problem: it can be sent at once, or with a line and
 * photos. The name of the problem is the title of the post.
 */
export const ProblemDetails: React.FC<{
  problem: string;
  /** the open reports about the same problem at this place */
  reported: readonly ForumPostSummary[];
  coordinates: [number, number];
  annotationId: string;
  onSent: (report: SentReport) => void;
  /** the on-screen keyboard is about to take a good part of the screen */
  onWrite: () => void;
  locale: Locale;
}> = ({ problem, reported, coordinates, annotationId, onSent, onWrite, locale }) => {
  const publishPost = usePublishForumPost();
  const target = useReportTopic();
  const isShown = useIsShown();
  const [postId] = useState(() => crypto.randomUUID());
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const send = async (): Promise<void> => {
    if (target.topic === undefined) return;
    setError(undefined);
    setIsSending(true);
    try {
      const { id, pending } = await publishPost({
        topicId: target.topic.id,
        postId,
        kind: 'PROBLEM',
        title: problem.slice(0, FORUM_TITLE_MAX_LENGTH),
        text: text.trim(),
        photos: photos.map(({ file }) => file),
        location: { longitude: coordinates[0], latitude: coordinates[1], annotationId },
      });
      onSent({ postId: id, topicName: target.topic.name, isPending: pending });
      // whoever went on to another place meanwhile hears of it there
      if (!isShown()) toast.success(problemReportText.sent[locale], { description: problem });
    } catch (error_) {
      console.error('Failed to send the problem report:', error_);
      const message = userErrorMessage(error_, locale, forumErrorTexts, forumChangeFailedText);
      setError(message);
      setIsSending(false);
      if (!isShown()) toast.error(message, { description: problem });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {reported.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-[13px] font-semibold text-green-800">
            {problemReportText.reportedHere[locale]}
          </h3>
          <ReportedHere posts={reported} locale={locale} />
        </section>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-green-800">
          {problemReportText.details[locale]}{' '}
          <span className="font-normal text-green-700">{problemReportText.optional[locale]}</span>
        </span>
        <input
          value={text}
          maxLength={FORUM_TEXT_MAX_LENGTH}
          placeholder={problemReportText.detailsPlaceholder[locale]}
          onFocus={onWrite}
          onChange={(event) => setText(event.target.value)}
          className={textInputClassName}
        />
      </label>

      <ReportPhotos
        photos={photos}
        onChange={setPhotos}
        onRefused={() => setError(forumChangeFailedText[locale])}
        compact
        locale={locale}
      />

      <ReportTopicChoice target={target} locale={locale} />

      {error !== undefined && (
        <p
          role="alert"
          className="bg-danger-soft text-danger-text rounded-xl px-3 py-2 text-[13px] font-medium"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Button
          variant="primary"
          size="touch"
          disabled={!target.canReport || isSending}
          onClick={() => void send()}
          className="h-12 w-full"
        >
          {isSending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {problemReportText.send[locale]}
        </Button>
        <p className="text-center text-[12px] text-balance text-green-700">{target.hint}</p>
      </div>
    </div>
  );
};
