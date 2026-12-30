/**
 * @jest-environment jsdom
 */

import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { useAnnotationPolygons } from '@/features/map/hooks/use-annotation-polygons';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import { renderHook } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';

interface FakeSource {
  setData: jest.Mock;
  data: unknown;
}

/** The parts of a MapLibre map the areas are drawn with, recording what is on it. */
const fakeMap = (): {
  map: MapLibre;
  sources: Map<string, FakeSource>;
  layers: Set<string>;
  removed: jest.Mock;
  on: jest.Mock;
  setFilter: jest.Mock;
  paint: Map<string, unknown>;
  filterOf: (layerId: string) => unknown;
} => {
  const sources = new Map<string, FakeSource>();
  const layers = new Set<string>();
  const removed = jest.fn();
  const on = jest.fn();
  const paint = new Map<string, unknown>();
  const filters = new Map<string, unknown>();
  const setFilter = jest.fn((id: string, filter: unknown) => filters.set(id, filter));
  const map = {
    isStyleLoaded: (): boolean => true,
    hasImage: (): boolean => true,
    addImage: jest.fn(),
    getSource: (id: string): FakeSource | undefined => sources.get(id),
    addSource: (id: string, { data }: { data: unknown }): void => {
      const source: FakeSource = {
        data,
        setData: jest.fn((next: unknown) => {
          source.data = next;
          return Promise.resolve();
        }),
      };
      sources.set(id, source);
    },
    getLayer: (id: string): string | undefined => (layers.has(id) ? id : undefined),
    addLayer: ({ id, filter }: { id: string; filter?: unknown }): void => {
      layers.add(id);
      filters.set(id, filter);
    },
    removeLayer: removed,
    removeSource: removed,
    setFilter,
    setPaintProperty: (id: string, property: string, value: unknown): void => {
      paint.set(`${id}/${property}`, value);
    },
    on,
    off: jest.fn(),
    once: jest.fn(),
    getCanvas: (): HTMLCanvasElement => document.createElement('canvas'),
  };
  return {
    map: map as unknown as MapLibre,
    sources,
    layers,
    removed,
    on,
    setFilter,
    paint,
    filterOf: (id) => filters.get(id),
  };
};

const area = (title: string): CampMapAnnotationPolygon =>
  ({
    id: 'area-1',
    title,
    color: '#47564c',
    importance: 'high',
    isInteractive: true,
    geometry: {
      coordinates: [
        [8.3, 46.5],
        [8.31, 46.5],
        [8.31, 46.51],
      ],
    },
  }) as CampMapAnnotationPolygon;

const featuresIn = (source: FakeSource | undefined): { properties: Record<string, unknown> }[] =>
  (source?.data as { features: { properties: Record<string, unknown> }[] }).features;

const titlesIn = (source: FakeSource | undefined): unknown[] =>
  featuresIn(source).map(({ properties }) => properties['title']);

describe('useAnnotationPolygons', () => {
  it('updates the areas in place when they change, without redrawing them', () => {
    const { map, sources, removed } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const { rerender } = renderHook(
      ({ areas }) => useAnnotationPolygons(areas, undefined, jest.fn()),
      { wrapper, initialProps: { areas: [area('Quartier 7')] } },
    );
    expect(titlesIn(sources.get('all-polygons-source'))).toEqual(['Quartier 7']);

    rerender({ areas: [area('Quartier 7 - Phönix')] });

    expect(removed).not.toHaveBeenCalled();
    expect(titlesIn(sources.get('all-polygons-source'))).toEqual(['Quartier 7 - Phönix']);
  });

  it('leaves the zoom levels to the layers instead of filtering on every frame', () => {
    const { map, on, setFilter } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    renderHook(() => useAnnotationPolygons([area('Kirche')], undefined, jest.fn()), { wrapper });

    expect(on.mock.calls.map(([event]) => event as string)).not.toContain('zoom');
    expect(setFilter).not.toHaveBeenCalled();
  });

  it('draws a Quartier in its house colour and leaves its name to the house badge', () => {
    const { map, sources } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const quartier = { name: 'Quartier 5 - Greif', number: 5, rufname: 'Greif' };
    const areas = [{ ...area('Quartier 5'), color: '#b56aff', quartier }, area('Stadtleben')];
    renderHook(() => useAnnotationPolygons(areas, undefined, jest.fn()), { wrapper });

    expect(
      featuresIn(sources.get('all-polygons-source')).map(({ properties }) => properties['color']),
    ).toEqual(['#d26b26', '#47564c']);
    expect(titlesIn(sources.get('polygon-labels-source'))).toEqual(['Stadtleben']);
  });

  it('leaves the areas on a map whose page is only hidden', () => {
    const { map, layers, removed } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const { unmount } = renderHook(
      () => useAnnotationPolygons([area('Bühne')], undefined, jest.fn()),
      {
        wrapper,
      },
    );
    const drawn = new Set(layers);

    unmount();

    expect(removed).not.toHaveBeenCalled();
    expect(layers).toEqual(drawn);
  });

  it('fades the areas behind the markers of a filter, and brings them back', () => {
    const { map, sources, paint } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const areas = [area('Stadtleben')];
    // ['case', is a Quartier, its opacity, the opacity of every other area]
    const fillOpacities = (): number[] =>
      (paint.get('all-polygons-fill-layer/fill-opacity') as unknown[]).slice(2) as number[];
    const { rerender } = renderHook(
      ({ dimAreas }) => useAnnotationPolygons(areas, undefined, jest.fn(), { dimAreas }),
      { wrapper, initialProps: { dimAreas: false } },
    );
    expect(fillOpacities()).toEqual([0.2, 0.1]);

    rerender({ dimAreas: true });
    const [quartier, other] = fillOpacities();
    expect(quartier).toBeLessThan(0.2);
    expect(other).toBeLessThan(0.1);
    expect(other).toBeGreaterThan(0);
    expect(titlesIn(sources.get('all-polygons-source'))).toEqual(['Stadtleben']);
    expect(paint.get('polygon-labels-layer/text-opacity')).toBe(0);

    rerender({ dimAreas: false });
    expect(fillOpacities()).toEqual([0.2, 0.1]);
    expect(paint.get('polygon-labels-layer/text-opacity')).toBe(1);
  });

  it('fades every area the search is not about, and shows the others on the overview', () => {
    const { map, sources, paint, filterOf } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const areas = [area('Bar'), { ...area('Kirche'), id: 'area-2' }];
    const isFound = ['in', ['get', 'id'], ['literal', ['area-2']]];
    renderHook(({ foundIds }) => useAnnotationPolygons(areas, undefined, jest.fn(), { foundIds }), {
      wrapper,
      initialProps: { foundIds: new Set(['area-2']) },
    });

    expect(titlesIn(sources.get('all-polygons-source'))).toEqual(['Bar', 'Kirche']);
    expect(paint.get('all-polygons-outline-layer/line-opacity')).toEqual([
      'case',
      isFound,
      1,
      expect.any(Number),
    ]);
    expect(filterOf('all-polygons-fill-layer')).toEqual(expect.arrayContaining(['any', isFound]));
    // the names are features of their own, found by the same id
    expect(featuresIn(sources.get('polygon-labels-source'))[1]?.properties['id']).toBe('area-2');
  });

  it('draws areas of low importance at every zoom level once they were searched for', () => {
    const { map, filterOf } = fakeMap();
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactNode => (
      <MapContextProvider map={map}>{children}</MapContextProvider>
    );
    const areas = [area('Bar')];
    const { rerender } = renderHook(
      ({ isSearching }) =>
        useAnnotationPolygons(areas, undefined, jest.fn(), { showAllZoomLevels: isSearching }),
      { wrapper, initialProps: { isSearching: false } },
    );
    expect(filterOf('all-polygons-fill-layer')).not.toBe(true);

    rerender({ isSearching: true });
    expect(filterOf('all-polygons-fill-layer')).toBe(true);
  });
});
