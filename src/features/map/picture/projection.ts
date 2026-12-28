/*
Where things on the map are in a picture of it: Web Mercator, turned like the Karte. Zoom levels
are those of MapLibre, whose tiles are 512 pixels wide.
*/

export type Position = [longitude: number, latitude: number];

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface View {
  centre: Position;
  zoom: number;
  /** what is at the top, in degrees clockwise from north */
  bearing: number;
}

const TILE_SIZE = 512;

/** The size of the whole world in pixels. */
export const worldSize = (zoom: number): number => TILE_SIZE * 2 ** zoom;

/** The position on a map of the world that is one wide and one high. */
const toUnit = ([longitude, latitude]: Position): Point => {
  const sine = Math.sin((latitude * Math.PI) / 180);
  return {
    x: (longitude + 180) / 360,
    y: 0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI),
  };
};

const toPosition = ({ x, y }: Point): Position => [
  x * 360 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI,
];

const turn = ({ x, y }: Point, degrees: number): Point => {
  const angle = (degrees * Math.PI) / 180;
  return {
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
  };
};

export interface Projection {
  /** From a position to the pixel of the picture. */
  toPixel: (position: Position) => Point;
  /** From a map of the world that is one wide to the pixel of the picture. */
  fromUnit: (point: Point) => Point;
  /** The corners of the picture on a map of the world that is one wide. */
  corners: Point[];
}

export const createProjection = (
  { centre, zoom, bearing }: View,
  { width, height }: Size,
): Projection => {
  const size = worldSize(zoom);
  const middle = toUnit(centre);
  const fromUnit = ({ x, y }: Point): Point => {
    const turned = turn({ x: (x - middle.x) * size, y: (y - middle.y) * size }, -bearing);
    return { x: turned.x + width / 2, y: turned.y + height / 2 };
  };
  const toUnitPoint = (x: number, y: number): Point => {
    const straight = turn({ x: x - width / 2, y: y - height / 2 }, bearing);
    return { x: middle.x + straight.x / size, y: middle.y + straight.y / size };
  };
  return {
    fromUnit,
    toPixel: (position) => fromUnit(toUnit(position)),
    corners: [
      toUnitPoint(0, 0),
      toUnitPoint(width, 0),
      toUnitPoint(width, height),
      toUnitPoint(0, height),
    ],
  };
};

/**
 * The view that holds all of the positions.
 * @param positions what has to be in the picture
 * @param options the room they get, how the map is turned, and the zoom to stay within
 */
export const fitView = (
  positions: readonly Position[],
  {
    bearing,
    room,
    minZoom,
    maxZoom,
  }: { bearing: number; room: Size; minZoom: number; maxZoom: number },
): View | undefined => {
  if (positions.length === 0) return undefined;
  const points = positions.map((position) => turn(toUnit(position), -bearing));
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const zoom = Math.log2(
    Math.min(room.width / (right - left), room.height / (bottom - top)) / TILE_SIZE,
  );
  return {
    centre: toPosition(turn({ x: (left + right) / 2, y: (top + bottom) / 2 }, bearing)),
    zoom: Math.max(minZoom, Math.min(maxZoom, zoom)),
    bearing,
  };
};
