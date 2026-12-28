/*
How the badges on the camp map look, in CSS pixels. The app paints them on a canvas and the server
as SVG for a picture of the map, and both take the numbers from here.
*/

/** The badge of a place, whose diameter is that of its tier. */
export const PIN_BADGE = {
  /** the white line around it */
  ring: 2.2,
  /** the icon's part of the diameter */
  iconShare: 0.56,
  iconStroke: 2.2,
} as const;

/** The soft shadow of a place's badge. */
export const BADGE_SHADOW = { color: 'rgba(20, 30, 24, 0.38)', blur: 5, offsetY: 2 } as const;

/** The badge of a Quartier with the animal of its house. */
export const HOUSE_BADGE = { size: 30, radius: 13, ring: 1.2, animalSize: 16 } as const;
