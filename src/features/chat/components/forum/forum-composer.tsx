'use client';
import { SubpageHeader } from '@/components/header/subpage-header';
import { textInputClassName } from '@/components/ui/field';
import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import { toast } from '@/components/ui/toast';
import { DiscardDraft } from '@/features/chat/components/forum/discard-draft';
import { forumKindExplain, forumText } from '@/features/chat/components/forum/forum-texts';
import {
  useComposerDraft,
  useSaveComposerDraft,
} from '@/features/chat/components/forum/use-composer-draft';
import {
  type PickedLocation,
  toPostLocation,
  useComposerLocation,
} from '@/features/chat/components/forum/use-composer-location';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsShown } from '@/hooks/use-is-shown';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { usePublishForumPost } from '@/hooks/use-publish-forum-post';
import { useToggleForumLike } from '@/hooks/use-toggle-forum-like';
import { isChatImageContentType } from '@/lib/chat-images';
import { forumErrorTexts } from '@/lib/forum-error-texts';
import {
  FORUM_LIKE_EMOJI,
  FORUM_POST_KINDS,
  FORUM_POST_MAX_IMAGES,
  FORUM_TEXT_MAX_LENGTH,
  FORUM_TITLE_MAX_LENGTH,
  forumKindLabel,
  type ForumPostKindValue,
  forumStatusLabel,
} from '@/lib/forum-shared';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { isHeicFile } from '@/utils/image-file';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import { keepPreviousData } from '@tanstack/react-query';
import { Camera, ImageIcon, Loader2, Lock, MapPin, Search, ThumbsUp, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { startTransition, useState } from 'react';

import { useMutation, useQuery } from '@tanstack/react-query';

/** How long the typing pauses before the composer looks for posts that say the same. */
const SUGGESTION_DEBOUNCE_MS = 300;

/** A photo picked for the post, uploaded on publishing, into the topic the post goes to. */
interface PickedImage {
  file: File;
  preview: string;
}

/**
 * Writes a post. While the title is typed, and as soon as a place is chosen, the posts that may
 * already say the same are shown first, each with "Ich auch": a like there is worth more than a
 * second post the Zentrale has to read.
 */
export const ForumComposer: React.FC<{
  /** the address the post is written at */
  parameters: URLSearchParams;
  /** the post is out or discarded, and the next one starts empty */
  onStartOver: () => void;
}> = ({ parameters, onStartOver }) => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const router = useRouter();
  const isShown = useIsShown();
  const isOnline = useOnlineStatus();

  const topics = useQuery(trpc.forum.getForumTopicList.queryOptions({}));
  const settings = useQuery(trpc.forum.getForumSettings.queryOptions({}));
  const composerDraft = useComposerDraft(parameters);
  const { restored } = composerDraft;
  const [chosenTopicId, setChosenTopicId] = useState<string | undefined>(
    restored?.topicId ?? parameters.get('topic') ?? undefined,
  );

  const [postId] = useState(() => crypto.randomUUID());
  // the search hands over what found nothing, see the forum's "Als neuen Beitrag schreiben"
  const handedTitle = parameters.get('title')?.slice(0, FORUM_TITLE_MAX_LENGTH) ?? '';
  const [title, setTitle] = useState(restored?.title ?? handedTitle);
  const [text, setText] = useState(restored?.text ?? '');
  const [location, setLocation] = useComposerLocation(parameters);
  // the spot just removed, for "Rückgängig" right after
  const [removedLocation, setRemovedLocation] = useState<PickedLocation | undefined>();
  if (location !== undefined && removedLocation !== undefined) setRemovedLocation(undefined);
  const [images, setImages] = useState<PickedImage[]>([]);
  // a HEIC outside Safari has no preview until it is converted on publishing
  const [brokenPreviews, setBrokenPreviews] = useState<ReadonlySet<string>>(new Set());
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // "Kernteam privat schreiben" and the map's private link open the composer on "Privat"
  const [isPrivate, setIsPrivate] = useState(
    restored?.isPrivate ??
      (parameters.get('private') === '1' || parameters.get('conversation') === '1'),
  );
  const [kind, setKind] = useState<ForumPostKindValue>(() => {
    const asked = restored?.kind ?? parameters.get('kind');
    return FORUM_POST_KINDS.find((candidate) => candidate === asked) ?? 'QUESTION';
  });
  // one conversation per topic: a retry after a failed upload reuses the one opened for the
  // same topic, and a topic changed in between opens its own
  const [conversationIds] = useState(() => new Map<string, string>());
  const conversationIdFor = (topic: string): string => {
    const known = conversationIds.get(topic);
    if (known !== undefined) return known;
    const created = crypto.randomUUID();
    conversationIds.set(topic, created);
    return created;
  };
  // a private conversation goes to the Kernteam of a topic that takes them; a persisted list
  // from before conversations knows none, and the server's refusal then says why
  const offeredTopics = isPrivate
    ? (topics.data ?? []).filter((candidate) => candidate.allowsPrivateConversations === true)
    : (topics.data ?? []);
  const canPostPrivate = (topics.data ?? []).some(
    (candidate) => candidate.allowsPrivateConversations === true,
  );
  const topicId =
    offeredTopics.find((candidate) => candidate.id === chosenTopicId)?.id ?? offeredTopics[0]?.id;
  useSaveComposerDraft(
    composerDraft,
    {
      title,
      text,
      topicId: topicId ?? chosenTopicId,
      isPrivate,
      kind,
      hasPhotos: images.length > 0,
    },
    handedTitle,
  );
  const topic = topics.data?.find((candidate) => candidate.id === topicId);
  // asked once the typing pauses, and the last answer stays up while the next one loads, so the
  // posts already reported do not vanish and come back with every key
  const searchedTitle = useDebouncedValue(title, SUGGESTION_DEBOUNCE_MS);

  const suggestions = useQuery(
    trpc.forum.getForumPostSuggestionList.queryOptions(
      {
        title: searchedTitle,
        ...(location === undefined
          ? {}
          : { near: { longitude: location.longitude, latitude: location.latitude } }),
      },
      {
        enabled: searchedTitle.trim().length >= 3 || location !== undefined,
        placeholderData: keepPreviousData,
      },
    ),
  );
  const like = useToggleForumLike();
  const publishPost = usePublishForumPost();
  const openConversation = useMutation(trpc.forum.openForumConversation.mutationOptions());

  const addImage = (file: File | undefined): void => {
    if (file === undefined) return;
    // HEIC is converted on upload, see `usePublishForumPost`
    if (!isChatImageContentType(file.type) && !isHeicFile(file)) {
      setError(forumText.changeFailed[locale]);
      return;
    }
    setImages((previous) => [...previous, { file, preview: URL.createObjectURL(file) }]);
  };

  /**
   * A public post goes into its topic. A private one opens a conversation with the topic's
   * Kernteam first, a chat of its own, and is its one post, so only its members ever read it.
   */
  const publish = async (): Promise<void> => {
    setError(undefined);
    setIsBusy(true);
    try {
      if (topicId === undefined) return;
      const conversation = isPrivate
        ? await openConversation.mutateAsync({
            topicId,
            conversationId: conversationIdFor(topicId),
          })
        : undefined;
      const targetChatId = conversation?.chatId ?? topicId;
      const { id } = await publishPost({
        topicId: targetChatId,
        postId,
        kind,
        title: title.trim(),
        text: text.trim(),
        photos: images.map(({ file }) => file),
        ...(location === undefined ? {} : { location: toPostLocation(location) }),
      });
      composerDraft.clear();
      startTransition(() => {
        // whoever left meanwhile stays where they are, and hears of it there
        if (isShown()) router.replace(`/app/forum/${id}`);
        else toast.success(forumText.sent[locale], { description: title.trim() });
        onStartOver();
      });
    } catch (error_) {
      console.error('Failed to publish the forum post:', error_);
      const message = userErrorMessage(error_, locale, forumErrorTexts, forumText.changeFailed);
      setError(message);
      if (!isShown()) toast.error(message, { description: title.trim() });
    } finally {
      setIsBusy(false);
    }
  };

  // the picker opens at the spot already chosen, so "Ändern" moves the pin from there
  const mapPickHref = `/app/map?${new URLSearchParams({
    pickForum: '1',
    ...(topicId === undefined ? {} : { topic: topicId }),
    // back from the map, the composer is still on "Privat"
    ...(isPrivate ? { private: '1' } : {}),
    ...(location === undefined
      ? {}
      : { lng: location.longitude.toFixed(6), lat: location.latitude.toFixed(6) }),
  }).toString()}`;
  const canPublish = isOnline && title.trim() !== '' && !isBusy && topicId !== undefined;
  const matching = (suggestions.data ?? []).slice(0, 3);
  let publishHint = forumText.publishHint;
  if (!isOnline) publishHint = forumText.offlinePublish;
  else if (isPrivate) publishHint = forumText.privateHint;
  else if (topic?.isAdmin === true) publishHint = forumText.publishHintKernteam;
  else if (topic?.moderationRequired === true || settings.data?.moderationRequired === true) {
    publishHint = forumText.moderationHint;
  }

  return (
    <div className="bg-page min-h-app-content pb-10">
      <SubpageHeader
        title={forumText.newPost[locale]}
        locale={locale}
        fallbackHref={
          parameters.get('topic') === null
            ? '/app/forum'
            : `/app/forum?topic=${parameters.get('topic') ?? ''}`
        }
      />
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-3">
        {/* a choice only where a topic takes private conversations, and the way back to
            Öffentlich for a link that opened it on "Privat" where none does */}
        {(canPostPrivate || isPrivate) && (
          <div className="flex flex-col gap-1.5">
            <div className={segmentedTrackClassName}>
              {([false, true] as const).map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={isPrivate === value}
                  onClick={() => setIsPrivate(value)}
                  className={cn(
                    segmentClassName(isPrivate === value),
                    'flex-1 gap-1.5 text-[14px] font-semibold',
                  )}
                >
                  {value ? (
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Users className="h-4 w-4" aria-hidden="true" />
                  )}
                  {value ? forumText.private[locale] : forumText.public[locale]}
                </button>
              ))}
            </div>
            <p className="text-[13px] text-green-700">
              {isPrivate
                ? forumText.privateExplain[locale].replace('{topic}', topic?.name ?? '')
                : forumText.publicExplain[locale]}
            </p>
          </div>
        )}
        {isPrivate && topics.data !== undefined && offeredTopics.length === 0 && (
          <p className="bg-quiet rounded-xl px-3 py-2.5 text-[14px] text-green-900">
            {forumText.noPrivateTopic[locale]}
          </p>
        )}

        {!isPrivate && (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-semibold text-green-800">
              {forumText.kind[locale]}
            </legend>
            <div className={segmentedTrackClassName}>
              {FORUM_POST_KINDS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  onClick={() => setKind(value)}
                  className={cn(
                    segmentClassName(kind === value),
                    'flex-1 text-[14px] font-semibold',
                  )}
                >
                  {forumKindLabel[value][locale]}
                </button>
              ))}
            </div>
            <p className="text-[13px] text-green-700">{forumKindExplain[kind][locale]}</p>
          </fieldset>
        )}

        {offeredTopics.length > 1 && (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-semibold text-green-800">
              {forumText.topic[locale]}
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {offeredTopics.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  aria-pressed={candidate.id === topicId}
                  onClick={() => setChosenTopicId(candidate.id)}
                  className="focus-visible:focus-surface flex h-11 cursor-pointer items-center"
                >
                  <span
                    className={cn(
                      'rounded-md px-2.5 py-1.5 text-[13px] font-semibold',
                      candidate.id === topicId
                        ? 'bg-conveniat-green text-white'
                        : 'bg-chip text-green-800',
                    )}
                  >
                    {candidate.name}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="relative">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-green-800">
              {forumText.postTitle[locale]}
            </span>
            <input
              value={title}
              maxLength={FORUM_TITLE_MAX_LENGTH}
              placeholder={forumText.postTitlePlaceholder[locale]}
              onChange={(event) => setTitle(event.target.value)}
              className={textInputClassName}
            />
          </label>
          {restored !== undefined && (
            <DiscardDraft
              disabled={isBusy}
              onDiscard={() => {
                composerDraft.clear();
                onStartOver();
              }}
              locale={locale}
            />
          )}
        </div>

        {location !== undefined && (
          // the whole card changes the spot; the ✕ beside it, outside the link, removes it
          <div className="relative">
            <Link
              href={mapPickHref}
              onClick={composerDraft.carryToMap}
              className="border-line focus-visible:focus-surface hover:bg-quiet flex min-h-14 items-center gap-3 rounded-[14px] border bg-white py-2 pr-14 pl-3 transition-colors"
            >
              <MapPin className="text-conveniat-green h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-green-900">
                  {location.label ?? forumText.pickedSpot[locale]}
                </span>
                <span className="text-[12px] text-green-700">
                  {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                </span>
              </span>
              <span className="shrink-0 text-[13px] font-semibold text-green-800">
                {forumText.changeLocation[locale]}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setRemovedLocation(location);
                setLocation(undefined);
              }}
              aria-label={forumText.removeLocation[locale]}
              className="focus-visible:focus-surface hover:bg-quiet absolute top-1/2 right-1.5 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-green-700"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {location === undefined && removedLocation !== undefined && (
          <div className="bg-quiet flex min-h-11 items-center gap-2 rounded-xl py-1 pr-1 pl-3 text-[13px] text-green-800">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">
              {forumText.locationRemoved[locale]}
              {removedLocation.label === undefined ? '' : ` · ${removedLocation.label}`}
            </span>
            <button
              type="button"
              onClick={() => setLocation(removedLocation)}
              className="focus-visible:focus-surface hover:bg-chip h-11 shrink-0 cursor-pointer rounded-lg px-3 font-semibold text-green-900"
            >
              {forumText.undo[locale]}
            </button>
          </div>
        )}

        {matching.length > 0 && (
          <section className="bg-quiet flex flex-col gap-2 rounded-[14px] p-3">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-green-800">
              <Search className="h-4 w-4" aria-hidden="true" />
              {location === undefined
                ? forumText.alreadyReported[locale]
                : forumText.nearbyReported[locale]}
            </p>
            <ul className="flex flex-col gap-1.5">
              {matching.map((post) => (
                <li
                  key={post.id}
                  className="border-line flex items-center gap-2 rounded-xl border bg-white px-3 py-2"
                >
                  <Link
                    href={`/app/forum/${post.id}`}
                    className="focus-visible:focus-surface min-w-0 flex-1"
                  >
                    <span className="text-heading block truncate text-[14px] font-semibold">
                      {post.title}
                    </span>
                    <span className="text-[12px] text-green-700">
                      {forumStatusLabel[post.status][locale]} · {post.likeCount} 👍
                      {post.distanceMetres === undefined ? '' : ` · ${post.distanceMetres} m`}
                    </span>
                  </Link>
                  <button
                    type="button"
                    aria-pressed={post.likedByMe}
                    disabled={like.isPending}
                    onClick={() => like.mutate({ messageId: post.id, emoji: FORUM_LIKE_EMOJI })}
                    className={cn(
                      'focus-visible:focus-surface flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-3 text-[13px] font-bold',
                      post.likedByMe
                        ? 'bg-conveniat-green border-conveniat-green text-white'
                        : 'border-tint-line bg-tint text-conveniat-green',
                    )}
                  >
                    <ThumbsUp
                      className={cn('h-4 w-4', post.likedByMe && 'fill-current')}
                      aria-hidden="true"
                    />
                    {forumText.likeShort[locale]}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-green-800">
            {forumText.description[locale]}
          </span>
          <textarea
            value={text}
            rows={4}
            maxLength={FORUM_TEXT_MAX_LENGTH}
            placeholder={forumText.descriptionPlaceholder[locale]}
            onChange={(event) => setText(event.target.value)}
            className={textInputClassName}
          />
        </label>

        {images.length > 0 && (
          <ul className="grid grid-cols-4 gap-2">
            {images.map((image) => (
              <li key={image.preview} className="relative aspect-square overflow-hidden rounded-xl">
                {brokenPreviews.has(image.preview) ? (
                  <div className="bg-quiet flex h-full w-full items-center justify-center text-green-700">
                    <ImageIcon className="h-7 w-7" aria-hidden="true" />
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- a local preview blob
                  <img
                    src={image.preview}
                    alt=""
                    onError={() =>
                      setBrokenPreviews((previous) => new Set(previous).add(image.preview))
                    }
                    className="h-full w-full object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setImages((previous) => previous.filter((item) => item !== image))}
                  aria-label={forumText.removePhoto[locale]}
                  className="absolute top-1 right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/90 text-green-900"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex gap-2">
          <label
            className={cn(
              'border-line focus-within:ring-conveniat-green hover:bg-quiet flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border bg-white text-[14px] font-semibold text-green-900 focus-within:ring-2',
              images.length >= FORUM_POST_MAX_IMAGES && 'pointer-events-none opacity-50',
            )}
          >
            <Camera className="h-5 w-5" aria-hidden="true" />
            {forumText.photo[locale]}
            <input
              type="file"
              accept="image/*"
              aria-describedby="forum-photo-hint"
              className="sr-only"
              onChange={(event) => {
                addImage(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
          {location === undefined && (
            <Link
              href={mapPickHref}
              onClick={composerDraft.carryToMap}
              className="border-line focus-visible:focus-surface hover:bg-quiet flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-xl border bg-white text-[14px] font-semibold text-green-900"
            >
              <MapPin className="h-5 w-5" aria-hidden="true" />
              {forumText.addLocation[locale]}
            </Link>
          )}
        </div>
        {restored?.hasPhotos === true && images.length === 0 && (
          <p className="text-[13px] font-medium text-green-900">
            {forumText.draftPhotosLost[locale]}
          </p>
        )}
        {/* what the Zentrale needs to judge a problem without going there */}
        {images.length < 2 && (
          <p id="forum-photo-hint" className="-mt-2 text-[13px] text-green-700">
            {forumText.photoHint[locale]}
          </p>
        )}

        {error !== undefined && (
          <p
            role="alert"
            className="bg-danger-soft text-danger-text rounded-xl px-3 py-2 text-[13px] font-medium"
          >
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2 pt-2">
          <button
            type="button"
            disabled={!canPublish}
            onClick={() => void publish()}
            className="bg-conveniat-green focus-visible:focus-surface-filled flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl text-[15px] font-bold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isBusy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {isPrivate ? forumText.sendPrivately[locale] : forumText.publish[locale]}
          </button>
          <p className="text-center text-[12px] text-green-700">{publishHint[locale]}</p>
        </div>
      </div>
    </div>
  );
};
