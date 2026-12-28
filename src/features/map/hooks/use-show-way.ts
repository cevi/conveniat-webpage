import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { measureObstruction } from '@/features/map/hooks/use-fly-to-annotation';
import { ANNOTATION_FOCUS_MARGINS } from '@/features/map/utils/annotation-focus';
import { distanceKmBetween, FAR_FROM_CAMP_KM } from '@/features/map/utils/camp-distance';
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

/**
 * Moves the map to show all `points` in the part the place details leave free, turned as it is.
 * With `keepLocating` the locate control takes the move for its own and goes on.
 */
const frame = (
  map: maplibregl.Map,
  points: [number, number][],
  { keepLocating = false }: { keepLocating?: boolean } = {},
): void => {
  const [first] = points;
  if (first === undefined) return;
  const { left, bottom, top = 0 } = measureObstruction(map);
  const canvas = map.getCanvas().getBoundingClientRect();
  // on a short phone the margins take half of the free height at most: MapLibre zooms far out for
  // the last few pixels, and does not move at all without any
  const free = Math.max(0, canvas.bottom - canvas.top - top - bottom);
  const share = Math.min(
    1,
    free / 2 / (ANNOTATION_FOCUS_MARGINS.top + ANNOTATION_FOCUS_MARGINS.bottom),
  );

  // The control follows the user until the map is moved, but takes a move that zooms, as this one
  // does, for its own, and would centre the map on the user again with the next fix.
  if (!keepLocating) map.jumpTo({ center: map.getCenter() });
  map.fitBounds(
    points.reduce((bounds, point) => bounds.extend(point), new LngLatBounds(first, first)),
    {
      bearing: map.getBearing(),
      maxZoom: points.length > 1 ? MAX_ZOOM : map.getZoom(),
      padding: {
        ...ANNOTATION_FOCUS_MARGINS,
        top: ANNOTATION_FOCUS_MARGINS.top * share + top,
        left: ANNOTATION_FOCUS_MARGINS.left + left,
        bottom: ANNOTATION_FOCUS_MARGINS.bottom * share + bottom,
      },
    },
    ...(keepLocating ? [{ geolocateSource: true }] : []),
  );
};

/**
 * Shows the way to a place: the user and the place together on the map. A map that does not know
 * where the user is starts looking, and shows both with the first fix. For a user far from the camp
 * it shows the place alone, and the locate control says how far they are, see `useLocateControl`.
 *
 * @param place the position of the place, `undefined` for one without a usable geometry
 * @param campCenter without it, no user counts as far away
 */
export const useShowWay = (
  place: [number, number] | undefined,
  campCenter?: [number, number],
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
      const user: [number, number] = [coords.longitude, coords.latitude];
      if (campCenter === undefined || distanceKmBetween(campCenter, user) <= FAR_FROM_CAMP_KM) {
        frame(map, [place, user]);
        return;
      }
      // the control reports the distance only while it follows the user
      if (control?._watchState === 'BACKGROUND') control.trigger();
      frame(map, [place], { keepLocating: true });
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
  }, [map, place, campCenter]);

  return { showWay, state };
};
