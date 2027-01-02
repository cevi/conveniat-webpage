'use client';

import { AppFooterController } from '@/components/footer/hide-footer-context';
import type { PickedPhoto } from '@/components/forum/report-photos';
import { ReportPhotos } from '@/components/forum/report-photos';
import { ReportTopicChoice } from '@/components/forum/report-topic-choice';
import { ReportedHere } from '@/components/forum/reported-here';
import { SetHideHeader } from '@/components/header/hide-header-context';
import { Button } from '@/components/ui/buttons/button';
import { textInputClassName } from '@/components/ui/field';
import { IconTile } from '@/components/ui/icon-tile';
import { toast } from '@/components/ui/toast';
import { DiscardDraft } from '@/features/chat/components/forum/discard-draft';
import { forumText } from '@/features/chat/components/forum/forum-texts';
import {
  useComposerDraft,
  useSaveComposerDraft,
} from '@/features/chat/components/forum/use-composer-draft';
import type { PickedLocation } from '@/features/chat/components/forum/use-composer-location';
import {
  toPostLocation,
  useComposerLocation,
} from '@/features/chat/components/forum/use-composer-location';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useGoBack } from '@/hooks/use-go-back';
import { useIsShown } from '@/hooks/use-is-shown';
import { usePublishForumPost } from '@/hooks/use-publish-forum-post';
import { useReportTopic } from '@/hooks/use-report-topic';
import { forumChangeFailedText, forumErrorTexts } from '@/lib/forum-error-texts';
import type { ForumPostSummary } from '@/lib/forum-shared';
import { FORUM_TEXT_MAX_LENGTH, FORUM_TITLE_MAX_LENGTH } from '@/lib/forum-shared';
import { problemReportText, REPORTED_PARAMETER } from '@/lib/problem-report-texts';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { fitToVisualViewport } from '@/utils/fit-to-visual-viewport';
import { userErrorMessage } from '@/utils/user-error-message';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2, MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { startTransition, useState } from 'react';

/** How many of the open reports the form names, above its one question. */
const MAX_REPORTED_HERE = 3;

/**
 * The open reports at the place: the ones of its map entry, or those around a spot without one.
 * Nothing is searched by what is typed, which found the same words at places far away.
 */
const useReportedHere = (
  location: PickedLocation | undefined,
): readonly Omit<ForumPostSummary, 'excerpt'>[] => {
  const trpc = useTRPC();
  const annotationId = location?.annotationId;
  const atPlace = useQuery(
    trpc.forum.getForumPostList.queryOptions(
      { annotationId: annotationId ?? '', status: 'active', limit: MAX_REPORTED_HERE },
      { enabled: annotationId !== undefined },
    ),
  );
  const nearby = useQuery(
    trpc.forum.getForumPostSuggestionList.queryOptions(
      {
        title: '',
        near: { longitude: location?.longitude ?? 0, latitude: location?.latitude ?? 0 },
      },
      { enabled: location !== undefined && annotationId === undefined },
    ),
  );
  if (location === undefined) return [];
  const posts = annotationId === undefined ? nearby.data : atPlace.data?.items;
  return (posts ?? []).slice(0, MAX_REPORTED_HERE);
};

/** The place the report is about; the whole card leads to the map to change it. */
const PlaceCard: React.FC<{
  location: PickedLocation | undefined;
  href: string;
  onLeave: () => void;
  locale: Locale;
}> = ({ location, href, onLeave, locale }) => (
  <Link
    href={href}
    onClick={onLeave}
    className="border-line focus-visible:focus-surface hover:bg-quiet flex min-h-[60px] shrink-0 items-center gap-3 rounded-[14px] border bg-white px-3 py-2 transition-colors"
  >
    <IconTile icon={MapPin} />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[15px] leading-5 font-semibold text-green-900">
        {location === undefined
          ? problemReportText.choosePlace[locale]
          : (location.label ?? problemReportText.pickedSpot[locale])}
      </span>
      {location !== undefined && (
        <span className="block text-[13px] leading-[18px] text-green-700">
          {problemReportText.placeFromMap[locale]}
        </span>
      )}
    </span>
    {location !== undefined && (
      <span className="shrink-0 text-[13px] font-semibold text-green-800">
        {problemReportText.change[locale]}
      </span>
    )}
  </Link>
);

/**
 * Reports a problem at a place of the map in as few steps as possible: one question, photos, and
 * a button that stays on the screen above the keyboard. It is a public post of the kind
 * "Problem"; everything else a post can be is left to the composer.
 */
export const ProblemReportForm: React.FC<{
  /** the address the report is written at */
  parameters: URLSearchParams;
  /** the report is out or discarded, and the next one starts empty */
  onStartOver: () => void;
}> = ({ parameters, onStartOver }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const router = useRouter();
  const goBack = useGoBack('/app/map');
  const publishPost = usePublishForumPost();
  const isShown = useIsShown();

  const composerDraft = useComposerDraft(parameters);
  const { restored } = composerDraft;
  const target = useReportTopic(restored?.topicId ?? parameters.get('topic') ?? undefined);
  const [location] = useComposerLocation(parameters);
  const [postId] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState(restored?.title ?? '');
  const [text, setText] = useState(restored?.text ?? '');
  const [showsText, setShowsText] = useState(text !== '');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const reportedHere = useReportedHere(location);

  const topicId = target.topic?.id;
  useSaveComposerDraft(composerDraft, {
    title: problem,
    text,
    topicId: topicId ?? restored?.topicId,
    hasPhotos: photos.length > 0,
  });
  const canSend = target.canReport && problem.trim() !== '' && !isSending;

  const send = async (): Promise<void> => {
    if (topicId === undefined) return;
    setError(undefined);
    setIsSending(true);
    try {
      const { id } = await publishPost({
        topicId,
        postId,
        kind: 'PROBLEM',
        title: problem.trim(),
        text: text.trim(),
        photos: photos.map(({ file }) => file),
        ...(location === undefined ? {} : { location: toPostLocation(location) }),
      });
      composerDraft.clear();
      if (!isShown()) {
        // whoever left meanwhile stays where they are, and hears of it there
        toast.success(problemReportText.sent[locale], { description: problem.trim() });
        onStartOver();
        return;
      }
      startTransition(() => {
        router.replace(`/app/forum/${id}?${REPORTED_PARAMETER}=1`);
        onStartOver();
      });
    } catch (error_) {
      console.error('Failed to send the problem report:', error_);
      const message = userErrorMessage(error_, locale, forumErrorTexts, forumChangeFailedText);
      setError(message);
      setIsSending(false);
      if (!isShown()) toast.error(message, { description: problem.trim() });
    }
  };

  // the picker opens at the place already chosen, and hands the new one back to this form
  const mapPickHref = `/app/map?${new URLSearchParams({
    pickForum: '1',
    report: '1',
    ...(topicId === undefined ? {} : { topic: topicId }),
    ...(location === undefined
      ? {}
      : { lng: location.longitude.toFixed(6), lat: location.latitude.toFixed(6) }),
  }).toString()}`;

  return (
    <div
      ref={fitToVisualViewport}
      className="bg-page xl:min-h-app-content fixed top-[calc(var(--visual-viewport-top,0px)+var(--app-top-inset))] z-[110] flex h-[calc(var(--visual-viewport-height,100dvh)-var(--app-top-inset))] w-screen flex-col xl:static xl:z-0 xl:h-auto xl:w-auto"
    >
      <SetHideHeader value />
      <AppFooterController hideAppFooter />
      <div className="border-line flex h-[62px] shrink-0 items-center gap-1 border-b bg-white pr-2 pl-1 xl:hidden">
        <button
          type="button"
          onClick={goBack}
          aria-label={problemReportText.back[locale]}
          className="focus-visible:focus-surface hover:bg-quiet flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-900"
        >
          <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
        </button>
        <h1 className="font-heading text-heading min-w-0 flex-1 truncate pl-1 text-[17px] font-bold">
          {problemReportText.title[locale]}
        </h1>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-3">
          <PlaceCard
            location={location}
            href={mapPickHref}
            onLeave={composerDraft.carryToMap}
            locale={locale}
          />

          {reportedHere.length > 0 && (
            <section className="flex flex-col gap-1.5">
              <h2 className="text-[13px] font-semibold text-green-800">
                {problemReportText.reportedHere[locale]}
              </h2>
              <ReportedHere posts={reportedHere} locale={locale} />
            </section>
          )}

          <div className="relative">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-green-800">
                {problemReportText.whatIsWrong[locale]}
              </span>
              <textarea
                value={problem}
                rows={2}
                maxLength={FORUM_TITLE_MAX_LENGTH}
                placeholder={problemReportText.whatIsWrongPlaceholder[locale]}
                // it becomes the title of the post, which is one line
                onChange={(event) => setProblem(event.target.value.replaceAll(/\s*\n\s*/g, ' '))}
                className={textInputClassName}
              />
            </label>
            {restored !== undefined && (
              <DiscardDraft
                disabled={isSending}
                onDiscard={() => {
                  composerDraft.clear();
                  onStartOver();
                }}
                locale={locale}
              />
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-[13px] font-semibold text-green-800">
              {problemReportText.photos[locale]}{' '}
              <span className="font-normal text-green-700">
                {problemReportText.optional[locale]}
              </span>
            </p>
            <ReportPhotos
              photos={photos}
              onChange={setPhotos}
              onRefused={() => setError(forumChangeFailedText[locale])}
              locale={locale}
            />
            {restored?.hasPhotos === true && photos.length === 0 && (
              <p className="text-[13px] font-medium text-green-900">
                {forumText.draftPhotosLost[locale]}
              </p>
            )}
            {photos.length < 2 && (
              <p className="text-[13px] text-green-700">{problemReportText.photoHint[locale]}</p>
            )}
          </div>

          {showsText ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-green-800">
                {problemReportText.more[locale]}{' '}
                <span className="font-normal text-green-700">
                  {problemReportText.optional[locale]}
                </span>
              </span>
              <textarea
                value={text}
                rows={4}
                // opened by the tap on "Mehr dazu schreiben", which is the wish to write
                autoFocus={text === ''}
                maxLength={FORUM_TEXT_MAX_LENGTH}
                onChange={(event) => setText(event.target.value)}
                className={textInputClassName}
              />
            </label>
          ) : (
            <Button
              variant="plain"
              size="touch"
              onClick={() => setShowsText(true)}
              className="-ml-2 self-start px-2 text-[14px] font-semibold text-green-900"
            >
              <Plus aria-hidden="true" />
              {problemReportText.writeMore[locale]}
            </Button>
          )}

          <ReportTopicChoice target={target} locale={locale} />
        </div>
      </div>

      <div className="border-line shrink-0 border-t bg-white pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] xl:border-t-0 xl:bg-transparent">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 px-4">
          {error !== undefined && (
            <p
              role="alert"
              className="bg-danger-soft text-danger-text rounded-xl px-3 py-2 text-[13px] font-medium"
            >
              {error}
            </p>
          )}
          <Button
            variant="primary"
            size="touch"
            disabled={!canSend}
            onClick={() => void send()}
            className="h-12 w-full"
          >
            {isSending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {problemReportText.send[locale]}
          </Button>
          <p className="text-center text-[12px] text-balance text-green-700">{target.hint}</p>
        </div>
      </div>
    </div>
  );
};
