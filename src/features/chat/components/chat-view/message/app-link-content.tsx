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

interface MapPlace {
  title: string;
  /** One for a marker, several for the outline of an area. */
  coordinates: [number, number][];
  quartier?: CampMapAnnotation['quartier'];
}

/** A link whose target is known: what its card says and where it leads. */
interface KnownTarget {
  link: AppLink;
  href: string;
  title: string;
  /** The lines under the title of a row. */
  lines: string[];
  /** The place itself, or where a block or a shift takes place, for the picture of the map. */
  place?: MapPlace | undefined;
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

/**
 * The place of a block or a shift as Payload stores it, without coordinates when an editor has
 * not placed it yet. It is only an id while unpopulated and `null` once it is deleted.
 */
const placeOf = (location: unknown): MapPlace | undefined => {
  if (typeof location !== 'object' || location === null || !('title' in location)) return undefined;
  const { title, geometry, polygonCoordinates } = location as {
    title: unknown;
    geometry?: unknown;
    polygonCoordinates?: unknown;
  };
  const corners: unknown[] = Array.isArray(polygonCoordinates) ? polygonCoordinates : [];
  const outline = corners.map((corner) => {
    const { longitude, latitude } = (corner ?? {}) as { longitude?: unknown; latitude?: unknown };
    return [longitude, latitude];
  });
  return {
    title: String(title),
    coordinates: isCoordinate(geometry)
      ? [geometry]
      : outline.filter((entry) => isCoordinate(entry)),
  };
};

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
          place: { title: annotation.title, coordinates, quartier: annotation.quartier },
        },
      ];
    }
    if (kind === 'block') {
      const block = Array.isArray(blocks) ? blocks.find((entry) => entry.id === id) : undefined;
      if (block === undefined) return [];
      const place = placeOf(block.location);
      return [
        {
          link,
          href: `/app/schedule?id=${id}`,
          title: block.title,
          lines: [formatSlot(block.timeslot, locale), place?.title].filter((line) => isLine(line)),
          place,
        },
      ];
    }
    const shift = shifts[shiftIds.indexOf(id)]?.data;
    if (shift === undefined || shift === null) return [];
    const place = placeOf(shift.location);
    const meetingPoint = isLine(shift.meetingPoint) ? shift.meetingPoint : place?.title;
    return [
      {
        link,
        href: `/app/helper-portal?id=${id}`,
        title: shift.title,
        lines: [formatSlot(shift.timeslot, locale), meetingPoint].filter((line) => isLine(line)),
        place,
      },
    ];
  });
};

const TargetDetails: React.FC<{ target: KnownTarget }> = ({ target: { link, title, lines } }) => (
  <span className="flex min-w-0 flex-1 items-center gap-3">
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
  </span>
);

const TargetRow: React.FC<{ target: KnownTarget }> = ({ target }) => (
  <ListRow href={target.href} draggable={false} className="px-3">
    <TargetDetails target={target} />
    <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
  </ListRow>
);

/** One target with a picture of the map where its place is known; several as rows of one card. */
const TargetCards: React.FC<{ targets: KnownTarget[]; locale: Locale }> = ({ targets, locale }) => {
  const [first] = targets;
  const rows = (
    <Card divided>
      {targets.map((target) => (
        <TargetRow key={appLinkKey(target.link)} target={target} />
      ))}
    </Card>
  );
  if (targets.length !== 1 || first?.place === undefined) return rows;

  const { title, coordinates, quartier } = first.place;
  if (coordinates.length === 0) return rows;
  const isPlace = first.link.kind === 'place';
  return (
    <MapPreviewCard
      title={title}
      pinLabel={title}
      href={first.href}
      coordinates={coordinates}
      quartier={quartier}
      locale={locale}
      // a block and a shift say all they have to without the map
      unavailableFallback={isPlace ? undefined : rows}
    >
      {isPlace ? undefined : <TargetDetails target={first} />}
    </MapPreviewCard>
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
