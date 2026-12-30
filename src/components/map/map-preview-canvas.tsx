'use client';

import { drawSurroundings, surroundingsOf } from '@/components/map/map-preview-surroundings';
import { PlaceName } from '@/components/map/place-name';
import { useCampMapBearing } from '@/context/camp-map-bearing-context';
import { useMapPlaces } from '@/hooks/use-map-places';
import { configureMapLibreWorker } from '@/lib/maplibre-worker';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { LngLatBounds, Map as MapLibre } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

const CAMP_MAP_STYLE = '/vector-map/camp_style.json';

/**
 * Close enough to recognise a place by the paths and buildings around it, and far enough that a
 * place in the middle of a field still has some around it.
 */
const MAX_ZOOM = 15;

/** Keeps the outline of an area off the edges of the strip, in pixels. */
const OUTLINE_PADDING = 20;

const AREA_SOURCE_ID = 'preview-area';
const AREA_FILL_LAYER_ID = 'preview-area-fill';

/** The area in the same ink as the pin, with a white line around it like the selected area on the Karte. */
const drawArea = (map: MapLibre, outline: [number, number][], color: string): void => {
  const [first] = outline;
  if (first === undefined) return;
  map.addSource(AREA_SOURCE_ID, {
    type: 'geojson',
    data: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [[...outline, first]] },
    },
  });
  map.addLayer({
    id: AREA_FILL_LAYER_ID,
    type: 'fill',
    source: AREA_SOURCE_ID,
    paint: { 'fill-color': color, 'fill-opacity': 0.28 },
  });
  map.addLayer({
    id: 'preview-area-halo',
    type: 'line',
    source: AREA_SOURCE_ID,
    paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.85 },
  });
  map.addLayer({
    id: 'preview-area-outline',
    type: 'line',
    source: AREA_SOURCE_ID,
    paint: { 'line-color': color, 'line-width': 3 },
  });
};

/** The room the longest name takes, see `PlaceName`, with a gap to the outline of its area. */
const NAME_WIDTH = 96;
const NAME_GAP = 6;

/**
 * How far to the right of the middle the name of an area starts, in pixels: beside its outline,
 * or `undefined` where the area leaves no room there and is wide enough to carry the name itself.
 */
const areaNameOffsetOf = (map: MapLibre, outline: [number, number][]): number | undefined => {
  const { clientWidth } = map.getContainer();
  const start = Math.max(...outline.map((corner) => map.project(corner).x)) + NAME_GAP;
  return start + NAME_WIDTH > clientWidth ? undefined : start - clientWidth / 2;
};

interface MapPreviewCanvasProperties {
  /** `[longitude, latitude]`: one for a point, several for the outline of an area. */
  coordinates: [number, number][];
  /** The ink an area is drawn in. */
  color: string;
  locale: Locale;
  /** The id of the place on the Karte; none for a position somebody shared. */
  placeId?: string | undefined;
  /** The name of the place. The map writes that of an area, the card that of a pin. */
  name?: string | undefined;
  /** Called when this device cannot draw a map, usually for want of a WebGL context. */
  onUnavailable: () => void;
}

/**
 * The camp map around one place, centred on it and turned like the Karte, as a picture: it answers
 * no gesture. The places around it are drawn paler, once the device knows them. Mounted it holds a
 * WebGL context, of which a phone only has a handful, and it gives the context back when it
 * unmounts.
 */
const MapPreviewCanvas: React.FC<MapPreviewCanvasProperties> = ({
  coordinates,
  color,
  locale,
  placeId,
  name,
  onUnavailable,
}) => {
  const container = useRef<HTMLDivElement>(null);
  const bearing = useCampMapBearing();
  const { data: places } = useMapPlaces(locale);
  const [readyMap, setReadyMap] = useState<MapLibre>();
  const [areaNameOffset, setAreaNameOffset] = useState<number>();
  // compared by value, so that a caller building its array on every render keeps its map
  const shape = JSON.stringify(coordinates);
  const isArea = coordinates.length > 1;

  useEffect(() => {
    if (!container.current) return;
    const outline = JSON.parse(shape) as [number, number][];
    const bounds = new LngLatBounds();
    for (const coordinate of outline) bounds.extend(coordinate);

    let map: MapLibre;
    try {
      configureMapLibreWorker();
      map = new MapLibre({
        container: container.current,
        style: CAMP_MAP_STYLE,
        validateStyle: false,
        interactive: false,
        // the strip names the source itself: MapLibre's control is a button, inside a link
        attributionControl: false,
        bounds,
        // fitting to the bounds turns the map north unless it is told otherwise
        fitBoundsOptions: { padding: OUTLINE_PADDING, maxZoom: MAX_ZOOM, bearing },
      });
    } catch (error) {
      console.warn('Failed to initialize the map preview, rendering fallback instead:', error);
      onUnavailable();
      return;
    }

    // not `load`, which waits for tiles that never come without a connection
    if (outline.length > 1) setAreaNameOffset(areaNameOffsetOf(map, outline));
    map.once('style.load', () => {
      if (outline.length > 1) drawArea(map, outline, color);
      setReadyMap(map);
    });

    return (): void => {
      setReadyMap(undefined);
      map.remove();
    };
  }, [shape, color, bearing, onUnavailable]);

  useEffect(() => {
    if (readyMap === undefined) return;
    // a pin has its name to the right of its head, an area at the height of its middle
    const nameCentre: [number, number] = isArea
      ? [areaNameOffset === undefined ? 0 : areaNameOffset + NAME_WIDTH / 2, 0]
      : [66, -26];
    const surroundings = surroundingsOf(places, placeId, readyMap.getBounds());
    const controller = new AbortController();
    drawSurroundings(readyMap, surroundings, {
      hasPin: !isArea,
      nameCentre: name === undefined ? undefined : nameCentre,
      belowLayerId: isArea ? AREA_FILL_LAYER_ID : undefined,
      signal: controller.signal,
    }).catch((error: unknown) => {
      // scrolling the card away removes the map while the icons are still decoding
      if (!controller.signal.aborted) console.warn('Drawing the places around failed:', error);
    });
    return (): void => controller.abort();
  }, [readyMap, places, placeId, name, isArea, areaNameOffset]);

  return (
    <>
      <div ref={container} className="h-full w-full" />
      {isArea && name !== undefined && readyMap !== undefined && (
        <PlaceName
          color={color}
          className={cn(
            'absolute top-1/2 left-1/2 -translate-y-1/2',
            areaNameOffset === undefined && '-translate-x-1/2 text-center',
          )}
          style={{ marginLeft: areaNameOffset }}
        >
          {name}
        </PlaceName>
      )}
    </>
  );
};

export default MapPreviewCanvas;
