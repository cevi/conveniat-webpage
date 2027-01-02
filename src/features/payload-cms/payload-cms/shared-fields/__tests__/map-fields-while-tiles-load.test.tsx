/**
 * @jest-environment jsdom
 */

import MapCoordinatesField from '@/features/payload-cms/payload-cms/shared-fields/map-coordinates/map-coordinates-field';
import MapPolygonField from '@/features/payload-cms/payload-cms/shared-fields/map-polygon/map-polygon-field';
import { act, render } from '@testing-library/react';
import { Activity, type ComponentType } from 'react';

type Listener = () => void;

const mockListeners = new Map<string, Listener>();
const mockSources = new Map<string, unknown>();
const mockSetValue = jest.fn();
const mockValues = new Map<string, unknown>();
let mockDrawn: unknown[] = [];

jest.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
jest.mock('@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css', () => ({}));
jest.mock('@/lib/maplibre-worker', () => ({ configureMapLibreWorker: jest.fn() }));
jest.mock('@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer', () => ({
  DynamicLucidIconRenderer: (): undefined => undefined,
}));

jest.mock('@payloadcms/ui', () => ({
  useDocumentInfo: (): { id: string } => ({ id: 'own-area' }),
  useField: ({ path }: { path: string }): unknown => ({
    value: mockValues.get(path),
    setValue: mockSetValue,
  }),
}));

// a map that has fired `load` and is fetching tiles again
jest.mock('maplibre-gl', () => ({
  Map: class {
    public isStyleLoaded = (): boolean => false;
    public on = (name: string, listener: Listener): void => {
      mockListeners.set(name, listener);
    };
    public addSource = (id: string, source: unknown): void => {
      mockSources.set(id, source);
    };
    public getSource = (id: string): unknown => mockSources.get(id);
    public getCanvas = (): HTMLCanvasElement => document.createElement('canvas');
    public getContainer = (): HTMLElement => document.createElement('div');
    public getLayer = jest.fn();
    public addLayer = jest.fn();
    public addControl = jest.fn();
    public fitBounds = jest.fn();
    public remove = jest.fn();
  },
}));

jest.mock('@mapbox/mapbox-gl-draw', () => ({
  __esModule: true,
  default: class {
    public set = ({ features }: { features: unknown[] }): void => {
      mockDrawn = features;
    };
    public getAll = (): { features: unknown[] } => ({ features: mockDrawn });
    public deleteAll = (): void => {
      mockDrawn = [];
    };
    public getMode = (): string => 'simple_select';
    public changeMode = jest.fn();
  },
}));

const corners = (west: number): { longitude: number; latitude: number }[] => [
  { longitude: west, latitude: 46.5 },
  { longitude: west + 0.1, latitude: 46.5 },
  { longitude: west + 0.1, latitude: 46.6 },
  { longitude: west, latitude: 46.5 },
];

const polygonOf = (area: ReturnType<typeof corners>): unknown => ({
  type: 'Feature',
  geometry: {
    type: 'Polygon',
    coordinates: [area.map(({ longitude, latitude }) => [longitude, latitude])],
  },
});

/** Opens the field, lets the map fire `load` and the neighbouring places arrive after it. */
const openField = async (Field: unknown, path: string): Promise<void> => {
  const FieldComponent = Field as ComponentType<{ path: string }>;
  render(<FieldComponent path={path} />);
  await act(async () => {
    mockListeners.get('load')?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  mockListeners.clear();
  mockSources.clear();
  mockSetValue.mockClear();
  mockValues.clear();
  mockDrawn = [];
  globalThis.fetch = jest.fn().mockResolvedValue({
    json: () =>
      Promise.resolve({
        docs: [{ id: 'neighbour', annotationType: 'polygon', polygonCoordinates: corners(8.5) }],
      }),
  });
});

describe('the map fields while the map loads tiles', () => {
  it('opening a saved area leaves the form as it is', async () => {
    mockValues.set('polygonCoordinates', corners(8.3));
    await openField(MapPolygonField, 'polygonCoordinates');

    expect(mockDrawn).toHaveLength(1);
    expect(mockSetValue).not.toHaveBeenCalled();
  });

  it('keeps the shape the draw tool has ready for the first area', async () => {
    const readyShape = polygonOf([]);
    mockDrawn = [readyShape];
    await openField(MapPolygonField, 'polygonCoordinates');

    expect(mockDrawn).toEqual([readyShape]);
  });

  it.each(['draw.create', 'draw.update'])(
    'puts the area of %s into the form',
    async (eventName) => {
      await openField(MapPolygonField, 'polygonCoordinates');

      mockDrawn = [polygonOf(corners(8.4))];
      act(() => mockListeners.get(eventName)?.());

      expect(mockSetValue).toHaveBeenLastCalledWith(corners(8.4));
    },
  );

  it('puts the area on the new map when the field is hidden and shown again', () => {
    mockValues.set('polygonCoordinates', corners(8.3));
    const FieldComponent = MapPolygonField as unknown as ComponentType<{ path: string }>;
    const field = <FieldComponent path="polygonCoordinates" />;
    const { rerender } = render(<Activity>{field}</Activity>);
    act(() => mockListeners.get('load')?.());
    expect(mockDrawn).toHaveLength(1);

    rerender(<Activity mode="hidden">{field}</Activity>);
    mockDrawn = []; // the next map comes with an empty draw tool
    rerender(<Activity mode="visible">{field}</Activity>);
    act(() => mockListeners.get('load')?.());

    expect(mockDrawn).toHaveLength(1);
    expect(mockSetValue).not.toHaveBeenCalled();
  });

  it('empties the form when the area is deleted', async () => {
    mockValues.set('polygonCoordinates', corners(8.3));
    await openField(MapPolygonField, 'polygonCoordinates');

    mockDrawn = [];
    act(() => mockListeners.get('draw.delete')?.());

    expect(mockSetValue.mock.calls).toEqual([[undefined]]);
  });

  it.each([
    ['area', MapPolygonField, 'polygonCoordinates'],
    ['marker', MapCoordinatesField, 'geometry'],
  ])('shows the neighbouring places around the %s', async (_, Field, path) => {
    await openField(Field, path);

    expect(mockSources.has('context-source')).toBe(true);
  });
});
