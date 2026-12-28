/**
 * How far from the camp's centre the map still has its picture offline, in degrees. The service
 * worker keeps the tiles around the Lagerplatz of each deployment (`map-viewer.ts` in the service
 * worker feature); this box lies inside its zoom 13 tiles, and about on the edge of the zoom 14 ones.
 */
const OFFLINE_LONGITUDE_DEGREES = 0.035;
const OFFLINE_LATITUDE_DEGREES = 0.025;

/** Whether a map centred on `center` lies beyond the tiles kept for offline use. */
export const isOutsideOfflineCampBounds = (
  center: { lng: number; lat: number },
  [campLongitude, campLatitude]: [number, number],
): boolean =>
  Math.abs(center.lng - campLongitude) > OFFLINE_LONGITUDE_DEGREES ||
  Math.abs(center.lat - campLatitude) > OFFLINE_LATITUDE_DEGREES;
