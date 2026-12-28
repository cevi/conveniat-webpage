/** Beyond this distance the map stays at the camp instead of moving to the user. */
export const FAR_FROM_CAMP_KM = 5;

const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The great-circle distance between two `[longitude, latitude]` points, in kilometres. */
export const distanceKmBetween = (
  [longitudeA, latitudeA]: [number, number],
  [longitudeB, latitudeB]: [number, number],
): number => {
  const halfLatitude = toRadians(latitudeB - latitudeA) / 2;
  const halfLongitude = toRadians(longitudeB - longitudeA) / 2;
  const haversine =
    Math.sin(halfLatitude) ** 2 +
    Math.cos(toRadians(latitudeA)) * Math.cos(toRadians(latitudeB)) * Math.sin(halfLongitude) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(haversine));
};
