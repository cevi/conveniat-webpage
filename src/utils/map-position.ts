const POSITION_REGEX = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/;

/** The parameter of the Karte that names a position, for a spot that is no place of its own. */
export const MAP_POSITION_PARAMETER = 'position';

/** The Karte with a pin at a position, to about a decimetre. */
export const mapPositionHref = (latitude: number, longitude: number): string =>
  `/app/map?${MAP_POSITION_PARAMETER}=${latitude.toFixed(6)},${longitude.toFixed(6)}`;

/** `[longitude, latitude]` of a position in an address; undefined for anything else. */
export const parseMapPosition = (value: string | null): [number, number] | undefined => {
  const [, latitude, longitude] = POSITION_REGEX.exec(value ?? '')?.map(Number) ?? [];
  if (latitude === undefined || longitude === undefined) return undefined;
  return Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ? undefined : [longitude, latitude];
};
