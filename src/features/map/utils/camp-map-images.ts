import type { QuartierHouse } from '@/components/quartier/quartier-houses';
import { QUARTIER_ANIMAL_COLOR } from '@/components/quartier/quartier-houses';
import { getAnnotationIcon } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { BADGE_SHADOW, HOUSE_BADGE, PIN_BADGE } from '@/features/map/utils/badge-look';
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

/** The sign on the outline of the user's own Quartier, stretched to fit its text. */
export const HOME_SIGN_IMAGE_ID = 'camp-home-sign';
/** The small one inside of it, for the overview. */
export const HOME_NAME_IMAGE_ID = 'camp-home-name';

const WHITE = '#ffffff';
const HOME_COLOR = '#47564C';
const STAR_COLOR = '#D97706';
/** the app's `live` colour, which means "now" and nothing else */
const NOW_COLOR = '#C2410C';
const COUNT_COLOR = '#26302A';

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
  context.shadowColor = BADGE_SHADOW.color;
  context.shadowBlur = BADGE_SHADOW.blur;
  context.shadowOffsetY = BADGE_SHADOW.offsetY;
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
  /** how many places at the same spot the pin stands for */
  count?: number;
}

/**
 * The image id of a marker badge, unique per look.
 * @param badge what the badge shows
 * @returns the image id
 */
export const getBadgeImageId = ({
  icon,
  color,
  tier,
  isStarred,
  isRunning,
  count = 1,
}: BadgeImage): string =>
  [
    'camp-badge',
    icon ?? 'none',
    color,
    tier,
    ...(isStarred ? ['starred'] : []),
    ...(isRunning ? ['running'] : []),
    ...(count > 1 ? [String(count)] : []),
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

const drawRunningDot = (context: CanvasRenderingContext2D, x: number, y: number): void => {
  disc(context, { x, y, radius: 6.8, color: WHITE });
  disc(context, { x, y, radius: 4.9, color: NOW_COLOR });
};

const drawCount = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
): void => {
  disc(context, { x, y, radius: 7.6, color: WHITE });
  disc(context, { x, y, radius: 6.6, color: COUNT_COLOR });
  context.font = `700 10px ${getComputedStyle(document.body).fontFamily}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = WHITE;
  context.fillText(String(count), x, y + 0.6);
};

/**
 * Adds the round badge a marker is drawn with: its colour, a white ring, a soft shadow and its
 * icon in white. On its top right corner stands how many places it is for, an orange dot when a
 * block runs there now, or the amber star of a favourite. A second of these takes the left corner,
 * and a third has no room.
 * @param map the map to add the image to
 * @param badge what the badge shows
 */
export const addBadgeImage = async (map: MapLibreMap, badge: BadgeImage): Promise<void> => {
  const id = getBadgeImageId(badge);
  if (map.hasImage(id)) return;

  const Icon = getAnnotationIcon(badge.icon);
  const icon = await loadSvg(
    renderToString(
      createElement(Icon, { size: 24, color: WHITE, strokeWidth: PIN_BADGE.iconStroke }),
    ),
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
  disc(context, { x: centre, y: centre, radius: radius - PIN_BADGE.ring, color: badge.color });

  const iconSize = diameter * PIN_BADGE.iconShare;
  context.drawImage(icon, centre - iconSize / 2, centre - iconSize / 2, iconSize, iconSize);

  const corner = radius * 0.74;
  // further out, or it would hide the icon of a small pin
  const countCorner = radius * 0.95;
  const { count = 1, isRunning, isStarred } = badge;
  if (count > 1) drawCount(context, centre + countCorner, centre - countCorner, count);
  const marks = [...(isRunning ? [drawRunningDot] : []), ...(isStarred ? [drawStar] : [])];
  const freeCorners = count > 1 ? [-corner] : [corner, -corner];
  for (const [index, x] of freeCorners.entries()) {
    marks[index]?.(context, centre + x, centre - corner);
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

  const { size, radius, ring, animalSize } = HOUSE_BADGE;
  const centre = size / 2;
  const ratio = pixelRatio();
  const { canvas, context } = createCanvas(size, size, ratio);
  disc(context, { x: centre, y: centre, radius, color: WHITE });
  disc(context, { x: centre, y: centre, radius: radius - ring, color: house.color });
  const animalStart = centre - animalSize / 2;
  context.drawImage(animal, animalStart, animalStart, animalSize, animalSize);
  map.addImage(id, imageData(canvas, context), { pixelRatio: ratio });
};

interface HomeSign {
  id: string;
  height: number;
  /** the white line around it */
  ring: number;
  iconSize: number;
  /** from the round end of the sign to the house, from there to the text, and after the text */
  padding: { start: number; gap: number; end: number };
}

const HOME_SIGNS: readonly HomeSign[] = [
  {
    id: HOME_SIGN_IMAGE_ID,
    height: 26,
    ring: 2,
    iconSize: 14,
    padding: { start: 8, gap: 3, end: 11 },
  },
  {
    id: HOME_NAME_IMAGE_ID,
    height: 17,
    ring: 1,
    iconSize: 10,
    padding: { start: 5, gap: 2, end: 6 },
  },
];

/**
 * Adds the brand green signs that mark the user's own Quartier: a house on the left and room for
 * the text, which the sign stretches with through `icon-text-fit`.
 * @param map the map to add the images to
 */
export const addHomeSignImages = async (map: MapLibreMap): Promise<void> => {
  if (HOME_SIGNS.every(({ id }) => map.hasImage(id))) return;
  const icon = await loadSvg(
    renderToString(createElement(Home, { size: 24, color: WHITE, strokeWidth: 2.2 })),
  );

  const margin = 6;
  const ratio = pixelRatio();
  for (const { id, height, ring, iconSize, padding } of HOME_SIGNS) {
    if (map.hasImage(id)) continue;
    const textStart = margin + padding.start + iconSize + padding.gap;
    const textEnd = textStart + 8;
    const width = textEnd + padding.end + margin;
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
    pill(ring, HOME_COLOR);
    const iconTop = margin + (height - iconSize) / 2;
    context.drawImage(icon, margin + padding.start, iconTop, iconSize, iconSize);

    map.addImage(id, imageData(canvas, context), {
      pixelRatio: ratio,
      stretchX: [[textStart * ratio, textEnd * ratio]],
      // only the width follows the text; the whole height, or MapLibre would scale it up
      content: [textStart * ratio, 0, textEnd * ratio, canvas.height],
    });
  }
};
