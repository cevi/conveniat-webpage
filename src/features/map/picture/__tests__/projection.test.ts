import type { Position } from '@/features/map/picture/projection';
import { createProjection, fitView } from '@/features/map/picture/projection';

const SIZE = { width: 1000, height: 800 };
const CENTRE: Position = [8.3, 46.5];

it('turns the map so that the bearing is at the top', () => {
  const { toPixel } = createProjection({ centre: CENTRE, zoom: 15, bearing: 90 }, SIZE);
  expect(toPixel(CENTRE)).toStrictEqual({ x: 500, y: 400 });
  const east = toPixel([8.301, 46.5]);
  expect(east.x).toBeCloseTo(500);
  expect(east.y).toBeLessThan(400);
});

describe('a view that fits positions', () => {
  const room = { width: 800, height: 600 };
  const options = { bearing: 53, room, minZoom: 8, maxZoom: 17 };

  it('holds all of them on a turned map', () => {
    const positions: Position[] = [
      [8.29, 46.5],
      [8.31, 46.5],
      [8.31, 46.51],
    ];
    const view = fitView(positions, options);
    if (view === undefined) throw new Error('no view');
    const { toPixel } = createProjection(view, room);
    const pixels = positions.map((position) => toPixel(position));
    const reach = Math.max(
      ...pixels.flatMap(({ x, y }) => [Math.abs(x - 400) / 400, Math.abs(y - 300) / 300]),
    );
    // the furthest one is at the edge
    expect(reach).toBeCloseTo(1);
  });

  it('comes no closer to a single place than it may', () => {
    expect(fitView([CENTRE], options)?.zoom).toBe(17);
    expect(fitView([], options)).toBeUndefined();
  });
});
