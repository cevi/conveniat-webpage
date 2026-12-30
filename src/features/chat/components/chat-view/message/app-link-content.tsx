'use client';

import { SafeErrorBoundary } from '@/components/error-boundary/safe-error-boundary';
import { MapPreviewCard, openOnMapText } from '@/components/map/map-preview-card';
import { CancelledPill } from '@/components/ui/cancelled-pill';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { ListRow } from '@/components/ui/list-row';
import {
  appLinkKey,
  extractAppLinks,
  nameAppLinks,
  replaceAppLinks,
  type AppLink,
} from '@/features/chat/components/chat-view/message/utils/app-links';
import type { MessageTarget } from '@/features/chat/components/chat-view/message/utils/extract-message-targets';
import { ForumStatePills } from '@/features/chat/components/forum/forum-post-row';
import { useMapPlaces } from '@/hooks/use-map-places';
import { forumPostPath, type ForumPostSummary } from '@/lib/forum-shared';
import { useTRPC, type RouterOutputs } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { isCancelled } from '@/utils/cancelled-entry';
import { formatScheduleDay } from '@/utils/format-schedule-date-time';
import { cn } from '@/utils/tailwindcss-override';
import { errorReasonOf } from '@/utils/user-error-message';
import type { LucideIcon } from 'lucide-react';
import {
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  HandHelping,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import type React from 'react';

import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

type MapAnnotations = RouterOutputs['map']['getMapAnnotations'];
type CampMapAnnotation =
  | MapAnnotations['campMapAnnotationPoints'][number]
  | MapAnnotations['campMapAnnotationPolygons'][number];

type TargetKind = MessageTarget['kind'] | 'forumPost';

interface MapPlace {
  id?: string | undefined;
  title: string;
  /** One for a marker, several for the outline of an area. */
  coordinates: [number, number][];
  quartier?: CampMapAnnotation['quartier'];
}

/** A target whose card can be drawn: what the card says and where it leads. */
interface KnownTarget {
  key: string;
  kind: TargetKind;
  /** Missing once the target was deleted. */
  href?: string;
  title: string;
  /** The lines under the title of a row. */
  lines: string[];
  /** The place itself, or where a block or a shift takes place, for the picture of the map. */
  place?: MapPlace | undefined;
  /** Its time or place is not what it was when the announcement was sent. */
  hasChanged?: boolean;
  /** It was cancelled, and still has its page. */
  isOff?: boolean;
  /** The forum post, for where it stands. */
  forumPost?: ForumPostSummary;
}

const icons: Record<TargetKind, LucideIcon> = {
  place: MapPin,
  page: FileText,
  block: Calendar,
  shift: HandHelping,
  forumPost: MessageCircle,
};

const changedText: StaticTranslationString = {
  de: 'Seither geändert',
  en: 'Changed since',
  fr: 'Modifié depuis',
};

const pageText: StaticTranslationString = {
  de: 'Auf der Website',
  en: 'On the website',
  fr: 'Sur le site',
};

const forumPostText: StaticTranslationString = {
  de: 'Beitrag im Forum',
  en: 'Post in the forum',
  fr: 'Publication du forum',
};

const openForumPostText: StaticTranslationString = {
  de: 'Im Forum öffnen',
  en: 'Open in the forum',
  fr: 'Ouvrir dans le forum',
};

const goneForumPostText: StaticTranslationString = {
  de: 'Er wurde gelöscht, oder du siehst ihn nicht.',
  en: 'It was deleted, or you cannot see it.',
  fr: 'Elle a été supprimée, ou tu ne peux pas la voir.',
};

const goneTexts: Record<AppLink['kind'], StaticTranslationString> = {
  place: {
    de: 'Diesen Ort gibt es nicht mehr.',
    en: 'This place no longer exists.',
    fr: 'Ce lieu n’existe plus.',
  },
  block: {
    de: 'Diesen Programmblock gibt es nicht mehr.',
    en: 'This programme block no longer exists.',
    fr: 'Ce bloc du programme n’existe plus.',
  },
  shift: {
    de: 'Diesen Schichteinsatz gibt es nicht mehr.',
    en: 'This helper shift no longer exists.',
    fr: 'Ce service de helpers n’existe plus.',
  },
};

/**
 * How long after an announcement a list may still lack a target created just before it: a
 * change in the admin panel reaches every phone within five minutes. Only a copy fetched later
 * than that proves that the target was deleted.
 */
const PROPAGATION_TIME = 5 * 60 * 1000;

const isCoordinate = (value: unknown): value is [number, number] =>
  Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number';

/** A marker's one coordinate or an area's outline; empty when an editor has not placed it yet. */
const coordinatesOf = (annotation: {
  geometry?: { coordinates?: unknown };
}): [number, number][] => {
  const coordinates = annotation.geometry?.coordinates;
  if (isCoordinate(coordinates)) return [coordinates];
  return Array.isArray(coordinates) ? coordinates.filter((entry) => isCoordinate(entry)) : [];
};

/** "Di, 27. Juli · 14:15–15:45" */
const formatSlot = (timeslot: { date: string; time: string }, locale: Locale): string =>
  `${formatScheduleDay(locale, timeslot.date)} · ${timeslot.time.replace(' - ', '–')}`;

/**
 * The place of a block or a shift as Payload stores it, without coordinates when an editor has
 * not placed it yet. It is only an id while unpopulated and `null` once it is deleted.
 */
const placeOf = (location: unknown): MapPlace | undefined => {
  if (typeof location !== 'object' || location === null || !('title' in location)) return undefined;
  const { id, title, annotationType, geometry, polygonCoordinates } = location as {
    id?: string;
    title: unknown;
    annotationType?: unknown;
    geometry?: unknown;
    polygonCoordinates?: unknown;
  };
  const corners: unknown[] = Array.isArray(polygonCoordinates) ? polygonCoordinates : [];
  const outline = corners.map((corner) => {
    const { longitude, latitude } = (corner ?? {}) as { longitude?: unknown; latitude?: unknown };
    return [longitude, latitude];
  });
  return {
    id,
    title: String(title),
    // an area carries the default point of the collection beside its outline
    coordinates:
      annotationType !== 'polygon' && isCoordinate(geometry)
        ? [geometry]
        : outline.filter((entry) => isCoordinate(entry)),
  };
};

const isLine = (line: string | undefined): line is string => line !== undefined && line !== '';

const objectIdRegex = /^[\da-f]{24}$/i;

const hrefOf = ({ kind, id }: AppLink): string => {
  if (kind === 'place') return `/app/map?locationId=${id}`;
  return kind === 'block' ? `/app/schedule?id=${id}` : `/app/helper-portal?id=${id}`;
};

/** What the device knows about a target: the document, and when it was asked for last. */
interface LiveTarget {
  target: KnownTarget | undefined;
  /** When and where, to compare with the copy in the announcement. */
  facts?: { date: string; time: string; placeId: string | undefined };
  isMissing: boolean;
  updatedAt: number;
}

/**
 * Looks targets up in what is on the device, which answers at once, online and offline. A block
 * and a shift are then asked for again when they are older than the programme allows, so that a
 * moved time does not show as it was.
 */
const useLiveTargets = (links: AppLink[], locale: Locale): ((link: AppLink) => LiveTarget) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const has = (kind: AppLink['kind']): boolean => links.some((link) => link.kind === kind);
  const shiftIds = links
    .filter(({ kind, id }) => kind === 'shift' && objectIdRegex.test(id))
    .map(({ id }) => id);

  const places = useMapPlaces(locale, { enabled: has('place') });
  const blocks = useQuery(
    // asks again every two minutes like the programme does, see `makeQueryClient`: the first
    // answer after an edit may still be the old one, and a card must not keep the old time
    trpc.schedule.getScheduleEntries.queryOptions(undefined, { enabled: has('block') }),
  );
  // asked for one by one: the list leaves out a full shift
  const shifts = useQueries({
    queries: shiftIds.map((id) =>
      trpc.schedule.getHelperShift.queryOptions(
        { id },
        {
          placeholderData: () => {
            const list = queryClient.getQueryData(trpc.schedule.getHelperShifts.queryKey());
            return Array.isArray(list) ? list.find((shift) => shift.id === id) : undefined;
          },
        },
      ),
    ),
  });

  return (link) => {
    const { kind, id } = link;
    const base = { key: appLinkKey(link), kind, href: hrefOf(link) };

    if (kind === 'place') {
      // the persisted query cache may hold anything an older version stored under these keys
      const { campMapAnnotationPoints: points, campMapAnnotationPolygons: areas } =
        places.data ?? {};
      const annotations: CampMapAnnotation[] = [
        ...(Array.isArray(points) ? points : []),
        ...(Array.isArray(areas) ? areas : []),
      ];
      const annotation = annotations.find((entry) => entry.id === id);
      const coordinates = annotation === undefined ? [] : coordinatesOf(annotation);
      return {
        target:
          annotation === undefined || coordinates.length === 0
            ? undefined
            : {
                ...base,
                title: annotation.title,
                lines: [openOnMapText[locale]],
                place: { id, title: annotation.title, coordinates, quartier: annotation.quartier },
              },
        isMissing: annotation === undefined && annotations.length > 0,
        updatedAt: places.dataUpdatedAt,
      };
    }

    const shift = shifts[shiftIds.indexOf(id)];
    const { data, dataUpdatedAt } =
      kind === 'block'
        ? {
            data: Array.isArray(blocks.data)
              ? (blocks.data.find((entry) => entry.id === id) ?? null)
              : undefined,
            dataUpdatedAt: blocks.dataUpdatedAt,
          }
        : { data: shift?.data, dataUpdatedAt: shift?.dataUpdatedAt ?? 0 };
    if (data === undefined || data === null) {
      return { target: undefined, isMissing: data === null, updatedAt: dataUpdatedAt };
    }
    const { date, time } = data.timeslot;
    const meetingPoint = 'meetingPoint' in data ? data.meetingPoint : undefined;
    const place = placeOf(data.location);
    const placeName = isLine(meetingPoint) ? meetingPoint : place?.title;
    return {
      target: {
        ...base,
        title: data.title,
        lines: [formatSlot({ date, time }, locale), placeName].filter((line) => isLine(line)),
        place,
        isOff: isCancelled(data),
      },
      facts: {
        date,
        time,
        placeId: typeof data.location === 'object' ? data.location?.id : data.location,
      },
      isMissing: false,
      updatedAt: dataUpdatedAt,
    };
  };
};

/** The card of a target from the copy in the announcement, for a phone that knows no more. */
const fromAnnouncement = (stored: MessageTarget, locale: Locale): KnownTarget => {
  const { kind, id, title, date, time, place, path } = stored;
  const base = { key: appLinkKey(stored), kind, title };
  if (kind === 'page') return { ...base, href: path ?? '/', lines: [pageText[locale]] };
  if (kind === 'place') {
    return { ...base, href: hrefOf({ kind, id }), lines: [openOnMapText[locale]] };
  }
  const slot = date === undefined || time === undefined ? '' : formatSlot({ date, time }, locale);
  return {
    ...base,
    href: hrefOf({ kind, id }),
    lines: [slot, place].filter((line) => isLine(line)),
  };
};

/**
 * The cards of a message: first what its text links to, then what the announcement points to. A
 * link to something the device does not know gets no card. A target of an announcement always
 * has one, because the announcement carries a copy of it.
 */
const useKnownTargets = (
  links: AppLink[],
  stored: MessageTarget[],
  sentAt: Date | undefined,
  locale: Locale,
): KnownTarget[] => {
  const asLinks = stored.flatMap(({ kind, id }) => (kind === 'page' ? [] : [{ kind, id }]));
  const lookUp = useLiveTargets(
    [...new Map([...links, ...asLinks].map((link) => [appLinkKey(link), link])).values()],
    locale,
  );

  const targets = stored.map((entry): KnownTarget => {
    const copy = fromAnnouncement(entry, locale);
    if (entry.kind === 'page') return copy;
    const { target, facts, isMissing, updatedAt } = lookUp({ kind: entry.kind, id: entry.id });
    if (target !== undefined) {
      const hasChanged =
        facts !== undefined &&
        (facts.date !== entry.date || facts.time !== entry.time || facts.placeId !== entry.placeId);
      return { ...target, hasChanged };
    }
    if (isMissing && updatedAt > (sentAt?.getTime() ?? Infinity) + PROPAGATION_TIME) {
      return {
        key: copy.key,
        kind: copy.kind,
        title: copy.title,
        lines: [goneTexts[entry.kind][locale]],
      };
    }
    return copy;
  });
  const linked = links.flatMap((link) => lookUp(link).target ?? []);
  // the entry of the announcement wins, which can also tell a change
  return [...new Map([...linked, ...targets].map((target) => [target.key, target])).values()];
};

/**
 * The card of the forum post an announcement points to, from the forum itself: who may not see
 * the post gets a card without its title, and so does everybody once it is deleted. The query is
 * the one of the post's own page, which then opens at once, offline as well.
 */
const useForumPostTarget = (postId: string | undefined, locale: Locale): KnownTarget[] => {
  const trpc = useTRPC();
  const { data: post, error } = useQuery(
    trpc.forum.getForumPost.queryOptions(
      { postId: postId ?? '' },
      {
        enabled: postId !== undefined,
        retry: (failureCount, reason) =>
          errorReasonOf(reason)?.reason !== 'postGone' && failureCount < 3,
      },
    ),
  );
  if (postId === undefined) return [];

  const base = { key: `forumPost/${postId}`, kind: 'forumPost' as const };
  // whether the phone still holds a copy does not count once the forum says that it is gone
  if (errorReasonOf(error)?.reason === 'postGone' || post?.removal?.kind === 'DELETED') {
    return [{ ...base, title: forumPostText[locale], lines: [goneForumPostText[locale]] }];
  }
  const href = forumPostPath(postId);
  if (post === undefined) {
    return [{ ...base, href, title: forumPostText[locale], lines: [openForumPostText[locale]] }];
  }
  return [
    { ...base, href, title: post.title, lines: [`Forum · ${post.topicName}`], forumPost: post },
  ];
};

const TargetDetails: React.FC<{ target: KnownTarget; locale: Locale }> = ({
  target: { kind, href, title, lines, hasChanged, isOff, forumPost },
  locale,
}) => {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <IconTile icon={icons[kind]} className={cn(href === undefined && 'bg-chip text-green-700')} />
      <span className="min-w-0 flex-1">
        <span className="font-heading text-heading block text-[15px] leading-5 font-bold">
          {title}
        </span>
        {lines.map((line) => (
          <span key={line} className="block text-[13px] leading-[18px] text-green-700 tabular-nums">
            {line}
          </span>
        ))}
        {isOff === true && <CancelledPill locale={locale} className="mt-1" />}
        {hasChanged === true && (
          <span className="border-tint-line bg-tint mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] leading-4 font-semibold text-green-900">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {changedText[locale]}
          </span>
        )}
        {forumPost !== undefined && (
          <span className="mt-1 flex flex-wrap gap-1 empty:hidden">
            <ForumStatePills post={forumPost} locale={locale} compact />
          </span>
        )}
      </span>
    </span>
  );
};

const TargetRow: React.FC<{ target: KnownTarget; locale: Locale }> = ({ target, locale }) => {
  const content = <TargetDetails target={target} locale={locale} />;
  if (target.href === undefined) {
    return <div className="bg-quiet flex min-h-14 items-center px-3.5 py-2.5">{content}</div>;
  }
  return (
    <ListRow href={target.href} draggable={false} className="px-3.5">
      {content}
      <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
    </ListRow>
  );
};

/** One target with a picture of the map where its place is known; several as rows of one card. */
const TargetCards: React.FC<{
  targets: KnownTarget[];
  locale: Locale;
  className?: string | undefined;
}> = ({ targets, locale, className }) => {
  const [first] = targets;
  const rows = (
    <Card divided {...(className === undefined ? {} : { className })}>
      {targets.map((target) => (
        <TargetRow key={target.key} target={target} locale={locale} />
      ))}
    </Card>
  );
  if (targets.length !== 1 || first?.place === undefined || first.href === undefined) return rows;

  const { id: placeId, title, coordinates, quartier } = first.place;
  if (coordinates.length === 0) return rows;
  const isPlace = first.kind === 'place';
  return (
    <MapPreviewCard
      title={title}
      placeId={placeId}
      pinLabel={title}
      href={first.href}
      coordinates={coordinates}
      quartier={quartier}
      locale={locale}
      // a block and a shift say all they have to without the map
      unavailableFallback={isPlace ? undefined : rows}
      className={className}
    >
      {isPlace ? undefined : <TargetDetails target={first} locale={locale} />}
    </MapPreviewCard>
  );
};

interface AppLinkContentProperties {
  text: string;
  /** What an announcement points to besides the links in its text. */
  targets?: MessageTarget[];
  /** The forum post an announcement points to. */
  forumPostId?: string | undefined;
  /** When the announcement was sent. */
  sentAt?: Date;
  locale: Locale;
  /**
   * Lays out the text and the cards. The text is without the addresses that the cards show, so it
   * may be empty. `renderCards` is missing when there are none; it takes the look of the card.
   */
  children: (
    text: string,
    renderCards?: (cardClassName?: string) => React.ReactNode,
  ) => React.ReactNode;
}

const LinkedText: React.FC<AppLinkContentProperties & { links: AppLink[] }> = ({
  text,
  links,
  targets: stored = [],
  forumPostId,
  sentAt,
  locale,
  children,
}) => {
  const targets = [
    ...useKnownTargets(links, stored, sentAt, locale),
    ...useForumPostTarget(forumPostId, locale),
  ];
  if (targets.length === 0) return <>{children(text)}</>;

  const remainingText = replaceAppLinks(
    text,
    new Map(targets.map(({ key, title }) => [key, title])),
  );
  return (
    <>
      {children(remainingText, (cardClassName) => (
        // the message around it would otherwise toggle its time
        <div onClick={(event) => event.stopPropagation()}>
          <TargetCards targets={targets} locale={locale} className={cardClassName} />
        </div>
      ))}
    </>
  );
};

/**
 * A text with a card for the places, programme blocks and shifts it links to, and
 * for what an announcement points to. A link whose target is not known, because it was deleted or
 * is not loaded, stays the link it is.
 */
export const AppLinkContent: React.FC<AppLinkContentProperties> = (properties) => {
  const { text, targets = [], forumPostId, children } = properties;
  const links = extractAppLinks(text);
  if (links.length === 0 && targets.length === 0 && forumPostId === undefined)
    return <>{children(text)}</>;
  return (
    // a card that fails leaves the text readable
    <SafeErrorBoundary fallback={<>{children(text)}</>}>
      <LinkedText {...properties} links={links} />
    </SafeErrorBoundary>
  );
};

interface AppLinkNamesProperties {
  text: string;
  locale: Locale;
  /**
   * Draws the text. `target` is there when the text is one link and nothing else: its icon, and
   * for a block or a shift when it takes place.
   */
  children: (
    text: string,
    target?: { icon: LucideIcon; slot: string | undefined },
  ) => React.ReactNode;
}

const NamedText: React.FC<AppLinkNamesProperties & { links: AppLink[] }> = ({
  text,
  links,
  locale,
  children,
}) => {
  const targets = useKnownTargets(links, [], undefined, locale);
  const namedText = nameAppLinks(text, new Map(targets.map(({ key, title }) => [key, title])));
  const [first] = targets;
  if (first?.title !== namedText.trim()) return <>{children(namedText)}</>;
  const slot = first.kind === 'place' ? undefined : first.lines[0];
  return <>{children(namedText, { icon: icons[first.kind], slot })}</>;
};

/**
 * A short text, like a quote, with the names of the places, programme blocks and shifts it links
 * to. A link whose target is not known stays the address it is.
 */
export const AppLinkNames: React.FC<AppLinkNamesProperties> = (properties) => {
  const { text, children } = properties;
  const links = extractAppLinks(text);
  if (links.length === 0) return <>{children(text)}</>;
  return (
    <SafeErrorBoundary fallback={<>{children(text)}</>}>
      <NamedText {...properties} links={links} />
    </SafeErrorBoundary>
  );
};
