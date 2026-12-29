import { LocationPin } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { measureObstruction } from '@/features/map/hooks/use-fly-to-annotation';
import {
  ANNOTATION_FOCUS_MARGINS,
  getFocusTargetPoint,
  getUnobstructedRegion,
  isAnnotationComfortablyVisible,
} from '@/features/map/utils/annotation-focus';
import { reactToDomElement } from '@/utils/react-to-dom-element';
import { Marker, type Map as MaplibreMap } from 'maplibre-gl';
import { useEffect } from 'react';

export interface SpotOnMap {
  coordinates: [number, number];
  /** a link to a spot brings the map this close at least */
  minZoom?: number;
}

/** Close enough to tell a spot a link names from its neighbours. */
export const LINKED_SPOT_ZOOM = 17;

/** A pin at a spot that is no place of the map, for as long as there is a `spot`; brand green by default. */
export const useSpotPin = (
  map: MaplibreMap | undefined,
  spot: [number, number] | undefined,
  color = 'currentColor',
): void => {
  useEffect(() => {
    if (map === undefined || spot === undefined) return;
    const element = reactToDomElement(
      <div className="text-conveniat-green">
        <LocationPin color={color} />
      </div>,
    );
    element.className = 'pointer-events-none z-[5]';
    const marker = new Marker({ element, anchor: 'bottom' }).setLngLat(spot).addTo(map);
    return (): void => {
      marker.remove();
    };
  }, [map, spot, color]);
};

/**
 * Moves the map when the sheet of the open spot, or the search, would cover it. With `minZoom` it
 * always moves, and comes this close at least.
 */
export const useSpotInSight = (map: MaplibreMap | undefined, spot: SpotOnMap | undefined): void => {
  useEffect(() => {
    if (map === undefined || spot === undefined) return;
    const { coordinates, minZoom } = spot;
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const region = getUnobstructedRegion({ width, height }, measureObstruction(map));
    if (
      minZoom === undefined &&
      isAnnotationComfortablyVisible(map.project(coordinates), region, ANNOTATION_FOCUS_MARGINS)
    ) {
      return;
    }
    const target = getFocusTargetPoint(region, ANNOTATION_FOCUS_MARGINS);
    map.flyTo({
      center: coordinates,
      zoom: Math.max(map.getZoom(), minZoom ?? 0),
      offset: [target.x - width / 2, target.y - height / 2],
    });
  }, [map, spot]);
};
