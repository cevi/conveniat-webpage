import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { distanceKmBetween } from '@/features/map/utils/camp-distance';
import type { GeolocateErrorEvent, GeolocatePositionEvent } from 'maplibre-gl';
import { GeolocateControl } from 'maplibre-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Set on the map's container while the page draws its own locate button. */
export const OWN_LOCATE_BUTTON_CLASS = 'map-has-own-locate-button';

/**
 * - `searching` while the phone looks for its position, which can take seconds outdoors
 * - `active` while the map follows it
 * - `far` when the user is too far from the camp for the map to go there; it stays where it is
 * - `denied` when the user or the browser refused, `unavailable` when there is no fix or no GPS
 */
export type LocateState = 'idle' | 'searching' | 'active' | 'far' | 'denied' | 'unavailable';

/** Beyond this distance the map stays at the camp instead of moving to the user. */
const FAR_FROM_CAMP_KM = 5;

/**
 * Finding oneself on the map, from a button the page draws itself. MapLibre's control does the
 * work, the dot and the following, but its own button is hidden: it would sit apart from the
 * search, in the corner the search row takes. Its events become a state the button can show.
 *
 * @param campCenter keeps the map at the camp while the user is far from it; without it, the map
 * goes to the user wherever they are
 */
export const useLocateControl = (
  campCenter?: [number, number],
): {
  locate: () => void;
  /** starts locating without a tap; `false` while the control is not ready yet */
  tryLocate: () => boolean;
  state: LocateState;
  /** how far the user is from the camp, once the phone knows its position */
  distanceKm: number | undefined;
} => {
  const map = useMap();
  const control = useRef<GeolocateControl | undefined>(undefined);
  const [state, setState] = useState<LocateState>('idle');
  const [distanceKm, setDistanceKm] = useState<number | undefined>();
  // after a failed fix MapLibre's control is still on, and keeps trying
  const isRetrying = useRef(false);
  const [campLongitude, campLatitude] = campCenter ?? [];

  useEffect(() => {
    if (map === undefined) return;
    const geolocate = new GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
    });
    const distanceFromCamp = ({ coords }: Pick<GeolocationPosition, 'coords'>): number =>
      campLongitude === undefined || campLatitude === undefined
        ? 0
        : distanceKmBetween([campLongitude, campLatitude], [coords.longitude, coords.latitude]);

    // The control moves the map before it reports the position, so the only place to keep the map
    // at the camp is the move itself.
    const moveToUser = geolocate._updateCamera;
    geolocate._updateCamera = (position): void => {
      if (distanceFromCamp(position) <= FAR_FROM_CAMP_KM) moveToUser(position);
    };

    // the control goes on reporting the position after the user moved the map away from it
    let isFollowing = false;
    let locatedState: LocateState = 'active';
    geolocate.on('trackuserlocationstart', () => {
      isFollowing = true;
      setState('searching');
    });
    geolocate.on('geolocate', (event: GeolocatePositionEvent) => {
      isRetrying.current = false;
      const distance = distanceFromCamp(event);
      locatedState = distance > FAR_FROM_CAMP_KM ? 'far' : 'active';
      setDistanceKm(distance);
      setState(isFollowing ? locatedState : 'idle');
    });
    // back to a position the control already knows; the next report may be a while
    geolocate.on('userlocationfocus', () => setState(locatedState));
    geolocate.on('trackuserlocationend', () => {
      isFollowing = false;
      isRetrying.current = false;
      setState('idle');
    });
    geolocate.on('error', (event: GeolocateErrorEvent) => {
      // code 1 is the Geolocation API's PERMISSION_DENIED, which switches the control off
      const isDenied = event.code === 1;
      isRetrying.current = !isDenied;
      setState(isDenied ? 'denied' : 'unavailable');
    });
    map.addControl(geolocate, 'top-right');
    map.getContainer().classList.add(OWN_LOCATE_BUTTON_CLASS);
    control.current = geolocate;
    return (): void => {
      map.getContainer().classList.remove(OWN_LOCATE_BUTTON_CLASS);
      if (map.hasControl(geolocate)) map.removeControl(geolocate);
      control.current = undefined;
      isRetrying.current = false;
    };
  }, [map, campLongitude, campLatitude]);

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState('unavailable');
      return;
    }
    // the first trigger only switches a control off that is still trying, the second starts anew
    if (isRetrying.current) control.current?.trigger();
    // false while the control is not ready yet, e.g. before the map has loaded
    if (control.current?.trigger() !== true) setState('unavailable');
  }, []);

  const tryLocate = useCallback(
    (): boolean => 'geolocation' in navigator && control.current?.trigger() === true,
    [],
  );

  return { locate, tryLocate, state, distanceKm };
};

const LOCATE_PARAMETER = 'locate';

/** Tries this often, this far apart, while the map and its control are still setting up. */
const START_ATTEMPTS = 60;
const START_INTERVAL_MS = 250;

/**
 * Switches the user's position on once, when the page was opened with `?locate=1`, as "Weg
 * anzeigen" on a block does: the place is open, and the dot shows where one stands. The
 * parameter is taken out of the URL, so a reload does not ask for the position again.
 */
export const useLocateOnArrival = (locate: () => boolean): void => {
  // read once at mount, so the effect running twice in development still sees it
  const wasAsked = useMemo(
    () =>
      // eslint-disable-next-line unicorn/no-typeof-undefined -- `location` is not declared off a browser
      typeof globalThis.location !== 'undefined' &&
      new URL(globalThis.location.href).searchParams.get(LOCATE_PARAMETER) === '1',
    [],
  );

  useEffect(() => {
    if (!wasAsked) return;
    const url = new URL(globalThis.location.href);
    if (url.searchParams.has(LOCATE_PARAMETER)) {
      url.searchParams.delete(LOCATE_PARAMETER);
      globalThis.history.replaceState(globalThis.history.state, '', url.toString());
    }

    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (locate() || attempts >= START_ATTEMPTS) clearInterval(timer);
    }, START_INTERVAL_MS);
    return (): void => clearInterval(timer);
  }, [wasAsked, locate]);
};
