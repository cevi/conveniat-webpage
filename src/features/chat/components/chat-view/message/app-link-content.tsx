'use client';

import { SafeErrorBoundary } from '@/components/error-boundary/safe-error-boundary';
import { MapPreviewCard, openOnMapText } from '@/components/map/map-preview-card';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { ListRow } from '@/components/ui/list-row';
import {
  appLinkKey,
  extractAppLinks,
  replaceAppLinks,
  type AppLink,
} from '@/features/chat/components/chat-view/message/utils/app-links';
import type { MessageTarget } from '@/features/chat/components/chat-view/message/utils/extract-message-targets';
import { useTRPC, type RouterOutputs } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { formatScheduleDay } from '@/utils/format-schedule-date-time';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import { Calendar, ChevronRight, Clock, FileText, HandHelping, MapPin } from 'lucide-react';
import type React from 'react';

import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

type MapAnnotations = RouterOutputs['map']['getMapAnnotations'];
type CampMapAnnotation =
  | MapAnnotations['campMapAnnotationPoints'][number]
  | MapAnnotations['campMapAnnotationPolygons'][number];

type TargetKind = MessageTarget['kind'];

/** A target whose card can be drawn: what the card says and where it leads. */
interface KnownTarget {
  key: string;
  kind: TargetKind;
  /** Missing once the target was deleted. */
  href?: string;
  title: string;
  /** The lines under the title of a row. */
  lines: string[];
  /** The place itself, for the picture of the map. */
  place?: { annotation: CampMapAnnotation; coordinates: [number, number][] };
  /** Its time or place is not what it was when the announcement was sent. */
  hasChanged?: boolean;
}

const icons: Record<TargetKind, LucideIcon> = {
  place: MapPin,
  page: FileText,
  block: Calendar,
  shift: HandHelping,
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

/** The name of a place, which is only an id while unpopulated and `null` once it is deleted. */
const placeNameOf = (location: unknown): string | undefined =>
  typeof location === 'object' && location !== null && 'title' in location
    ? String(location.title)
    : undefined;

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

  // A chat is no reason to refresh the places: the Karte does that, and the card leads there.
  const places = useQuery(
    trpc.map.getMapAnnotations.queryOptions(
      { locale },
      {
        enabled: has('place'),
        staleTime: Infinity,
        refetchInterval: false,
        refetchOnWindowFocus: false,
      },
    ),
  );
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
                place: { annotation, coordinates },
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
    const place = isLine(meetingPoint) ? meetingPoint : placeNameOf(data.location);
    return {
      target: {
        ...base,
        title: data.title,
        lines: [formatSlot({ date, time }, locale), place].filter((line) => isLine(line)),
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

const TargetRow: React.FC<{ target: KnownTarget; locale: Locale }> = ({
  target: { kind, href, title, lines, hasChanged },
  locale,
}) => {
  const content = (
    <>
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
        {hasChanged === true && (
          <span className="border-tint-line bg-tint mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] leading-4 font-semibold text-green-900">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {changedText[locale]}
          </span>
        )}
      </span>
    </>
  );
  if (href === undefined) {
    return <div className="bg-quiet flex min-h-14 items-center gap-3 px-3 py-2.5">{content}</div>;
  }
  return (
    <ListRow href={href} draggable={false} className="px-3">
      {content}
      <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
    </ListRow>
  );
};

/** One place as a picture of the map; anything else as the rows of one card. */
const TargetCards: React.FC<{ targets: KnownTarget[]; locale: Locale }> = ({ targets, locale }) => {
  const [first] = targets;
  if (targets.length === 1 && first?.place !== undefined && first.href !== undefined) {
    const { annotation, coordinates } = first.place;
    return (
      <MapPreviewCard
        title={annotation.title}
        pinLabel={annotation.title}
        href={first.href}
        coordinates={coordinates}
        quartier={annotation.quartier}
        locale={locale}
      />
    );
  }
  return (
    <Card divided>
      {targets.map((target) => (
        <TargetRow key={target.key} target={target} locale={locale} />
      ))}
    </Card>
  );
};

interface AppLinkContentProperties {
  text: string;
  /** What an announcement points to besides the links in its text. */
  targets?: MessageTarget[];
  /** When the announcement was sent. */
  sentAt?: Date;
  locale: Locale;
  /** Draws the text, which is without the addresses that the cards below it show. */
  renderText: (text: string, hasCards: boolean) => React.ReactNode;
  /** The box of the cards, like how far they reach into the padding around the text. */
  cardsClassName?: string;
}

const LinkedText: React.FC<AppLinkContentProperties & { links: AppLink[] }> = ({
  text,
  links,
  targets: stored = [],
  sentAt,
  locale,
  renderText,
  cardsClassName,
}) => {
  const targets = useKnownTargets(links, stored, sentAt, locale);
  if (targets.length === 0) return <>{renderText(text, false)}</>;

  const remainingText = replaceAppLinks(
    text,
    new Map(targets.map(({ key, title }) => [key, title])),
  );
  return (
    <>
      {remainingText !== '' && renderText(remainingText, true)}
      <div
        className={cn(remainingText !== '' && 'mt-2', cardsClassName)}
        // the bubble would otherwise toggle its time
        onClick={(event) => event.stopPropagation()}
      >
        <TargetCards targets={targets} locale={locale} />
      </div>
    </>
  );
};

/**
 * A text with a card below it for the places, programme blocks and shifts it links to, and
 * for what an announcement points to. A link whose target is not known, because it was deleted or
 * is not loaded, stays the link it is.
 */
export const AppLinkContent: React.FC<AppLinkContentProperties> = (properties) => {
  const { text, targets = [], renderText } = properties;
  const links = extractAppLinks(text);
  if (links.length === 0 && targets.length === 0) return <>{renderText(text, false)}</>;
  return (
    // a card that fails leaves the text readable
    <SafeErrorBoundary fallback={<>{renderText(text, false)}</>}>
      <LinkedText {...properties} links={links} />
    </SafeErrorBoundary>
  );
};
