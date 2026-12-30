/**
 * @jest-environment jsdom
 */

jest.mock('maplibre-gl', () => ({ Marker: class {} }));
// one set for all renders, as the real context keeps it
const mockStarredEntries = new Set<string>();
jest.mock('@/hooks/use-star', () => ({
  useStar: (): unknown => ({ starredEntries: mockStarredEntries }),
}));
jest.mock('@/lib/camp-map/camp-map-images', () => ({
  addBadgeImage: (): Promise<void> => Promise.resolve(),
  getBadgeImageId: (): string => 'badge',
}));

import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { useAnnotationPointMarkers } from '@/features/map/hooks/use-annotation-point-markers';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import {
  CLOSE_UP_PINS_LAYER_ID,
  LANDMARK_PINS_LAYER_ID,
  OVERVIEW_PINS_LAYER_ID,
} from '@/lib/camp-map/camp-map-layers';
import { act, renderHook } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';

/** A map that keeps its layers' filters and layout, which decide what is drawn. */
const fakeMap = (): {
  map: MapLibre;
  drawsOnOverview: (tier: string) => boolean;
  layoutOf: (layerId: string) => Record<string, unknown>;
  paintOf: (layerId: string, property: string) => unknown;
  pins: () => Record<string, unknown>[];
  tapPin: (id: string) => void;
  zoomTo: (zoom: number) => void;
  easeTo: jest.Mock;
} => {
  let data: GeoJSON.FeatureCollection | undefined;
  let zoom = 14;
  const listeners = new Map<string, (event: unknown) => void>();
  const easeTo = jest.fn();
  const sources = new Map<string, { setData: (next: GeoJSON.FeatureCollection) => void }>();
  const paint = new Map<string, unknown>();
  const layers = new Map<string, { filter: unknown; layout: Record<string, unknown> }>();
  const map = {
    isStyleLoaded: (): boolean => true,
    getSource: (id: string): unknown => sources.get(id),
    addSource: (id: string, source: { data: GeoJSON.FeatureCollection }): void => {
      data = source.data;
      sources.set(id, {
        setData: (next): void => {
          data = next;
        },
      });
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
    setPaintProperty: (id: string, property: string, value: unknown): void => {
      paint.set(`${id}/${property}`, value);
    },
    on: (type: string, _layers: string[], listener: (event: unknown) => void): unknown =>
      listeners.set(type, listener),
    off: jest.fn(),
    getZoom: (): number => zoom,
    easeTo,
    once: jest.fn(),
    getCanvas: (): HTMLCanvasElement => document.createElement('canvas'),
  };
  return {
    map: map as unknown as MapLibre,
    drawsOnOverview: (tier) =>
      JSON.stringify(layers.get(OVERVIEW_PINS_LAYER_ID)?.filter).includes(`"${tier}"`),
    layoutOf: (id) => layers.get(id)?.layout ?? {},
    paintOf: (id, property) => paint.get(`${id}/${property}`),
    pins: () => (data?.features ?? []).map(({ properties }) => properties ?? {}),
    tapPin: (id): void =>
      listeners.get('click')?.({
        features: data?.features.filter(({ properties }) => properties?.['id'] === id),
      }),
    zoomTo: (next): void => {
      zoom = next;
    },
    easeTo,
  };
};

const toilet = (id: string, latitude: number): CampMapAnnotationPoint =>
  ({
    id,
    title: id,
    icon: 'Toilet',
    color: '#78909c',
    importance: 'low',
    geometry: { coordinates: [8.3, latitude] },
  }) as unknown as CampMapAnnotationPoint;

const toilets = [toilet('wc-1', 46.5)];
const toiletsAtOneSpot = [toilet('wc-1', 46.5), toilet('wc-2', 46.5001), toilet('wc-3', 46.51)];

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

  it('keeps every pin while typing: strong what is found, faint the rest, the Notfall never', async () => {
    const { map, pins, paintOf } = fakeMap();
    const typedFirst: { foundIds: ReadonlySet<string> | undefined } = {
      foundIds: new Set(['wc-2']),
    };
    const { rerender } = renderHook(
      ({ foundIds }: typeof typedFirst) =>
        useAnnotationPointMarkers(toiletsAtOneSpot, undefined, jest.fn(), {
          areas: noAreas,
          runningPlaceIds: nothingRuns,
          foundIds,
        }),
      {
        wrapper: ({ children }: { children: React.ReactNode }): React.ReactNode => (
          <MapContextProvider map={map}>{children}</MapContextProvider>
        ),
        initialProps: typedFirst,
      },
    );
    await act(async () => {});
    expect(Object.fromEntries(pins().map(({ id, tier }) => [id, tier]))).toEqual({
      'wc-1': 'minor',
      'wc-2': 'found',
      'wc-3': 'minor',
    });
    expect(paintOf(CLOSE_UP_PINS_LAYER_ID, 'icon-opacity')).toBeLessThan(0.5);
    expect(paintOf(CLOSE_UP_PINS_LAYER_ID, 'icon-opacity')).toBeGreaterThan(0.2);
    expect(paintOf(LANDMARK_PINS_LAYER_ID, 'icon-opacity')).toEqual([
      'case',
      ['==', ['get', 'tier'], 'emergency'],
      1,
      expect.any(Number),
    ]);

    rerender({ foundIds: undefined });
    await act(async () => {});
    expect(pins().every(({ tier }) => tier === 'minor')).toBe(true);
    expect(paintOf(CLOSE_UP_PINS_LAYER_ID, 'icon-opacity')).toBe(1);
    expect(paintOf(LANDMARK_PINS_LAYER_ID, 'icon-opacity')).toBe(1);
  });

  it('counts the places at one spot while they are searched for, and a tap shows them apart', async () => {
    const { map, pins, tapPin, zoomTo, easeTo } = fakeMap();
    const open = jest.fn();
    const { rerender } = renderHook(
      ({ isSearching }) =>
        useAnnotationPointMarkers(toiletsAtOneSpot, undefined, open, {
          areas: noAreas,
          runningPlaceIds: nothingRuns,
          showAllZoomLevels: isSearching,
        }),
      {
        wrapper: ({ children }: { children: React.ReactNode }): React.ReactNode => (
          <MapContextProvider map={map}>{children}</MapContextProvider>
        ),
        initialProps: { isSearching: true },
      },
    );
    await act(async () => {});
    expect(
      pins().map(({ id, groupSize, isBehindAnother }) => [id, groupSize, isBehindAnother]),
    ).toEqual([
      ['wc-1', 2, false],
      ['wc-2', 2, true],
      ['wc-3', 1, false],
    ]);

    tapPin('wc-1');
    expect(open).not.toHaveBeenCalled();
    expect(easeTo).toHaveBeenCalledWith({ center: [8.3, 46.5], zoom: 17 });

    // side by side, each opens its own place
    zoomTo(17);
    tapPin('wc-1');
    expect(open).toHaveBeenLastCalledWith(toiletsAtOneSpot[0]);

    zoomTo(14);
    tapPin('wc-3');
    expect(open).toHaveBeenLastCalledWith(toiletsAtOneSpot[2]);

    rerender({ isSearching: false });
    await act(async () => {});
    expect(pins().every(({ groupSize }) => groupSize === 1)).toBe(true);
  });
});
