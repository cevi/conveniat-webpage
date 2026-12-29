/** How long the phone may look for its location, not counting the time it asks for permission. */
const LOCATION_TIMEOUT_MS = 30_000;

/**
 * The position of the phone, asking for permission where it is not given yet. Rejects with a
 * `GeolocationPositionError` when it is denied or unknown. Stays open for as long as the phone asks
 * for permission, and for good when that question is dismissed by leaving the app.
 */
export const locatePhone = (): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      timeout: LOCATION_TIMEOUT_MS,
      maximumAge: 60_000,
    });
  });
