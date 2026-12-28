import { environmentVariables } from '@/config/environment-variables';
import 'server-only';

/** The orientation the camp map opens in, in degrees clockwise from north. */
export const getCampMapBearing = (): number => {
  // production skips the env validation, so this arrives as a raw string or not at all
  const bearing = Number.parseFloat(String(environmentVariables.CAMP_MAP_INITIAL_BEARING));
  return Number.isNaN(bearing) ? 0 : bearing;
};
