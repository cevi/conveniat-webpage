import type { QuartierHouse } from '@/components/quartier/quartier-houses';
import { QUARTIER_ANIMAL_COLOR } from '@/components/quartier/quartier-houses';
import type { MapImage } from '@/features/map/picture/draw-layers';
import { annotationIconSvg } from '@/features/map/utils/annotation-icon-svg';
import { BADGE_SHADOW, HOUSE_BADGE, PIN_BADGE } from '@/features/map/utils/badge-look';
import type { PinTier } from '@/features/map/utils/pin-tiers';
import { PIN_DIAMETER } from '@/features/map/utils/pin-tiers';
import type { ReactElement } from 'react';

/*
The badges the app paints on a canvas in `camp-map-images.ts`, as SVG.
*/

/** What the badges refer to, for the `defs` of the picture they are in. */
export const BADGE_DEFINITIONS =
  '<filter id="badge-shadow" x="-50%" y="-50%" width="200%" height="200%">' +
  `<feDropShadow dx="0" dy="${BADGE_SHADOW.offsetY}" stdDeviation="${BADGE_SHADOW.blur / 2}" ` +
  `flood-color="${BADGE_SHADOW.color}"/></filter>`;

/** The badge of a place: its colour, a white ring, a soft shadow and its icon in white. */
export const pinBadge = (
  icon: string | null | undefined,
  { color, tier }: { color: string; tier: PinTier },
): MapImage => {
  const diameter = PIN_DIAMETER[tier];
  const radius = diameter / 2;
  const iconSize = diameter * PIN_BADGE.iconShare;
  const iconStart = radius - iconSize / 2;
  return {
    width: diameter,
    height: diameter,
    svg:
      `<circle cx="${radius}" cy="${radius}" r="${radius}" fill="#ffffff" filter="url(#badge-shadow)"/>` +
      `<circle cx="${radius}" cy="${radius}" r="${radius - PIN_BADGE.ring}" fill="${color}"/>` +
      `<g transform="translate(${iconStart} ${iconStart}) scale(${iconSize / 24})" fill="none" ` +
      `stroke="#ffffff" stroke-width="${PIN_BADGE.iconStroke}" stroke-linecap="round" ` +
      `stroke-linejoin="round">${annotationIconSvg(icon)}</g>`,
  };
};

/** The badge of a Quartier: its animal on the colour of its house. */
export const houseBadge = ({ Icon }: QuartierHouse, color: string): MapImage => {
  const { size, radius, ring, animalSize } = HOUSE_BADGE;
  const centre = size / 2;
  const animalStart = centre - animalSize / 2;
  // each animal is a plain component around one path in a box of 100 by 100
  const animal = (
    Icon as (properties: object) => ReactElement<{ children: ReactElement<{ d: string }> }>
  )({});
  return {
    width: size,
    height: size,
    svg:
      `<circle cx="${centre}" cy="${centre}" r="${radius}" fill="#ffffff"/>` +
      `<circle cx="${centre}" cy="${centre}" r="${radius - ring}" fill="${color}"/>` +
      `<path transform="translate(${animalStart} ${animalStart}) scale(${animalSize / 100})" ` +
      `fill="${QUARTIER_ANIMAL_COLOR}" d="${animal.props.children.props.d}"/>`,
  };
};
