import type { QuartierHouse } from '@/components/quartier/quartier-houses';
import { quartierHouseOf } from '@/components/quartier/quartier-houses';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  MapQuartier,
} from '@/features/map/types/types';
import { formatHexColor } from '@/utils/format-hex-color';
import type { QuartierLabel } from '@/utils/quartier-names';
import { shortQuartierName } from '@/utils/quartier-names';

type Position = [number, number];
type Area = Pick<CampMapAnnotationPolygon, 'geometry' | 'quartier'>;

/** The house of the Quartier an area belongs to; none for every other area. */
export const houseOfArea = (area: {
  quartier?: MapQuartier | undefined;
}): QuartierHouse | undefined => quartierHouseOf(area.quartier ?? {});

/** The colour an area is drawn in: its Quartier's house colour, else the one the editor chose. */
export const areaColorOf = (area: {
  color: string;
  quartier?: MapQuartier | undefined;
}): string | undefined => houseOfArea(area)?.color ?? formatHexColor(area.color);

/** "Q5 Greif" */
export const quartierMapLabel = (quartier: MapQuartier, house: QuartierHouse): string =>
  `${shortQuartierName(quartier)} ${quartier.rufname ?? house.rufname}`;

/**
 * The areas of the user's own Quartiere (#493). By number, and by name for a Quartier the editors
 * have not numbered yet: the map knows a Quartier by its label only, not by its id.
 */
export const homeAreasOf = <T extends Area>(
  areas: readonly T[],
  myQuartiere: readonly QuartierLabel[],
): T[] =>
  areas.filter((area) => {
    const quartier: QuartierLabel = area.quartier ?? {};
    return myQuartiere.some((mine) =>
      typeof mine.number === 'number' && typeof quartier.number === 'number'
        ? mine.number === quartier.number
        : typeof mine.name === 'string' && mine.name !== '' && mine.name === quartier.name,
    );
  });

const contains = (corners: readonly Position[], [x, y]: Position): boolean => {
  let isInside = false;
  for (const [index, [x0, y0]] of corners.entries()) {
    const [x1, y1] = corners[(index + 1) % corners.length] ?? [x0, y0];
    // counts the edges a line from the point to the east crosses
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) isInside = !isInside;
  }
  return isInside;
};

/**
 * The house whose Quartierplatz a place is: the flag inside the area of a Quartier. The CMS links
 * a Quartier to its area only, and the title is translated, so the position is what tells.
 */
export const houseOfQuartierplatz = (
  place: Pick<CampMapAnnotationPoint, 'icon' | 'geometry'>,
  areas: readonly Area[],
): QuartierHouse | undefined => {
  if (place.icon !== 'Flag') return undefined;
  const area = areas.find(
    (candidate) =>
      houseOfArea(candidate) !== undefined &&
      contains(candidate.geometry.coordinates, place.geometry.coordinates),
  );
  return area === undefined ? undefined : houseOfArea(area);
};

/**
 * Where the name of an area goes: the centroid of its outline, or the average of its corners
 * for an outline too thin to have an area (drafts skip validation, so those do arrive).
 */
export const centreOfArea = (coordinates: Position[]): Position => {
  let area = 0;
  let x = 0;
  let y = 0;
  for (const [index, [x0, y0]] of coordinates.entries()) {
    const [x1, y1] = coordinates[(index + 1) % coordinates.length] ?? [x0, y0];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    x += (x0 + x1) * cross;
    y += (y0 + y1) * cross;
  }
  if (Math.abs(area) < 1e-12) {
    const sum = coordinates.reduce<Position>(
      ([sumX, sumY], [pointX, pointY]) => [sumX + pointX, sumY + pointY],
      [0, 0],
    );
    return [sum[0] / coordinates.length, sum[1] / coordinates.length];
  }
  return [x / (3 * area), y / (3 * area)];
};

/**
 * The middle of the edge furthest up on the screen, on a map turned by `bearing` degrees: where a
 * sign can stand on the area, as near to the middle of the screen as the area itself.
 */
export const topEdgeOfArea = (
  coordinates: readonly Position[],
  bearing: number,
): Position | undefined => {
  const angle = (bearing * Math.PI) / 180;
  const heightOnScreen = ([longitude, latitude]: Position): number =>
    longitude * Math.cos((latitude * Math.PI) / 180) * Math.sin(angle) + latitude * Math.cos(angle);

  let topmost: Position | undefined;
  for (const [index, [x0, y0]] of coordinates.entries()) {
    const [x1, y1] = coordinates[(index + 1) % coordinates.length] ?? [x0, y0];
    const middle: Position = [(x0 + x1) / 2, (y0 + y1) / 2];
    if (topmost === undefined || heightOnScreen(middle) > heightOnScreen(topmost)) topmost = middle;
  }
  return topmost;
};

/** The corners of an area as the closed ring GeoJSON asks for. */
export const ringOfArea = (coordinates: readonly Position[]): Position[][] => {
  const [first] = coordinates;
  return first === undefined ? [] : [[...coordinates, first]];
};
