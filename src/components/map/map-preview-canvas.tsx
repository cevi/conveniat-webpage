'use client';

import { useCampMapBearing } from '@/context/camp-map-bearing-context';
import { configureMapLibreWorker } from '@/lib/maplibre-worker';
import { LngLatBounds, Map as MapLibre } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type React from 'react';
import { useEffect, useRef } from 'react';

const CAMP_MAP_STYLE = '/vector-map/camp_style.json';

/**
 * Close enough to recognise a place by the paths and buildings around it, and far enough that a
 * place in the middle of a field still has some around it.
 */
const MAX_ZOOM = 15;

/** Keeps the outline of an area off the edges of the strip, in pixels. */
const OUTLINE_PADDING = 20;

const AREA_SOURCE_ID = 'preview-area';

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
    id: 'preview-area-fill',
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

interface MapPreviewCanvasProperties {
  /** `[longitude, latitude]`: one for a point, several for the outline of an area. */
  coordinates: [number, number][];
  /** The ink an area is drawn in. */
  color: string;
  /** Called when this device cannot draw a map, usually for want of a WebGL context. */
  onUnavailable: () => void;
}

/**
 * The camp map around one place, centred on it and turned like the Karte, as a picture: it answers
 * no gesture and knows no other place. Mounted it holds a WebGL context, of which a phone only has
 * a handful, and it gives the context back when it unmounts.
 */
const MapPreviewCanvas: React.FC<MapPreviewCanvasProperties> = ({
  coordinates,
  color,
  onUnavailable,
}) => {
  const container = useRef<HTMLDivElement>(null);
  const bearing = useCampMapBearing();
  // compared by value, so that a caller building its array on every render keeps its map
  const shape = JSON.stringify(coordinates);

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
    if (outline.length > 1) map.once('style.load', () => drawArea(map, outline, color));

    return (): void => map.remove();
  }, [shape, color, bearing, onUnavailable]);

  return <div ref={container} className="h-full w-full" />;
};

export default MapPreviewCanvas;
