/**
 * @jest-environment jsdom
 */

import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type React from 'react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
// MapLibre's bundle does not load under Jest, and there is no map to draw on
jest.mock('maplibre-gl', () => ({}));
jest.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
const mockStarredEntries = new Set<string>();
jest.mock('@/hooks/use-star', () => ({
  useStar: (): unknown => ({ starredEntries: mockStarredEntries }),
}));
const mockSearchParameters = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => mockSearchParameters,
}));
jest.mock('@/features/map/hooks/use-map-url-sync', () => ({ useMapUrlSync: (): void => {} }));
jest.mock('@/features/map/hooks/use-fit-to-search-results', () => ({
  useFitToSearchResults: jest.fn(),
}));
jest.mock('@/features/map/hooks/use-locate-control', () => ({
  useLocateControl: (): unknown => ({ locate: jest.fn(), tryLocate: jest.fn(), state: 'idle' }),
  useLocateOnArrival: jest.fn(),
}));
jest.mock('@/features/map/hooks/use-map-initialization', () => ({
  useMapInitialization: (): { map: undefined; initializationFailed: boolean } => ({
    map: undefined,
    initializationFailed: false,
  }),
}));
jest.mock('@/features/map/components/forum/forum-map-overlays', () => ({
  ForumMapOverlays: (): React.ReactNode => <></>,
}));
jest.mock('@/features/map/components/forum/forum-reports-chip', () => ({
  ForumReportsChip: (): React.ReactNode => <></>,
}));
jest.mock('@/features/map/components/map-offline-bounds-notice', () => ({
  MapOfflineBoundsNotice: (): React.ReactNode => <></>,
}));
jest.mock('@/features/map/components/map-annotations/annotation-details-drawer', () => ({
  AnnotationDetailsDrawer: ({
    annotation,
    closeDrawer,
  }: {
    annotation: { title: string };
    closeDrawer: () => void;
  }): React.ReactNode => (
    <button type="button" onClick={closeDrawer}>
      Details: {annotation.title}
    </button>
  ),
}));

// lists what would be drawn strong and faint, in the place of the WebGL map jsdom cannot show
jest.mock('@/features/map/components/maplibre-renderer/maplibre-map', () => ({
  MaplibreMap: ({
    setOpenAnnotation,
    campMapAnnotationPoints,
    campMapAnnotationPolygons,
    foundIds,
  }: {
    setOpenAnnotation: (annotation: CampMapAnnotationPoint | undefined) => void;
    campMapAnnotationPoints: CampMapAnnotationPoint[];
    campMapAnnotationPolygons: CampMapAnnotationPolygon[];
    foundIds: ReadonlySet<string> | undefined;
  }): React.ReactNode => {
    const places = [...campMapAnnotationPoints, ...campMapAnnotationPolygons];
    const titles = (isStrong: boolean): string =>
      places
        .filter(({ id }) => (foundIds === undefined || foundIds.has(id)) === isStrong)
        .map(({ title }) => title)
        .join(', ');
    return (
      <>
        <p data-testid="strong">{titles(true)}</p>
        <p data-testid="faint">{titles(false)}</p>
        {campMapAnnotationPoints.map((place) => (
          <button key={place.id} type="button" onClick={() => setOpenAnnotation(place)}>
            Pin {place.title}
          </button>
        ))}
      </>
    );
  },
}));

import { MapLibreRenderer } from '@/features/map/components/maplibre-renderer/map-renderer';

// jsdom has no layout to observe
globalThis.ResizeObserver = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};
Element.prototype.scrollIntoView = jest.fn();

const point = (title: string, icon: string): CampMapAnnotationPoint =>
  ({
    id: title,
    title,
    icon,
    importance: 'medium',
    geometry: { coordinates: [8.3, 46.5] },
  }) as unknown as CampMapAnnotationPoint;
const wholeCamp = {
  campMapAnnotationPoints: [
    point('Matlager Nord', 'Tent'),
    point('Matlager Süd', 'Tent'),
    point('Kiosk', 'Utensils'),
  ],
  campMapAnnotationPolygons: [
    {
      id: 'Kirche',
      title: 'Kirche',
      isInteractive: true,
      geometry: { coordinates: [[8.3, 46.5]] },
    } as unknown as CampMapAnnotationPolygon,
  ],
};
const EVERYTHING = 'Matlager Nord, Matlager Süd, Kiosk, Kirche';

const field = (): HTMLElement => screen.getByRole('searchbox');
const type = (term: string): boolean => fireEvent.change(field(), { target: { value: term } });
const tap = (name: string): boolean => fireEvent.click(screen.getByRole('button', { name }));
const tapRow = (name: RegExp): boolean =>
  fireEvent.click(within(screen.getByRole('list')).getByRole('button', { name }));
const expectMap = (strong: string, faint: string): void => {
  expect(screen.getByTestId('strong').textContent).toBe(strong);
  expect(screen.getByTestId('faint').textContent).toBe(faint);
};

describe('the search of the Karte', () => {
  beforeEach(async () => {
    const { wrapper } = createTestTrpc({ 'map.getMapAnnotations': () => wholeCamp });
    render(
      <MapLibreRenderer
        initialMapPose={{ initialMapCenter: [8.3, 46.5], zoom: 16 }}
        ceviLogoMarkers={[]}
        enableSearch
      />,
      { wrapper },
    );
    await waitFor(() => expectMap(EVERYTHING, ''));
  });

  it('takes nothing off the map while typing, but fades what it does not find', () => {
    type('mat');
    expectMap('Matlager Nord, Matlager Süd', 'Kiosk, Kirche');
    expect(screen.getByRole('list', { name: 'Gefundene Orte' })).toBeInTheDocument();

    type('');
    expectMap(EVERYTHING, '');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('puts the chosen place into the field and fades the others until it is closed', () => {
    type('mat');
    tapRow(/lager Nord/);
    expect(field()).toHaveValue('Matlager Nord');
    expect(screen.queryByRole('list')).toBeNull();
    expectMap('Matlager Nord', 'Matlager Süd, Kiosk, Kirche');

    tap('Details: Matlager Nord');
    expect(field()).toHaveValue('');
    expectMap(EVERYTHING, '');
  });

  it('chooses a pin that is tapped while the list is open', () => {
    type('mat');
    tap('Pin Kiosk');
    expect(field()).toHaveValue('Kiosk');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('goes back to everything it found after one of them was looked at', () => {
    type('mat');
    tap('Alle 2 auf der Karte zeigen');
    tap('Pin Kiosk');
    expectMap('Matlager Nord, Matlager Süd, Kiosk', 'Kirche');

    tap('Details: Kiosk');
    expect(field()).toHaveValue('mat');
    expectMap('Matlager Nord, Matlager Süd', 'Kiosk, Kirche');
  });

  it('closes the open place with the first letter, and fades nothing for a pin tapped without a search', () => {
    tap('Pin Kiosk');
    expect(field()).toHaveValue('');
    expectMap(EVERYTHING, '');

    type('m');
    expect(screen.queryByText('Details: Kiosk')).toBeNull();
  });

  it('searches in what a filter leaves', () => {
    tap('Essen');
    // the area stays as the ground behind the pins
    expectMap('Kiosk, Kirche', '');
    type('mat');
    expect(screen.getByText('Kein Ort gefunden für «mat»')).toBeInTheDocument();

    tap('Zurücksetzen');
    expectMap(EVERYTHING, '');
  });
});
