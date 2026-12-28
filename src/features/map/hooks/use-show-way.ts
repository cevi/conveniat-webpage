import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { measureObstruction } from '@/features/map/hooks/use-fly-to-annotation';
import { ANNOTATION_FOCUS_MARGINS } from '@/features/map/utils/annotation-focus';
import type * as maplibregl from 'maplibre-gl';
import { GeolocateControl, LngLatBounds } from 'maplibre-gl';
import { useCallback, useEffect, useRef, useState } from 'react';

/** two places close to each other are shown close enough to read their names, no closer */
const MAX_ZOOM = 17;
/** a phone without a fix by then, in milliseconds, is told so rather than left waiting */
const GIVE_UP_AFTER = 20_000;

/**
 * - `searching` while the phone looks for its position
 * - `unavailable` when there is none, refused or not found: the map shows the place alone
 */
export type ShowWayState = 'idle' | 'searching' | 'unavailable';

/**
 * The control that finds the user on this map. The search row and the map's own controls each
 * bring one, never both; a second one would draw a second dot.
 */
const locateControlOf = (map: maplibregl.Map): GeolocateControl | undefined =>
  map._controls.find((control) => control instanceof GeolocateControl);

/** Moves the map to show all `points` in the part the place details leave free, turned as it is. */
const frame = (map: maplibregl.Map, points: [number, number][]): void => {
  const [first] = points;
  if (first === undefined) return;
  const { left, bottom } = measureObstruction(map);

  // The control follows the user until the map is moved, but takes a move that zooms, as this one
  // does, for its own, and would centre the map on the user again with the next fix.
  map.jumpTo({ center: map.getCenter() });
  map.fitBounds(
    points.reduce((bounds, point) => bounds.extend(point), new LngLatBounds(first, first)),
    {
      bearing: map.getBearing(),
      maxZoom: points.length > 1 ? MAX_ZOOM : map.getZoom(),
      padding: {
        ...ANNOTATION_FOCUS_MARGINS,
        left: ANNOTATION_FOCUS_MARGINS.left + left,
        bottom: ANNOTATION_FOCUS_MARGINS.bottom + bottom,
      },
    },
  );
};

/**
 * Shows the way to a place: the user and the place together on the map. A map that does not know
 * where the user is starts looking, and shows both with the first fix.
 *
 * @param place the position of the place, `undefined` for one without a usable geometry
 */
export const useShowWay = (
  place: [number, number] | undefined,
): { showWay: () => void; state: ShowWayState } => {
  const map = useMap();
  const [state, setState] = useState<ShowWayState>('idle');
  const stopWaiting = useRef<(() => void) | undefined>(undefined);

  // a place that is closed no longer waits for the user's position
  useEffect(() => (): void => stopWaiting.current?.(), []);

  const showWay = useCallback((): void => {
    if (map === undefined || place === undefined) return;
    stopWaiting.current?.();

    const control = locateControlOf(map);
    const showBoth = ({ coords }: Pick<GeolocationPosition, 'coords'>): void => {
      stopWaiting.current?.();
      setState('idle');
      frame(map, [place, [coords.longitude, coords.latitude]]);
    };
    const showPlaceOnly = (): void => {
      stopWaiting.current?.();
      setState('unavailable');
      frame(map, [place]);
    };

    if (control === undefined || !('geolocation' in navigator)) {
      showPlaceOnly();
      return;
    }

    const isTracking =
      control._watchState === 'ACTIVE_LOCK' || control._watchState === 'BACKGROUND';
    if (isTracking && control._lastKnownPosition !== undefined) {
      showBoth(control._lastKnownPosition as GeolocationPosition);
      return;
    }

    setState('searching');
    const timer = setTimeout(showPlaceOnly, GIVE_UP_AFTER);
    control.on('geolocate', showBoth);
    control.on('error', showPlaceOnly);
    stopWaiting.current = (): void => {
      clearTimeout(timer);
      control.off('geolocate', showBoth);
      control.off('error', showPlaceOnly);
      stopWaiting.current = undefined;
    };

    // a tap on the control toggles it: one that lost its fix is switched off before it starts anew,
    // and one that is already looking is left alone
    if (control._watchState === 'ACTIVE_ERROR' || control._watchState === 'BACKGROUND_ERROR') {
      control.trigger();
    }
    // `false` while the control is not ready yet, e.g. before the map has loaded
    if (control._watchState !== 'WAITING_ACTIVE' && !control.trigger()) showPlaceOnly();
  }, [map, place]);

  return { showWay, state };
};
