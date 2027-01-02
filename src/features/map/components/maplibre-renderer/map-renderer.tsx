'use client';
import { MapUnavailableFallback } from '@/components/map/map-unavailable-fallback';
import { SetOfflineDataAge } from '@/components/offline-banner';
import { CeviLogo } from '@/components/svg-logos/cevi-logo';
import type { ForumSpot } from '@/features/map/components/forum/forum-map-overlays';
import { ForumMapOverlays } from '@/features/map/components/forum/forum-map-overlays';
import { ForumReportsChip } from '@/features/map/components/forum/forum-reports-chip';
import { LinkedPosition } from '@/features/map/components/linked-position';
import { AnnotationDetailsDrawer } from '@/features/map/components/map-annotations/annotation-details-drawer';
import { MapOfflineBoundsNotice } from '@/features/map/components/map-offline-bounds-notice';
import { MapSearchRow } from '@/features/map/components/map-search-row';
import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { MaplibreMap } from '@/features/map/components/maplibre-renderer/maplibre-map';
import { clearPositionFromUrl, useLinkedPosition } from '@/features/map/hooks/use-linked-position';
import { useMapFilter } from '@/features/map/hooks/use-map-filter';
import { useMapInitialization } from '@/features/map/hooks/use-map-initialization';
import { useMapSearchTerm } from '@/features/map/hooks/use-map-search-term';
import { useMapUrlSync } from '@/features/map/hooks/use-map-url-sync';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  CeviLogoMarker,
  InitialMapPose,
  MapControlOptions,
} from '@/features/map/types/types';
import type { MapFilterId, MapPlace } from '@/features/map/utils/map-filters';
import {
  matchesFilter,
  matchesSearch,
  placeNameOf,
  rankPlaces,
} from '@/features/map/utils/map-filters';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useStar } from '@/hooks/use-star';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { reactToDomElement } from '@/utils/react-to-dom-element';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useSearchParams } from 'next/navigation';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useQuery } from '@tanstack/react-query';

/**
 * Factory function to create a DOM element with the Cevi Logo SVG.
 * Used by the `useCeviLogoMarkers` hook.
 * @returns a DOM element with the Cevi Logo SVG
 */
export const ceviLogoMarkerElementFactory = (): HTMLElement =>
  reactToDomElement(<CeviLogo className="h-5 w-5" />);

export const MapLibreRenderer = ({
  initialMapPose,
  ceviLogoMarkers,
  campMapAnnotationPoints,
  campMapAnnotationPolygons,
  limitUsage = true,
  validateStyle = true,
  mapControlOptions,
  selectedAnnotationId,
  hideDrawer = false,
  disableUrlSync = false,
  disableFlyTo = false,
  enableSearch = false,
  unavailableFallback,
  mapStyle,
  children,
}: {
  initialMapPose: InitialMapPose;
  ceviLogoMarkers: CeviLogoMarker[];
  /** The only places to show. The map shows every place of the camp when both lists are omitted. */
  campMapAnnotationPoints?: CampMapAnnotationPoint[];
  campMapAnnotationPolygons?: CampMapAnnotationPolygon[];
  limitUsage?: boolean;
  validateStyle?: boolean;
  mapControlOptions?: MapControlOptions | undefined;
  selectedAnnotationId?: string;
  hideDrawer?: boolean;
  disableUrlSync?: boolean;
  disableFlyTo?: boolean;
  enableSearch?: boolean;
  /** Rendered instead of the map when it cannot be initialized on this device. */
  unavailableFallback?: React.ReactNode;
  /** URL of the MapLibre style; the swisstopo base map when omitted. */
  mapStyle?: string;
  /** What a page draws on its map; it reaches the map with `useMap`. */
  children?: React.ReactNode;
}): React.JSX.Element => {
  const trpc = useTRPC();
  const [mapContainer, setMapContainer] = useState<HTMLDivElement | undefined>();
  const [openAnnotation, setOpenAnnotation] = useState<
    CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined
  >(() => {
    // Initialize with selected annotation if provided
    if (selectedAnnotationId !== undefined && selectedAnnotationId !== '') {
      const selectedPoint = campMapAnnotationPoints?.find((a) => a.id === selectedAnnotationId);
      if (selectedPoint) return selectedPoint;
      const selectedPolygon = campMapAnnotationPolygons?.find((a) => a.id === selectedAnnotationId);
      if (selectedPolygon) return selectedPolygon;
    }
    return;
  });
  const [searchTerm, setSearchTerm] = useMapSearchTerm();
  /** the user asked for everything the search finds, so the map shows it and the list is closed */
  const [isSearchShown, setIsSearchShown] = useState(false);
  /** the place chosen from the search, whose name stands in the field while it is open */
  const [chosenId, setChosenId] = useState<string | undefined>();

  const [openSpot, setOpenSpot] = useState<ForumSpot | undefined>();

  const closeDrawer = useCallback(() => setOpenAnnotation(undefined), []);
  // A place and a forum spot open in the same part of the page, so one takes the place of the
  // other, and of the position a link names. A tap on the bare map closes each of them.
  const openPlace = useCallback((annotation: MapPlace | undefined): void => {
    clearPositionFromUrl();
    setOpenSpot(undefined);
    setOpenAnnotation(annotation);
  }, []);
  const choosePlace = useCallback(
    (place: MapPlace): void => {
      setSearchTerm('');
      setChosenId(place.id);
      openPlace(place);
    },
    [setSearchTerm, openPlace],
  );
  const openForumSpot = useCallback((spot: ForumSpot | undefined): void => {
    if (spot !== undefined) {
      clearPositionFromUrl();
      setOpenAnnotation(undefined);
    }
    setOpenSpot(spot);
  }, []);
  const locale = useCurrentLocale(i18nConfig) as Locale;

  const searchParameters = useSearchParams();
  const linkedPosition = useLinkedPosition(enableSearch);
  // Next.js keeps the map of a page that was left, with the place that was open on it
  const [seenPosition, setSeenPosition] = useState('');
  const positionKey = linkedPosition?.join('/') ?? '';
  if (positionKey !== seenPosition) {
    setSeenPosition(positionKey);
    if (linkedPosition !== undefined) {
      setOpenAnnotation(undefined);
      setOpenSpot(undefined);
    }
  }
  const openPosition =
    openAnnotation === undefined && openSpot === undefined ? linkedPosition : undefined;

  // A map that names its places shows those and nothing else. Every other map shows the whole
  // camp, from the query cache: restored from the device at once, offline as well, and refreshed
  // in the background, see `query-client.ts`.
  const showsWholeCamp =
    campMapAnnotationPoints === undefined && campMapAnnotationPolygons === undefined;
  const placesQuery = useQuery(
    trpc.map.getMapAnnotations.queryOptions({ locale }, { enabled: showsWholeCamp }),
  );
  const { data: mapData } = placesQuery;
  // the persisted query cache may hold anything an older version stored under this key
  const annotationPoints = useMemo(() => {
    if (!showsWholeCamp) return campMapAnnotationPoints ?? [];
    return Array.isArray(mapData?.campMapAnnotationPoints) ? mapData.campMapAnnotationPoints : [];
  }, [showsWholeCamp, mapData, campMapAnnotationPoints]);
  const annotationPolygons = useMemo(() => {
    if (!showsWholeCamp) return campMapAnnotationPolygons ?? [];
    return Array.isArray(mapData?.campMapAnnotationPolygons)
      ? mapData.campMapAnnotationPolygons
      : [];
  }, [showsWholeCamp, mapData, campMapAnnotationPolygons]);

  /*
   * Keep the selected annotation resolved against the annotations actually on the map.
   *
   * The initial state is read once, from the props - but the annotations may arrive later, from
   * the query cache or from the caller. A place asked for before that (a deep link) would
   * otherwise never be selected, and nothing on the map would be marked as the one asked about.
   */
  useEffect(() => {
    if (selectedAnnotationId === undefined || selectedAnnotationId === '') return;
    if (openAnnotation?.id === selectedAnnotationId) return;

    const selected =
      annotationPoints.find((annotation) => annotation.id === selectedAnnotationId) ??
      annotationPolygons.find((annotation) => annotation.id === selectedAnnotationId);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (selected !== undefined) setOpenAnnotation(selected);
  }, [selectedAnnotationId, annotationPoints, annotationPolygons, openAnnotation?.id]);

  // Sync openAnnotation reference when state updates
  useEffect(() => {
    if (openAnnotation === undefined) return;
    // the point first, as in the effect above: an area may have a pin with the same id
    const updated =
      annotationPoints.find((a) => a.id === openAnnotation.id) ??
      annotationPolygons.find((a) => a.id === openAnnotation.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (updated !== undefined && updated !== openAnnotation) setOpenAnnotation(updated);
  }, [annotationPoints, annotationPolygons, openAnnotation]);

  const { map, initializationFailed } = useMapInitialization(mapContainer, {
    initialMapPose,
    limitUsage,
    validateStyle,
    ...(mapStyle !== undefined && { style: mapStyle }),
    locale,
  });

  // While the forum's composer picks a spot, a tap places its pin: no place opens, and the
  // address keeps the picker's parameters instead of naming a place.
  const isPickingForumSpot = enableSearch && searchParameters.get('pickForum') === '1';
  const showDetails = !hideDrawer && !isPickingForumSpot;
  const isPlaceOpen = showDetails && openAnnotation !== undefined;
  const noAnnotation = useCallback((): void => {}, []);

  useMapUrlSync(
    openAnnotation,
    openPlace,
    closeDrawer,
    annotationPoints,
    annotationPolygons,
    !disableUrlSync && !isPickingForumSpot,
  );

  // Filter annotations based on hiddenOnDefaultMap and open status
  const visibleAnnotationPoints = useMemo(() => {
    return annotationPoints.filter(
      (annotation) => !annotation.hiddenOnDefaultMap || annotation.id === openAnnotation?.id,
    );
  }, [annotationPoints, openAnnotation?.id]);

  const visibleAnnotationPolygons = useMemo(() => {
    return annotationPolygons.filter(
      (annotation) => !annotation.hiddenOnDefaultMap || annotation.id === openAnnotation?.id,
    );
  }, [annotationPolygons, openAnnotation?.id]);

  const { starredEntries } = useStar();
  const visibleAnnotations = useMemo(
    () => [...visibleAnnotationPoints, ...visibleAnnotationPolygons],
    [visibleAnnotationPoints, visibleAnnotationPolygons],
  );
  const { filters, activeFilter, setActiveFilter } = useMapFilter(
    visibleAnnotations,
    starredEntries,
  );
  const isFiltered = activeFilter !== undefined;
  const isSearching = searchTerm.trim() !== '';
  const isListOpen = isSearching && !isSearchShown;
  const chosenPlace = openAnnotation?.id === chosenId ? openAnnotation : undefined;

  // What the filter leaves of the places
  const filteredAnnotationPoints = useMemo(
    () =>
      isFiltered
        ? visibleAnnotationPoints.filter((annotation) =>
            matchesFilter(annotation, activeFilter, starredEntries),
          )
        : visibleAnnotationPoints,
    [visibleAnnotationPoints, isFiltered, activeFilter, starredEntries],
  );
  const filteredAnnotationPolygons = useMemo(
    () =>
      isFiltered
        ? visibleAnnotationPolygons.filter((annotation) =>
            matchesFilter(annotation, activeFilter, starredEntries),
          )
        : visibleAnnotationPolygons,
    [visibleAnnotationPolygons, isFiltered, activeFilter, starredEntries],
  );

  const searchResults = useMemo(() => {
    const places = [...filteredAnnotationPoints, ...filteredAnnotationPolygons];
    if (!isSearching) return places;
    return rankPlaces(
      places.filter((place) => matchesSearch(place, searchTerm)),
      searchTerm,
    );
  }, [filteredAnnotationPoints, filteredAnnotationPolygons, isSearching, searchTerm]);

  // The search takes nothing off the map: what it is about stays strong and the rest turns faint,
  // so the user still knows where on the Lagerplatz they are. The picker has no field to end it.
  const foundIds = useMemo(() => {
    if (isPickingForumSpot || (!isSearching && chosenPlace === undefined)) return;
    const ids = new Set(isSearching ? searchResults.map(({ id }) => id) : []);
    if (openAnnotation !== undefined) ids.add(openAnnotation.id);
    return ids;
  }, [isPickingForumSpot, isSearching, chosenPlace, searchResults, openAnnotation]);

  // A filter that finds markers only keeps every area, faintly, to show where on the Lagerplatz
  // they are.
  const dimAreas = isFiltered && filteredAnnotationPolygons.length === 0;

  const handleSearch = useCallback(
    (term: string) => {
      setSearchTerm(term);
      setIsSearchShown(false);
      setChosenId(undefined);
      // the list needs the room, and on a desktop the column, of an open place
      setOpenAnnotation(undefined);
    },
    [setSearchTerm],
  );

  const handleFilter = useCallback(
    (filterId: MapFilterId | undefined) => {
      setActiveFilter(filterId);
      // the filter may take the open place off the map
      if (openAnnotation && !matchesFilter(openAnnotation, filterId, starredEntries)) {
        setOpenAnnotation(undefined);
      }
    },
    [setActiveFilter, openAnnotation, starredEntries],
  );

  // a tap on the map while the list is open chooses the place as a tap on its row does
  const handleTap = useCallback(
    (annotation: MapPlace | undefined): void => {
      if (isListOpen && annotation !== undefined) {
        choosePlace(annotation);
        return;
      }
      setChosenId(undefined);
      openPlace(annotation);
    },
    [isListOpen, choosePlace, openPlace],
  );

  // MapLibre could not acquire a WebGL context; degrade instead of crashing the page.
  if (initializationFailed) {
    return <>{unavailableFallback ?? <MapUnavailableFallback />}</>;
  }

  return (
    <MapContextProvider map={map}>
      {/* the Karte; a small map in another page leaves the banner to that page */}
      {enableSearch && showsWholeCamp && (
        <SetOfflineDataAge fetchedAt={[placesQuery.dataUpdatedAt]} locale={locale} />
      )}
      {isPlaceOpen && (
        <AnnotationDetailsDrawer
          closeDrawer={closeDrawer}
          annotation={openAnnotation}
          locale={locale}
          enableSearch={enableSearch}
          campCenter={initialMapPose.initialMapCenter}
        />
      )}
      <div className="h-full w-full" ref={(element) => setMapContainer(element ?? undefined)} />
      {/* the picker brings its own bar, with the way back and the locate button */}
      {enableSearch && !isPickingForumSpot && (
        <>
          <MapSearchRow
            value={chosenPlace === undefined ? searchTerm : placeNameOf(chosenPlace)}
            onSearch={handleSearch}
            results={searchResults}
            areas={annotationPolygons}
            isListOpen={isListOpen}
            onChoose={choosePlace}
            shownTerm={isSearchShown ? searchTerm : ''}
            onShowAll={() => setIsSearchShown(true)}
            placesQuery={placesQuery}
            filters={filters}
            activeFilter={activeFilter}
            onFilter={handleFilter}
            campCenter={initialMapPose.initialMapCenter}
            isOnPanel={isPlaceOpen || openSpot !== undefined || openPosition !== undefined}
            extraChips={<ForumReportsChip />}
          />
          <MapOfflineBoundsNotice initialMapPose={initialMapPose} />
        </>
      )}
      {enableSearch && (
        <LinkedPosition
          position={openPosition}
          annotationPoints={annotationPoints}
          annotationPolygons={annotationPolygons}
          campCenter={initialMapPose.initialMapCenter}
        />
      )}
      {/* the forum belongs to the camp map, not to the small maps of a block or a message */}
      {enableSearch && (
        <ForumMapOverlays
          annotationPoints={annotationPoints}
          annotationPolygons={annotationPolygons}
          openSpot={openSpot}
          onOpenSpot={openForumSpot}
        />
      )}
      <MaplibreMap
        openAnnotation={openAnnotation}
        setOpenAnnotation={isPickingForumSpot ? noAnnotation : handleTap}
        campMapAnnotationPoints={filteredAnnotationPoints}
        campMapAnnotationPolygons={
          dimAreas ? visibleAnnotationPolygons : filteredAnnotationPolygons
        }
        allAreas={annotationPolygons}
        isCampMap={enableSearch}
        isFiltered={isFiltered}
        foundIds={foundIds}
        dimAreas={dimAreas}
        ceviLogoMarkers={ceviLogoMarkers}
        // the page draws its own locate button
        mapControlOptions={{
          homeBearing: initialMapPose.bearing ?? 0,
          ...mapControlOptions,
          ...(enableSearch && { showGeolocate: false }),
        }}
        disableFlyTo={disableFlyTo}
      />
      {children}
    </MapContextProvider>
  );
};

export default MapLibreRenderer;
