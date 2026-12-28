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
import {
  MINOR_POINTS_LAYER_ID,
  POINTS_LAYER_ID,
  useAnnotationPointMarkers,
} from '@/features/map/hooks/use-annotation-point-markers';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import { act, renderHook } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';

const OVERVIEW_ZOOM = 14;

/** A map that keeps its layers' zoom ranges and layout, which decide what is drawn. */
const fakeMap = (): {
  map: MapLibre;
  isDrawnAt: (layerId: string, zoom: number) => boolean;
  layoutOf: (layerId: string) => Record<string, unknown>;
} => {
  const sources = new Map<string, { setData: jest.Mock }>();
  const layers = new Map<string, { minzoom: number; layout: Record<string, unknown> }>();
  const map = {
    isStyleLoaded: (): boolean => true,
    getSource: (id: string): unknown => sources.get(id),
    addSource: (id: string): void => {
      sources.set(id, { setData: jest.fn() });
    },
    addLayer: (layer: { id: string; minzoom?: number; layout: Record<string, unknown> }): void => {
      layers.set(layer.id, { minzoom: layer.minzoom ?? 0, layout: { ...layer.layout } });
    },
    setLayerZoomRange: (id: string, minzoom: number): void => {
      const layer = layers.get(id);
      if (layer !== undefined) layer.minzoom = minzoom;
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
    isDrawnAt: (id, zoom) => zoom >= (layers.get(id)?.minzoom ?? Number.POSITIVE_INFINITY),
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

describe('useAnnotationPointMarkers', () => {
  it('draws markers of low importance on the overview only while they are searched for', async () => {
    const { map, isDrawnAt, layoutOf } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const { rerender } = renderHook(
      ({ isSearching }) =>
        useAnnotationPointMarkers(toilets, undefined, jest.fn(), {
          showLowImportanceAtAllZooms: isSearching,
        }),
      { wrapper, initialProps: { isSearching: false } },
    );
    // the badge images are drawn first
    await act(async () => {});
    expect(isDrawnAt(POINTS_LAYER_ID, OVERVIEW_ZOOM)).toBe(true);
    expect(isDrawnAt(MINOR_POINTS_LAYER_ID, OVERVIEW_ZOOM)).toBe(false);

    rerender({ isSearching: true });
    await act(async () => {});
    expect(isDrawnAt(MINOR_POINTS_LAYER_ID, OVERVIEW_ZOOM)).toBe(true);
    // two next to each other are both drawn
    expect(layoutOf(MINOR_POINTS_LAYER_ID)['icon-allow-overlap']).toBe(true);

    rerender({ isSearching: false });
    await act(async () => {});
    expect(isDrawnAt(MINOR_POINTS_LAYER_ID, OVERVIEW_ZOOM)).toBe(false);
    expect(layoutOf(MINOR_POINTS_LAYER_ID)['icon-allow-overlap']).toBe(false);
  });
});
