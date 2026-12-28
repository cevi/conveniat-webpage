/**
 * @jest-environment jsdom
 */

import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { useHomeMarker } from '@/features/map/hooks/use-home-marker';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import { createTestTrpc } from '@/trpc/test-trpc';
import { renderHook, waitFor } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
const mockLocale = jest.fn(() => 'de');
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => mockLocale() }));

type Collection = GeoJSON.FeatureCollection;

/** A map that keeps what is drawn on it; its images count as there, so no canvas is needed. */
const fakeMap = (): {
  map: MapLibre;
  data: Map<string, Collection>;
  turnTo: (b: number) => void;
} => {
  const data = new Map<string, Collection>();
  const listeners = new Set<() => void>();
  let bearing = 0;
  const map = {
    isStyleLoaded: (): boolean => true,
    hasImage: (): boolean => true,
    getSource: (id: string): unknown =>
      data.has(id) ? { setData: (next: Collection): unknown => data.set(id, next) } : undefined,
    addSource: (id: string, source: { data: Collection }): unknown => data.set(id, source.data),
    getLayer: (): undefined => undefined,
    addLayer: jest.fn(),
    setPaintProperty: jest.fn(),
    getBearing: (): number => bearing,
    on: (_event: string, listener: () => void): unknown => listeners.add(listener),
    off: (_event: string, listener: () => void): unknown => listeners.delete(listener),
  };
  return {
    map: map as unknown as MapLibre,
    data,
    turnTo: (next): void => {
      bearing = next;
      for (const listener of listeners) listener();
    },
  };
};

const areaOf = (number: number, west: number): CampMapAnnotationPolygon =>
  ({
    id: `area-${number}`,
    title: `Quartier ${number}`,
    color: '#b56aff',
    geometry: {
      coordinates: [
        [west, 46.5],
        [west + 0.01, 46.5],
        [west + 0.01, 46.51],
        [west, 46.51],
      ],
    },
    quartier: { name: `Quartier ${number}`, number },
  }) as CampMapAnnotationPolygon;

const areas = [areaOf(4, 8.3), areaOf(5, 8.32)];

const featuresOf = (data: Map<string, Collection>, kind: string): GeoJSON.Feature[] =>
  (data.get('home-quartier-label-source')?.features ?? []).filter(
    ({ properties }) => properties?.['kind'] === kind,
  );

const signsOn = (data: Map<string, Collection>): unknown[] =>
  featuresOf(data, 'sign').map(({ properties, geometry }) => [
    properties?.['label'] as unknown,
    (geometry as GeoJSON.Point).coordinates.map((value) => Number(value.toFixed(4))),
  ]);

const renderOn = (
  map: MapLibre,
  myQuartiere: unknown,
  isCampMap = true,
): ReturnType<typeof createTestTrpc> => {
  const testTrpc = createTestTrpc({ 'schedule.getMyQuartiere': () => myQuartiere });
  const Providers = testTrpc.wrapper;
  renderHook(() => useHomeMarker(areas, isCampMap), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <Providers>
        <MapContextProvider map={map}>{children}</MapContextProvider>
      </Providers>
    ),
  });
  return testTrpc;
};

describe('useHomeMarker', () => {
  it.each([
    ['de', 'Mein Quartier'],
    ['en', 'My Quartier'],
    ['fr', 'Mon Quartier'],
  ])('puts a sign on the own Quartier in %s and outlines only that one', async (locale, text) => {
    mockLocale.mockReturnValue(locale);
    const { map, data } = fakeMap();
    renderOn(map, [{ id: 'q5', name: 'Quartier 5 - Greif', number: 5 }]);

    await waitFor(() => expect(signsOn(data)).toEqual([[text, [8.325, 46.51]]]));
    expect(data.get('home-quartier-source')?.features).toHaveLength(1);
  });

  it('makes a sign of its name for the overview', async () => {
    const { map, data } = fakeMap();
    renderOn(map, [{ id: 'q5', name: 'Quartier 5 - Greif', number: 5 }]);

    await waitFor(() => expect(featuresOf(data, 'name')).toHaveLength(1));
    expect(featuresOf(data, 'name')[0]?.properties).toMatchObject({
      short: 'Q5',
      label: 'Q5 Greif',
    });
  });

  it('moves the sign to the side that is at the top once the map was turned', async () => {
    mockLocale.mockReturnValue('de');
    const { map, data, turnTo } = fakeMap();
    renderOn(map, [{ id: 'q5', name: 'Quartier 5', number: 5 }]);
    await waitFor(() => expect(signsOn(data)).toHaveLength(1));

    turnTo(180);

    expect(signsOn(data)).toEqual([['Mein Quartier', [8.325, 46.5]]]);
  });

  it('draws nothing for a guest', async () => {
    const { map, data } = fakeMap();
    const { calls } = renderOn(map, []);

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(data.size).toBe(0);
  });

  it('asks nothing on a small map, which guests also see on public pages', () => {
    const { map } = fakeMap();
    expect(renderOn(map, [], false).calls).toEqual([]);
  });
});
