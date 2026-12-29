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
import { useTRPC, type RouterOutputs } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { formatScheduleDay } from '@/utils/format-schedule-date-time';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import { Calendar, ChevronRight, HandHelping, MapPin } from 'lucide-react';
import type React from 'react';

import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

type MapAnnotations = RouterOutputs['map']['getMapAnnotations'];
type CampMapAnnotation =
  | MapAnnotations['campMapAnnotationPoints'][number]
  | MapAnnotations['campMapAnnotationPolygons'][number];

/** A link whose target is known: what its card says and where it leads. */
interface KnownTarget {
  link: AppLink;
  href: string;
  title: string;
  /** The lines under the title of a row. */
  lines: string[];
  /** The place itself, for the picture of the map. */
  place?: { annotation: CampMapAnnotation; coordinates: [number, number][] };
}

const icons: Record<AppLink['kind'], LucideIcon> = {
  place: MapPin,
  block: Calendar,
  shift: HandHelping,
};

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

/**
 * The targets of the links that this device knows, in the order of the links. What is on the
 * device answers at once, online and offline. A block and a shift are then asked for again when
 * they are older than the programme allows, so that a moved time does not show as it was.
 */
const useKnownTargets = (links: AppLink[], locale: Locale): KnownTarget[] => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const has = (kind: AppLink['kind']): boolean => links.some((link) => link.kind === kind);
  const shiftIds = links
    .filter(({ kind, id }) => kind === 'shift' && objectIdRegex.test(id))
    .map(({ id }) => id);

  // A chat is no reason to refresh the places: the Karte does that, and the card leads there.
  const { data: places } = useQuery(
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
  const { data: blocks } = useQuery(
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

  // the persisted query cache may hold anything an older version stored under these keys
  const annotations: CampMapAnnotation[] = [
    ...(Array.isArray(places?.campMapAnnotationPoints) ? places.campMapAnnotationPoints : []),
    ...(Array.isArray(places?.campMapAnnotationPolygons) ? places.campMapAnnotationPolygons : []),
  ];

  return links.flatMap((link): KnownTarget[] => {
    const { kind, id } = link;
    if (kind === 'place') {
      const annotation = annotations.find((entry) => entry.id === id);
      if (annotation === undefined) return [];
      const coordinates = coordinatesOf(annotation);
      if (coordinates.length === 0) return [];
      return [
        {
          link,
          href: `/app/map?locationId=${id}`,
          title: annotation.title,
          lines: [openOnMapText[locale]],
          place: { annotation, coordinates },
        },
      ];
    }
    if (kind === 'block') {
      const block = Array.isArray(blocks) ? blocks.find((entry) => entry.id === id) : undefined;
      if (block === undefined) return [];
      return [
        {
          link,
          href: `/app/schedule?id=${id}`,
          title: block.title,
          lines: [formatSlot(block.timeslot, locale), placeNameOf(block.location)].filter((line) =>
            isLine(line),
          ),
        },
      ];
    }
    const shift = shifts[shiftIds.indexOf(id)]?.data;
    if (shift === undefined || shift === null) return [];
    const meetingPoint = isLine(shift.meetingPoint)
      ? shift.meetingPoint
      : placeNameOf(shift.location);
    return [
      {
        link,
        href: `/app/helper-portal?id=${id}`,
        title: shift.title,
        lines: [formatSlot(shift.timeslot, locale), meetingPoint].filter((line) => isLine(line)),
      },
    ];
  });
};

const TargetRow: React.FC<{ target: KnownTarget }> = ({ target: { link, href, title, lines } }) => (
  <ListRow href={href} draggable={false} className="px-3">
    <IconTile icon={icons[link.kind]} />
    <span className="min-w-0 flex-1">
      <span className="font-heading text-heading block text-[15px] leading-5 font-bold">
        {title}
      </span>
      {lines.map((line) => (
        <span key={line} className="block text-[13px] leading-[18px] text-green-700 tabular-nums">
          {line}
        </span>
      ))}
    </span>
    <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
  </ListRow>
);

/** One place as a picture of the map; anything else as the rows of one card. */
const TargetCards: React.FC<{ targets: KnownTarget[]; locale: Locale }> = ({ targets, locale }) => {
  const [first] = targets;
  if (targets.length === 1 && first?.place !== undefined) {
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
        <TargetRow key={appLinkKey(target.link)} target={target} />
      ))}
    </Card>
  );
};

interface AppLinkContentProperties {
  text: string;
  locale: Locale;
  /** Draws the text, which is without the addresses that the cards below it show. */
  renderText: (text: string, hasCards: boolean) => React.ReactNode;
  /** The box of the cards, like how far they reach into the padding around the text. */
  cardsClassName?: string;
}

const LinkedText: React.FC<AppLinkContentProperties & { links: AppLink[] }> = ({
  text,
  links,
  locale,
  renderText,
  cardsClassName,
}) => {
  const targets = useKnownTargets(links, locale);
  if (targets.length === 0) return <>{renderText(text, false)}</>;

  const remainingText = replaceAppLinks(
    text,
    new Map(targets.map(({ link, title }) => [appLinkKey(link), title])),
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
 * A text with a card below it for the places, programme blocks and shifts it links to. A target
 * that is not known, because it was deleted or is not loaded, stays the link it is.
 */
export const AppLinkContent: React.FC<AppLinkContentProperties> = (properties) => {
  const { text, renderText } = properties;
  const links = extractAppLinks(text);
  if (links.length === 0) return <>{renderText(text, false)}</>;
  return (
    // a card that fails leaves the text readable
    <SafeErrorBoundary fallback={<>{renderText(text, false)}</>}>
      <LinkedText {...properties} links={links} />
    </SafeErrorBoundary>
  );
};
