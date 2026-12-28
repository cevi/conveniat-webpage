/**
 * @jest-environment jsdom
 */

jest.mock('maplibre-gl', () => ({ Marker: class {} }));
// one set for all renders, as the real context keeps it
const mockStarredEntries = new Set<string>();
jest.mock('@/hooks/use-star', () => ({
  useStar: (): unknown => ({ starredEntries: mockStarredEntries }),
}));
jest.mock('@/features/map/utils/camp-map-images', () => ({
  addBadgeImage: (): Promise<void> => Promise.resolve(),
  getBadgeImageId: (): string => 'badge',
}));

import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { useAnnotationPointMarkers } from '@/features/map/hooks/use-annotation-point-markers';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import { OVERVIEW_PINS_LAYER_ID } from '@/features/map/utils/camp-map-layers';
import { act, renderHook } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';

/** A map that keeps its layers' filters and layout, which decide what is drawn. */
const fakeMap = (): {
  map: MapLibre;
  drawsOnOverview: (tier: string) => boolean;
  layoutOf: (layerId: string) => Record<string, unknown>;
} => {
  const sources = new Map<string, { setData: jest.Mock }>();
  const layers = new Map<string, { filter: unknown; layout: Record<string, unknown> }>();
  const map = {
    isStyleLoaded: (): boolean => true,
    getSource: (id: string): unknown => sources.get(id),
    addSource: (id: string): void => {
      sources.set(id, { setData: jest.fn() });
    },
    getLayer: (id: string): unknown => layers.get(id),
    addLayer: (layer: { id: string; filter?: unknown; layout: Record<string, unknown> }): void => {
      layers.set(layer.id, { filter: layer.filter, layout: { ...layer.layout } });
    },
    setFilter: (id: string, filter: unknown): void => {
      const layer = layers.get(id);
      if (layer !== undefined) layer.filter = filter;
    },
    setLayoutProperty: (id: string, property: string, value: unknown): void => {
      const layer = layers.get(id);
      if (layer !== undefined) layer.layout[property] = value;
    },
    on: jest.fn(),
    off: jest.fn(),
    once: jest.fn(),
    getCanvas: (): HTMLCanvasElement => document.createElement('canvas'),
  };
  return {
    map: map as unknown as MapLibre,
    drawsOnOverview: (tier) =>
      JSON.stringify(layers.get(OVERVIEW_PINS_LAYER_ID)?.filter).includes(`"${tier}"`),
    layoutOf: (id) => layers.get(id)?.layout ?? {},
  };
};

const toilets = [
  {
    id: 'wc-1',
    title: 'WC 1',
    icon: 'Toilet',
    color: '#78909c',
    importance: 'low',
    geometry: { coordinates: [8.3, 46.5] },
  } as unknown as CampMapAnnotationPoint,
];

const noAreas: never[] = [];
const nothingRuns = new Set<string>();

describe('useAnnotationPointMarkers', () => {
  it('draws markers of low importance on the overview only while they are searched for', async () => {
    const { map, drawsOnOverview, layoutOf } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const { rerender } = renderHook(
      ({ isSearching }) =>
        useAnnotationPointMarkers(toilets, undefined, jest.fn(), {
          areas: noAreas,
          runningPlaceIds: nothingRuns,
          showAllZoomLevels: isSearching,
        }),
      { wrapper, initialProps: { isSearching: false } },
    );
    // the badge images are drawn first
    await act(async () => {});
    expect(drawsOnOverview('regular')).toBe(true);
    expect(drawsOnOverview('minor')).toBe(false);

    rerender({ isSearching: true });
    await act(async () => {});
    expect(drawsOnOverview('minor')).toBe(true);
    // two next to each other are both drawn
    expect(layoutOf(OVERVIEW_PINS_LAYER_ID)['icon-overlap']).toBe('always');

    rerender({ isSearching: false });
    await act(async () => {});
    expect(drawsOnOverview('minor')).toBe(false);
    expect(layoutOf(OVERVIEW_PINS_LAYER_ID)['icon-overlap']).toBe('never');
  });
});
