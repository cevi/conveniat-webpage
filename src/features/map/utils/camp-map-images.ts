import type { QuartierHouse } from '@/components/quartier/quartier-houses';
import { QUARTIER_ANIMAL_COLOR } from '@/components/quartier/quartier-houses';
import { getAnnotationIcon } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import type { PinTier } from '@/features/map/utils/pin-tiers';
import { PIN_DIAMETER } from '@/features/map/utils/pin-tiers';
import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import { Home } from 'lucide-react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

/**
 * The map images the camp map draws itself. They are painted on a canvas at runtime instead of
 * shipped as a sprite, so a marker in any CMS colour exists without a build step and nothing
 * extra has to be cached for offline use.
 */

/** The sign on the outline of the user's own Quartier, stretched to fit its name. */
export const HOME_SIGN_IMAGE_ID = 'camp-home-sign';

/**
 * The `icon-size` of the pins and the sign. At exactly 1 MapLibre draws an icon without smoothing,
 * which leaves a round one with a jagged edge wherever it does not sit on whole pixels.
 */
export const SMOOTH_ICON_SIZE = 1.001;

const WHITE = '#ffffff';
const HOME_COLOR = '#47564C';
const STAR_COLOR = '#D97706';
/** the app's `live` colour, which means "now" and nothing else */
const NOW_COLOR = '#C2410C';

/** Room around a pin for its shadow and the marks on its corner, in CSS pixels. */
const PIN_PADDING = 8;

const pixelRatio = (): number => Math.min(3, Math.max(1, Math.round(globalThis.devicePixelRatio)));

const createCanvas = (
  width: number,
  height: number,
  ratio: number,
): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('A 2d canvas context is not available');
  context.scale(ratio, ratio);
  return { canvas, context };
};

const imageData = (canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): ImageData =>
  context.getImageData(0, 0, canvas.width, canvas.height);

const disc = (
  context: CanvasRenderingContext2D,
  { x, y, radius, color }: { x: number; y: number; radius: number; color: string },
): void => {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
};

/** What is drawn after this call throws the soft shadow of the pins on the map. */
const castShadow = (context: CanvasRenderingContext2D): void => {
  context.shadowColor = 'rgba(20, 30, 24, 0.38)';
  context.shadowBlur = 5;
  context.shadowOffsetY = 2;
};

const loadSvg = (svg: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', () => reject(new Error('The marker icon could not be drawn')));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });

export interface BadgeImage {
  icon: CampMapAnnotation['icon'] | undefined;
  /** Hex colour, `#rrggbb`. */
  color: string;
  tier: PinTier;
  isStarred: boolean;
  /** a programme block runs at this place now */
  isRunning: boolean;
}

/**
 * The image id of a marker badge, unique per look.
 * @param badge what the badge shows
 * @returns the image id
 */
export const getBadgeImageId = ({ icon, color, tier, isStarred, isRunning }: BadgeImage): string =>
  [
    'camp-badge',
    icon ?? 'none',
    color,
    tier,
    ...(isStarred ? ['starred'] : []),
    ...(isRunning ? ['running'] : []),
  ].join(':');

const drawStar = (context: CanvasRenderingContext2D, x: number, y: number): void => {
  disc(context, { x, y, radius: 7.6, color: WHITE });
  disc(context, { x, y, radius: 6.4, color: STAR_COLOR });
  context.beginPath();
  for (let corner = 0; corner < 10; corner++) {
    const distance = corner % 2 === 0 ? 4 : 1.8;
    const angle = (corner * Math.PI) / 5 - Math.PI / 2;
    context.lineTo(x + distance * Math.cos(angle), y + distance * Math.sin(angle));
  }
  context.fillStyle = WHITE;
  context.fill();
};

/**
 * Adds the round badge a marker is drawn with: its colour, a white ring, a soft shadow and its
 * icon in white. An orange dot on the top right corner says that a block runs there now, an amber
 * star marks a favourite. A running favourite has its star on the left corner.
 * @param map the map to add the image to
 * @param badge what the badge shows
 */
export const addBadgeImage = async (map: MapLibreMap, badge: BadgeImage): Promise<void> => {
  const id = getBadgeImageId(badge);
  if (map.hasImage(id)) return;

  const Icon = getAnnotationIcon(badge.icon);
  const icon = await loadSvg(
    renderToString(createElement(Icon, { size: 24, color: WHITE, strokeWidth: 2.2 })),
  );
  // the badge may have been added while the icon was loading
  if (map.hasImage(id)) return;

  const diameter = PIN_DIAMETER[badge.tier];
  const size = diameter + PIN_PADDING * 2;
  const centre = size / 2;
  const radius = diameter / 2;
  const ratio = pixelRatio();
  const { canvas, context } = createCanvas(size, size, ratio);

  castShadow(context);
  disc(context, { x: centre, y: centre, radius, color: WHITE });
  context.shadowColor = 'transparent';
  disc(context, { x: centre, y: centre, radius: radius - 2.2, color: badge.color });

  const iconSize = diameter * 0.56;
  context.drawImage(icon, centre - iconSize / 2, centre - iconSize / 2, iconSize, iconSize);

  const corner = radius * 0.74;
  if (badge.isStarred) {
    drawStar(context, centre + (badge.isRunning ? -corner : corner), centre - corner);
  }
  if (badge.isRunning) {
    disc(context, { x: centre + corner, y: centre - corner, radius: 6.8, color: WHITE });
    disc(context, { x: centre + corner, y: centre - corner, radius: 4.9, color: NOW_COLOR });
  }

  map.addImage(id, imageData(canvas, context), { pixelRatio: ratio });
};

/** The image id of a Quartier's house badge. */
export const getHouseImageId = (house: QuartierHouse): string => `camp-house:${house.rufname}`;

/**
 * Adds the badge of a Quartier: its animal on the colour of its house, as on its banner.
 * @param map the map to add the image to
 * @param house the house of the Quartier
 */
export const addHouseImage = async (map: MapLibreMap, house: QuartierHouse): Promise<void> => {
  const id = getHouseImageId(house);
  if (map.hasImage(id)) return;

  // on its own an SVG needs its namespace and a size, which it gets from the page inside of one
  const animal = await loadSvg(
    renderToString(createElement(house.Icon)).replace(
      '<svg ',
      `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" color="${QUARTIER_ANIMAL_COLOR}" `,
    ),
  );
  if (map.hasImage(id)) return;

  const size = 30;
  const centre = size / 2;
  const ratio = pixelRatio();
  const { canvas, context } = createCanvas(size, size, ratio);
  disc(context, { x: centre, y: centre, radius: 13, color: WHITE });
  disc(context, { x: centre, y: centre, radius: 11.8, color: house.color });
  context.drawImage(animal, centre - 8, centre - 8, 16, 16);
  map.addImage(id, imageData(canvas, context), { pixelRatio: ratio });
};

/**
 * Adds the brand green sign that marks the user's own Quartier: a house on the left and room for
 * its name, which stretches with the text through `icon-text-fit`.
 * @param map the map to add the image to
 */
export const addHomeSignImage = async (map: MapLibreMap): Promise<void> => {
  if (map.hasImage(HOME_SIGN_IMAGE_ID)) return;
  const icon = await loadSvg(
    renderToString(createElement(Home, { size: 24, color: WHITE, strokeWidth: 2.2 })),
  );
  if (map.hasImage(HOME_SIGN_IMAGE_ID)) return;

  const margin = 6;
  const height = 26;
  const textStart = margin + 25;
  const textEnd = textStart + 8;
  const width = textEnd + 11 + margin;
  const ratio = pixelRatio();
  const { canvas, context } = createCanvas(width, height + margin * 2, ratio);

  const pill = (inset: number, color: string): void => {
    context.beginPath();
    context.roundRect(
      margin + inset,
      margin + inset,
      width - (margin + inset) * 2,
      height - inset * 2,
      height / 2 - inset,
    );
    context.fillStyle = color;
    context.fill();
  };
  castShadow(context);
  pill(0, WHITE);
  context.shadowColor = 'transparent';
  pill(2, HOME_COLOR);
  context.drawImage(icon, margin + 8, margin + 6, 14, 14);

  map.addImage(HOME_SIGN_IMAGE_ID, imageData(canvas, context), {
    pixelRatio: ratio,
    stretchX: [[textStart * ratio, textEnd * ratio]],
    // only the width follows the text; the whole height, or MapLibre would scale it up
    content: [textStart * ratio, 0, textEnd * ratio, canvas.height],
  });
};
