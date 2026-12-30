import { surroundingsOf } from '@/components/map/map-preview-surroundings';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/types/camp-map';
import type { LngLatBounds } from 'maplibre-gl';

const view = {
  getWest: () => 8.29,
  getEast: () => 8.31,
  getSouth: () => 46.49,
  getNorth: () => 46.51,
} as LngLatBounds;

const marker = (id: string, changes: object = {}): CampMapAnnotationPoint =>
  ({
    id,
    importance: 'high',
    geometry: { coordinates: [8.3, 46.5] },
    ...changes,
  }) as CampMapAnnotationPoint;

const area = (id: string, west: number, changes: object = {}): CampMapAnnotationPolygon =>
  ({
    id,
    geometry: {
      coordinates: [
        [west, 46.5],
        [west + 0.05, 46.5],
        [west + 0.05, 46.505],
      ],
    },
    ...changes,
  }) as CampMapAnnotationPolygon;

const idsOf = (
  points: CampMapAnnotationPoint[],
  polygons: CampMapAnnotationPolygon[],
  ownId?: string,
): string[] => {
  const { areas, landmarks } = surroundingsOf(
    { campMapAnnotationPoints: points, campMapAnnotationPolygons: polygons },
    ownId,
    view,
  );
  return [...areas, ...landmarks].map(({ id }) => id);
};

describe('the places around the one on a small map', () => {
  it('are the landmarks, and no smaller places', () => {
    const points = [
      marker('stage'),
      marker('water', { importance: 'medium' }),
      marker('wc', { importance: 'low' }),
    ];
    expect(idsOf(points, [])).toEqual(['stage']);
  });

  it('leave out the place itself and what the Karte hides', () => {
    const hidden = { hiddenOnDefaultMap: true };
    expect(
      idsOf(
        [marker('own'), marker('hidden', hidden), marker('other')],
        [area('hidden-area', 8.3, hidden), area('field', 8.3)],
        'own',
      ),
    ).toEqual(['field', 'other']);
  });

  it('are those in view, an area also where only a part of it is', () => {
    expect(
      idsOf(
        [marker('far', { geometry: { coordinates: [8.4, 46.5] } })],
        [area('across the edge', 8.25), area('around the view', 8.28), area('far area', 8.32)],
      ),
    ).toEqual(['across the edge', 'around the view']);
  });

  it.each([
    ['nothing stored', undefined],
    ['lists of another shape', { campMapAnnotationPoints: 'x', campMapAnnotationPolygons: {} }],
    [
      'places without a position',
      {
        campMapAnnotationPoints: [marker('a', { geometry: undefined })],
        campMapAnnotationPolygons: [
          area('b', 8.3, { geometry: {} }),
          area('c', 8.3, { geometry: { coordinates: [[undefined, 46.5]] } }),
        ],
      },
    ],
  ])('are none for %s', (_, places) => {
    expect(surroundingsOf(places as Parameters<typeof surroundingsOf>[0], undefined, view)).toEqual(
      { areas: [], landmarks: [] },
    );
  });
});
