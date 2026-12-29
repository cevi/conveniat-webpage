import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import { houseOfQuartierplatz } from '@/features/map/utils/quartier-areas';
import { formatHexColor } from '@/utils/format-hex-color';

/** How prominent a pin is, from the Notfallzentrum down to the WCs. */
export type PinTier = 'emergency' | 'landmark' | 'regular' | 'minor';

/** Diameter of a pin in CSS pixels. */
export const PIN_DIAMETER: Readonly<Record<PinTier, number>> = {
  emergency: 36,
  landmark: 32,
  regular: 28,
  minor: 21,
};

/** Lower ranks are placed first, so they win when two pins or names would collide. */
export const PIN_RANK: Readonly<Record<PinTier, number>> = {
  emergency: 0,
  landmark: 1,
  regular: 2,
  minor: 3,
};

/** The app's Notfall red, whatever colour the place has in the CMS. */
const EMERGENCY_COLOR = '#C41333';
const DEFAULT_PIN_COLOR = '#78909c';

const TIER_OF_IMPORTANCE: Record<CampMapAnnotationPoint['importance'], PinTier> = {
  high: 'landmark',
  medium: 'regular',
  low: 'minor',
};

/**
 * The tier and the colour a place is drawn with. First aid is always red, and only the most
 * important place of it, the Notfallzentrum, stands above the landmarks. A Quartierplatz takes the colour of its house and
 * stays small, because the area around it already says which Quartier it is.
 * @param annotation the place
 * @param areas the areas of the map, whatever a search leaves of them
 */
export const pinOf = (
  annotation: Pick<CampMapAnnotationPoint, 'icon' | 'importance' | 'color' | 'geometry'>,
  areas: readonly Pick<CampMapAnnotationPolygon, 'geometry' | 'quartier'>[],
): { tier: PinTier; color: string } => {
  if (annotation.icon === 'BriefcaseMedical') {
    return {
      tier:
        annotation.importance === 'high' ? 'emergency' : TIER_OF_IMPORTANCE[annotation.importance],
      color: EMERGENCY_COLOR,
    };
  }
  const house = houseOfQuartierplatz(annotation, areas);
  if (house !== undefined) return { tier: 'minor', color: house.color };
  return {
    tier: TIER_OF_IMPORTANCE[annotation.importance],
    color: formatHexColor(annotation.color) ?? DEFAULT_PIN_COLOR,
  };
};
