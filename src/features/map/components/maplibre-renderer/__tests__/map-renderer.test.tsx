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
jest.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
const mockStarredEntries = new Set<string>();
jest.mock('@/hooks/use-star', () => ({
  useStar: (): unknown => ({ starredEntries: mockStarredEntries }),
}));
jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
}));
jest.mock('@/features/map/hooks/use-map-search-term', () => ({
  useMapSearchTerm: (): [string, () => void] => ['', (): void => {}],
}));
jest.mock('@/features/map/hooks/use-map-url-sync', () => ({ useMapUrlSync: (): void => {} }));
jest.mock('@/features/map/hooks/use-map-initialization', () => ({
  useMapInitialization: (): { map: undefined; initializationFailed: boolean } => ({
    map: undefined,
    initializationFailed: false,
  }),
}));
jest.mock('@/features/map/components/forum/forum-map-overlays', () => ({
  ForumMapOverlays: ({
    openSpot,
    onOpenSpot,
  }: {
    openSpot: object | undefined;
    onOpenSpot: (spot: object) => void;
  }): React.ReactNode => (
    <>
      <button type="button" onClick={() => onOpenSpot({ coordinates: [8.3, 46.5] })}>
        Lange drücken
      </button>
      {openSpot !== undefined && <p>Meldungen hier</p>}
    </>
  ),
}));
jest.mock('@/features/map/components/forum/forum-reports-chip', () => ({
  ForumReportsChip: (): React.ReactNode => <button type="button">Meldungen</button>,
}));
jest.mock('@/features/map/components/map-offline-bounds-notice', () => ({
  MapOfflineBoundsNotice: (): React.ReactNode => <></>,
}));
jest.mock('@/features/map/components/map-search-row', () => ({
  MapSearchRow: ({ extraChips }: { extraChips: React.ReactNode }): React.ReactNode => (
    <div role="group">{extraChips}</div>
  ),
}));
jest.mock('@/features/map/components/map-annotations/annotation-details-drawer', () => ({
  AnnotationDetailsDrawer: ({ annotation }: { annotation: { title: string } }): React.ReactNode => (
    <p>Details: {annotation.title}</p>
  ),
}));

// lists what would be drawn, in the place of the WebGL map jsdom cannot show
jest.mock('@/features/map/components/maplibre-renderer/maplibre-map', () => ({
  MaplibreMap: ({
    openAnnotation,
    setOpenAnnotation,
    campMapAnnotationPoints,
    campMapAnnotationPolygons,
  }: {
    openAnnotation: { title: string } | undefined;
    setOpenAnnotation: (annotation: CampMapAnnotationPoint | undefined) => void;
    campMapAnnotationPoints: CampMapAnnotationPoint[];
    campMapAnnotationPolygons: CampMapAnnotationPolygon[];
  }): React.ReactNode => (
    <>
      <p data-testid="points">{campMapAnnotationPoints.map(({ title }) => title).join(', ')}</p>
      <p data-testid="areas">{campMapAnnotationPolygons.map(({ title }) => title).join(', ')}</p>
      <p data-testid="selected">{openAnnotation?.title}</p>
      <button type="button" onClick={() => setOpenAnnotation(campMapAnnotationPoints[0])}>
        Pin antippen
      </button>
      <button type="button" onClick={() => setOpenAnnotation(undefined)}>
        Leere Karte antippen
      </button>
    </>
  ),
}));

import { MapLibreRenderer } from '@/features/map/components/maplibre-renderer/map-renderer';

const point = (id: string, title: string): CampMapAnnotationPoint =>
  ({ id, title, geometry: { coordinates: [8.3, 46.5] } }) as unknown as CampMapAnnotationPoint;
const area = (id: string, title: string): CampMapAnnotationPolygon =>
  ({ id, title, geometry: { coordinates: [[8.3, 46.5]] } }) as unknown as CampMapAnnotationPolygon;

const wholeCamp = {
  campMapAnnotationPoints: [point('wc', 'WC 1'), point('kiosk', 'Kiosk')],
  campMapAnnotationPolygons: [area('bar', 'Bar'), area('church', 'Kirche')],
};
const pose = { initialMapCenter: [8.3, 46.5] as [number, number], zoom: 16 };

describe('MapLibreRenderer', () => {
  it('shows only the places it is given, also when the whole camp is in the cache', () => {
    const { trpc, queryClient, wrapper, calls } = createTestTrpc();
    queryClient.setQueryData(trpc.map.getMapAnnotations.queryKey({ locale: 'de' }), wholeCamp);

    render(
      <MapLibreRenderer
        initialMapPose={pose}
        ceviLogoMarkers={[]}
        campMapAnnotationPoints={[point('bar', 'Pin der Bar')]}
        campMapAnnotationPolygons={[area('bar', 'Bar')]}
        selectedAnnotationId="bar"
        hideDrawer
      />,
      { wrapper },
    );

    expect(screen.getByTestId('points').textContent).toBe('Pin der Bar');
    expect(screen.getByTestId('areas').textContent).toBe('Bar');
    // the pin and the area share an id, and the pin is the one selected
    expect(screen.getByTestId('selected').textContent).toBe('Pin der Bar');
    expect(calls).toEqual([]);
  });

  it('shows the whole camp when it is given no places', async () => {
    const { wrapper } = createTestTrpc({ 'map.getMapAnnotations': () => wholeCamp });

    render(<MapLibreRenderer initialMapPose={pose} ceviLogoMarkers={[]} />, { wrapper });

    await waitFor(() => expect(screen.getByTestId('points').textContent).toBe('WC 1, Kiosk'));
    expect(screen.getByTestId('areas').textContent).toBe('Bar, Kirche');
  });

  it('has either a place or a forum spot open, never both', async () => {
    const { wrapper } = createTestTrpc({ 'map.getMapAnnotations': () => wholeCamp });
    render(<MapLibreRenderer initialMapPose={pose} ceviLogoMarkers={[]} enableSearch />, {
      wrapper,
    });
    await waitFor(() => expect(screen.getByTestId('points').textContent).toBe('WC 1, Kiosk'));
    const tap = (name: string): boolean => fireEvent.click(screen.getByRole('button', { name }));

    tap('Pin antippen');
    expect(screen.getByText('Details: WC 1')).toBeTruthy();

    tap('Lange drücken');
    expect(screen.queryByText('Details: WC 1')).toBeNull();
    expect(screen.getByText('Meldungen hier')).toBeTruthy();

    tap('Pin antippen');
    expect(screen.queryByText('Meldungen hier')).toBeNull();
    expect(screen.getByText('Details: WC 1')).toBeTruthy();

    tap('Lange drücken');
    tap('Leere Karte antippen');
    expect(screen.queryByText('Meldungen hier')).toBeNull();
  });

  it('has the chip of the forum in the row of the filters, on the Karte only', () => {
    const { wrapper } = createTestTrpc({ 'map.getMapAnnotations': () => wholeCamp });
    const { unmount } = render(
      <MapLibreRenderer initialMapPose={pose} ceviLogoMarkers={[]} enableSearch />,
      { wrapper },
    );
    const row = screen.getByRole('group');
    expect(within(row).getByRole('button', { name: 'Meldungen' })).toBeTruthy();
    unmount();

    render(<MapLibreRenderer initialMapPose={pose} ceviLogoMarkers={[]} />, { wrapper });
    expect(screen.queryByRole('button', { name: 'Meldungen' })).toBeNull();
  });
});
