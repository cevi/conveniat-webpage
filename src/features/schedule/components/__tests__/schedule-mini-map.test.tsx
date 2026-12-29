/**
 * @jest-environment jsdom
 */

import { CampMapBearingProvider } from '@/context/camp-map-bearing-context';
import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import { createTestTrpc } from '@/trpc/test-trpc';
import { render, waitFor } from '@testing-library/react';
import type React from 'react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

/** What the small map hands to the renderer, as far as these tests look at it. */
interface DrawnMap {
  mapStyle?: string;
  initialMapPose: { bearing?: number };
  selectedAnnotationId?: string;
  campMapAnnotationPoints?: {
    id: string;
    title: string;
    geometry: { coordinates: [number, number] };
  }[];
  campMapAnnotationPolygons?: { id: string; title: string; color?: string }[];
}

const drawMap = jest.fn<void, [DrawnMap]>();
jest.mock('@/features/map/components/map-renderer-wrapper', () => ({
  MiniMapLibreRenderer: (properties: DrawnMap): React.ReactNode => {
    drawMap(properties);
    return <></>;
  },
}));

import { ScheduleMiniMap } from '@/features/schedule/components/schedule-mini-map';

const square = [
  { longitude: 8.3, latitude: 46.5 },
  { longitude: 8.4, latitude: 46.5 },
  { longitude: 8.4, latitude: 46.6 },
  { longitude: 8.3, latitude: 46.6 },
];
const marker = {
  id: 'infostand',
  title: 'Infostand',
  annotationType: 'marker',
  geometry: [8.3, 46.5],
} as unknown as CampMapAnnotation;
const bar = {
  id: 'bar',
  title: 'Bar',
  annotationType: 'polygon',
  polygonCoordinates: square,
} as unknown as CampMapAnnotation;

/** Renders the map of a place between two areas and returns what the last render drew. */
const drawnFor = async (location: CampMapAnnotation): Promise<DrawnMap> => {
  const coordinates = square.map(({ longitude, latitude }) => [longitude, latitude]);
  const { wrapper } = createTestTrpc({
    'map.getAnnotations': () => ({
      polygons: [
        { id: 'bar', title: 'Bar', color: '#b56aff', coordinates },
        { id: 'church', title: 'Kirche', color: '#ff8126', coordinates },
      ],
    }),
  });
  render(
    <CampMapBearingProvider bearing={53}>
      <ScheduleMiniMap location={location} />
    </CampMapBearingProvider>,
    { wrapper },
  );
  await waitFor(() =>
    expect(drawMap.mock.lastCall?.[0].campMapAnnotationPolygons).toContainEqual(
      expect.objectContaining({ id: 'church' }),
    ),
  );
  return drawMap.mock.lastCall?.[0] as DrawnMap;
};

describe('ScheduleMiniMap', () => {
  beforeEach(() => drawMap.mockClear());

  it('has the style and the orientation of the Karte', async () => {
    const drawn = await drawnFor(marker);
    expect(drawn.mapStyle).toBe('/vector-map/camp_style.json');
    expect(drawn.initialMapPose.bearing).toBe(53);
  });

  it.each([
    ['a marker', marker, [8.3, 46.5]],
    ['an area', bar, [8.35, 46.55]],
    ['a marker hidden on the Karte', { ...marker, hiddenOnDefaultMap: true }, [8.3, 46.5]],
    ['an area hidden on the Karte', { ...bar, hiddenOnDefaultMap: true }, [8.35, 46.55]],
  ])('puts one selected pin with the name on %s', async (_, location, [longitude, latitude]) => {
    const { campMapAnnotationPoints, selectedAnnotationId } = await drawnFor(location);
    expect(campMapAnnotationPoints).toHaveLength(1);
    const pin = campMapAnnotationPoints?.[0];
    expect(pin).toMatchObject({ id: location.id, title: location.title });
    expect(pin?.geometry.coordinates[0]).toBeCloseTo(longitude as number);
    expect(pin?.geometry.coordinates[1]).toBeCloseTo(latitude as number);
    expect(selectedAnnotationId).toBe(location.id);
  });

  it('fades the areas around the place and leaves them unnamed', async () => {
    const { campMapAnnotationPolygons } = await drawnFor(bar);
    expect(campMapAnnotationPolygons?.map(({ id }) => id)).toEqual(['bar', 'church']);
    expect(campMapAnnotationPolygons?.[1]).toMatchObject({ title: '', color: '#ff812666' });
  });
});
